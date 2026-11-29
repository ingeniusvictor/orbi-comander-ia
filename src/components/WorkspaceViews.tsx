/**
 * Programación (ORBI Workspace): vistas del calendario, lista, conflictos y formulario de programación.
 * Solo usa tokens de color (claro y oscuro). Las fechas salen de `fechaInicio` de cada OT.
 */
import { nombresDelEquipo } from '../data/equipoStore';
import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronRight, X } from 'lucide-react';
import { OT, Planta, OTEstado } from '../types';
import { correctivosPendientes } from '../domain/visitas';
import { localIsoDate } from '../domain/cmms';
import { esFinal, esPausada, esPorAsignar, nextEstados } from '../domain/otStateMachine';
import Button from './ui/Button';
import DataGrid, { type GridColumn } from './ui/DataGrid';
import StatusBadge, { Badge, tonoEstado, type Tono } from './ui/StatusBadge';
import { inputClass, selectClass, textareaClass } from './ui/FormSection';
import { fechaCorta, PrioridadTexto } from './TablaOTs';

// ==========================================
// 1. DETECCIÓN DE CONFLICTOS
// ==========================================

export interface WorkspaceConflict {
  id: string;
  type: 'danger' | 'warning';
  title: string;
  description: string;
  otCodigo?: string;
}

export const sinTecnico = (ot: OT) => !ot.responsable || ot.responsable === 'Por definir' || ot.responsable === 'Sin asignar';
export const requierePermiso = (ot: OT) => ot.tipo === 'Correctiva' || ot.prioridad === 'Crítica' || ot.tipo === 'HSE';
export const estaBloqueada = (ot: OT) => esPausada(ot.estado) || !!ot.bloqueada;

export function detectWorkspaceConflicts(ots: OT[] = [], todayStr: string = localIsoDate()): WorkspaceConflict[] {
  const conflicts: WorkspaceConflict[] = [];
  const techDayMap: { [key: string]: { ot: OT; hours: number }[] } = {};

  (ots || []).forEach((ot) => {
    if (ot.estado === 'Borrador') return;

    const isUnassigned = sinTecnico(ot);
    const isScheduled = !!ot.fechaInicio;

    if (ot.prioridad === 'Crítica' && isUnassigned) {
      conflicts.push({
        id: `critica-sin-resp-${ot.codigo}`,
        type: 'danger',
        title: 'Crítica sin técnico',
        description: 'Prioridad crítica y sin técnico asignado.',
        otCodigo: ot.codigo,
      });
    }

    if (requierePermiso(ot) && isUnassigned) {
      conflicts.push({
        id: `ptw-sin-resp-${ot.codigo}`,
        type: 'warning',
        title: 'Requiere permiso y no tiene técnico',
        description: 'Necesita permiso de trabajo y nadie la tiene asignada.',
        otCodigo: ot.codigo,
      });
    }

    if (estaBloqueada(ot) && isScheduled) {
      conflicts.push({
        id: `bloqueada-programada-${ot.codigo}`,
        type: 'danger',
        title: 'Bloqueada pero programada',
        description: `Tiene un bloqueo activo y está programada para el ${new Date(`${ot.fechaInicio.slice(0, 10)}T12:00:00`).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' })}.`,
        otCodigo: ot.codigo,
      });
    }

    if (!isScheduled && ot.fechaLimite && ot.fechaLimite < todayStr) {
      conflicts.push({
        id: `vencida-sin-prog-${ot.codigo}`,
        type: 'warning',
        title: 'Vencida sin programar',
        description: `Su fecha límite fue el ${fechaCorta(ot.fechaLimite)} y sigue sin fecha.`,
        otCodigo: ot.codigo,
      });
    }

    if (isScheduled && !isUnassigned) {
      const key = `${ot.fechaInicio}_${ot.responsable}`;
      (techDayMap[key] ||= []).push({ ot, hours: ot.hhEstimadas || 8 });
    }
  });

  // Solo días de hoy en adelante: lo pasado ya no se puede reprogramar.
  const diaCorto = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' });
  Object.entries(techDayMap).forEach(([key, assignments]) => {
    const [day, tech] = key.split('_');
    if (day.slice(0, 10) < todayStr) return;
    const totalHours = assignments.reduce((sum, a) => sum + a.hours, 0);

    if (totalHours > 12) {
      conflicts.push({
        id: `excede-hh-${day}-${tech}`,
        type: 'danger',
        title: 'Más de 12 HH en un día',
        description: `${tech} tiene ${totalHours} HH el ${diaCorto(day)}.`,
      });
    }

    if (assignments.length > 1) {
      conflicts.push({
        id: `traslape-${day}-${tech}`,
        type: 'warning',
        title: 'Varias OTs el mismo día',
        description: `${tech} tiene ${assignments.length} OTs el ${diaCorto(day)}: ${assignments.map(a => a.ot.codigo).join(', ')}.`,
      });
    }
  });

  return conflicts;
}

// ==========================================
// 2. FECHAS Y PIEZAS COMUNES
// ==========================================

/** Fecha ISO (YYYY-MM-DD) → Date a mediodía local (evita saltos por zona horaria). */
export const aFecha = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`);
export const sumarDias = (iso: string, n: number) => { const d = aFecha(iso); d.setDate(d.getDate() + n); return localIsoDate(d); };
/** Lunes de la semana de la fecha. */
export const lunesDe = (iso: string) => sumarDias(iso, -((aFecha(iso).getDay() + 6) % 7));
export const DIAS_CORTOS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export function fechaLarga(iso: string, opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) {
  const t = aFecha(iso).toLocaleDateString('es-CL', opts);
  return t.charAt(0).toUpperCase() + t.slice(1);
}

const BORDE_TONO: Record<Tono, string> = {
  neutral: 'border-l-ink-muted', ok: 'border-l-ok', warn: 'border-l-warn', danger: 'border-l-danger', info: 'border-l-info', accent: 'border-l-accent',
};
const TEXTO_TONO: Record<Tono, string> = {
  neutral: 'text-ink-muted', ok: 'text-ok', warn: 'text-warn', danger: 'text-danger', info: 'text-info', accent: 'text-accent',
};

/** Actividad dentro de una celda del calendario: código y estado legibles, color por estado. */
export function ActividadChip({ ot, onClick, detalle = false }: { ot: OT; onClick: () => void; detalle?: boolean; key?: string }) {
  const tono = tonoEstado(ot.estado);
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      title={`${ot.codigo} · ${ot.estado} · ${ot.activo}`}
      className={`block w-full min-w-0 rounded-md border border-line border-l-4 ${BORDE_TONO[tono]} bg-surface px-2 py-1 text-left hover:bg-surface-raised`}
    >
      <span className="block break-all font-mono text-xs font-semibold leading-4 text-ink">{ot.codigo}</span>
      <span className={`block truncate text-xs ${TEXTO_TONO[tono]}`}>{ot.estado}</span>
      {detalle && (
        <>
          <span className="mt-0.5 block truncate text-xs text-ink">{ot.activo}</span>
          <span className="block truncate text-xs text-ink-muted">
            {sinTecnico(ot) ? 'Sin técnico' : ot.responsable} · <span className="tabular-nums">{ot.hhEstimadas || 8} HH</span>
          </span>
        </>
      )}
    </button>
  );
}

// ==========================================
// 3. VISTAS
// ==========================================

interface VistaProps {
  fecha: string;
  porDia: Map<string, OT[]>;
  onAbrir: (ot: OT) => void;
  onIrDia: (iso: string) => void;
  hoy: string;
}

/** Mes: grilla de lunes a domingo. */
export function WorkspaceMonthView({ fecha, porDia, onAbrir, onIrDia, hoy }: VistaProps) {
  const primero = `${fecha.slice(0, 7)}-01`;
  const inicio = lunesDe(primero);
  const d = aFecha(primero);
  const diasMes = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const celdas = Math.ceil((((d.getDay() + 6) % 7) + diasMes) / 7) * 7;
  const mes = fecha.slice(0, 7);

  return (
    <div className="overflow-x-auto">
      <div className="grid min-w-[640px] grid-cols-7 overflow-hidden rounded-[var(--radius-card)] border border-line bg-line gap-px">
        {DIAS_CORTOS.map((h) => (
          <div key={h}  className="bg-surface-raised px-2 py-2 text-center text-xs font-semibold text-ink-muted">{h}</div>
        ))}
        {Array.from({ length: celdas }, (_, i) => {
          const iso = sumarDias(inicio, i);
          const delMes = iso.slice(0, 7) === mes;
          const lista = porDia.get(iso) || [];
          const esHoy = iso === hoy;
          return (
            <div
              key={iso}
              className={`flex min-h-32 min-w-0 flex-col gap-1 p-1.5 ${delMes ? 'bg-surface' : 'bg-surface-raised/60'}`}
            >
              <button
                type="button"
                onClick={() => onIrDia(iso)}
                aria-label={`Ver el día ${fechaLarga(iso)} (${lista.length} OT)`}
                className={`flex items-center justify-between rounded px-1 text-sm hover:bg-surface-raised ${delMes ? 'text-ink' : 'text-ink-subtle'}`}
              >
                <span className={`tabular-nums ${esHoy ? 'inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-accent-strong px-1 font-semibold text-slate-950' : ''}`}>
                  {aFecha(iso).getDate()}
                </span>
                {lista.length > 0 && <span className="text-xs text-ink-muted tabular-nums">{lista.length} OT</span>}
              </button>
              {lista.slice(0, 3).map((ot) => <ActividadChip key={ot.codigo} ot={ot} onClick={() => onAbrir(ot)} />)}
              {lista.length > 3 && (
                <button type="button" onClick={() => onIrDia(iso)} className="rounded px-1 text-left text-xs font-medium text-accent hover:underline">
                  {lista.length - 3} más
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Semana: siete columnas de lunes a domingo. */
export function WorkspaceWeekView({ fecha, porDia, onAbrir, onIrDia, hoy }: VistaProps) {
  const lunes = lunesDe(fecha);
  return (
    <div className="overflow-x-auto">
      <div className="grid min-w-[700px] grid-cols-7 gap-2">
        {Array.from({ length: 7 }, (_, i) => {
          const iso = sumarDias(lunes, i);
          const lista = porDia.get(iso) || [];
          return (
            <section key={iso} aria-label={fechaLarga(iso)} className={`flex min-h-80 flex-col rounded-[var(--radius-card)] border bg-surface ${iso === hoy ? 'border-accent' : 'border-line'}`}>
              <button type="button" onClick={() => onIrDia(iso)} className="border-b border-line px-2 py-2 text-left hover:bg-surface-raised">
                <span className="block text-xs font-medium text-ink-muted">{DIAS_CORTOS[i]}</span>
                <span className="block text-lg font-semibold text-ink tabular-nums">{aFecha(iso).getDate()}</span>
              </button>
              <div className="flex flex-1 flex-col gap-1.5 p-1.5">
                {lista.length === 0
                  ? <p className="px-1 py-4 text-center text-xs text-ink-muted">Sin OTs</p>
                  : lista.map((ot) => <ActividadChip key={ot.codigo} ot={ot} detalle onClick={() => onAbrir(ot)} />)}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

interface DiaProps {
  fecha: string;
  porDia: Map<string, OT[]>;
  plantas: Planta[];
  onAbrir: (ot: OT) => void;
  onProgramar: (ot: OT) => void;
  isPlanner: boolean;
}

/** Día: una fila por OT con lo necesario para despachar. */
export function WorkspaceDayView({ fecha, porDia, plantas, onAbrir, onProgramar, isPlanner }: DiaProps) {
  const lista = [...(porDia.get(fecha) || [])].sort((a, b) => (a.responsable || '').localeCompare(b.responsable || '', 'es') || a.codigo.localeCompare(b.codigo));
  const hh = lista.reduce((s, o) => s + (o.hhEstimadas || 8), 0);
  if (lista.length === 0) {
    return <p className="rounded-[var(--radius-card)] border border-line bg-surface px-4 py-16 text-center text-sm text-ink-muted">No hay OTs programadas para este día.</p>;
  }
  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-muted"><span className="font-semibold text-ink tabular-nums">{lista.length}</span> OT · <span className="tabular-nums">{hh}</span> HH planificadas</p>
      <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">
        {lista.map((ot) => {
          const zona = plantas.find(p => p.id === ot.plantaId || p.name === ot.plantaNombre)?.zona;
          return (
            <li key={ot.codigo} className="flex flex-col gap-3 p-4 md:flex-row md:items-center">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-semibold text-ink">{ot.codigo}</span>
                  <StatusBadge estado={ot.estado} />
                  {estaBloqueada(ot) && <Badge tono="danger">Bloqueada</Badge>}
                  {requierePermiso(ot) && <Badge tono="info">Requiere permiso</Badge>}
                </div>
                <p className="truncate text-sm text-ink">{ot.activo}</p>
                <p className="text-sm text-ink-muted">{ot.plantaNombre}{zona ? ` · Zona ${zona}` : ''} · {ot.tipo}</p>
              </div>
              <dl className="grid shrink-0 grid-cols-3 gap-x-6 gap-y-1 text-sm md:w-[26rem]">
                <div><dt className="text-xs text-ink-muted">Técnico</dt><dd className={sinTecnico(ot) ? 'text-warn' : 'text-ink'}>{sinTecnico(ot) ? 'Sin técnico' : ot.responsable}</dd></div>
                <div><dt className="text-xs text-ink-muted">Supervisor</dt><dd className="text-ink">{ot.supervisor || '—'}</dd></div>
                <div><dt className="text-xs text-ink-muted">HH · Prioridad</dt><dd className="text-ink"><span className="tabular-nums">{ot.hhEstimadas || 8}</span> · <PrioridadTexto prioridad={ot.prioridad} /></dd></div>
              </dl>
              <div className="flex shrink-0 gap-2">
                <Button size="sm" onClick={() => onAbrir(ot)}>Ver</Button>
                {isPlanner && <Button size="sm" variant="primary" onClick={() => onProgramar(ot)}>Reprogramar</Button>}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// -- Lista (tabla de despacho) --
interface DispatchListProps {
  ots: OT[];
  plantas: Planta[];
  setSelectedOt: (ot: OT) => void;
  onOpenScheduleModal: (ot: OT) => void;
  isPlanner: boolean;
}

export function WorkspaceDispatchList({ ots, plantas, setSelectedOt, onOpenScheduleModal, isPlanner }: DispatchListProps) {
  const zonaDe = (ot: OT) => plantas.find(p => p.id === ot.plantaId || p.name === ot.plantaNombre)?.zona || '';
  // Sin programar primero; luego por fecha
  const filas = [...ots].sort((a, b) => (a.fechaInicio ? 1 : 0) - (b.fechaInicio ? 1 : 0) || (a.fechaInicio || '').localeCompare(b.fechaInicio || ''));

  const columnas: GridColumn<OT>[] = [
    { id: 'codigo', header: 'OT', value: o => o.codigo, mono: true, width: '9rem', canHide: false },
    { id: 'planta', header: 'Planta', value: o => o.plantaNombre, filter: 'select', width: '7.5rem' },
    { id: 'zona', header: 'Zona', value: zonaDe, filter: 'select', width: '6rem', defaultHidden: true },
    { id: 'activo', header: 'Activo', value: o => o.activo },
    { id: 'tipo', header: 'Tipo', value: o => o.tipo, filter: 'select', width: '7rem' },
    {
      id: 'fecha', header: 'Programada', width: '7rem',
      value: o => (o.fechaInicio ? fechaCorta(o.fechaInicio) : 'Sin programar'),
      sortValue: o => o.fechaInicio || '',
      render: o => (o.fechaInicio ? <span className="tabular-nums">{fechaCorta(o.fechaInicio)}</span> : <span className="text-warn">Sin programar</span>),
    },
    {
      id: 'tecnico', header: 'Técnico', value: o => (sinTecnico(o) ? 'Sin técnico' : o.responsable), filter: 'select', width: '8.5rem',
      render: o => (sinTecnico(o) ? <span className="text-warn">Sin técnico</span> : <>{o.responsable}</>),
    },
    { id: 'supervisor', header: 'Supervisor', value: o => o.supervisor || '', filter: 'select', width: '9rem', defaultHidden: true },
    { id: 'hh', header: 'HH', value: o => o.hhEstimadas || 8, sortValue: o => o.hhEstimadas || 8, align: 'right', width: '4rem', filter: false, defaultHidden: true },
    { id: 'prioridad', header: 'Prioridad', value: o => o.prioridad, filter: 'select', width: '6rem', render: o => <PrioridadTexto prioridad={o.prioridad} /> },
    { id: 'estado', header: 'Estado', value: o => o.estado, filter: 'select', width: '10rem', render: o => <StatusBadge estado={o.estado} /> },
  ];
  if (isPlanner) {
    columnas.push({
      id: 'accion', header: 'Acción', value: () => '', filter: false, sortable: false, canHide: false, width: '7.5rem',
      render: o => (esFinal(o.estado) ? <span className="text-ink-muted">—</span> : (
        <Button size="sm" variant={o.fechaInicio ? 'secondary' : 'primary'} onClick={(e) => { e.stopPropagation(); onOpenScheduleModal(o); }}>
          {o.fechaInicio ? 'Reprogramar' : 'Programar'}
        </Button>
      )),
    });
  }

  return (
    <DataGrid
      rows={filas}
      columns={columnas}
      rowKey={o => o.codigo}
      caption="Lista de OTs para programar y despachar"
      onRowClick={setSelectedOt}
      rowLabel={o => `Ver OT ${o.codigo}`}
      rowTone={o => (estaBloqueada(o) ? 'danger' : undefined)}
      minWidth="1000px"
      vacio="No hay OTs con estos filtros."
    />
  );
}

// -- Conflictos --
interface ConflictPanelProps {
  conflicts: WorkspaceConflict[];
  onOpenOt: (codigo: string) => void;
}

export function WorkspaceConflictPanel({ conflicts, onOpenOt }: ConflictPanelProps) {
  const [todos, setTodos] = useState(false);
  const graves = conflicts.filter(c => c.type === 'danger').length;
  const ordenados = [...conflicts].sort((a, b) => (a.type === b.type ? 0 : a.type === 'danger' ? -1 : 1));
  const visibles = todos ? ordenados : ordenados.slice(0, 4);

  return (
    <section aria-labelledby="ws-conflictos" className="rounded-[var(--radius-card)] border border-line bg-surface">
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <h2 id="ws-conflictos" className="text-sm font-semibold text-ink">Conflictos</h2>
        {conflicts.length > 0
          ? <Badge tono={graves > 0 ? 'danger' : 'warn'} title={`${graves} graves`}>{conflicts.length}</Badge>
          : <Badge tono="ok">0</Badge>}
      </div>
      {conflicts.length === 0 ? (
        <p className="flex items-center gap-2 px-4 py-3 text-sm text-ink-muted">
          <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0 text-ok" /> Sin conflictos de programación.
        </p>
      ) : (
        <>
          <ul className="divide-y divide-line">
            {visibles.map((c) => (
              <li key={c.id} className="flex gap-2.5 px-4 py-2.5">
                <AlertTriangle aria-hidden="true" className={`mt-0.5 h-4 w-4 shrink-0 ${c.type === 'danger' ? 'text-danger' : 'text-warn'}`} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-ink">{c.title}</p>
                  <p className="text-xs text-ink-muted text-pretty">{c.description}</p>
                  {c.otCodigo && (
                    <button type="button" onClick={() => onOpenOt(c.otCodigo!)} className="mt-0.5 inline-flex items-center gap-0.5 text-xs font-medium text-accent hover:underline">
                      Ver OT <span className="font-mono">{c.otCodigo}</span> <ChevronRight aria-hidden="true" className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {conflicts.length > 4 && (
            <div className="border-t border-line px-4 py-2">
              <button type="button" onClick={() => setTodos(!todos)} aria-expanded={todos} className="text-xs font-medium text-accent hover:underline">
                {todos ? 'Ver menos' : `Ver los ${conflicts.length}`}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

// ==========================================
// 4. FORMULARIO DE PROGRAMACIÓN / REPROGRAMACIÓN
// ==========================================
interface ScheduleModalProps {
  isOpen: boolean;
  onClose: () => void;
  ot: OT | null;
  plantas: Planta[];
  username: string;
  /** 17B: todas las OTs, para ofrecer los correctivos pendientes de la misma planta. */
  ots?: OT[];
  onSave: (
    otCodigo: string,
    data: {
      fechaInicio: string;
      responsable: string;
      supervisor: string;
      hhEstimadas: number;
      estado: OTEstado;
      observaciones: string;
      motivoReprogramacion?: string;
      /** 17B: correctivos de la planta que se suman a esta visita. */
      sumarCodigos?: string[];
    }
  ) => void;
}

// 17B: los hooks del formulario viven en un componente aparte (antes se llamaban después de un
// "return null", lo que React no permite) y se reinician al abrir otra OT.
export function WorkspaceScheduleModal(props: ScheduleModalProps) {
  if (!props.isOpen || !props.ot) return null;
  return <ScheduleModalBody key={props.ot.codigo} {...props} ot={props.ot} />;
}

const etiqueta = 'mb-1 block text-xs font-medium text-ink-muted';
/** Destinos que tienen sentido al programar una visita (el resto se gestiona en la ficha de la OT). */
const ESTADOS_PROGRAMACION: OTEstado[] = ['Por asignar', 'Asignada', 'Programada', 'En progreso', 'Pausada'];

function ScheduleModalBody({
  onClose,
  ot,
  plantas,
  onSave,
  ots = [],
}: ScheduleModalProps & { ot: OT; key?: string }) {

  const isRescheduling = !!ot.fechaInicio;

  const [date, setDate] = useState(ot.fechaInicio || localIsoDate());
  const [duration, setDuration] = useState(ot.hhEstimadas || 8);
  // Sin valores por defecto: quien programa elige técnico y supervisor
  const [supervisor, setSupervisor] = useState(ot.supervisor || '');
  const [responsable, setResponsable] = useState(ot.responsable && ot.responsable !== 'Por definir' ? ot.responsable : '');
  // 17G: al programar una OT "Por asignar" se propone "Programada"; los destinos salen de nextEstados
  const [estado, setEstado] = useState<OTEstado>(!ot.estado || esPorAsignar(ot.estado) ? 'Programada' : ot.estado);
  const destinos = nextEstados(ot.estado).filter(e => ESTADOS_PROGRAMACION.includes(e));
  const [observaciones, setObservaciones] = useState(ot.observaciones || '');
  const [motivo, setMotivo] = useState('Clima / Condiciones Atmosféricas');
  const [sumar, setSumar] = useState<Set<string>>(new Set());
  const pendientes = correctivosPendientes(ots, ot.plantaId, ot.codigo, date);

  const zona = plantas.find(p => p.id === ot.plantaId || p.name === ot.plantaNombre)?.zona;

  const supervisores = [...new Set([...nombresDelEquipo(['SUPERVISOR_TERRENO']), 'Alejandro Rojas', 'Mauricio Valdés', 'Francisco Jara', ...(ot.supervisor ? [ot.supervisor] : [])])];
  // Técnicos de referencia más quienes ya tienen OTs asignadas (usuarios reales del piloto)
  const tecnicos = [...new Set([...nombresDelEquipo(['TECNICO_OM', 'INGENIERO_OM']), 'Cristián Barraza', 'Eduardo Carvallo', 'Daniel Godoy', 'Yasmín Castro', 'Beatriz Loyola', 'Héctor Mellado',
    ...ots.map(o => o.responsable?.trim()).filter((n): n is string => Boolean(n) && n !== 'Por definir')])].sort((a, b) => a.localeCompare(b, 'es'));
  const motivos = [
    'Clima / Condiciones Atmosféricas',
    'Repuesto no disponible (Bodega)',
    'Flota no disponible (Vehículos)',
    'Permiso pendiente / Autorización',
    'Prioridad cliente / SCADA',
    'Sobrecarga técnico (SLA)',
    'Otro motivo operativo'
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(ot.codigo, {
      fechaInicio: date,
      responsable,
      supervisor,
      hhEstimadas: Number(duration),
      estado,
      observaciones,
      motivoReprogramacion: isRescheduling ? motivo : undefined,
      sumarCodigos: [...sumar],
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-page/80 p-4 backdrop-blur-sm" onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="ws-prog-titulo" className="w-full max-w-xl overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h2 id="ws-prog-titulo" className="text-lg font-semibold text-ink">
              {isRescheduling ? 'Reprogramar visita' : 'Programar visita'}
            </h2>
            <p className="text-sm text-ink-muted">OT <span className="font-mono text-ink">{ot.codigo}</span> · <StatusBadge estado={ot.estado} /></p>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Cerrar" icon={<X />} />
        </div>

        <form onSubmit={handleSubmit} className="max-h-[80vh] space-y-5 overflow-y-auto p-5">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-[var(--radius-control)] border border-line bg-surface-raised p-3 text-sm">
            <div><dt className="text-xs text-ink-muted">Planta</dt><dd className="text-ink">{ot.plantaNombre}{zona ? ` (Zona ${zona})` : ''}</dd></div>
            <div><dt className="text-xs text-ink-muted">Activo</dt><dd className="text-ink">{ot.activo}</dd></div>
            <div><dt className="text-xs text-ink-muted">Tipo</dt><dd className="text-ink">{ot.tipo}</dd></div>
            <div><dt className="text-xs text-ink-muted">Prioridad</dt><dd><PrioridadTexto prioridad={ot.prioridad} /></dd></div>
          </dl>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="ws-fecha" className={etiqueta}>Fecha programada</label>
              <input id="ws-fecha" type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label htmlFor="ws-hh" className={etiqueta}>HH estimadas</label>
              <input id="ws-hh" type="number" min="1" max="24" required value={duration} onChange={(e) => setDuration(Number(e.target.value))} className={inputClass} />
            </div>
            <div>
              <label htmlFor="ws-tecnico" className={etiqueta}>Técnico responsable</label>
              <select id="ws-tecnico" value={responsable} onChange={(e) => setResponsable(e.target.value)} required className={selectClass}>
                <option value="" disabled>Elegir técnico</option>
                {tecnicos.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="ws-supervisor" className={etiqueta}>Supervisor</label>
              <select id="ws-supervisor" value={supervisor} onChange={(e) => setSupervisor(e.target.value)} required className={selectClass}>
                <option value="" disabled>Elegir supervisor</option>
                {supervisores.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="ws-estado" className={etiqueta}>Estado</label>
              <select id="ws-estado" value={estado} onChange={(e) => setEstado(e.target.value as OTEstado)} className={selectClass}>
                <option value={ot.estado}>{ot.estado} (estado actual)</option>
                {destinos.map(e => <option key={e} value={e}>{e}</option>)}
              </select>
            </div>
          </div>

          {isRescheduling && (
            <div className="space-y-1.5 rounded-[var(--radius-control)] border border-warn/30 bg-warn/10 p-3">
              <label htmlFor="ws-motivo" className="block text-sm font-medium text-ink">Motivo de la reprogramación (obligatorio)</label>
              <select id="ws-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} className={selectClass}>
                {motivos.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
              <p className="text-xs text-ink-muted">Suma una reprogramación al historial de la OT.</p>
            </div>
          )}

          {(ot.reprogramacionesCount ?? 0) > 0 && (
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-[var(--radius-control)] border border-line p-3 text-sm">
              <div><dt className="text-xs text-ink-muted">Reprogramaciones</dt><dd className="font-semibold text-warn tabular-nums">{ot.reprogramacionesCount}</dd></div>
              <div><dt className="text-xs text-ink-muted">Fecha original</dt><dd className="text-ink tabular-nums">{fechaCorta(ot.fechaOriginal) || 'No registrada'}</dd></div>
              <div><dt className="text-xs text-ink-muted">Último motivo</dt><dd className="text-ink">{ot.ultimoMotivoReprogramacion || '—'}</dd></div>
              <div><dt className="text-xs text-ink-muted">Registrado por</dt><dd className="text-ink">{ot.ultimoUsuarioReprogramacion || '—'}</dd></div>
            </dl>
          )}

          {/* 17B: aprovechar el viaje con los correctivos pendientes de la planta */}
          {pendientes.length > 0 && (
            <fieldset className="space-y-2 rounded-[var(--radius-control)] border border-warn/30 bg-warn/10 p-3">
              <legend className="px-1 text-sm font-semibold text-ink">Correctivos pendientes en {ot.plantaNombre} ({pendientes.length})</legend>
              <p className="text-sm text-ink-muted">Marca los que quieres resolver en esta misma visita: quedan programados el mismo día con el mismo técnico.</p>
              <ul className="space-y-1">
                {pendientes.map(p => (
                  <li key={p.ot.codigo}>
                    <label className={`flex min-h-11 items-start gap-2 text-sm ${p.sumable ? 'cursor-pointer text-ink' : 'text-ink-muted'}`}>
                      <input type="checkbox" className="mt-1 h-5 w-5 accent-[var(--color-accent-strong)] disabled:opacity-40" disabled={!p.sumable}
                        checked={sumar.has(p.ot.codigo)}
                        onChange={() => setSumar(prev => { const n = new Set(prev); if (n.has(p.ot.codigo)) n.delete(p.ot.codigo); else n.add(p.ot.codigo); return n; })} />
                      <span className="min-w-0">
                        <span className="font-mono">{p.ot.codigo}</span> · {p.ot.prioridad} · {p.ot.diagnosticoInicial || p.ot.activo}
                        <span className="block text-xs text-ink-muted">
                          {p.antiguedad} día{p.antiguedad === 1 ? '' : 's'} de antigüedad · {p.ot.estado}{p.ot.fechaInicio && p.sumable ? ` (${fechaCorta(p.ot.fechaInicio)})` : ''}{p.motivo ? ` · ${p.motivo}` : ''}
                        </span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          )}

          <div>
            <label htmlFor="ws-notas" className={etiqueta}>Notas para el despacho</label>
            <textarea
              id="ws-notas"
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
              placeholder="Herramientas, accesos, permisos..."
              className={textareaClass}
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button onClick={onClose}>Cancelar</Button>
            <Button type="submit" variant="primary">
              {isRescheduling ? 'Confirmar reprogramación' : 'Programar visita'}{sumar.size ? ` (+${sumar.size} correctivo${sumar.size === 1 ? '' : 's'})` : ''}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
