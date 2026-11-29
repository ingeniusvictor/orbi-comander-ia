/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { notify } from './Toaster';
import {
  Search,
  Briefcase,
  Layers,
  MapPin,
  Clock,
  UserCheck,
  UserX,
  Star,
  X,
  Plus,
  Pencil,
  AlertTriangle,
} from 'lucide-react';
import { RecursoPersona, OT, Escalation } from '../types';
import PageHeader from './ui/PageHeader';
import Button from './ui/Button';
import { Badge, type Tono } from './ui/StatusBadge';
import { Field, inputClass, selectClass } from './ui/FormSection';

interface PeopleResourceProps {
  personas: RecursoPersona[];
  onUpdate: (updatedPersonas: RecursoPersona[]) => void;
  userRole: string;
  ots?: OT[];
  onUpdateOts?: (updatedOts: OT[]) => void;
  onAddAuditLog?: (accion: string, modulo: string, otCode?: string, plantaName?: string, comentario?: string, criticidad?: 'Baja' | 'Media' | 'Alta' | 'Crítica') => void;
  escalaciones?: Escalation[];
  onUpdateEscalaciones?: (updatedEscalaciones: Escalation[]) => void;
}

export default function PeopleResource({
  personas = [],
  onUpdate,
  userRole,
  ots = [],
  onUpdateOts,
  onAddAuditLog,
  escalaciones = [],
  onUpdateEscalaciones,
}: PeopleResourceProps) {
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [filterZona, setFilterZona] = useState<string>('Todas');
  const [filterEstado, setFilterEstado] = useState<string>('Todos');
  const [editingPersona, setEditingPersona] = useState<RecursoPersona | null>(null);
  const [newCompetencia, setNewCompetencia] = useState<string>('');

  const canManage = ['SUPER_ADMIN_ORBI', 'JEFE_OM', 'COORDINADOR_OM'].includes(userRole);

  const ESTADOS_DISPONIBILIDAD = [
    'Disponible',
    'En terreno',
    'En ruta',
    'En oficina',
    'En descanso',
    'En capacitación',
    'No disponible'
  ];

  const filteredPersonas = personas.filter((p) => {
    const matchesSearch =
      p.nombre.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.rol.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.competencias.some(c => c.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesZona = filterZona === 'Todas' || p.zona === filterZona || p.zona === 'Todas';
    const matchesEstado = filterEstado === 'Todos' || p.estadoDisponibilidad === filterEstado;

    return matchesSearch && matchesZona && matchesEstado;
  });

  const handleEditClick = (p: RecursoPersona) => {
    if (!canManage) return;
    setEditingPersona({ ...p });
    setNewCompetencia('');
  };

  const handleSaveEdit = () => {
    if (!editingPersona) return;
    const oldPersona = personas.find(p => p.id === editingPersona.id);
    const updated = personas.map(p => p.id === editingPersona.id ? editingPersona : p);
    onUpdate(updated);

    if (onAddAuditLog) {
      onAddAuditLog(
        `Ficha de personal actualizada`,
        'Personas y Carga de Trabajo',
        undefined,
        undefined,
        `Se actualizaron los datos del recurso humano: ${editingPersona.nombre} (${editingPersona.rol}). Estado: ${editingPersona.estadoDisponibilidad}. Carga: ${editingPersona.cargaSemanal}%.`,
        editingPersona.cargaSemanal > 90 ? 'Alta' : 'Baja'
      );
    }

    // Auto-escalate if workload becomes excessive upon saving
    if (editingPersona.cargaSemanal > 90 && (!oldPersona || oldPersona.cargaSemanal <= 90) && onUpdateEscalaciones) {
      const newEscalation: Escalation = {
        id: `ESC-P-${Date.now().toString().substring(8)}`,
        tipo: editingPersona.rol === 'COORDINADOR_OM' ? 'Coordinador sobrecargado' : 'Supervisor sobrecargado',
        estado: 'Detectado',
        responsable: editingPersona.nombre,
        comentario: `Se detecta una sobrecarga crítica automática en el recurso humano ${editingPersona.nombre} (${editingPersona.rol}). Carga semanal registrada: ${editingPersona.cargaSemanal}%.`,
        fechaHora: new Date().toISOString().replace('T', ' ').substring(0, 16),
        criticidad: 'Alta',
        escaladoA: 'Jefe O&M'
      };
      onUpdateEscalaciones([newEscalation, ...escalaciones]);
    }

    setEditingPersona(null);
  };

  const togglePersonaActivo = (id: string) => {
    if (!canManage) return;
    const target = personas.find(p => p.id === id);
    if (!target) return;

    const updated = personas.map(p => {
      if (p.id === id) {
        return { ...p, activo: !p.activo };
      }
      return p;
    });
    onUpdate(updated);

    if (onAddAuditLog) {
      onAddAuditLog(
        `Estado de activación cambiado`,
        'Personas y Carga de Trabajo',
        undefined,
        undefined,
        `Se cambió el estado de activación de ${target.nombre} a: ${!target.activo ? 'Activo' : 'Inactivo'}.`,
        'Baja'
      );
    }
  };

  const handleEscalarSobrecarga = (persona: RecursoPersona) => {
    if (!onUpdateEscalaciones || !onAddAuditLog) return;
    
    const newEscalation: Escalation = {
      id: `ESC-P-${Date.now().toString().substring(8)}`,
      tipo: persona.rol === 'COORDINADOR_OM' ? 'Coordinador sobrecargado' : 'Supervisor sobrecargado',
      estado: 'Detectado',
      responsable: persona.nombre,
      comentario: `Se detecta una sobrecarga crítica en el recurso humano ${persona.nombre} (${persona.rol}). Carga semanal actual registrada: ${persona.cargaSemanal}%. Horas planificadas: ${persona.hhPlanificadas} Hrs.`,
      fechaHora: new Date().toISOString().replace('T', ' ').substring(0, 16),
      criticidad: persona.cargaSemanal > 100 ? 'Crítica' : 'Alta',
      escaladoA: 'Jefe O&M'
    };

    onUpdateEscalaciones([newEscalation, ...escalaciones]);
    
    onAddAuditLog(
      `Sobrecarga de personal escalada`,
      'Personas y Carga de Trabajo',
      undefined,
      undefined,
      `Se generó un ticket de riesgo en el Risk Center para gestionar el exceso de carga laboral de ${persona.nombre} (${persona.cargaSemanal}%).`,
      persona.cargaSemanal > 100 ? 'Crítica' : 'Alta'
    );
    
    notify(`Se ha escalado con éxito la sobrecarga laboral de ${persona.nombre} a Riesgos y Escalamientos.`);
  };

  const tonoDisponibilidad = (estado: string): Tono => {
    if (estado === 'Disponible' || estado === 'En oficina') return 'ok';
    if (estado === 'En terreno' || estado === 'En ruta') return 'info';
    if (estado === 'En descanso' || estado === 'En capacitación') return 'neutral';
    if (estado === 'No disponible') return 'danger';
    return 'neutral';
  };

  return (
    <div className="space-y-6">
      <PageHeader
        titulo="Personas y Carga de Trabajo"
        migas={['Inicio', 'Personas y Carga de Trabajo']}
        registros={filteredPersonas.length}
      >
        <p className="text-sm text-ink-muted text-pretty">
          Disponibilidad, carga semanal, zona asignada y competencias técnicas del personal O&amp;M.
        </p>
      </PageHeader>

      {/* Filtros */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label htmlFor="personas-buscar" className="mb-1 block text-xs font-medium text-ink-muted">Buscar</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" aria-hidden="true" />
            <input
              id="personas-buscar"
              type="text"
              placeholder="Nombre, rol o competencia"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className={`${inputClass} pl-9`}
            />
          </div>
        </div>

        <div>
          <label htmlFor="personas-zona" className="mb-1 block text-xs font-medium text-ink-muted">Zona</label>
          <select
            id="personas-zona"
            value={filterZona}
            onChange={(e) => setFilterZona(e.target.value)}
            className={selectClass}
          >
            <option value="Todas">Todas las zonas</option>
            <option value="Norte">Zona Norte</option>
            <option value="Centro">Zona Centro</option>
            <option value="Sur">Zona Sur</option>
          </select>
        </div>

        <div>
          <label htmlFor="personas-estado" className="mb-1 block text-xs font-medium text-ink-muted">Disponibilidad</label>
          <select
            id="personas-estado"
            value={filterEstado}
            onChange={(e) => setFilterEstado(e.target.value)}
            className={selectClass}
          >
            <option value="Todos">Todos los estados</option>
            {ESTADOS_DISPONIBILIDAD.map(est => (
              <option key={est} value={est}>{est}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Editor lateral */}
      {editingPersona && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="persona-editor-titulo"
          className="fixed inset-y-0 right-0 z-50 w-full max-w-md bg-surface border-l border-line shadow-2xl p-6 overflow-y-auto flex flex-col justify-between"
        >
          <div className="space-y-6">
            <div className="flex justify-between items-start gap-3 pb-4 border-b border-line">
              <div className="min-w-0">
                <span className="font-mono text-xs text-ink-muted">{editingPersona.id}</span>
                <h2 id="persona-editor-titulo" className="text-lg font-semibold text-ink mt-0.5">{editingPersona.nombre}</h2>
              </div>
              <Button variant="ghost" size="sm" aria-label="Cerrar" onClick={() => setEditingPersona(null)} icon={<X />} />
            </div>

            <div className="space-y-4">
              <Field label="Estado de disponibilidad">
                {(id) => (
                  <select
                    id={id}
                    value={editingPersona.estadoDisponibilidad}
                    onChange={(e) => setEditingPersona({ ...editingPersona, estadoDisponibilidad: e.target.value as any })}
                    className={selectClass}
                  >
                    {ESTADOS_DISPONIBILIDAD.map(st => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                )}
              </Field>

              <div className="grid grid-cols-2 gap-4">
                <Field label="Zona operacional">
                  {(id) => (
                    <select
                      id={id}
                      value={editingPersona.zona}
                      onChange={(e) => setEditingPersona({ ...editingPersona, zona: e.target.value as any })}
                      className={selectClass}
                    >
                      <option value="Norte">Zona Norte</option>
                      <option value="Centro">Zona Centro</option>
                      <option value="Sur">Zona Sur</option>
                      <option value="Todas">Todas</option>
                    </select>
                  )}
                </Field>

                <Field label="Carga semanal (%)">
                  {(id) => (
                    <input
                      id={id}
                      type="number"
                      value={editingPersona.cargaSemanal}
                      onChange={(e) => setEditingPersona({ ...editingPersona, cargaSemanal: parseInt(e.target.value) || 0 })}
                      className={inputClass}
                      min="0"
                      max="150"
                    />
                  )}
                </Field>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <Field label="HH planificadas">
                  {(id) => (
                    <input
                      id={id}
                      type="number"
                      value={editingPersona.hhPlanificadas}
                      onChange={(e) => setEditingPersona({ ...editingPersona, hhPlanificadas: parseInt(e.target.value) || 0 })}
                      className={inputClass}
                    />
                  )}
                </Field>

                <Field label="HH registradas">
                  {(id) => (
                    <input
                      id={id}
                      type="number"
                      value={editingPersona.hhReales}
                      onChange={(e) => setEditingPersona({ ...editingPersona, hhReales: parseInt(e.target.value) || 0 })}
                      className={inputClass}
                    />
                  )}
                </Field>
              </div>

              <Field label="Jefatura directa">
                {(id) => (
                  <input
                    id={id}
                    type="text"
                    value={editingPersona.jefaturaDirecta || ''}
                    onChange={(e) => setEditingPersona({ ...editingPersona, jefaturaDirecta: e.target.value })}
                    className={inputClass}
                  />
                )}
              </Field>

              {/* Competencias */}
              <div className="bg-surface-raised p-4 border border-line rounded-[var(--radius-card)] space-y-3">
                <h3 className="text-sm font-semibold text-ink flex items-center gap-1.5">
                  <Star className="h-4 w-4 text-ink-muted" aria-hidden="true" /> Competencias y certificaciones
                </h3>

                <div className="flex flex-wrap gap-1.5">
                  {(editingPersona.competencias || []).map((comp, i) => (
                    <span key={i} className="inline-flex items-center gap-1 rounded-full border border-line bg-surface pl-2.5 pr-1 py-0.5 text-xs text-ink">
                      {comp}
                      <button
                        type="button"
                        aria-label={`Quitar ${comp}`}
                        onClick={() => {
                          const list = (editingPersona.competencias || []).filter((_, idx) => idx !== i);
                          setEditingPersona({ ...editingPersona, competencias: list });
                        }}
                        className="rounded-full p-0.5 text-ink-muted hover:text-danger"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </span>
                  ))}
                  {(!editingPersona.competencias || editingPersona.competencias.length === 0) && (
                    <span className="text-sm text-ink-muted">Ninguna registrada</span>
                  )}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    aria-label="Nueva competencia"
                    placeholder="Agregar competencia"
                    value={newCompetencia}
                    onChange={(e) => setNewCompetencia(e.target.value)}
                    className={`${inputClass} flex-1`}
                  />
                  <Button
                    variant="secondary"
                    icon={<Plus />}
                    onClick={() => {
                      if (!newCompetencia) return;
                      const list = [...editingPersona.competencias, newCompetencia];
                      setEditingPersona({ ...editingPersona, competencias: list });
                      setNewCompetencia('');
                    }}
                  >
                    Agregar
                  </Button>
                </div>
              </div>
            </div>
          </div>

          <div className="flex gap-3 pt-6 mt-6 border-t border-line">
            <Button variant="secondary" fullWidth onClick={() => setEditingPersona(null)}>
              Cancelar
            </Button>
            <Button variant="primary" fullWidth onClick={handleSaveEdit}>
              Guardar cambios
            </Button>
          </div>
        </div>
      )}

      {/* Personas */}
      {filteredPersonas.length === 0 && (
        <p className="rounded-[var(--radius-card)] border border-line bg-surface p-6 text-sm text-ink-muted">
          No hay personas que coincidan con los filtros.
        </p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredPersonas.map((p) => {
          const sobrecarga = p.cargaSemanal > 90;
          return (
            <article
              key={p.id}
              className={`bg-surface border border-line rounded-[var(--radius-card)] p-5 flex flex-col justify-between ${
                !p.activo ? 'opacity-60' : ''
              }`}
            >
              <div>
                <div className="flex justify-between items-start gap-3 mb-4">
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-ink flex items-center gap-1.5">
                      <Briefcase className="h-4 w-4 text-ink-muted shrink-0" aria-hidden="true" /> {p.nombre}
                    </h2>
                    <span className="text-xs text-ink-muted block mt-0.5">{p.rol}</span>
                  </div>

                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <Badge tono={tonoDisponibilidad(p.estadoDisponibilidad)} punto>
                      {p.estadoDisponibilidad}
                    </Badge>
                    {!p.activo && <Badge tono="neutral">Inactivo</Badge>}
                  </div>
                </div>

                <dl className="space-y-2 text-sm py-4 border-y border-line">
                  <div className="flex items-center justify-between gap-3">
                    <dt className="flex items-center gap-1.5 text-ink-muted"><Layers className="h-3.5 w-3.5" aria-hidden="true" /> Jefatura directa</dt>
                    <dd className="text-ink font-medium text-right">{p.jefaturaDirecta || 'Sin asignar'}</dd>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <dt className="flex items-center gap-1.5 text-ink-muted"><MapPin className="h-3.5 w-3.5" aria-hidden="true" /> Zona asignada</dt>
                    <dd className="text-ink font-medium">{p.zona}</dd>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <dt className="flex items-center gap-1.5 text-ink-muted"><Clock className="h-3.5 w-3.5" aria-hidden="true" /> HH planificadas</dt>
                    <dd className="text-ink tabular-nums">{p.hhPlanificadas} h</dd>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <dt className="flex items-center gap-1.5 text-ink-muted"><Clock className="h-3.5 w-3.5" aria-hidden="true" /> HH registradas</dt>
                    <dd className="text-ink tabular-nums">{p.hhReales} h</dd>
                  </div>

                  <div className="space-y-1.5 pt-2">
                    <div className="flex justify-between">
                      <dt className="text-ink-muted">Carga semanal</dt>
                      <dd className={`tabular-nums ${sobrecarga ? 'text-danger font-semibold' : 'text-ink'}`}>{p.cargaSemanal}%</dd>
                    </div>
                    <div
                      className="w-full bg-surface-raised h-1.5 rounded-full overflow-hidden"
                      role="progressbar"
                      aria-label={`Carga semanal de ${p.nombre}`}
                      aria-valuenow={p.cargaSemanal}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div
                        className={`h-full rounded-full ${sobrecarga ? 'bg-danger' : 'bg-accent'}`}
                        style={{ width: `${Math.min(p.cargaSemanal, 100)}%` }}
                      />
                    </div>
                  </div>
                </dl>

                {/* Competencias */}
                <div className="pt-4 space-y-2">
                  <h3 className="text-xs font-medium text-ink-muted">Competencias</h3>
                  <div className="flex flex-wrap gap-1.5">
                    {(p.competencias || []).map((comp, idx) => (
                      <React.Fragment key={idx}><Badge tono="neutral">{comp}</Badge></React.Fragment>
                    ))}
                    {(!p.competencias || p.competencias.length === 0) && (
                      <span className="text-xs text-ink-muted">Ninguna registrada</span>
                    )}
                  </div>
                </div>
              </div>

              {canManage && (
                <div className="pt-4 mt-4 border-t border-line flex gap-2 justify-between flex-wrap">
                  <div className="flex gap-2 flex-wrap">
                    <Button
                      size="sm"
                      variant={p.activo ? 'ghost' : 'secondary'}
                      icon={p.activo ? <UserX /> : <UserCheck />}
                      onClick={() => togglePersonaActivo(p.id)}
                    >
                      {p.activo ? 'Desactivar' : 'Activar'}
                    </Button>

                    {p.cargaSemanal > 80 && p.activo && (
                      <Button
                        size="sm"
                        variant="danger"
                        icon={<AlertTriangle />}
                        onClick={() => handleEscalarSobrecarga(p)}
                        title="Escalar la sobrecarga a Riesgos y Escalamientos"
                      >
                        Escalar sobrecarga
                      </Button>
                    )}
                  </div>

                  <Button size="sm" variant="secondary" icon={<Pencil />} onClick={() => handleEditClick(p)}>
                    Editar ficha
                  </Button>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
