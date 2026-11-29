/**
 * MÓDULO 17B — Cola de cierre.
 *
 * OTs ejecutadas sin cerrar, con días de espera (meta: 3 días), la firma que falta y lo que las
 * bloquea. Quien puede firmar una etapa selecciona varias OTs y las firma de una vez; cada OT
 * pasa por la máquina de estados y el servidor revalida la firma.
 * Misma tabla que la lista de OTs, con casillas de selección.
 */
import React, { useMemo, useState } from 'react';
import { PenLine } from 'lucide-react';
import type { OT, RoleType } from '../types';
import { colaDeCierre, resumirCola, firmarEtapa, puedeFirmar, ETAPAS, META_CIERRE_DIAS, type FilaCierre } from '../domain/cierre';
import { localIsoDate } from '../domain/cmms';
import Button from './ui/Button';
import DataGrid, { aplicarGrid, type GridColumn, type GridFilters, type GridSort } from './ui/DataGrid';
import StatusBadge, { Badge } from './ui/StatusBadge';
import { inputClass } from './ui/FormSection';
import { Kpi } from './TableroPlazos';
import { notify } from './Toaster';

interface Props {
  ots: OT[];
  userRole: string;
  activeUserName: string;
  escalaciones?: { otVinculada?: string; criticidad: string; estado: string }[];
  onUpdate: (ots: OT[]) => void;
  onAbrir?: (codigo: string) => void;
}

const firmaPendiente = (f: FilaCierre) => (f.etapa ? ETAPAS[f.etapa].nombre : 'Revisión HSE o Calidad');

export default function ColaCierre({ ots, userRole, activeUserName, escalaciones = [], onUpdate, onAbrir }: Props) {
  const rol = userRole as RoleType;
  const hoy = localIsoDate();
  const [seleccion, setSeleccion] = useState<Set<string>>(new Set());
  const [comentario, setComentario] = useState('');
  const [filtros, setFiltros] = useState<GridFilters>({});
  const [orden, setOrden] = useState<GridSort | null>({ col: 'dias', dir: 'desc' });

  const filas = useMemo(() => colaDeCierre(ots, hoy, escalaciones), [ots, hoy, escalaciones]);
  const resumen = resumirCola(filas);
  const sinFecha = filas.filter(f => !f.ejecutada).length;
  // Se puede firmar si el rol corresponde a la etapa; la última (cierre) además exige que no haya bloqueos
  const firmable = (f: FilaCierre) => Boolean(f.etapa && puedeFirmar(f.etapa, rol) && (f.etapa !== 'JefeOM' || f.bloqueos.length === 0));

  const columnas: GridColumn<FilaCierre>[] = [
    { id: 'codigo', header: 'OT', value: f => f.ot.codigo, mono: true, width: '9rem', canHide: false },
    { id: 'planta', header: 'Planta', value: f => f.ot.plantaNombre, filter: 'select', width: '8.5rem' },
    { id: 'tipo', header: 'Tipo', value: f => f.ot.tipo, filter: 'select', width: '7.5rem' },
    { id: 'estado', header: 'Estado', value: f => f.ot.estado, filter: 'select', width: '11.5rem', render: f => <StatusBadge estado={f.ot.estado} /> },
    { id: 'firma', header: 'Falta firma', value: firmaPendiente, filter: 'select', width: '8.5rem' },
    { id: 'ejecuto', header: 'Ejecutó', value: f => f.ot.responsable || '', width: '8.5rem' },
    {
      id: 'dias', header: 'Sin cerrar', value: f => (f.ejecutada ? (f.dias === 0 ? 'Ejecutada hoy' : `${f.dias} días`) : 'Sin fecha de ejecución'),
      sortValue: f => (f.ejecutada ? f.dias : -1), filter: false, width: '8.5rem',
      render: f => f.ejecutada
        ? <Badge tono={f.dias > META_CIERRE_DIAS * 2 ? 'danger' : f.dias > META_CIERRE_DIAS ? 'warn' : 'neutral'}>{f.dias === 0 ? 'Ejecutada hoy' : `${f.dias} día${f.dias === 1 ? '' : 's'} sin cerrar`}</Badge>
        : <span className="text-ink-muted" title="Sin fecha de ejecución registrada">Sin fecha</span>,
    },
    {
      id: 'bloqueos', header: 'Para cerrar falta', value: f => f.bloqueos.join(' '),
      render: f => (f.bloqueos.length ? <span className="text-warn">{f.bloqueos.join(' ')}</span> : <span className="text-ok">Nada</span>),
    },
  ];

  const visibles = useMemo(() => aplicarGrid(filas, columnas, filtros, orden), [filas, filtros, orden]); // eslint-disable-line react-hooks/exhaustive-deps
  const firmables = visibles.filter(firmable);
  const elegidas = firmables.filter(f => seleccion.has(f.ot.codigo));

  const firmar = () => {
    let lista = ots;
    const errores: string[] = [];
    let ok = 0;
    for (const f of elegidas) {
      const r = firmarEtapa(f.ot, { usuario: activeUserName, rol, escalaciones, comentario });
      if (r.ok === false) { errores.push(`${f.ot.codigo}: ${r.error}`); continue; }
      lista = lista.map(o => (o.codigo === r.ot.codigo ? r.ot : o));
      ok++;
    }
    if (ok) onUpdate(lista);
    setSeleccion(new Set());
    setComentario('');
    notify(errores.length ? `Se firmaron ${ok} OT(s). No se pudo: ${errores.join(' · ')}` : `Se firmaron ${ok} OT(s).`);
  };

  return (
    <section aria-label="Cola de cierre" className="space-y-5">
      <p className="text-sm text-ink-muted">OTs ejecutadas en terreno que esperan firmas para cerrarse. Meta: cerrar en {META_CIERRE_DIAS} días o menos.</p>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Kpi titulo="Ejecutadas sin cerrar" valor={String(resumen.total)} detalle={sinFecha ? `Esperando firmas · ${sinFecha} sin fecha de ejecución registrada` : 'Esperando firmas'} tono="info" />
        <Kpi titulo={`Más de ${META_CIERRE_DIAS} días`} valor={String(resumen.sobreMeta)} detalle="Fuera de la meta de cierre" tono={resumen.sobreMeta ? 'danger' : 'ok'} />
        <Kpi titulo="Espera promedio" valor={resumen.promedioDias == null ? '—' : `${resumen.promedioDias} d`} detalle="Desde la ejecución en terreno" tono="warn" />
      </div>

      {firmables.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-3">
          <label className="inline-flex min-h-10 items-center gap-2 text-sm text-ink">
            <input type="checkbox" className="h-5 w-5 accent-[var(--color-accent-strong)]"
              checked={elegidas.length === firmables.length}
              onChange={e => setSeleccion(e.target.checked ? new Set(firmables.map(f => f.ot.codigo)) : new Set())} />
            Seleccionar todas las que puedo firmar ({firmables.length})
          </label>
          <label className="min-w-56 flex-1">
            <span className="sr-only">Comentario de la firma (opcional)</span>
            <input className={inputClass} value={comentario} onChange={e => setComentario(e.target.value)} placeholder="Comentario de la firma (opcional)" />
          </label>
          <Button variant="primary" icon={<PenLine />} disabled={elegidas.length === 0} onClick={firmar}>
            Firmar {elegidas.length || ''} seleccionada{elegidas.length === 1 ? '' : 's'}
          </Button>
        </div>
      )}

      <DataGrid
        rows={filas}
        columns={columnas}
        rowKey={f => f.ot.codigo}
        caption="OTs ejecutadas esperando cierre"
        filtros={filtros}
        onFiltros={f => { setFiltros(f); setSeleccion(new Set()); }}
        orden={orden}
        onOrden={setOrden}
        seleccion={seleccion}
        onSeleccion={setSeleccion}
        seleccionable={firmable}
        onRowClick={onAbrir ? f => onAbrir(f.ot.codigo) : undefined}
        rowLabel={f => `OT ${f.ot.codigo}`}
        rowTone={f => (f.dias > META_CIERRE_DIAS * 2 ? 'danger' : f.dias > META_CIERRE_DIAS ? 'warn' : undefined)}
        vacio="No hay OTs ejecutadas esperando cierre."
        minWidth="960px"
      />
    </section>
  );
}
