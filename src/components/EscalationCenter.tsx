/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { notify } from './Toaster';
import {
  AlertTriangle,
  Search,
  ArrowUpRight,
  User,
  PlusCircle,
  MessageSquare,
  CheckCircle,
  Tag,
  MapPin,
  Clock,
  X
} from 'lucide-react';
import { Escalation, OT, OTEstado, Planta, RoleType } from '../types';
import { esActiva, esPausada, transitionOT } from '../domain/otStateMachine';
import PageHeader from './ui/PageHeader';
import Button from './ui/Button';
import { Badge, type Tono } from './ui/StatusBadge';
import { Field, inputClass, selectClass, textareaClass } from './ui/FormSection';

interface EscalationCenterProps {
  escalaciones: Escalation[];
  ots: OT[];
  plantas: Planta[];
  onUpdate: (updated: Escalation[]) => void;
  userRole: string;
  activeUserName: string;
  onAddAuditLog: (accion: string, modulo: string, otCode?: string, plantaName?: string, comentario?: string, criticidad?: any) => void;
  onUpdateOts?: (updatedOts: OT[]) => void;
}

export default function EscalationCenter({
  escalaciones,
  ots,
  plantas,
  onUpdate,
  userRole,
  activeUserName,
  onAddAuditLog,
  onUpdateOts,
}: EscalationCenterProps) {
  /** 17G: el escalamiento pausa (o libera) la OT vinculada vía transitionOT; si no procede, solo se ajusta el bloqueo. */
  const cambiarEstadoOt = (o: OT, to: OTEstado, comentario: string, patch: Partial<OT>): OT => {
    const r = transitionOT(o, to, { usuario: activeUserName, rol: userRole as RoleType, comentario }, patch);
    if (r.ok === false) {
      notify(r.error);
      return { ...o, bloqueada: patch.bloqueada, motivoBloqueo: patch.motivoBloqueo };
    }
    return r.ot;
  };
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [filterEstado, setFilterEstado] = useState<string>('Todos');
  const [filterCriticidad, setFilterCriticidad] = useState<string>('Todas');
  const [filterEscaladoA, setFilterEscaladoA] = useState<string>('Todos');

  const [isCreating, setIsCreating] = useState<boolean>(false);
  const [selectedEscalation, setSelectedEscalation] = useState<Escalation | null>(null);

  // Formulario nuevo escalamiento
  const [newEsc, setNewEsc] = useState<Partial<Escalation>>({
    tipo: 'Actividad sin recurso',
    estado: 'Detectado',
    responsable: '',
    comentario: '',
    otVinculada: '',
    plantaVinculada: '',
    criticidad: 'Media',
    escaladoA: 'Jefe O&M'
  });

  const [commentInput, setCommentInput] = useState<string>('');

  const canManage = ['SUPER_ADMIN_ORBI', 'JEFE_OM', 'COORDINADOR_OM', 'SUPERVISOR_TERRENO', 'HSE', 'CALIDAD'].includes(userRole);

  const ESCALADO_DESTINOS = [
    'Jefe O&M',
    'Gerencia',
    'HSE',
    'Calidad',
    'Planificación',
    'Comisionamiento',
    'Logística / Bodega',
    'Cliente'
  ];

  const TIPOS_RIESGO = [
    'OT crítica vencida',
    'Actividad sin recurso',
    'Coordinador sobrecargado',
    'Supervisor sobrecargado',
    'Repuesto bloqueando ejecución',
    'Vehículo no disponible',
    'Riesgo HSE pendiente',
    'Hallazgo calidad pendiente',
    'Planta con recurrencia de fallas',
    'Riesgo de disponibilidad'
  ];

  const filtered = escalaciones.filter((e) => {
    const matchesSearch =
      e.tipo.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (e.responsable && e.responsable.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (e.comentario && e.comentario.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (e.otVinculada && e.otVinculada.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (e.plantaVinculada && e.plantaVinculada.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesEstado = filterEstado === 'Todos' || e.estado === filterEstado;
    const matchesCriticidad = filterCriticidad === 'Todas' || e.criticidad === filterCriticidad;
    const matchesEscaladoA = filterEscaladoA === 'Todos' || e.escaladoA === filterEscaladoA;

    return matchesSearch && matchesEstado && matchesCriticidad && matchesEscaladoA;
  });

  const handleCreate = () => {
    if (!newEsc.tipo || !newEsc.comentario) {
      notify('Por favor complete la descripción o comentario de la situación de riesgo.');
      return;
    }

    const item: Escalation = {
      id: `ESC-${(escalaciones.length + 1).toString().padStart(3, '0')}`,
      tipo: newEsc.tipo!,
      estado: 'Escalado',
      responsable: newEsc.responsable || activeUserName,
      comentario: newEsc.comentario!,
      otVinculada: newEsc.otVinculada || undefined,
      plantaVinculada: newEsc.plantaVinculada || undefined,
      fechaHora: new Date().toISOString().replace('T', ' ').substring(0, 16),
      criticidad: newEsc.criticidad as any || 'Media',
      escaladoA: newEsc.escaladoA as any || 'Jefe O&M'
    };

    const updated = [item, ...escalaciones];
    onUpdate(updated);
    setIsCreating(false);

    // If an OT is linked, automatically block it in the database
    if (item.otVinculada && onUpdateOts && ots) {
      const updatedOts = ots.map(o => {
        if (o.codigo === item.otVinculada) {
          const motivoBloqueo = `Bloqueado por riesgo escalado (${item.tipo}): ${item.comentario}`;
          if (esPausada(o.estado) || !esActiva(o.estado)) return { ...o, bloqueada: true, motivoBloqueo };
          return cambiarEstadoOt(o, 'Pausada', motivoBloqueo, { bloqueada: true, motivoBloqueo, motivoEsperaCodigo: 'OTRO' });
        }
        return o;
      });
      onUpdateOts(updatedOts);
    }

    // Registrar en auditoría
    onAddAuditLog(
      'Escalamiento creado',
      'Riesgos y Escalamientos',
      item.otVinculada,
      item.plantaVinculada,
      `Escalamiento de riesgo generado: ${item.tipo}. Escalado a: ${item.escaladoA}. Comentario: ${item.comentario}`,
      item.criticidad
    );

    // Reiniciar
    setNewEsc({
      tipo: 'Actividad sin recurso',
      estado: 'Detectado',
      responsable: '',
      comentario: '',
      otVinculada: '',
      plantaVinculada: '',
      criticidad: 'Media',
      escaladoA: 'Jefe O&M'
    });
  };

  const handleUpdateStatus = (escId: string, newStatus: any) => {
    const escItem = escalaciones.find(e => e.id === escId);
    if (!escItem) return;

    const updated = escalaciones.map((e) => {
      if (e.id === escId) {
        return { ...e, estado: newStatus };
      }
      return e;
    });

    onUpdate(updated);
    
    if (selectedEscalation && selectedEscalation.id === escId) {
      setSelectedEscalation({ ...selectedEscalation, estado: newStatus });
    }

    // Propagate resolution of escalation to linked OT
    if (escItem.otVinculada && onUpdateOts && ots) {
      if (newStatus === 'Solucionado' || newStatus === 'Mitigado') {
        const updatedOts = ots.map(o => {
          if (o.codigo === escItem.otVinculada) {
            if (!esPausada(o.estado)) return { ...o, bloqueada: false, motivoBloqueo: undefined };
            return cambiarEstadoOt(o, 'Asignada', `Escalamiento ${escItem.id} ${String(newStatus).toLowerCase()}`, { bloqueada: false, motivoBloqueo: undefined });
          }
          return o;
        });
        onUpdateOts(updatedOts);
      }
    }

    onAddAuditLog(
      'Cambio estado de escalamiento',
      'Riesgos y Escalamientos',
      escItem.otVinculada,
      escItem.plantaVinculada,
      `Escalamiento ${escId} modificado a estado: ${newStatus} por ${activeUserName}.`,
      escItem.criticidad
    );
  };

  const handleAddComment = () => {
    if (!selectedEscalation || !commentInput.trim()) return;

    const updated = escalaciones.map((e) => {
      if (e.id === selectedEscalation.id) {
        return {
          ...e,
          comentario: `${e.comentario}\n[${activeUserName} - ${new Date().toISOString().substring(11, 16)}]: ${commentInput}`
        };
      }
      return e;
    });

    onUpdate(updated);
    
    const target = updated.find(e => e.id === selectedEscalation.id);
    if (target) setSelectedEscalation(target);

    onAddAuditLog(
      'Comentario de Escalamiento',
      'Riesgos y Escalamientos',
      selectedEscalation.otVinculada,
      selectedEscalation.plantaVinculada,
      `Nuevo comentario en Escalamiento ${selectedEscalation.id}: ${commentInput}`,
      selectedEscalation.criticidad
    );

    setCommentInput('');
  };


  const TONO_ESTADO: Record<string, Tono> = {
    'Cerrado': 'neutral',
    'Resuelto': 'ok',
    'Escalado': 'danger',
    'En gestión': 'warn',
    'En revisión': 'info',
    'Detectado': 'info',
  };

  const TONO_CRITICIDAD: Record<string, Tono> = {
    'Crítica': 'danger',
    'Alta': 'warn',
    'Media': 'info',
    'Baja': 'neutral',
  };

  const filtroControl = 'flex flex-col gap-1';
  const filtroLabel = 'text-xs font-medium text-ink-muted';

  return (
    <div className="space-y-6">
      <PageHeader
        titulo="Riesgos y Escalamientos"
        migas={['Inicio', 'Riesgos y Escalamientos']}
        registros={filtered.length}
        acciones={
          canManage ? (
            <Button variant="primary" icon={<PlusCircle />} onClick={() => setIsCreating(true)}>
              Registrar riesgo
            </Button>
          ) : undefined
        }
      >
        <p className="text-sm text-ink-muted">
          Desviaciones críticas, bloqueos de ejecución, sobrecargas de personal y riesgos operativos.
        </p>
      </PageHeader>

      {/* FILTROS */}
      <div className="grid grid-cols-1 gap-4 rounded-[var(--radius-card)] border border-line bg-surface p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className={filtroControl}>
          <label htmlFor="esc-buscar" className={filtroLabel}>Buscar</label>
          <div className="relative">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
            <input
              id="esc-buscar"
              type="text"
              placeholder="Tipo, planta, OT, responsable…"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className={`${inputClass} pl-9`}
            />
          </div>
        </div>

        <div className={filtroControl}>
          <label htmlFor="esc-estado" className={filtroLabel}>Estado</label>
          <select id="esc-estado" value={filterEstado} onChange={(e) => setFilterEstado(e.target.value)} className={selectClass}>
            <option value="Todos">Todos los estados</option>
            <option value="Detectado">Detectado</option>
            <option value="En revisión">En revisión</option>
            <option value="Escalado">Escalado</option>
            <option value="En gestión">En gestión</option>
            <option value="Resuelto">Resuelto</option>
            <option value="Cerrado">Cerrado</option>
          </select>
        </div>

        <div className={filtroControl}>
          <label htmlFor="esc-criticidad" className={filtroLabel}>Criticidad</label>
          <select id="esc-criticidad" value={filterCriticidad} onChange={(e) => setFilterCriticidad(e.target.value)} className={selectClass}>
            <option value="Todas">Todas las criticidades</option>
            <option value="Baja">Baja</option>
            <option value="Media">Media</option>
            <option value="Alta">Alta</option>
            <option value="Crítica">Crítica</option>
          </select>
        </div>

        <div className={filtroControl}>
          <label htmlFor="esc-destino" className={filtroLabel}>Escalado a</label>
          <select id="esc-destino" value={filterEscaladoA} onChange={(e) => setFilterEscaladoA(e.target.value)} className={selectClass}>
            <option value="Todos">Todos los destinatarios</option>
            {ESCALADO_DESTINOS.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>
      </div>

      {/* LISTA Y DETALLE */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          {filtered.length === 0 ? (
            <div className="rounded-[var(--radius-card)] border border-line bg-surface p-10 text-center text-sm text-ink-muted">
              No hay riesgos ni escalamientos con estos filtros.
            </div>
          ) : (
            filtered.map((e) => {
              const activo = selectedEscalation?.id === e.id;
              return (
                <button
                  type="button"
                  key={e.id}
                  onClick={() => setSelectedEscalation(e)}
                  aria-pressed={activo}
                  className={`block w-full rounded-[var(--radius-card)] border bg-surface p-5 text-left transition-colors hover:bg-surface-raised ${
                    activo ? 'border-accent' : 'border-line'
                  }`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-ink-muted">{e.id}</span>
                        <Badge tono={TONO_ESTADO[e.estado] ?? 'neutral'} punto>{e.estado}</Badge>
                        <span className="flex items-center gap-1 text-xs text-ink-muted">
                          <Clock aria-hidden="true" className="h-3.5 w-3.5" /> {e.fechaHora}
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold leading-snug text-ink">{e.tipo}</h3>
                      <p className="line-clamp-2 text-sm leading-relaxed text-ink-muted">{e.comentario}</p>

                      <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-ink-muted">
                        {e.otVinculada && (
                          <span className="inline-flex items-center gap-1 font-mono text-ink">
                            <Tag aria-hidden="true" className="h-3.5 w-3.5 text-ink-subtle" /> {e.otVinculada}
                          </span>
                        )}
                        {e.plantaVinculada && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin aria-hidden="true" className="h-3.5 w-3.5 text-ink-subtle" /> {e.plantaVinculada}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <User aria-hidden="true" className="h-3.5 w-3.5 text-ink-subtle" /> Reporta: {e.responsable}
                        </span>
                      </div>
                    </div>

                    <div className="shrink-0 space-y-2 text-right">
                      <div className="text-xs text-ink-muted">Escalado a</div>
                      <div className="inline-flex items-center gap-1 text-sm font-semibold text-ink">
                        <ArrowUpRight aria-hidden="true" className="h-4 w-4 text-danger" /> {e.escaladoA}
                      </div>
                      <div>
                        <Badge tono={TONO_CRITICIDAD[e.criticidad] ?? 'neutral'}>{e.criticidad}</Badge>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* DETALLE LATERAL */}
        <aside aria-label="Detalle del escalamiento" className="self-start rounded-[var(--radius-card)] border border-line bg-surface p-5">
          {selectedEscalation ? (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
                <div className="min-w-0">
                  <span className="font-mono text-xs text-ink-muted">{selectedEscalation.id}</span>
                  <h3 className="mt-1 text-base font-semibold text-ink">{selectedEscalation.tipo}</h3>
                </div>
                <Button variant="ghost" size="sm" aria-label="Cerrar detalle" onClick={() => setSelectedEscalation(null)}>
                  <X aria-hidden="true" className="h-4 w-4" />
                </Button>
              </div>

              <dl className="grid grid-cols-2 gap-4 rounded-[var(--radius-control)] border border-line bg-surface-raised p-3 text-sm">
                <div>
                  <dt className="text-xs text-ink-muted">Fecha de reporte</dt>
                  <dd className="mt-0.5 font-medium text-ink">{selectedEscalation.fechaHora}</dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-muted">Escalado a</dt>
                  <dd className="mt-0.5 font-medium text-ink">{selectedEscalation.escaladoA}</dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-muted">Criticidad</dt>
                  <dd className="mt-1">
                    <Badge tono={TONO_CRITICIDAD[selectedEscalation.criticidad] ?? 'neutral'}>{selectedEscalation.criticidad}</Badge>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-muted">Estado</dt>
                  <dd className="mt-1">
                    <Badge tono={TONO_ESTADO[selectedEscalation.estado] ?? 'neutral'} punto>{selectedEscalation.estado}</Badge>
                  </dd>
                </div>
              </dl>

              <div className="space-y-1">
                <div className="text-xs font-medium text-ink-muted">Bitácora de comentarios</div>
                <div className="max-h-[220px] overflow-y-auto whitespace-pre-wrap rounded-[var(--radius-control)] border border-line bg-surface-raised p-3 text-sm leading-relaxed text-ink">
                  {selectedEscalation.comentario}
                </div>
              </div>

              {canManage && (
                <div className="space-y-4">
                  <div className="flex gap-2">
                    <label htmlFor="esc-comentario" className="sr-only">Agregar comentario a la bitácora</label>
                    <input
                      id="esc-comentario"
                      type="text"
                      placeholder="Agregar comentario a la bitácora…"
                      value={commentInput}
                      onChange={(e) => setCommentInput(e.target.value)}
                      className={`${inputClass} flex-1`}
                      onKeyDown={(e) => e.key === 'Enter' && handleAddComment()}
                    />
                    <Button variant="secondary" icon={<MessageSquare />} onClick={handleAddComment} aria-label="Agregar comentario" />
                  </div>

                  <div className="flex flex-wrap gap-2 border-t border-line pt-4">
                    {selectedEscalation.estado !== 'En gestión' && (
                      <Button variant="secondary" size="sm" onClick={() => handleUpdateStatus(selectedEscalation.id, 'En gestión')}>
                        Tomar en gestión
                      </Button>
                    )}
                    {selectedEscalation.estado !== 'Resuelto' && (
                      <Button variant="secondary" size="sm" icon={<CheckCircle />} onClick={() => handleUpdateStatus(selectedEscalation.id, 'Resuelto')}>
                        Marcar resuelto
                      </Button>
                    )}
                    {selectedEscalation.estado !== 'Cerrado' && (
                      <Button variant="ghost" size="sm" onClick={() => handleUpdateStatus(selectedEscalation.id, 'Cerrado')}>
                        Cerrar ficha
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className="py-8 text-center text-sm text-ink-muted">
              Seleccione un riesgo de la lista para ver la bitácora, agregar comentarios o cambiar su estado.
            </p>
          )}
        </aside>
      </div>

      {/* NUEVO ESCALAMIENTO */}
      {isCreating && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="esc-nuevo-titulo"
            className="w-full max-w-lg overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-line px-6 py-4">
              <h3 id="esc-nuevo-titulo" className="flex items-center gap-2 text-base font-semibold text-ink">
                <AlertTriangle aria-hidden="true" className="h-5 w-5 text-danger" /> Registrar riesgo o escalamiento
              </h3>
              <Button variant="ghost" size="sm" aria-label="Cerrar" onClick={() => setIsCreating(false)}>
                <X aria-hidden="true" className="h-5 w-5" />
              </Button>
            </div>

            <div className="space-y-4 p-6">
              <Field label="Tipo de riesgo o desviación">
                {(id) => (
                  <select id={id} value={newEsc.tipo} onChange={(e) => setNewEsc({ ...newEsc, tipo: e.target.value })} className={selectClass}>
                    {TIPOS_RIESGO.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                )}
              </Field>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Escalar a">
                  {(id) => (
                    <select id={id} value={newEsc.escaladoA} onChange={(e) => setNewEsc({ ...newEsc, escaladoA: e.target.value as any })} className={selectClass}>
                      {ESCALADO_DESTINOS.map((d) => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                  )}
                </Field>

                <Field label="Criticidad">
                  {(id) => (
                    <select id={id} value={newEsc.criticidad} onChange={(e) => setNewEsc({ ...newEsc, criticidad: e.target.value as any })} className={selectClass}>
                      <option value="Baja">Baja</option>
                      <option value="Media">Media</option>
                      <option value="Alta">Alta</option>
                      <option value="Crítica">Crítica</option>
                    </select>
                  )}
                </Field>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="OT vinculada (opcional)">
                  {(id) => (
                    <select
                      id={id}
                      value={newEsc.otVinculada}
                      onChange={(e) => {
                        const ot = ots.find(o => o.codigo === e.target.value);
                        setNewEsc({
                          ...newEsc,
                          otVinculada: e.target.value,
                          plantaVinculada: ot ? ot.plantaNombre : ''
                        });
                      }}
                      className={selectClass}
                    >
                      <option value="">Ninguna</option>
                      {ots.map((o) => (
                        <option key={o.codigo} value={o.codigo}>{o.codigo} - {o.plantaNombre}</option>
                      ))}
                    </select>
                  )}
                </Field>

                <Field label="Planta vinculada (opcional)">
                  {(id) => (
                    <select id={id} value={newEsc.plantaVinculada} onChange={(e) => setNewEsc({ ...newEsc, plantaVinculada: e.target.value })} className={selectClass}>
                      <option value="">Ninguna</option>
                      {plantas.map((p) => (
                        <option key={p.id} value={p.name}>{p.name}</option>
                      ))}
                    </select>
                  )}
                </Field>
              </div>

              <Field label="Descripción de la situación y acciones propuestas">
                {(id) => (
                  <textarea
                    id={id}
                    rows={4}
                    placeholder="Desviación observada, impacto estimado y qué apoyo se requiere del área escalada…"
                    value={newEsc.comentario}
                    onChange={(e) => setNewEsc({ ...newEsc, comentario: e.target.value })}
                    className={textareaClass}
                  />
                )}
              </Field>

              <div className="mt-6 flex justify-end gap-3 border-t border-line pt-4">
                <Button variant="secondary" onClick={() => setIsCreating(false)}>Cancelar</Button>
                <Button variant="primary" onClick={handleCreate}>Confirmar escalamiento</Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
