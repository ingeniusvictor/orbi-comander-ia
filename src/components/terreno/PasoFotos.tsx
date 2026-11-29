/**
 * Paso "Fotos" de terreno: qué fotos faltan (antes, durante, después), las ya tomadas
 * y un solo botón grande para tomar la siguiente.
 */
import React from 'react';
import { Camera, CheckCircle2, Circle, RefreshCw, Trash2, ChevronRight } from 'lucide-react';
import type { OTEvidencePackItem } from '../../types';
import Button, { buttonClass } from '../ui/Button';
import { photoSrc, isPendingPhoto } from '../../data/photoQueue';
import { TituloPaso, BarraAccion, Campo, Seccion, campoClass } from './ui';

export const TIPOS_FOTO: { id: string; label: string }[] = [
  { id: 'before', label: 'Antes de intervenir' },
  { id: 'during', label: 'Durante el trabajo' },
  { id: 'after', label: 'Después del trabajo' },
  { id: 'spare', label: 'Repuesto usado' },
];

const ETIQUETA_TIPO: Record<string, string> = { before: 'Antes', during: 'Durante', after: 'Después', spare: 'Repuesto', hse: 'Seguridad' };

interface Props {
  paso: number;
  totalPasos: number;
  fotos: OTEvidencePackItem[];
  tipo: string;
  onTipo: (t: string) => void;
  etiqueta: string;
  onEtiqueta: (t: string) => void;
  descripcion: string;
  onDescripcion: (t: string) => void;
  subiendo: boolean;
  onFoto: (file: File | undefined) => void;
  onBorrar: (evidenceId: string) => void;
  onSiguiente: () => void;
}

export default function PasoFotos({ paso, totalPasos, fotos, tipo, onTipo, etiqueta, onEtiqueta, descripcion, onDescripcion, subiendo, onFoto, onBorrar, onSiguiente }: Props) {
  const requeridas = [
    { label: 'Antes', ok: fotos.some(e => e.type === 'before' || e.type === 'hse') },
    { label: 'Durante', ok: fotos.some(e => e.type === 'during' || e.type === 'spare') },
    { label: 'Después', ok: fotos.some(e => e.type === 'after') },
  ];
  const esperanSenal = fotos.some(e => isPendingPhoto(e.fileUrl));

  return (
    <div className="space-y-6">
      <TituloPaso paso={paso} total={totalPasos} titulo="Fotos" descripcion="Toma una foto antes, durante y después del trabajo." />

      <ul className="grid grid-cols-3 gap-2" aria-label="Fotos requeridas">
        {requeridas.map(r => (
          <li
            key={r.label}
            className={`flex min-h-11 items-center justify-center gap-1.5 rounded-[var(--radius-control)] px-2 text-sm font-semibold ${
              r.ok ? 'bg-ok/15 text-ok' : 'bg-surface-raised text-ink-muted'
            }`}
          >
            {r.ok ? <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" /> : <Circle className="h-4 w-4 shrink-0" aria-hidden="true" />}
            {r.label}
            <span className="sr-only">{r.ok ? ': cargada' : ': pendiente'}</span>
          </li>
        ))}
      </ul>

      <Seccion titulo="Nueva foto">
        <Campo label="Momento">
          <select value={tipo} onChange={(e) => onTipo(e.target.value)} className={campoClass}>
            {TIPOS_FOTO.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </Campo>
        <Campo label="¿Qué muestra la foto?">
          <input
            type="text"
            placeholder="Etiqueta: Ej: Rejilla sucia INV-01"
            value={etiqueta}
            onChange={(e) => onEtiqueta(e.target.value)}
            className={campoClass}
          />
        </Campo>
        <Campo label="Detalle (opcional)">
          <input
            type="text"
            placeholder="Breve descripción"
            value={descripcion}
            onChange={(e) => onDescripcion(e.target.value)}
            className={campoClass}
          />
        </Campo>
      </Seccion>

      {fotos.length > 0 && (
        <Seccion titulo={`Fotos de la OT (${fotos.length})`} extra={esperanSenal ? <span className="text-sm text-warn">Algunas esperan señal</span> : undefined}>
          <ul className="divide-y divide-line rounded-[var(--radius-card)] border border-line">
            {fotos.map(ev => (
              <li key={ev.evidenceId} className="flex items-center gap-3 py-2 pl-3 pr-1">
                {photoSrc(ev.fileUrl) ? (
                  <a href={photoSrc(ev.fileUrl)} target="_blank" rel="noopener noreferrer" className="shrink-0">
                    <img src={photoSrc(ev.fileUrl)} alt={ev.label} loading="lazy" className={`h-12 w-12 rounded-[var(--radius-control)] object-cover ${isPendingPhoto(ev.fileUrl) ? 'opacity-70 ring-2 ring-warn' : ''}`} />
                  </a>
                ) : (
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-surface-raised">
                    <Camera className="h-5 w-5 text-ink-muted" aria-hidden="true" />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-ink">{ev.label}</span>
                  <span className="block text-xs text-ink-muted">{ETIQUETA_TIPO[ev.type] ?? ev.type}</span>
                </span>
                <button
                  type="button"
                  onClick={() => onBorrar(ev.evidenceId)}
                  aria-label={`Quitar foto ${ev.label}`}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-ink-muted hover:bg-danger/10 hover:text-danger"
                >
                  <Trash2 className="h-5 w-5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </Seccion>
      )}

      <BarraAccion>
        <label className={buttonClass('primary', 'md', `flex-1 ${subiendo ? 'opacity-60 pointer-events-none' : 'cursor-pointer'} focus-within:ring-2 focus-within:ring-warn`)}>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            aria-label="Tomar o elegir foto de evidencia"
            className="sr-only"
            disabled={subiendo}
            onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; onFoto(file); }}
          />
          {subiendo ? <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Camera className="h-4 w-4" aria-hidden="true" />}
          {subiendo ? 'Subiendo foto…' : 'Tomar o elegir foto'}
        </label>
        <Button variant="secondary" onClick={onSiguiente} aria-label="Siguiente paso">
          Siguiente <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </BarraAccion>
    </div>
  );
}
