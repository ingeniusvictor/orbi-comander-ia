/**
 * Lista de OTs de OT Center (estructura de "Manage Work Orders" de SoftWrench, más clara).
 *
 * Tabla con fila de filtros, orden por columna, selector de columnas, vistas guardadas por
 * zona o planta (en este equipo), restablecer filtros y exportar CSV. Clic o Enter en la fila abre la ficha.
 * El estado de la tabla (filtros, orden, columnas) lo guarda OTManager para no perderlo al abrir una OT.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Download, RotateCcw, Save, Trash2 } from 'lucide-react';
import type { OT, Planta } from '../types';
import DataGrid, { aplicarGrid, aCSV, descargarCSV, type GridColumn, type GridFilters, type GridSort } from './ui/DataGrid';
import StatusBadge from './ui/StatusBadge';
import Button from './ui/Button';
import { softwrenchCodeOf } from '../domain/otStateMachine';
import { plazoDe, ETIQUETA_PLAZO, type Plazo } from '../domain/plazos';
import { localIsoDate } from '../domain/cmms';
import { getPlantBadgeInfo } from '../data/plantIdentityMap';
import { notify } from './Toaster';

export interface EstadoTabla {
  filtros: GridFilters;
  orden: GridSort | null;
  ocultas: string[];
}

export const COLUMNAS_OCULTAS_POR_DEFECTO = ['zona', 'hh', 'origen', 'criticidad'];

export function estadoTablaInicial(zona?: string): EstadoTabla {
  return {
    filtros: zona && zona !== 'Todas' ? { zona } : {},
    orden: { col: 'programada', dir: 'desc' },
    ocultas: [...COLUMNAS_OCULTAS_POR_DEFECTO],
  };
}

type Vista = { nombre: string; estado: EstadoTabla; propia?: boolean };
const CLAVE_VISTAS = 'orbi_ot_vistas_v1';

function leerVistas(): Vista[] {
  try {
    const v = JSON.parse(localStorage.getItem(CLAVE_VISTAS) || '[]');
    return Array.isArray(v) ? v.filter(x => x && typeof x.nombre === 'string' && x.estado).map(x => ({ ...x, propia: true })) : [];
  } catch {
    return [];
  }
}
function guardarVistas(vistas: Vista[]) {
  try {
    localStorage.setItem(CLAVE_VISTAS, JSON.stringify(vistas.map(({ nombre, estado }) => ({ nombre, estado }))));
  } catch {
    notify('No se pudo guardar la vista en este equipo.');
  }
}

const PRIORIDAD_ORDEN: Record<string, number> = { Crítica: 0, Alta: 1, Media: 2, Baja: 3 };

export function textoPlazo(p: Plazo): string {
  if (p.estado === 'vencida') return `${p.atraso} día${p.atraso === 1 ? '' : 's'} de atraso`;
  if (p.estado === 'por_vencer') return p.faltan === 0 ? 'Vence hoy' : `Vence en ${p.faltan} día${p.faltan === 1 ? '' : 's'}`;
  if (p.estado === 'a_tiempo') return `${p.faltan} días de margen`.replace(/^1 días/, '1 día');
  if (p.estado === 'cumplida_con_atraso') return `Ejecutada +${p.atraso} d`;
  if (p.estado === 'sin_plazo') return '';
  return ETIQUETA_PLAZO[p.estado];
}

export function PlazoCelda({ plazo }: { plazo: Plazo }) {
  const t = textoPlazo(plazo);
  if (!t) return <span className="text-ink-muted">—</span>;
  const cls = plazo.estado === 'vencida' || plazo.estado === 'cumplida_con_atraso' ? 'text-danger font-medium'
    : plazo.estado === 'por_vencer' ? 'text-warn font-medium'
    : plazo.estado === 'cumplida' ? 'text-ok' : 'text-ink-muted';
  return <span className={cls}>{t}</span>;
}

export function fechaCorta(iso?: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return '';
  const [a, m, d] = iso.slice(0, 10).split('-');
  return `${d}-${m}-${a}`;
}

export function PrioridadTexto({ prioridad }: { prioridad: string }) {
  const cls = prioridad === 'Crítica' ? 'text-danger font-semibold' : prioridad === 'Alta' ? 'text-warn font-medium' : 'text-ink-muted';
  return <span className={cls}>{prioridad}</span>;
}

/** Columnas de la lista de OTs. */
export function columnasOT(plantas: Planta[], hoy: string): GridColumn<OT>[] {
  const zonaDe = new Map(plantas.map(p => [p.id, p.zona]));
  const plazos = new WeakMap<OT, Plazo>();
  const plazo = (ot: OT) => {
    let p = plazos.get(ot);
    if (!p) { p = plazoDe(ot, hoy); plazos.set(ot, p); }
    return p;
  };
  return [
    { id: 'codigo', header: 'OT', value: o => o.codigo, mono: true, width: '8.5rem', canHide: false },
    {
      id: 'planta', header: 'Planta', value: o => o.plantaNombre, width: '8rem',
      render: o => {
        const b = getPlantBadgeInfo(o.legacyPlantId || o.plantaId || o.plantaNombre, o.plantaId);
        return (
          <span className="inline-flex max-w-full items-center gap-1">
            <span className="truncate">{o.plantaNombre}</span>
            {b.label !== 'PLANTA MASTER CONFIRMADA' && (
              <span title={b.tooltip} className="shrink-0 text-warn">
                <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5" />
                <span className="sr-only">Planta sin confirmar en la matriz</span>
              </span>
            )}
          </span>
        );
      },
    },
    { id: 'zona', header: 'Zona', value: o => zonaDe.get(o.plantaId) || '', filter: 'select', width: '6.5rem', defaultHidden: true },
    {
      id: 'descripcion', header: 'Descripción / activo', value: o => [o.activo, o.diagnosticoInicial || o.observaciones].filter(Boolean).join(' — '),
      render: o => (
        <>
          <span className="text-ink">{o.activo}</span>
          {(o.diagnosticoInicial || o.observaciones) && <span className="text-ink-muted"> — {o.diagnosticoInicial || o.observaciones}</span>}
        </>
      ),
    },
    { id: 'tipo', header: 'Tipo', value: o => o.tipo, filter: 'select', width: '6.5rem' },
    {
      id: 'estado', header: 'Estado', value: o => `${o.estado} · ${softwrenchCodeOf(o.estado) ?? ''}`, filter: 'select', filterValue: o => o.estado,
      render: o => <StatusBadge estado={o.estado} />, width: '10.5rem',
      sortValue: o => `${['WAPPR', 'RTBSCH', 'DAPPR', 'INPROG', 'HOLD', 'FDCOMP', 'RSALOR', 'RQARVW', 'CLOSED', 'CAN'].indexOf(softwrenchCodeOf(o.estado) ?? '')}-${o.estado}`,
    },
    {
      id: 'responsable', header: 'Responsable', value: o => o.responsable || o.tecnicoAsignado || '', width: '7.5rem',
      render: o => (o.responsable || o.tecnicoAsignado) ? <>{o.responsable || o.tecnicoAsignado}</> : <span className="text-ink-muted">Sin asignar</span>,
    },
    {
      id: 'programada', header: 'Programada', value: o => fechaCorta(o.fechaProgramada || o.fechaInicio), width: '6.5rem',
      sortValue: o => (o.fechaProgramada || o.fechaInicio || '').slice(0, 10), mono: true,
    },
    {
      id: 'plazo', header: 'Plazo', value: o => textoPlazo(plazo(o)), width: '9rem', filter: 'select',
      filterValue: o => ETIQUETA_PLAZO[plazo(o).estado],
      options: ['Vencida', 'Por vencer', 'A tiempo', 'Ejecutada a tiempo', 'Ejecutada con atraso', 'Sin plazo', 'Cancelada'],
      render: o => <PlazoCelda plazo={plazo(o)} />,
      sortValue: o => {
        const p = plazo(o);
        return p.estado === 'vencida' ? -p.atraso : p.estado === 'por_vencer' || p.estado === 'a_tiempo' ? p.faltan : 100_000;
      },
    },
    {
      id: 'prioridad', header: 'Prioridad', value: o => o.prioridad, filter: 'select', width: '5.5rem',
      options: ['Crítica', 'Alta', 'Media', 'Baja'], sortValue: o => PRIORIDAD_ORDEN[o.prioridad] ?? 9,
      render: o => <PrioridadTexto prioridad={o.prioridad} />,
    },
    { id: 'criticidad', header: 'Criticidad', value: o => o.criticidad, filter: 'select', width: '6.5rem', defaultHidden: true },
    { id: 'origen', header: 'Origen', value: o => o.origen, filter: 'select', width: '9rem', defaultHidden: true },
    {
      id: 'hh', header: 'HH (reg./est.)', value: o => `${o.hhReales || 0} / ${o.hhEstimadas || 0}`, align: 'right', width: '7rem',
      sortValue: o => o.hhReales || 0, filter: false, defaultHidden: true,
    },
  ];
}

type Props = {
  ots: OT[];
  plantas: Planta[];
  estado: EstadoTabla;
  onEstado: (e: EstadoTabla) => void;
  onAbrir: (ot: OT) => void;
  /** Lista filtrada y ordenada (para "Registros encontrados" y Anterior/Siguiente en la ficha). */
  onFiltradas?: (ots: OT[]) => void;
  activeUserName?: string;
};

export default function TablaOTs({ ots, plantas, estado, onEstado, onAbrir, onFiltradas, activeUserName }: Props) {
  const hoy = localIsoDate();
  const columnas = useMemo(() => columnasOT(plantas, hoy), [plantas, hoy]);
  const filtradas = useMemo(() => aplicarGrid(ots, columnas, estado.filtros, estado.orden), [ots, columnas, estado.filtros, estado.orden]);
  useEffect(() => { onFiltradas?.(filtradas); }, [filtradas]); // eslint-disable-line react-hooks/exhaustive-deps

  const zonas = useMemo(() => [...new Set(plantas.map(p => String(p.zona || '')).filter(z => z && z !== 'Todas'))].sort(), [plantas]);
  const [propias, setPropias] = useState<Vista[]>(() => leerVistas());
  const predefinidas: Vista[] = [
    { nombre: 'Todas las OTs', estado: estadoTablaInicial() },
    ...(activeUserName ? [{ nombre: 'Asignadas a mí', estado: { ...estadoTablaInicial(), filtros: { responsable: activeUserName } } }] : []),
    ...zonas.map(z => ({ nombre: `Zona ${z}`, estado: { ...estadoTablaInicial(), filtros: { zona: z }, ocultas: COLUMNAS_OCULTAS_POR_DEFECTO.filter(c => c !== 'zona') } })),
  ];
  const vistas = [...predefinidas, ...propias];
  const iguales = (a: EstadoTabla, b: EstadoTabla) => JSON.stringify([a.filtros, a.orden, [...a.ocultas].sort()]) === JSON.stringify([b.filtros, b.orden, [...b.ocultas].sort()]);
  const limpia = (f: GridFilters) => Object.fromEntries(Object.entries(f).filter(([, v]) => v));
  const actual = vistas.find(v => iguales({ ...v.estado, filtros: limpia(v.estado.filtros) }, { ...estado, filtros: limpia(estado.filtros) }));

  const [nombreNueva, setNombreNueva] = useState<string | null>(null);

  const guardar = () => {
    const nombre = (nombreNueva || '').trim();
    if (!nombre) return notify('Escribe un nombre para la vista.');
    if (predefinidas.some(v => v.nombre === nombre)) return notify('Ese nombre ya lo usa una vista predefinida.');
    const nuevas = [...propias.filter(v => v.nombre !== nombre), { nombre, estado, propia: true }];
    setPropias(nuevas);
    guardarVistas(nuevas);
    setNombreNueva(null);
    notify(`Vista "${nombre}" guardada en este equipo.`);
  };

  const eliminar = (nombre: string) => {
    const nuevas = propias.filter(v => v.nombre !== nombre);
    setPropias(nuevas);
    guardarVistas(nuevas);
    notify(`Vista "${nombre}" eliminada.`);
  };

  const exportar = () => {
    const visibles = columnas.filter(c => !estado.ocultas.includes(c.id));
    descargarCSV(`ordenes-de-trabajo-${hoy}.csv`, aCSV(filtradas, visibles));
  };

  const barra = (
    <>
      <label className="inline-flex items-center gap-2 text-sm text-ink-muted">
        Vista
        <select
          className="h-9 min-w-44 rounded-[var(--radius-control)] border border-line bg-surface px-2 text-sm text-ink outline-none focus:border-accent"
          value={actual?.nombre ?? ''}
          onChange={e => { const v = vistas.find(x => x.nombre === e.target.value); if (v) onEstado(structuredClone(v.estado)); }}
        >
          {!actual && <option value="">Personalizada (sin guardar)</option>}
          <optgroup label="Predefinidas">
            {predefinidas.map(v => <option key={v.nombre} value={v.nombre}>{v.nombre}</option>)}
          </optgroup>
          {propias.length > 0 && (
            <optgroup label="Guardadas en este equipo">
              {propias.map(v => <option key={v.nombre} value={v.nombre}>{v.nombre}</option>)}
            </optgroup>
          )}
        </select>
      </label>
      {nombreNueva === null ? (
        <Button size="sm" variant="ghost" icon={<Save />} onClick={() => setNombreNueva(actual?.propia ? actual.nombre : '')}>Guardar vista</Button>
      ) : (
        <form className="inline-flex items-center gap-1" onSubmit={e => { e.preventDefault(); guardar(); }}>
          <input
            autoFocus
            aria-label="Nombre de la vista"
            placeholder="Ej.: Cantillana abiertas"
            value={nombreNueva}
            onChange={e => setNombreNueva(e.target.value)}
            onKeyDown={e => { if (e.key === 'Escape') setNombreNueva(null); }}
            className="h-9 w-48 rounded-[var(--radius-control)] border border-line bg-surface px-2 text-sm text-ink outline-none focus:border-accent"
          />
          <Button size="sm" variant="secondary" type="submit">Guardar</Button>
          <Button size="sm" variant="ghost" onClick={() => setNombreNueva(null)}>Cancelar</Button>
        </form>
      )}
      {actual?.propia && (
        <Button size="sm" variant="ghost" icon={<Trash2 />} onClick={() => eliminar(actual.nombre)}>Eliminar vista</Button>
      )}
      <Button size="sm" variant="ghost" icon={<RotateCcw />} onClick={() => onEstado(estadoTablaInicial())}>Restablecer filtros</Button>
      <Button size="sm" variant="ghost" icon={<Download />} onClick={exportar} disabled={filtradas.length === 0}>Exportar CSV</Button>
    </>
  );

  return (
    <DataGrid
      rows={ots}
      columns={columnas}
      rowKey={o => o.codigo}
      caption="Órdenes de trabajo. Use la fila de filtros bajo los encabezados; Enter abre la OT."
      filtros={estado.filtros}
      onFiltros={filtros => onEstado({ ...estado, filtros })}
      orden={estado.orden}
      onOrden={orden => onEstado({ ...estado, orden })}
      ocultas={estado.ocultas}
      onOcultas={ocultas => onEstado({ ...estado, ocultas })}
      onRowClick={onAbrir}
      rowLabel={o => `Abrir OT ${o.codigo}`}
      rowTone={o => (plazoDe(o, hoy).estado === 'vencida' ? 'danger' : undefined)}
      vacio="No hay órdenes de trabajo con estos filtros."
      minWidth="960px"
      barra={barra}
    />
  );
}

