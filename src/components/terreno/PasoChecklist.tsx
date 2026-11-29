/**
 * Paso "Checklist" de terreno: una pregunta por bloque, con la pregunta grande y los botones
 * Hecho / No aplica / Hallazgo de 44 px. La foto y la observación aparecen cuando corresponden
 * (foto requerida, hallazgo, no aplica o si el técnico las pide). El avance se ve arriba.
 */
import React, { useState } from 'react';
import { Camera, Check, AlertTriangle, MessageSquare, ChevronRight } from 'lucide-react';
import type { OT } from '../../types';
import Button from '../ui/Button';
import HallazgoSeguimiento from '../HallazgoSeguimiento';
import { photoSrc, isPendingPhoto } from '../../data/photoQueue';
import { TituloPaso, BarraAccion, campoClass } from './ui';

type Item = any;

interface Props {
  ot: OT;
  ots: OT[];
  items: Item[];
  paso: number;
  totalPasos: number;
  userName: string;
  fotoOcupada: number | null;
  onToggle: (index: number, campo: 'completado' | 'noAplica' | 'hallazgo') => void;
  onValor: (index: number, valor: string) => void;
  onObservacion: (index: number, texto: string) => void;
  onFoto: (index: number, file: File | undefined) => void;
  onCrearSeguimiento: (ot: OT) => void;
  onGuardar: () => void;
}

export default function PasoChecklist({ ot, ots, items, paso, totalPasos, userName, fotoOcupada, onToggle, onValor, onObservacion, onFoto, onCrearSeguimiento, onGuardar }: Props) {
  const total = items.length;
  const respondidas = items.filter(c => c.completado || c.noAplica).length;
  const hallazgos = items.filter(c => c.hallazgo).length;
  const faltanFotos = items.filter(c => c.evidenciaRequerida && !(c.fotos || []).length).length;
  const pct = total ? Math.round((respondidas / total) * 100) : 100;

  return (
    <div className="space-y-5">
      <TituloPaso paso={paso} total={totalPasos} titulo="Checklist" descripcion="Responde cada punto. Marca Hallazgo si encuentras algo que corregir." />

      <div className="space-y-2" aria-live="polite">
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <span className="font-semibold text-ink">
            {respondidas} de {total} respondidas
          </span>
          <span className="text-ink-muted">
            {hallazgos > 0 && <span className="font-semibold text-warn">{hallazgos} {hallazgos === 1 ? 'hallazgo' : 'hallazgos'}</span>}
            {hallazgos > 0 && faltanFotos > 0 && ' · '}
            {faltanFotos > 0 && <span>{faltanFotos} {faltanFotos === 1 ? 'foto pendiente' : 'fotos pendientes'}</span>}
          </span>
        </div>
        <div
          className="h-2 overflow-hidden rounded-full bg-surface-raised"
          role="progressbar"
          aria-label="Avance del checklist"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
        >
          <div className="h-full rounded-full bg-ok transition-[width]" style={{ width: `${pct}%` }} />
        </div>
      </div>

      {total === 0 ? (
        <p className="rounded-[var(--radius-card)] border border-dashed border-line px-4 py-8 text-center text-sm text-ink-muted">
          Esta OT no tiene preguntas de checklist.
        </p>
      ) : (
        <ol className="divide-y divide-line border-y border-line">
          {items.map((item, idx) => (
            <Pregunta
              key={idx}
              numero={idx + 1}
              item={item}
              ot={ot}
              ots={ots}
              userName={userName}
              ocupada={fotoOcupada === idx}
              bloqueada={fotoOcupada !== null}
              onToggle={(campo) => onToggle(idx, campo)}
              onValor={(v) => onValor(idx, v)}
              onObservacion={(t) => onObservacion(idx, t)}
              onFoto={(f) => onFoto(idx, f)}
              onCrearSeguimiento={onCrearSeguimiento}
            />
          ))}
        </ol>
      )}

      <BarraAccion>
        <Button variant="primary" fullWidth onClick={onGuardar}>
          Guardar checklist <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </BarraAccion>
    </div>
  );
}

interface PreguntaProps {
  key?: number;
  numero: number;
  item: Item;
  ot: OT;
  ots: OT[];
  userName: string;
  ocupada: boolean;
  bloqueada: boolean;
  onToggle: (campo: 'completado' | 'noAplica' | 'hallazgo') => void;
  onValor: (v: string) => void;
  onObservacion: (t: string) => void;
  onFoto: (f: File | undefined) => void;
  onCrearSeguimiento: (ot: OT) => void;
}

function Pregunta({ numero, item, ot, ots, userName, ocupada, bloqueada, onToggle, onValor, onObservacion, onFoto, onCrearSeguimiento }: PreguntaProps) {
  // El código de la plantilla va aparte, en pequeño; la pregunta, grande
  const m = /^\[([^\]]+)\]\s*(.*)$/.exec(item.item || '');
  const codigo = m ? m[1] : '';
  const pregunta: string = m ? m[2] : item.item;
  const fotos: { fileId: string; url: string }[] = item.fotos || [];

  const [pideObs, setPideObs] = useState(false);
  const [pideFoto, setPideFoto] = useState(false);

  const admiteFoto = Boolean(item.evidenciaRequerida || item.templateId);
  const verFoto = admiteFoto && (item.evidenciaRequerida || item.hallazgo || fotos.length > 0 || pideFoto);
  const verObs = pideObs || Boolean(item.observacion) || item.hallazgo || item.noAplica;
  const respondida = item.completado || item.noAplica;
  const fotoFaltante = item.evidenciaRequerida && !fotos.length;

  const toggle = (activo: boolean, tono: string) =>
    `min-h-11 px-2 inline-flex items-center justify-center gap-1.5 rounded-[var(--radius-control)] border text-sm font-semibold transition-colors ${
      activo ? tono : 'border-line bg-surface text-ink hover:border-ink-muted'
    }`;

  return (
    <li className="space-y-3 py-5">
      <div className="flex gap-3">
        <span
          className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
            respondida ? 'bg-ok/15 text-ok' : 'bg-surface-raised text-ink-muted'
          }`}
          aria-hidden="true"
        >
          {respondida ? <Check className="h-4 w-4" /> : numero}
        </span>
        <div className="min-w-0 flex-1">
          {codigo && <div className="font-mono text-xs text-ink-muted">{codigo}</div>}
          <p className="text-lg font-semibold leading-snug text-ink text-pretty">{pregunta}</p>
        </div>
      </div>

      {/* Preguntas de plantilla con valor numérico o texto */}
      {(item.tipo === 'numero' || item.tipo === 'texto') && (
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <input
              type="text"
              inputMode={item.tipo === 'numero' ? 'decimal' : 'text'}
              aria-label={`Valor de: ${pregunta}`}
              placeholder={item.tipo === 'numero' ? `Valor${item.min !== undefined || item.max !== undefined ? ` (${item.min ?? '–'} a ${item.max ?? '–'})` : ''}` : 'Respuesta'}
              value={item.valor ?? ''}
              onChange={(e) => onValor(e.target.value)}
              className={`${campoClass} flex-1 ${item.fueraDeRango ? 'border-warn' : ''}`}
            />
            {item.unidad && <span className="shrink-0 text-sm text-ink-muted">{item.unidad}</span>}
          </div>
          {item.fueraDeRango && <p className="text-sm font-semibold text-warn">Fuera de rango</p>}
        </div>
      )}

      <div className="grid grid-cols-3 gap-2" role="group" aria-label={`Estado de: ${pregunta}`}>
        <button type="button" aria-pressed={Boolean(item.completado)} onClick={() => onToggle('completado')} className={toggle(Boolean(item.completado), 'border-ok bg-ok/15 text-ok')}>
          {item.completado && <Check className="h-4 w-4" aria-hidden="true" />}Hecho
        </button>
        <button type="button" aria-pressed={Boolean(item.noAplica)} onClick={() => onToggle('noAplica')} className={toggle(Boolean(item.noAplica), 'border-ink-muted bg-surface-raised text-ink')}>
          {item.noAplica && <Check className="h-4 w-4" aria-hidden="true" />}No aplica
        </button>
        <button type="button" aria-pressed={Boolean(item.hallazgo)} onClick={() => onToggle('hallazgo')} className={toggle(Boolean(item.hallazgo), 'border-warn bg-warn/15 text-warn')}>
          {item.hallazgo && <AlertTriangle className="h-4 w-4" aria-hidden="true" />}Hallazgo
        </button>
      </div>

      {/* Foto por pregunta (se guarda en el teléfono si no hay señal) */}
      {verFoto && (
        <div className="flex flex-wrap items-center gap-2">
          {fotos.map(f => (
            photoSrc(f.url)
              ? <img key={f.fileId} src={photoSrc(f.url)} alt="Foto de la pregunta" className={`h-14 w-14 rounded-[var(--radius-control)] object-cover ${isPendingPhoto(f.url) ? 'opacity-70 ring-2 ring-warn' : ''}`} />
              : <span key={f.fileId} className="text-xs text-warn">Foto pendiente</span>
          ))}
          <label
            className={`relative min-h-11 inline-flex items-center gap-2 rounded-[var(--radius-control)] border px-4 text-sm font-semibold focus-within:ring-2 focus-within:ring-warn ${
              fotoFaltante ? 'border-warn bg-warn/10 text-warn' : 'border-line bg-surface text-ink'
            } ${bloqueada ? 'opacity-60' : 'cursor-pointer'}`}
          >
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              aria-label={`Foto para: ${pregunta}`}
              disabled={bloqueada}
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; onFoto(f); }}
            />
            <Camera className="h-4 w-4" aria-hidden="true" />
            {ocupada ? 'Guardando…' : item.evidenciaRequerida ? 'Foto requerida' : fotos.length ? 'Otra foto' : 'Agregar foto'}
          </label>
        </div>
      )}

      {verObs && (
        <input
          type="text"
          aria-label={`Observación de: ${pregunta}`}
          placeholder={item.hallazgo ? 'Describe el hallazgo' : item.noAplica ? '¿Por qué no aplica? (opcional)' : 'Observación'}
          value={item.observacion || ''}
          onChange={(e) => onObservacion(e.target.value)}
          className={campoClass}
          autoFocus={pideObs && !item.observacion}
        />
      )}

      {/* Accesos discretos para lo opcional */}
      {(!verObs || (admiteFoto && !verFoto)) && (
        <div className="flex flex-wrap gap-2">
          {admiteFoto && !verFoto && (
            <Button variant="ghost" icon={<Camera />} onClick={() => setPideFoto(true)}>Foto</Button>
          )}
          {!verObs && (
            <Button variant="ghost" icon={<MessageSquare />} onClick={() => setPideObs(true)}>Observación</Button>
          )}
        </div>
      )}

      {/* 17B: correctivo de seguimiento desde el hallazgo */}
      {item.hallazgo && (
        <HallazgoSeguimiento
          origin={ot}
          pregunta={item.item}
          observacion={item.observacion}
          fotos={item.fotos}
          ots={ots}
          userName={userName}
          onCreate={onCrearSeguimiento}
        />
      )}
    </li>
  );
}
