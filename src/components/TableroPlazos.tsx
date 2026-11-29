/**
 * MÓDULO 17B — Tablero de plazos.
 *
 * Cumplimiento a tiempo, OTs vencidas y por vencer, por planta o por cliente. En los preventivos
 * el plazo es la fecha objetivo del contrato más su margen; en el resto, la fecha límite de la OT.
 * Las OTs vencidas y por vencer se ven en la misma tabla que la lista de OTs.
 */
import React, { useMemo, useState } from 'react';
import type { OT, Planta } from '../types';
import { plazosDe, resumir, agrupar, ETIQUETA_PLAZO, type FilaPlazo } from '../domain/plazos';
import { localIsoDate } from '../domain/cmms';
import DataGrid, { type GridColumn } from './ui/DataGrid';
import StatusBadge, { type Tono } from './ui/StatusBadge';
import { selectClass } from './ui/FormSection';
import { PlazoCelda, textoPlazo, fechaCorta } from './TablaOTs';

interface Props {
  ots: OT[];
  plantas: Planta[];
  onAbrir?: (codigo: string) => void;
}

const TONO_TEXTO: Record<Tono, string> = {
  neutral: 'text-ink-muted', ok: 'text-ok', warn: 'text-warn', danger: 'text-danger', info: 'text-info', accent: 'text-accent',
};

/** Indicador numérico de las bandejas (mismo estilo en Cola de cierre y Plazos). */
export function Kpi({ titulo, valor, detalle, tono }: { titulo: string; valor: string; detalle: string; tono: Tono }) {
  return (
    <div className="space-y-1 rounded-[var(--radius-card)] border border-line bg-surface p-4">
      <div className={`text-sm font-semibold ${TONO_TEXTO[tono]}`}>{titulo}</div>
      <div className="font-display text-3xl font-semibold text-ink tabular-nums">{valor}</div>
      <div className="text-xs text-ink-muted">{detalle}</div>
    </div>
  );
}

export default function TableroPlazos({ ots, plantas, onAbrir }: Props) {
  const hoy = localIsoDate();
  const [tipo, setTipo] = useState<'todas' | 'Preventiva' | 'otras'>('todas');
  const [por, setPor] = useState<'planta' | 'cliente'>('planta');

  const filas = useMemo(() => plazosDe(ots, plantas, hoy).filter(f =>
    tipo === 'todas' || (tipo === 'Preventiva' ? f.ot.tipo === 'Preventiva' : f.ot.tipo !== 'Preventiva')), [ots, plantas, hoy, tipo]);
  const resumen = resumir(filas);
  const grupos = agrupar(filas, por);
  const clave = (f: FilaPlazo) => (f.plazo.estado === 'vencida' ? -f.plazo.atraso : f.plazo.faltan);
  const atrasadas = filas.filter(f => f.plazo.estado === 'vencida' || f.plazo.estado === 'por_vencer').sort((a, b) => clave(a) - clave(b));

  const columnas: GridColumn<FilaPlazo>[] = [
    { id: 'codigo', header: 'OT', value: f => f.ot.codigo, mono: true, width: '9rem', canHide: false },
    { id: 'planta', header: 'Planta', value: f => f.ot.plantaNombre, filter: 'select', width: '8.5rem' },
    { id: 'cliente', header: 'Cliente', value: f => f.cliente, filter: 'select', width: '8.5rem' },
    { id: 'tipo', header: 'Tipo', value: f => f.ot.tipo, filter: 'select', width: '7.5rem' },
    { id: 'estado', header: 'Estado', value: f => f.ot.estado, filter: 'select', width: '11.5rem', render: f => <StatusBadge estado={f.ot.estado} /> },
    {
      id: 'responsable', header: 'Responsable', value: f => f.ot.responsable || '', width: '8.5rem',
      render: f => (f.ot.responsable ? <>{f.ot.responsable}</> : <span className="text-ink-muted">Sin técnico</span>),
    },
    { id: 'objetivo', header: 'Objetivo', value: f => fechaCorta(f.ot.fechaObjetivo), sortValue: f => f.ot.fechaObjetivo || '', mono: true, width: '6.5rem' },
    { id: 'limite', header: 'Límite', value: f => fechaCorta(f.plazo.limite), sortValue: f => f.plazo.limite || '', mono: true, width: '6.5rem' },
    {
      id: 'plazo', header: 'Plazo', value: f => textoPlazo(f.plazo), filter: 'select', filterValue: f => ETIQUETA_PLAZO[f.plazo.estado],
      options: ['Vencida', 'Por vencer'], width: '8.5rem', render: f => <PlazoCelda plazo={f.plazo} />,
      sortValue: f => (f.plazo.estado === 'vencida' ? -f.plazo.atraso : f.plazo.faltan),
    },
  ];

  return (
    <section aria-label="Plazos de las OTs" className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="text-sm text-ink-muted">Preventivos: fecha objetivo del contrato más su margen. Otras OTs: su fecha límite.</p>
        <div className="flex flex-wrap gap-2">
          <label><span className="sr-only">Tipo de OT</span>
            <select className={selectClass} value={tipo} onChange={e => setTipo(e.target.value as typeof tipo)}>
              <option value="todas">Todas las OTs</option>
              <option value="Preventiva">Solo preventivas</option>
              <option value="otras">Correctivas y otras</option>
            </select>
          </label>
          <label><span className="sr-only">Agrupar por</span>
            <select className={selectClass} value={por} onChange={e => setPor(e.target.value as typeof por)}>
              <option value="planta">Por planta</option>
              <option value="cliente">Por cliente</option>
            </select>
          </label>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi titulo="Vencidas" valor={String(resumen.vencidas)} detalle="Activas con el plazo pasado" tono="danger" />
        <Kpi titulo="Por vencer" valor={String(resumen.porVencer)} detalle="Vencen en 3 días o menos" tono="warn" />
        <Kpi titulo="Cumplimiento a tiempo" valor={resumen.cumplimiento == null ? '—' : `${resumen.cumplimiento} %`}
          detalle={`${resumen.cumplidas} de ${resumen.cumplidas + resumen.cumplidasConAtraso} ejecutadas dentro del plazo`} tono="ok" />
        <Kpi titulo="A tiempo" valor={String(resumen.aTiempo)} detalle="Activas con margen" tono="info" />
      </div>

      <div className="overflow-x-auto rounded-[var(--radius-card)] border border-line bg-surface">
        <table className="w-full text-sm">
          <caption className="sr-only">Plazos agrupados por {por}</caption>
          <thead className="bg-surface-raised text-left">
            <tr className="border-b border-line">
              <th scope="col" className="px-3 py-2 text-xs font-semibold text-ink-muted">{por === 'planta' ? 'Planta' : 'Cliente'}</th>
              <th scope="col" className="px-3 py-2 text-right text-xs font-semibold text-ink-muted">Vencidas</th>
              <th scope="col" className="px-3 py-2 text-right text-xs font-semibold text-ink-muted">Por vencer</th>
              <th scope="col" className="px-3 py-2 text-right text-xs font-semibold text-ink-muted">A tiempo</th>
              <th scope="col" className="px-3 py-2 text-right text-xs font-semibold text-ink-muted">Cumplimiento</th>
            </tr>
          </thead>
          <tbody>
            {grupos.map(g => (
              <tr key={g.nombre} className="h-10 border-b border-line last:border-b-0">
                <th scope="row" className="px-3 text-left font-medium text-ink">{g.nombre}</th>
                <td className={`px-3 text-right tabular-nums ${g.resumen.vencidas ? 'font-semibold text-danger' : 'text-ink-muted'}`}>{g.resumen.vencidas}</td>
                <td className={`px-3 text-right tabular-nums ${g.resumen.porVencer ? 'font-semibold text-warn' : 'text-ink-muted'}`}>{g.resumen.porVencer}</td>
                <td className="px-3 text-right tabular-nums text-ink">{g.resumen.aTiempo}</td>
                <td className="px-3 text-right tabular-nums text-ink">{g.resumen.cumplimiento == null ? '—' : `${g.resumen.cumplimiento} %`}</td>
              </tr>
            ))}
            {grupos.length === 0 && (
              <tr><td colSpan={5} className="px-3 py-8 text-center text-ink-muted">No hay OTs con plazo para este filtro.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="space-y-2">
        <h3 className="text-base font-semibold text-ink">Vencidas y por vencer ({atrasadas.length})</h3>
        <DataGrid
          rows={atrasadas}
          columns={columnas}
          rowKey={f => f.ot.codigo}
          caption="OTs vencidas y por vencer"
          onRowClick={onAbrir ? f => onAbrir(f.ot.codigo) : undefined}
          rowLabel={f => `Abrir OT ${f.ot.codigo}`}
          rowTone={f => (f.plazo.estado === 'vencida' ? 'danger' : 'warn')}
          vacio="No hay OTs vencidas ni por vencer."
          minWidth="960px"
        />
      </div>
    </section>
  );
}
