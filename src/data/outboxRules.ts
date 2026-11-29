/**
 * Reglas puras de la cola de cambios de OTs (sin navegador, para poder probarlas).
 */
import type { OT, OTEstado } from '../types';

export interface PatchOp {
  kind: 'patch';
  codigo: string;
  baseVersion: number;
  changes: Partial<OT>;
  transition?: { to: OTEstado; comentario?: string };
}

/** Campos que el teléfono calcula solo por el cambio de estado (si el servidor lo rechaza, no se guardan). */
const DERIVADOS_DE_LA_TRANSICION = ['avance', 'aprobadaPor', 'fechaAprobacion', 'motivoEsperaCodigo'] as const;

/**
 * Cuando el servidor rechaza un cambio con transición por una regla de negocio (422: falta una foto,
 * HH, motivo…), el resto del trabajo hecho en terreno (checklist, diagnóstico, horas) no debe perderse:
 * se reenvía el mismo cambio sin la transición. Devuelve null si no hay nada que salvar.
 */
export function reintentoTrasRechazo<T extends { kind: string }>(op: T, status: number): (T & PatchOp) | null {
  if (op.kind !== 'patch' || status !== 422) return null;
  const p = op as unknown as T & PatchOp;
  if (!p.transition) return null;
  const changes: Record<string, unknown> = { ...p.changes };
  for (const k of DERIVADOS_DE_LA_TRANSICION) delete changes[k];
  if (Object.keys(changes).length === 0) return null;
  return { ...p, changes: changes as Partial<OT>, transition: undefined };
}

/**
 * 409 al modificar una OT significa que otro equipo la estaba guardando en ese instante: el cambio
 * no es inválido y se reintenta en el próximo ciclo (antes se descartaba y se perdía).
 * Al crear, 409 es un código repetido y sí es definitivo.
 */
export function esRechazoTransitorio(op: { kind: string }, status: number): boolean {
  return op.kind === 'patch' && status === 409;
}

/**
 * Tras guardar un cambio de una OT, los cambios siguientes de esa misma OT que siguen en la cola
 * (hechos sin señal sobre la versión anterior) pasan a basarse en la versión recién guardada.
 * Si no, el servidor veía sus campos como cambiados "después" y los descartaba como conflicto.
 */
export function rebasarSiguientes(cola: { kind: string; codigo: string; baseVersion?: number }[], codigo: string, version: number | undefined): void {
  if (typeof version !== 'number') return;
  for (const o of cola.slice(1)) {
    if (o.codigo === codigo && o.kind === 'patch') o.baseVersion = version;
  }
}
