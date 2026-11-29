/**
 * MÓDULO 17G — Acciones de estado del técnico en terreno.
 * Botones grandes según el estado: "Iniciar trabajo" (Asignada/Programada), "Pausar" (En progreso)
 * y "Reanudar" (Pausada). Terminar se hace en el paso Cierre (Por revisar o Revisión QA).
 */
import React from 'react';
import { Play, Pause, RotateCcw } from 'lucide-react';
import type { OT } from '../../types';
import { enProgreso, esPausada, esPorEjecutar, esTerminadaEnTerreno } from '../../domain/otStateMachine';
import Button from '../ui/Button';
import { EstadoOT } from './ui';

interface Props {
  ot: OT;
  onIniciar: () => void;
  onPausar: () => void;
  onReanudar: () => void;
}

export default function AccionesEstado({ ot, onIniciar, onPausar, onReanudar }: Props) {
  const texto = esPorEjecutar(ot.estado)
    ? 'Aún no empiezas esta OT.'
    : esPausada(ot.estado)
      ? `Pausada${ot.motivoBloqueo ? `: ${ot.motivoBloqueo}` : ot.motivoEsperaCodigo ? ` (${ot.motivoEsperaCodigo})` : ''}.`
      : enProgreso(ot.estado)
        ? 'Trabajo en progreso. Cuando termines, ve al paso Cierre.'
        : esTerminadaEnTerreno(ot.estado)
          ? 'Terminada: espera la revisión.'
          : '';
  return (
    <section aria-label="Estado de la OT" className="space-y-3 rounded-[var(--radius-card)] border border-line bg-surface p-3">
      <div className="flex flex-wrap items-center gap-2 text-sm text-ink">
        <span className="text-ink-muted">Estado:</span>
        <EstadoOT estado={ot.estado} />
        {texto && <span className="text-ink-muted">{texto}</span>}
      </div>
      {esPorEjecutar(ot.estado) && ot.estado !== 'Por asignar' && (
        <Button variant="primary" fullWidth icon={<Play />} onClick={onIniciar}>Iniciar trabajo</Button>
      )}
      {enProgreso(ot.estado) && (
        <Button variant="secondary" fullWidth icon={<Pause />} onClick={onPausar}>Pausar (con motivo)</Button>
      )}
      {esPausada(ot.estado) && (
        <Button variant="primary" fullWidth icon={<RotateCcw />} onClick={onReanudar}>Reanudar: volver a En progreso</Button>
      )}
    </section>
  );
}
