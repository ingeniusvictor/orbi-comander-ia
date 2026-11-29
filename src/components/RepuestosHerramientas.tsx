/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { notify } from './Toaster';
import {
  Wrench,
  Search,
  PlusCircle,
  AlertOctagon,
  X,
  ShoppingBag,
  Package
} from 'lucide-react';
import PageHeader from './ui/PageHeader';
import Button from './ui/Button';
import { Badge, type Tono } from './ui/StatusBadge';
import DataGrid, { type GridColumn } from './ui/DataGrid';
import { inputClass, selectClass } from './ui/FormSection';
import { Repuesto, Herramienta, OT, OTEstado, Planta, Escalation, RoleType } from '../types';
import { esActiva, esPausada, transitionOT } from '../domain/otStateMachine';

interface RepuestosHerramientasProps {
  repuestos: Repuesto[];
  herramientas: Herramienta[];
  ots: OT[];
  plantas: Planta[];
  onUpdateRepuestos: (updated: Repuesto[]) => void;
  onUpdateHerramientas: (updated: Herramienta[]) => void;
  userRole: string;
  activeUserName: string;
  onAddAuditLog: (accion: string, modulo: string, otCode?: string, plantaName?: string, comentario?: string, criticidad?: any) => void;
  onUpdateOts?: (updatedOts: OT[]) => void;
  escalaciones?: Escalation[];
  onUpdateEscalaciones?: (updatedEscalaciones: Escalation[]) => void;
}

export default function RepuestosHerramientas({
  repuestos,
  herramientas,
  ots,
  plantas,
  onUpdateRepuestos,
  onUpdateHerramientas,
  userRole,
  activeUserName,
  onAddAuditLog,
  onUpdateOts,
  escalaciones = [],
  onUpdateEscalaciones,
}: RepuestosHerramientasProps) {
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [filterTipo, setFilterTipo] = useState<string>('Todos'); // 'Todos' | 'Repuesto' | 'Herramienta'
  const [filterEstado, setFilterEstado] = useState<string>('Todos');
  const [filterCriticidad, setFilterCriticidad] = useState<string>('Todas');

  const [selectedItem, setSelectedItem] = useState<{ item: Repuesto | Herramienta; isRepuesto: boolean } | null>(null);

  /** 17G: el bloqueo por recurso pausa la OT vía transitionOT; si la transición no procede, solo se ajusta el bloqueo. */
  const cambiarEstadoOt = (o: OT, to: OTEstado, comentario: string, patch: Partial<OT>): OT => {
    const r = transitionOT(o, to, { usuario: activeUserName, rol: userRole as RoleType, comentario }, patch);
    if (r.ok === false) {
      notify(r.error);
      return { ...o, bloqueada: patch.bloqueada, motivoBloqueo: patch.motivoBloqueo };
    }
    return r.ot;
  };
  const [isCreating, setIsCreating] = useState<boolean>(false);

  // Formulario nuevo recurso
  const [newRec, setNewRec] = useState<any>({
    id: '',
    tipo: 'Repuesto',
    nombre: '',
    categoria: '',
    stockSimulado: 1,
    ubicacion: 'Bodega Centro',
    estado: 'Disponible',
    criticidad: 'Media'
  });

  const [obsInput, setObsInput] = useState<string>('');

  const canManage = ['SUPER_ADMIN_ORBI', 'JEFE_OM', 'COORDINADOR_OM', 'PLANIFICACION', 'SUPERVISOR_TERRENO'].includes(userRole);

  const ESTADOS_RECURSOS = [
    'Disponible',
    'Reservado',
    'Asignado',
    'En terreno',
    'En mantención',
    'Pendiente compra',
    'Pendiente retiro',
    'Bloqueando OT'
  ];

  // Unir listas con tipado para el filtro visual unificado
  const combinada = [
    ...repuestos.map(r => ({ ...r, tipoRecurso: 'Repuesto' as const })),
    ...herramientas.map(h => ({ ...h, tipoRecurso: 'Herramienta' as const }))
  ];

  const filtered = combinada.filter((item) => {
    const matchesSearch =
      item.nombre.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.categoria.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (item.otVinculada && item.otVinculada.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (item.plantaDestinoNombre && item.plantaDestinoNombre.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesTipo = filterTipo === 'Todos' || item.tipoRecurso === filterTipo;
    const matchesEstado = filterEstado === 'Todos' || item.estado === filterEstado;
    const matchesCriticidad = filterCriticidad === 'Todas' || item.criticidad === filterCriticidad;

    return matchesSearch && matchesTipo && matchesEstado && matchesCriticidad;
  });

  const handleCreate = () => {
    if (!newRec.nombre || !newRec.categoria) {
      notify('Por favor complete el nombre y categoría del recurso.');
      return;
    }

    if (newRec.tipo === 'Repuesto') {
      const item: Repuesto = {
        id: newRec.id || `REP${(repuestos.length + 1).toString().padStart(2, '0')}`,
        nombre: newRec.nombre,
        categoria: newRec.categoria,
        stockSimulado: parseInt(newRec.stockSimulado) || 0,
        ubicacion: newRec.ubicacion,
        estado: newRec.estado as any,
        criticidad: newRec.criticidad as any
      };
      onUpdateRepuestos([...repuestos, item]);

      onAddAuditLog(
        'Repuesto registrado',
        'Repuestos & Herramientas',
        undefined,
        undefined,
        `Se registra nuevo repuesto: ${item.nombre} (Stock: ${item.stockSimulado}) en ${item.ubicacion}.`,
        item.criticidad
      );
    } else {
      const item: Herramienta = {
        id: newRec.id || `HER${(herramientas.length + 1).toString().padStart(2, '0')}`,
        nombre: newRec.nombre,
        categoria: newRec.categoria,
        stockSimulado: parseInt(newRec.stockSimulado) || 0,
        ubicacion: newRec.ubicacion,
        estado: newRec.estado as any,
        criticidad: newRec.criticidad as any
      };
      onUpdateHerramientas([...herramientas, item]);

      onAddAuditLog(
        'Herramienta registrada',
        'Repuestos & Herramientas',
        undefined,
        undefined,
        `Se registra nueva herramienta/instrumento: ${item.nombre} en ${item.ubicacion}.`,
        item.criticidad
      );
    }

    setIsCreating(false);
    setNewRec({
      id: '',
      tipo: 'Repuesto',
      nombre: '',
      categoria: '',
      stockSimulado: 1,
      ubicacion: 'Bodega Centro',
      estado: 'Disponible',
      criticidad: 'Media'
    });
  };

  const handleActionSimulated = (action: string, extras?: any) => {
    if (!selectedItem) return;
    const { item, isRepuesto } = selectedItem;

    let updatedItem = { ...item };

    switch (action) {
      case 'reserve':
        updatedItem.estado = 'Reservado';
        break;
      case 'assign':
        updatedItem.estado = 'Asignado';
        if (extras?.otCode) {
          updatedItem.otVinculada = extras.otCode;
          const ot = ots.find(o => o.codigo === extras.otCode);
          if (ot) {
            updatedItem.plantaDestinoNombre = ot.plantaNombre;
          }
        }
        if (extras?.responsable) {
          updatedItem.responsable = extras.responsable;
        }
        break;
      case 'release':
        updatedItem.estado = 'Disponible';
        updatedItem.otVinculada = undefined;
        updatedItem.plantaDestinoNombre = undefined;
        updatedItem.responsable = undefined;
        break;
      case 'block':
        updatedItem.estado = 'Bloqueando OT';
        if (extras?.otCode) {
          updatedItem.otVinculada = extras.otCode;
          const ot = ots.find(o => o.codigo === extras.otCode);
          if (ot) {
            updatedItem.plantaDestinoNombre = ot.plantaNombre;
          }
        }
        break;
      case 'purchase':
        updatedItem.estado = 'Pendiente compra';
        break;
      case 'observation':
        if (obsInput.trim()) {
          updatedItem.nombre = `${updatedItem.nombre} (${obsInput})`;
          setObsInput('');
        }
        break;
      default:
        break;
    }

    if (isRepuesto) {
      const updatedList = repuestos.map(r => r.id === item.id ? (updatedItem as Repuesto) : r);
      onUpdateRepuestos(updatedList);
      setSelectedItem({ item: updatedItem as Repuesto, isRepuesto });
    } else {
      const updatedList = herramientas.map(h => h.id === item.id ? (updatedItem as Herramienta) : h);
      onUpdateHerramientas(updatedList);
      setSelectedItem({ item: updatedItem as Herramienta, isRepuesto });
    }

    // Block or Unblock associated OT
    if (onUpdateOts && ots) {
      if (action === 'block' && updatedItem.otVinculada) {
        const updatedOts = ots.map(o => {
          if (o.codigo === updatedItem.otVinculada) {
            const motivoBloqueo = `Falta de recurso crítico: ${updatedItem.nombre} (${updatedItem.id})`;
            if (esPausada(o.estado) || !esActiva(o.estado)) return { ...o, bloqueada: true, motivoBloqueo };
            return cambiarEstadoOt(o, 'Pausada', motivoBloqueo,
              { bloqueada: true, motivoBloqueo, motivoEsperaCodigo: isRepuesto ? 'REPUESTO' : 'RECURSO' });
          }
          return o;
        });
        onUpdateOts(updatedOts);
      } else if (action === 'release' && item.otVinculada) {
        const updatedOts = ots.map(o => {
          if (o.codigo === item.otVinculada) {
            if (!esPausada(o.estado)) return { ...o, bloqueada: false, motivoBloqueo: undefined };
            return cambiarEstadoOt(o, 'Asignada', `Recurso liberado: ${item.nombre} (${item.id})`,
              { bloqueada: false, motivoBloqueo: undefined });
          }
          return o;
        });
        onUpdateOts(updatedOts);
      }
    }

    // Trigger Escalation if blocked
    if (action === 'block' && onUpdateEscalaciones) {
      const newEscalation: Escalation = {
        id: `ESC-R-${Date.now().toString().substring(8)}`,
        tipo: 'Repuesto bloqueando ejecución',
        estado: 'Detectado',
        responsable: updatedItem.responsable || activeUserName,
        comentario: `Bloqueo de ejecución detectado por falta de recurso crítico: ${updatedItem.nombre} (${updatedItem.id}). Afecta directamente a la Orden de Trabajo ${updatedItem.otVinculada || 'Sin especificar'}.`,
        otVinculada: updatedItem.otVinculada,
        plantaVinculada: updatedItem.plantaDestinoNombre,
        fechaHora: new Date().toISOString().replace('T', ' ').substring(0, 16),
        criticidad: updatedItem.criticidad === 'Crítica' ? 'Crítica' : 'Alta',
        escaladoA: 'Logística / Bodega'
      };
      onUpdateEscalaciones([newEscalation, ...escalaciones]);
    }

    onAddAuditLog(
      `Recurso ${action === 'block' ? 'Bloqueando OT' : action === 'release' ? 'Liberado' : action}`,
      'Repuestos & Herramientas',
      updatedItem.otVinculada,
      updatedItem.plantaDestinoNombre,
      `Recurso ${item.id} (${item.nombre}) procesado con acción: ${action}. Nuevo estado: ${updatedItem.estado}.` + (updatedItem.otVinculada ? ` Vinculado a OT: ${updatedItem.otVinculada}.` : ''),
      item.criticidad
    );
  };


  const tonoEstadoRecurso = (estado: string): Tono => {
    switch (estado) {
      case 'Disponible':
        return 'ok';
      case 'Asignado':
      case 'En terreno':
        return 'accent';
      case 'Reservado':
        return 'info';
      case 'Pendiente compra':
      case 'Pendiente retiro':
      case 'En mantención':
        return 'warn';
      case 'Bloqueando OT':
        return 'danger';
      default:
        return 'neutral';
    }
  };

  const getCriticidadColor = (criticidad: string) => {
    switch (criticidad) {
      case 'Crítica':
        return 'text-danger font-semibold';
      case 'Alta':
        return 'text-warn font-semibold';
      case 'Media':
        return 'text-ink';
      default:
        return 'text-ink-muted';
    }
  };

  type Fila = (typeof combinada)[number];

  const columnas: GridColumn<Fila>[] = [
    {
      id: 'id',
      header: 'Código',
      value: r => r.id,
      mono: true,
      width: '110px',
      canHide: false,
    },
    {
      id: 'nombre',
      header: 'Recurso',
      value: r => r.nombre,
      render: r => <span className="font-medium text-ink">{r.nombre}</span>,
      canHide: false,
    },
    {
      id: 'tipo',
      header: 'Tipo',
      value: r => r.tipoRecurso,
      render: r => <Badge tono={r.tipoRecurso === 'Repuesto' ? 'ok' : 'info'}>{r.tipoRecurso}</Badge>,
      width: '130px',
    },
    { id: 'categoria', header: 'Categoría', value: r => r.categoria },
    { id: 'ubicacion', header: 'Ubicación', value: r => r.ubicacion },
    { id: 'stock', header: 'Stock', value: r => r.stockSimulado, sortValue: r => Number(r.stockSimulado) || 0, align: 'right', width: '80px' },
    {
      id: 'ot',
      header: 'OT vinculada',
      value: r => r.otVinculada ? `${r.otVinculada}${r.plantaDestinoNombre ? ` · ${r.plantaDestinoNombre}` : ''}` : '',
      render: r => r.otVinculada ? (
        <span>
          <span className="font-mono text-ink">{r.otVinculada}</span>
          {r.plantaDestinoNombre && <span className="text-ink-muted"> · {r.plantaDestinoNombre}</span>}
        </span>
      ) : <span className="text-ink-subtle">—</span>,
    },
    {
      id: 'estado',
      header: 'Estado',
      value: r => r.estado,
      render: r => <Badge tono={tonoEstadoRecurso(r.estado)} punto>{r.estado}</Badge>,
      width: '150px',
    },
    {
      id: 'criticidad',
      header: 'Criticidad',
      value: r => r.criticidad,
      render: r => <span className={getCriticidadColor(r.criticidad)}>{r.criticidad}</span>,
      width: '100px',
    },
  ];

  const filtrosBarra = (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-[16rem] flex-1">
        <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
        <input
          type="search"
          aria-label="Buscar repuesto, herramienta, código u OT"
          placeholder="Buscar repuesto, herramienta, código u OT"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className={`${inputClass} pl-9`}
        />
      </div>
      <select aria-label="Tipo de recurso" value={filterTipo} onChange={(e) => setFilterTipo(e.target.value)} className={`${selectClass} w-auto`}>
        <option value="Todos">Todos los tipos</option>
        <option value="Repuesto">Repuestos</option>
        <option value="Herramienta">Herramientas y equipos</option>
      </select>
      <select aria-label="Estado" value={filterEstado} onChange={(e) => setFilterEstado(e.target.value)} className={`${selectClass} w-auto`}>
        <option value="Todos">Todos los estados</option>
        {ESTADOS_RECURSOS.map((est) => (
          <option key={est} value={est}>{est}</option>
        ))}
      </select>
      <select aria-label="Criticidad" value={filterCriticidad} onChange={(e) => setFilterCriticidad(e.target.value)} className={`${selectClass} w-auto`}>
        <option value="Todas">Todas las criticidades</option>
        <option value="Baja">Baja</option>
        <option value="Media">Media</option>
        <option value="Alta">Alta</option>
        <option value="Crítica">Crítica</option>
      </select>
    </div>
  );

  const etiqueta = 'mb-1 block text-xs font-medium text-ink-muted';

  return (
    <div className="space-y-6">
      <PageHeader
        titulo="Repuestos y Herramientas"
        migas={['Inicio', 'Repuestos y Herramientas']}
        registros={filtered.length}
        acciones={canManage ? (
          <Button variant="primary" icon={<PlusCircle />} onClick={() => setIsCreating(true)}>
            Ingresar recurso
          </Button>
        ) : undefined}
      >
        <p className="text-sm text-ink-muted">
          Bodega de materiales críticos, instrumentos de medición y repuestos eléctricos para el trabajo en terreno.
        </p>
      </PageHeader>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="min-w-0 space-y-3 xl:col-span-2">
          {filtrosBarra}
          <DataGrid
            rows={filtered}
            columns={columnas}
            rowKey={r => `${r.tipoRecurso}-${r.id}`}
            caption="Repuestos y herramientas en bodega"
            onRowClick={r => setSelectedItem({ item: r, isRepuesto: r.tipoRecurso === 'Repuesto' })}
            rowLabel={r => `Ver detalle de ${r.nombre}`}
            rowTone={r => (r.estado === 'Bloqueando OT' ? 'danger' : undefined)}
            vacio="No hay repuestos ni herramientas que coincidan con los filtros."
            minWidth="760px"
            mostrarFiltros={false}
          />
        </div>

        {/* Detalle del recurso */}
        <aside aria-label="Detalle del recurso" className="self-start rounded-[var(--radius-card)] border border-line bg-surface p-5">
          {selectedItem ? (
            <div className="space-y-6">
              <div className="flex items-start justify-between gap-3 border-b border-line pb-4">
                <div className="min-w-0">
                  <Badge tono={selectedItem.isRepuesto ? 'ok' : 'info'}>
                    {selectedItem.isRepuesto ? 'Repuesto' : 'Herramienta'}
                  </Badge>
                  <h2 className="mt-2 text-base font-semibold text-ink">{selectedItem.item.nombre}</h2>
                  <p className="mt-0.5 text-xs text-ink-muted">Código <span className="font-mono">{selectedItem.item.id}</span></p>
                </div>
                <Button variant="ghost" size="sm" aria-label="Cerrar detalle" onClick={() => setSelectedItem(null)}>
                  <X className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>

              <dl className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <dt className="text-xs text-ink-muted">Ubicación</dt>
                  <dd className="mt-0.5 font-medium text-ink">{selectedItem.item.ubicacion}</dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-muted">Estado</dt>
                  <dd className="mt-1"><Badge tono={tonoEstadoRecurso(selectedItem.item.estado)} punto>{selectedItem.item.estado}</Badge></dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-muted">Stock disponible</dt>
                  <dd className="mt-0.5 font-medium text-ink tabular-nums">{selectedItem.item.stockSimulado} unidades</dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-muted">Criticidad</dt>
                  <dd className={`mt-0.5 ${getCriticidadColor(selectedItem.item.criticidad)}`}>{selectedItem.item.criticidad}</dd>
                </div>
              </dl>

              {selectedItem.item.otVinculada && (
                <div className="space-y-1 rounded-[var(--radius-control)] border border-line bg-surface-raised p-3 text-sm">
                  <p className="text-xs text-ink-muted">Asignación activa</p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-ink">{selectedItem.item.otVinculada}</span>
                    <span className="text-ink-muted">{selectedItem.item.plantaDestinoNombre}</span>
                  </div>
                  {selectedItem.item.responsable && (
                    <p className="text-xs text-ink-muted">Responsable: {selectedItem.item.responsable}</p>
                  )}
                </div>
              )}

              {canManage && (
                <div className="space-y-5 border-t border-line pt-5">
                  <div>
                    <h3 className="mb-2 text-sm font-semibold text-ink">Logística y despacho</h3>
                    <div className="flex flex-wrap gap-2">
                      {selectedItem.item.estado === 'Disponible' && (
                        <Button size="sm" onClick={() => handleActionSimulated('reserve')}>Reservar</Button>
                      )}
                      {selectedItem.item.estado !== 'Disponible' && (
                        <Button size="sm" onClick={() => handleActionSimulated('release')}>Liberar a disponible</Button>
                      )}
                      {selectedItem.item.estado !== 'Pendiente compra' && (
                        <Button size="sm" icon={<ShoppingBag />} onClick={() => handleActionSimulated('purchase')}>Solicitar compra</Button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="quick-ot-assign-select" className={etiqueta}>Asignar a una OT</label>
                    <div className="flex gap-2">
                      <select id="quick-ot-assign-select" className={`${selectClass} flex-1`} defaultValue="">
                        <option value="">Seleccionar OT…</option>
                        {ots.map(o => (
                          <option key={o.codigo} value={o.codigo}>{o.codigo} ({o.plantaNombre})</option>
                        ))}
                      </select>
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => {
                          const selectEl = document.getElementById('quick-ot-assign-select') as HTMLSelectElement;
                          if (selectEl?.value) {
                            handleActionSimulated('assign', { otCode: selectEl.value, responsable: activeUserName });
                          } else {
                            notify('Seleccione una OT para asignar el recurso.');
                          }
                        }}
                      >
                        Asignar
                      </Button>
                    </div>
                    <Button
                      size="sm"
                      variant="danger"
                      fullWidth
                      icon={<AlertOctagon />}
                      onClick={() => {
                        const selectEl = document.getElementById('quick-ot-assign-select') as HTMLSelectElement;
                        if (selectEl?.value) {
                          handleActionSimulated('block', { otCode: selectEl.value });
                        } else {
                          notify('Seleccione la OT que está siendo bloqueada por falta de este recurso.');
                        }
                      }}
                    >
                      Marcar como recurso que bloquea la OT
                    </Button>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="rh-observacion" className={etiqueta}>Especificación u observación</label>
                    <div className="flex gap-2">
                      <input
                        id="rh-observacion"
                        type="text"
                        placeholder="Por ejemplo: calibrado, marca, serie"
                        value={obsInput}
                        onChange={(e) => setObsInput(e.target.value)}
                        className={`${inputClass} flex-1`}
                      />
                      <Button size="sm" onClick={() => handleActionSimulated('observation')}>Registrar</Button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 py-8 text-center">
              <Package className="h-8 w-8 text-ink-subtle" aria-hidden="true" />
              <p className="text-sm text-ink-muted text-pretty">
                Selecciona un repuesto o herramienta de la tabla para ver su detalle, reservarlo, asignarlo a una OT o solicitar su compra.
              </p>
            </div>
          )}
        </aside>
      </div>

      {/* Ingresar recurso */}
      {isCreating && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div role="dialog" aria-modal="true" aria-labelledby="rh-nuevo-titulo" className="w-full max-w-md overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-line px-6 py-4">
              <h2 id="rh-nuevo-titulo" className="flex items-center gap-2 text-base font-semibold text-ink">
                <Wrench className="h-4 w-4 text-accent" aria-hidden="true" /> Ingresar recurso en bodega
              </h2>
              <Button variant="ghost" size="sm" aria-label="Cerrar" onClick={() => setIsCreating(false)}>
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>

            <div className="space-y-4 p-6 text-sm">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="rh-tipo" className={etiqueta}>Tipo de recurso</label>
                  <select id="rh-tipo" value={newRec.tipo} onChange={(e) => setNewRec({ ...newRec, tipo: e.target.value })} className={selectClass}>
                    <option value="Repuesto">Repuesto</option>
                    <option value="Herramienta">Herramienta / Instrumento</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="rh-id" className={etiqueta}>Código (p. ej. REP99)</label>
                  <input
                    id="rh-id"
                    type="text"
                    placeholder="Vacío: se genera solo"
                    value={newRec.id}
                    onChange={(e) => setNewRec({ ...newRec, id: e.target.value.toUpperCase() })}
                    className={`${inputClass} font-mono`}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="rh-nombre" className={etiqueta}>Nombre del recurso</label>
                <input
                  id="rh-nombre"
                  type="text"
                  placeholder="Por ejemplo: inversor de repuesto, multímetro"
                  value={newRec.nombre}
                  onChange={(e) => setNewRec({ ...newRec, nombre: e.target.value })}
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="rh-categoria" className={etiqueta}>Categoría</label>
                  <input
                    id="rh-categoria"
                    type="text"
                    placeholder="Por ejemplo: inversores, medición"
                    value={newRec.categoria}
                    onChange={(e) => setNewRec({ ...newRec, categoria: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="rh-stock" className={etiqueta}>Stock inicial</label>
                  <input
                    id="rh-stock"
                    type="number"
                    min="1"
                    value={newRec.stockSimulado}
                    onChange={(e) => setNewRec({ ...newRec, stockSimulado: e.target.value })}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="rh-ubicacion" className={etiqueta}>Ubicación</label>
                  <select id="rh-ubicacion" value={newRec.ubicacion} onChange={(e) => setNewRec({ ...newRec, ubicacion: e.target.value })} className={selectClass}>
                    <option value="Bodega Central">Bodega Central</option>
                    <option value="Bodega Norte">Bodega Norte</option>
                    <option value="Bodega Centro">Bodega Centro</option>
                    <option value="Bodega Sur">Bodega Sur</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="rh-criticidad" className={etiqueta}>Criticidad</label>
                  <select id="rh-criticidad" value={newRec.criticidad} onChange={(e) => setNewRec({ ...newRec, criticidad: e.target.value })} className={selectClass}>
                    <option value="Baja">Baja</option>
                    <option value="Media">Media</option>
                    <option value="Alta">Alta</option>
                    <option value="Crítica">Crítica</option>
                  </select>
                </div>
              </div>

              <div className="mt-6 flex justify-end gap-3 border-t border-line pt-4">
                <Button onClick={() => setIsCreating(false)}>Cancelar</Button>
                <Button variant="primary" onClick={handleCreate}>Registrar recurso</Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
