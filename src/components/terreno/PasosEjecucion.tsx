/**
 * Pasos Entrada, AST, Recursos y Cierre de la OT en terreno.
 * Cada paso tiene una sola acción principal, en la barra fija de abajo.
 * Solo presentación: la lógica (transiciones, guardado, inventario) vive en VistaTerreno.
 */
import React from 'react';
import { ChevronRight, Check, X, AlertTriangle, Plus, Trash2, CornerDownRight, ShieldCheck } from 'lucide-react';
import type { OT, OMInventoryItem } from '../../types';
import Button from '../ui/Button';
import { TituloPaso, BarraAccion, Campo, Seccion, Plegable, campoClass, areaClass } from './ui';

/* ---------------------------------------------------------------- Entrada */

export function PasoEntrada(props: {
  ot: OT; paso: number; totalPasos: number;
  hora: string; onHora: (v: string) => void;
  observacion: string; onObservacion: (v: string) => void;
  onConfirmar: () => void;
}) {
  const { ot, paso, totalPasos, hora, onHora, observacion, onObservacion, onConfirmar } = props;
  return (
    <div className="space-y-6">
      <TituloPaso paso={paso} total={totalPasos} titulo="Llegada a planta" descripcion="Confirma tu llegada para comenzar el trabajo." />
      {ot.llegadaConfirmada && (
        <p className="flex items-center gap-2 rounded-[var(--radius-control)] bg-ok/10 px-3 py-2.5 text-sm font-medium text-ok">
          <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
          Llegada registrada{ot.horaLlegadaSimulada ? ` a las ${ot.horaLlegadaSimulada}` : ''}.
        </p>
      )}
      <Seccion>
        <Campo label="Hora de llegada">
          <input type="text" value={hora} onChange={(e) => onHora(e.target.value)} className={campoClass} />
        </Campo>
        <Campo label="Observación de llegada">
          <textarea
            rows={2}
            value={observacion}
            onChange={(e) => onObservacion(e.target.value)}
            placeholder="Demoras en portería, clima, acceso…"
            className={areaClass}
          />
        </Campo>
      </Seccion>
      <BarraAccion>
        <Button variant="primary" fullWidth onClick={onConfirmar}>
          Confirmar llegada e iniciar <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </BarraAccion>
    </div>
  );
}

/* ---------------------------------------------------------------- AST */

/** Valor guardado en la OT (no cambia) y texto que ve el técnico. */
export const RIESGOS_TERRENO: { valor: string; label: string }[] = [
  { valor: 'Riesgo Eléctrico', label: 'Riesgo eléctrico' },
  { valor: 'Trabajo en Altura', label: 'Trabajo en altura' },
  { valor: 'Hotspots / Calor', label: 'Puntos calientes' },
  { valor: 'Caída de Objeto', label: 'Caída de objetos' },
];

export function PasoAST(props: {
  paso: number; totalPasos: number;
  firmado: boolean; onFirmado: (v: boolean) => void;
  riesgos: string[]; onRiesgos: (v: string[]) => void;
  permiso: string; onPermiso: (v: string) => void;
  firma: string; onFirma: (v: string) => void;
  onRegistrar: () => void;
}) {
  const { paso, totalPasos, firmado, onFirmado, riesgos, onRiesgos, permiso, onPermiso, firma, onFirma, onRegistrar } = props;
  return (
    <div className="space-y-6">
      <TituloPaso paso={paso} total={totalPasos} titulo="Análisis seguro de trabajo" descripcion="Revisa los riesgos y firma antes de empezar." />

      <label className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-[var(--radius-card)] border p-4 ${firmado ? 'border-ok bg-ok/10' : 'border-line bg-surface'}`}>
        <input
          type="checkbox"
          checked={firmado}
          onChange={(e) => onFirmado(e.target.checked)}
          className="mt-0.5 h-6 w-6 shrink-0 accent-[var(--color-accent-strong)]"
        />
        <span>
          <span className="block text-base font-semibold text-ink">Declaro el AST firmado</span>
          <span className="mt-0.5 block text-sm text-ink-muted">Analicé los riesgos eléctricos y mecánicos del lugar.</span>
        </span>
      </label>

      <Seccion titulo="Riesgos detectados">
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Riesgos detectados">
          {RIESGOS_TERRENO.map(({ valor, label }) => {
            const activo = riesgos.includes(valor);
            return (
              <button
                key={valor}
                type="button"
                aria-pressed={activo}
                onClick={() => onRiesgos(activo ? riesgos.filter(x => x !== valor) : [...riesgos, valor])}
                className={`min-h-11 rounded-[var(--radius-control)] border px-3 text-left text-sm font-semibold transition-colors ${
                  activo ? 'border-danger bg-danger/10 text-danger' : 'border-line bg-surface text-ink'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </Seccion>

      <Seccion>
        <Campo label="Número de permiso de trabajo" hint="Si la OT tiene un permiso, escribe su número.">
          <input type="text" placeholder="Ej.: PT-CANT-2026-089" value={permiso} onChange={(e) => onPermiso(e.target.value)} className={campoClass} />
        </Campo>
        <Campo label="Tu firma (nombre completo)">
          <input type="text" placeholder="Escribe tu nombre completo" value={firma} onChange={(e) => onFirma(e.target.value)} className={campoClass} autoComplete="name" />
        </Campo>
      </Seccion>

      <BarraAccion>
        <Button variant="primary" fullWidth onClick={onRegistrar} icon={<ShieldCheck />}>
          Registrar seguridad
        </Button>
      </BarraAccion>
    </div>
  );
}

/* ---------------------------------------------------------------- Recursos */

export function PasoRecursos(props: {
  ot: OT; paso: number; totalPasos: number;
  /** Horas por técnico, codificación de falla y motivo de espera (OTMaintenanceFields). */
  mantenimiento: React.ReactNode;
  hh: number; onHh: (v: number) => void;
  diagnostico: string; onDiagnostico: (v: string) => void;
  accion: string; onAccion: (v: string) => void;
  repuestosUsados: { codigo: string; nombre: string; cantidad: number }[];
  inventario: OMInventoryItem[];
  repuestoId: string; onRepuestoId: (v: string) => void;
  cantidad: number; onCantidad: (v: number) => void;
  onAgregarRepuesto: () => void;
  onQuitarRepuesto: (codigo: string, cantidad: number) => void;
  onGuardar: () => void;
}) {
  const p = props;
  return (
    <div className="space-y-6">
      <TituloPaso paso={p.paso} total={p.totalPasos} titulo="Recursos y diagnóstico" descripcion="Registra tus horas, lo que encontraste y lo que hiciste." />

      {p.mantenimiento}

      <Seccion titulo="Diagnóstico">
        <Campo label="¿Qué encontraste?">
          <textarea rows={3} value={p.diagnostico} onChange={(e) => p.onDiagnostico(e.target.value)} placeholder="Estado del equipo o falla encontrada" className={areaClass} />
        </Campo>
        <Campo label="¿Qué hiciste?">
          <textarea rows={3} value={p.accion} onChange={(e) => p.onAccion(e.target.value)} placeholder="Trabajo realizado" className={areaClass} />
        </Campo>
        <Campo label="Horas trabajadas hoy" hint={`Estimadas para esta OT: ${p.ot.hhEstimadas || 2} HH`}>
          <input
            type="number"
            min="1"
            inputMode="decimal"
            value={p.hh}
            onChange={(e) => p.onHh(Math.max(1, parseInt(e.target.value) || 0))}
            className={`${campoClass} max-w-[10rem]`}
          />
        </Campo>
      </Seccion>

      <Plegable titulo="Repuestos usados" resumen={p.repuestosUsados.length ? `(${p.repuestosUsados.length})` : undefined} abierto={p.repuestosUsados.length > 0}>
        {p.repuestosUsados.length > 0 && (
          <ul className="divide-y divide-line">
            {p.repuestosUsados.map(s => (
              <li key={s.codigo} className="flex items-center gap-2 py-1">
                <span className="min-w-0 flex-1 text-sm text-ink">
                  <span className="block truncate font-semibold">{s.nombre}</span>
                  <span className="font-mono text-xs text-ink-muted">{s.codigo}</span>
                  <span className="text-xs text-ink-muted"> · {s.cantidad} u.</span>
                </span>
                <button
                  type="button"
                  onClick={() => p.onQuitarRepuesto(s.codigo, s.cantidad)}
                  aria-label={`Quitar ${s.nombre}`}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-ink-muted hover:bg-danger/10 hover:text-danger"
                >
                  <Trash2 className="h-5 w-5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <Campo label="Repuesto de esta planta">
          <select value={p.repuestoId} onChange={(e) => p.onRepuestoId(e.target.value)} className={campoClass}>
            <option value="">Elegir repuesto…</option>
            {p.inventario.map(item => (
              <option key={item.codigo} value={item.codigo}>
                {item.descripcion} ({item.stockActual} disp.)
              </option>
            ))}
          </select>
        </Campo>
        <div className="flex items-end gap-2">
          <Campo label="Cantidad">
            <input
              type="number"
              min="1"
              inputMode="numeric"
              value={p.cantidad}
              onChange={(e) => p.onCantidad(Math.max(1, parseInt(e.target.value) || 1))}
              className={`${campoClass} w-24 text-center`}
            />
          </Campo>
          <Button variant="secondary" icon={<Plus />} onClick={p.onAgregarRepuesto} disabled={!p.repuestoId} className="flex-1">
            Agregar repuesto
          </Button>
        </div>
      </Plegable>

      <BarraAccion>
        <Button variant="primary" fullWidth onClick={p.onGuardar}>
          Guardar recursos <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </BarraAccion>
    </div>
  );
}

/* ---------------------------------------------------------------- Cierre */

export function PasoCierre(props: {
  ot: OT; paso: number; totalPasos: number;
  requisitos: { texto: string; ok: boolean }[];
  comentario: string; onComentario: (v: string) => void;
  /** 17G: terminar hacia "Por revisar" (revisión del supervisor) o "Revisión QA" (con comentario). */
  onTerminar: (destino: 'Por revisar' | 'Revisión QA') => void;
  onBloqueo: () => void;
}) {
  const { ot, paso, totalPasos, requisitos, comentario, onComentario, onTerminar, onBloqueo } = props;
  const devuelta = ot.estado === 'Devuelta a ejecución';
  const pendientes = requisitos.filter(r => !r.ok).length;
  return (
    <div className="space-y-6">
      <TituloPaso
        paso={paso}
        total={totalPasos}
        titulo={devuelta ? 'Reenviar a revisión' : 'Terminar la OT'}
        descripcion={devuelta ? 'Corrige lo pedido y vuelve a enviar.' : 'Revisa que todo esté listo y elige cómo terminar.'}
      />

      {requisitos.length > 0 && (
        <Seccion titulo={pendientes ? `Falta${pendientes === 1 ? '' : 'n'} ${pendientes}` : 'Todo listo'}>
          <ul className="space-y-2">
            {requisitos.map(r => (
              <li key={r.texto} className="flex items-center gap-2.5 text-base">
                {r.ok
                  ? <Check className="h-5 w-5 shrink-0 text-ok" aria-hidden="true" />
                  : <X className="h-5 w-5 shrink-0 text-danger" aria-hidden="true" />}
                <span className={r.ok ? 'text-ink' : 'text-danger font-medium'}>{r.texto}</span>
                <span className="sr-only">{r.ok ? '(listo)' : '(pendiente)'}</span>
              </li>
            ))}
          </ul>
        </Seccion>
      )}

      <Campo label={devuelta ? 'Qué corregiste' : 'Comentario (obligatorio si pides revisión QA)'}>
        <textarea rows={3} value={comentario} onChange={(e) => onComentario(e.target.value)} className={areaClass}
          placeholder="Qué hiciste o qué problema encontraste" />
      </Campo>

      <Plegable titulo="¿No puedes seguir ahora?">
        <p className="text-sm text-ink-muted">Si falta un repuesto, no hay acceso o el clima no deja trabajar, pausa la OT con su motivo. Una condición insegura además se avisa a jefatura.</p>
        <Button variant="danger" fullWidth onClick={onBloqueo} icon={<AlertTriangle />}>
          Pausar la OT
        </Button>
      </Plegable>

      <BarraAccion>
        <div className="w-full space-y-2">
          <Button variant="primary" fullWidth onClick={() => onTerminar('Por revisar')} icon={devuelta ? <CornerDownRight /> : <Check />}>
            Terminar: enviar a revisión del supervisor
          </Button>
          <Button variant="secondary" fullWidth onClick={() => onTerminar('Revisión QA')} icon={<AlertTriangle />}>
            Terminar: requiere revisión QA
          </Button>
        </div>
      </BarraAccion>
    </div>
  );
}
