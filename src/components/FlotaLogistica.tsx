/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { notify } from './Toaster';
import {
  Truck,
  PlusCircle,
  Plus,
  Search,
  User,
  Navigation,
  Clock,
  Wrench,
  AlertOctagon,
  CheckCircle,
  X,
  Play,
  RotateCcw,
  MapPin
} from 'lucide-react';
import { Vehiculo, Planta, OrganigramaNode, OT, Escalation, RoleType } from '../types';
import { esPausada, esPorEjecutar, transitionOT } from '../domain/otStateMachine';
import Button from './ui/Button';
import { Badge, type Tono } from './ui/StatusBadge';
import { Field, inputClass, selectClass, textareaClass } from './ui/FormSection';

interface FlotaLogisticaProps {
  vehiculos: Vehiculo[];
  plantas: Planta[];
  organigrama: OrganigramaNode[];
  onUpdate: (updatedVehiculos: Vehiculo[]) => void;
  userRole: string;
  ots?: OT[];
  onUpdateOts?: (updatedOts: OT[]) => void;
  onAddAuditLog?: (accion: string, modulo: string, otCode?: string, plantaName?: string, comentario?: string, criticidad?: 'Baja' | 'Media' | 'Alta' | 'Crítica') => void;
  escalaciones?: Escalation[];
  onUpdateEscalaciones?: (updatedEscalaciones: Escalation[]) => void;
  /** Nombre del usuario que registra el cambio (queda en el historial de la OT). */
  activeUserName?: string;
}

export default function FlotaLogistica({
  vehiculos,
  plantas,
  organigrama,
  onUpdate,
  userRole,
  ots = [],
  onUpdateOts,
  onAddAuditLog,
  escalaciones = [],
  onUpdateEscalaciones,
  activeUserName = 'Control de flota',
}: FlotaLogisticaProps) {
  /**
   * 17G: refleja en la OT vinculada el estado del vehículo, siempre vía transitionOT.
   * En ruta / en planta → "En progreso" (si estaba por ejecutar); bloqueado → "Pausada" (motivo RECURSO);
   * disponible otra vez → "Asignada" si estaba pausada. Si la transición no procede, solo se ajusta el bloqueo.
   */
  const aplicarEstadoVehiculoAOt = (o: OT, estadoVehiculo: string, motivoBloqueo: string): OT => {
    const ctx = { usuario: activeUserName, rol: userRole as RoleType, comentario: `Estado del vehículo: ${estadoVehiculo}` };
    const intentar = (to: OT['estado'], patch: Partial<OT>): OT => {
      const r = transitionOT(o, to, ctx, patch);
      return r.ok ? r.ot : { ...o, ...('bloqueada' in patch ? { bloqueada: patch.bloqueada, motivoBloqueo: patch.motivoBloqueo } : {}) };
    };
    if (estadoVehiculo === 'En ruta' || estadoVehiculo === 'En planta') {
      return esPorEjecutar(o.estado) ? intentar('En progreso', {}) : o;
    }
    if (estadoVehiculo === 'Bloqueado') {
      const patch: Partial<OT> = { bloqueada: true, motivoBloqueo, motivoEsperaCodigo: 'RECURSO' };
      return esPausada(o.estado) ? { ...o, bloqueada: true, motivoBloqueo } : intentar('Pausada', patch);
    }
    if (estadoVehiculo === 'Disponible' && esPausada(o.estado)) {
      return intentar('Asignada', { bloqueada: false, motivoBloqueo: undefined });
    }
    return o;
  };
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [filterEstado, setFilterEstado] = useState<string>('Todos');
  const [filterZona, setFilterZona] = useState<string>('Todas');
  const [editingVehiculo, setEditingVehiculo] = useState<Vehiculo | null>(null);
  const [isCreating, setIsCreating] = useState<boolean>(false);

  // Formulario de Nuevo Vehículo
  const [newVehiculo, setNewVehiculo] = useState<Partial<Vehiculo>>({
    patente: '',
    modelo: '',
    conductor: '',
    personalAsociado: [],
    plantaDestinoId: '',
    zona: 'Centro',
    rutaSimulada: '',
    horaSalida: '',
    horaLlegadaEstimada: '',
    herramientasRequeridas: [],
    repuestosRequeridos: [],
    estado: 'Disponible',
    bloqueoLogistico: '',
  });

  const [inputHerramienta, setInputHerramienta] = useState<string>('');
  const [inputRepuesto, setInputRepuesto] = useState<string>('');
  const [selectedPersonal, setSelectedPersonal] = useState<string>('');

  const canManage = ['SUPER_ADMIN_ORBI', 'JEFE_OM', 'COORDINADOR_OM', 'PLANIFICACION'].includes(userRole);

  const ESTADOS_VEHICULOS = [
    'Disponible',
    'Asignado',
    'En ruta',
    'En planta',
    'Retornando',
    'Bloqueado',
    'Mantención vehículo',
    'Sin recurso disponible'
  ];

  const handleEditClick = (v: Vehiculo) => {
    if (!canManage) return;
    setEditingVehiculo({ ...v });
  };

  const handleSaveEdit = () => {
    if (!editingVehiculo) return;
    const v = vehiculos.find(x => x.id === editingVehiculo.id);
    if (!v) return;

    const index = vehiculos.findIndex(v => v.id === editingVehiculo.id);
    if (index !== -1) {
      const updated = [...vehiculos];
      updated[index] = editingVehiculo;
      onUpdate(updated);

      if (onAddAuditLog) {
        onAddAuditLog(
          `Ficha de vehículo guardada`,
          'Control de Flota & Logística',
          editingVehiculo.otVinculada,
          editingVehiculo.plantaDestinoNombre,
          `Se actualizaron los datos y asignaciones del vehículo con patente ${editingVehiculo.patente}. Estado: ${editingVehiculo.estado}. Conductor: ${editingVehiculo.conductor}.`,
          editingVehiculo.estado === 'Bloqueado' ? 'Alta' : 'Baja'
        );
      }

      // If state changed to Bloqueado, create escalation
      if (editingVehiculo.estado === 'Bloqueado' && v.estado !== 'Bloqueado' && onUpdateEscalaciones) {
        const newEscalation: Escalation = {
          id: `ESC-V-${Date.now().toString().substring(8)}`,
          tipo: 'Vehículo no disponible',
          estado: 'Detectado',
          responsable: editingVehiculo.conductor || 'No asignado',
          comentario: `Vehículo con patente ${editingVehiculo.patente} se encuentra bloqueado debido a: ${editingVehiculo.bloqueoLogistico || 'Cortes en ruta de acceso.'}`,
          otVinculada: editingVehiculo.otVinculada,
          plantaVinculada: editingVehiculo.plantaDestinoNombre,
          fechaHora: new Date().toISOString().replace('T', ' ').substring(0, 16),
          criticidad: 'Alta',
          escaladoA: 'Jefe O&M'
        };
        onUpdateEscalaciones([newEscalation, ...escalaciones]);
      }

      // If there is a linked OT, propagate vehicle state changes to the OT state
      if (editingVehiculo.otVinculada && onUpdateOts && ots) {
        const updatedOts = ots.map(o => {
          if (o.codigo === editingVehiculo.otVinculada) {
            return aplicarEstadoVehiculoAOt(o, editingVehiculo.estado,
              `Bloqueo logístico en vehículo ${editingVehiculo.patente}: ${editingVehiculo.bloqueoLogistico || 'Sin detalles'}`);
          }
          return o;
        });
        onUpdateOts(updatedOts);
      }

      setEditingVehiculo(null);
    }
  };

  const handleCreateClick = () => {
    setIsCreating(true);
    setNewVehiculo({
      id: `V${(vehiculos.length + 1).toString().padStart(2, '0')}`,
      patente: '',
      modelo: '',
      conductor: organigrama[0]?.name || '',
      personalAsociado: [],
      plantaDestinoId: plantas[0]?.id || '',
      plantaDestinoNombre: plantas[0]?.name || '',
      zona: 'Centro',
      rutaSimulada: '',
      horaSalida: '',
      horaLlegadaEstimada: '',
      herramientasRequeridas: [],
      repuestosRequeridos: [],
      estado: 'Disponible',
      bloqueoLogistico: '',
    });
    setSelectedPersonal('');
  };

  const handleSaveCreate = () => {
    if (!newVehiculo.patente || !newVehiculo.modelo) {
      notify('Por favor complete patente y modelo del vehículo.');
      return;
    }
    const targetPlanta = plantas.find(p => p.id === newVehiculo.plantaDestinoId);
    const completed: Vehiculo = {
      id: newVehiculo.id || `V${(vehiculos.length + 1).toString().padStart(2, '0')}`,
      patente: newVehiculo.patente.toUpperCase(),
      modelo: newVehiculo.modelo,
      conductor: newVehiculo.conductor || '',
      personalAsociado: newVehiculo.personalAsociado || [],
      plantaDestinoId: newVehiculo.plantaDestinoId,
      plantaDestinoNombre: targetPlanta ? targetPlanta.name : '',
      zona: newVehiculo.zona || 'Centro',
      rutaSimulada: newVehiculo.rutaSimulada || '',
      horaSalida: newVehiculo.horaSalida || '',
      horaLlegadaEstimada: newVehiculo.horaLlegadaEstimada || '',
      herramientasRequeridas: newVehiculo.herramientasRequeridas || [],
      repuestosRequeridos: newVehiculo.repuestosRequeridos || [],
      estado: (newVehiculo.estado as any) || 'Disponible',
      bloqueoLogistico: newVehiculo.bloqueoLogistico || '',
    };

    onUpdate([...vehiculos, completed]);

    if (onAddAuditLog) {
      onAddAuditLog(
        `Vehículo registrado`,
        'Control de Flota & Logística',
        undefined,
        completed.plantaDestinoNombre,
        `Se registra nuevo vehículo en flota: ${completed.patente} (${completed.modelo}) para ruta ${completed.rutaSimulada || 'N/A'}.`,
        'Baja'
      );
    }

    setIsCreating(false);
  };

  const simulateQuickState = (vehiculoId: string, newState: any) => {
    const v = vehiculos.find(x => x.id === vehiculoId);
    if (!v) return;

    let blockText = '';
    if (newState === 'Bloqueado') {
      blockText = 'Bloqueo logístico simulado: Retraso por cortes en ruta de acceso.';
    }

    const updated = vehiculos.map(x => {
      if (x.id === vehiculoId) {
        return {
          ...x,
          estado: newState,
          bloqueoLogistico: blockText
        };
      }
      return x;
    });
    onUpdate(updated);

    if (onAddAuditLog) {
      onAddAuditLog(
        `Vehículo cambiado a ${newState}`,
        'Control de Flota & Logística',
        v.otVinculada,
        v.plantaDestinoNombre,
        `Vehículo ${v.patente} (${v.modelo}) cambió de estado a ${newState}. Conductor: ${v.conductor}.` + (blockText ? ` Detalle: ${blockText}` : ''),
        newState === 'Bloqueado' ? 'Alta' : 'Baja'
      );
    }

    // Trigger escalation if blocked
    if (newState === 'Bloqueado' && onUpdateEscalaciones) {
      const newEscalation: Escalation = {
        id: `ESC-V-${Date.now().toString().substring(8)}`,
        tipo: 'Vehículo no disponible',
        estado: 'Detectado',
        responsable: v.conductor || 'No asignado',
        comentario: `Vehículo con patente ${v.patente} se encuentra bloqueado debido a: ${blockText}`,
        otVinculada: v.otVinculada,
        plantaVinculada: v.plantaDestinoNombre,
        fechaHora: new Date().toISOString().replace('T', ' ').substring(0, 16),
        criticidad: 'Alta',
        escaladoA: 'Jefe O&M'
      };
      onUpdateEscalaciones([newEscalation, ...escalaciones]);
    }

    // Propagate state changes to linked OT
    if (v.otVinculada && onUpdateOts && ots) {
      const updatedOts = ots.map(o => {
        if (o.codigo === v.otVinculada) {
          return aplicarEstadoVehiculoAOt(o, newState, `Bloqueo logístico simulado en vehículo ${v.patente}: ${blockText}`);
        }
        return o;
      });
      onUpdateOts(updatedOts);
    }
  };

  const filteredVehiculos = vehiculos.filter((v) => {
    const matchesSearch =
      v.patente.toLowerCase().includes(searchTerm.toLowerCase()) ||
      v.modelo.toLowerCase().includes(searchTerm.toLowerCase()) ||
      v.conductor.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (v.plantaDestinoNombre && v.plantaDestinoNombre.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesEstado = filterEstado === 'Todos' || v.estado === filterEstado;
    const matchesZona = filterZona === 'Todas' || v.zona === filterZona;

    return matchesSearch && matchesEstado && matchesZona;
  });

  const tonoVehiculo = (estado: string): Tono => {
    switch (estado) {
      case 'Disponible': return 'ok';
      case 'En ruta': return 'info';
      case 'En planta': return 'accent';
      case 'Bloqueado': return 'danger';
      case 'Mantención vehículo': return 'warn';
      default: return 'neutral';
    }
  };

  const filtroLabel = 'mb-1 block text-xs font-medium text-ink-muted';

  return (
    <div className="space-y-6">
      {/* Encabezado de sección */}
      <div className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-ink">
            <Truck aria-hidden="true" className="h-5 w-5 text-ink-muted" /> Vehículos y despacho
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            Despacho de vehículos, repuestos críticos y herramientas hacia cada planta. Las rutas son referenciales: aún no hay GPS conectado.
          </p>
        </div>

        {canManage && (
          <Button variant="primary" icon={<PlusCircle />} onClick={handleCreateClick}>
            Registrar vehículo
          </Button>
        )}
      </div>

      {/* Filtros */}
      <div className="grid grid-cols-1 gap-4 rounded-[var(--radius-card)] border border-line bg-surface p-4 sm:grid-cols-3">
        <div>
          <label htmlFor="flota-ot-buscar" className={filtroLabel}>Buscar</label>
          <div className="relative">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
            <input
              id="flota-ot-buscar"
              type="text"
              placeholder="Patente, conductor, destino…"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className={`${inputClass} pl-9`}
            />
          </div>
        </div>

        <div>
          <label htmlFor="flota-ot-estado" className={filtroLabel}>Estado</label>
          <select id="flota-ot-estado" value={filterEstado} onChange={(e) => setFilterEstado(e.target.value)} className={selectClass}>
            <option value="Todos">Todos los estados</option>
            {ESTADOS_VEHICULOS.map(st => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="flota-ot-zona" className={filtroLabel}>Zona</label>
          <select id="flota-ot-zona" value={filterZona} onChange={(e) => setFilterZona(e.target.value)} className={selectClass}>
            <option value="Todas">Todas las zonas</option>
            <option value="Norte">Zona Norte</option>
            <option value="Centro">Zona Centro</option>
            <option value="Sur">Zona Sur</option>
          </select>
        </div>
      </div>

      {/* Registrar vehículo */}
      {isCreating && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="flota-ot-nuevo-titulo"
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-[var(--radius-card)] border border-line bg-surface p-6 shadow-2xl"
          >
            <div className="mb-5 flex items-center justify-between gap-3">
              <h3 id="flota-ot-nuevo-titulo" className="flex items-center gap-2 text-base font-semibold text-ink">
                <PlusCircle aria-hidden="true" className="h-5 w-5 text-accent" /> Registrar vehículo
              </h3>
              <Button variant="ghost" size="sm" aria-label="Cerrar" onClick={() => setIsCreating(false)}>
                <X aria-hidden="true" className="h-5 w-5" />
              </Button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Patente (p. ej. KOPX-42)">
                  {(id) => (
                    <input
                      id={id}
                      type="text"
                      value={newVehiculo.patente}
                      onChange={(e) => setNewVehiculo({ ...newVehiculo, patente: e.target.value })}
                      className={`${inputClass} font-mono`}
                      placeholder="ABCD-12"
                    />
                  )}
                </Field>

                <Field label="Marca y modelo">
                  {(id) => (
                    <input
                      id={id}
                      type="text"
                      value={newVehiculo.modelo}
                      onChange={(e) => setNewVehiculo({ ...newVehiculo, modelo: e.target.value })}
                      className={inputClass}
                      placeholder="Toyota Hilux 4x4"
                    />
                  )}
                </Field>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Zona">
                  {(id) => (
                    <select
                      id={id}
                      value={newVehiculo.zona}
                      onChange={(e) => setNewVehiculo({ ...newVehiculo, zona: e.target.value as any })}
                      className={selectClass}
                    >
                      <option value="Norte">Zona Norte</option>
                      <option value="Centro">Zona Centro</option>
                      <option value="Sur">Zona Sur</option>
                    </select>
                  )}
                </Field>

                <Field label="Conductor">
                  {(id) => (
                    <select
                      id={id}
                      value={newVehiculo.conductor}
                      onChange={(e) => setNewVehiculo({ ...newVehiculo, conductor: e.target.value })}
                      className={selectClass}
                    >
                      {organigrama.map(p => (
                        <option key={p.id} value={p.name}>{p.name} ({p.role})</option>
                      ))}
                    </select>
                  )}
                </Field>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Planta de destino">
                  {(id) => (
                    <select
                      id={id}
                      value={newVehiculo.plantaDestinoId}
                      onChange={(e) => {
                        const p = plantas.find(pl => pl.id === e.target.value);
                        setNewVehiculo({
                          ...newVehiculo,
                          plantaDestinoId: e.target.value,
                          plantaDestinoNombre: p ? p.name : ''
                        });
                      }}
                      className={selectClass}
                    >
                      <option value="">Ninguna (disponible)</option>
                      {plantas.map(p => (
                        <option key={p.id} value={p.id}>{p.name} ({p.zona})</option>
                      ))}
                    </select>
                  )}
                </Field>

                <Field label="Ruta">
                  {(id) => (
                    <input
                      id={id}
                      type="text"
                      value={newVehiculo.rutaSimulada}
                      onChange={(e) => setNewVehiculo({ ...newVehiculo, rutaSimulada: e.target.value })}
                      className={inputClass}
                      placeholder="Ej. Santiago - Tiltil"
                    />
                  )}
                </Field>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Hora de salida">
                  {(id) => (
                    <input
                      id={id}
                      type="text"
                      value={newVehiculo.horaSalida}
                      onChange={(e) => setNewVehiculo({ ...newVehiculo, horaSalida: e.target.value })}
                      className={inputClass}
                      placeholder="08:00"
                    />
                  )}
                </Field>

                <Field label="Hora estimada de llegada">
                  {(id) => (
                    <input
                      id={id}
                      type="text"
                      value={newVehiculo.horaLlegadaEstimada}
                      onChange={(e) => setNewVehiculo({ ...newVehiculo, horaLlegadaEstimada: e.target.value })}
                      className={inputClass}
                      placeholder="09:15"
                    />
                  )}
                </Field>
              </div>

              <Field label="Estado inicial">
                {(id) => (
                  <select
                    id={id}
                    value={newVehiculo.estado}
                    onChange={(e) => setNewVehiculo({ ...newVehiculo, estado: e.target.value as any })}
                    className={selectClass}
                  >
                    {ESTADOS_VEHICULOS.map(st => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                )}
              </Field>
            </div>

            <div className="mt-6 flex justify-end gap-3 border-t border-line pt-4">
              <Button variant="secondary" onClick={() => setIsCreating(false)}>Cancelar</Button>
              <Button variant="primary" onClick={handleSaveCreate}>Registrar vehículo</Button>
            </div>
          </div>
        </div>
      )}

      {/* Panel lateral de despacho */}
      {editingVehiculo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="flota-ot-editar-titulo"
          className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col justify-between overflow-y-auto border-l border-line bg-surface p-6 shadow-2xl"
        >
          <div>
            <div className="mb-6 flex items-center justify-between border-b border-line pb-4">
              <div>
                <span className="font-mono text-sm font-semibold text-ink">{editingVehiculo.patente}</span>
                <h3 id="flota-ot-editar-titulo" className="mt-1 text-base font-semibold text-ink">Despacho del vehículo</h3>
              </div>
              <Button variant="ghost" size="sm" aria-label="Cerrar" onClick={() => setEditingVehiculo(null)}>
                <X aria-hidden="true" className="h-5 w-5" />
              </Button>
            </div>

            <div className="space-y-4">
              <Field label="Estado del vehículo">
                {(id) => (
                  <select
                    id={id}
                    value={editingVehiculo.estado}
                    onChange={(e) => setEditingVehiculo({ ...editingVehiculo, estado: e.target.value as any })}
                    className={selectClass}
                  >
                    {ESTADOS_VEHICULOS.map(st => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                )}
              </Field>

              <Field label="Planta de destino">
                {(id) => (
                  <select
                    id={id}
                    value={editingVehiculo.plantaDestinoId}
                    onChange={(e) => {
                      const p = plantas.find(pl => pl.id === e.target.value);
                      setEditingVehiculo({
                        ...editingVehiculo,
                        plantaDestinoId: e.target.value,
                        plantaDestinoNombre: p ? p.name : ''
                      });
                    }}
                    className={selectClass}
                  >
                    <option value="">Ninguna</option>
                    {plantas.map(p => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                )}
              </Field>

              <Field label="OT vinculada">
                {(id) => (
                  <select
                    id={id}
                    value={editingVehiculo.otVinculada || ''}
                    onChange={(e) => {
                      const selectedOt = ots.find(o => o.codigo === e.target.value);
                      setEditingVehiculo({
                        ...editingVehiculo,
                        otVinculada: e.target.value,
                        plantaDestinoNombre: selectedOt ? selectedOt.plantaNombre : editingVehiculo.plantaDestinoNombre,
                        plantaDestinoId: selectedOt ? selectedOt.plantaId : editingVehiculo.plantaDestinoId
                      });
                    }}
                    className={selectClass}
                  >
                    <option value="">Ninguna</option>
                    {ots.map(o => (
                      <option key={o.codigo} value={o.codigo}>{o.codigo} - {o.plantaNombre} ({o.tipo})</option>
                    ))}
                  </select>
                )}
              </Field>

              <div className="grid grid-cols-2 gap-4">
                <Field label="Conductor">
                  {(id) => (
                    <select
                      id={id}
                      value={editingVehiculo.conductor}
                      onChange={(e) => setEditingVehiculo({ ...editingVehiculo, conductor: e.target.value })}
                      className={selectClass}
                    >
                      {organigrama.map(p => (
                        <option key={p.id} value={p.name}>{p.name}</option>
                      ))}
                    </select>
                  )}
                </Field>

                <Field label="Zona">
                  {(id) => (
                    <select
                      id={id}
                      value={editingVehiculo.zona}
                      onChange={(e) => setEditingVehiculo({ ...editingVehiculo, zona: e.target.value as any })}
                      className={selectClass}
                    >
                      <option value="Norte">Norte</option>
                      <option value="Centro">Centro</option>
                      <option value="Sur">Sur</option>
                    </select>
                  )}
                </Field>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <Field label="Hora de salida">
                  {(id) => (
                    <input
                      id={id}
                      type="text"
                      value={editingVehiculo.horaSalida || ''}
                      onChange={(e) => setEditingVehiculo({ ...editingVehiculo, horaSalida: e.target.value })}
                      className={inputClass}
                    />
                  )}
                </Field>

                <Field label="Llegada estimada">
                  {(id) => (
                    <input
                      id={id}
                      type="text"
                      value={editingVehiculo.horaLlegadaEstimada || ''}
                      onChange={(e) => setEditingVehiculo({ ...editingVehiculo, horaLlegadaEstimada: e.target.value })}
                      className={inputClass}
                    />
                  )}
                </Field>
              </div>

              <Field label="Ruta">
                {(id) => (
                  <input
                    id={id}
                    type="text"
                    value={editingVehiculo.rutaSimulada || ''}
                    onChange={(e) => setEditingVehiculo({ ...editingVehiculo, rutaSimulada: e.target.value })}
                    className={inputClass}
                  />
                )}
              </Field>

              {editingVehiculo.estado === 'Bloqueado' && (
                <Field label="Motivo del bloqueo logístico">
                  {(id) => (
                    <textarea
                      id={id}
                      rows={2}
                      value={editingVehiculo.bloqueoLogistico || ''}
                      onChange={(e) => setEditingVehiculo({ ...editingVehiculo, bloqueoLogistico: e.target.value })}
                      className={`${textareaClass} border-danger/40`}
                      placeholder="Retraso, corte de ruta o falla logística…"
                    />
                  )}
                </Field>
              )}

              {/* Herramientas y repuestos */}
              <div className="space-y-4 rounded-[var(--radius-card)] border border-line bg-surface-raised p-4">
                <div className="flex items-center gap-2 border-b border-line pb-2 text-sm font-semibold text-ink">
                  <Wrench aria-hidden="true" className="h-4 w-4 text-ink-muted" /> Equipamiento para terreno
                </div>

                <div>
                  <div className="text-xs font-medium text-ink-muted">Herramientas cargadas</div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {editingVehiculo.herramientasRequeridas?.map((h, i) => (
                      <span key={i} className="flex items-center gap-1 rounded-full border border-line bg-surface py-0.5 pl-2.5 pr-1 text-xs text-ink">
                        {h}
                        <button
                          type="button"
                          aria-label={`Quitar ${h}`}
                          onClick={() => {
                            const list = editingVehiculo.herramientasRequeridas?.filter((_, idx) => idx !== i) || [];
                            setEditingVehiculo({ ...editingVehiculo, herramientasRequeridas: list });
                          }}
                          className="flex h-6 w-6 items-center justify-center rounded-full text-ink-muted hover:text-ink"
                        >
                          <X aria-hidden="true" className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    ))}
                    {(!editingVehiculo.herramientasRequeridas || editingVehiculo.herramientasRequeridas.length === 0) && <span className="text-xs text-ink-muted">Ninguna</span>}
                  </div>
                  <div className="mt-2 flex gap-2">
                    <label htmlFor="flota-ot-herramienta" className="sr-only">Nueva herramienta</label>
                    <input
                      id="flota-ot-herramienta"
                      type="text"
                      placeholder="Nueva herramienta…"
                      value={inputHerramienta}
                      onChange={(e) => setInputHerramienta(e.target.value)}
                      className={`${inputClass} flex-1`}
                    />
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<Plus />}
                      onClick={() => {
                        if (!inputHerramienta) return;
                        const list = [...(editingVehiculo.herramientasRequeridas || []), inputHerramienta];
                        setEditingVehiculo({ ...editingVehiculo, herramientasRequeridas: list });
                        setInputHerramienta('');
                      }}
                    >
                      Agregar
                    </Button>
                  </div>
                </div>

                <div className="border-t border-line pt-3">
                  <div className="text-xs font-medium text-ink-muted">Repuestos en tránsito</div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {editingVehiculo.repuestosRequeridos?.map((r, i) => (
                      <span key={i} className="flex items-center gap-1 rounded-full border border-line bg-surface py-0.5 pl-2.5 pr-1 text-xs text-ink">
                        {r}
                        <button
                          type="button"
                          aria-label={`Quitar ${r}`}
                          onClick={() => {
                            const list = editingVehiculo.repuestosRequeridos?.filter((_, idx) => idx !== i) || [];
                            setEditingVehiculo({ ...editingVehiculo, repuestosRequeridos: list });
                          }}
                          className="flex h-6 w-6 items-center justify-center rounded-full text-ink-muted hover:text-ink"
                        >
                          <X aria-hidden="true" className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    ))}
                    {(!editingVehiculo.repuestosRequeridos || editingVehiculo.repuestosRequeridos.length === 0) && <span className="text-xs text-ink-muted">Ninguno</span>}
                  </div>
                  <div className="mt-2 flex gap-2">
                    <label htmlFor="flota-ot-repuesto" className="sr-only">Nuevo repuesto</label>
                    <input
                      id="flota-ot-repuesto"
                      type="text"
                      placeholder="Nuevo repuesto…"
                      value={inputRepuesto}
                      onChange={(e) => setInputRepuesto(e.target.value)}
                      className={`${inputClass} flex-1`}
                    />
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<Plus />}
                      onClick={() => {
                        if (!inputRepuesto) return;
                        const list = [...(editingVehiculo.repuestosRequeridos || []), inputRepuesto];
                        setEditingVehiculo({ ...editingVehiculo, repuestosRequeridos: list });
                        setInputRepuesto('');
                      }}
                    >
                      Agregar
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 flex gap-3 border-t border-line pt-6">
            <Button variant="secondary" fullWidth onClick={() => setEditingVehiculo(null)}>Cancelar</Button>
            <Button variant="primary" fullWidth onClick={handleSaveEdit}>Guardar cambios</Button>
          </div>
        </div>
      )}

      {/* Vehículos */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {filteredVehiculos.map((v) => (
          <article
            key={v.id}
            className="flex flex-col justify-between rounded-[var(--radius-card)] border border-line bg-surface p-5"
          >
            <div>
              <div className="mb-3 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-mono text-sm font-semibold text-ink">{v.patente}</span>
                  <h3 className="mt-0.5 text-sm text-ink-muted">{v.modelo}</h3>
                </div>
                <Badge tono={tonoVehiculo(v.estado)} punto>{v.estado}</Badge>
              </div>

              <div className="my-3 space-y-2 border-y border-line py-3 text-sm">
                <div className="flex items-center gap-2 text-ink-muted">
                  <User aria-hidden="true" className="h-4 w-4 shrink-0" /> Conductor: <span className="font-medium text-ink">{v.conductor}</span>
                </div>

                {v.plantaDestinoNombre ? (
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-ink-muted">
                      <MapPin aria-hidden="true" className="h-4 w-4 shrink-0" /> Destino: <span className="font-medium text-ink">{v.plantaDestinoNombre}</span>
                    </div>
                    {v.rutaSimulada && (
                      <div className="flex items-center gap-1.5 pl-6 text-xs text-ink-muted">
                        <Navigation aria-hidden="true" className="h-3.5 w-3.5" /> {v.rutaSimulada}
                      </div>
                    )}
                    <div className="flex items-center gap-1.5 pl-6 text-xs text-ink-muted">
                      <Clock aria-hidden="true" className="h-3.5 w-3.5" /> Salida {v.horaSalida || '—'} · llegada estimada {v.horaLlegadaEstimada || '—'}
                    </div>
                  </div>
                ) : (
                  <div className="pl-6 text-sm text-ink-muted">Sin viaje programado</div>
                )}

                <div className="grid grid-cols-2 gap-2 border-t border-line pt-2 text-xs">
                  <div>
                    <span className="block text-ink-muted">Herramientas</span>
                    <span className="text-ink">{v.herramientasRequeridas?.length || 0} cargadas</span>
                  </div>
                  <div>
                    <span className="block text-ink-muted">Repuestos</span>
                    <span className="text-ink">{v.repuestosRequeridos?.length || 0} en tránsito</span>
                  </div>
                </div>
              </div>

              {v.estado === 'Bloqueado' && v.bloqueoLogistico && (
                <div className="mb-3 flex items-start gap-2 rounded-[var(--radius-control)] border border-danger/30 bg-danger/10 p-2.5 text-sm text-ink">
                  <AlertOctagon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-danger" /> {v.bloqueoLogistico}
                </div>
              )}
            </div>

            {canManage && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                <div className="flex gap-2">
                  {v.estado === 'Disponible' && (
                    <Button variant="secondary" size="sm" icon={<Play />} onClick={() => simulateQuickState(v.id, 'En ruta')}>
                      Iniciar ruta
                    </Button>
                  )}
                  {v.estado === 'En ruta' && (
                    <Button variant="secondary" size="sm" icon={<CheckCircle />} onClick={() => simulateQuickState(v.id, 'En planta')}>
                      Confirmar llegada
                    </Button>
                  )}
                  {v.estado === 'En planta' && (
                    <Button variant="secondary" size="sm" onClick={() => simulateQuickState(v.id, 'Retornando')}>
                      Retornar
                    </Button>
                  )}
                  {(v.estado === 'Retornando' || v.estado === 'Bloqueado' || v.estado === 'Mantención vehículo') && (
                    <Button variant="secondary" size="sm" icon={<RotateCcw />} onClick={() => simulateQuickState(v.id, 'Disponible')}>
                      Liberar
                    </Button>
                  )}
                </div>

                <Button variant="ghost" size="sm" onClick={() => handleEditClick(v)}>
                  Detalle y carga
                </Button>
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
