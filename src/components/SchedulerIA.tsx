/**
 * Pestaña "Programación" de OT Center.
 *  - Jefaturas y planificación: el mismo calendario de ORBI Workspace (ProgramacionPanel) y,
 *    en una pestaña aparte, la carga de técnicos (ResourcePlanner).
 *  - Técnicos e ingenieros: "Mi agenda" con sus OTs de hoy, de la semana y las devueltas para corregir.
 */
import React from 'react';
import { ChevronRight } from 'lucide-react';
import { OT, Planta, OrganigramaNode } from '../types';
import { localIsoDate } from '../domain/cmms';
import ProgramacionPanel from './ProgramacionPanel';
import ResourcePlanner from './ResourcePlanner';
import StatusBadge, { Badge } from './ui/StatusBadge';
import Button from './ui/Button';
import { fechaCorta, PrioridadTexto } from './TablaOTs';
import { lunesDe, sumarDias, fechaLarga } from './WorkspaceViews';

interface SchedulerIAProps {
  ots: OT[];
  plantas: Planta[];
  organigrama: OrganigramaNode[];
  onUpdateOts: (updated: OT[]) => void;
  userRole: string;
  activeUserName: string;
  onOpenOt?: (ot: OT) => void;
}

const fechaDe = (o: OT) => (o.fechaProgramada || o.fechaInicio || '').slice(0, 10);

export default function SchedulerIA({ ots, plantas, organigrama, onUpdateOts, userRole, activeUserName, onOpenOt }: SchedulerIAProps) {
  const isTechnician = ['TECNICO_OM', 'INGENIERO_OM'].includes(userRole);

  if (!isTechnician) {
    return (
      <ProgramacionPanel
        plantas={plantas}
        ots={ots}
        onUpdateOts={onUpdateOts}
        userRole={userRole}
        username={activeUserName}
        onOpenOt={onOpenOt}
        extra={{
          label: 'Carga de técnicos',
          contenido: <ResourcePlanner ots={ots} plantas={plantas} organigrama={organigrama} onUpdateOts={onUpdateOts} onOpenOt={onOpenOt} />,
        }}
      />
    );
  }

  // Mi agenda (técnico)
  const hoy = localIsoDate();
  const finSemana = sumarDias(lunesDe(hoy), 6);
  const mias = ots.filter(o => (o.tecnicoAsignado || o.responsable || '').toLowerCase() === activeUserName.toLowerCase());
  const deHoy = mias.filter(o => fechaDe(o) === hoy);
  const semana = mias.filter(o => { const d = fechaDe(o); return d > hoy && d <= finSemana; }).sort((a, b) => fechaDe(a).localeCompare(fechaDe(b)));
  const corregir = mias.filter(o => ['Devuelta a ejecución', 'Reabierta'].includes(o.estado));

  const Tarjeta = ({ o, cuando }: { o: OT; cuando: string; key?: string }) => (
    <li className="space-y-2 px-4 py-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs text-ink-muted">{cuando}</p>
          <p className="font-mono text-sm font-semibold text-ink">{o.codigo}</p>
        </div>
        <PrioridadTexto prioridad={o.prioridad} />
      </div>
      <p className="text-sm text-ink">{o.plantaNombre}</p>
      <p className="truncate text-sm text-ink-muted">{o.activo}</p>
      {o.motivoDevolucion && (
        <p className="rounded-[var(--radius-control)] border border-danger/30 bg-danger/10 p-2 text-sm text-ink">
          <span className="font-semibold">Motivo:</span> {o.motivoDevolucion}{o.comentarioDevolucion ? ` · ${o.comentarioDevolucion}` : ''}
        </p>
      )}
      <div className="flex items-center justify-between gap-2">
        <StatusBadge estado={o.estado} />
        {onOpenOt && <Button size="sm" variant="primary" onClick={() => onOpenOt(o)}>Abrir <ChevronRight aria-hidden="true" className="h-4 w-4" /></Button>}
      </div>
    </li>
  );

  const Columna = ({ titulo, lista, vacio, tono, cuando }: { titulo: string; lista: OT[]; vacio: string; tono: 'info' | 'accent' | 'danger'; cuando: (o: OT) => string }) => (
    <section aria-label={titulo} className="rounded-[var(--radius-card)] border border-line bg-surface">
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <h3 className="text-sm font-semibold text-ink">{titulo}</h3>
        <Badge tono={lista.length ? tono : 'neutral'}>{lista.length}</Badge>
      </div>
      {lista.length === 0
        ? <p className="px-4 py-6 text-center text-sm text-ink-muted">{vacio}</p>
        : <ul className="divide-y divide-line">{lista.map(o => <Tarjeta key={o.codigo} o={o} cuando={cuando(o)} />)}</ul>}
    </section>
  );

  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-muted">{fechaLarga(hoy)}</p>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Columna titulo="Hoy" lista={deHoy} vacio="No tienes OTs programadas para hoy." tono="accent" cuando={() => 'Hoy'} />
        <Columna titulo="Resto de la semana" lista={semana} vacio="No tienes más OTs esta semana." tono="info"
          cuando={o => fechaLarga(fechaDe(o), { weekday: 'long', day: 'numeric', month: 'short' })} />
        <Columna titulo="Por corregir" lista={corregir} vacio="No tienes OTs devueltas." tono="danger"
          cuando={o => (fechaDe(o) ? `Programada ${fechaCorta(fechaDe(o))}` : 'Devuelta')} />
      </div>
    </div>
  );
}
