/**
 * Bandeja "Mis OT Asignadas" del técnico: una OT por fila con lo esencial
 * (código, activo, planta, estado, día y hora, plazo). Lo demás está en la ficha.
 */
import React from 'react';
import { Search, ChevronRight, CornerDownRight, Clock } from 'lucide-react';
import type { OT } from '../../types';
import { EstadoOT, campoClass, textoPlazo, fechaCorta } from './ui';

export type FiltroTerreno =
  | 'todos' | 'hoy' | 'semana' | 'criticas' | 'bloqueadas'
  | 'en_terreno' | 'en_ejecucion' | 'listas_revision' | 'evidencia_pendiente' | 'ast_pendiente';

/** Filtros principales, siempre visibles como chips. */
export const FILTROS_PRINCIPALES: { id: FiltroTerreno; label: string }[] = [
  { id: 'todos', label: 'Todas' },
  { id: 'hoy', label: 'Hoy' },
  { id: 'semana', label: 'Semana' },
  { id: 'criticas', label: 'Críticas' },
  { id: 'bloqueadas', label: 'Pausadas' },
];

/** Filtros por avance, en una lista desplegable para no recargar la pantalla. */
export const FILTROS_AVANCE: { id: FiltroTerreno; label: string }[] = [
  { id: 'en_terreno', label: 'Por iniciar' },
  { id: 'en_ejecucion', label: 'En progreso' },
  { id: 'listas_revision', label: 'Terminadas (en revisión)' },
  { id: 'evidencia_pendiente', label: 'Fotos pendientes' },
  { id: 'ast_pendiente', label: 'AST pendiente' },
];

interface Props {
  ots: OT[];
  conteos: Record<FiltroTerreno, number>;
  filtro: FiltroTerreno;
  onFiltro: (f: FiltroTerreno) => void;
  busqueda: string;
  onBusqueda: (q: string) => void;
  onAbrir: (ot: OT) => void;
  hoy: string;
  botonModoSol: React.ReactNode;
}

export default function BandejaTerreno({ ots, conteos, filtro, onFiltro, busqueda, onBusqueda, onAbrir, hoy, botonModoSol }: Props) {
  const filtroAvance = FILTROS_AVANCE.some(f => f.id === filtro) ? filtro : '';

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl font-semibold text-ink leading-tight">Mis OT Asignadas</h2>
          <p className="mt-0.5 text-sm text-ink-muted">
            {ots.length} {ots.length === 1 ? 'OT' : 'OTs'} {filtro === 'todos' && !busqueda ? 'activas' : 'con este filtro'}
          </p>
        </div>
        {botonModoSol}
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
        <input
          type="search"
          aria-label="Buscar OT por código, activo o planta"
          placeholder="Buscar código, activo o planta"
          value={busqueda}
          onChange={(e) => onBusqueda(e.target.value)}
          className={`${campoClass} pl-10`}
        />
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar OTs">
          {FILTROS_PRINCIPALES.map(f => {
            const activo = filtro === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={activo}
                onClick={() => onFiltro(f.id)}
                className={`min-h-11 inline-flex items-center gap-1.5 rounded-full border px-4 text-sm font-semibold transition-colors ${
                  activo ? 'border-accent-strong bg-accent-strong text-slate-950' : 'border-line bg-surface text-ink hover:border-ink-muted'
                }`}
              >
                {f.label}
                <span className={`tabular-nums ${activo ? '' : 'text-ink-muted'}`}>{conteos[f.id]}</span>
              </button>
            );
          })}
        </div>
        <select
          aria-label="Filtrar por avance"
          value={filtroAvance}
          onChange={(e) => onFiltro((e.target.value || 'todos') as FiltroTerreno)}
          className={`${campoClass} text-sm ${filtroAvance ? 'border-accent' : ''}`}
        >
          <option value="">Filtrar por avance…</option>
          {FILTROS_AVANCE.map(f => (
            <option key={f.id} value={f.id}>{f.label} ({conteos[f.id]})</option>
          ))}
        </select>
      </div>

      {ots.length > 0 && (
      <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface" aria-label="OTs asignadas">
        {ots.map(ot => {
          const plazo = textoPlazo(ot, hoy);
          const fecha = fechaCorta(ot.fechaProgramada || ot.fechaInicio, hoy);
          const hora = ot.horaInicioEstimada;
          const devuelta = ot.estado === 'Devuelta a ejecución';
          const urgente = ot.prioridad === 'Crítica' || ot.prioridad === 'Alta';
          return (
            <li key={ot.codigo}>
              <button
                type="button"
                onClick={() => onAbrir(ot)}
                aria-label={`Abrir OT ${ot.codigo}: ${ot.activo}, ${ot.estado}`}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-surface-raised"
              >
                <span className="min-w-0 flex-1 space-y-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-ink-muted">{ot.codigo}</span>
                    <EstadoOT estado={ot.estado} />
                  </span>
                  <span className="block truncate text-base font-semibold text-ink">{ot.activo}</span>
                  <span className="block truncate text-sm text-ink-muted">
                    {ot.plantaNombre} · {ot.tipo}
                    {urgente && <span className={ot.prioridad === 'Crítica' ? 'text-danger font-semibold' : 'text-warn font-semibold'}> · {ot.prioridad}</span>}
                  </span>
                  {(fecha || plazo) && (
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm">
                      {fecha && (
                        <span className="inline-flex items-center gap-1 text-ink">
                          <Clock className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                          {fecha}{hora ? ` · ${hora}` : ''}
                        </span>
                      )}
                      {plazo && <span className={`font-medium ${plazo.tono}`}>{plazo.texto}</span>}
                    </span>
                  )}
                  {devuelta && (
                    <span className="flex items-start gap-1.5 text-sm text-danger">
                      <CornerDownRight className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="line-clamp-2">Devuelta{ot.motivoDevolucion ? `: ${ot.motivoDevolucion}` : ' para corregir'}</span>
                    </span>
                  )}
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-ink-muted" aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
      )}

      {ots.length === 0 && (
        <div className="rounded-[var(--radius-card)] border border-dashed border-line px-4 py-10 text-center">
          <p className="text-base font-semibold text-ink">No hay OTs con este filtro</p>
          <p className="mt-1 text-sm text-ink-muted">Prueba con "Todas" o borra la búsqueda.</p>
        </div>
      )}
    </div>
  );
}
