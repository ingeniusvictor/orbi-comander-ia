/**
 * Tabla de datos de ORBI (estructura de las listas de SoftWrench, más clara).
 *
 *  - Encabezados reales (<th>) con orden por columna (aria-sort).
 *  - Fila de filtros bajo cada encabezado (texto o lista).
 *  - Selector de columnas visibles.
 *  - Filas de una línea (40 px); el texto largo se corta y se ve completo al pasar el mouse.
 *  - Casilla de selección opcional y fila desplegable opcional (para revisar sin salir de la lista).
 *  - Teclado: Tab entra a la tabla, flechas arriba/abajo recorren filas, Enter abre.
 *  - Paginación de 50 filas.
 *
 * Filtros, orden y columnas ocultas pueden ser controlados (para guardarlos en vistas) o internos.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Columns3, ChevronLeft, ChevronRight } from 'lucide-react';
import Button from './Button';

export type SortDir = 'asc' | 'desc';
export interface GridSort { col: string; dir: SortDir }
export type GridFilters = Record<string, string>;

export interface GridColumn<T> {
  id: string;
  header: string;
  /** Texto de la celda: se usa para filtrar, exportar y en el texto completo al pasar el mouse. */
  value: (row: T) => string | number | null | undefined;
  /** Contenido visual de la celda (por defecto, el texto). */
  render?: (row: T) => React.ReactNode;
  /** Valor para ordenar (por defecto, el texto). */
  sortValue?: (row: T) => string | number;
  /** Tipo de filtro bajo el encabezado. Por defecto "text". */
  filter?: 'text' | 'select' | false;
  /** Valor con que se compara el filtro de lista (por defecto, el texto). */
  filterValue?: (row: T) => string;
  /** Opciones del filtro de lista (por defecto, los valores presentes). */
  options?: string[];
  width?: string;
  align?: 'left' | 'right' | 'center';
  mono?: boolean;
  /** Oculta por defecto (se puede mostrar en "Columnas"). */
  defaultHidden?: boolean;
  /** false = siempre visible. */
  canHide?: boolean;
  sortable?: boolean;
}

/** Minúsculas y sin tildes, para filtrar "region" y encontrar "Región". */
export function normalizar(s: unknown): string {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

const texto = <T,>(c: GridColumn<T>, r: T) => {
  const v = c.value(r);
  return v === null || v === undefined ? '' : String(v);
};

/** Aplica filtros y orden (la misma lógica que usa la tabla; sirve para Anterior/Siguiente y CSV). */
export function aplicarGrid<T>(rows: T[], columns: GridColumn<T>[], filtros: GridFilters, orden: GridSort | null): T[] {
  const activos = columns.filter(c => c.filter !== false && filtros[c.id]?.trim());
  let out = rows;
  if (activos.length) {
    out = rows.filter(r => activos.every(c => {
      const f = filtros[c.id];
      if (c.filter === 'select') return (c.filterValue ? c.filterValue(r) : texto(c, r)) === f;
      return normalizar(texto(c, r)).includes(normalizar(f));
    }));
  }
  const col = orden && columns.find(c => c.id === orden.col);
  if (col) {
    const k = (r: T) => (col.sortValue ? col.sortValue(r) : normalizar(texto(col, r)));
    const s = orden!.dir === 'asc' ? 1 : -1;
    out = [...out].sort((a, b) => {
      const x = k(a); const y = k(b);
      if (typeof x === 'number' && typeof y === 'number') return (x - y) * s;
      return String(x).localeCompare(String(y), 'es', { numeric: true }) * s;
    });
  }
  return out;
}

/** CSV con separador ";" y BOM (abre bien en Excel con configuración regional de Chile). */
export function aCSV<T>(rows: T[], columns: GridColumn<T>[]): string {
  const esc = (s: string) => (/[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const lineas = [columns.map(c => esc(c.header)).join(';'), ...rows.map(r => columns.map(c => esc(texto(c, r))).join(';'))];
  return '﻿' + lineas.join('\r\n');
}

export function descargarCSV(nombre: string, contenido: string) {
  const url = URL.createObjectURL(new Blob([contenido], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Estado controlado si llega por props; interno si no. */
function useControlable<V>(valor: V | undefined, onCambio: ((v: V) => void) | undefined, inicial: V): [V, (v: V) => void] {
  const [interno, setInterno] = useState<V>(inicial);
  const controlado = valor !== undefined;
  return [controlado ? valor : interno, (v: V) => { if (!controlado) setInterno(v); onCambio?.(v); }];
}

type Props<T> = {
  rows: T[];
  columns: GridColumn<T>[];
  rowKey: (row: T) => string;
  /** Descripción de la tabla para lectores de pantalla. */
  caption: string;
  filtros?: GridFilters;
  onFiltros?: (f: GridFilters) => void;
  orden?: GridSort | null;
  onOrden?: (o: GridSort | null) => void;
  ocultas?: string[];
  onOcultas?: (ids: string[]) => void;
  /** Abrir el registro (clic o Enter en la fila). */
  onRowClick?: (row: T) => void;
  /** Texto accesible de la fila al abrirla (p. ej. "Abrir OT 26-29221"). */
  rowLabel?: (row: T) => string;
  /** Selección múltiple con casillas. */
  seleccion?: Set<string>;
  onSeleccion?: (s: Set<string>) => void;
  seleccionable?: (row: T) => boolean;
  /** Fila desplegada bajo la fila con esta clave. */
  expandida?: string | null;
  renderExpandida?: (row: T) => React.ReactNode;
  /** Resaltar filas (p. ej. vencidas). */
  rowTone?: (row: T) => 'danger' | 'warn' | undefined;
  pageSize?: number;
  vacio?: React.ReactNode;
  /** Ancho mínimo de la tabla (desplazamiento horizontal en pantallas angostas). */
  minWidth?: string;
  /** Contenido a la izquierda de la barra sobre la tabla. */
  barra?: React.ReactNode;
  mostrarFiltros?: boolean;
  mostrarSelectorColumnas?: boolean;
};

export default function DataGrid<T>({
  rows, columns, rowKey, caption,
  filtros: filtrosProp, onFiltros, orden: ordenProp, onOrden, ocultas: ocultasProp, onOcultas,
  onRowClick, rowLabel, seleccion, onSeleccion, seleccionable,
  expandida, renderExpandida, rowTone,
  pageSize = 50, vacio = 'No hay registros con estos filtros.', minWidth = '900px', barra,
  mostrarFiltros = true, mostrarSelectorColumnas = true,
}: Props<T>) {
  const [filtros, setFiltros] = useControlable<GridFilters>(filtrosProp, onFiltros, {});
  const [orden, setOrden] = useControlable<GridSort | null>(ordenProp, onOrden, null);
  const [ocultas, setOcultas] = useControlable<string[]>(ocultasProp, onOcultas, columns.filter(c => c.defaultHidden).map(c => c.id));
  const [pagina, setPagina] = useState(0);
  const [menuCols, setMenuCols] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  // Ancho visible de la tabla: el detalle desplegado se ajusta a él y no queda corrido si la tabla es más ancha
  const scrollRef = useRef<HTMLDivElement>(null);
  const [anchoVisible, setAnchoVisible] = useState<number | null>(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setAnchoVisible(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const visibles = columns.filter(c => !ocultas.includes(c.id));
  const filtradas = useMemo(() => aplicarGrid(rows, columns, filtros, orden), [rows, columns, filtros, orden]);
  const paginas = Math.max(1, Math.ceil(filtradas.length / pageSize));
  const pag = Math.min(pagina, paginas - 1);
  const enPagina = filtradas.slice(pag * pageSize, pag * pageSize + pageSize);

  // Volver a la primera página cuando cambian los filtros o el orden
  const firma = JSON.stringify([filtros, orden]);
  useEffect(() => { setPagina(0); }, [firma]);

  useEffect(() => {
    if (!menuCols) return;
    const cerrar = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenuCols(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuCols(false); };
    document.addEventListener('mousedown', cerrar);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', cerrar); document.removeEventListener('keydown', esc); };
  }, [menuCols]);

  const opciones = (c: GridColumn<T>) => c.options ?? [...new Set(rows.map(r => (c.filterValue ? c.filterValue(r) : texto(c, r))).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));

  const ordenar = (c: GridColumn<T>) => {
    if (c.sortable === false) return;
    if (!orden || orden.col !== c.id) setOrden({ col: c.id, dir: 'asc' });
    else if (orden.dir === 'asc') setOrden({ col: c.id, dir: 'desc' });
    else setOrden(null);
  };

  const conSeleccion = Boolean(seleccion && onSeleccion);
  const elegibles = conSeleccion ? enPagina.filter(r => !seleccionable || seleccionable(r)) : [];
  const todas = elegibles.length > 0 && elegibles.every(r => seleccion!.has(rowKey(r)));
  const alternar = (k: string) => {
    const n = new Set(seleccion);
    if (n.has(k)) n.delete(k); else n.add(k);
    onSeleccion!(n);
  };

  const onFilaKey = (e: React.KeyboardEvent<HTMLTableRowElement>, r: T) => {
    if (e.target !== e.currentTarget) return;
    if ((e.key === 'Enter' || e.key === ' ') && onRowClick) {
      e.preventDefault();
      onRowClick(r);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      let s: Element | null = e.currentTarget;
      do { s = e.key === 'ArrowDown' ? s.nextElementSibling : s.previousElementSibling; } while (s && (s as HTMLElement).dataset.expandida);
      (s as HTMLElement | null)?.focus();
    }
  };

  const columnasTotales = visibles.length + (conSeleccion ? 1 : 0);
  // Ancho mínimo: suma de los anchos fijos + 9rem por cada columna flexible (descripción), para que nunca quede aplastada
  const remFijos = visibles.reduce((t, c) => t + (c.width?.endsWith('rem') ? parseFloat(c.width) : c.width ? 0 : 9), conSeleccion ? 2.75 : 0);
  const anchoMinimo = `max(${minWidth}, ${remFijos}rem)`;
  const alinear = (c: GridColumn<T>) => (c.align === 'right' ? 'text-right' : c.align === 'center' ? 'text-center' : 'text-left');

  return (
    <div className="space-y-2">
      {(barra || mostrarSelectorColumnas) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">{barra}</div>
          {mostrarSelectorColumnas && (
            <div className="relative" ref={menuRef}>
              <Button size="sm" variant="ghost" icon={<Columns3 />} aria-expanded={menuCols} aria-haspopup="true" onClick={() => setMenuCols(!menuCols)}>
                Columnas
              </Button>
              {menuCols && (
                <div role="group" aria-label="Columnas visibles" className="absolute right-0 z-30 mt-1 w-56 rounded-[var(--radius-control)] border border-line bg-surface p-2 shadow-lg">
                  {columns.map(c => (
                    <label key={c.id} className={`flex min-h-9 items-center gap-2 rounded px-2 text-sm ${c.canHide === false ? 'text-ink-muted' : 'text-ink hover:bg-surface-raised'}`}>
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-[var(--color-accent-strong)]"
                        disabled={c.canHide === false}
                        checked={!ocultas.includes(c.id)}
                        onChange={e => setOcultas(e.target.checked ? ocultas.filter(x => x !== c.id) : [...ocultas, c.id])}
                      />
                      {c.header}
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div ref={scrollRef} className="overflow-x-auto rounded-[var(--radius-card)] border border-line bg-surface">
        <table className="w-full table-fixed border-collapse text-sm" style={{ minWidth: anchoMinimo }}>
          <caption className="sr-only">{caption}</caption>
          <colgroup>
            {conSeleccion && <col style={{ width: '2.75rem' }} />}
            {visibles.map(c => <col key={c.id} style={c.width ? { width: c.width } : undefined} />)}
          </colgroup>
          <thead>
            <tr className="border-b border-line bg-surface-raised">
              {conSeleccion && (
                <th scope="col" className="px-3 py-2 text-left">
                  <input
                    type="checkbox"
                    className="block h-4 w-4 accent-[var(--color-accent-strong)]"
                    aria-label="Seleccionar todas las filas de esta página"
                    checked={todas}
                    disabled={elegibles.length === 0}
                    onChange={e => {
                      const n = new Set(seleccion);
                      for (const r of elegibles) { if (e.target.checked) n.add(rowKey(r)); else n.delete(rowKey(r)); }
                      onSeleccion!(n);
                    }}
                  />
                </th>
              )}
              {visibles.map(c => {
                const activo = orden?.col === c.id;
                const Icono = !activo ? ArrowUpDown : orden!.dir === 'asc' ? ArrowUp : ArrowDown;
                return (
                  <th
                    key={c.id}
                    scope="col"
                    aria-sort={activo ? (orden!.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
                    className={`px-3 py-2 text-xs font-semibold text-ink-muted ${alinear(c)}`}
                  >
                    {c.sortable === false ? c.header : (
                      <button
                        type="button"
                        onClick={() => ordenar(c)}
                        className={`inline-flex max-w-full items-center gap-1 rounded hover:text-ink ${activo ? 'text-ink' : ''}`}
                        title={`Ordenar por ${c.header}`}
                      >
                        <span className="truncate">{c.header}</span>
                        <Icono aria-hidden="true" className={`h-3.5 w-3.5 shrink-0 ${activo ? 'opacity-100' : 'opacity-40'}`} />
                      </button>
                    )}
                  </th>
                );
              })}
            </tr>
            {mostrarFiltros && (
              <tr className="border-b border-line">
                {conSeleccion && <td />}
                {visibles.map(c => (
                  <td key={c.id} className="px-2 py-1.5">
                    {c.filter === false ? null : c.filter === 'select' ? (
                      <select
                        aria-label={`Filtrar por ${c.header}`}
                        value={filtros[c.id] ?? ''}
                        onChange={e => setFiltros({ ...filtros, [c.id]: e.target.value })}
                        className="h-8 w-full rounded-md border border-line bg-surface px-1.5 text-xs text-ink outline-none focus:border-accent"
                      >
                        <option value="">Todos</option>
                        {opciones(c).map(o => <option key={o} value={o}>{o}</option>)}
                      </select>
                    ) : (
                      <input
                        type="search"
                        aria-label={`Filtrar por ${c.header}`}
                        value={filtros[c.id] ?? ''}
                        onChange={e => setFiltros({ ...filtros, [c.id]: e.target.value })}
                        placeholder="Filtrar"
                        className="h-8 w-full rounded-md border border-line bg-surface px-2 text-xs text-ink outline-none placeholder:text-ink-muted/60 focus:border-accent"
                      />
                    )}
                  </td>
                ))}
              </tr>
            )}
          </thead>
          <tbody>
            {enPagina.map(r => {
              const k = rowKey(r);
              const puede = !seleccionable || seleccionable(r);
              const tono = rowTone?.(r);
              const abierta = expandida === k && renderExpandida;
              return (
                <React.Fragment key={k}>
                  <tr
                    tabIndex={0}
                    title={onRowClick && rowLabel ? rowLabel(r) : undefined}
                    onClick={onRowClick ? () => onRowClick(r) : undefined}
                    onKeyDown={e => onFilaKey(e, r)}
                    className={`h-10 border-b border-line last:border-b-0 outline-offset-[-2px] transition-colors ${
                      onRowClick ? 'cursor-pointer hover:bg-surface-raised' : ''
                    } ${abierta ? 'bg-surface-raised' : ''} ${tono === 'danger' ? 'shadow-[inset_3px_0_0_var(--color-danger)]' : tono === 'warn' ? 'shadow-[inset_3px_0_0_var(--color-warn)]' : ''}`}
                  >
                    {conSeleccion && (
                      <td className="px-3" onClick={e => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          className="block h-4 w-4 accent-[var(--color-accent-strong)] disabled:opacity-30"
                          aria-label={`Seleccionar ${rowLabel ? rowLabel(r) : k}`}
                          disabled={!puede}
                          checked={puede && seleccion!.has(k)}
                          onChange={() => alternar(k)}
                        />
                      </td>
                    )}
                    {visibles.map(c => {
                      const t = texto(c, r);
                      return (
                        <td key={c.id} title={t || undefined} className={`max-w-0 px-2.5 ${alinear(c)}`}>
                          <div className={`truncate ${c.mono ? 'font-mono text-[13px]' : ''} text-ink`}>
                            {c.render ? c.render(r) : t || <span className="text-ink-muted">—</span>}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                  {abierta && (
                    <tr data-expandida="1" className="border-b border-line bg-surface-raised/60">
                      <td colSpan={columnasTotales} className="py-4">
                        <div className="sticky left-0 px-4" style={anchoVisible ? { width: anchoVisible } : undefined}>{renderExpandida!(r)}</div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
            {filtradas.length === 0 && (
              <tr>
                <td colSpan={columnasTotales} className="px-3 py-12 text-center text-sm text-ink-muted">{vacio}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {filtradas.length > pageSize && (
        <nav aria-label="Páginas" className="flex flex-wrap items-center justify-end gap-2 text-sm text-ink-muted">
          <span className="tabular-nums">
            {pag * pageSize + 1}–{Math.min(filtradas.length, (pag + 1) * pageSize)} de {filtradas.length}
          </span>
          <Button size="sm" variant="ghost" icon={<ChevronLeft />} disabled={pag === 0} onClick={() => setPagina(pag - 1)} aria-label="Página anterior" />
          <span className="tabular-nums">Página {pag + 1} de {paginas}</span>
          <Button size="sm" variant="ghost" icon={<ChevronRight />} disabled={pag >= paginas - 1} onClick={() => setPagina(pag + 1)} aria-label="Página siguiente" />
        </nav>
      )}
    </div>
  );
}
