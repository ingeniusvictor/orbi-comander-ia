/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { RefreshCw } from 'lucide-react';
import { AuditLogEvent } from '../types';
import PageHeader from './ui/PageHeader';
import Button from './ui/Button';
import DataGrid, { type GridColumn } from './ui/DataGrid';
import { Badge, type Tono } from './ui/StatusBadge';

interface AuditLogProps {
  logs: AuditLogEvent[];
  onRefresh?: () => void;
}

const TONO_CRITICIDAD: Record<string, Tono> = {
  'Crítica': 'danger',
  'Alta': 'warn',
  'Media': 'info',
  'Baja': 'neutral',
};

const ORDEN_CRITICIDAD: Record<string, number> = { 'Baja': 0, 'Media': 1, 'Alta': 2, 'Crítica': 3 };

const COLUMNAS: GridColumn<AuditLogEvent>[] = [
  { id: 'id', header: 'Código', value: l => l.id, mono: true, width: '120px' },
  { id: 'fecha', header: 'Fecha y hora', value: l => l.fechaHora, width: '160px' },
  { id: 'modulo', header: 'Módulo', value: l => l.moduloOrigen, filter: 'select', width: '150px' },
  { id: 'accion', header: 'Acción', value: l => l.accion, width: '200px' },
  { id: 'usuario', header: 'Usuario / rol', value: l => l.usuarioRol, width: '180px' },
  { id: 'ot', header: 'OT', value: l => l.otVinculada ?? '', mono: true, width: '120px' },
  { id: 'planta', header: 'Planta', value: l => l.plantaVinculada ?? '', filter: 'select', width: '150px' },
  {
    id: 'comentario',
    header: 'Comentario',
    value: l =>
      l.estadoAnterior && l.estadoNuevo ? `${l.comentario} (${l.estadoAnterior} → ${l.estadoNuevo})` : l.comentario,
    width: '320px',
  },
  {
    id: 'criticidad',
    header: 'Criticidad',
    value: l => l.criticidad,
    filter: 'select',
    options: ['Baja', 'Media', 'Alta', 'Crítica'],
    sortValue: l => ORDEN_CRITICIDAD[l.criticidad] ?? 0,
    render: l => <Badge tono={TONO_CRITICIDAD[l.criticidad] ?? 'neutral'} punto>{l.criticidad}</Badge>,
    width: '120px',
  },
];

export default function AuditLog({ logs, onRefresh }: AuditLogProps) {
  return (
    <div className="space-y-6">
      <PageHeader
        titulo="Registro de Auditoría"
        migas={['Inicio', 'Registro de Auditoría']}
        registros={logs.length}
        acciones={
          onRefresh ? (
            <Button variant="secondary" icon={<RefreshCw />} onClick={onRefresh}>
              Actualizar registro
            </Button>
          ) : undefined
        }
      >
        <p className="text-sm text-ink-muted">
          Historial de eventos operacionales, decisiones de jefatura y asignación de recursos. Use la fila bajo cada encabezado para filtrar.
        </p>
      </PageHeader>

      <DataGrid
        rows={logs}
        columns={COLUMNAS}
        rowKey={l => l.id}
        caption="Eventos del registro de auditoría"
        rowTone={l => (l.criticidad === 'Crítica' ? 'danger' : undefined)}
        vacio="No hay eventos de auditoría con estos filtros."
        minWidth="1100px"
      />
    </div>
  );
}
