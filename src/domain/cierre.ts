/**
 * MÓDULO 17G — Bandeja "Por revisar" (antes "Cola de cierre" del 17B).
 *
 * En SoftWrench, en 90 días quedaron 500 OTs ejecutadas sin cerrar (FDCOMP) y el cierre tarda
 * de 8 a 10 días. En el flujo real no hay tres firmas: el supervisor de terreno revisa lo que
 * terminó su gente y lo deja "Completada"; si el técnico encontró un problema más complejo, la OT
 * pasa por "Revisión QA" y la resuelve supervisión, coordinación o el analista O&M.
 * Aquí cada OT terminada muestra cuántos días lleva esperando, en qué etapa está y qué le falta.
 * Cada OT se completa por separado con la máquina de estados; el servidor vuelve a validar.
 */
import type { OT, RoleType } from '../types';
import { transitionOT, closureBlockers, esPorRevisar, esRevisionQA, esTerminadaEnTerreno, rolesQueRevisan, type TransitionContext, type TransitionResult } from './otStateMachine';
import { fechaEjecucion } from './plazos';

export type EtapaRevision = 'Supervisor' | 'QA';

/** Días máximos recomendados entre el término en terreno y la OT completada. */
export const META_CIERRE_DIAS = 3;

export const ETAPAS_REVISION: Record<EtapaRevision, string> = {
  Supervisor: 'Revisión del supervisor',
  QA: 'Revisión QA',
};

/** Etapa de revisión de una OT terminada en terreno, o null si no está terminada. */
export function etapaRevision(ot: OT): EtapaRevision | null {
  if (esRevisionQA(ot.estado)) return 'QA';
  if (esPorRevisar(ot.estado)) return 'Supervisor';
  return null;
}

/** ¿Este rol puede completar o devolver una OT en esta etapa? */
export function puedeRevisar(etapa: EtapaRevision, rol: RoleType): boolean {
  return rolesQueRevisan(etapa === 'QA' ? 'Revisión QA' : 'Por revisar').includes(rol);
}

function diasEntre(desde: string, hasta: string): number {
  return Math.max(0, Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 86_400_000));
}

export interface FilaRevision {
  ot: OT;
  /** Día en que quedó terminada en terreno. */
  ejecutada?: string;
  /** Días esperando desde el término en terreno. */
  dias: number;
  etapa: EtapaRevision;
  /** Lo que impediría completarla hoy (checklist, fotos, HH, validaciones, falla...). */
  bloqueos: string[];
}

/** OTs terminadas en terreno sin completar (Por revisar y Revisión QA), las que más esperan primero. */
export function colaDeRevision(ots: OT[], hoy: string, escalaciones: TransitionContext['escalaciones'] = []): FilaRevision[] {
  return ots
    .filter(ot => esTerminadaEnTerreno(ot.estado))
    .map(ot => {
      const ejecutada = fechaEjecucion(ot);
      return { ot, ejecutada, dias: ejecutada ? diasEntre(ejecutada, hoy) : 0, etapa: etapaRevision(ot)!, bloqueos: closureBlockers(ot, { escalaciones }) };
    })
    .sort((a, b) => b.dias - a.dias);
}

/** Deja la OT "Completada" (un solo paso). La máquina de estados registra quién y en qué etapa. */
export function completarOT(ot: OT, ctx: TransitionContext): TransitionResult {
  const etapa = etapaRevision(ot);
  if (!etapa) return { ok: false, error: `La OT ${ot.codigo} no está terminada en terreno (estado ${ot.estado}).` };
  const comentario = ctx.comentario?.trim() || `Completada desde ${ETAPAS_REVISION[etapa].toLowerCase()}.`;
  const patch: Partial<OT> = etapa === 'QA' ? {} : { comentarioSupervisor: comentario };
  return transitionOT(ot, 'Completada', { ...ctx, comentario }, patch);
}

/** Devuelve la OT a terreno con su motivo. */
export function devolverATerreno(ot: OT, motivo: string, ctx: TransitionContext): TransitionResult {
  const m = motivo.trim();
  if (!m) return { ok: false, error: 'Indica el motivo para devolver la OT a terreno.' };
  return transitionOT(ot, 'Devuelta a ejecución', { ...ctx, comentario: m }, { motivoDevolucion: m, comentarioDevolucion: m });
}

/** El supervisor encuentra un problema mayor y pasa la OT a Revisión QA. */
export function pasarARevisionQA(ot: OT, motivo: string, ctx: TransitionContext): TransitionResult {
  return transitionOT(ot, 'Revisión QA', { ...ctx, comentario: motivo });
}

export interface ResumenRevision {
  total: number;
  qa: number;
  sobreMeta: number;
  promedioDias: number | null;
}

export function resumirCola(filas: FilaRevision[]): ResumenRevision {
  const conFecha = filas.filter(f => f.ejecutada);
  return {
    total: filas.length,
    qa: filas.filter(f => f.etapa === 'QA').length,
    sobreMeta: filas.filter(f => f.dias > META_CIERRE_DIAS).length,
    promedioDias: conFecha.length ? Math.round((conFecha.reduce((s, f) => s + f.dias, 0) / conFecha.length) * 10) / 10 : null,
  };
}

// Compatibilidad con el nombre anterior de la bandeja
export const colaDeCierre = colaDeRevision;
export type FilaCierre = FilaRevision;
