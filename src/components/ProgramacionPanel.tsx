/**
 * Programación: calendario de visitas por mes, semana y día, y lista de despacho.
 * Define cuándo, dónde y quién ejecuta cada OT. Todo cambio de estado pasa por `transitionOT`.
 * Lo usan ORBI Workspace (con su encabezado de página) y la pestaña "Programación" de OT Center.
 */
import React, { useMemo, useState } from 'react';
import { notify } from './Toaster';
import { elegirOpcion } from './Dialogo';
import { CalendarCheck, ChevronLeft, ChevronRight, ExternalLink, FileText, Search, SlidersHorizontal, X } from 'lucide-react';
import { Planta, OT, OTEstado, RoleType } from '../types';
import { transitionOT, esFinal, esPausada } from '../domain/otStateMachine';
import { loadCodes } from '../data/cmmsStore';
import { implicitWaitCode, localIsoDate } from '../domain/cmms';
import Button from './ui/Button';
import Tabs, { panelId, tabId, type TabItem } from './ui/Tabs';
import StatusBadge, { Badge } from './ui/StatusBadge';
import { Field, inputClass, selectClass } from './ui/FormSection';
import { Kpi } from './TableroPlazos';
import { fechaCorta, PrioridadTexto } from './TablaOTs';
import {
  WorkspaceMonthView,
  WorkspaceWeekView,
  WorkspaceDayView,
  WorkspaceDispatchList,
  WorkspaceConflictPanel,
  WorkspaceScheduleModal,
  detectWorkspaceConflicts,
  estaBloqueada,
  requierePermiso,
  sinTecnico,
  sumarDias,
  lunesDe,
  fechaLarga,
} from './WorkspaceViews';

export interface ProgramacionPanelProps {
  plantas: Planta[];
  ots: OT[];
  onUpdateOts?: (updatedOts: OT[]) => void;
  userRole: string;
  escalas?: any[];
  username?: string;
  /** Cambiar de módulo (Workspace → OT Center). */
  onNavigate?: (view: string) => void;
  /** Abrir la ficha de la OT (dentro de OT Center). */
  onOpenOt?: (ot: OT) => void;
  /** Encabezado propio con las pestañas de vista (por defecto, solo las pestañas). */
  encabezado?: (pestanas: React.ReactNode, registros: number, vista: string) => React.ReactNode;
  /** Pestaña adicional con contenido propio (p. ej. carga de técnicos). */
  extra?: { label: string; contenido: React.ReactNode };
}

type Vista = 'mes' | 'semana' | 'dia' | 'despacho' | 'extra';

const VISTAS: TabItem<Vista>[] = [
  { id: 'mes', label: 'Mes' },
  { id: 'semana', label: 'Semana' },
  { id: 'dia', label: 'Día' },
  { id: 'despacho', label: 'Lista' },
];

const TODOS = '';
const cerrada = (o: OT) => esFinal(o.estado);
const unicos = (xs: (string | undefined)[]) => [...new Set(xs.map(x => x?.trim()).filter((x): x is string => Boolean(x)))].sort((a, b) => a.localeCompare(b, 'es'));

export default function ProgramacionPanel({
  plantas,
  ots,
  onUpdateOts,
  userRole,
  escalas = [],
  username = 'Supervisor O&M',
  onNavigate,
  onOpenOt,
  encabezado,
  extra,
}: ProgramacionPanelProps) {
  const hoy = localIsoDate();
  const [vista, setVista] = useState<Vista>('mes');
  const [fecha, setFecha] = useState<string>(hoy);

  // Filtros visibles
  const [filterPlanta, setFilterPlanta] = useState(TODOS);
  const [filterResponsable, setFilterResponsable] = useState(TODOS);
  const [filterEstado, setFilterEstado] = useState(TODOS);
  const [filterSearch, setFilterSearch] = useState('');
  // Más filtros
  const [masFiltros, setMasFiltros] = useState(false);
  const [filterZona, setFilterZona] = useState(TODOS);
  const [filterSupervisor, setFilterSupervisor] = useState(TODOS);
  const [filterPrioridad, setFilterPrioridad] = useState(TODOS);
  const [filterTipo, setFilterTipo] = useState(TODOS);
  const [filterRequierePTW, setFilterRequierePTW] = useState(TODOS);
  const [filterBloqueada, setFilterBloqueada] = useState(TODOS);

  const [selectedOt, setSelectedOt] = useState<OT | null>(null);
  const [isScheduling, setIsScheduling] = useState<boolean>(false);

  const isPlanner = ['SUPER_ADMIN_ORBI', 'JEFE_OM', 'COORDINADOR_OM', 'PLANIFICACION', 'GERENCIA'].includes(userRole);

  const zonaDe = (ot: OT) => plantas.find((p) => p.id === ot.plantaId || p.name === ot.plantaNombre)?.zona || '';

  const visibles = ots.filter((o) => o.estado !== 'Borrador');
  const opciones = useMemo(() => ({
    tecnicos: unicos(visibles.map(o => (sinTecnico(o) ? undefined : o.responsable))),
    supervisores: unicos(visibles.map(o => o.supervisor)),
    estados: unicos(visibles.map(o => o.estado)),
    tipos: unicos(visibles.map(o => o.tipo)),
    plantas: unicos(visibles.map(o => o.plantaId)).map(id => ({ id, nombre: plantas.find(p => p.id === id)?.name || visibles.find(o => o.plantaId === id)?.plantaNombre || id }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
  }), [ots, plantas]); // eslint-disable-line react-hooks/exhaustive-deps

  const cumpleFiltros = (ot: OT) => {
    if (filterPlanta && ot.plantaId !== filterPlanta) return false;
    if (filterResponsable && ot.responsable !== filterResponsable) return false;
    if (filterEstado && ot.estado !== filterEstado) return false;
    if (filterZona && zonaDe(ot) !== filterZona) return false;
    if (filterSupervisor && ot.supervisor !== filterSupervisor) return false;
    if (filterPrioridad && ot.prioridad !== filterPrioridad) return false;
    if (filterTipo && ot.tipo !== filterTipo) return false;
    if (filterRequierePTW && (requierePermiso(ot) ? 'Sí' : 'No') !== filterRequierePTW) return false;
    if (filterBloqueada && (estaBloqueada(ot) ? 'Sí' : 'No') !== filterBloqueada) return false;
    if (filterSearch) {
      const q = filterSearch.toLowerCase();
      return [ot.codigo, ot.activo, ot.responsable, ot.tipo, ot.plantaNombre].some(v => (v || '').toLowerCase().includes(q));
    }
    return true;
  };

  // OTs con fecha van al calendario; las abiertas sin fecha quedan "sin programar".
  const filtradas = visibles.filter(cumpleFiltros);
  const programadas = filtradas.filter((o) => !!o.fechaInicio);
  const pendingOts = filtradas.filter((o) => !o.fechaInicio && !cerrada(o));
  const conflicts = detectWorkspaceConflicts(filtradas.filter((o) => !cerrada(o)), hoy);

  const porDia = useMemo(() => {
    const m = new Map<string, OT[]>();
    for (const o of programadas) {
      const k = o.fechaInicio.slice(0, 10);
      const l = m.get(k);
      if (l) l.push(o); else m.set(k, [o]);
    }
    for (const l of m.values()) l.sort((a, b) => a.codigo.localeCompare(b.codigo));
    return m;
  }, [programadas]);

  // Indicadores (sobre lo filtrado)
  const lunes = lunesDe(hoy);
  const domingo = sumarDias(lunes, 6);
  const semana = programadas.filter((o) => !cerrada(o) && o.fechaInicio >= lunes && o.fechaInicio <= domingo);
  const hhSemana = semana.reduce((s, o) => s + (o.hhEstimadas || 8), 0);
  const sinTecnicoProg = programadas.filter((o) => !cerrada(o) && o.fechaInicio >= hoy && sinTecnico(o)).length;
  const graves = conflicts.filter((c) => c.type === 'danger').length;

  const extrasActivos = [filterZona, filterSupervisor, filterPrioridad, filterTipo, filterRequierePTW, filterBloqueada].filter(Boolean).length;
  const hayFiltros = extrasActivos > 0 || !!(filterPlanta || filterResponsable || filterEstado || filterSearch);
  const limpiar = () => {
    [setFilterPlanta, setFilterResponsable, setFilterEstado, setFilterSearch, setFilterZona, setFilterSupervisor,
      setFilterPrioridad, setFilterTipo, setFilterRequierePTW, setFilterBloqueada].forEach((f) => f(''));
  };

  // 17A: aplica cambios a una OT; si cambia el estado, pasa por la máquina de estados única.
  const withEstado = (o: OT, to: OTEstado | undefined, patch: Partial<OT>, comentario: string): OT | null => {
    if (!to || to === o.estado) return { ...o, ...patch };
    const result = transitionOT(o, to, { usuario: username, rol: userRole as RoleType, comentario, escalaciones: escalas }, patch);
    if (result.ok === false) {
      notify(result.error);
      return null;
    }
    return result.ot;
  };

  const handleScheduleOt = (ot: OT) => {
    setSelectedOt(ot);
    setIsScheduling(true);
  };

  /** 17G: pausar exige un motivo codificado; se pide en un diálogo propio (antes con window.prompt). */
  const motivoDePausa = async (o: OT, to: OTEstado | undefined): Promise<string | undefined | null> => {
    if (!to || to === o.estado || !esPausada(to) || implicitWaitCode(to) || o.motivoEsperaCodigo) return undefined;
    const codes = loadCodes().espera;
    return elegirOpcion({
      titulo: `Pausar la OT ${o.codigo}`,
      mensaje: 'Elige el motivo de la pausa. Queda en el historial de la OT.',
      etiqueta: 'Motivo de la pausa',
      opciones: codes.map(c => ({ valor: c.codigo, texto: `${c.codigo} — ${c.descripcion}` })),
      inicial: codes.some(c => c.codigo === 'OTRO') ? 'OTRO' : codes[0]?.codigo,
      accion: 'Pausar',
    });
  };

  const handleWorkspaceScheduleSave = async (
    otCodigo: string,
    data: {
      fechaInicio: string;
      responsable: string;
      supervisor: string;
      hhEstimadas: number;
      estado: OTEstado;
      observaciones: string;
      motivoReprogramacion?: string;
      sumarCodigos?: string[];
    }
  ) => {
    const o = ots.find((x) => x.codigo === otCodigo);
    if (!o) return;
    const isRescheduling = !!o.fechaInicio && o.fechaInicio !== data.fechaInicio;
    const patch: Partial<OT> = {
      fechaInicio: data.fechaInicio,
      responsable: data.responsable,
      supervisor: data.supervisor,
      hhEstimadas: data.hhEstimadas,
      observaciones: data.observaciones,
      reprogramacionesCount: (o.reprogramacionesCount || 0) + (isRescheduling ? 1 : 0),
      fechaOriginal: o.fechaOriginal || o.fechaInicio || data.fechaInicio,
      ultimoMotivoReprogramacion: isRescheduling ? (data.motivoReprogramacion || 'Reprogramación en Workspace') : o.ultimoMotivoReprogramacion,
      ultimoUsuarioReprogramacion: isRescheduling ? (username || 'Supervisor O&M') : o.ultimoUsuarioReprogramacion,
    };
    const motivo = await motivoDePausa(o, data.estado);
    if (motivo === null) return; // canceló la pausa
    if (motivo) patch.motivoEsperaCodigo = motivo;
    const next = withEstado(o, data.estado, patch, data.motivoReprogramacion || 'Programación desde Workspace');
    if (!next) return;
    // 17B: correctivos de la misma planta que se resuelven en esta visita (todo en un solo cambio de la lista)
    let lista = ots.map((x) => (x.codigo === next.codigo ? next : x));
    const sumados: string[] = [];
    for (const codigo of data.sumarCodigos ?? []) {
      const c = lista.find((x) => x.codigo === codigo);
      if (!c) continue;
      const prog = withEstado(c, 'Programada', {
        fechaInicio: data.fechaInicio,
        responsable: data.responsable,
        tecnicoAsignado: data.responsable,
        supervisor: data.supervisor,
        observaciones: `${c.observaciones || ''}\n[Se resuelve en la visita de la OT ${next.codigo} del ${data.fechaInicio}]`.trim(),
      }, `Sumado a la visita de la OT ${next.codigo}`);
      if (!prog) continue;
      lista = lista.map((x) => (x.codigo === prog.codigo ? prog : x));
      sumados.push(codigo);
    }
    onUpdateOts?.(lista);
    if (sumados.length) notify(`Visita programada con ${sumados.length} correctivo(s) más: ${sumados.join(', ')}.`);
    setIsScheduling(false);
    setSelectedOt(null);
  };

  const abrirPorCodigo = (codigo: string) => {
    const ot = ots.find((o) => o.codigo === codigo);
    if (ot) setSelectedOt(ot);
  };
  const irDia = (iso: string) => { setFecha(iso); setVista('dia'); };

  // Navegación del período
  const paso = (n: number) => {
    if (vista === 'mes') {
      const [a, m] = fecha.split('-').map(Number);
      const d = new Date(a, m - 1 + n, 1);
      setFecha(localIsoDate(d));
    } else setFecha(sumarDias(fecha, vista === 'semana' ? 7 * n : n));
  };
  const periodo = vista === 'mes'
    ? fechaLarga(fecha, { month: 'long', year: 'numeric' })
    : vista === 'semana'
      ? `Semana del ${fechaLarga(lunesDe(fecha), { day: 'numeric', month: 'long' }).toLowerCase()} al ${fechaLarga(sumarDias(lunesDe(fecha), 6), { day: 'numeric', month: 'long', year: 'numeric' }).toLowerCase()}`
      : fechaLarga(fecha);

  const pestanas: TabItem<Vista>[] = extra ? [...VISTAS, { id: 'extra', label: extra.label }] : VISTAS;
  const vistaActual = pestanas.find((v) => v.id === vista)!;
  const tabs = <Tabs tabs={pestanas} value={vista} onChange={setVista} ariaLabel="Vista de la programación" idPrefix="programacion" className={encabezado ? '-mb-[17px] border-b-0' : 'mb-6'} />;

  return (
    <div>
      {encabezado ? encabezado(tabs, filtradas.length, vistaActual.label) : tabs}

      {vista === 'extra' && extra ? (
        <div role="tabpanel" id={panelId('programacion', vista)} aria-labelledby={tabId('programacion', vista)}>{extra.contenido}</div>
      ) : (<>

      {/* Cuatro indicadores */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi titulo="Esta semana" valor={String(semana.length)} detalle={`${hhSemana} HH planificadas del lunes al domingo`} tono="info" />
        <Kpi titulo="Sin programar" valor={String(pendingOts.length)} detalle="OTs abiertas sin fecha" tono={pendingOts.length ? 'warn' : 'ok'} />
        <Kpi titulo="Sin técnico" valor={String(sinTecnicoProg)} detalle="Programadas desde hoy sin responsable" tono={sinTecnicoProg ? 'warn' : 'ok'} />
        <Kpi titulo="Conflictos" valor={String(conflicts.length)} detalle={graves ? `${graves} graves` : 'Ninguno grave'} tono={graves ? 'danger' : conflicts.length ? 'warn' : 'ok'} />
      </div>

      {/* Filtros */}
      <section aria-label="Filtros" className="mb-6 rounded-[var(--radius-card)] border border-line bg-surface p-4">
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,1.3fr)_auto]">
          <Field label="Planta">
            {(id) => (
              <select id={id} value={filterPlanta} onChange={(e) => setFilterPlanta(e.target.value)} className={selectClass}>
                <option value="">Todas</option>
                {opciones.plantas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              </select>
            )}
          </Field>
          <Field label="Técnico">
            {(id) => (
              <select id={id} value={filterResponsable} onChange={(e) => setFilterResponsable(e.target.value)} className={selectClass}>
                <option value="">Todos</option>
                {opciones.tecnicos.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            )}
          </Field>
          <Field label="Estado">
            {(id) => (
              <select id={id} value={filterEstado} onChange={(e) => setFilterEstado(e.target.value)} className={selectClass}>
                <option value="">Todos</option>
                {opciones.estados.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            )}
          </Field>
          <Field label="Buscar">
            {(id) => (
              <div className="relative">
                <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                <input id={id} type="search" value={filterSearch} onChange={(e) => setFilterSearch(e.target.value)} placeholder="OT, activo, técnico o planta" className={`${inputClass} pl-9`} />
              </div>
            )}
          </Field>
          <div className="flex gap-2">
            <Button icon={<SlidersHorizontal />} aria-expanded={masFiltros} aria-controls="ws-mas-filtros" onClick={() => setMasFiltros(!masFiltros)}>
              Más filtros{extrasActivos ? ` (${extrasActivos})` : ''}
            </Button>
            {hayFiltros && <Button variant="ghost" icon={<X />} onClick={limpiar}>Limpiar</Button>}
          </div>
        </div>

        {masFiltros && (
          <div id="ws-mas-filtros" className="mt-4 grid grid-cols-1 gap-3 border-t border-line pt-4 sm:grid-cols-3 lg:grid-cols-6">
            <Field label="Zona">
              {(id) => (
                <select id={id} value={filterZona} onChange={(e) => setFilterZona(e.target.value)} className={selectClass}>
                  <option value="">Todas</option>
                  <option value="Norte">Norte</option>
                  <option value="Centro">Centro</option>
                  <option value="Sur">Sur</option>
                </select>
              )}
            </Field>
            <Field label="Supervisor">
              {(id) => (
                <select id={id} value={filterSupervisor} onChange={(e) => setFilterSupervisor(e.target.value)} className={selectClass}>
                  <option value="">Todos</option>
                  {opciones.supervisores.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              )}
            </Field>
            <Field label="Prioridad">
              {(id) => (
                <select id={id} value={filterPrioridad} onChange={(e) => setFilterPrioridad(e.target.value)} className={selectClass}>
                  <option value="">Todas</option>
                  {['Baja', 'Media', 'Alta', 'Crítica'].map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              )}
            </Field>
            <Field label="Tipo">
              {(id) => (
                <select id={id} value={filterTipo} onChange={(e) => setFilterTipo(e.target.value)} className={selectClass}>
                  <option value="">Todos</option>
                  {opciones.tipos.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              )}
            </Field>
            <Field label="Requiere permiso">
              {(id) => (
                <select id={id} value={filterRequierePTW} onChange={(e) => setFilterRequierePTW(e.target.value)} className={selectClass}>
                  <option value="">Todas</option>
                  <option value="Sí">Sí</option>
                  <option value="No">No</option>
                </select>
              )}
            </Field>
            <Field label="Bloqueada">
              {(id) => (
                <select id={id} value={filterBloqueada} onChange={(e) => setFilterBloqueada(e.target.value)} className={selectClass}>
                  <option value="">Todas</option>
                  <option value="Sí">Sí</option>
                  <option value="No">No</option>
                </select>
              )}
            </Field>
          </div>
        )}
      </section>

      <div role="tabpanel" id={panelId('programacion', vista)} aria-labelledby={tabId('programacion', vista)}>
        {vista === 'despacho' ? (
          <WorkspaceDispatchList
            ots={filtradas}
            plantas={plantas}
            setSelectedOt={setSelectedOt}
            isPlanner={isPlanner}
            onOpenScheduleModal={handleScheduleOt}
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_18rem]">
            <div className="min-w-0 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold text-ink">{periodo}</h2>
                <div className="flex items-center gap-1" role="group" aria-label="Cambiar período">
                  <Button size="sm" variant="ghost" icon={<ChevronLeft />} onClick={() => paso(-1)} aria-label="Período anterior" />
                  <Button size="sm" onClick={() => setFecha(hoy)}>Hoy</Button>
                  <Button size="sm" variant="ghost" icon={<ChevronRight />} onClick={() => paso(1)} aria-label="Período siguiente" />
                </div>
              </div>
              {vista === 'mes' && <WorkspaceMonthView fecha={fecha} porDia={porDia} onAbrir={setSelectedOt} onIrDia={irDia} hoy={hoy} />}
              {vista === 'semana' && <WorkspaceWeekView fecha={fecha} porDia={porDia} onAbrir={setSelectedOt} onIrDia={irDia} hoy={hoy} />}
              {vista === 'dia' && (
                <WorkspaceDayView fecha={fecha} porDia={porDia} plantas={plantas} onAbrir={setSelectedOt} onProgramar={handleScheduleOt} isPlanner={isPlanner} />
              )}
            </div>

            <aside className="space-y-4" aria-label="Pendientes y conflictos">
              <WorkspaceConflictPanel conflicts={conflicts} onOpenOt={abrirPorCodigo} />

              <section aria-labelledby="ws-sin-programar" className="rounded-[var(--radius-card)] border border-line bg-surface">
                <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
                  <h2 id="ws-sin-programar" className="text-sm font-semibold text-ink">Sin programar</h2>
                  <Badge tono={pendingOts.length ? 'warn' : 'neutral'}>{pendingOts.length}</Badge>
                </div>
                {pendingOts.length === 0 ? (
                  <p className="px-4 py-3 text-sm text-ink-muted">No hay OTs abiertas sin fecha.</p>
                ) : (
                  <ul className="max-h-[28rem] divide-y divide-line overflow-y-auto">
                    {pendingOts.map((ot) => (
                      <li key={ot.codigo} className="space-y-1.5 px-4 py-3">
                        <div className="flex items-center justify-between gap-2">
                          <button type="button" onClick={() => setSelectedOt(ot)} className="font-mono text-sm font-semibold text-ink hover:text-accent hover:underline">{ot.codigo}</button>
                          <PrioridadTexto prioridad={ot.prioridad} />
                        </div>
                        <p className="truncate text-sm text-ink" title={ot.activo}>{ot.activo}</p>
                        <p className="truncate text-xs text-ink-muted">{ot.plantaNombre} · {ot.tipo}</p>
                        {estaBloqueada(ot) && <Badge tono="danger">Bloqueada</Badge>}
                        {isPlanner && (
                          <Button size="sm" variant="primary" fullWidth icon={<CalendarCheck />} onClick={() => handleScheduleOt(ot)}>Programar</Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </aside>
          </div>
        )}
      </div>

      </>)}

      {/* Resumen de la OT */}
      {selectedOt && !isScheduling && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-page/80 p-4 backdrop-blur-sm" onKeyDown={(e) => { if (e.key === 'Escape') setSelectedOt(null); }}>
          <div role="dialog" aria-modal="true" aria-labelledby="ws-ot-titulo" className="w-full max-w-2xl overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
              <div className="min-w-0">
                <h2 id="ws-ot-titulo" className="flex flex-wrap items-center gap-2 text-lg font-semibold text-ink">
                  OT <span className="font-mono">{selectedOt.codigo}</span> <StatusBadge estado={selectedOt.estado} />
                </h2>
                <p className="truncate text-sm text-ink-muted">{selectedOt.plantaNombre} · {selectedOt.activo}</p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setSelectedOt(null)} aria-label="Cerrar" icon={<X />} />
            </div>

            <div className="max-h-[70vh] space-y-4 overflow-y-auto p-5">
              <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-3">
                <Field label="Tipo" value={selectedOt.tipo} />
                <Field label="Prioridad" value={<PrioridadTexto prioridad={selectedOt.prioridad} />} />
                <Field label="Zona" value={zonaDe(selectedOt)} />
                <Field label="Fecha programada" value={selectedOt.fechaInicio ? fechaCorta(selectedOt.fechaInicio) : 'Sin programar'} />
                <Field label="HH estimadas" value={String(selectedOt.hhEstimadas || 8)} />
                <Field label="Reprogramaciones" value={String(selectedOt.reprogramacionesCount || 0)} />
                <Field label="Técnico" value={sinTecnico(selectedOt) ? 'Sin técnico' : selectedOt.responsable} />
                <Field label="Supervisor" value={selectedOt.supervisor} />
                <Field label="Fecha límite" value={fechaCorta(selectedOt.fechaLimite)} />
                <Field label="Requiere permiso" value={requierePermiso(selectedOt) ? 'Sí' : 'No'} />
                <Field label="Bloqueo" value={estaBloqueada(selectedOt) ? 'Sí' : 'No'} />
                <Field label="Repuestos verificados" value={selectedOt.repuestosVerificados ? 'Sí' : 'No'} />
                <Field label="Observaciones" span="full" value={selectedOt.observaciones ? <span className="whitespace-pre-wrap">{selectedOt.observaciones}</span> : ''} />
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">
              <Button onClick={() => setSelectedOt(null)}>Cerrar</Button>
              {onOpenOt ? (
                <Button icon={<FileText />} onClick={() => { onOpenOt(selectedOt); setSelectedOt(null); }}>Abrir ficha</Button>
              ) : onNavigate && (
                <Button icon={<ExternalLink />} onClick={() => { onNavigate('OTs'); setSelectedOt(null); }}>Abrir en OT Center</Button>
              )}
              {isPlanner && !cerrada(selectedOt) && (
                <Button variant="primary" icon={<CalendarCheck />} onClick={() => setIsScheduling(true)}>
                  {selectedOt.fechaInicio ? 'Reprogramar' : 'Programar'}
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Formulario de programación (17B: correctivos pendientes de la planta) */}
      <WorkspaceScheduleModal
        isOpen={isScheduling}
        onClose={() => {
          setIsScheduling(false);
          setSelectedOt(null);
        }}
        ot={selectedOt}
        plantas={plantas}
        username={username}
        ots={ots}
        onSave={handleWorkspaceScheduleSave}
      />
    </div>
  );
}
