/**
 * Piezas comunes de Vista Terreno (teléfono del técnico).
 *
 * Reglas de terreno (AGENTS.md, Fase 5): nada interactivo bajo 44 px, ningún texto bajo 12 px,
 * colores solo por tokens (funcionan en tema claro, oscuro y Modo sol) y una acción principal por paso.
 */
import React from 'react';
import { ChevronDown } from 'lucide-react';
import type { OT } from '../../types';
import { plazoDe, type Plazo } from '../../domain/plazos';

/** Campo de texto, número o selección de 44 px con letra de 16 px (evita el zoom automático del teléfono). */
export const campoClass =
  'w-full min-h-11 rounded-[var(--radius-control)] border border-line bg-surface px-3 text-base text-ink ' +
  'placeholder:text-ink-muted outline-none focus:border-accent';

export const areaClass = `${campoClass} py-2.5 resize-none`;

/** Etiqueta encima del campo. */
export function Campo({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-sm font-medium text-ink-muted">{label}</span>
      {children}
      {hint && <span className="block text-xs text-ink-muted">{hint}</span>}
    </label>
  );
}

/** Título del paso: "Paso 3 de 6" arriba y el nombre del paso grande. */
export function TituloPaso({ paso, total, titulo, descripcion }: { paso: number; total: number; titulo: string; descripcion?: string }) {
  return (
    <div className="space-y-1">
      <p className="text-sm font-medium text-ink-muted">Paso {paso} de {total}</p>
      <h2 className="text-xl font-semibold text-ink leading-tight">{titulo}</h2>
      {descripcion && <p className="text-sm text-ink-muted text-pretty">{descripcion}</p>}
    </div>
  );
}

/** Grupo de contenido sin caja: título pequeño y separación generosa. */
export function Seccion({ titulo, children, extra }: { titulo?: string; children: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <section className="space-y-3">
      {(titulo || extra) && (
        <div className="flex items-center justify-between gap-3">
          {titulo && <h3 className="text-sm font-semibold text-ink">{titulo}</h3>}
          {extra}
        </div>
      )}
      {children}
    </section>
  );
}

/** Contenido secundario plegado. El encabezado mide 44 px. */
export function Plegable({ titulo, resumen, abierto, children }: { titulo: string; resumen?: string; abierto?: boolean; children: React.ReactNode }) {
  return (
    <details open={abierto} className="group rounded-[var(--radius-card)] border border-line">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 text-sm font-semibold text-ink [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          {titulo}
          {resumen && <span className="ml-2 font-normal text-ink-muted">{resumen}</span>}
        </span>
        <ChevronDown className="h-5 w-5 shrink-0 text-ink-muted transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="space-y-4 border-t border-line px-4 py-4">{children}</div>
    </details>
  );
}

/**
 * Barra fija abajo con la acción principal del paso: siempre a mano con el pulgar,
 * aunque la lista sea larga.
 */
export function BarraAccion({ children }: { children: React.ReactNode }) {
  return (
    <div className="sticky bottom-0 z-20 -mx-4 mt-6 border-t border-line bg-surface px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="flex gap-2">{children}</div>
    </div>
  );
}

/** Color del estado de la OT: solo para lo que pide atención; el resto en gris. */
export function tonoEstado(estado: string): string {
  if (/Bloqueada|Devuelta|Rechazada|Revisión QA/i.test(estado)) return 'bg-danger/15 text-danger';
  if (/En terreno|En ejecución|En proceso|En progreso/i.test(estado)) return 'bg-info/15 text-info';
  if (/revisión|revisar|Finalizada|Ejecutada|Cerrada|Completada|aprobación/i.test(estado)) return 'bg-ok/15 text-ok';
  if (/espera|Pausada/i.test(estado)) return 'bg-warn/15 text-warn';
  return 'bg-surface-raised text-ink-muted';
}

export function EstadoOT({ estado }: { estado: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${tonoEstado(estado)}`}>
      {estado}
    </span>
  );
}

/** Texto y color del plazo para la bandeja ("Vence hoy", "3 días de atraso"). */
export function textoPlazo(ot: OT, hoy: string): { texto: string; tono: string; plazo: Plazo } | null {
  const plazo = plazoDe(ot, hoy);
  switch (plazo.estado) {
    case 'vencida':
      return { plazo, tono: 'text-danger', texto: `${plazo.atraso} ${plazo.atraso === 1 ? 'día' : 'días'} de atraso` };
    case 'por_vencer':
      return { plazo, tono: 'text-warn', texto: plazo.faltan === 0 ? 'Vence hoy' : plazo.faltan === 1 ? 'Vence mañana' : `Vence en ${plazo.faltan} días` };
    case 'a_tiempo':
      return { plazo, tono: 'text-ink-muted', texto: `Vence en ${plazo.faltan} días` };
    case 'cumplida_con_atraso':
      return { plazo, tono: 'text-warn', texto: 'Ejecutada con atraso' };
    default:
      return null;
  }
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];

/** "Hoy", "Mañana", "Ayer" o "28 nov". */
export function fechaCorta(fecha: string | undefined, hoy: string): string {
  if (!fecha || !/^\d{4}-\d{2}-\d{2}/.test(fecha)) return '';
  const f = fecha.slice(0, 10);
  const dias = Math.round((Date.parse(`${f}T00:00:00Z`) - Date.parse(`${hoy}T00:00:00Z`)) / 86_400_000);
  if (dias === 0) return 'Hoy';
  if (dias === 1) return 'Mañana';
  if (dias === -1) return 'Ayer';
  const [y, m, d] = f.split('-').map(Number);
  const año = y !== Number(hoy.slice(0, 4)) ? ` ${y}` : '';
  return `${d} ${MESES[m - 1]}${año}`;
}
