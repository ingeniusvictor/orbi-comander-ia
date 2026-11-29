/**
 * Nueva OT en una sola pantalla (reemplaza el asistente de 7 pasos).
 * Arriba lo esencial: planta, equipo, tipo, prioridad, qué hay que hacer, técnico y plazo.
 * Lo demás (criticidad, horario, requisitos de seguridad, recursos) queda en "Más opciones", con valores por defecto.
 * El estado con que nace la OT lo decide el servidor (estadoInicial); aquí solo se anticipa para que la persona lo vea.
 */
import React, { useEffect, useMemo, useRef } from 'react';
import { ArrowRight, Check, ChevronDown, X } from 'lucide-react';
import type { OT, OTEstado, OTPrioridad, OTType, Planta } from '../types';
import { loadAssets } from '../data/cmmsStore';
import Button from './ui/Button';
import { Field, inputClass, selectClass, textareaClass } from './ui/FormSection';

export interface PersonaOpcion { id: string; name: string; role?: string; zona?: string }
export interface PlantillaOT { id: string; name: string; tipo: OTType }

const TIPOS: OTType[] = ['Correctiva', 'Preventiva', 'Emergencia', 'Inspección', 'HSE', 'Calidad', 'Comisionamiento', 'Cliente', 'Evento desde Centro de Control', 'Repuesto pendiente'];
const PRIORIDADES: OTPrioridad[] = ['Baja', 'Media', 'Alta', 'Crítica'];

interface Props {
  ot: Partial<OT>;
  onChange: (patch: Partial<OT>) => void;
  plantas: Planta[];
  tecnicos: PersonaOpcion[];
  supervisores: PersonaOpcion[];
  coordinadores: PersonaOpcion[];
  plantillas: PlantillaOT[];
  plantillaId: string;
  onPlantilla: (id: string) => void;
  /** Supervisión y planificación reservan flota, repuestos y herramientas y agendan en Programación. */
  puedeGestionarRecursos: boolean;
  vehiculos: { id?: string; nombre?: string; patente?: string; estado?: string }[];
  herramientas: { id?: string; codigo?: string; nombre?: string }[];
  repuestos: { id?: string; codigo?: string; nombre?: string }[];
  estadoPrevisto: OTEstado;
  onCancelar: () => void;
  onCrear: () => void;
}

function Casilla({ checked, onChange, children, tono }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode; tono?: 'danger' }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-[var(--radius-control)] border border-line bg-surface-raised px-3 py-2.5 text-sm text-ink">
      <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-accent-strong)]" checked={checked} onChange={e => onChange(e.target.checked)} />
      <span className={tono === 'danger' ? 'text-danger' : ''}>{children}</span>
    </label>
  );
}

function ListaMarcable({ titulo, items, elegidos, onChange }: { titulo: string; items: { id?: string; codigo?: string; nombre?: string }[]; elegidos: string[]; onChange: (v: string[]) => void }) {
  if (!items.length) return null;
  return (
    <fieldset className="col-span-full">
      <legend className="mb-1 text-xs font-medium text-ink-muted">{titulo}</legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {items.slice(0, 9).map(it => {
          const nombre = it.nombre || it.codigo || '';
          const marcado = elegidos.includes(nombre);
          return (
            <React.Fragment key={it.codigo || it.id || nombre}>
              <Casilla checked={marcado} onChange={v => onChange(v ? [...elegidos, nombre] : elegidos.filter(x => x !== nombre))}>
                {nombre}
              </Casilla>
            </React.Fragment>
          );
        })}
      </div>
    </fieldset>
  );
}

export default function NuevaOTForm(p: Props) {
  const { ot, onChange } = p;
  const primerCampo = useRef<HTMLSelectElement>(null);
  useEffect(() => { primerCampo.current?.focus(); }, []);

  const planta = p.plantas.find(pl => pl.id === ot.plantaId);
  // Equipos del catastro de la planta (para sugerir y vincular el activo)
  const equipos = useMemo(
    () => loadAssets().filter(a => a.activo && a.plantaId === ot.plantaId && a.tipo !== 'Planta').sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true })),
    [ot.plantaId],
  );
  const cambiarActivo = (texto: string) => {
    const eq = equipos.find(a => a.nombre === texto || a.codigo === texto || `${a.codigo} · ${a.nombre}` === texto);
    onChange({ activo: eq ? eq.nombre : texto, activoId: eq?.id });
  };

  const faltan = [!ot.plantaId && 'la planta', !ot.activo?.trim() && 'el equipo o lugar', !ot.observaciones?.trim() && 'qué hay que hacer'].filter(Boolean) as string[];
  const destino = p.estadoPrevisto === 'Nueva'
    ? 'Queda en «Por aprobar» hasta que el Jefe de terreno o Gerencia apruebe el gasto.'
    : p.estadoPrevisto === 'Por asignar'
      ? `Llega a la bandeja «Por asignar» de ${ot.supervisorTerreno || 'el supervisor de la planta'}.`
      : `Le llega a ${ot.tecnicoAsignado} en Vista Terreno${p.estadoPrevisto === 'Programada' && ot.fechaProgramada ? ` para el ${ot.fechaProgramada.split('-').reverse().join('-')}` : ''}.`;

  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    if (faltan.length === 0) p.onCrear();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-page/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onKeyDown={e => { if (e.key === 'Escape') p.onCancelar(); }}>
      <form role="dialog" aria-modal="true" aria-labelledby="nueva-ot-titulo" onSubmit={enviar}
        className="flex max-h-full w-full max-w-3xl flex-col overflow-hidden border-line bg-surface shadow-2xl sm:max-h-[92vh] sm:rounded-[var(--radius-card)] sm:border">
        <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <h2 id="nueva-ot-titulo" className="text-lg font-semibold text-ink">Nueva OT</h2>
            <p className="text-sm text-ink-muted">Código <span className="font-mono text-ink">{ot.codigo}</span></p>
          </div>
          <Button variant="ghost" size="sm" onClick={p.onCancelar} aria-label="Cerrar" icon={<X />} />
        </header>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {/* Qué hay que hacer */}
          <section aria-labelledby="nota-que" className="space-y-4">
            <h3 id="nota-que" className="text-sm font-semibold text-ink">Qué hay que hacer</h3>
            <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2">
              <Field label="Planta">
                {id => (
                  <select id={id} ref={primerCampo} className={selectClass} value={ot.plantaId || ''} required
                    onChange={e => {
                      const pl = p.plantas.find(x => x.id === e.target.value);
                      onChange({ plantaId: e.target.value, plantaNombre: pl?.name || '', supervisorTerreno: pl?.supervisor || p.supervisores[0]?.name || '', activo: '', activoId: undefined });
                    }}>
                    {!ot.plantaId && <option value="">Elige la planta</option>}
                    {p.plantas.map(pl => <option key={pl.id} value={pl.id}>{pl.name}</option>)}
                  </select>
                )}
              </Field>
              <Field label="Equipo o lugar" hint={equipos.length ? 'Escribe o elige un equipo del catastro de la planta.' : undefined}>
                {id => (
                  <>
                    <input id={id} className={inputClass} list={equipos.length ? `${id}-equipos` : undefined} value={ot.activo || ''} required maxLength={120}
                      placeholder="Ej.: Inversor 2.14, String 14B, portón acceso norte" onChange={e => cambiarActivo(e.target.value)} />
                    {equipos.length > 0 && (
                      <datalist id={`${id}-equipos`}>
                        {equipos.map(a => <option key={a.id} value={a.nombre}>{a.codigo}</option>)}
                      </datalist>
                    )}
                  </>
                )}
              </Field>
              <Field label="Tipo">
                {id => (
                  <select id={id} className={selectClass} value={ot.tipo} onChange={e => onChange({ tipo: e.target.value as OTType })}>
                    {TIPOS.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                )}
              </Field>
              <Field label="Prioridad">
                {id => (
                  <select id={id} className={selectClass} value={ot.prioridad} onChange={e => onChange({ prioridad: e.target.value as OTPrioridad })}>
                    {PRIORIDADES.map(x => <option key={x} value={x}>{x}</option>)}
                  </select>
                )}
              </Field>
              <Field label="Descripción del trabajo" span="full">
                {id => (
                  <textarea id={id} className={textareaClass} rows={3} value={ot.observaciones || ''} required maxLength={2000}
                    placeholder="Qué falla, qué alarma se vio o qué servicio hay que hacer."
                    onChange={e => onChange({ observaciones: e.target.value, diagnosticoInicial: e.target.value })} />
                )}
              </Field>
            </div>
          </section>

          {/* Quién y cuándo */}
          <section aria-labelledby="nota-quien" className="space-y-4">
            <h3 id="nota-quien" className="text-sm font-semibold text-ink">Quién y cuándo</h3>
            <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2">
              <Field label="Técnico o ingeniero">
                {id => (
                  <select id={id} className={selectClass} value={ot.tecnicoAsignado || ''} onChange={e => onChange({ tecnicoAsignado: e.target.value })}>
                    <option value="">Sin técnico: lo asigna el supervisor</option>
                    {p.tecnicos.map(t => <option key={t.id} value={t.name}>{t.name}</option>)}
                  </select>
                )}
              </Field>
              <Field label="Supervisor de la planta">
                {id => (
                  <select id={id} className={selectClass} value={ot.supervisorTerreno || ''} onChange={e => onChange({ supervisorTerreno: e.target.value })}>
                    {!ot.supervisorTerreno && <option value="">Sin supervisor</option>}
                    {ot.supervisorTerreno && !p.supervisores.some(s => s.name === ot.supervisorTerreno) && <option value={ot.supervisorTerreno}>{ot.supervisorTerreno}</option>}
                    {p.supervisores.map(s => <option key={s.id} value={s.name}>{s.name}</option>)}
                  </select>
                )}
              </Field>
              <Field label="Fecha programada (opcional)" hint="Si la dejas vacía, el técnico la ve como «Asignada».">
                {id => (
                  <input id={id} type="date" className={inputClass} value={ot.fechaProgramada || ''}
                    onChange={e => onChange({ fechaProgramada: e.target.value || undefined, ...(e.target.value ? { fechaInicio: e.target.value } : {}) })} />
                )}
              </Field>
              <Field label="Fecha límite">
                {id => <input id={id} type="date" className={inputClass} value={ot.fechaLimite || ''} required onChange={e => onChange({ fechaLimite: e.target.value })} />}
              </Field>
            </div>
            <Casilla checked={Boolean(ot.requiereAprobacionJefatura)} onChange={v => onChange({ requiereAprobacionJefatura: v })}>
              <strong className="block font-semibold">Requiere aprobación de jefatura (gasto extra)</strong>
              <span className="text-ink-muted">Márcala solo si implica compras o subcontrato.</span>
            </Casilla>
          </section>

          {/* Más opciones */}
          <details className="group rounded-[var(--radius-card)] border border-line">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-4 text-sm font-semibold text-ink [&::-webkit-details-marker]:hidden">
              Más opciones
              <span className="flex items-center gap-2 text-xs font-normal text-ink-muted">
                Plantilla, criticidad, horario, seguridad{p.puedeGestionarRecursos ? ' y recursos' : ''}
                <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden="true" />
              </span>
            </summary>
            <div className="space-y-5 border-t border-line px-4 py-4">
              <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Plantilla" span="full" hint={p.plantillaId ? 'Se cargaron tipo, prioridad, checklist y requisitos de la plantilla.' : undefined}>
                  {id => (
                    <select id={id} className={selectClass} value={p.plantillaId} onChange={e => p.onPlantilla(e.target.value)}>
                      <option value="">Sin plantilla</option>
                      {p.plantillas.map(t => <option key={t.id} value={t.id}>{t.name} ({t.tipo})</option>)}
                    </select>
                  )}
                </Field>
                <Field label="Criticidad del equipo">
                  {id => (
                    <select id={id} className={selectClass} value={ot.criticidad} onChange={e => onChange({ criticidad: e.target.value as OT['criticidad'] })}>
                      {['Baja', 'Media', 'Alta', 'Crítica'].map(x => <option key={x} value={x}>{x}</option>)}
                    </select>
                  )}
                </Field>
                <Field label="Riesgo para la disponibilidad">
                  {id => (
                    <select id={id} className={selectClass} value={ot.riesgoDisponibilidad} onChange={e => onChange({ riesgoDisponibilidad: e.target.value as OT['riesgoDisponibilidad'] })}>
                      {['No aplica', 'En observación', 'Riesgo medio', 'Riesgo alto', 'Riesgo crítico'].map(x => <option key={x} value={x}>{x}</option>)}
                    </select>
                  )}
                </Field>
                <Field label="Coordinador">
                  {id => (
                    <select id={id} className={selectClass} value={ot.coordinadorOM || ''} onChange={e => onChange({ coordinadorOM: e.target.value })}>
                      <option value="">Sin coordinador</option>
                      {p.coordinadores.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                    </select>
                  )}
                </Field>
                <Field label="HH estimadas">
                  {id => <input id={id} type="number" min={0} step={0.5} className={inputClass} value={ot.hhEstimadas ?? 0} onChange={e => onChange({ hhEstimadas: Math.max(0, Number(e.target.value) || 0) })} />}
                </Field>
                <Field label="Hora de inicio">
                  {id => <input id={id} type="time" className={inputClass} value={ot.horaInicioEstimada || ''} onChange={e => onChange({ horaInicioEstimada: e.target.value })} />}
                </Field>
                <Field label="Hora de término">
                  {id => <input id={id} type="time" className={inputClass} value={ot.horaTerminoEstimada || ''} onChange={e => onChange({ horaTerminoEstimada: e.target.value })} />}
                </Field>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Casilla checked={Boolean(ot.afectaProduccion)} onChange={v => onChange({ afectaProduccion: v })}>Afecta la producción de la planta</Casilla>
                <Casilla checked={Boolean(ot.afectaSLA)} onChange={v => onChange({ afectaSLA: v })}>Compromete plazos del contrato</Casilla>
                <Casilla checked={Boolean(ot.requiereAST)} onChange={v => onChange({ requiereAST: v })}>Requiere AST firmada en terreno</Casilla>
                <Casilla checked={Boolean(ot.requierePermisoTrabajo)} onChange={v => onChange({ requierePermisoTrabajo: v })}>Requiere permiso de trabajo</Casilla>
                <Casilla checked={Boolean(ot.requiereValidacionHSE)} onChange={v => onChange({ requiereValidacionHSE: v })}>Requiere validación HSE</Casilla>
                <Casilla checked={Boolean(ot.requiereValidacionCalidad)} onChange={v => onChange({ requiereValidacionCalidad: v })}>Requiere validación de Calidad</Casilla>
                <Casilla checked={Boolean(ot.requiereEvidencia)} onChange={v => onChange({ requiereEvidencia: v })}>Exige fotos de cierre</Casilla>
                <Casilla checked={Boolean(ot.requiereChecklist)} onChange={v => onChange({ requiereChecklist: v })}>Requiere checklist</Casilla>
              </div>

              {p.puedeGestionarRecursos && (
                <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2">
                  <div className="col-span-full grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <Casilla checked={Boolean(ot.requiereProgramacionWorkspace)} onChange={v => onChange({ requiereProgramacionWorkspace: v })}>Agendar también en Programación</Casilla>
                    <Casilla checked={Boolean(ot.vehiculoRequerido)} onChange={v => onChange({ vehiculoRequerido: v, vehiculoSugerido: v ? ot.vehiculoSugerido : '' })}>Requiere vehículo</Casilla>
                  </div>
                  {ot.vehiculoRequerido && (
                    <Field label="Vehículo">
                      {id => (
                        <select id={id} className={selectClass} value={ot.vehiculoSugerido || ''} onChange={e => onChange({ vehiculoSugerido: e.target.value })}>
                          <option value="">Elige un vehículo</option>
                          {p.vehiculos.map(v => <option key={v.id || v.patente} value={v.nombre || v.patente}>{v.nombre} ({v.patente}) · {v.estado}</option>)}
                        </select>
                      )}
                    </Field>
                  )}
                  <ListaMarcable titulo="Herramientas" items={p.herramientas} elegidos={ot.herramientasRequeridas || []} onChange={v => onChange({ herramientasRequeridas: v })} />
                  <ListaMarcable titulo="Repuestos y materiales" items={p.repuestos} elegidos={ot.repuestosRequeridos || []} onChange={v => onChange({ repuestosRequeridos: v })} />
                  <div className="col-span-full">
                    <Casilla tono="danger" checked={Boolean(ot.bloqueoPorRecurso)} onChange={v => onChange({ bloqueoPorRecurso: v })}>
                      Crear bloqueada: falta un recurso en bodega
                    </Casilla>
                  </div>
                </div>
              )}
            </div>
          </details>
        </div>

        <footer className="flex flex-col gap-3 border-t border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2 text-sm text-ink" aria-live="polite">
            <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
            <span>
              {faltan.length
                ? <span className="text-ink-muted">Falta {faltan.join(', ').replace(/, ([^,]*)$/, ' y $1')}.</span>
                : <><strong>Nace «{p.estadoPrevisto === 'Nueva' ? 'Por aprobar' : p.estadoPrevisto}».</strong> {destino}</>}
            </span>
          </p>
          <div className="flex shrink-0 gap-2">
            <Button variant="ghost" onClick={p.onCancelar}>Cancelar</Button>
            <Button type="submit" variant="primary" icon={<Check />} disabled={faltan.length > 0}>Crear OT</Button>
          </div>
        </footer>
      </form>
    </div>
  );
}
