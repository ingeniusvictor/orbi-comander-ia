/**
 * Distintivos de estado (un solo estilo para toda la app).
 *  - StatusBadge: estado de una OT con su código SoftWrench ("Programada · DAPPR").
 *  - Badge: distintivo genérico por tono (plazos, días de espera, prioridad).
 * Color solo por tokens (ok, warn, danger, info, accent) para que funcione en claro y oscuro.
 */
import React from 'react';
import type { OTEstado } from '../../types';
import { softwrenchCodeOf, type SoftwrenchCode } from '../../domain/otStateMachine';

export type Tono = 'neutral' | 'ok' | 'warn' | 'danger' | 'info' | 'accent';

const TONOS: Record<Tono, { caja: string; punto: string }> = {
  neutral: { caja: 'bg-surface-raised text-ink-muted border-line', punto: 'bg-ink-muted' },
  ok: { caja: 'bg-ok/10 text-ok border-ok/30', punto: 'bg-ok' },
  warn: { caja: 'bg-warn/10 text-warn border-warn/30', punto: 'bg-warn' },
  danger: { caja: 'bg-danger/10 text-danger border-danger/30', punto: 'bg-danger' },
  info: { caja: 'bg-info/10 text-info border-info/30', punto: 'bg-info' },
  accent: { caja: 'bg-accent/10 text-accent border-accent/30', punto: 'bg-accent' },
};

/** Tono de cada grupo de estados SoftWrench. */
export const TONO_CODIGO: Record<SoftwrenchCode, Tono> = {
  WAPPR: 'warn',
  RTBSCH: 'neutral',
  DAPPR: 'info',
  INPROG: 'accent',
  HOLD: 'warn',
  FDCOMP: 'info',
  RQARVW: 'danger',
  RSALOR: 'info',
  CLOSED: 'ok',
  CAN: 'neutral',
};

export function tonoEstado(estado: OTEstado | string): Tono {
  if (estado === 'Bloqueada' || estado === 'Devuelta a ejecución') return 'danger';
  if (estado === 'Por asignar') return 'warn';
  const c = softwrenchCodeOf(estado);
  return c ? TONO_CODIGO[c] : 'neutral';
}

type BadgeProps = {
  tono?: Tono;
  children: React.ReactNode;
  /** Muestra un punto de color antes del texto. */
  punto?: boolean;
  title?: string;
  className?: string;
};

export function Badge({ tono = 'neutral', children, punto, title, className = '' }: BadgeProps) {
  const t = TONOS[tono];
  return (
    <span
      title={title}
      className={`inline-flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium leading-5 ${t.caja} ${className}`}
    >
      {punto && <span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${t.punto}`} />}
      <span className="truncate">{children}</span>
    </span>
  );
}

type StatusProps = {
  estado: OTEstado | string;
  /** Mostrar el código SoftWrench junto al nombre (por defecto sí). */
  codigo?: boolean;
  className?: string;
};

export default function StatusBadge({ estado, codigo = true, className }: StatusProps) {
  const c = softwrenchCodeOf(estado);
  const texto = codigo && c ? `${estado} · ${c}` : String(estado);
  return (
    <Badge tono={tonoEstado(estado)} punto title={texto} className={className}>
      {estado}
      {codigo && c && <span className="ml-1 font-mono text-[11px] opacity-80">· {c}</span>}
    </Badge>
  );
}
