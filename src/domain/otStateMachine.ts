/**
 * MÓDULO 17A — Máquina de estados única de OTs.
 * MÓDULO 17G — Flujo real de la operación.
 *
 * Toda transición de estado de una OT debe pasar por `transitionOT`.
 * Valida que la transición esté permitida, aplica las reglas de ejecución y de término,
 * y registra la entrada en `lifecycleHistory` y `historialCambios`.
 *
 * Flujo (17G):
 *   creación → "Asignada"/"Programada" (con técnico) o "Por asignar" (sin técnico);
 *   solo las de gasto extra nacen "Nueva" y esperan aprobación de jefatura.
 *   Técnico: "En progreso" ↔ "Pausada" (con motivo) → "Por revisar" o "Revisión QA" (con comentario).
 *   Supervisor: "Por revisar" → "Completada", "Revisión QA" o "Devuelta a ejecución".
 *   Supervisor, coordinación o analista: "Revisión QA" → "Completada" o "Devuelta a ejecución".
 *   "Completada" es el final (código CLOSED; "Cerrada" de datos antiguos cuenta igual).
 *
 * Los estados ORBI se mapean a los códigos de estado de SoftWrench/Maximo
 * para mantener el mismo lenguaje operativo que usan hoy los equipos.
 */
import type { OT, OTEstado, RoleType } from '../types';
import { implicitWaitCode, requiresFailureCode } from './cmms';

/** 17G: aprobar una OT con gasto extra (sacarla de "Nueva"/WAPPR) es solo de jefatura. */
export const ROLES_APROBACION: RoleType[] = ['SUPER_ADMIN_ORBI', 'JEFE_OM', 'GERENCIA'];
/** 17G: quién crea OTs (sin aprobación previa, salvo gasto extra). */
export const ROLES_CREACION: RoleType[] = ['SUPER_ADMIN_ORBI', 'GERENCIA', 'JEFE_OM', 'COORDINADOR_OM', 'SUPERVISOR_TERRENO', 'PLANIFICACION', 'ANALISTA_OM', 'CENTRO_CONTROL'];
/** 17G: quién asigna técnico a una OT "Por asignar". */
export const ROLES_ASIGNACION: RoleType[] = ['SUPER_ADMIN_ORBI', 'JEFE_OM', 'SUPERVISOR_TERRENO', 'COORDINADOR_OM', 'PLANIFICACION'];
/** 17G: quién revisa lo terminado en terreno ("Por revisar" → "Completada" / "Revisión QA" / devolver). */
export const ROLES_REVISION: RoleType[] = ['SUPERVISOR_TERRENO', 'JEFE_OM', 'SUPER_ADMIN_ORBI'];
/** 17G: quién resuelve una "Revisión QA" (cualquiera de ellos; queda registrado quién fue). */
export const ROLES_REVISION_QA: RoleType[] = ['SUPERVISOR_TERRENO', 'COORDINADOR_OM', 'ANALISTA_OM', 'JEFE_OM', 'SUPER_ADMIN_ORBI'];
/** 17G: quién puede declarar terminado el trabajo en terreno. Centro de Control y Analista no ejecutan. */
export const ROLES_EJECUCION: RoleType[] = ['TECNICO_OM', 'INGENIERO_OM', 'SUPERVISOR_TERRENO', 'COORDINADOR_OM', 'JEFE_OM', 'SUPER_ADMIN_ORBI', 'COMISIONAMIENTO'];

/** Códigos de estado de SoftWrench / Maximo. */
export type SoftwrenchCode =
  | 'WAPPR'   // Espera aprobación (17G: solo gasto extra)
  | 'RTBSCH'  // Por asignar / asignada
  | 'DAPPR'   // Programada
  | 'INPROG'  // En progreso
  | 'HOLD'    // Pausada
  | 'FDCOMP'  // Terminada en terreno: por revisar
  | 'RQARVW'  // Revisión QA
  | 'RSALOR'  // En revisión (estados heredados de la cadena de firmas)
  | 'CLOSED'  // Completada
  | 'CAN';    // Cancelada

export const SOFTWRENCH_LABELS: Record<SoftwrenchCode, string> = {
  WAPPR: 'Por aprobar (gasto extra)',
  RTBSCH: 'Por asignar',
  DAPPR: 'Programada',
  INPROG: 'En progreso',
  HOLD: 'Pausada',
  FDCOMP: 'Por revisar',
  RQARVW: 'Revisión QA',
  RSALOR: 'Por revisar',
  CLOSED: 'Completada',
  CAN: 'Cancelada',
};

export const ESTADO_TO_SOFTWRENCH: Record<OTEstado, SoftwrenchCode> = {
  // 17G: flujo real
  'Por asignar': 'RTBSCH',
  'En progreso': 'INPROG',
  'Pausada': 'HOLD',
  'Por revisar': 'FDCOMP',
  'Revisión QA': 'RQARVW',
  'Completada': 'CLOSED',
  // Comunes y heredados
  'Borrador': 'WAPPR',
  'Nueva': 'WAPPR',
  'En revisión': 'RSALOR', // en la app significa "en revisión tras la ejecución"
  'Asignada': 'RTBSCH',
  'Programada': 'DAPPR',
  'En preparación': 'INPROG',
  'En ruta': 'INPROG',
  'En terreno': 'INPROG',
  'En ejecución': 'INPROG',
  'Devuelta a ejecución': 'INPROG',
  'Reabierta': 'INPROG',
  'En espera de repuesto': 'HOLD',
  'En espera de cliente': 'HOLD',
  'Bloqueada': 'HOLD',
  'Lista para revisión': 'FDCOMP',
  'Finalizada': 'FDCOMP',
  'En revisión Supervisor': 'RSALOR',
  'En revisión Coordinador': 'RSALOR',
  'En revisión HSE': 'RSALOR',
  'En revisión Calidad': 'RSALOR',
  'Pendiente aprobación Jefe O&M': 'RSALOR',
  'Cerrada': 'CLOSED',
  'Cancelada': 'CAN',
};

export const ALL_ESTADOS = Object.keys(ESTADO_TO_SOFTWRENCH) as OTEstado[];

/** 17G: estados del flujo vigente; son los únicos que se ofrecen como destino en los selectores. */
export const ESTADOS_FLUJO: OTEstado[] = [
  'Nueva', 'Por asignar', 'Asignada', 'Programada', 'En progreso', 'Pausada',
  'Por revisar', 'Revisión QA', 'Devuelta a ejecución', 'Completada', 'Reabierta', 'Cancelada',
];

/** Estados heredados: siguen siendo válidos en datos existentes e importados, pero no se ofrecen como destino. */
export const ESTADOS_HEREDADOS: OTEstado[] = ALL_ESTADOS.filter(e => !ESTADOS_FLUJO.includes(e));

// ---------- Consultas por grupo (usar estas en lugar de comparar nombres de estado) ----------
type EstadoLike = OTEstado | string | undefined | null;
const codeOf = (estado: EstadoLike) => (estado ? ESTADO_TO_SOFTWRENCH[estado as OTEstado] : undefined);
/** Completada (o "Cerrada" de datos antiguos): cuenta para indicadores. */
export const esCompletada = (estado: EstadoLike) => codeOf(estado) === 'CLOSED';
export const esCancelada = (estado: EstadoLike) => codeOf(estado) === 'CAN';
/** Completada o cancelada: ya no hay trabajo pendiente. */
export const esFinal = (estado: EstadoLike) => esCompletada(estado) || esCancelada(estado);
export const esActiva = (estado: EstadoLike) => Boolean(codeOf(estado)) && !esFinal(estado);
export const enProgreso = (estado: EstadoLike) => codeOf(estado) === 'INPROG';
export const esPausada = (estado: EstadoLike) => codeOf(estado) === 'HOLD';
export const esPorAprobar = (estado: EstadoLike) => codeOf(estado) === 'WAPPR';
/** "Por asignar": sin técnico, espera que supervisión la asigne. */
export const esPorAsignar = (estado: EstadoLike) => estado === 'Por asignar';
/** Terminada en terreno y en revisión del supervisor (incluye los estados de revisión heredados). */
export const esPorRevisar = (estado: EstadoLike) => codeOf(estado) === 'FDCOMP' || codeOf(estado) === 'RSALOR';
export const esRevisionQA = (estado: EstadoLike) => codeOf(estado) === 'RQARVW';
/** Terminada en terreno, aún sin completar (Por revisar o Revisión QA). */
export const esTerminadaEnTerreno = (estado: EstadoLike) => esPorRevisar(estado) || esRevisionQA(estado);
/** Ya pasó por terreno: terminada, en revisión o completada. */
export const esEjecutada = (estado: EstadoLike) => esTerminadaEnTerreno(estado) || esCompletada(estado);
/** Lista para empezar (Por asignar, Asignada o Programada). */
export const esPorEjecutar = (estado: EstadoLike) => codeOf(estado) === 'RTBSCH' || codeOf(estado) === 'DAPPR';

/** Transiciones permitidas entre grupos SoftWrench (dentro del mismo grupo se permite, salvo excepciones). */
const ALLOWED_GROUP_TRANSITIONS: Record<SoftwrenchCode, SoftwrenchCode[]> = {
  WAPPR: ['RTBSCH', 'DAPPR', 'CAN'],
  RTBSCH: ['WAPPR', 'DAPPR', 'INPROG', 'HOLD', 'CAN'],
  DAPPR: ['WAPPR', 'RTBSCH', 'INPROG', 'HOLD', 'CAN'],
  INPROG: ['RTBSCH', 'DAPPR', 'HOLD', 'FDCOMP', 'RQARVW', 'RSALOR', 'CAN'],
  HOLD: ['RTBSCH', 'DAPPR', 'INPROG', 'CAN'],
  // Desde lo terminado, volver a INPROG solo con 'Devuelta a ejecución' (ver isTransitionAllowed)
  FDCOMP: ['INPROG', 'RQARVW', 'RSALOR', 'CLOSED'],
  RQARVW: ['INPROG', 'CLOSED'],
  RSALOR: ['INPROG', 'RQARVW', 'CLOSED'],
  CLOSED: ['INPROG'], // solo vía 'Reabierta'
  CAN: [],
};

const ROLES_REAPERTURA: RoleType[] = ['SUPER_ADMIN_ORBI', 'JEFE_OM'];
const ROLES_CANCELACION: RoleType[] = ['SUPER_ADMIN_ORBI', 'JEFE_OM', 'GERENCIA', 'COORDINADOR_OM'];
/** Estados a los que no se entra sin técnico responsable. */
const REQUIEREN_TECNICO: OTEstado[] = ['Asignada', 'Programada', 'En progreso'];

/** Día (AAAA-MM-DD) en Chile, como `diaOperacion` de plazos (sin importarlo, para no crear un ciclo). */
function diaChile(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return iso.slice(0, 10);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));
}

/**
 * 17G: estado con el que nace una OT creada a mano.
 * Gasto extra → "Nueva" (espera jefatura); sin técnico → "Por asignar"; con técnico → "Asignada",
 * o "Programada" si trae fecha programada.
 */
export function estadoInicial(ot: Pick<OT, 'responsable' | 'fechaProgramada' | 'requiereAprobacionJefatura'>): OTEstado {
  if (ot.requiereAprobacionJefatura) return 'Nueva';
  if (!ot.responsable?.trim()) return 'Por asignar';
  return ot.fechaProgramada ? 'Programada' : 'Asignada';
}

export interface TransitionContext {
  usuario: string;
  rol: RoleType;
  comentario?: string;
  /** Escalamientos abiertos ligados a la OT (bloquean el término si son Alta/Crítica). */
  escalaciones?: { otVinculada?: string; criticidad: string; estado: string }[];
  /** Fecha de la transición; por defecto ahora. Útil para pruebas. */
  ahora?: Date;
}

export type TransitionResult =
  | { ok: true; ot: OT }
  | { ok: false; error: string };

export function softwrenchCodeOf(estado: OTEstado | string): SoftwrenchCode | undefined {
  return ESTADO_TO_SOFTWRENCH[estado as OTEstado];
}

export function isTransitionAllowed(from: OTEstado, to: OTEstado): boolean {
  if (from === to) return false;
  const fromCode = softwrenchCodeOf(from);
  const toCode = softwrenchCodeOf(to);
  if (!fromCode || !toCode) return false;
  if (fromCode === 'CLOSED') return to === 'Reabierta';
  // 'Reabierta' solo desde una OT completada
  if (to === 'Reabierta') return false;
  const terminada = fromCode === 'FDCOMP' || fromCode === 'RSALOR' || fromCode === 'RQARVW';
  // 'Devuelta a ejecución' solo desde lo terminado; y lo terminado vuelve a terreno solo devuelto
  if (to === 'Devuelta a ejecución') return terminada;
  if (terminada && toCode === 'INPROG') return false;
  if (fromCode === toCode) return true;
  return ALLOWED_GROUP_TRANSITIONS[fromCode].includes(toCode);
}

/** Estados destino válidos desde el estado actual (para poblar selectores): solo los del flujo vigente. */
export function nextEstados(from: OTEstado): OTEstado[] {
  return ESTADOS_FLUJO.filter(to => isTransitionAllowed(from, to));
}

function hasEvidence(ot: OT): boolean {
  return Boolean(
    ot.evidencia ||
    (ot.evidencias && ot.evidencias.length > 0) ||
    (ot.evidencePack && ot.evidencePack.length > 0)
  );
}

/** Reglas para declarar terminado el trabajo en terreno ("Por revisar" o "Revisión QA"). */
export function executionBlockers(ot: OT): string[] {
  const errors: string[] = [];
  if (ot.requiereChecklist !== false && ot.checklistExecution && ot.checklistExecution.some(c => !c.completado && !c.noAplica)) {
    errors.push('El checklist de ejecución está incompleto.');
  }
  // Fase 3: preguntas de plantilla marcadas "requiere foto" no se dan por hechas sin su foto
  const sinFoto = (ot.checklistExecution || []).filter(c => c.templateId && c.evidenciaRequerida && c.completado && !(c.fotos && c.fotos.length));
  if (sinFoto.length) {
    errors.push(`Falta la foto en ${sinFoto.length} pregunta(s) del checklist (p. ej. "${sinFoto[0].item}").`);
  }
  if (ot.requiereEvidencia && !hasEvidence(ot)) {
    errors.push('Falta subir evidencia fotográfica o documental.');
  }
  if (!ot.hhReales || ot.hhReales <= 0) {
    errors.push('Las horas hombre registradas deben ser mayores a 0.');
  }
  if (ot.requiereAST && !ot.astFirmado) {
    errors.push('Falta la firma de la AST.');
  }
  if (ot.bloqueada) {
    errors.push('La OT tiene un bloqueo operativo activo.');
  }
  return errors;
}

/**
 * Reglas adicionales para dejar la OT "Completada" (CLOSED).
 * 17G: ya no se exigen tres firmas ni la aprobación del Jefe O&M para OTs críticas:
 * un supervisor completa solo. Se mantienen HSE, Calidad, escalamientos y codificación de falla.
 */
export function closureBlockers(ot: OT, ctx: Pick<TransitionContext, 'escalaciones'> = {}): string[] {
  const errors = executionBlockers(ot);
  if (ot.requiereValidacionHSE && ot.validacionHSE !== 'Aprobado') {
    errors.push('Validación HSE pendiente o rechazada.');
  }
  if (ot.requiereValidacionCalidad && ot.validacionCalidad !== 'Aprobado') {
    errors.push('Validación de Calidad pendiente o rechazada.');
  }
  const escalamientoCritico = ctx.escalaciones?.some(
    esc => esc.otVinculada === ot.codigo &&
      (esc.criticidad === 'Crítica' || esc.criticidad === 'Alta') &&
      esc.estado !== 'Resuelto' && esc.estado !== 'Cerrado'
  );
  if (escalamientoCritico) {
    errors.push('Existe un escalamiento Alta/Crítica abierto para esta OT.');
  }
  if (requiresFailureCode(ot.tipo)) {
    const f = ot.codigoFalla;
    if (!f || !f.problema || !f.causa || !f.accion) {
      errors.push('Una OT correctiva necesita la codificación de falla (problema, causa y acción).');
    }
  }
  return errors;
}

/** 17G: quién puede completar o devolver una OT según la etapa de revisión en que está. */
export function rolesQueRevisan(estado: OTEstado): RoleType[] {
  return esRevisionQA(estado) ? ROLES_REVISION_QA : ROLES_REVISION;
}

/**
 * Única puerta de entrada para cambiar el estado de una OT.
 * `patch` permite aplicar en la misma operación los campos que acompañan la transición
 * (diagnóstico, HH, motivo de devolución…); las reglas se evalúan sobre la OT ya parchada.
 */
export function transitionOT(
  ot: OT,
  to: OTEstado,
  ctx: TransitionContext,
  patch: Partial<OT> = {}
): TransitionResult {
  const from = ot.estado;
  if (!softwrenchCodeOf(to)) {
    return { ok: false, error: `Estado desconocido: "${to}".` };
  }
  if (!isTransitionAllowed(from, to)) {
    return { ok: false, error: `Transición no permitida: "${from}" → "${to}".` };
  }

  const candidate: OT = { ...ot, ...patch };
  const toCode = softwrenchCodeOf(to)!;
  const fromCode = softwrenchCodeOf(from)!;
  const comentarioUsuario = ctx.comentario?.trim() || '';
  const now = (ctx.ahora ?? new Date()).toISOString();
  const desdeTerminada = fromCode === 'FDCOMP' || fromCode === 'RSALOR' || fromCode === 'RQARVW';

  if (to === 'Reabierta' && !ROLES_REAPERTURA.includes(ctx.rol)) {
    return { ok: false, error: 'Solo el Jefe de terreno o el Administrador pueden reabrir una OT completada.' };
  }
  if (toCode === 'CAN' && !ROLES_CANCELACION.includes(ctx.rol)) {
    return { ok: false, error: 'Tu rol no puede cancelar OTs.' };
  }
  // Volver a "Por aprobar" deshace la aprobación: solo jefatura
  if (toCode === 'WAPPR' && fromCode !== 'WAPPR' && !ROLES_APROBACION.includes(ctx.rol)) {
    return { ok: false, error: 'Solo jefatura puede devolver una OT a aprobación.' };
  }
  // 17G: aprobar = sacar de "Nueva" (gasto extra) hacia el trabajo; solo jefatura
  if (fromCode === 'WAPPR' && toCode !== 'WAPPR' && toCode !== 'CAN') {
    if (!ROLES_APROBACION.includes(ctx.rol)) {
      return { ok: false, error: 'Solo jefatura (Jefe de terreno o Gerencia) puede aprobar una OT con gasto extra.' };
    }
    candidate.aprobadaPor = ctx.usuario;
    candidate.fechaAprobacion = now;
  }
  // 17G: asignar una OT "Por asignar" es de supervisión (también coordinación, planificación y jefatura)
  if (from === 'Por asignar' && toCode !== 'CAN' && toCode !== 'WAPPR' && !ROLES_ASIGNACION.includes(ctx.rol)) {
    return { ok: false, error: 'Asignar el técnico de una OT "Por asignar" corresponde a supervisión.' };
  }
  if (REQUIEREN_TECNICO.includes(to) && !candidate.responsable?.trim()) {
    return { ok: false, error: `Asigna un técnico responsable antes de pasar la OT a "${to}".` };
  }

  // Terminar el trabajo en terreno: "Por revisar" (o estado heredado de revisión) o "Revisión QA"
  const terminaEnTerreno = (toCode === 'FDCOMP' || toCode === 'RSALOR' || toCode === 'RQARVW') && !desdeTerminada;
  if (terminaEnTerreno) {
    if (!ROLES_EJECUCION.includes(ctx.rol)) {
      return { ok: false, error: 'Tu rol no ejecuta trabajos en terreno: el técnico o el supervisor marcan la OT como terminada.' };
    }
    const errors = executionBlockers(candidate);
    if (errors.length) return { ok: false, error: `No se puede marcar como terminada: ${errors.join(' ')}` };
  }
  // Acciones de revisión sobre lo terminado: pasar a QA, completar o devolver
  if (desdeTerminada) {
    const roles = rolesQueRevisan(from);
    if (!roles.includes(ctx.rol)) {
      return {
        ok: false,
        error: fromCode === 'RQARVW'
          ? 'Solo supervisión, coordinación, el analista O&M o jefatura resuelven una Revisión QA.'
          : 'Solo el supervisor de terreno o jefatura revisan una OT terminada.',
      };
    }
  }
  if (toCode === 'RQARVW') {
    const motivo = comentarioUsuario || patch.motivoQA?.trim() || '';
    if (motivo.length < 5) {
      return { ok: false, error: 'Describe el problema que requiere revisión QA (al menos 5 caracteres).' };
    }
    candidate.motivoQA = motivo.slice(0, 2000);
  }
  if (to === 'Devuelta a ejecución') {
    const motivo = comentarioUsuario || candidate.motivoDevolucion?.trim() || '';
    if (!motivo) return { ok: false, error: 'Indica el motivo para devolver la OT a terreno.' };
    if (!patch.motivoDevolucion) candidate.motivoDevolucion = motivo.slice(0, 2000);
  }
  if (toCode === 'HOLD') {
    // Como en Maximo/SoftWrench: toda pausa lleva su motivo codificado
    const code = candidate.motivoEsperaCodigo || implicitWaitCode(to);
    if (!code) return { ok: false, error: 'Indica el motivo de la pausa (código) antes de pausar la OT.' };
    candidate.motivoEsperaCodigo = code;
  } else if (fromCode === 'HOLD') {
    // Al retomar el trabajo, el motivo de la pausa queda en el historial; la próxima pausa pide uno nuevo
    candidate.motivoEsperaCodigo = undefined;
  }
  if (toCode === 'CLOSED') {
    const errors = closureBlockers(candidate, ctx);
    if (errors.length) return { ok: false, error: `No se puede completar: ${errors.join(' ')}` };
    // Queda registrado quién completó y en qué etapa (historial y aprobaciones)
    candidate.completadaPor = ctx.usuario;
    if (!patch.fechaCierre) candidate.fechaCierre = diaChile(now);
    candidate.approvals = [
      ...(candidate.approvals ?? []),
      { rol: fromCode === 'RQARVW' ? 'Revisión QA' : 'Supervisor', nombre: ctx.usuario, fecha: now, comentario: comentarioUsuario || `Completada (${fromCode === 'RQARVW' ? 'revisión QA' : 'revisión del supervisor'})` },
    ];
  }

  const comentarioBase = comentarioUsuario || `Cambio de estado a ${to}`;
  const comentario = toCode === 'HOLD' && candidate.motivoEsperaCodigo && !comentarioBase.includes(candidate.motivoEsperaCodigo)
    ? `${comentarioBase} (motivo: ${candidate.motivoEsperaCodigo})` : comentarioBase;

  const updated: OT = {
    ...candidate,
    estado: to,
    avance: toCode === 'FDCOMP' || toCode === 'RSALOR' || toCode === 'RQARVW' || toCode === 'CLOSED' ? 100 : candidate.avance,
    lifecycleHistory: [
      ...(ot.lifecycleHistory || []),
      { estadoAnterior: from, estadoNuevo: to, fecha: now, usuario: ctx.usuario, comentario },
    ],
    historialCambios: [
      ...(candidate.historialCambios || []),
      { fecha: now, usuario: ctx.usuario, accion: 'Transición Estado', detalle: `${from} → ${to}. ${comentario}` },
    ],
  };
  return { ok: true, ot: updated };
}
