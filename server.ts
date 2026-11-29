/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import { openDb, backupDb, dataDir } from './server/db';
import { sessionMiddleware, requireAuth, requireCsrfHeader, purgeExpiredSessions, countUsers } from './server/auth';
import { createApiRouter } from './server/routes';
import { seedIfEmpty } from './server/repo';
import { runPmGeneration } from './server/pm';
import { programarAlarmas } from './server/alarmas';
import { montarMcp } from './server/mcp';
import fs from 'node:fs';

dotenv.config();

const GEMINI_MODEL = 'gemini-2.5-flash';
const MAX_PROMPT_LENGTH = 2000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 20;

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const rateLimitStore = new Map<string, RateLimitEntry>();

function isRateLimited(clientIp: string): boolean {
  const now = Date.now();
  const entry = rateLimitStore.get(clientIp);
  if (!entry || now > entry.resetAt) {
    rateLimitStore.set(clientIp, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_LIMIT_MAX_REQUESTS;
}

function buildExecutiveFallbackReport(contextData: Record<string, any> = {}, reasonNote: string): string {
  // Solo cifras recibidas: sin valores por defecto ni recomendaciones inventadas
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const filas: [string, number | null, string][] = [
    ['Cumplimiento a tiempo', num(contextData?.SLACompliance ?? contextData?.cumplimientoTotal), '%'],
    ['Disponibilidad de plantas', num(contextData?.plantAvailability), '%'],
    ['Desviación de HH registradas', num(contextData?.desviacionHH), ' HH'],
    ['OTs en el periodo', num(contextData?.totalOts), ''],
    ['OTs de criticidad alta o crítica', num(contextData?.otsCriticas), ''],
    ['Propuestas de cierre pendientes', num(contextData?.propuestasCierre), ''],
  ];
  const lineas = filas.filter(([, v]) => v !== null).map(([t, v, u]) => `- **${t}:** ${v}${u}`);
  return `### Resumen de indicadores

*(${reasonNote})*

${lineas.length ? lineas.join('\n') : '- No llegaron cifras para resumir.'}

Para un análisis con recomendaciones, configure el asistente de IA en el servidor.`;
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.disable('x-powered-by');
  // Detrás de un proxy HTTPS (nginx, Caddy, balanceador) usar TRUST_PROXY=1 para que req.ip sea el del cliente
  if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);

  // 17A — Fase 1: base de datos, sesiones y carga inicial
  const db = openDb();
  const seed = seedIfEmpty(db, process.env.ORBI_SEED_DEMO === 'true');
  if (seed.ots || seed.collections.length) {
    console.log(`[ORBI] Carga inicial: ${seed.ots} OTs, ${seed.collections.length} colecciones (demo=${process.env.ORBI_SEED_DEMO === 'true'}).`);
  }
  if (countUsers(db) === 0) {
    console.warn('[ORBI] No hay usuarios. Crea el primero con: npm run user -- create <usuario> <ROL> "<Nombre como en las OTs>"');
  }
  scheduleBackups(db);
  // Fase 2: generación de OTs preventivas al iniciar y cada 24 h
  const pmRun = () => {
    try {
      const { creadas } = runPmGeneration(db);
      if (creadas.length) console.log(`[ORBI] OTs preventivas generadas: ${creadas.join(', ')}`);
    } catch (error) {
      console.error('[ORBI] Falló la generación de preventivos:', error);
    }
  };
  pmRun();
  setInterval(pmRun, 24 * 60 * 60 * 1000).unref();
  setInterval(() => purgeExpiredSessions(db), 60 * 60 * 1000).unref();
  // 17D: alarmas de VCOM → correctivos (solo si el portal O&M está configurado)
  if (programarAlarmas(db)) console.log('[ORBI] Revisión de alarmas VCOM activada.');

  // 17I: servidor MCP para asistentes de IA (token personal; antes de los parsers y de la sesión por cookie)
  montarMcp(app, db);

  // JSON global de 256 kb; las OTs 4 MB; las colecciones compartidas tienen su propio límite (2 MB)
  const jsonParser = express.json({ limit: '256kb' });
  // Una OT anual puede llevar miles de fotos: su lista de evidencias viaja completa en cada cambio (~0,4 kB por foto)
  const otParser = express.json({ limit: '4mb' });
  app.use((req, res, next) => (req.path.startsWith('/api/collections/') ? next()
    : req.path.startsWith('/api/ots') ? otParser(req, res, next) : jsonParser(req, res, next)));
  app.use(sessionMiddleware(db));

  // Cabeceras básicas de seguridad HTTP
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (process.env.NODE_ENV === 'production') {
      // Solo recursos propios: si alguna vez se colara un script ajeno, el navegador no lo ejecuta.
      // (En desarrollo no aplica: Vite inyecta scripts para recargar en caliente.)
      res.setHeader('Content-Security-Policy', [
        "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
        "font-src 'self' data:", "connect-src 'self'", "worker-src 'self'", "manifest-src 'self'",
        "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'self'",
      ].join('; '));
      if (req.secure) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  // Healthcheck operacional para monitoreo y verificación pre-demo
  app.get('/api/health', (_req: express.Request, res: express.Response) => {
    // Público (lo usan el monitoreo y las pruebas): no expone configuración interna
    res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // Endpoint analítico ejecutivo para Insight Center & Foton Prime IA
  const requireManagement: express.RequestHandler = (req, res, next) => {
    if (!req.user || !['SUPER_ADMIN_ORBI', 'GERENCIA', 'JEFE_OM', 'COORDINADOR_OM'].includes(req.user.role)) {
      res.status(403).json({ error: 'Reporte disponible solo para gestión.' });
      return;
    }
    next();
  };
  app.post('/api/bi/reporte-ia', requireCsrfHeader, requireAuth, requireManagement, async (req: express.Request, res: express.Response) => {
    const clientIp = `user:${req.user!.id}`;
    if (isRateLimited(clientIp)) {
      return res.status(429).json({
        error: 'Límite de solicitudes excedido (máx. 20 reportes por minuto). Intente nuevamente en unos segundos.',
      });
    }

    const body = req.body;
    if (!body || typeof body !== 'object') {
      return res.status(400).json({ error: 'El cuerpo de la solicitud debe ser un objeto JSON válido.' });
    }

    const rawPrompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    if (rawPrompt.length > MAX_PROMPT_LENGTH) {
      return res.status(400).json({
        error: `La consulta supera el límite máximo permitido (${MAX_PROMPT_LENGTH} caracteres).`,
      });
    }

    const contextData =
      body.contextData && typeof body.contextData === 'object' && !Array.isArray(body.contextData)
        ? body.contextData
        : {};

    const apiKey = process.env.GEMINI_API_KEY;
    const isConfiguredKey = Boolean(apiKey && apiKey.trim() !== '' && apiKey !== 'MY_GEMINI_API_KEY');

    if (!isConfiguredKey) {
      return res.status(200).json({
        mode: 'sandbox-local',
        model: 'local-heuristic-engine',
        text: buildExecutiveFallbackReport(
          contextData,
          'Resumen generado en el servidor con las cifras de la plataforma (sin asistente de IA configurado)'
        ),
      });
    }

    try {
      const ai = new GoogleGenAI({ apiKey });

      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Eres FOTON PRIME O&M IA, un asistente analítico inteligente de nivel directivo para ORBI Energy.
Genera un análisis narrativo ejecutivo formal de alto impacto para la junta directiva de O&M basado en los siguientes datos de operación real-time:

${JSON.stringify(contextData, null, 2)}

Instrucciones:
1. Redacta con tono profesional, sofisticado y asertivo (Español Neutro de Negocios).
2. Usa viñetas claras e identifica tendencias críticas, desviaciones de Horas Hombre (HH), plantas con baja disponibilidad y riesgos HSE.
3. Brinda 3 recomendaciones estratégicas accionables.
4. Usa formato Markdown limpio con subtítulos del tipo '### Título'. Evita saludos introductorios informales.

Consulta del usuario: ${rawPrompt || 'Generar Reporte Gerencial Integrado'}`,
      });

      const generatedText = response.text?.trim();
      if (!generatedText) {
        return res.status(200).json({
          mode: 'fallback-empty-response',
          text: buildExecutiveFallbackReport(
            contextData,
            'El asistente de IA no entregó respuesta; se muestran las cifras de la plataforma'
          ),
        });
      }

      return res.status(200).json({
        mode: 'gemini-live',
        model: GEMINI_MODEL,
        text: generatedText,
      });
    } catch (error: any) {
      console.error('[ORBI API] Error en llamada a Gemini API, activando fallback ejecutivo:', error?.message || error);
      // En modo presentación/operación, nunca interrumpir con HTTP 500 si falla la red o cuota externa
      return res.status(200).json({
        mode: 'fallback-resilient',
        text: buildExecutiveFallbackReport(
          contextData,
          'El asistente de IA no está disponible; se muestran las cifras de la plataforma'
        ),
      });
    }
  });

  // API del piloto (sesión, OTs, colecciones, auditoría, fotos)
  app.use('/api', createApiRouter(db));

  // Vite middleware en desarrollo / archivos estáticos compilados en producción
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    // El service worker debe revisarse en cada visita para que las actualizaciones lleguen a los teléfonos
    app.get('/sw.js', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distPath, 'sw.js'));
    });
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[ORBI Work Center] Servidor activo en http://localhost:${PORT}`);
  });
}

/** Respaldo al iniciar y cada 24 h (VACUUM INTO, seguro con WAL); conserva los últimos 14. */
function scheduleBackups(db: ReturnType<typeof openDb>) {
  const run = () => {
    try {
      const file = backupDb(db);
      const dir = `${dataDir()}/backups`;
      const old = fs.readdirSync(dir).filter(f => f.endsWith('.sqlite')).sort().slice(0, -14);
      for (const f of old) fs.unlinkSync(`${dir}/${f}`);
      console.log(`[ORBI] Respaldo creado: ${file}`);
    } catch (error) {
      console.error('[ORBI] Falló el respaldo de la base de datos:', error);
    }
  };
  run();
  setInterval(run, 24 * 60 * 60 * 1000).unref();
}

startServer();
