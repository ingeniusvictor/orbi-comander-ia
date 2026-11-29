/**
 * 17L — Carga de técnicos (pestaña de Programación): horas estimadas por persona y día de la semana,
 * conflictos de programación y la ruta del día de cada persona. Todo con fechas reales y OTs activas;
 * sin cuadrillas ni sugerencias simuladas. Solo lectura: para reprogramar se abre la OT.
 */
import React, { useMemo, useState } from 'react';
import { AlertTriangle, CalendarClock, ChevronLeft, ChevronRight, Info } from 'lucide-react';
import type { OT, OrganigramaNode, Planta } from '../types';
import { localIsoDate } from '../domain/cmms';
import { cargaSemanal, conflictos, diasDeSemana, LIMITE_HH_DIA, LIMITE_HH_SEMANA, type CargaPersona, type EstadoCarga } from '../domain/cargaTecnicos';
import { personasAsignables } from '../data/equipoStore';
import { lunesDe, sumarDias, fechaLarga } from './WorkspaceViews';
import { Kpi } from './TableroPlazos';
import StatusBadge, { Badge, type Tono } from './ui/StatusBadge';
import Button from './ui/Button';
import { Field, selectClass } from './ui/FormSection';

interface ResourcePlannerProps {
  ots: OT[];
  plantas: Planta[];
  organigrama: OrganigramaNode[];
  onUpdateOts?: (updated: OT[]) => void;
  onOpenOt?: (ot: OT) => void;
}

const TONO_CARGA: Record<EstadoCarga, Tono> = { Disponible: 'neutral', Normal: 'ok', 'Alta carga': 'warn', Sobrecargado: 'danger' };
const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const h = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ','));

function celdaDia(horas: number) {
  if (horas === 0) return 'text-ink-muted';
  if (horas > LIMITE_HH_DIA) return 'bg-danger/15 text-danger font-semibold';
  if (horas > 9) return 'bg-warn/15 text-warn font-semibold';
  return 'text-ink';
}

export default function ResourcePlanner({ ots = [], organigrama = [], onOpenOt }: ResourcePlannerProps) {
  const hoy = localIsoDate();
  const [lunes, setLunes] = useState(() => lunesDe(hoy));
  const dias = diasDeSemana(lunes);
  const personas = useMemo(() => personasAsignables(organigrama, ['TECNICO_OM', 'INGENIERO_OM']).map(p => p.name), [organigrama]);
  const [soloConCarga, setSoloConCarga] = useState(true);

  const carga = useMemo(() => cargaSemanal(ots, personas, lunes), [ots, personas, lunes]);
  const lista = useMemo(() => conflictos(ots, carga, lunes, hoy), [ots, carga, lunes, hoy]);
  const visibles = soloConCarga ? carga.filter(c => c.otsSemana > 0) : carga;

  const diaRutaInicial = dias.includes(hoy) ? hoy : lunes;
  const [persona, setPersona] = useState('');
  const [diaRuta, setDiaRuta] = useState(diaRutaInicial);
  const diaRutaActual = dias.includes(diaRuta) ? diaRuta : diaRutaInicial;
  const personaRuta: CargaPersona | undefined = carga.find(c => c.nombre === persona) ?? visibles[0];
  const ruta = personaRuta ? personaRuta.otsPorDia[dias.indexOf(diaRutaActual)] : [];

  const sobrecargados = carga.filter(c => c.estado === 'Sobrecargado').length;
  const conCarga = carga.filter(c => c.otsSemana > 0).length;
  const sinHoras = carga.reduce((s, c) => s + c.sinHoras, 0);
  const abrir = (o: OT) => onOpenOt?.(o);

  return (
    <div className="space-y-5">
      {/* Semana */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" icon={<ChevronLeft />} aria-label="Semana anterior" onClick={() => setLunes(sumarDias(lunes, -7))} />
          <h3 className="min-w-0 text-base font-semibold text-ink">
            Semana del {fechaLarga(lunes, { day: 'numeric', month: 'long' }).toLowerCase()} al {fechaLarga(dias[6], { day: 'numeric', month: 'long', year: 'numeric' }).toLowerCase()}
          </h3>
          <Button size="sm" variant="secondary" icon={<ChevronRight />} aria-label="Semana siguiente" onClick={() => setLunes(sumarDias(lunes, 7))} />
          {!dias.includes(hoy) && <Button size="sm" variant="ghost" onClick={() => setLunes(lunesDe(hoy))}>Esta semana</Button>}
        </div>
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-ink">
          <input type="checkbox" className="h-4 w-4 accent-[var(--color-accent-strong)]" checked={soloConCarga} onChange={e => setSoloConCarga(e.target.checked)} />
          Solo personas con OTs esta semana
        </label>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi titulo="Con trabajo" valor={String(conCarga)} detalle={carga.length === 1 ? 'de 1 persona de terreno' : `de ${carga.length} técnicos e ingenieros`} tono="info" />
        <Kpi titulo="Sobrecargados" valor={String(sobrecargados)} detalle={`más de ${LIMITE_HH_DIA} h en un día o ${LIMITE_HH_SEMANA} h en la semana`} tono={sobrecargados ? 'danger' : 'ok'} />
        <Kpi titulo="Conflictos" valor={String(lista.length)} detalle="horarios, críticas sin técnico, vencidas sin fecha" tono={lista.length ? 'warn' : 'ok'} />
        <Kpi titulo="OTs sin HH estimadas" valor={String(sinHoras)} detalle="no suman a la carga de la semana" tono={sinHoras ? 'warn' : 'neutral'} />
      </div>

      {/* Carga por persona y día */}
      <section aria-labelledby="carga-titulo" className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">
        <h3 id="carga-titulo" className="border-b border-line px-4 py-3 text-sm font-semibold text-ink">Horas estimadas por día</h3>
        {visibles.length === 0 ? (
          <p className="px-4 py-6 text-sm text-ink-muted">Nadie tiene OTs programadas esta semana.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[46rem] text-sm">
              <caption className="sr-only">Horas estimadas por técnico y día</caption>
              <thead>
                <tr className="border-b border-line text-xs text-ink-muted">
                  <th scope="col" className="px-4 py-2 text-left font-medium">Técnico o ingeniero</th>
                  {dias.map((d, i) => (
                    <th key={d} scope="col" className={`px-2 py-2 text-center font-medium ${d === hoy ? 'text-accent' : ''}`}>
                      {DIAS[i]} <span className="tabular-nums">{d.slice(8)}</span>
                    </th>
                  ))}
                  <th scope="col" className="px-3 py-2 text-right font-medium">Semana</th>
                  <th scope="col" className="px-4 py-2 text-left font-medium">Carga</th>
                </tr>
              </thead>
              <tbody>
                {visibles.map(c => (
                  <tr key={c.nombre} className="border-b border-line last:border-0">
                    <th scope="row" className="px-4 py-2 text-left font-medium text-ink">
                      <button type="button" className="min-h-9 text-left hover:text-accent focus-visible:underline" onClick={() => setPersona(c.nombre)}>
                        {c.nombre}
                      </button>
                    </th>
                    {c.horasPorDia.map((horas, i) => (
                      <td key={dias[i]} className="px-1 py-1 text-center">
                        <button type="button" disabled={c.otsPorDia[i].length === 0}
                          className={`min-h-9 w-full rounded-[var(--radius-control)] tabular-nums disabled:cursor-default ${celdaDia(horas)} ${c.otsPorDia[i].length ? 'hover:ring-1 hover:ring-accent' : ''}`}
                          aria-label={`${c.nombre}, ${DIAS[i]} ${dias[i].slice(8)}: ${h(horas)} horas en ${c.otsPorDia[i].length} OT`}
                          onClick={() => { setPersona(c.nombre); setDiaRuta(dias[i]); }}>
                          {c.otsPorDia[i].length ? h(horas) : '—'}
                        </button>
                      </td>
                    ))}
                    <td className="px-3 py-2 text-right tabular-nums text-ink">{h(c.horasSemana)} h<span className="block text-xs text-ink-muted">{c.otsSemana} OT</span></td>
                    <td className="px-4 py-2"><Badge tono={TONO_CARGA[c.estado]} punto>{c.estado}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Ruta del día */}
        <section aria-labelledby="ruta-titulo" className="space-y-4 rounded-[var(--radius-card)] border border-line bg-surface p-4">
          <h3 id="ruta-titulo" className="flex items-center gap-2 text-sm font-semibold text-ink"><CalendarClock className="h-4 w-4 text-accent" aria-hidden="true" />Ruta del día</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Persona">
              {id => (
                <select id={id} className={selectClass} value={personaRuta?.nombre ?? ''} onChange={e => setPersona(e.target.value)}>
                  {carga.length === 0 && <option value="">Sin personas</option>}
                  {carga.map(c => <option key={c.nombre} value={c.nombre}>{c.nombre}</option>)}
                </select>
              )}
            </Field>
            <Field label="Día">
              {id => (
                <select id={id} className={selectClass} value={diaRutaActual} onChange={e => setDiaRuta(e.target.value)}>
                  {dias.map((d, i) => <option key={d} value={d}>{DIAS[i]} {fechaLarga(d, { day: 'numeric', month: 'long' })}{d === hoy ? ' (hoy)' : ''}</option>)}
                </select>
              )}
            </Field>
          </div>
          {ruta.length === 0 ? (
            <p className="text-sm text-ink-muted">Sin OTs programadas ese día.</p>
          ) : (
            <ol className="divide-y divide-line">
              {ruta.map(o => (
                <li key={o.codigo} className="flex items-start gap-3 py-2.5">
                  <span className="w-12 shrink-0 pt-0.5 font-mono text-xs text-ink-muted">{o.horaInicioEstimada || 'S/H'}</span>
                  <div className="min-w-0 flex-1">
                    <button type="button" className="font-mono text-sm font-semibold text-ink hover:text-accent" onClick={() => abrir(o)}>{o.codigo}</button>
                    <p className="truncate text-sm text-ink-muted">{o.plantaNombre} · {o.activo}</p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <StatusBadge estado={o.estado} />
                    <span className="text-xs text-ink-muted tabular-nums">{o.hhEstimadas ? `${h(o.hhEstimadas)} h` : 'sin HH'}</span>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* Conflictos */}
        <section aria-labelledby="conflictos-titulo" className="space-y-3 rounded-[var(--radius-card)] border border-line bg-surface p-4">
          <h3 id="conflictos-titulo" className="flex items-center gap-2 text-sm font-semibold text-ink"><AlertTriangle className="h-4 w-4 text-warn" aria-hidden="true" />Conflictos ({lista.length})</h3>
          {lista.length === 0 ? (
            <p className="text-sm text-ink-muted">Sin conflictos de programación.</p>
          ) : (
            <ul className="max-h-96 space-y-2 overflow-y-auto pr-1">
              {lista.map(c => {
                const ot = c.ot ? ots.find(o => o.codigo === c.ot) : undefined;
                return (
                  <li key={c.id} className={`flex items-start justify-between gap-3 rounded-[var(--radius-control)] border px-3 py-2 text-sm ${c.gravedad === 'alta' ? 'border-danger/40 bg-danger/10' : 'border-warn/40 bg-warn/10'}`}>
                    <span className="text-ink">{c.mensaje}</span>
                    {ot && <Button size="sm" variant="ghost" onClick={() => abrir(ot)}>Abrir</Button>}
                  </li>
                );
              })}
            </ul>
          )}
          <p className="flex gap-2 text-xs text-ink-muted"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />Las horas son las estimadas de cada OT, para planificar; no son horas registradas.</p>
        </section>
      </div>
    </div>
  );
}
