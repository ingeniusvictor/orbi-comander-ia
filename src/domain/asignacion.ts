/**
 * MÓDULO 17G — Bandeja "Por asignar".
 *
 * OTs sin técnico (creadas por el analista O&M, por un hallazgo en terreno, por una alarma del SCADA
 * o por quien no conoce la cuadrilla) llegan al supervisor de la planta para que las asigne.
 */
import type { OT, Planta } from '../types';
import { esPorAsignar, transitionOT, type TransitionContext, type TransitionResult } from './otStateMachine';

function normalizar(s?: string): string {
  return (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
}

/** Supervisor a cargo de la OT: el de la OT o, si no tiene, el de su planta. */
export function supervisorDe(ot: OT, plantas: Pick<Planta, 'id' | 'supervisor'>[] = []): string {
  return ot.supervisorTerreno || ot.supervisor || plantas.find(p => p.id === ot.plantaId)?.supervisor || '';
}

export function esDeSupervisor(ot: OT, supervisor: string, plantas: Pick<Planta, 'id' | 'supervisor'>[] = []): boolean {
  const yo = normalizar(supervisor);
  return Boolean(yo) && normalizar(supervisorDe(ot, plantas)) === yo;
}

function diasDesde(fecha: string | undefined, ahora: Date): number {
  if (!fecha) return 0;
  const t = Date.parse(fecha.length <= 10 ? `${fecha}T12:00:00` : fecha);
  return Number.isNaN(t) ? 0 : Math.max(0, Math.floor((ahora.getTime() - t) / 86_400_000));
}

/** Desde cuándo espera asignación (la última vez que entró a "Por asignar"). */
export function inicioPorAsignar(ot: OT): string | undefined {
  const h = [...(ot.lifecycleHistory ?? [])].reverse().find(e => e.estadoNuevo === 'Por asignar');
  return h?.fecha ?? ot.lifecycleHistory?.[0]?.fecha ?? ot.fechaInicio;
}

export interface FilaPorAsignar {
  ot: OT;
  dias: number;
  supervisor: string;
}

/** OTs "Por asignar", las que más esperan primero. */
export function pendientesDeAsignar(ots: OT[], plantas: Pick<Planta, 'id' | 'supervisor'>[] = [], ahora = new Date()): FilaPorAsignar[] {
  return ots
    .filter(o => esPorAsignar(o.estado))
    .map(ot => ({ ot, dias: diasDesde(inicioPorAsignar(ot), ahora), supervisor: supervisorDe(ot, plantas) }))
    .sort((a, b) => b.dias - a.dias);
}

/** Asigna el técnico (y la fecha, si se indica): queda "Programada" con fecha o "Asignada" sin ella. */
export function asignarOT(ot: OT, tecnico: string, fecha: string | undefined, ctx: TransitionContext): TransitionResult {
  const t = tecnico.trim();
  if (!t) return { ok: false, error: 'Elige el técnico responsable.' };
  const patch: Partial<OT> = { responsable: t, tecnicoAsignado: t };
  if (fecha) {
    patch.fechaProgramada = fecha;
    patch.fechaInicio = fecha;
  }
  return transitionOT(ot, fecha ? 'Programada' : 'Asignada', { ...ctx, comentario: ctx.comentario || `Asignada a ${t}${fecha ? ` para el ${fecha}` : ''}` }, patch);
}
