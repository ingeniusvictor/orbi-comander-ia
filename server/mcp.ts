/**
 * 17I — Servidor MCP nativo de ORBI (Model Context Protocol, transporte Streamable HTTP sin estado).
 *
 * Permite que un asistente de IA (Claude, ChatGPT, Gemini u otro cliente MCP) lea y opere las OTs
 * en nombre de una persona. Reglas:
 *  - Autenticación solo por token personal (`Authorization: Bearer orbi_…`); nunca por la cookie de la app.
 *  - La IA actúa con el rol del dueño del token: ve solo lo que esa persona ve (canReadOT) y modifica
 *    por el mismo camino que la pantalla (otService → applyOTPatch → transitionOT). No hay atajos.
 *  - Token de "lectura": solo herramientas de consulta. Token de "escritura": además crear, asignar,
 *    cambiar estado y comentar. No hay herramientas para borrar.
 *  - Cada escritura queda en la auditoría como "vía IA (<nombre del token>)".
 */
import express from 'express';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import type { Db } from './db';
import * as repo from './repo';
import { canReadOT } from './otSync';
import { usuarioDeToken, type UsuarioToken } from './apiTokens';
import { crearOT, modificarOT, siguienteCodigoOT, supervisorDePlanta } from './otService';
import { todayInOperationZone } from './pm';
import { STORAGE_KEYS } from '../src/data/storage';
import { ROLES_CONFIG } from '../src/data/rolesConfig';
import {
  ESTADOS_FLUJO, softwrenchCodeOf, nextEstados, esPorAsignar, esPorRevisar, esRevisionQA, esPorAprobar, enProgreso,
  esPausada, esCompletada, esCancelada, esActiva, ROLES_CREACION,
} from '../src/domain/otStateMachine';
import { plazoDe } from '../src/domain/plazos';
import { hoursBetween } from '../src/domain/cmms';
import type { OT, OTEstado, Planta } from '../src/types';

export const MCP_VERSION = '1.0.0';
const LIMITE_POR_MINUTO = 120;

const TIPOS = ['Preventiva', 'Correctiva', 'Emergencia', 'HSE', 'Calidad', 'Comisionamiento', 'Inspección', 'Cliente'] as const;
const PRIORIDADES = ['Baja', 'Media', 'Alta', 'Crítica'] as const;
const MOTIVOS_PAUSA = ['REPUESTO', 'CLIENTE', 'CLIMA', 'PERMISO', 'SEGURIDAD', 'PROVEEDOR', 'RECURSO', 'OTRO'] as const;
const GRUPOS = ['activas', 'por_asignar', 'asignadas', 'en_progreso', 'pausadas', 'por_revisar', 'revision_qa', 'por_aprobar', 'vencidas', 'completadas', 'canceladas', 'todas'] as const;
type Grupo = typeof GRUPOS[number];

const ORIGEN_POR_ROL: Record<string, OT['origen']> = {
  ANALISTA_OM: 'Analista O&M', CENTRO_CONTROL: 'Centro de Control', SUPERVISOR_TERRENO: 'Supervisor Terreno',
  COORDINADOR_OM: 'Coordinador O&M', PLANIFICACION: 'Preventivo programado',
};

const INSTRUCCIONES = `ORBI O&M Work Center: órdenes de trabajo (OT) de mantenimiento de plantas solares.
Flujo: una OT nace "Por asignar" (sin técnico), "Asignada"/"Programada" (con técnico) o "Nueva" (gasto extra: la aprueba jefatura).
El técnico la pasa a "En progreso" (o "Pausada" con motivo) y al terminar a "Por revisar" o "Revisión QA"; supervisión la deja "Completada" (final) o la devuelve a terreno.
Actúas en nombre del usuario del token y con sus permisos; el servidor valida cada cambio y explica por qué lo rechaza.
Antes de crear o modificar una OT, confirma con el usuario los datos clave (planta, técnico, estado). Las fechas van en formato AAAA-MM-DD (hora de Chile).`;

// ---------------- Lectura ----------------

function plantas(db: Db): Planta[] {
  return (repo.getCollection(db, STORAGE_KEYS.PLANTAS)?.data as Planta[] | undefined) ?? [];
}

function otsVisibles(db: Db, u: UsuarioToken): OT[] {
  return repo.listOTs(db).filter(s => canReadOT(s.ot, u)).map(s => s.ot);
}

function enGrupo(ot: OT, grupo: Grupo, hoy: string): boolean {
  switch (grupo) {
    case 'todas': return true;
    case 'activas': return esActiva(ot.estado);
    case 'por_asignar': return esPorAsignar(ot.estado);
    case 'asignadas': return ot.estado === 'Asignada' || ot.estado === 'Programada' || ot.estado === 'Devuelta a ejecución' || ot.estado === 'Reabierta';
    case 'en_progreso': return enProgreso(ot.estado);
    case 'pausadas': return esPausada(ot.estado);
    case 'por_revisar': return esPorRevisar(ot.estado) || esRevisionQA(ot.estado);
    case 'revision_qa': return esRevisionQA(ot.estado);
    case 'por_aprobar': return esPorAprobar(ot.estado);
    case 'vencidas': return esActiva(ot.estado) && plazoDe(ot, hoy).estado === 'vencida';
    case 'completadas': return esCompletada(ot.estado);
    case 'canceladas': return esCancelada(ot.estado);
  }
}

function resumen(ot: OT, hoy: string) {
  const plazo = plazoDe(ot, hoy);
  return {
    codigo: ot.codigo,
    planta: ot.plantaNombre,
    plantaId: ot.plantaId,
    activo: ot.activo,
    tipo: ot.tipo,
    prioridad: ot.prioridad,
    estado: ot.estado,
    codigoSoftwrench: softwrenchCodeOf(ot.estado),
    responsable: ot.responsable || null,
    supervisor: ot.supervisor || null,
    fechaProgramada: ot.fechaProgramada || null,
    fechaLimite: plazo.limite || ot.fechaLimite || null,
    plazo: plazo.estado,
    diasAtraso: plazo.atraso || undefined,
    diasQueFaltan: plazo.estado === 'a_tiempo' || plazo.estado === 'por_vencer' ? plazo.faltan : undefined,
    descripcion: (ot.diagnosticoInicial || ot.observaciones || '').slice(0, 240),
  };
}

function detalle(ot: OT, hoy: string) {
  const fotos = ot.evidencePack?.filter(e => e.fileUrl) ?? [];
  const porTipo: Record<string, number> = {};
  for (const f of fotos) porTipo[f.type] = (porTipo[f.type] ?? 0) + 1;
  return {
    ...resumen(ot, hoy),
    descripcion: ot.diagnosticoInicial || ot.observaciones || '',
    origen: ot.origen,
    criticidad: ot.criticidad,
    requiereAprobacionJefatura: Boolean(ot.requiereAprobacionJefatura),
    transicionesPosibles: nextEstados(ot.estado),
    diagnosticoTerreno: ot.diagnosticoFinalTerreno || null,
    accionRealizada: ot.accionRealizadaTerreno || null,
    codificacionFalla: ot.codigoFalla || null,
    motivoPausa: ot.motivoEsperaCodigo || null,
    motivoRevisionQA: ot.motivoQA || null,
    completadaPor: ot.completadaPor || null,
    fechaCierre: ot.fechaCierre || null,
    hhEstimadas: ot.hhEstimadas,
    hhRegistradas: ot.hhReales,
    lineasHH: (ot.laborLines ?? []).map(l => ({ tecnico: l.tecnico, fecha: l.fecha, horas: l.horas, actividad: l.actividad })),
    checklist: (ot.checklistExecution ?? []).map(c => ({
      punto: c.item, resultado: c.hallazgo ? 'Hallazgo' : c.noAplica ? 'No aplica' : c.completado ? 'Hecho' : 'Pendiente',
      observacion: c.observacion || undefined, fotos: c.fotos?.length || 0,
    })),
    fotos: { total: fotos.length, porTipo, ultimas: fotos.slice(-10).map(f => ({ tipo: f.type, descripcion: f.label, por: f.uploadedBy, fecha: f.uploadedAt })) },
    historialEstados: (ot.lifecycleHistory ?? []).slice(-30).map(h => ({ fecha: h.fecha, estado: h.estadoNuevo, usuario: h.usuario, comentario: h.comentario })),
    comentarios: (ot.historialCambios ?? []).filter(h => h.accion === 'Comentario').slice(-30),
    otOrigen: ot.otOrigen || null,
    correctivosDeSeguimiento: ot.otsSeguimiento ?? [],
    softwrench: ot.softwrench?.wonum || null,
  };
}

// ---------------- Servidor por solicitud ----------------

const texto = (data: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }] });
const error = (mensaje: string) => ({ content: [{ type: 'text' as const, text: mensaje }], isError: true });

function auditar(db: Db, u: UsuarioToken, accion: string, ot?: OT, comentario = '') {
  repo.addAudit(db, {
    userId: u.id, usuario: u.displayName, rol: u.role, accion: `${accion} vía IA (${u.tokenNombre})`, modulo: 'Conexión IA (MCP)',
    otCodigo: ot?.codigo, planta: ot?.plantaNombre, comentario, criticidad: 'Media',
  });
}

export function construirServidorMcp(db: Db, u: UsuarioToken): McpServer {
  const server = new McpServer({ name: 'orbi-om-work-center', version: MCP_VERSION }, { instructions: INSTRUCCIONES });
  const lectura = { readOnlyHint: true, openWorldHint: false } as const;

  server.registerTool('quien_soy', {
    title: 'Quién soy en ORBI',
    description: 'Usuario, rol y alcance del token con que está conectado el asistente.',
    annotations: lectura,
  }, async () => texto({
    usuario: u.displayName, rol: u.role, cargo: ROLES_CONFIG[u.role]?.title ?? u.role,
    alcanceDelToken: u.alcance,
    puede: u.alcance === 'escritura'
      ? ['consultar OTs', ...(ROLES_CREACION.includes(u.role) ? ['crear OTs'] : []), 'asignar, cambiar estado y comentar según su rol']
      : ['consultar OTs (solo lectura)'],
    fechaHoyChile: todayInOperationZone(),
  }));

  server.registerTool('buscar_ots', {
    title: 'Buscar órdenes de trabajo',
    description: 'Lista OTs visibles para el usuario, filtradas por grupo del flujo, planta, tipo, técnico o texto. Devuelve un resumen por OT (usa ver_ot para el detalle).',
    inputSchema: {
      grupo: z.enum(GRUPOS).optional().describe('Grupo del flujo. Por defecto "activas".'),
      texto: z.string().max(100).optional().describe('Busca en código, activo, planta y descripción.'),
      planta: z.string().max(100).optional().describe('Nombre o id (ORBI-PV-xxx) de la planta.'),
      tipo: z.enum(TIPOS).optional(),
      responsable: z.string().max(100).optional().describe('Nombre del técnico o ingeniero responsable.'),
      asignadasAMi: z.boolean().optional().describe('Solo las OTs donde el usuario es responsable o supervisor.'),
      limite: z.number().int().min(1).max(200).optional().describe('Máximo de resultados (por defecto 50).'),
    },
    annotations: lectura,
  }, async (a) => {
    const hoy = todayInOperationZone();
    const norm = (s?: string) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const t = norm(a.texto);
    const p = norm(a.planta);
    const r = norm(a.responsable);
    const yo = norm(u.displayName);
    const lista = otsVisibles(db, u)
      .filter(ot => enGrupo(ot, a.grupo ?? 'activas', hoy))
      .filter(ot => !t || norm(`${ot.codigo} ${ot.activo} ${ot.plantaNombre} ${ot.observaciones} ${ot.diagnosticoInicial ?? ''}`).includes(t))
      .filter(ot => !p || norm(ot.plantaNombre).includes(p) || norm(ot.plantaId) === p)
      .filter(ot => !a.tipo || ot.tipo === a.tipo)
      .filter(ot => !r || norm(ot.responsable).includes(r))
      .filter(ot => !a.asignadasAMi || norm(ot.responsable) === yo || norm(ot.supervisor) === yo)
      .sort((x, y) => (plazoDe(x, hoy).limite ?? '9999').localeCompare(plazoDe(y, hoy).limite ?? '9999'));
    const limite = a.limite ?? 50;
    return texto({ total: lista.length, mostradas: Math.min(limite, lista.length), ots: lista.slice(0, limite).map(o => resumen(o, hoy)) });
  });

  server.registerTool('ver_ot', {
    title: 'Ver una OT',
    description: 'Detalle completo de una OT: datos, estado y transiciones posibles, trabajo realizado, checklist, horas, fotos (resumen), historial y comentarios.',
    inputSchema: { codigo: z.string().min(1).max(60).describe('Código de la OT, por ejemplo OT-2026-004.') },
    annotations: lectura,
  }, async ({ codigo }) => {
    const s = repo.getOT(db, codigo.trim());
    if (!s || !canReadOT(s.ot, u)) return error(`No existe la OT ${codigo} o no tienes acceso a ella.`);
    return texto(detalle(s.ot, todayInOperationZone()));
  });

  server.registerTool('resumen_bandejas', {
    title: 'Resumen de bandejas',
    description: 'Cuántas OTs hay en cada etapa del flujo (por asignar, por revisar, revisión QA, por aprobar, vencidas, en progreso, pausadas) y las más urgentes de cada una.',
    annotations: lectura,
  }, async () => {
    const hoy = todayInOperationZone();
    const ots = otsVisibles(db, u);
    const grupos: Grupo[] = ['por_asignar', 'asignadas', 'en_progreso', 'pausadas', 'por_revisar', 'revision_qa', 'por_aprobar', 'vencidas', 'completadas'];
    const out: Record<string, unknown> = { fecha: hoy };
    for (const g of grupos) {
      const lista = ots.filter(o => enGrupo(o, g, hoy));
      out[g] = { total: lista.length, primeras: lista.slice(0, 5).map(o => ({ codigo: o.codigo, planta: o.plantaNombre, activo: o.activo, responsable: o.responsable || null, estado: o.estado })) };
    }
    return texto(out);
  });

  server.registerTool('listar_plantas', {
    title: 'Listar plantas',
    description: 'Plantas del catastro con su id (ORBI-PV-xxx), cliente, zona, supervisor e ingeniero. Usa el id para crear OTs.',
    inputSchema: { texto: z.string().max(100).optional().describe('Filtra por nombre, cliente o comuna.') },
    annotations: lectura,
  }, async ({ texto: t }) => {
    const n = (s?: string) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const lista = plantas(db).filter(p => !t || n(`${p.name} ${p.cliente ?? ''} ${(p as { commune?: string }).commune ?? ''}`).includes(n(t)));
    return texto(lista.map(p => ({ id: p.id, nombre: p.name, cliente: p.cliente ?? null, zona: p.zona ?? null, supervisor: p.supervisor ?? null, ingeniero: p.ingeniero ?? null })));
  });

  if (!['TECNICO_OM', 'INGENIERO_OM', 'LECTURA_CLIENTE'].includes(u.role)) {
    server.registerTool('listar_equipo', {
      title: 'Listar equipo',
      description: 'Personas con cuenta en ORBI y su rol (para asignar OTs a técnicos o ingenieros).',
      annotations: lectura,
    }, async () => {
      const rows = db.prepare('SELECT display_name AS nombre, role AS rol FROM users WHERE active = 1 ORDER BY display_name').all() as { nombre: string; rol: string }[];
      return texto(rows.map(r => ({ nombre: r.nombre, rol: r.rol, cargo: ROLES_CONFIG[r.rol as keyof typeof ROLES_CONFIG]?.title ?? r.rol })));
    });
  }

  if (u.alcance !== 'escritura') return server;

  // ---------------- Escritura (mismas reglas que la pantalla) ----------------

  const aplicar = (codigo: string, changes: Partial<OT>, transition: { to: OTEstado; comentario?: string } | undefined, accion: string, comentario = '') => {
    const s = repo.getOT(db, codigo.trim());
    if (!s || !canReadOT(s.ot, u)) return error(`No existe la OT ${codigo} o no tienes acceso a ella.`);
    const r = modificarOT(db, u, s.ot.codigo, { baseVersion: s.version, changes, transition });
    if (r.status !== 200 || !r.body.ot) return error(`ORBI no aceptó el cambio: ${r.body.error ?? `error ${r.status}`}`);
    auditar(db, u, accion, r.body.ot, comentario);
    return texto({ ok: true, aviso: r.body.conflicts?.length ? `Otra persona cambió antes: ${r.body.conflicts.join(', ')} (se mantuvo su valor).` : undefined, ot: resumen(r.body.ot, todayInOperationZone()) });
  };

  if (ROLES_CREACION.includes(u.role)) {
    server.registerTool('crear_ot', {
      title: 'Crear OT',
      description: 'Crea una OT. Sin responsable queda "Por asignar" para el supervisor de la planta; con responsable queda "Asignada" (o "Programada" si lleva fecha); con gastoExtra queda "Nueva" esperando aprobación de jefatura. Confirma los datos con el usuario antes de llamarla.',
      inputSchema: {
        plantaId: z.string().regex(/^ORBI-PV-\d{3}$/).describe('Id de la planta (usa listar_plantas).'),
        activo: z.string().min(2).max(120).describe('Equipo o zona, por ejemplo "Inversor 2.14".'),
        tipo: z.enum(TIPOS),
        prioridad: z.enum(PRIORIDADES),
        descripcion: z.string().min(5).max(2000).describe('Qué pasa y qué hay que hacer.'),
        responsable: z.string().max(100).optional().describe('Técnico o ingeniero (nombre como en ORBI). Vacío: "Por asignar".'),
        fechaProgramada: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        fechaLimite: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Por defecto, 7 días desde hoy.'),
        gastoExtra: z.boolean().optional().describe('Requiere aprobación de jefatura por gasto extra.'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    }, async (a) => {
      const planta = plantas(db).find(p => p.id === a.plantaId);
      if (!planta) return error(`No existe la planta ${a.plantaId}. Usa listar_plantas.`);
      const hoy = todayInOperationZone();
      const limite = a.fechaLimite ?? new Date(Date.parse(`${hoy}T12:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10);
      const responsable = a.responsable?.trim() ?? '';
      const input = {
        codigo: siguienteCodigoOT(db, hoy), plantaId: planta.id, plantaNombre: planta.name, activo: a.activo.trim(), tipo: a.tipo,
        prioridad: a.prioridad, criticidad: a.prioridad, responsable, tecnicoAsignado: responsable || undefined,
        // Con técnico, la OT queda a cargo de quien la crea si es supervisor; si no, del supervisor de la planta
        supervisor: u.role === 'SUPERVISOR_TERRENO' ? u.displayName : supervisorDePlanta(db, planta.id),
        fechaInicio: a.fechaProgramada ?? hoy, fechaLimite: limite, fechaProgramada: a.fechaProgramada,
        estado: 'Nueva', avance: 0, hhEstimadas: 0, hhReales: 0, observaciones: a.descripcion.trim(), diagnosticoInicial: a.descripcion.trim(),
        origen: ORIGEN_POR_ROL[u.role] ?? 'Manual Jefe O&M', impacto: 'Medio', riesgoDisponibilidad: 'No aplica',
        requiereEvidencia: false, requiereAST: false, requiereAprobacionJefatura: Boolean(a.gastoExtra),
      } as unknown as OT;
      const r = crearOT(db, u, input);
      if (r.status !== 201 || !r.body.ot) return error(`ORBI no creó la OT: ${r.body.error ?? `error ${r.status}`}`);
      auditar(db, u, 'Crear OT', r.body.ot, a.descripcion.slice(0, 200));
      return texto({ ok: true, ot: resumen(r.body.ot, hoy) });
    });
  }

  server.registerTool('asignar_ot', {
    title: 'Asignar o reasignar una OT',
    description: 'Asigna la OT a un técnico o ingeniero (y opcionalmente una fecha programada). Desde "Por asignar" queda "Asignada" o "Programada". Solo supervisión, coordinación, planificación y jefatura.',
    inputSchema: {
      codigo: z.string().min(1).max(60),
      responsable: z.string().min(2).max(100).describe('Nombre del técnico o ingeniero (usa listar_equipo).'),
      fechaProgramada: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      comentario: z.string().max(500).optional(),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async (a) => {
    const s = repo.getOT(db, a.codigo.trim());
    if (!s || !canReadOT(s.ot, u)) return error(`No existe la OT ${a.codigo} o no tienes acceso a ella.`);
    const t = a.responsable.trim();
    const changes: Partial<OT> = { responsable: t, tecnicoAsignado: t, ...(a.fechaProgramada ? { fechaProgramada: a.fechaProgramada, fechaInicio: a.fechaProgramada } : {}) };
    const destino: OTEstado = a.fechaProgramada ? 'Programada' : 'Asignada';
    const mover = esPorAsignar(s.ot.estado) || (s.ot.estado === 'Asignada' && destino === 'Programada');
    return aplicar(s.ot.codigo, changes, mover ? { to: destino, comentario: a.comentario || `Asignada a ${t}${a.fechaProgramada ? ` para el ${a.fechaProgramada}` : ''}` } : undefined, 'Asignar OT', `A ${t}`);
  });

  server.registerTool('cambiar_estado_ot', {
    title: 'Cambiar el estado de una OT',
    description: 'Mueve la OT por el flujo (ver transicionesPosibles en ver_ot). "Pausada" exige motivoPausa; "Revisión QA" y "Devuelta a ejecución" exigen comentario. El servidor valida rol y requisitos (por ejemplo, codificación de falla para completar una correctiva).',
    inputSchema: {
      codigo: z.string().min(1).max(60),
      estado: z.enum(ESTADOS_FLUJO as [OTEstado, ...OTEstado[]]),
      comentario: z.string().max(1000).optional(),
      motivoPausa: z.enum(MOTIVOS_PAUSA).optional(),
    },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
  }, async (a) => {
    const changes: Partial<OT> = a.motivoPausa ? { motivoEsperaCodigo: a.motivoPausa } : {};
    return aplicar(a.codigo, changes, { to: a.estado, comentario: a.comentario }, `Cambiar estado a ${a.estado}`, a.comentario ?? '');
  });

  server.registerTool('registrar_horas', {
    title: 'Registrar horas hombre',
    description: 'Agrega una línea de horas a la OT (fecha, hora de inicio y término). El técnico solo registra sus propias horas; supervisión puede indicar otro técnico. El total de HH lo calcula ORBI.',
    inputSchema: {
      codigo: z.string().min(1).max(60),
      fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      horaInicio: z.string().regex(/^\d{2}:\d{2}$/),
      horaFin: z.string().regex(/^\d{2}:\d{2}$/),
      actividad: z.string().max(200).optional(),
      tecnico: z.string().max(100).optional().describe('Por defecto, el usuario del token.'),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, async (a) => {
    const s = repo.getOT(db, a.codigo.trim());
    if (!s || !canReadOT(s.ot, u)) return error(`No existe la OT ${a.codigo} o no tienes acceso a ella.`);
    const linea = {
      id: `HH-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, tecnico: a.tecnico?.trim() || u.displayName,
      fecha: a.fecha, horaInicio: a.horaInicio, horaFin: a.horaFin, horas: hoursBetween(a.horaInicio, a.horaFin), actividad: a.actividad?.trim() || undefined,
    };
    return aplicar(s.ot.codigo, { laborLines: [...(s.ot.laborLines ?? []), linea] }, undefined, 'Registrar HH', `${linea.tecnico} ${linea.fecha} ${linea.horaInicio}-${linea.horaFin}`);
  });

  server.registerTool('registrar_trabajo', {
    title: 'Registrar el trabajo realizado',
    description: 'Guarda lo encontrado, lo que se hizo y la codificación de falla (problema, causa, acción; obligatoria para completar correctivas y emergencias). No cambia el estado.',
    inputSchema: {
      codigo: z.string().min(1).max(60),
      diagnostico: z.string().max(2000).optional().describe('Qué se encontró.'),
      accionRealizada: z.string().max(2000).optional().describe('Qué se hizo.'),
      problema: z.string().max(40).optional().describe('Código de problema, p. ej. INV-OFF, STR-OFF.'),
      causa: z.string().max(40).optional().describe('Código de causa, p. ej. FUSIBLE, TARJETA.'),
      accion: z.string().max(40).optional().describe('Código de acción, p. ej. REEMPLAZO, REPARACION.'),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async (a) => {
    const changes: Partial<OT> = {};
    if (a.diagnostico) changes.diagnosticoFinalTerreno = a.diagnostico.trim();
    if (a.accionRealizada) changes.accionRealizadaTerreno = a.accionRealizada.trim();
    if (a.problema || a.causa || a.accion) {
      if (!(a.problema && a.causa && a.accion)) return error('La codificación de falla necesita problema, causa y acción.');
      changes.codigoFalla = { problema: a.problema.trim().toUpperCase(), causa: a.causa.trim().toUpperCase(), accion: a.accion.trim().toUpperCase() };
    }
    if (Object.keys(changes).length === 0) return error('No hay nada que registrar.');
    return aplicar(a.codigo, changes, undefined, 'Registrar trabajo realizado');
  });

  server.registerTool('comentar_ot', {
    title: 'Agregar un comentario a una OT',
    description: 'Agrega un comentario a la bitácora de la OT (queda con el nombre del usuario y la hora). No cambia el estado.',
    inputSchema: { codigo: z.string().min(1).max(60), comentario: z.string().min(2).max(1000) },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, async (a) => {
    const s = repo.getOT(db, a.codigo.trim());
    if (!s || !canReadOT(s.ot, u)) return error(`No existe la OT ${a.codigo} o no tienes acceso a ella.`);
    const nuevo = { fecha: new Date().toISOString(), usuario: u.displayName, accion: 'Comentario', detalle: a.comentario.trim() };
    return aplicar(s.ot.codigo, { historialCambios: [...(s.ot.historialCambios ?? []), nuevo] }, undefined, 'Comentar OT', a.comentario.slice(0, 200));
  });

  return server;
}

// ---------------- Ruta HTTP ----------------

const usos = new Map<number, number[]>();
function permitido(tokenId: number): boolean {
  const ahora = Date.now();
  const recientes = (usos.get(tokenId) ?? []).filter(t => ahora - t < 60_000);
  if (recientes.length >= LIMITE_POR_MINUTO) { usos.set(tokenId, recientes); return false; }
  recientes.push(ahora);
  usos.set(tokenId, recientes);
  return true;
}

/** Monta POST /mcp (Streamable HTTP sin estado). GET y DELETE responden 405 (no hay sesiones ni avisos del servidor). */
export function montarMcp(app: express.Express, db: Db): void {
  const rechazo = (res: express.Response, status: number, mensaje: string) => {
    if (status === 401) res.setHeader('WWW-Authenticate', 'Bearer realm="ORBI", error="invalid_token"');
    res.status(status).json({ jsonrpc: '2.0', error: { code: -32001, message: mensaje }, id: null });
  };
  app.post('/mcp', express.json({ limit: '1mb' }), async (req, res) => {
    const auth = req.get('authorization') ?? '';
    const m = /^Bearer\s+(\S+)$/i.exec(auth);
    const u = m ? usuarioDeToken(db, m[1]) : null;
    if (!u) return rechazo(res, 401, 'Token de ORBI ausente, vencido o revocado. Crea uno en ORBI → Conexión IA.');
    if (!permitido(u.tokenId)) return rechazo(res, 429, `Máximo ${LIMITE_POR_MINUTO} solicitudes por minuto.`);
    const server = construirServidorMcp(db, u);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => {
      void transport.close();
      void server.close();
    });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (e) {
      console.error('[ORBI MCP] Error:', e);
      if (!res.headersSent) rechazo(res, 500, 'Error interno del servidor MCP.');
    }
  });
  const noPermitido: express.RequestHandler = (_req, res) => {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ jsonrpc: '2.0', error: { code: -32000, message: 'Usa POST (servidor MCP sin estado).' }, id: null });
  };
  app.get('/mcp', noPermitido);
  app.delete('/mcp', noPermitido);
}
