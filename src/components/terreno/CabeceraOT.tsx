/**
 * Cabecera de la OT abierta en terreno.
 *  - Barra fija arriba: volver, código, activo, estado y "Paso X de Y" (siempre a la vista al bajar).
 *  - Debajo, los pasos como botones de 44 px en dos filas (nada cortado).
 */
import React from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import type { OT } from '../../types';
import { EstadoOT } from './ui';

export const NOMBRE_PASO: Record<number, string> = {
  1: 'Entrada',
  2: 'AST',
  3: 'Checklist',
  4: 'Fotos',
  5: 'Recursos',
  6: 'Cierre',
};

interface Props {
  ot: OT;
  pasos: number[];
  pasoActual: number;
  onPaso: (n: number) => void;
  onVolver: () => void;
  pasoHecho: (n: number) => boolean;
  pasoBloqueado: (n: number) => boolean;
  /** Botón de Modo sol (versión de ícono). */
  modoSol: React.ReactNode;
}

export default function CabeceraOT({ ot, pasos, pasoActual, onPaso, onVolver, pasoHecho, pasoBloqueado, modoSol }: Props) {
  const indice = Math.max(0, pasos.indexOf(pasoActual));

  return (
    <>
      <div className="sticky top-0 z-30 -mx-4 -mt-4 border-b border-line bg-surface px-2 pt-2 sm:-mt-4">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onVolver}
            aria-label="Volver a la bandeja"
            title="Volver a la bandeja"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-ink hover:bg-surface-raised"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="min-w-0 flex-1 py-1">
            <div className="flex items-center gap-2">
              <span className="truncate font-mono text-xs text-ink-muted">{ot.codigo}</span>
              <EstadoOT estado={ot.estado} />
            </div>
            <p className="truncate text-base font-semibold leading-snug text-ink">{ot.activo}</p>
          </div>
          <span className="shrink-0 px-1 text-sm font-semibold tabular-nums text-ink" aria-label={`Paso ${indice + 1} de ${pasos.length}`}>
            {indice + 1}/{pasos.length}
          </span>
          {modoSol}
        </div>
        {/* Avance por pasos, como una barra segmentada */}
        <div className="mt-2 flex gap-1 px-2 pb-2" aria-hidden="true">
          {pasos.map((n, i) => (
            <span
              key={n}
              className={`h-1 flex-1 rounded-full ${i === indice ? 'bg-accent-strong' : pasoHecho(n) ? 'bg-ok/50' : 'bg-line'}`}
            />
          ))}
        </div>
      </div>

      <div className="space-y-3">
      <p className="text-sm text-ink-muted">
        {ot.plantaNombre} · {ot.tipo}
        {ot.prioridad === 'Crítica' || ot.prioridad === 'Alta' ? <span className={ot.prioridad === 'Crítica' ? 'text-danger font-semibold' : 'text-warn font-semibold'}> · Prioridad {ot.prioridad.toLowerCase()}</span> : null}
      </p>

      <nav aria-label="Pasos de la OT" className="grid grid-cols-3 gap-2">
        {pasos.map(n => {
          const actual = n === pasoActual;
          const hecho = pasoHecho(n);
          return (
            <button
              key={n}
              type="button"
              disabled={pasoBloqueado(n)}
              onClick={() => onPaso(n)}
              aria-current={actual ? 'step' : undefined}
              className={`min-h-11 min-w-0 inline-flex items-center justify-center gap-1.5 rounded-[var(--radius-control)] border px-2 text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                actual
                  ? 'border-accent-strong bg-accent-strong text-slate-950'
                  : hecho
                    ? 'border-ok/40 bg-ok/10 text-ok'
                    : 'border-line bg-surface text-ink'
              }`}
            >
              {hecho && !actual && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
              {NOMBRE_PASO[n]}
            </button>
          );
        })}
      </nav>
      </div>
    </>
  );
}
