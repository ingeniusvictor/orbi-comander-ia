/**
 * MÓDULO 17G — Bandeja "Por asignar".
 *
 * OTs sin técnico: las crea el analista O&M para el supervisor de la planta, nacen de un hallazgo
 * en terreno o de una alarma del SCADA, o las crea alguien que no conoce la cuadrilla.
 * El supervisor ve primero las de sus plantas (opción "Todas") y asigna técnico y, si quiere, fecha.
 * Cada asignación pasa por la máquina de estados y el servidor la revalida.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { UserPlus, Radio, ExternalLink } from 'lucide-react';
import type { OT, OrganigramaNode, Planta, RoleType } from '../types';
import { ROLES_ASIGNACION } from '../domain/otStateMachine';
import { pendientesDeAsignar, asignarOT, esDeSupervisor, type FilaPorAsignar } from '../domain/asignacion';
import Button from './ui/Button';
import DataGrid, { type GridColumn } from './ui/DataGrid';
import { inputClass, selectClass } from './ui/FormSection';
import { PrioridadTexto } from './TablaOTs';
import { DiasBadge, origenTexto, listaTecnicos } from './BandejaAprobacion';
import { notify } from './Toaster';

interface Props {
  ots: OT[];
  plantas: Planta[];
  organigrama: OrganigramaNode[];
  userRole: string;
  activeUserName: string;
  onUpdate: (ots: OT[]) => void;
  onAbrir?: (codigo: string) => void;
}

/** Días sin asignar desde los que la fila se marca en alerta. */
const ALERTA_DIAS_ASIGNAR = 2;

export default function BandejaPorAsignar({ ots, plantas, organigrama, userRole, activeUserName, onUpdate, onAbrir }: Props) {
  const rol = userRole as RoleType;
  const puedeAsignar = ROLES_ASIGNACION.includes(rol);
  const filas = useMemo(() => pendientesDeAsignar(ots, plantas), [ots, plantas]);
  const tecnicos = useMemo(() => listaTecnicos(organigrama, ots), [organigrama, ots]);
  const esSupervisor = rol === 'SUPERVISOR_TERRENO';
  const mias = useMemo(() => filas.filter(f => esDeSupervisor(f.ot, activeUserName, plantas)), [filas, activeUserName, plantas]);
  // El supervisor ve primero las de sus plantas; si no tiene ninguna, todas
  const [todas, setTodas] = useState(false);
  const verTodas = !esSupervisor || todas || mias.length === 0;
  const visibles = verTodas ? filas : mias;
  const [abierta, setAbierta] = useState<string | null>(null);
  const [tecnico, setTecnico] = useState('');
  const [fecha, setFecha] = useState('');

  // 17D: estado de la conexión con las alarmas del SCADA (los correctivos por alarma llegan aquí)
  const [alarmas, setAlarmas] = useState<{ configurada: boolean; ultimaRevision?: string; error?: string } | null>(null);
  useEffect(() => {
    let vivo = true;
    fetch('/api/integraciones/alarmas', { headers: { 'X-ORBI-Request': '1' }, credentials: 'same-origin' })
      .then(r => (r.ok ? r.json() : null)).then(j => { if (vivo) setAlarmas(j); }).catch(() => { /* sin señal: no se muestra */ });
    return () => { vivo = false; };
  }, []);

  const abrir = (ot: OT) => {
    setAbierta(abierta === ot.codigo ? null : ot.codigo);
    setTecnico('');
    setFecha('');
  };

  const asignar = (ot: OT) => {
    const r = asignarOT(ot, tecnico, fecha || undefined, { usuario: activeUserName, rol });
    if (r.ok === false) return notify(r.error);
    onUpdate(ots.map(o => (o.codigo === ot.codigo ? r.ot : o)));
    setAbierta(null);
    notify(`OT ${ot.codigo} asignada a ${tecnico}${fecha ? ` para el ${fecha}` : ''}.`);
  };

  const columnas: GridColumn<FilaPorAsignar>[] = [
    { id: 'codigo', header: 'OT', value: f => f.ot.codigo, mono: true, width: '9rem', canHide: false },
    { id: 'planta', header: 'Planta', value: f => f.ot.plantaNombre, filter: 'select', width: '8.5rem' },
    {
      id: 'descripcion', header: 'Qué hay que hacer', value: f => [f.ot.activo, f.ot.diagnosticoInicial || f.ot.observaciones].filter(Boolean).join(' — '),
      render: f => <><span>{f.ot.activo}</span>{(f.ot.diagnosticoInicial || f.ot.observaciones) && <span className="text-ink-muted"> — {f.ot.diagnosticoInicial || f.ot.observaciones}</span>}</>,
    },
    {
      id: 'origen', header: 'Origen', value: f => origenTexto(f.ot), width: '11rem', filter: false,
      render: f => (
        <span className={`inline-flex max-w-full items-center gap-1 ${f.ot.alarmasOrigen?.length ? 'text-danger' : ''}`}>
          {f.ot.alarmasOrigen?.length ? <Radio className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : null}
          <span className="truncate">{origenTexto(f.ot)}</span>
        </span>
      ),
    },
    { id: 'tipo', header: 'Tipo', value: f => f.ot.tipo, filter: 'select', width: '7.5rem' },
    {
      id: 'prioridad', header: 'Prioridad', value: f => f.ot.prioridad, filter: 'select', width: '6rem', options: ['Crítica', 'Alta', 'Media', 'Baja'],
      sortValue: f => ({ Crítica: 0, Alta: 1, Media: 2, Baja: 3 } as Record<string, number>)[f.ot.prioridad] ?? 9,
      render: f => <PrioridadTexto prioridad={f.ot.prioridad} />,
    },
    { id: 'supervisor', header: 'Supervisor', value: f => f.supervisor || 'Sin supervisor', filter: 'select', width: '9rem' },
    { id: 'dias', header: 'Esperando', value: f => (f.dias === 0 ? 'Hoy' : `${f.dias} días`), sortValue: f => f.dias, width: '7rem', filter: false, render: f => <DiasBadge dias={f.dias} alerta={ALERTA_DIAS_ASIGNAR} /> },
    ...(puedeAsignar ? [{
      id: 'accion', header: 'Acción', value: () => '', filter: false as const, sortable: false, canHide: false, width: '7rem',
      render: (f: FilaPorAsignar) => (
        <span onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
          <Button variant={abierta === f.ot.codigo ? 'ghost' : 'secondary'} size="sm" onClick={() => abrir(f.ot)} aria-expanded={abierta === f.ot.codigo}>
            {abierta === f.ot.codigo ? 'Cerrar' : 'Asignar'}
          </Button>
        </span>
      ),
    }] : []),
  ];

  const panel = (f: FilaPorAsignar) => (
    <div role="region" aria-label={`Asignación de la OT ${f.ot.codigo}`} className="space-y-3">
      <div className="grid items-end gap-4 md:grid-cols-3">
        <label className="block space-y-1">
          <span className="text-xs font-medium text-ink-muted">Técnico responsable</span>
          <select className={selectClass} value={tecnico} onChange={e => setTecnico(e.target.value)} aria-label="Técnico responsable">
            <option value="">Elegir técnico…</option>
            {tecnicos.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-medium text-ink-muted">Fecha programada (opcional)</span>
          <input type="date" className={inputClass} value={fecha} onChange={e => setFecha(e.target.value)} aria-label="Fecha programada" />
        </label>
        <Button variant="primary" fullWidth icon={<UserPlus />} disabled={!tecnico} onClick={() => asignar(f.ot)}>Asignar</Button>
      </div>
      {onAbrir && <Button size="sm" variant="ghost" icon={<ExternalLink />} onClick={() => onAbrir(f.ot.codigo)}>Abrir ficha de la OT</Button>}
    </div>
  );

  return (
    <section aria-label="OTs por asignar" className="space-y-4">
      <div className="space-y-1">
        <p className="text-sm text-ink-muted">
          OTs sin técnico (del analista, de hallazgos en terreno o de alarmas): {visibles.length}{!verTodas ? ' de tus plantas' : ''}, las que más esperan primero.
        </p>
        {esSupervisor && mias.length > 0 && (
          <label className="inline-flex min-h-11 items-center gap-2 text-sm text-ink">
            <input type="checkbox" className="h-5 w-5 accent-[var(--color-accent-strong)]" checked={todas} onChange={e => setTodas(e.target.checked)} />
            Ver todas las plantas ({filas.length})
          </label>
        )}
        {alarmas && (
          <p className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
            <Radio className="h-3.5 w-3.5" aria-hidden="true" />
            {!alarmas.configurada ? 'Alarmas del SCADA (VCOM): aún no conectadas. Los correctivos por alarma aparecerán aquí al conectarlas.'
              : alarmas.error ? `Alarmas del SCADA (VCOM): no se pudieron revisar (${alarmas.error}).`
              : `Alarmas del SCADA (VCOM): conectadas${alarmas.ultimaRevision ? `, última revisión ${new Date(alarmas.ultimaRevision).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}` : ''}.`}
          </p>
        )}
        {!puedeAsignar && <p className="text-sm text-ink-muted">Puedes ver la bandeja; asignar técnicos corresponde a supervisión.</p>}
      </div>

      <DataGrid
        rows={visibles}
        columns={columnas}
        rowKey={f => f.ot.codigo}
        caption="OTs por asignar"
        onRowClick={onAbrir ? f => onAbrir(f.ot.codigo) : undefined}
        rowLabel={f => `Abrir OT ${f.ot.codigo}`}
        rowTone={f => (f.dias >= ALERTA_DIAS_ASIGNAR * 2 ? 'danger' : f.dias >= ALERTA_DIAS_ASIGNAR ? 'warn' : undefined)}
        expandida={abierta}
        renderExpandida={panel}
        vacio="No hay OTs esperando asignación."
        minWidth="960px"
      />
    </section>
  );
}
