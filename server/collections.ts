/**
 * MÓDULO 17A — Fase 1: colecciones compartidas.
 *
 * Datos que antes vivían solo en el navegador de cada persona (inventario, movimientos, PTW,
 * escalamientos, hallazgos HSE, planificación...). El servidor guarda una copia por colección
 * con número de versión; el cliente la refleja en localStorage para que los módulos existentes
 * sigan funcionando sin cambios.
 *
 * Política por colección: quién puede escribirla y para qué roles solo se permite AGREGAR
 * (no modificar ni borrar lo existente; por ejemplo, un técnico crea escalamientos pero no los cierra).
 */
import type { RoleType } from '../src/types';
import { STORAGE_KEYS } from '../src/data/storage';
import { ROLES_TERRENO, esPersonalTerreno } from '../src/data/rolesConfig';

const MGMT: RoleType[] = ['SUPER_ADMIN_ORBI', 'GERENCIA', 'JEFE_OM', 'COORDINADOR_OM'];
const SUPERVISION: RoleType[] = [...MGMT, 'SUPERVISOR_TERRENO', 'PLANIFICACION'];
/** Personal de terreno (técnico e ingeniero): mismo trabajo y mismos límites. */
const TECH: RoleType[] = [...ROLES_TERRENO];
const OPERATIVOS: RoleType[] = [...SUPERVISION, ...TECH, 'HSE', 'CALIDAD', 'COMISIONAMIENTO'];
const PLANNERS: RoleType[] = [...MGMT, 'PLANIFICACION'];
/** 17G: analista O&M y centro de control leen todo; reportan escalamientos y hallazgos, no tocan inventario ni maestros. */
const MONITOREO: RoleType[] = ['ANALISTA_OM', 'CENTRO_CONTROL'];

/** Fase 2: maestros CMMS. */
export const CMMS_KEYS = {
  ASSETS: 'orbi_cmms_assets_v1',
  TEMPLATES: 'orbi_cmms_checklist_templates_v1',
  PLANS: 'orbi_cmms_pm_plans_v1',
  CODES: 'orbi_cmms_codes_v1',
} as const;

interface CollectionPolicy {
  write: RoleType[];
  /** Para estos roles solo se aceptan elementos nuevos; lo existente debe quedar intacto. */
  appendOnlyFor?: RoleType[];
}

export const SHARED_COLLECTIONS: Record<string, CollectionPolicy> = {
  [STORAGE_KEYS.PLANTAS]: { write: MGMT },
  [STORAGE_KEYS.HSE_CALIDAD]: { write: [...SUPERVISION, ...TECH, 'HSE', 'CALIDAD', ...MONITOREO], appendOnlyFor: TECH },
  [STORAGE_KEYS.PLANIFICACION]: { write: SUPERVISION },
  [STORAGE_KEYS.VEHICULOS]: { write: SUPERVISION },
  [STORAGE_KEYS.RECURSOS_PERSONAS]: { write: SUPERVISION },
  [STORAGE_KEYS.DB_REPUESTOS]: { write: SUPERVISION },
  [STORAGE_KEYS.DB_HERRAMIENTAS]: { write: SUPERVISION },
  [STORAGE_KEYS.DB_ESCALAMIENTOS]: { write: [...OPERATIVOS, ...MONITOREO], appendOnlyFor: TECH },
  [STORAGE_KEYS.DB_PTW]: { write: OPERATIVOS },
  [STORAGE_KEYS.DB_INVENTORY]: { write: OPERATIVOS },
  [STORAGE_KEYS.DB_INVENTORY_MOVEMENTS]: { write: OPERATIVOS, appendOnlyFor: TECH },
  // Las bitácoras locales de Vista Terreno (evidencias, ejecución, checklist, bloqueos, solicitudes de cierre)
  // no se comparten: duplican datos que ya viajan en la OT y crecerían sin límite.
  [CMMS_KEYS.ASSETS]: { write: PLANNERS },
  [CMMS_KEYS.TEMPLATES]: { write: PLANNERS },
  [CMMS_KEYS.PLANS]: { write: PLANNERS },
  [CMMS_KEYS.CODES]: { write: MGMT },
};

export const MAX_COLLECTION_BYTES = 2 * 1024 * 1024;

export function isSharedCollection(name: string): boolean {
  return Object.prototype.hasOwnProperty.call(SHARED_COLLECTIONS, name);
}

export function canWriteCollection(name: string, role: RoleType): boolean {
  return isSharedCollection(name) && SHARED_COLLECTIONS[name].write.includes(role);
}

/** El cliente de solo lectura ve únicamente el catastro de plantas. */
export function canReadCollection(name: string, role: RoleType): boolean {
  if (role === 'LECTURA_CLIENTE') return name === STORAGE_KEYS.PLANTAS;
  // El técnico no recibe datos del personal, la planificación de todos, la flota ni los planes:
  // su app no los usa y exponían datos de otras personas.
  if (esPersonalTerreno(role) && SIN_LECTURA_TECNICO.has(name)) return false;
  return isSharedCollection(name);
}

const SIN_LECTURA_TECNICO = new Set<string>([
  STORAGE_KEYS.RECURSOS_PERSONAS, STORAGE_KEYS.PLANIFICACION, STORAGE_KEYS.VEHICULOS, CMMS_KEYS.PLANS,
]);

/** Verifica la regla "solo agregar": cada elemento existente debe seguir presente y sin cambios. */
export function violatesAppendOnly(name: string, role: RoleType, previous: unknown, next: unknown[]): boolean {
  if (!SHARED_COLLECTIONS[name]?.appendOnlyFor?.includes(role)) return false;
  if (!Array.isArray(previous)) return false;
  const remaining = new Map<string, number>();
  for (const item of next) {
    const k = JSON.stringify(item);
    remaining.set(k, (remaining.get(k) ?? 0) + 1);
  }
  for (const item of previous) {
    const k = JSON.stringify(item);
    const n = remaining.get(k) ?? 0;
    if (n === 0) return true;
    remaining.set(k, n - 1);
  }
  return false;
}

/** Campos de un ítem de inventario que un técnico cambia al consumir o devolver un repuesto. */
const INVENTARIO_CAMPOS_TECNICO = new Set(['stockActual', 'estado', 'ultimaActualizacion']);

/**
 * Reglas del inventario O&M que el servidor revalida (antes solo las aplicaba la pantalla):
 * - Ningún rol deja un stock negativo o no numérico ("Stock insuficiente en esta planta").
 * - Un técnico solo cambia el stock de ítems de plantas donde tiene OTs asignadas; no agrega,
 *   no borra ni modifica la ficha del ítem.
 * Devuelve el error o null si el cambio es válido.
 */
export function validarEscrituraInventario(role: RoleType, previous: unknown, next: unknown[], plantasDelTecnico: Set<string>): string | null {
  for (const it of next as Record<string, unknown>[]) {
    const stock = it?.stockActual;
    if (typeof stock !== 'number' || !Number.isFinite(stock) || stock < 0) {
      return `Stock inválido para ${String(it?.codigo ?? 'un ítem')}: no puede quedar negativo.`;
    }
  }
  if (!esPersonalTerreno(role)) return null;
  const prev = (Array.isArray(previous) ? previous : []) as Record<string, unknown>[];
  const nextById = new Map((next as Record<string, unknown>[]).map(i => [String(i.id ?? i.codigo), i]));
  if (nextById.size !== next.length || next.length !== prev.length) return 'Un técnico no puede agregar ni quitar repuestos del inventario.';
  for (const antes of prev) {
    const despues = nextById.get(String(antes.id ?? antes.codigo));
    if (!despues) return 'Un técnico no puede agregar ni quitar repuestos del inventario.';
    const cambiados = [...new Set([...Object.keys(antes), ...Object.keys(despues)])]
      .filter(k => JSON.stringify(antes[k]) !== JSON.stringify(despues[k]));
    if (!cambiados.length) continue;
    if (cambiados.some(k => !INVENTARIO_CAMPOS_TECNICO.has(k))) return 'Un técnico solo puede registrar consumos o devoluciones de stock.';
    if (!plantasDelTecnico.has(String(antes.plantaId))) return 'Solo puedes mover stock de la planta de tus OTs asignadas.';
  }
  return null;
}

// ---------------- Permisos de trabajo (PTW) ----------------

/** Firmas que solo puede poner o cambiar supervisión (abrir y cerrar el permiso es responsabilidad suya). */
const PTW_FIRMAS_SUPERVISOR = ['firmaAperturaSupervisor', 'firmaAperturaSupervisorFecha', 'firmaCierreSupervisor', 'firmaCierreSupervisorFecha', 'listoSharePoint'];
/** Lo único que un técnico puede cambiar de un permiso en el que participa. */
const PTW_CAMPOS_TECNICO = new Set([
  'tecnicoConfirmaEPP', 'tecnicoConfirmaRecomendaciones', 'tecnicoConfirmaHerramientas',
  'firmaAperturaTecnico', 'firmaAperturaTecnicoFecha', 'firmaCierreTecnico', 'firmaCierreTecnicoFecha',
  'comentariosFinales', 'estado',
]);
/** Estados a los que un técnico puede llevar un permiso (sus propias firmas; aprobar o rechazar es de supervisión). */
const PTW_ESTADOS_TECNICO = new Set(['Apertura firmada', 'En ejecución', 'Pendiente cierre', 'Cierre firmado', 'En revisión supervisor']);

const nombreNorm = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

/**
 * Antes cualquier rol operativo podía reescribir la lista completa de permisos: un técnico podía
 * marcar firmas de supervisor, aprobar permisos o borrar los de otros. Reglas:
 *  - Las firmas de supervisor y la aprobación solo las pone supervisión.
 *  - Un técnico no crea ni borra permisos, y solo cambia sus confirmaciones, sus firmas y el avance
 *    de los permisos en que figura en la cuadrilla.
 */
export function validarEscrituraPtw(role: RoleType, nombre: string, previous: unknown, next: unknown[]): string | null {
  const prev = (Array.isArray(previous) ? previous : []) as Record<string, unknown>[];
  const prevById = new Map(prev.map(p => [String(p.id ?? p.codigo), p]));
  const esSupervision = SUPERVISION.includes(role);
  for (const p of next as Record<string, unknown>[]) {
    const antes = prevById.get(String(p?.id ?? p?.codigo)) ?? {};
    const cambiados = [...new Set([...Object.keys(antes), ...Object.keys(p ?? {})])].filter(k => JSON.stringify(antes[k]) !== JSON.stringify(p[k]));
    if (!esSupervision && cambiados.some(k => PTW_FIRMAS_SUPERVISOR.includes(k))) return 'Solo supervisión puede firmar la apertura o el cierre de un permiso como supervisor.';
    if (!esSupervision && cambiados.includes('estado') && ['Aprobado', 'Rechazado / corregir'].includes(String(p.estado))) return 'Solo supervisión puede aprobar o devolver un permiso.';
  }
  if (!esPersonalTerreno(role)) return null;
  const nextById = new Map((next as Record<string, unknown>[]).map(p => [String(p.id ?? p.codigo), p]));
  if (nextById.size !== next.length || next.length !== prev.length || prev.some(p => !nextById.has(String(p.id ?? p.codigo)))) {
    return 'Un técnico no puede crear ni borrar permisos de trabajo.';
  }
  for (const antes of prev) {
    const despues = nextById.get(String(antes.id ?? antes.codigo))!;
    const cambiados = [...new Set([...Object.keys(antes), ...Object.keys(despues)])].filter(k => JSON.stringify(antes[k]) !== JSON.stringify(despues[k]));
    if (!cambiados.length) continue;
    const cuadrilla = Array.isArray(antes.tecnicos) ? (antes.tecnicos as unknown[]).map(nombreNorm) : [];
    if (!cuadrilla.includes(nombreNorm(nombre))) return 'Solo puedes firmar permisos en los que figuras en la cuadrilla.';
    if (cambiados.some(k => !PTW_CAMPOS_TECNICO.has(k))) return 'Un técnico solo puede confirmar y firmar su parte del permiso.';
    if (cambiados.includes('estado') && !PTW_ESTADOS_TECNICO.has(String(despues.estado))) return 'Ese cambio de estado del permiso corresponde a supervisión.';
  }
  return null;
}
