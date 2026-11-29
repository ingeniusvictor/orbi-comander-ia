/**
 * MÓDULO 17A — Fase 2: campos de mantenimiento de una OT.
 *
 * Activo del catastro, motivo de espera codificado, codificación de falla (correctivas)
 * y líneas de horas hombre por técnico. El componente por defecto los muestra juntos (Vista Terreno);
 * la ficha de OT Center usa cada pieza en su pestaña o sección (exportaciones con nombre).
 */
import React, { useMemo, useState } from 'react';
import { Clock, Plus, ExternalLink, Radio, Wrench } from 'lucide-react';
import type { OT } from '../types';
import { localIsoDate, assetPath, hoursBetween, totalLaborHours, validateLaborLine, requiresFailureCode, type LaborLine } from '../domain/cmms';
import { softwrenchCodeOf } from '../domain/otStateMachine';
import { loadAssets, loadCodes } from '../data/cmmsStore';
import { followUpsOf } from '../domain/seguimiento';
import { plazoDe, ETIQUETA_PLAZO } from '../domain/plazos';
import { inputClass } from './ui/FormSection';
import Button from './ui/Button';

interface Props {
  ot: OT;
  /** 17B: todas las OTs visibles, para mostrar el estado de los correctivos de seguimiento. */
  ots?: OT[];
  /** 17B: coordinación o jefatura: puede marcar la OT como cobrable al cliente. */
  puedeCobrar?: boolean;
  /** Aplica cambios a la OT (sin cambiar su estado). */
  onChange: (patch: Partial<OT>) => void;
  userName: string;
  /** Planificación/supervisión: puede cambiar el activo y corregir líneas de HH. */
  canEditPlanning: boolean;
  compact?: boolean;
}

type Cambio = { onChange: (patch: Partial<OT>) => void };
/** Controles de 44 px (terreno) o 40 px (PC, `denso`). */
const control = (denso?: boolean) => (denso ? inputClass : `${inputClass} min-h-11`);
const etiqueta = 'block text-xs font-medium text-ink-muted';

/** 17D: alarmas de VCOM que originaron el correctivo. */
export function OrigenAlarmas({ ot }: { ot: OT }) {
  if (!ot.alarmasOrigen?.length) return null;
  return (
    <div className="rounded-lg border border-danger/30 bg-danger/5 p-3 space-y-1">
      <div className="text-sm font-semibold text-danger inline-flex items-center gap-1.5">
        <Radio className="h-4 w-4" aria-hidden="true" /> Creado por alarma{ot.alarmasOrigen.length > 1 ? 's' : ''} del SCADA (VCOM)
      </div>
      {ot.alarmasOrigen.map(a => (
        <div key={`${a.systemKey}-${a.id}`} className="text-sm text-ink">
          {a.equipo ? <span className="font-mono">{a.equipo}</span> : null}{a.equipo ? ' · ' : ''}{a.titulo}
          <span className="text-ink-muted"> · severidad {({ critical: 'Crítica', high: 'Alta', normal: 'Normal' })[a.severidad]} · desde {a.inicio.replace('T', ' ').slice(0, 16)}</span>
        </div>
      ))}
    </div>
  );
}

/** 17C: OT importada desde SoftWrench, con enlace para consultarla allá. */
export function EnlaceSoftwrench({ ot }: { ot: OT }) {
  if (!ot.softwrench) return null;
  return (
    <div className="text-sm text-ink">
      Importada desde SoftWrench (OT <span className="font-mono">{ot.softwrench.wonum}</span>, estado {ot.softwrench.estado})
      {ot.softwrench.enlace && /^https:\/\//.test(ot.softwrench.enlace) && (
        <> · <a href={ot.softwrench.enlace} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-accent underline underline-offset-2">Ver en SoftWrench<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /></a></>
      )}
    </div>
  );
}

/** 17B: OT donde se encontró la falla que originó este correctivo. */
export function OrigenHallazgo({ ot }: { ot: OT }) {
  if (!ot.otOrigen) return null;
  return (
    <div className="rounded-lg border border-warn/30 bg-warn/5 p-3 text-sm text-ink inline-flex items-start gap-1.5">
      <Wrench className="h-4 w-4 mt-0.5 shrink-0 text-warn" aria-hidden="true" />
      <span>
        Correctivo por un hallazgo en la OT <span className="font-mono">{ot.otOrigen}</span>
        {ot.hallazgoOrigen?.item ? <> · {ot.hallazgoOrigen.item}</> : null}
        {ot.reportadoPor ? <span className="text-ink-muted"> · reportado por {ot.reportadoPor}</span> : null}
      </span>
    </div>
  );
}

/** 17B: correctivos creados desde esta OT. */
export function SeguimientosOT({ ot, ots }: { ot: OT; ots: OT[] }) {
  const codigos = followUpsOf(ot, ots);
  if (codigos.length === 0) return null;
  return (
    <div className="space-y-1">
      <span className="text-ink-muted">Correctivos creados desde esta OT</span>
      {codigos.map(codigo => {
        const seg = ots.find(o => o.codigo === codigo);
        return (
          <div key={codigo} className="flex justify-between text-sm text-ink border-b border-line py-1">
            <span className="font-mono">{codigo}</span>
            <span>{seg ? `${seg.prioridad} · ${seg.estado}` : 'Registrado'}</span>
          </div>
        );
      })}
    </div>
  );
}

/** 17B: plazo (fecha objetivo del contrato o fecha límite). */
export function PlazoOT({ ot }: { ot: OT }) {
  const p = plazoDe(ot, localIsoDate());
  if (p.estado === 'sin_plazo' || p.estado === 'cancelada') return null;
  const tono = p.estado === 'vencida' || p.estado === 'cumplida_con_atraso' ? 'text-danger' : p.estado === 'por_vencer' ? 'text-warn' : 'text-ok';
  return (
    <div className="text-sm text-ink">
      {ot.fechaObjetivo ? <>Fecha objetivo del contrato <span className="font-mono">{ot.fechaObjetivo}</span>, plazo hasta <span className="font-mono">{p.limite}</span></> : <>Plazo hasta <span className="font-mono">{p.limite}</span></>}
      {' · '}<span className={`font-semibold ${tono}`}>{ETIQUETA_PLAZO[p.estado]}{p.atraso ? ` (${p.atraso} días de atraso)` : ''}</span>
    </div>
  );
}

/** 17B: cobro al cliente (lo marcan coordinación o jefatura). */
export function CobrableOT({ ot, puedeCobrar, onChange, denso }: Cambio & { ot: OT; puedeCobrar?: boolean; denso?: boolean }) {
  return (
    <>
      {puedeCobrar ? (
        <div className="grid gap-2 sm:grid-cols-[auto_1fr] items-center">
          <label className="inline-flex items-center gap-2 min-h-11 text-sm text-ink">
            <input type="checkbox" className="h-5 w-5 accent-[var(--color-accent-strong)]" checked={Boolean(ot.cobrable)} onChange={e => onChange({ cobrable: e.target.checked })} />
            Cobrable al cliente
          </label>
          <input aria-label="Respaldo del cobro" className={control(denso)} placeholder="N.º de OC o correo de aprobación (opcional)" value={ot.cobrableReferencia || ''} onChange={e => onChange({ cobrableReferencia: e.target.value || undefined })} />
        </div>
      ) : ot.cobrable ? (
        <div className="text-sm text-ok">Cobrable al cliente{ot.cobrableReferencia ? ` · ${ot.cobrableReferencia}` : ''}</div>
      ) : null}
      {ot.cobrableDetalle && <div className="text-xs text-ink-muted">Cobro marcado por {ot.cobrableDetalle.por} el {ot.cobrableDetalle.fecha.slice(0, 10)}</div>}
    </>
  );
}

/** Activo del catastro (planificación/supervisión puede cambiarlo). */
export function ActivoOT({ ot, canEditPlanning, onChange, denso }: Cambio & { ot: OT; canEditPlanning: boolean; denso?: boolean }) {
  const assets = useMemo(() => loadAssets(), []);
  const plantAssets = assets.filter(a => a.activo && (a.plantaId === ot.plantaId || a.plantaId === ot.plantaId?.trim()));
  return (
    <label className="block space-y-1">
      <span className={etiqueta}>Activo</span>
      {canEditPlanning && plantAssets.length > 0 ? (
        <select className={control(denso)} value={ot.activoId || ''} onChange={e => onChange({ activoId: e.target.value || undefined })}>
          <option value="">— {ot.activo || 'Sin activo del catastro'} —</option>
          {plantAssets.map(a => <option key={a.id} value={a.id}>{assetPath(assets, a.id)}</option>)}
        </select>
      ) : (
        <div className={`text-ink ${denso ? 'flex min-h-10 items-center rounded-[var(--radius-control)] border border-line bg-surface-raised px-3 text-sm' : ''}`}>
          {ot.activoId ? assetPath(assets, ot.activoId) : ot.activo || '—'}
        </div>
      )}
    </label>
  );
}

/** Motivo de espera codificado (se exige al pasar a un estado de espera). */
export function MotivoEspera({ ot, onChange, denso }: Cambio & { ot: OT; denso?: boolean }) {
  const codes = useMemo(() => loadCodes(), []);
  const enEspera = softwrenchCodeOf(ot.estado) === 'HOLD';
  return (
    <label className="block space-y-1">
      <span className={etiqueta}>Motivo de espera {enEspera ? '(OT en espera)' : '(se exige al pasar a espera)'}</span>
      <select className={control(denso)} value={ot.motivoEsperaCodigo || ''} onChange={e => onChange({ motivoEsperaCodigo: e.target.value || undefined })}>
        <option value="">Sin motivo</option>
        {codes.espera.map(c => <option key={c.codigo} value={c.codigo}>{c.codigo} — {c.descripcion}</option>)}
      </select>
    </label>
  );
}

/** Codificación de falla (problema, causa, acción): obligatoria para cerrar correctivas y emergencias. */
export function CodigoFalla({ ot, onChange, compact, denso }: Cambio & { ot: OT; compact?: boolean; denso?: boolean }) {
  const codes = useMemo(() => loadCodes(), []);
  if (!requiresFailureCode(ot.tipo)) return null;
  const setFalla = (key: 'problema' | 'causa' | 'accion', value: string) =>
    onChange({ codigoFalla: { problema: '', causa: '', accion: '', ...(ot.codigoFalla || {}), [key]: value } });
  const nombres = { problema: 'Problema', causa: 'Causa', accion: 'Acción' } as const;
  return (
    <div className="space-y-1">
      {!denso && <span className={etiqueta}>Codificación de falla (obligatoria para cerrar)</span>}
      <div className={`grid gap-2 ${compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-3'} ${denso ? 'gap-x-5' : ''}`}>
        {([['problema', codes.fallaProblema], ['causa', codes.fallaCausa], ['accion', codes.fallaAccion]] as const).map(([key, list]) => (
          <label key={key} className="block space-y-1">
            {denso && <span className={etiqueta}>{nombres[key]}</span>}
            <select aria-label={key === 'problema' ? 'Problema de la falla' : key === 'causa' ? 'Causa de la falla' : 'Acción realizada'} className={control(denso)} value={ot.codigoFalla?.[key] || ''} onChange={e => setFalla(key, e.target.value)}>
              <option value="">{key === 'problema' ? 'Problema…' : key === 'causa' ? 'Causa…' : 'Acción…'}</option>
              {list.map(c => <option key={c.codigo} value={c.codigo}>{c.codigo} — {c.descripcion}</option>)}
            </select>
          </label>
        ))}
      </div>
    </div>
  );
}

/** Líneas de horas hombre: cada técnico registra las suyas; el total lo recalcula el servidor. */
export function LineasHH({ ot, userName, onChange, compact }: Cambio & { ot: OT; userName: string; compact?: boolean }) {
  const today = localIsoDate();
  const [line, setLine] = useState({ fecha: today, horaInicio: '08:00', horaFin: '12:00', actividad: '' });
  const [lineError, setLineError] = useState<string | null>(null);
  const lines = ot.laborLines || [];

  const addLine = () => {
    const nueva: LaborLine = {
      id: `HH-${Date.now()}`,
      tecnico: userName,
      fecha: line.fecha,
      horaInicio: line.horaInicio,
      horaFin: line.horaFin,
      horas: hoursBetween(line.horaInicio, line.horaFin),
      actividad: line.actividad || undefined,
    };
    const err = validateLaborLine(nueva);
    if (err) return setLineError(err);
    setLineError(null);
    const next = [...lines, nueva];
    onChange({ laborLines: next, hhReales: totalLaborHours(next) });
    setLine({ ...line, actividad: '' });
  };

  const campo = control(false);
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-ink-muted flex items-center gap-1"><Clock className="h-3 w-3" aria-hidden="true" /> Horas hombre registradas</span>
        <span className="font-mono text-ink">{totalLaborHours(lines)} HH</span>
      </div>
      {lines.map(l => (
        <div key={l.id} className="flex justify-between text-xs text-ink border-b border-line py-0.5">
          <span>{l.tecnico} · {l.fecha} {l.horaInicio}–{l.horaFin}{l.actividad ? ` · ${l.actividad}` : ''}</span>
          <span className="font-mono">{l.horas} h</span>
        </div>
      ))}
      <div className={`grid gap-2 ${compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'}`}>
        <input type="date" aria-label="Fecha de las horas" className={campo} value={line.fecha} onChange={e => setLine({ ...line, fecha: e.target.value })} />
        <input type="time" aria-label="Hora de inicio" className={campo} value={line.horaInicio} onChange={e => setLine({ ...line, horaInicio: e.target.value })} />
        <input type="time" aria-label="Hora de término" className={campo} value={line.horaFin} onChange={e => setLine({ ...line, horaFin: e.target.value })} />
        <input aria-label="Actividad (opcional)" className={campo} placeholder="Actividad (opcional)" value={line.actividad} onChange={e => setLine({ ...line, actividad: e.target.value })} />
      </div>
      {lineError && <div role="alert" className="text-danger text-xs">{lineError}</div>}
      <Button variant="primary" onClick={addLine} icon={<Plus />}>
        Registrar mis horas ({hoursBetween(line.horaInicio, line.horaFin)} h)
      </Button>
      <p className="text-xs text-ink-muted">HH referenciales para gestión de la OT; no constituyen registro de asistencia ni remuneración.</p>
    </div>
  );
}

/** Todos los campos juntos (Vista Terreno). */
export default function OTMaintenanceFields({ ot, ots = [], onChange, userName, canEditPlanning, compact, puedeCobrar }: Props) {
  return (
    <div className={`bg-surface border border-line rounded-xl p-3 space-y-3 text-xs ${compact ? '' : 'mt-2'}`}>
      <div className="text-sm font-semibold text-accent">Datos de mantenimiento</div>
      <OrigenAlarmas ot={ot} />
      <EnlaceSoftwrench ot={ot} />
      <OrigenHallazgo ot={ot} />
      <SeguimientosOT ot={ot} ots={ots} />
      <PlazoOT ot={ot} />
      <CobrableOT ot={ot} puedeCobrar={puedeCobrar} onChange={onChange} />
      <ActivoOT ot={ot} canEditPlanning={canEditPlanning} onChange={onChange} />
      <MotivoEspera ot={ot} onChange={onChange} />
      <CodigoFalla ot={ot} onChange={onChange} compact={compact} />
      <LineasHH ot={ot} userName={userName} onChange={onChange} compact={compact} />
    </div>
  );
}
