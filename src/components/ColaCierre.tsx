/**
 * MÓDULO 17G — Bandeja "Por revisar" (antes "Cola de cierre").
 *
 * OTs terminadas en terreno sin completar: "Por revisar" (revisión del supervisor) y "Revisión QA"
 * (problema más complejo que reportó el técnico, con su motivo). Muestra los días desde que terminó
 * en terreno (meta: 3 días) y lo que falta para completarla. Quien revisa selecciona varias y las
 * completa de una vez, o devuelve a terreno con motivo; cada OT pasa por la máquina de estados y el
 * servidor la revalida. Misma tabla que la lista de OTs, con casillas de selección.
 */
import React, { useMemo, useState } from 'react';
import { CheckCircle2, Undo2 } from 'lucide-react';
import type { OT, Planta, RoleType } from '../types';
import { colaDeRevision, resumirCola, completarOT, devolverATerreno, puedeRevisar, ETAPAS_REVISION, META_CIERRE_DIAS, type FilaRevision } from '../domain/cierre';
import { supervisorDe } from '../domain/asignacion';
import { localIsoDate } from '../domain/cmms';
import Button from './ui/Button';
import DataGrid, { aplicarGrid, type GridColumn, type GridFilters, type GridSort } from './ui/DataGrid';
import StatusBadge, { Badge } from './ui/StatusBadge';
import { inputClass } from './ui/FormSection';
import { Kpi } from './TableroPlazos';
import { notify } from './Toaster';

interface Props {
  ots: OT[];
  plantas?: Planta[];
  userRole: string;
  activeUserName: string;
  escalaciones?: { otVinculada?: string; criticidad: string; estado: string }[];
  onUpdate: (ots: OT[]) => void;
  onAbrir?: (codigo: string) => void;
}

export default function ColaCierre({ ots, plantas = [], userRole, activeUserName, escalaciones = [], onUpdate, onAbrir }: Props) {
  const rol = userRole as RoleType;
  const hoy = localIsoDate();
  const [seleccion, setSeleccion] = useState<Set<string>>(new Set());
  const [comentario, setComentario] = useState('');
  const [filtros, setFiltros] = useState<GridFilters>({});
  const [orden, setOrden] = useState<GridSort | null>({ col: 'dias', dir: 'desc' });

  const filas = useMemo(() => colaDeRevision(ots, hoy, escalaciones), [ots, hoy, escalaciones]);
  const resumen = resumirCola(filas);
  const sinFecha = filas.filter(f => !f.ejecutada).length;
  const revisable = (f: FilaRevision) => puedeRevisar(f.etapa, rol);
  // Completar exige además que no falte nada (checklist, fotos, HSE, falla…)
  const completable = (f: FilaRevision) => revisable(f) && f.bloqueos.length === 0;

  const columnas: GridColumn<FilaRevision>[] = [
    { id: 'codigo', header: 'OT', value: f => f.ot.codigo, mono: true, width: '9rem', canHide: false },
    { id: 'planta', header: 'Planta', value: f => f.ot.plantaNombre, filter: 'select', width: '8.5rem' },
    { id: 'supervisor', header: 'Supervisor', value: f => supervisorDe(f.ot, plantas) || 'Sin supervisor', filter: 'select', width: '9rem' },
    { id: 'tipo', header: 'Tipo', value: f => f.ot.tipo, filter: 'select', width: '7.5rem' },
    { id: 'estado', header: 'Estado', value: f => f.ot.estado, filter: 'select', width: '10.5rem', render: f => <StatusBadge estado={f.ot.estado} /> },
    {
      id: 'etapa', header: 'Etapa', value: f => ETAPAS_REVISION[f.etapa], filter: 'select', width: '12rem',
      render: f => f.etapa === 'QA'
        ? <span className="block"><span className="font-medium text-danger">{ETAPAS_REVISION.QA}</span>{f.ot.motivoQA && <span className="block text-xs text-ink-muted" title={f.ot.motivoQA}>{f.ot.motivoQA}</span>}</span>
        : <span>{ETAPAS_REVISION.Supervisor}</span>,
    },
    { id: 'ejecuto', header: 'Ejecutó', value: f => f.ot.responsable || '', width: '8.5rem' },
    {
      id: 'dias', header: 'Desde que terminó', value: f => (f.ejecutada ? (f.dias === 0 ? 'Hoy' : `${f.dias} días`) : 'Sin fecha'),
      sortValue: f => (f.ejecutada ? f.dias : -1), filter: false, width: '8.5rem',
      render: f => f.ejecutada
        ? <Badge tono={f.dias > META_CIERRE_DIAS * 2 ? 'danger' : f.dias > META_CIERRE_DIAS ? 'warn' : 'neutral'}>{f.dias === 0 ? 'Terminó hoy' : `${f.dias} día${f.dias === 1 ? '' : 's'}`}</Badge>
        : <span className="text-ink-muted" title="Sin fecha de término registrada">Sin fecha</span>,
    },
    {
      id: 'bloqueos', header: 'Para completar falta', value: f => f.bloqueos.join(' '),
      render: f => (f.bloqueos.length ? <span className="text-warn">{f.bloqueos.join(' ')}</span> : <span className="text-ok">Nada</span>),
    },
  ];

  const visibles = useMemo(() => aplicarGrid(filas, columnas, filtros, orden), [filas, filtros, orden, plantas]); // eslint-disable-line react-hooks/exhaustive-deps
  const revisables = visibles.filter(revisable);
  const completables = visibles.filter(completable);
  const elegidas = revisables.filter(f => seleccion.has(f.ot.codigo));
  const elegidasCompletables = elegidas.filter(completable);

  const aplicar = (accion: 'completar' | 'devolver') => {
    if (accion === 'devolver' && comentario.trim().length < 5) {
      notify('Escribe el motivo para devolver a terreno (al menos 5 caracteres).');
      return;
    }
    let lista = ots;
    const errores: string[] = [];
    let ok = 0;
    const objetivo = accion === 'completar' ? elegidasCompletables : elegidas;
    for (const f of objetivo) {
      const ctx = { usuario: activeUserName, rol, escalaciones, comentario };
      const r = accion === 'completar' ? completarOT(f.ot, ctx) : devolverATerreno(f.ot, comentario, ctx);
      if (r.ok === false) { errores.push(`${f.ot.codigo}: ${r.error}`); continue; }
      lista = lista.map(o => (o.codigo === r.ot.codigo ? r.ot : o));
      ok++;
    }
    if (ok) onUpdate(lista);
    setSeleccion(new Set());
    setComentario('');
    const hecho = accion === 'completar' ? 'Se completaron' : 'Se devolvieron a terreno';
    notify(errores.length ? `${hecho} ${ok} OT(s). No se pudo: ${errores.join(' · ')}` : `${hecho} ${ok} OT(s).`);
  };

  return (
    <section aria-label="OTs por revisar" className="space-y-5">
      <p className="text-sm text-ink-muted">
        OTs terminadas en terreno que esperan revisión. El supervisor las deja «Completada»; las de «Revisión QA» las puede resolver supervisión, coordinación o el analista O&amp;M. Meta: completar en {META_CIERRE_DIAS} días o menos.
      </p>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Kpi titulo="Por revisar" valor={String(resumen.total)} detalle={`${resumen.qa} en Revisión QA${sinFecha ? ` · ${sinFecha} sin fecha de término` : ''}`} tono="info" />
        <Kpi titulo={`Más de ${META_CIERRE_DIAS} días`} valor={String(resumen.sobreMeta)} detalle="Fuera de la meta" tono={resumen.sobreMeta ? 'danger' : 'ok'} />
        <Kpi titulo="Espera promedio" valor={resumen.promedioDias == null ? '—' : `${resumen.promedioDias} d`} detalle="Desde el término en terreno" tono="warn" />
      </div>

      {revisables.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-3">
          <label className="inline-flex min-h-10 items-center gap-2 text-sm text-ink">
            <input type="checkbox" className="h-5 w-5 accent-[var(--color-accent-strong)]"
              checked={completables.length > 0 && elegidas.length === completables.length && elegidas.every(completable)}
              disabled={completables.length === 0}
              onChange={e => setSeleccion(e.target.checked ? new Set(completables.map(f => f.ot.codigo)) : new Set())} />
            Seleccionar las que puedo completar ({completables.length})
          </label>
          <label className="min-w-56 flex-1">
            <span className="sr-only">Comentario (obligatorio para devolver)</span>
            <input className={inputClass} value={comentario} onChange={e => setComentario(e.target.value)} placeholder="Comentario (obligatorio para devolver a terreno)" />
          </label>
          <Button variant="primary" icon={<CheckCircle2 />} disabled={elegidasCompletables.length === 0} onClick={() => aplicar('completar')}>
            Completar {elegidasCompletables.length || ''}
          </Button>
          <Button variant="secondary" icon={<Undo2 />} disabled={elegidas.length === 0} onClick={() => aplicar('devolver')}>
            Devolver a terreno {elegidas.length || ''}
          </Button>
        </div>
      )}

      <DataGrid
        rows={filas}
        columns={columnas}
        rowKey={f => f.ot.codigo}
        caption="OTs terminadas en terreno esperando revisión"
        filtros={filtros}
        onFiltros={f => { setFiltros(f); setSeleccion(new Set()); }}
        orden={orden}
        onOrden={setOrden}
        seleccion={seleccion}
        onSeleccion={setSeleccion}
        seleccionable={revisable}
        onRowClick={onAbrir ? f => onAbrir(f.ot.codigo) : undefined}
        rowLabel={f => `OT ${f.ot.codigo}`}
        rowTone={f => (f.dias > META_CIERRE_DIAS * 2 ? 'danger' : f.dias > META_CIERRE_DIAS ? 'warn' : undefined)}
        vacio="No hay OTs terminadas esperando revisión."
        minWidth="1040px"
      />
    </section>
  );
}
