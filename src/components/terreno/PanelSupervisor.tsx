/**
 * Pestaña "Supervisión" de Vista Terreno: lo que el supervisor debe revisar en el teléfono.
 * Dos bandejas (Por revisar y Bloqueos) que se eligen arriba; una lista a la vez.
 * Los comentarios se escriben en la misma tarjeta (sin ventanas del navegador).
 */
import React, { useState } from 'react';
import { Search, Check, X, Shield } from 'lucide-react';
import type { OT } from '../../types';
import Button from '../ui/Button';
import { campoClass, areaClass } from './ui';

interface Props {
  porRevisar: OT[];
  bloqueadas: OT[];
  busqueda: string;
  onBusqueda: (q: string) => void;
  onDevolver: (codigo: string, comentario: string) => void;
  onAprobar: (codigo: string, comentario: string) => void;
  onEscalar: (codigo: string, motivo: string) => void;
}

type Bandeja = 'revisar' | 'bloqueos';

export default function PanelSupervisor({ porRevisar, bloqueadas, busqueda, onBusqueda, onDevolver, onAprobar, onEscalar }: Props) {
  const [bandeja, setBandeja] = useState<Bandeja>('revisar');
  const lista = bandeja === 'revisar' ? porRevisar : bloqueadas;

  const pestaña = (id: Bandeja, label: string, n: number, tono: string) => {
    const activa = bandeja === id;
    return (
      <button
        type="button"
        role="tab"
        aria-selected={activa}
        onClick={() => setBandeja(id)}
        className={`min-h-11 flex-1 rounded-[var(--radius-control)] px-3 text-sm font-semibold transition-colors ${
          activa ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
        }`}
      >
        {label} <span className={`tabular-nums ${n > 0 ? tono : ''}`}>{n}</span>
      </button>
    );
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold leading-tight text-ink">Supervisión de terreno</h2>
        <p className="mt-0.5 text-sm text-ink-muted">Revisa lo que terminan los técnicos y los trabajos pausados.</p>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
        <input
          type="search"
          aria-label="Buscar OT"
          placeholder="Buscar código, activo o planta"
          value={busqueda}
          onChange={(e) => onBusqueda(e.target.value)}
          className={`${campoClass} pl-10`}
        />
      </div>

      <div role="tablist" aria-label="Bandejas de supervisión" className="flex gap-1 rounded-[var(--radius-control)] bg-surface-raised p-1">
        {pestaña('revisar', 'Por revisar', porRevisar.length, 'text-warn')}
        {pestaña('bloqueos', 'Bloqueos', bloqueadas.length, 'text-danger')}
      </div>

      {lista.length === 0 ? (
        <div className="rounded-[var(--radius-card)] border border-dashed border-line px-4 py-10 text-center">
          <p className="text-base font-semibold text-ink">{bandeja === 'revisar' ? 'Nada por revisar' : 'Sin bloqueos'}</p>
          <p className="mt-1 text-sm text-ink-muted">
            {bandeja === 'revisar' ? 'Cuando un técnico termine una OT, aparecerá aquí.' : 'No hay trabajos detenidos en terreno.'}
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {lista.map(ot => (
            <TarjetaSupervision key={ot.codigo} ot={ot} modo={bandeja} onDevolver={onDevolver} onAprobar={onAprobar} onEscalar={onEscalar} />
          ))}
        </ul>
      )}
    </div>
  );
}

type Accion = 'devolver' | 'aprobar' | 'escalar' | null;

function TarjetaSupervision({ ot, modo, onDevolver, onAprobar, onEscalar }: {
  key?: string; ot: OT; modo: Bandeja;
  onDevolver: Props['onDevolver']; onAprobar: Props['onAprobar']; onEscalar: Props['onEscalar'];
}) {
  const [accion, setAccion] = useState<Accion>(null);
  const [texto, setTexto] = useState('');

  const confirmar = () => {
    if (accion === 'devolver') onDevolver(ot.codigo, texto);
    if (accion === 'aprobar') onAprobar(ot.codigo, texto);
    if (accion === 'escalar') onEscalar(ot.codigo, texto);
    setAccion(null);
    setTexto('');
  };

  const etiqueta: Record<Exclude<Accion, null>, string> = {
    devolver: '¿Qué debe corregir el técnico?',
    aprobar: 'Comentario de la revisión (opcional)',
    escalar: 'Detalle para coordinación',
  };

  return (
    <li className="space-y-3 rounded-[var(--radius-card)] border border-line bg-surface p-4">
      <div className="space-y-0.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-xs text-ink-muted">{ot.codigo}</span>
          {modo === 'bloqueos' && <span className="rounded-full bg-danger/15 px-2.5 py-0.5 text-xs font-semibold text-danger">{ot.bloqueada ? 'Bloqueada' : 'Pausada'}</span>}
        </div>
        <p className="truncate text-base font-semibold text-ink">{ot.activo}</p>
        <p className="truncate text-sm text-ink-muted">{ot.plantaNombre}{ot.responsable ? ` · ${ot.responsable}` : ''}</p>
      </div>

      {modo === 'revisar' && ot.comentarioPropuestaCierre && (
        <p className="border-l-2 border-line pl-3 text-sm text-ink">{ot.comentarioPropuestaCierre}</p>
      )}
      {modo === 'revisar' && ot.estado === 'Revisión QA' && ot.motivoQA && (
        <p className="border-l-2 border-danger pl-3 text-sm text-ink"><span className="font-semibold text-danger">Revisión QA:</span> {ot.motivoQA}</p>
      )}
      {modo === 'bloqueos' && ot.motivoBloqueo && (
        <p className="border-l-2 border-danger pl-3 text-sm text-ink">{ot.motivoBloqueo}</p>
      )}

      {accion ? (
        <div className="space-y-2">
          <label className="block space-y-1.5">
            <span className="block text-sm font-medium text-ink-muted">{etiqueta[accion]}</span>
            <textarea rows={3} value={texto} onChange={(e) => setTexto(e.target.value)} className={areaClass} autoFocus />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="ghost" onClick={() => { setAccion(null); setTexto(''); }}>Cancelar</Button>
            <Button
              variant={accion === 'aprobar' ? 'primary' : 'danger'}
              onClick={confirmar}
              disabled={accion === 'escalar' && !texto.trim()}
            >
              {accion === 'devolver' ? 'Devolver' : accion === 'aprobar' ? 'Completar OT' : 'Escalar'}
            </Button>
          </div>
        </div>
      ) : modo === 'revisar' ? (
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" icon={<X />} onClick={() => setAccion('devolver')}>Devolver</Button>
          <Button variant="primary" icon={<Check />} onClick={() => setAccion('aprobar')}>Completar OT</Button>
        </div>
      ) : (
        <Button variant="danger" fullWidth icon={<Shield />} onClick={() => setAccion('escalar')}>
          Escalar a coordinación
        </Button>
      )}
    </li>
  );
}
