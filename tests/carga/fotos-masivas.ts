/**
 * Prueba de carga: una OT anual con muchas fotos (por defecto 350, como un mantenimiento anual de inversores).
 * Levanta un servidor temporal (base aparte, puerto 3150), sube fotos del tamaño de una foto de teléfono
 * ya reducida (~350 kB) y las agrega a la OT una por una, como lo hace la app. Mide tiempos y tamaños.
 *
 *   npm run build   (usa dist/server.cjs)
 *   npx tsx tests/carga/fotos-masivas.ts [cantidad]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const CANTIDAD = Number(process.argv[2] || 350);
const PORT = 3150;
const BASE = `http://localhost:${PORT}/api`;
process.env.NODE_ENV = 'production';
process.env.PORT = String(PORT);
process.env.ORBI_SEED_DEMO = 'false';
process.env.ORBI_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'orbi-carga-'));

const { openDb } = await import('../../server/db');
const { createUser } = await import('../../server/auth');
const db = openDb();
createUser(db, { username: 'carga.sup', role: 'SUPERVISOR_TERRENO', displayName: 'Supervisor Carga', password: 'carga-sup-123' });
createUser(db, { username: 'carga.tec', role: 'TECNICO_OM', displayName: 'Técnico Carga', password: 'carga-tec-123' });
db.exec('UPDATE users SET must_change_password = 0');
db.close();
createRequire(import.meta.url)('../../dist/server.cjs');
await new Promise(r => setTimeout(r, 1500));

async function login(username: string, password: string) {
  const r = await fetch(`${BASE}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-ORBI-Request': '1' }, body: JSON.stringify({ username, password }) });
  const cookie = r.headers.get('set-cookie')!.split(';')[0];
  return { 'X-ORBI-Request': '1', Cookie: cookie };
}
const sup = await login('carga.sup', 'carga-sup-123');
const tec = await login('carga.tec', 'carga-tec-123');
const json = (h: Record<string, string>) => ({ ...h, 'Content-Type': 'application/json' });

const codigo = 'OT-CARGA-ANUAL';
let r = await fetch(`${BASE}/ots`, {
  method: 'POST', headers: json(sup), body: JSON.stringify({ ot: {
    codigo, plantaId: 'ORBI-PV-058', plantaNombre: 'Cantillana', activo: '39 inversores', tipo: 'Preventiva', prioridad: 'Media',
    criticidad: 'Media', responsable: 'Técnico Carga', fechaInicio: '2026-11-29', fechaLimite: '2026-12-20', estado: 'Nueva', avance: 0,
    hhEstimadas: 40, hhReales: 0, observaciones: 'MP anual de inversores', origen: 'Supervisor Terreno', impacto: 'Medio',
    riesgoDisponibilidad: 'No aplica', requiereEvidencia: true, requiereAST: false,
  } }),
});
if (r.status !== 201) throw new Error(`crear OT: ${r.status} ${await r.text()}`);

const getOT = async () => ((await (await fetch(`${BASE}/ots`, { headers: tec })).json()).ots as { codigo: string; _version: number; evidencePack?: unknown[] }[]).find(o => o.codigo === codigo)!;

// Foto de ~350 kB con cabecera JPEG válida
const foto = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), crypto.randomBytes(350 * 1024)]);

let ot = await getOT();
const tiemposSubida: number[] = [];
const tiemposGuardado: number[] = [];
let mayorCuerpo = 0;
const errores: string[] = [];
const inicio = Date.now();
for (let i = 1; i <= CANTIDAD; i++) {
  let t = Date.now();
  const up = await fetch(`${BASE}/ots/${codigo}/files`, { method: 'POST', headers: { ...tec, 'Content-Type': 'image/jpeg' }, body: foto() });
  tiemposSubida.push(Date.now() - t);
  if (up.status !== 201) { errores.push(`foto ${i}: ${up.status} ${(await up.json()).error}`); break; }
  const { id, url } = await up.json();
  const tipo = i <= CANTIDAD / 3 ? 'before' : i <= (2 * CANTIDAD) / 3 ? 'during' : 'after';
  const evidencePack = [...(ot.evidencePack ?? []), {
    evidenceId: `EV-${Date.now()}-${i}`, otId: codigo, type: tipo, label: `Inversor ${1 + (i % 39)} — ${tipo}`,
    description: 'Limpieza de filtros y revisión de ventiladores', simulatedFileName: `foto_${i}.jpg`, uploadedBy: 'Técnico Carga',
    uploadedAt: new Date().toISOString(), status: 'Cargada', fileId: id, fileUrl: url,
  }];
  const cuerpo = JSON.stringify({ baseVersion: ot._version, changes: { evidencePack } });
  mayorCuerpo = Math.max(mayorCuerpo, cuerpo.length);
  t = Date.now();
  r = await fetch(`${BASE}/ots/${codigo}`, { method: 'PATCH', headers: json(tec), body: cuerpo });
  tiemposGuardado.push(Date.now() - t);
  if (r.status !== 200) { errores.push(`guardar foto ${i}: ${r.status} ${(await r.text()).slice(0, 200)} (cuerpo ${Math.round(cuerpo.length / 1024)} kB)`); break; }
  ot = (await r.json()).ot ?? (await getOT());
}
const total = Date.now() - inicio;
const final = await getOT();
const t0 = Date.now();
const lista = await (await fetch(`${BASE}/ots`, { headers: sup })).text();
const tLista = Date.now() - t0;

const prom = (a: number[]) => Math.round(a.reduce((s, x) => s + x, 0) / Math.max(1, a.length));
const p95 = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length * 0.95)] ?? 0;
const disco = fs.readdirSync(path.join(process.env.ORBI_DATA_DIR!, 'uploads')).reduce((s, f) => s + fs.statSync(path.join(process.env.ORBI_DATA_DIR!, 'uploads', f)).size, 0);
console.log(JSON.stringify({
  fotosPedidas: CANTIDAD,
  fotosEnLaOT: final.evidencePack?.length ?? 0,
  errores,
  segundosTotales: Math.round(total / 1000),
  subidaPromMs: prom(tiemposSubida), subidaP95Ms: p95(tiemposSubida),
  guardadoPromMs: prom(tiemposGuardado), guardadoP95Ms: p95(tiemposGuardado),
  mayorCuerpoKB: Math.round(mayorCuerpo / 1024),
  tamanoOTkB: Math.round(JSON.stringify(final).length / 1024),
  listaOTsKB: Math.round(lista.length / 1024), listaOTsMs: tLista,
  fotosEnDiscoMB: Math.round(disco / 1024 / 1024),
}, null, 2));
try { fs.rmSync(process.env.ORBI_DATA_DIR!, { recursive: true, force: true }); } catch { /* base aún abierta: el sistema la limpia luego */ }
process.exit(0);
