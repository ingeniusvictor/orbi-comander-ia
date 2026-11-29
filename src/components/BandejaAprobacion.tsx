/**
 * MÓDULO 17B — Bandeja "Por aprobar".
 *
 * Correctivos y OTs en "Espera aprobación", las más antiguas primero, con los días que llevan
 * esperando (alerta desde 15 días). Coordinación aprueba asignando técnico, rechaza con motivo
 * o marca el trabajo como cobrable cuando el cliente aprobó pagarlo. El servidor vuelve a validar todo.
 * Misma tabla que la lista de OTs; "Revisar" despliega las acciones bajo la fila.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Check, X, Receipt, Radio, ExternalLink } from 'lucide-react';
import type { OT, OrganigramaNode, RoleType } from '../types';
import { transitionOT } from '../domain/otStateMachine';
import { pendientesDeAprobacion, ALERTA_DIAS_APROBACION, ROLES_APROBACION, ROLES_COBRO } from '../domain/aprobacion';
import Button from './ui/Button';
import DataGrid, { type GridColumn } from './ui/DataGrid';
import { Badge } from './ui/StatusBadge';
import { inputClass, selectClass } from './ui/FormSection';
import { PrioridadTexto } from './TablaOTs';
import { notify } from './Toaster';

interface Props {
  ots: OT[];
  organigrama: OrganigramaNode[];
  userRole: string;
  activeUserName: string;
  onUpdate: (ots: OT[]) => void;
  /** Abrir la ficha de la OT. */
  onAbrir?: (codigo: string) => void;
}

type Fila = { ot: OT; dias: number };

export function DiasBadge({ dias, alerta = ALERTA_DIAS_APROBACION }: { dias: number; alerta?: number }) {
  const tono = dias >= alerta * 2 ? 'danger' : dias >= alerta ? 'warn' : 'neutral';
  return <Badge tono={tono}>{dias === 0 ? 'Hoy' : `${dias} día${dias === 1 ? '' : 's'}`}</Badge>;
}

/** De dónde viene la OT: alarma del SCADA, hallazgo en otra OT u origen manual. */
function origenTexto(ot: OT): string {
  if (ot.alarmasOrigen?.length) return `Alarma del SCADA: ${ot.alarmasOrigen[0].titulo}${ot.alarmasOrigen.length > 1 ? ` (+${ot.alarmasOrigen.length - 1})` : ''}`;
  if (ot.otOrigen) return `Hallazgo en la OT ${ot.otOrigen}${ot.reportadoPor ? ` · reportado por ${ot.reportadoPor}` : ''}`;
  return ot.origen || 'Manual';
}

export default function BandejaAprobacion({ ots, organigrama, userRole, activeUserName, onUpdate, onAbrir }: Props) {
  const rol = userRole as RoleType;
  const puedeAprobar = ROLES_APROBACION.includes(rol);
  const puedeCobrar = ROLES_COBRO.includes(rol);
  const pendientes = useMemo(() => pendientesDeAprobacion(ots), [ots]);
  // Técnicos e ingenieros del organigrama (su cargo es texto libre) más quienes ya tienen OTs asignadas
  const tecnicos = useMemo(() => {
    const nombres = new Set<string>();
    for (const n of organigrama) {
      if (n.activo !== false && (n.role === 'TECNICO_OM' || n.role === 'INGENIERO_OM' || /t[eé]cnico|ingeniero/i.test(String(n.role)))) nombres.add(n.name);
    }
    for (const o of ots) if (o.responsable?.trim()) nombres.add(o.responsable.trim());
    return [...nombres].sort((a, b) => a.localeCompare(b, 'es'));
  }, [organigrama, ots]);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [tecnico, setTecnico] = useState('');
  const [motivo, setMotivo] = useState('');
  const [referencia, setReferencia] = useState('');
  // 17D: estado de la conexión con las alarmas del SCADA
  const [alarmas, setAlarmas] = useState<{ configurada: boolean; ultimaRevision?: string; error?: string } | null>(null);
  useEffect(() => {
    let vivo = true;
    fetch('/api/integraciones/alarmas', { headers: { 'X-ORBI-Request': '1' }, credentials: 'same-origin' })
      .then(r => (r.ok ? r.json() : null)).then(j => { if (vivo) setAlarmas(j); }).catch(() => { /* sin señal: no se muestra */ });
    return () => { vivo = false; };
  }, []);

  const enAlerta = pendientes.filter(p => p.dias >= ALERTA_DIAS_APROBACION).length;
  const reemplazar = (ot: OT) => onUpdate(ots.map(o => (o.codigo === ot.codigo ? ot : o)));

  const abrir = (ot: OT) => {
    setAbierta(abierta === ot.codigo ? null : ot.codigo);
    setTecnico(ot.responsable || '');
    setMotivo('');
    setReferencia(ot.cobrableReferencia || '');
  };

  const aprobar = (ot: OT) => {
    const r = transitionOT(ot, 'Asignada', { usuario: activeUserName, rol, comentario: `Aprobada por ${activeUserName} y asignada a ${tecnico}` },
      { responsable: tecnico, tecnicoAsignado: tecnico });
    if (r.ok === false) return notify(r.error);
    reemplazar(r.ot);
    setAbierta(null);
    notify(`OT ${ot.codigo} aprobada y asignada a ${tecnico}.`);
  };

  const rechazar = (ot: OT) => {
    if (motivo.trim().length < 5) return notify('Escribe el motivo del rechazo (al menos 5 caracteres).');
    const r = transitionOT(ot, 'Cancelada', { usuario: activeUserName, rol, comentario: `Rechazada: ${motivo.trim()}` });
    if (r.ok === false) return notify(r.error);
    reemplazar(r.ot);
    setAbierta(null);
    notify(`OT ${ot.codigo} rechazada.`);
  };

  const marcarCobrable = (ot: OT, cobrable: boolean) => {
    reemplazar({ ...ot, cobrable, cobrableReferencia: referencia.trim() || undefined });
    notify(cobrable ? `OT ${ot.codigo} marcada como cobrable.` : `OT ${ot.codigo} ya no es cobrable.`);
  };

  const columnas: GridColumn<Fila>[] = [
    { id: 'codigo', header: 'OT', value: f => f.ot.codigo, mono: true, width: '9rem', canHide: false },
    { id: 'planta', header: 'Planta', value: f => f.ot.plantaNombre, filter: 'select', width: '8.5rem' },
    {
      id: 'descripcion', header: 'Descripción / activo', value: f => [f.ot.activo, f.ot.diagnosticoInicial || f.ot.observaciones].filter(Boolean).join(' — '),
      render: f => <><span>{f.ot.activo}</span>{(f.ot.diagnosticoInicial || f.ot.observaciones) && <span className="text-ink-muted"> — {f.ot.diagnosticoInicial || f.ot.observaciones}</span>}</>,
    },
    {
      id: 'origen', header: 'Origen', value: f => origenTexto(f.ot), width: '10rem',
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
    { id: 'dias', header: 'Esperando', value: f => (f.dias === 0 ? 'Hoy' : `${f.dias} días`), sortValue: f => f.dias, width: '7rem', filter: false, render: f => <DiasBadge dias={f.dias} /> },
    {
      id: 'cobrable', header: 'Cobrable', value: f => (f.ot.cobrable ? 'Sí' : 'No'), filter: 'select', width: '6.5rem',
      render: f => (f.ot.cobrable ? <span className="inline-flex items-center gap-1 text-ok"><Receipt className="h-3.5 w-3.5" aria-hidden="true" />Sí</span> : <span className="text-ink-muted">No</span>),
    },
    ...((puedeAprobar || puedeCobrar) ? [{
      id: 'accion', header: 'Acción', value: () => '', filter: false as const, sortable: false, canHide: false, width: '7rem',
      render: (f: Fila) => (
        <span onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
          <Button variant={abierta === f.ot.codigo ? 'ghost' : 'secondary'} size="sm" onClick={() => abrir(f.ot)} aria-expanded={abierta === f.ot.codigo}>
            {abierta === f.ot.codigo ? 'Cerrar' : 'Revisar'}
          </Button>
        </span>
      ),
    }] : []),
  ];

  const panel = (f: Fila) => {
    const ot = f.ot;
    return (
      <div role="region" aria-label={`Revisión de la OT ${ot.codigo}`} className="space-y-3">
        <div className="grid gap-5 md:grid-cols-3">
          {puedeAprobar && (
            <div className="space-y-2">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-ink-muted">Técnico responsable</span>
                <select className={selectClass} value={tecnico} onChange={e => setTecnico(e.target.value)}>
                  <option value="">Elegir técnico…</option>
                  {tecnicos.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </label>
              <Button variant="primary" fullWidth icon={<Check />} disabled={!tecnico} onClick={() => aprobar(ot)}>Aprobar y asignar</Button>
            </div>
          )}
          {puedeAprobar && (
            <div className="space-y-2">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-ink-muted">Motivo del rechazo</span>
                <input className={inputClass} value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Ej.: duplicada con otra OT" />
              </label>
              <Button variant="danger" fullWidth icon={<X />} onClick={() => rechazar(ot)}>Rechazar</Button>
            </div>
          )}
          {puedeCobrar && (
            <div className="space-y-2">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-ink-muted">Respaldo del cliente (opcional)</span>
                <input className={inputClass} value={referencia} onChange={e => setReferencia(e.target.value)} placeholder="N.º de OC o correo de aprobación" />
              </label>
              <Button variant="secondary" fullWidth icon={<Receipt />} onClick={() => marcarCobrable(ot, !ot.cobrable)}>
                {ot.cobrable ? 'Quitar cobrable' : 'Marcar como cobrable'}
              </Button>
              {ot.cobrableDetalle && <p className="text-xs text-ink-muted">Marcado por {ot.cobrableDetalle.por} el {ot.cobrableDetalle.fecha.slice(0, 10)}</p>}
            </div>
          )}
        </div>
        {onAbrir && (
          <Button size="sm" variant="ghost" icon={<ExternalLink />} onClick={() => onAbrir(ot.codigo)}>Abrir ficha de la OT</Button>
        )}
      </div>
    );
  };

  return (
    <section aria-label="OTs por aprobar" className="space-y-4">
      <div className="space-y-1">
        <p className="text-sm text-ink-muted">
          {pendientes.length} OT{pendientes.length === 1 ? '' : 's'} esperando aprobación, las más antiguas primero
          {enAlerta > 0 && <> · <span className="font-semibold text-warn">{enAlerta} con {ALERTA_DIAS_APROBACION} días o más</span></>}
        </p>
        {alarmas && (
          <p className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
            <Radio className="h-3.5 w-3.5" aria-hidden="true" />
            {!alarmas.configurada ? 'Alarmas del SCADA (VCOM): aún no conectadas. Los correctivos por alarma aparecerán aquí al conectarlas.'
              : alarmas.error ? `Alarmas del SCADA (VCOM): no se pudieron revisar (${alarmas.error}).`
              : `Alarmas del SCADA (VCOM): conectadas${alarmas.ultimaRevision ? `, última revisión ${new Date(alarmas.ultimaRevision).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}` : ''}.`}
          </p>
        )}
        {!puedeAprobar && (
          <p className="text-sm text-ink-muted">Puedes ver la bandeja, pero aprobar corresponde a coordinación, planificación o jefatura.</p>
        )}
      </div>

      <DataGrid
        rows={pendientes}
        columns={columnas}
        rowKey={f => f.ot.codigo}
        caption="OTs esperando aprobación"
        onRowClick={onAbrir ? f => onAbrir(f.ot.codigo) : undefined}
        rowLabel={f => `Abrir OT ${f.ot.codigo}`}
        rowTone={f => (f.dias >= ALERTA_DIAS_APROBACION * 2 ? 'danger' : f.dias >= ALERTA_DIAS_APROBACION ? 'warn' : undefined)}
        expandida={abierta}
        renderExpandida={panel}
        vacio="No hay OTs esperando aprobación."
        minWidth="960px"
      />
    </section>
  );
}
