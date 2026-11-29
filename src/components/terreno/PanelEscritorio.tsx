/**
 * Columna derecha de Vista Terreno en el PC (no se muestra en el teléfono):
 * resumen del trabajo de terreno y la actividad reciente registrada desde los teléfonos.
 */
import React from 'react';
import type { OT } from '../../types';

interface Registro { fecha: string; tipo: string; tono: string; texto: string }

function actividad(ots: OT[]): Registro[] {
  return ots.flatMap(ot => {
    const r: Registro[] = [];
    if (ot.llegadaConfirmada) {
      r.push({ fecha: `${ot.fechaInicio} ${ot.horaLlegadaSimulada || ''}`.trim(), tipo: 'Llegada', tono: 'bg-info/15 text-info', texto: `${ot.responsable} llegó a ${ot.plantaNombre} (${ot.codigo}).` });
    }
    if (ot.astFirmado) {
      r.push({ fecha: `${ot.fechaInicio} ${ot.horaLlegadaSimulada || ''}`.trim(), tipo: 'AST', tono: 'bg-surface-raised text-ink', texto: `AST firmado${ot.firmaEjecutorSimulada ? ` por ${ot.firmaEjecutorSimulada}` : ''} (${ot.codigo}).` });
    }
    if (ot.propuestaCierreTerreno) {
      r.push({ fecha: ot.fechaInicio, tipo: 'Pide cierre', tono: 'bg-warn/15 text-warn', texto: `Se pidió revisar el cierre de ${ot.codigo}.` });
    }
    if (ot.estado === 'Cerrada' && ot.closeSummary) {
      r.push({ fecha: ot.fechaInicio, tipo: 'Cerrada', tono: 'bg-ok/15 text-ok', texto: `${ot.codigo}: ${ot.closeSummary}` });
    }
    if (ot.bloqueada) {
      r.push({ fecha: ot.fechaInicio, tipo: 'Bloqueo', tono: 'bg-danger/15 text-danger', texto: `${ot.codigo} detenida: ${ot.motivoBloqueo || 'sin detalle'}.` });
    }
    return r;
  }).sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
}

export default function PanelEscritorio({ ots }: { ots: OT[] }) {
  const activas = ots.filter(o => o.estado !== 'Cerrada' && o.estado !== 'Cancelada');
  const enTerreno = activas.filter(o => o.estado === 'En terreno' || o.estado === 'En ejecución').length;
  const bloqueadas = activas.filter(o => o.bloqueada || o.estado === 'Bloqueada').length;
  const conFotos = ots.filter(o => o.evidencePack && o.evidencePack.length > 0).length;
  const registros = actividad(ots);

  const dato = (valor: number, label: string, tono = 'text-ink') => (
    <div className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
      <p className={`text-3xl font-semibold tabular-nums ${tono}`}>{valor}</p>
      <p className="mt-1 text-sm text-ink-muted">{label}</p>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {dato(activas.length, 'OTs activas')}
        {dato(enTerreno, 'En terreno ahora', 'text-info')}
        {dato(bloqueadas, 'Bloqueadas', bloqueadas ? 'text-danger' : 'text-ink')}
        {dato(conFotos, 'Con fotos')}
      </div>

      <section className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
        <h2 className="text-base font-semibold text-ink">Actividad de terreno</h2>
        <p className="mt-1 text-sm text-ink-muted">Lo último registrado desde los teléfonos.</p>
        {registros.length === 0 ? (
          <p className="py-8 text-center text-sm text-ink-muted">Aún no hay actividad registrada.</p>
        ) : (
          <ul className="mt-4 max-h-[420px] divide-y divide-line overflow-y-auto">
            {registros.map((r, i) => (
              <li key={i} className="flex items-start gap-3 py-2.5 text-sm">
                <span className="w-28 shrink-0 tabular-nums text-ink-muted">{r.fecha}</span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${r.tono}`}>{r.tipo}</span>
                <span className="text-ink">{r.texto}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
