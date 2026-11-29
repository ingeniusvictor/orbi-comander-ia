/**
 * 17G: pausar la OT en terreno ("Pausada") con su motivo codificado; una condición insegura además se escala.
 * En el teléfono se abre como hoja desde abajo.
 */
import React from 'react';
import { AlertOctagon, X } from 'lucide-react';
import Button from '../ui/Button';
import { Campo, campoClass, areaClass } from './ui';

export const TIPOS_BLOQUEO: { valor: string; label: string }[] = [
  { valor: 'Falta de repuesto', label: 'Falta un repuesto' },
  { valor: 'Falta de herramienta', label: 'Falta herramienta o instrumento' },
  { valor: 'Condición insegura', label: 'Condición insegura' },
  { valor: 'Clima adverso', label: 'Clima adverso' },
  { valor: 'Sin permiso de trabajo', label: 'Sin permiso de trabajo' },
  { valor: 'Acceso bloqueado', label: 'Sin acceso a la planta' },
  { valor: 'Equipo no disponible', label: 'Equipo no disponible' },
];

interface Props {
  tipo: string;
  onTipo: (v: string) => void;
  comentario: string;
  onComentario: (v: string) => void;
  onCerrar: () => void;
  onRegistrar: () => void;
}

export default function ModalBloqueo({ tipo, onTipo, comentario, onComentario, onCerrar, onRegistrar }: Props) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4" onClick={onCerrar}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-bloqueo"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === 'Escape') onCerrar(); }}
        className="w-full max-w-md space-y-5 rounded-t-[var(--radius-card)] border border-line bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-ink shadow-2xl sm:rounded-[var(--radius-card)]"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertOctagon className="h-5 w-5 text-danger" aria-hidden="true" />
            <h2 id="titulo-bloqueo" className="text-lg font-semibold">Pausar la OT</h2>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="-mr-2 -mt-2 inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] text-ink-muted hover:bg-surface-raised hover:text-ink"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <p className="text-sm text-ink-muted">La OT queda <strong className="text-ink">Pausada</strong> con este motivo. Cuando puedas seguir, toca «Reanudar».</p>

        <Campo label="Motivo">
          <select value={tipo} onChange={(e) => onTipo(e.target.value)} className={campoClass}>
            {TIPOS_BLOQUEO.map(t => <option key={t.valor} value={t.valor}>{t.label}</option>)}
          </select>
        </Campo>
        <Campo label="Explica qué pasa">
          <textarea rows={3} value={comentario} onChange={(e) => onComentario(e.target.value)} placeholder="Ej.: no llegó el fusible de 15 A" className={areaClass} autoFocus />
        </Campo>

        <div className="grid grid-cols-2 gap-2">
          <Button variant="ghost" onClick={onCerrar}>Cancelar</Button>
          <Button variant="danger" onClick={onRegistrar}>Pausar</Button>
        </div>
      </div>
    </div>
  );
}
