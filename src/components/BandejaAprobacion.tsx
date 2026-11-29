/**
 * MÓDULO 17B / 17G — Bandeja "Por aprobar" (solo gasto extra).
 *
 * 17G: en el flujo real las OTs se crean sin aprobación. Aquí llegan solo las marcadas
 * "Requiere aprobación de jefatura (gasto extra)", las más antiguas primero, con los días que llevan
 * esperando (alerta desde 15 días). El Jefe de terreno o Gerencia aprueban (asignando técnico o
 * dejándola "Por asignar" para el supervisor), rechazan con motivo o marcan el trabajo como cobrable.
 * El servidor vuelve a validar todo. "Revisar" despliega las acciones bajo la fila.
 */
import { nombresDelEquipo } from '../data/equipoStore';
import React, { useMemo, useState } from 'react';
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
export function origenTexto(ot: OT): string {
  if (ot.alarmasOrigen?.length) return `Alarma del SCADA: ${ot.alarmasOrigen[0].titulo}${ot.alarmasOrigen.length > 1 ? ` (+${ot.alarmasOrigen.length - 1})` : ''}`;
  if (ot.otOrigen) return `Hallazgo en la OT ${ot.otOrigen}${ot.reportadoPor ? ` · reportado por ${ot.reportadoPor}` : ''}`;
  const creador = ot.lifecycleHistory?.[0]?.usuario;
  return `${ot.origen || 'Manual'}${creador ? ` · ${creador}` : ''}`;
}

/** Técnicos e ingenieros del organigrama (su cargo es texto libre) más quienes ya tienen OTs asignadas. */
export function listaTecnicos(organigrama: OrganigramaNode[], ots: OT[]): string[] {
  // Primero quienes tienen cuenta en ORBI (pueden recibir la OT); después el organigrama de referencia
  const usuarios = nombresDelEquipo(['TECNICO_OM', 'INGENIERO_OM']).sort((a, b) => a.localeCompare(b, 'es'));
  const otros = new Set<string>();
  for (const n of organigrama) {
    if (n.activo !== false && (n.role === 'TECNICO_OM' || n.role === 'INGENIERO_OM' || /t[eé]cnico|ingeniero/i.test(String(n.role)))) otros.add(n.name);
  }
  for (const o of ots) if (o.responsable?.trim()) otros.add(o.responsable.trim());
  const yaListados = new Set(usuarios);
  const resto = [...otros].filter(n => n && !n.startsWith('(') && n !== 'Por definir' && !yaListados.has(n)).sort((a, b) => a.localeCompare(b, 'es'));
  return [...usuarios, ...resto];
}

export default function BandejaAprobacion({ ots, organigrama, userRole, activeUserName, onUpdate, onAbrir }: Props) {
  const rol = userRole as RoleType;
  const puedeAprobar = ROLES_APROBACION.includes(rol);
  const puedeCobrar = ROLES_COBRO.includes(rol);
  const pendientes = useMemo(() => pendientesDeAprobacion(ots), [ots]);
  const tecnicos = useMemo(() => listaTecnicos(organigrama, ots), [organigrama, ots]);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [tecnico, setTecnico] = useState('');
  const [motivo, setMotivo] = useState('');
  const [referencia, setReferencia] = useState('');

  const enAlerta = pendientes.filter(p => p.dias >= ALERTA_DIAS_APROBACION).length;
  const reemplazar = (ot: OT) => onUpdate(ots.map(o => (o.codigo === ot.codigo ? ot : o)));

  const abrir = (ot: OT) => {
    setAbierta(abierta === ot.codigo ? null : ot.codigo);
    setTecnico(ot.responsable || '');
    setMotivo('');
    setReferencia(ot.cobrableReferencia || '');
  };

  const aprobar = (ot: OT) => {
    // Con técnico queda asignada; sin técnico, "Por asignar" para el supervisor de la planta
    const r = tecnico
      ? transitionOT(ot, 'Asignada', { usuario: activeUserName, rol, comentario: `Gasto extra aprobado por ${activeUserName}; asignada a ${tecnico}` },
        { responsable: tecnico, tecnicoAsignado: tecnico })
      : transitionOT(ot, 'Por asignar', { usuario: activeUserName, rol, comentario: `Gasto extra aprobado por ${activeUserName}; queda por asignar al supervisor` });
    if (r.ok === false) return notify(r.error);
    reemplazar(r.ot);
    setAbierta(null);
    notify(tecnico ? `OT ${ot.codigo} aprobada y asignada a ${tecnico}.` : `OT ${ot.codigo} aprobada: queda por asignar.`);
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
                <span className="text-xs font-medium text-ink-muted">Técnico responsable (opcional)</span>
                <select className={selectClass} value={tecnico} onChange={e => setTecnico(e.target.value)}>
                  <option value="">Sin técnico: la asigna el supervisor</option>
                  {tecnicos.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </label>
              <Button variant="primary" fullWidth icon={<Check />} onClick={() => aprobar(ot)}>{tecnico ? 'Aprobar y asignar' : 'Aprobar gasto'}</Button>
            </div>
          )}
          {puedeAprobar && (
            <div className="space-y-2">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-ink-muted">Motivo del rechazo</span>
                <input className={inputClass} value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Ej.: gasto no justificado" />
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
          OTs con gasto extra que esperan aprobación de jefatura: {pendientes.length}, las más antiguas primero
          {enAlerta > 0 && <> · <span className="font-semibold text-warn">{enAlerta} con {ALERTA_DIAS_APROBACION} días o más</span></>}
        </p>
        {!puedeAprobar && (
          <p className="text-sm text-ink-muted">Puedes ver la bandeja, pero aprobar un gasto extra corresponde al Jefe de terreno o a Gerencia.</p>
        )}
      </div>

      <DataGrid
        rows={pendientes}
        columns={columnas}
        rowKey={f => f.ot.codigo}
        caption="OTs con gasto extra esperando aprobación"
        onRowClick={onAbrir ? f => onAbrir(f.ot.codigo) : undefined}
        rowLabel={f => `Abrir OT ${f.ot.codigo}`}
        rowTone={f => (f.dias >= ALERTA_DIAS_APROBACION * 2 ? 'danger' : f.dias >= ALERTA_DIAS_APROBACION ? 'warn' : undefined)}
        expandida={abierta}
        renderExpandida={panel}
        vacio="No hay OTs con gasto extra esperando aprobación."
        minWidth="960px"
      />
    </section>
  );
}
