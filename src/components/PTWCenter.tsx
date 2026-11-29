/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { confirmar, pedirTexto } from './Dialogo';
import { notify } from './Toaster';
import Button, { buttonClass } from './ui/Button';
import { Badge, type Tono } from './ui/StatusBadge';
import { inputClass, selectClass, textareaClass } from './ui/FormSection';

const TONO_PTW: Record<string, Tono> = {
  'Pendiente apertura': 'info',
  'Apertura firmada': 'info',
  'En ejecución': 'warn',
  'En revisión supervisor': 'accent',
  Aprobado: 'ok',
  'Rechazado / corregir': 'danger',
};
import { api, isNetworkError } from '../data/serverSync';
import {
  CheckCircle2,
  FileText,
  Search,
  Plus,
  Filter,
  CheckCircle,
  Clock,
  User,
  Users,
  Activity,
  AlertTriangle,
  Award,
  Check,
  X,
  PlusCircle,
  Calendar,
  Layers,
  MapPin,
  ClipboardList,
  ShieldAlert,
  ArrowRight,
  FileCheck,
  RotateCcw,
  UserCheck,
  Trash2,
  Lock,
  Download,
  CheckSquare,
  Square,
  AlertCircle,
  Smartphone
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { OT, Planta, OrganigramaNode, PTW, PTWEstado, RoleType } from '../types';
import { esPorEjecutar, transitionOT } from '../domain/otStateMachine';

interface PTWCenterProps {
  ptws: PTW[];
  ots: OT[];
  plantas: Planta[];
  organigrama: OrganigramaNode[];
  onUpdatePtws: (updatedPtws: PTW[]) => void;
  onUpdateOts: (updatedOts: OT[]) => void;
  userRole: string;
  activeUserName: string;
  onAddAuditLog: (
    accion: string,
    modulo: string,
    otCode?: string,
    plantaName?: string,
    comentario?: string,
    criticidad?: 'Baja' | 'Media' | 'Alta' | 'Crítica'
  ) => void;
}

export default function PTWCenter({
  ptws = [],
  ots = [],
  plantas = [],
  organigrama = [],
  onUpdatePtws,
  onUpdateOts,
  userRole,
  activeUserName,
  onAddAuditLog
}: PTWCenterProps) {
  // Filtros y búsquedas
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedPlanta, setSelectedPlanta] = useState('Todas');
  const [selectedEstado, setSelectedEstado] = useState<string>('Todos');

  // Control de modales y vistas
  const [selectedPtw, setSelectedPtw] = useState<PTW | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  // Formulario de creación
  const [newPtw, setNewPtw] = useState<Partial<PTW>>({
    id: '',
    codigo: '',
    otCodigos: [],
    tecnicos: [],
    plantaId: '',
    plantaNombre: '',
    tipoTrabajo: '',
    fechaInicio: '',
    fechaFin: '',
    lugar: '',
    equipoIntervenir: '',
    alcance: '',
    observaciones: '',
    requiereAST: true,
    astAsociadoId: '',
    astAsociadoComentario: '',
    estado: 'Borrador'
  });

  // Filtros de OTs disponibles para vincular en el form
  const [availableOtsForPlanta, setAvailableOtsForPlanta] = useState<OT[]>([]);
  const [selectedOtsInForm, setSelectedOtsInForm] = useState<string[]>([]);
  const [newTechnicianInput, setNewTechnicianInput] = useState('');

  // Firma electrónica temporales
  const [techSignatureName, setTechSignatureName] = useState('');
  const [supSignatureName, setSupSignatureName] = useState('');
  const [finalComments, setFinalComments] = useState('');

  // Determinar si el usuario es supervisor o de oficina central (Supervisor/Jefe/Coordinador/HSE)
  const isSupervisor = [
    'SUPER_ADMIN_ORBI',
    'JEFE_OM',
    'COORDINADOR_OM',
    'SUPERVISOR_TERRENO',
    'HSE'
  ].includes(userRole);

  const isTechnician = ['TECNICO_OM', 'INGENIERO_OM'].includes(userRole);

  /** 17G: con el permiso abierto, la OT por ejecutar pasa a "En progreso" vía transitionOT; si no procede, queda igual. */
  const iniciarOtPorPermiso = (ot: OT, codigoPermiso: string): OT => {
    const r = transitionOT(ot, 'En progreso', { usuario: activeUserName, rol: userRole as RoleType, comentario: `Permiso ${codigoPermiso} abierto` });
    return r.ok ? r.ot : ot;
  };

  // Actualizar OTs disponibles al cambiar de planta en formulario
  useEffect(() => {
    if (newPtw.plantaId) {
      const selectedPlt = plantas.find(p => p.id === newPtw.plantaId);
      const filtered = ots.filter(ot => ot.plantaId === newPtw.plantaId);
      setAvailableOtsForPlanta(filtered);
      
      setNewPtw(prev => ({
        ...prev,
        plantaNombre: selectedPlt ? selectedPlt.name : ''
      }));
    } else {
      setAvailableOtsForPlanta([]);
    }
  }, [newPtw.plantaId, plantas, ots]);

  // Manejar el autocompletado del formulario al seleccionar una OT primaria
  const handleSelectPrimaryOtInForm = (otCodigo: string) => {
    const selectedOtObj = ots.find(ot => ot.codigo === otCodigo);
    if (selectedOtObj) {
      // 17E: el número del permiso ya no se inventa aquí: lo entrega el servidor al guardar
      
      // Obtener técnicos sugeridos de la OT
      const techList = selectedOtObj.tecnicoAsignado && selectedOtObj.tecnicoAsignado !== 'No asignado'
        ? [selectedOtObj.tecnicoAsignado]
        : selectedOtObj.responsable 
          ? [selectedOtObj.responsable]
          : [];

      setNewPtw(prev => ({
        ...prev,
        codigo: '',
        id: '',
        plantaId: selectedOtObj.plantaId,
        plantaNombre: selectedOtObj.plantaNombre,
        tipoTrabajo: selectedOtObj.tipo === 'Preventiva' ? 'Mantenimiento Preventivo' : 'Mantenimiento Correctivo',
        fechaInicio: selectedOtObj.fechaInicio ? `${selectedOtObj.fechaInicio} 08:30` : '2026-07-07 08:30',
        fechaFin: selectedOtObj.fechaLimite ? `${selectedOtObj.fechaLimite} 17:30` : '2026-07-15 17:30',
        lugar: selectedOtObj.activo || 'Área de inversores',
        equipoIntervenir: selectedOtObj.activo || 'Inversores SMA',
        alcance: selectedOtObj.observaciones || '',
        tecnicos: techList,
        requiereAST: selectedOtObj.requiereAST !== undefined ? selectedOtObj.requiereAST : true,
        astAsociadoId: ''
      }));

      setSelectedOtsInForm([otCodigo]);
    }
  };

  // Agregar técnico a lista de cuadrilla
  const handleAddTechnician = () => {
    if (newTechnicianInput.trim() && !newPtw.tecnicos?.includes(newTechnicianInput.trim())) {
      setNewPtw(prev => ({
        ...prev,
        tecnicos: [...(prev.tecnicos || []), newTechnicianInput.trim()]
      }));
      setNewTechnicianInput('');
    }
  };

  const handleRemoveTechnician = (tech: string) => {
    setNewPtw(prev => ({
      ...prev,
      tecnicos: (prev.tecnicos || []).filter(t => t !== tech)
    }));
  };

  // 17E: crear el permiso con su número oficial (portal O&M) o el contador local del servidor
  const [guardandoPtw, setGuardandoPtw] = useState(false);
  const handleSavePtw = async () => {
    if (!newPtw.plantaId || selectedOtsInForm.length === 0) {
      notify('Completa la planta y al menos una OT vinculada.');
      return;
    }
    setGuardandoPtw(true);
    let numero: { codigo: string; fuente: 'portal' | 'local' };
    try {
      numero = await api('/ptw/numero', {
        method: 'POST',
        body: JSON.stringify({ plantaId: newPtw.plantaId, otCodigos: selectedOtsInForm, tecnicos: newPtw.tecnicos, fechaInicio: newPtw.fechaInicio, fechaFin: newPtw.fechaFin }),
      });
    } catch (error) {
      notify(isNetworkError(error) ? 'Se necesita señal para obtener el número del permiso. Inténtalo de nuevo con conexión.' : `No se pudo obtener el número del permiso: ${(error as Error).message}`);
      return;
    } finally {
      setGuardandoPtw(false);
    }
    if (ptws.some(p => p.codigo === numero.codigo)) {
      notify(`El número ${numero.codigo} ya existe en ORBI. Avisa a administración antes de continuar.`);
      return;
    }

    const ptwRecord: PTW = {
      id: numero.codigo,
      codigo: numero.codigo,
      numeracion: numero.fuente,
      otCodigos: selectedOtsInForm,
      tecnicos: newPtw.tecnicos && newPtw.tecnicos.length > 0 ? newPtw.tecnicos : ['Personal de Terreno'],
      plantaId: newPtw.plantaId,
      plantaNombre: newPtw.plantaNombre || 'Planta',
      tipoTrabajo: newPtw.tipoTrabajo || 'Mantenimiento General',
      fechaInicio: newPtw.fechaInicio || '2026-07-07 08:30',
      fechaFin: newPtw.fechaFin || '2026-07-15 17:30',
      lugar: newPtw.lugar || 'Campo Solar',
      equipoIntervenir: newPtw.equipoIntervenir || 'Módulos/Inversores',
      alcance: newPtw.alcance || 'Alcance de trabajos',
      observaciones: newPtw.observaciones || '',
      requiereAST: !!newPtw.requiereAST,
      astAsociadoId: newPtw.astAsociadoId || (newPtw.requiereAST ? `${numero.codigo}-AST` : ''),
      astAsociadoComentario: newPtw.astAsociadoComentario || '',
      estado: 'Pendiente apertura', // Por defecto directo a pendiente de firmas de apertura
      creadoPor: activeUserName,
      creadoFecha: new Date().toISOString().replace('T', ' ').substring(0, 16)
    };

    const updatedPtws = [ptwRecord, ...ptws];
    onUpdatePtws(updatedPtws);

    // Actualizar también las OTs asociadas para indicar que tienen permiso vinculado
    const updatedOts = ots.map(ot => {
      if (selectedOtsInForm.includes(ot.codigo)) {
        return {
          ...ot,
          permisoTrabajoNumero: ptwRecord.codigo,
          requierePermisoTrabajo: true
        };
      }
      return ot;
    });
    onUpdateOts(updatedOts);

    onAddAuditLog(
      'Creación Permiso Trabajo',
      'PTW Center',
      selectedOtsInForm[0],
      ptwRecord.plantaNombre,
      `Se creó el permiso de trabajo ${ptwRecord.codigo} (${numero.fuente === 'portal' ? 'numeración oficial' : 'numeración local'}) asociado a las OTs: ${selectedOtsInForm.join(', ')}`,
      'Media'
    );

    setIsCreating(false);
    // Reset form
    setNewPtw({
      id: '',
      codigo: '',
      otCodigos: [],
      tecnicos: [],
      plantaId: '',
      plantaNombre: '',
      tipoTrabajo: '',
      fechaInicio: '',
      fechaFin: '',
      lugar: '',
      equipoIntervenir: '',
      alcance: '',
      observaciones: '',
      requiereAST: true,
      astAsociadoId: '',
      astAsociadoComentario: '',
      estado: 'Borrador'
    });
    setSelectedOtsInForm([]);
  };

  // Eliminar permiso
  const handleDeletePtw = async (ptwId: string) => {
    if (await confirmar({ titulo: `¿Eliminar el permiso ${ptwId}?`, mensaje: 'No se puede deshacer.', accion: 'Eliminar', peligro: true })) {
      const updated = ptws.filter(p => p.id !== ptwId);
      onUpdatePtws(updated);
      onAddAuditLog('Eliminación Permiso', 'PTW Center', undefined, undefined, `Se eliminó el permiso ${ptwId}`, 'Alta');
    }
  };

  // Filtrado de la lista de permisos
  const filteredPtws = ptws.filter(ptw => {
    const matchesSearch =
      ptw.codigo.toLowerCase().includes(searchTerm.toLowerCase()) ||
      ptw.plantaNombre.toLowerCase().includes(searchTerm.toLowerCase()) ||
      ptw.tecnicos.some(t => t.toLowerCase().includes(searchTerm.toLowerCase())) ||
      ptw.tipoTrabajo.toLowerCase().includes(searchTerm.toLowerCase()) ||
      ptw.otCodigos.some(ot => ot.includes(searchTerm));

    const matchesPlanta = selectedPlanta === 'Todas' || ptw.plantaId === selectedPlanta;
    const matchesEstado = selectedEstado === 'Todos' || ptw.estado === selectedEstado;

    return matchesSearch && matchesPlanta && matchesEstado;
  });

  // Métricas del dashboard
  const totalPtws = ptws.length;
  const enEjecucionCount = ptws.filter(p => p.estado === 'En ejecución').length;
  const pendientesAprobacionCount = ptws.filter(p => p.estado === 'En revisión supervisor').length;
  const aprobadosCount = ptws.filter(p => p.estado === 'Aprobado').length;

  // Acciones de firmas en el visualizador (Mock)
  const handleSignOpeningTech = (ptw: PTW) => {
    if (!techSignatureName.trim()) {
      notify('Por favor ingrese el nombre para firmar.');
      return;
    }
    const updated = ptws.map(p => {
      if (p.id === ptw.id) {
        const nextEstado: PTWEstado = p.firmaAperturaSupervisor ? 'En ejecución' : 'Apertura firmada';
        return {
          ...p,
          firmaAperturaTecnico: techSignatureName,
          firmaAperturaTecnicoFecha: new Date().toISOString().replace('T', ' ').substring(0, 16),
          estado: nextEstado
        };
      }
      return p;
    });
    onUpdatePtws(updated);
    
    // Si el permiso pasa a en ejecución, las OTs vinculadas por ejecutar pasan a "En progreso"
    const isNowExecuting = updated.find(p => p.id === ptw.id)?.estado === 'En ejecución';
    if (isNowExecuting) {
      const updatedOts = ots.map(ot => {
        if (ptw.otCodigos.includes(ot.codigo) && esPorEjecutar(ot.estado)) {
          return iniciarOtPorPermiso(ot, ptw.codigo);
        }
        return ot;
      });
      onUpdateOts(updatedOts);
    }

    onAddAuditLog(
      'Firma Apertura Técnico',
      'PTW Center',
      ptw.otCodigos[0],
      ptw.plantaNombre,
      `Técnico ${techSignatureName} firmó apertura de PTS ${ptw.codigo}`,
      'Baja'
    );
    
    setTechSignatureName('');
    // Actualizar detalle
    setSelectedPtw(updated.find(p => p.id === ptw.id) || null);
  };

  const handleSignOpeningSupervisor = (ptw: PTW) => {
    if (!supSignatureName.trim()) {
      notify('Por favor ingrese el nombre para firmar.');
      return;
    }
    const updated = ptws.map(p => {
      if (p.id === ptw.id) {
        const nextEstado: PTWEstado = p.firmaAperturaTecnico ? 'En ejecución' : 'Apertura firmada';
        return {
          ...p,
          firmaAperturaSupervisor: supSignatureName,
          firmaAperturaSupervisorFecha: new Date().toISOString().replace('T', ' ').substring(0, 16),
          estado: nextEstado
        };
      }
      return p;
    });
    onUpdatePtws(updated);

    const isNowExecuting = updated.find(p => p.id === ptw.id)?.estado === 'En ejecución';
    if (isNowExecuting) {
      const updatedOts = ots.map(ot => {
        if (ptw.otCodigos.includes(ot.codigo) && esPorEjecutar(ot.estado)) {
          return iniciarOtPorPermiso(ot, ptw.codigo);
        }
        return ot;
      });
      onUpdateOts(updatedOts);
    }

    onAddAuditLog(
      'Firma Apertura Supervisor',
      'PTW Center',
      ptw.otCodigos[0],
      ptw.plantaNombre,
      `Supervisor ${supSignatureName} firmó apertura de PTS ${ptw.codigo}`,
      'Baja'
    );

    setSupSignatureName('');
    setSelectedPtw(updated.find(p => p.id === ptw.id) || null);
  };

  const handleSignClosingTech = (ptw: PTW) => {
    if (!techSignatureName.trim()) {
      notify('Por favor ingrese el nombre para firmar.');
      return;
    }
    const updated = ptws.map(p => {
      if (p.id === ptw.id) {
        return {
          ...p,
          firmaCierreTecnico: techSignatureName,
          firmaCierreTecnicoFecha: new Date().toISOString().replace('T', ' ').substring(0, 16),
          comentariosFinales: finalComments || p.comentariosFinales,
          estado: 'En revisión supervisor' as const // Al firmar cierre el técnico, va a revisión
        };
      }
      return p;
    });
    onUpdatePtws(updated);

    onAddAuditLog(
      'Firma Cierre Técnico',
      'PTW Center',
      ptw.otCodigos[0],
      ptw.plantaNombre,
      `Técnico ${techSignatureName} firmó cierre de PTS ${ptw.codigo} y envió a revisión supervisor`,
      'Media'
    );

    setTechSignatureName('');
    setFinalComments('');
    setSelectedPtw(updated.find(p => p.id === ptw.id) || null);
  };

  const handleApprovePtw = (ptw: PTW) => {
    const updated = ptws.map(p => {
      if (p.id === ptw.id) {
        return {
          ...p,
          firmaCierreSupervisor: activeUserName,
          firmaCierreSupervisorFecha: new Date().toISOString().replace('T', ' ').substring(0, 16),
          estado: 'Aprobado' as const,
          listoSharePoint: true // Marca para SharePoint Router
        };
      }
      return p;
    });
    onUpdatePtws(updated);

    onAddAuditLog(
      'Aprobación Permiso Trabajo',
      'PTW Center',
      ptw.otCodigos[0],
      ptw.plantaNombre,
      `Supervisor ${activeUserName} aprobó y cerró PTS ${ptw.codigo}. Listo para SharePoint Router.`,
      'Alta'
    );

    setSelectedPtw(updated.find(p => p.id === ptw.id) || null);
  };

  const handleRejectPtw = async (ptw: PTW) => {
    const reason = await pedirTexto({ titulo: `Devolver el permiso ${ptw.id}`, etiqueta: 'Motivo de la devolución', minimo: 5, largo: true, accion: 'Devolver' });
    if (reason === null) return; // Cancelado

    const updated = ptws.map(p => {
      if (p.id === ptw.id) {
        return {
          ...p,
          estado: 'Rechazado / corregir' as const,
          comentariosFinales: `Rechazado por supervisor: ${reason}`
        };
      }
      return p;
    });
    onUpdatePtws(updated);

    onAddAuditLog(
      'Rechazo Permiso Trabajo',
      'PTW Center',
      ptw.otCodigos[0],
      ptw.plantaNombre,
      `Supervisor devolvió PTS ${ptw.codigo}. Motivo: ${reason}`,
      'Media'
    );

    setSelectedPtw(updated.find(p => p.id === ptw.id) || null);
  };

  return (
    <div className="space-y-6">

      {/* ENCABEZADO DE SECCIÓN (la página ya tiene título: Órdenes de trabajo) */}
      <div className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-end">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-ink">Permisos de trabajo (PT/AST)</h2>
          <p className="mt-1 max-w-3xl text-sm text-ink-muted">
            Permisos de trabajo y análisis de seguridad (AST) ligados a las órdenes de trabajo, con firmas de apertura y cierre.
          </p>
        </div>

        {isSupervisor && (
          <Button variant="primary" icon={<PlusCircle />} onClick={() => setIsCreating(true)}>
            Crear permiso de trabajo
          </Button>
        )}
      </div>

      {/* RESUMEN */}
      {!isTechnician && (
        <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            { label: 'Permisos', valor: totalPtws, tono: 'text-ink', icono: <FileText className="h-5 w-5" /> },
            { label: 'En ejecución', valor: enEjecucionCount, tono: 'text-warn', icono: <Activity className="h-5 w-5" /> },
            { label: 'En revisión del supervisor', valor: pendientesAprobacionCount, tono: 'text-info', icono: <Clock className="h-5 w-5" /> },
            { label: 'Aprobados', valor: aprobadosCount, tono: 'text-ok', icono: <FileCheck className="h-5 w-5" /> },
          ].map(k => (
            <div key={k.label} className="flex items-center justify-between rounded-[var(--radius-card)] border border-line bg-surface p-4">
              <div>
                <dt className="text-sm text-ink-muted">{k.label}</dt>
                <dd className={`mt-1 font-display text-2xl font-semibold tabular-nums ${k.tono}`}>{k.valor}</dd>
              </div>
              <span aria-hidden="true" className="text-ink-muted">{k.icono}</span>
            </div>
          ))}
        </dl>
      )}

      {/* CONTENIDO PRINCIPAL: LISTADO & VISUALIZADOR */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">

        {/* COLUMNA IZQUIERDA: BUSCADOR Y LISTA DE PERMISOS */}
        <div className="space-y-4 lg:col-span-5">

          <div className="space-y-3 rounded-[var(--radius-card)] border border-line bg-surface p-4">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-ink-muted">Buscar</span>
              <span className="relative block">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
                <input
                  type="search"
                  placeholder="Código, técnico, OT o planta"
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  className={`${inputClass} pl-9`}
                />
              </span>
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-ink-muted">Planta</span>
                <select value={selectedPlanta} onChange={e => setSelectedPlanta(e.target.value)} className={selectClass}>
                  <option value="Todas">Todas</option>
                  {plantas.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-medium text-ink-muted">Estado</span>
                <select value={selectedEstado} onChange={e => setSelectedEstado(e.target.value)} className={selectClass}>
                  <option value="Todos">Todos</option>
                  <option value="Pendiente apertura">Pendiente apertura</option>
                  <option value="Apertura firmada">Apertura firmada</option>
                  <option value="En ejecución">En ejecución</option>
                  <option value="En revisión supervisor">En revisión supervisor</option>
                  <option value="Aprobado">Aprobado</option>
                  <option value="Rechazado / corregir">Rechazado</option>
                </select>
              </label>
            </div>
          </div>

          <section aria-labelledby="ptw-lista" className="max-h-[640px] overflow-hidden overflow-y-auto rounded-[var(--radius-card)] border border-line bg-surface">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h3 id="ptw-lista" className="text-sm font-semibold text-ink">Permisos registrados</h3>
              <span className="text-sm text-ink-muted tabular-nums">{filteredPtws.length}</span>
            </div>

            {filteredPtws.length === 0 ? (
              <div className="space-y-2 p-8 text-center">
                <AlertCircle className="mx-auto h-8 w-8 text-ink-muted" aria-hidden="true" />
                <p className="text-sm text-ink-muted">Ningún permiso de trabajo coincide con los filtros.</p>
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {filteredPtws.map(ptw => {
                  const isSelected = selectedPtw?.id === ptw.id;
                  return (
                    <li key={ptw.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedPtw(ptw)}
                        aria-pressed={isSelected}
                        className={`relative block w-full space-y-2 px-4 py-4 text-left transition-colors hover:bg-surface-raised ${isSelected ? 'bg-accent/5' : ''}`}
                      >
                        {isSelected && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-[3px] bg-accent" />}
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-sm font-semibold text-ink">{ptw.codigo}</span>
                              <Badge tono={TONO_PTW[ptw.estado] || 'neutral'} punto>{ptw.estado}</Badge>
                            </div>
                            <div className="mt-1 flex items-center gap-1 text-sm text-ink-muted">
                              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{ptw.plantaNombre}</span>
                            </div>
                          </div>
                          <span className="shrink-0 text-xs text-ink-muted tabular-nums">{ptw.fechaInicio.split(' ')[0]}</span>
                        </div>
                        <div className="truncate text-sm font-medium text-ink">{ptw.tipoTrabajo}</div>
                        <div className="space-y-0.5 text-xs text-ink-muted">
                          <div className="truncate">OT: <span className="">{ptw.otCodigos.join(', ')}</span></div>
                          <div className="truncate">Técnicos: {ptw.tecnicos.join(', ')}</div>
                        </div>
                        <div className="flex items-center justify-between border-t border-line pt-2 text-xs text-ink-muted">
                          <span>Inicio: {ptw.fechaInicio}</span>
                          <span className="flex items-center gap-2">
                            {ptw.firmaAperturaTecnico && <span className="inline-flex items-center gap-1 text-ok"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />Apertura</span>}
                            {ptw.firmaCierreTecnico && <span className="inline-flex items-center gap-1 text-info"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />Cierre</span>}
                          </span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        {/* COLUMNA DERECHA: DOCUMENT VIEW & SIGNATURE FLOWS */}
        <div className="lg:col-span-7">
          
          {!selectedPtw ? (
            <div className="bg-surface-raised p-12 rounded-[var(--radius-control)] border border-line text-center h-full flex flex-col justify-center items-center space-y-4">
              <div className="h-14 w-14 rounded-full bg-surface flex items-center justify-center border border-line text-ink-muted">
                <FileText className="h-7 w-7" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-ink">Detalle del permiso</h3>
                <p className="text-xs text-ink-muted mt-1 max-w-sm mx-auto">
                  Seleccione un permiso de trabajo de la lista de la izquierda para revisar firmas, alcance, requerimientos AST e historial.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              
              {/* CONTROLES DE ESTADOS RÁPIDOS PARA TÉCNICO EN TERRENO */}
              {isTechnician && (
                <div className="bg-surface border border-ok/20 p-4 rounded-[var(--radius-control)] space-y-3">
                  <div className="flex items-center gap-2">
                    <Smartphone className="h-5 w-5 text-ok" />
                    <div>
                      <h4 className="text-sm font-semibold text-ink">Firmas en terreno</h4>
                      <p className="text-xs text-ink-muted">Técnico activo: {activeUserName}</p>
                    </div>
                  </div>

                  {selectedPtw.estado === 'Pendiente apertura' && (
                    <div className="space-y-3 bg-surface-raised p-3 rounded-lg border border-line">
                      <span className="text-sm font-semibold text-ink block">1. Verificaciones de seguridad antes de abrir</span>
                      
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-ink">
                        <div className="flex items-center gap-2">
                          <CheckCircle className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                          <span>EPP completo y en buen estado</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <CheckCircle className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                          <span>Procedimiento LOTO ejecutado</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <CheckCircle className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                          <span>AST firmado en terreno</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <CheckCircle className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                          <span>Radio comunicación disponible</span>
                        </div>
                      </div>

                      <div className="border-t border-line pt-3 flex gap-2">
                        <input
                          type="text"
                          placeholder="Nombre para firma de apertura"
                          value={techSignatureName}
                          onChange={e => setTechSignatureName(e.target.value)}
                          className="bg-surface border border-line text-xs text-ink px-3 py-1.5 rounded-lg outline-none flex-1 focus:border-ok/50 placeholder:text-ink-muted"
                        />
                        <button
                          onClick={() => handleSignOpeningTech(selectedPtw)}
                          className={buttonClass('primary', 'sm')}
                        >
                          Firmar Apertura
                        </button>
                      </div>
                    </div>
                  )}

                  {selectedPtw.estado === 'En ejecución' && (
                    <div className="space-y-3 bg-surface-raised p-3 rounded-lg border border-line">
                      <span className="text-sm font-semibold text-ink block">2. Término y cierre del trabajo</span>
                      
                      <div className="text-xs text-ink-muted leading-relaxed">
                        Confirme que el área quedó limpia, sin herramientas sueltas, y los disyuntores de seguridad se re-establecieron adecuadamente.
                      </div>

                      <div className="space-y-2">
                        <textarea
                          placeholder="Comentarios finales de terreno (ej. Todo operando sin alarmas)"
                          value={finalComments}
                          onChange={e => setFinalComments(e.target.value)}
                          className={textareaClass}
                        />
                        <div className="flex gap-2">
                          <input
                            type="text"
                            placeholder="Nombre para firma de cierre"
                            value={techSignatureName}
                            onChange={e => setTechSignatureName(e.target.value)}
                            className="bg-surface border border-line text-xs text-ink px-3 py-1.5 rounded-lg outline-none flex-1 focus:border-ok/50 placeholder:text-ink-muted"
                          />
                          <button
                            onClick={() => handleSignClosingTech(selectedPtw)}
                            className={buttonClass('primary', 'sm')}
                          >
                            Firmar Cierre
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {selectedPtw.estado === 'En revisión supervisor' && (
                    <div className="p-3 bg-surface-raised rounded-lg border border-line text-xs text-ink-muted text-center">
                      ⏳ Trabajo finalizado y firmado por terreno. Esperando revisión y firmas de supervisor.
                    </div>
                  )}

                  {selectedPtw.estado === 'Aprobado' && (
                    <div className="p-3 bg-ok/10 rounded-lg border border-ok/20 text-xs text-ok text-center flex items-center justify-center gap-1.5">
                      <CheckCircle className="h-4 w-4" /> Permiso Aprobado. Documento listo para archivo SharePoint.
                    </div>
                  )}
                </div>
              )}

              {/* CONTROLES DE ESTADOS PARA SUPERVISOR / HSE */}
              {isSupervisor && (
                <div className="bg-surface border border-line p-4 rounded-[var(--radius-control)] space-y-3">
                  <div className="flex items-center gap-2">
                    <UserCheck className="h-5 w-5 text-info" />
                    <div>
                      <h4 className="text-sm font-semibold text-ink">Revisión del supervisor</h4>
                      <p className="text-xs text-ink-muted">Revisa: {activeUserName}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {/* Firma de Apertura por Supervisor si está pendiente */}
                    {selectedPtw.estado === 'Pendiente apertura' && !selectedPtw.firmaAperturaSupervisor && (
                      <div className="flex gap-2 w-full bg-surface-raised p-2.5 rounded-lg border border-line">
                        <input
                          type="text"
                          placeholder="Nombre supervisor para autorizar apertura"
                          value={supSignatureName}
                          onChange={e => setSupSignatureName(e.target.value)}
                          className="bg-surface border border-line text-xs text-ink px-3 py-1.5 rounded-lg outline-none flex-1 focus:border-info/50 placeholder:text-ink-muted"
                        />
                        <button
                          onClick={() => handleSignOpeningSupervisor(selectedPtw)}
                          className={buttonClass('primary', 'sm')}
                        >
                          Firmar Apertura
                        </button>
                      </div>
                    )}

                    {/* Acciones para revisión del cierre de terreno */}
                    {selectedPtw.estado === 'En revisión supervisor' && (
                      <div className="w-full space-y-3 bg-surface-raised p-3 rounded-lg border border-line">
                        <span className="text-sm font-semibold text-ink block">Revisión de documentos y cierre técnico</span>
                        
                        <div className="text-xs text-ink-muted leading-relaxed">
                          Técnico firmó el término del permiso. Revise el alcance abajo, verifique las firmas de terreno, y apruebe el ruteo a SharePoint Router.
                        </div>

                        <div className="flex gap-2 pt-1">
                          <button
                            onClick={() => handleApprovePtw(selectedPtw)}
                            className={buttonClass('primary', 'md', 'flex-1')}
                          >
                            <Check className="h-3.5 w-3.5" /> Aprobar PTS y Enviar a SharePoint
                          </button>
                          <button
                            onClick={() => handleRejectPtw(selectedPtw)}
                            className={buttonClass('danger', 'md', 'flex-1')}
                          >
                            <X className="h-3.5 w-3.5" /> Devolver / Corregir
                          </button>
                        </div>
                      </div>
                    )}

                    {selectedPtw.estado === 'Aprobado' && (
                      <div className="p-3 bg-ok/10 rounded-lg border border-ok/20 text-xs text-ok w-full flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <CheckCircle className="h-4 w-4" /> Aprobado: queda listo para la carpeta «04 - Permisos de Trabajo».
                        </span>
                        <span className="bg-surface border border-line text-ink-muted px-2 py-0.5 rounded text-xs">
                          Respaldo simulado
                        </span>
                      </div>
                    )}

                    {selectedPtw.estado === 'Rechazado / corregir' && (
                      <div className="p-3 bg-danger/10 rounded-lg border border-danger/20 text-xs text-danger w-full">
                        Devuelto a terreno: Esperando que el técnico corrija y vuelva a firmar.
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* DOCUMENT LAYOUT (TRITEC-INTERVENTO O&M FORMAT MOCK) */}
              <div className="bg-white text-slate-950 rounded-2xl p-6 shadow-2xl border border-slate-300 font-sans text-left relative overflow-hidden select-text">
                
                {/* DECORACIÓN MARCA DE AGUA */}
                <div className="absolute inset-0 opacity-[0.02] flex items-center justify-center pointer-events-none select-none">
                  <div className="text-[120px] font-black rotate-45 tracking-widest">TRITEC</div>
                </div>

                {/* LOGO Y ENCABEZADO */}
                <div className="border-b-2 border-slate-900 pb-4 flex justify-between items-start">
                  <div>
                    <h3 className="text-sm font-black tracking-widest text-slate-900">TRITEC-INTERVENTO</h3>
                    <p className="text-[9px] font-mono font-bold tracking-widest text-slate-500 leading-none">OPERATION &amp; MAINTENANCE</p>
                  </div>
                  <div className="text-right">
                    <span className="bg-slate-900 text-white text-[9px] font-bold font-mono px-2 py-1 rounded">
                      FORMULARIO PTS-01
                    </span>
                    <div className="text-xs font-mono font-black text-slate-900 mt-1.5">{selectedPtw.codigo}</div>
                  </div>
                </div>

                {/* TÍTULO DEL DOCUMENTO */}
                <div className="my-5 text-center">
                  <h1 className="text-base font-black tracking-tight text-slate-900 uppercase">
                    PERMISO DE TRABAJO SEGURO (PTS)
                  </h1>
                  <p className="text-[10px] text-slate-500 font-mono mt-0.5 uppercase tracking-wide">
                    Autorización de Seguridad para Actividades en Instalaciones Fotovoltaicas
                  </p>
                </div>

                {/* SECCIÓN 1: IDENTIFICACIÓN DEL TRABAJO */}
                <div className="space-y-2 border border-slate-300 rounded-lg p-3 bg-slate-50 mb-4">
                  <h4 className="text-[11px] font-black tracking-wide text-slate-900 uppercase border-b border-slate-300 pb-1 flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-slate-900"></span> 1. Identificación del Trabajo y Ubicación
                  </h4>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[10px] font-mono text-slate-800">
                    <div>
                      <span className="text-slate-500 block text-[9px]">PLANTA / PARQUE SOLAR:</span>
                      <strong className="text-slate-950 font-bold">{selectedPtw.plantaNombre}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[9px]">LUGAR / SECTOR ESPECÍFICO:</span>
                      <strong className="text-slate-950 font-bold">{selectedPtw.lugar}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[9px]">FECHA/HORA ESTIMADA INICIO:</span>
                      <strong className="text-slate-950 font-bold">{selectedPtw.fechaInicio}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[9px]">FECHA/HORA ESTIMADA TÉRMINO:</span>
                      <strong className="text-slate-950 font-bold">{selectedPtw.fechaFin}</strong>
                    </div>
                    <div className="col-span-2">
                      <span className="text-slate-500 block text-[9px]">TIPO DE TRABAJO PRINCIPAL:</span>
                      <strong className="text-slate-950 font-bold">{selectedPtw.tipoTrabajo}</strong>
                    </div>
                    <div className="col-span-2">
                      <span className="text-slate-500 block text-[9px]">ORDENES DE TRABAJO (OT) VINCULADAS:</span>
                      <div className="flex gap-1.5 mt-0.5">
                        {(selectedPtw.otCodigos || []).map(code => (
                          <span key={code} className="bg-slate-200 text-slate-800 px-1.5 py-0.5 rounded text-[8.5px] font-black border border-slate-300">
                            {code}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* SECCIÓN 2: ALCANCE Y EQUIPOS */}
                <div className="space-y-2 border border-slate-300 rounded-lg p-3 bg-slate-50 mb-4">
                  <h4 className="text-[11px] font-black tracking-wide text-slate-900 uppercase border-b border-slate-300 pb-1 flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-slate-900"></span> 2. Alcance Detallado y Equipos a Intervenir
                  </h4>
                  <div className="text-[10px] text-slate-800 space-y-2">
                    <div>
                      <span className="text-slate-500 block text-[9px]">ALCANCE OPERACIONAL:</span>
                      <p className="leading-relaxed whitespace-pre-line bg-white p-2 rounded border border-slate-200 font-mono text-[9.5px]">
                        {selectedPtw.alcance}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[9px]">EQUIPO / COMPONENTE PRINCIPAL A INTERVENIR:</span>
                      <strong className="text-slate-950 font-bold font-mono text-[9.5px]">{selectedPtw.equipoIntervenir}</strong>
                    </div>
                  </div>
                </div>

                {/* SECCIÓN 3: ANALISIS DE SEGURIDAD Y CUADRILLA */}
                <div className="space-y-2 border border-slate-300 rounded-lg p-3 bg-slate-50 mb-4">
                  <h4 className="text-[11px] font-black tracking-wide text-slate-900 uppercase border-b border-slate-300 pb-1 flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-slate-900"></span> 3. Análisis de Riesgos y Personal Autorizado
                  </h4>
                  <div className="grid grid-cols-2 gap-4 text-[10px] text-slate-800">
                    <div>
                      <span className="text-slate-500 block text-[9px]">REQUIERE ANÁLISIS SEGURO AST:</span>
                      <strong className="text-slate-950 font-bold">{selectedPtw.requiereAST ? 'SÍ (OBLIGATORIO)' : 'NO'}</strong>
                      {selectedPtw.requiereAST && (
                        <div className="mt-1 bg-white p-1.5 rounded border border-slate-200 text-[8.5px] font-mono leading-tight">
                          <div>AST ID: {selectedPtw.astAsociadoId || '—'}</div>
                          {selectedPtw.astAsociadoComentario && <div className="text-slate-500 mt-0.5">{selectedPtw.astAsociadoComentario}</div>}
                        </div>
                      )}
                    </div>

                    <div>
                      <span className="text-slate-500 block text-[9px]">CUADRILLA / TÉCNICOS AUTORIZADOS:</span>
                      <ul className="list-disc list-inside mt-0.5 space-y-0.5 font-mono text-[9.5px]">
                        {(selectedPtw.tecnicos || []).map(t => (
                          <li key={t} className="text-slate-950 font-bold">{t}</li>
                        ))}
                      </ul>
                    </div>

                    {selectedPtw.observaciones && (
                      <div className="col-span-2">
                        <span className="text-slate-500 block text-[9px]">RECOMENDACIONES GENERALES Y LOTO:</span>
                        <p className="bg-amber-50 text-amber-950 p-2 rounded border border-amber-200 leading-normal text-[9px] font-mono">
                          ⚠️ {selectedPtw.observaciones}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* SECCIÓN 4: FIRMAS DE APERTURA (MOCK) */}
                <div className="border border-slate-300 rounded-lg p-3 bg-slate-50 mb-4">
                  <h4 className="text-[11px] font-black tracking-wide text-slate-900 uppercase border-b border-slate-300 pb-1 mb-2.5 flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-slate-900"></span> 4. Firmas de Apertura de Actividad
                  </h4>
                  <div className="grid grid-cols-2 gap-4 text-[10px] font-mono">
                    <div className="border border-slate-200 bg-white p-2.5 rounded-lg flex flex-col justify-between h-24">
                      <span className="text-slate-500 text-[8px] uppercase block">TÉCNICO EJECUTOR / CUADRILLA:</span>
                      {selectedPtw.firmaAperturaTecnico ? (
                        <div className="text-center py-2">
                          <span className="font-serif italic font-black text-slate-800 text-sm tracking-wide bg-slate-100/40 px-2.5 py-1 rounded border border-slate-200">
                            {selectedPtw.firmaAperturaTecnico}
                          </span>
                          <span className="block text-[8px] text-slate-400 mt-1.5">{selectedPtw.firmaAperturaTecnicoFecha}</span>
                        </div>
                      ) : (
                        <span className="text-slate-300 text-center block my-auto text-[9px] italic font-mono">[Firma Apertura Pendiente]</span>
                      )}
                    </div>

                    <div className="border border-slate-200 bg-white p-2.5 rounded-lg flex flex-col justify-between h-24">
                      <span className="text-slate-500 text-[8px] uppercase block">SUPERVISOR DE TERRENO / HSE:</span>
                      {selectedPtw.firmaAperturaSupervisor ? (
                        <div className="text-center py-2">
                          <span className="font-serif italic font-black text-slate-800 text-sm tracking-wide bg-slate-100/40 px-2.5 py-1 rounded border border-slate-200">
                            {selectedPtw.firmaAperturaSupervisor}
                          </span>
                          <span className="block text-[8px] text-slate-400 mt-1.5">{selectedPtw.firmaAperturaSupervisorFecha}</span>
                        </div>
                      ) : (
                        <span className="text-slate-300 text-center block my-auto text-[9px] italic font-mono">[Firma Apertura Pendiente]</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* SECCIÓN 5: FIRMAS DE CIERRE DE ACTIVIDAD (MOCK) */}
                <div className="border border-slate-300 rounded-lg p-3 bg-slate-50">
                  <h4 className="text-[11px] font-black tracking-wide text-slate-900 uppercase border-b border-slate-300 pb-1 mb-2.5 flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-slate-900"></span> 5. Firmas de Cierre y Conclusión
                  </h4>
                  <div className="grid grid-cols-2 gap-4 text-[10px] font-mono">
                    <div className="col-span-2">
                      <span className="text-slate-500 text-[8px] uppercase block mb-1">COMENTARIOS DE TÉRMINO EN PLANTA:</span>
                      <p className="bg-white p-2 rounded border border-slate-200 text-[9px] leading-normal font-mono min-h-10 text-slate-800">
                        {selectedPtw.comentariosFinales || 'Sin comentarios registrados aún.'}
                      </p>
                    </div>

                    <div className="border border-slate-200 bg-white p-2.5 rounded-lg flex flex-col justify-between h-24">
                      <span className="text-slate-500 text-[8px] uppercase block">TÉCNICO EJECUTOR (CIERRE):</span>
                      {selectedPtw.firmaCierreTecnico ? (
                        <div className="text-center py-2">
                          <span className="font-serif italic font-black text-slate-800 text-sm tracking-wide bg-slate-100/40 px-2.5 py-1 rounded border border-slate-200">
                            {selectedPtw.firmaCierreTecnico}
                          </span>
                          <span className="block text-[8px] text-slate-400 mt-1.5">{selectedPtw.firmaCierreTecnicoFecha}</span>
                        </div>
                      ) : (
                        <span className="text-slate-300 text-center block my-auto text-[9px] italic font-mono">[Firma Cierre Pendiente]</span>
                      )}
                    </div>

                    <div className="border border-slate-200 bg-white p-2.5 rounded-lg flex flex-col justify-between h-24">
                      <span className="text-slate-500 text-[8px] uppercase block">SUPERVISOR REVISIÓN (APROBADO):</span>
                      {selectedPtw.firmaCierreSupervisor ? (
                        <div className="text-center py-2">
                          <span className="font-serif italic font-black text-emerald-800 text-sm tracking-wide bg-emerald-50 px-2.5 py-1 rounded border border-emerald-200">
                            {selectedPtw.firmaCierreSupervisor}
                          </span>
                          <span className="block text-[8px] text-slate-400 mt-1.5">{selectedPtw.firmaCierreSupervisorFecha}</span>
                        </div>
                      ) : (
                        <span className="text-slate-300 text-center block my-auto text-[9px] italic font-mono">[Firma Aprobación Pendiente]</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* PIE DE PÁGINA MOCK */}
                <div className="mt-6 border-t border-slate-200 pt-3 flex justify-between items-center text-[10px] text-slate-500 leading-none">
                  <span>ORBI O&amp;M Work Center · Permiso de trabajo</span>
                  <span>Vista previa: el documento válido es el firmado</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* MODAL CREAR PERMISO */}
      <AnimatePresence>
        {isCreating && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-surface border border-line rounded-[var(--radius-card)] w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]"
            >
              <div className="p-4 border-b border-line flex justify-between items-center bg-surface-raised">
                <h3 className="text-sm font-bold text-ink flex items-center gap-1.5">
                  <Plus className="h-4 w-4 text-ok" /> Nuevo permiso de trabajo
                </h3>
                <button
                  onClick={() => setIsCreating(false)}
                  className="p-1 rounded-lg hover:bg-surface-raised text-ink-muted hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-5 text-sm custom-scrollbar">
                
                {/* PLANTA & OT PRIMARIA */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-ink-muted block mb-1">Planta *</label>
                    <select
                      value={newPtw.plantaId || ''}
                      onChange={e => {
                        const pid = e.target.value;
                        setNewPtw(prev => ({ ...prev, plantaId: pid, otCodigos: [] }));
                        setSelectedOtsInForm([]);
                      }}
                      className={selectClass}
                    >
                      <option value="">-- Seleccione Planta --</option>
                      {plantas.map(p => (
                        <option key={p.id} value={p.id}>{p.name} ({p.zona})</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs text-ink-muted block mb-1">OT principal * (completa los datos)</label>
                    <select
                      disabled={!newPtw.plantaId}
                      onChange={e => handleSelectPrimaryOtInForm(e.target.value)}
                      className={selectClass}
                    >
                      <option value="">-- Seleccione OT Primaria --</option>
                      {availableOtsForPlanta.map(ot => (
                        <option key={ot.codigo} value={ot.codigo}>
                          {ot.codigo} — {ot.tipo} ({ot.responsable})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {newPtw.plantaId && (
                  <>
                    {/* CÓDIGO & TIPO */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="col-span-2">
                        <label className="text-xs text-ink-muted block mb-1">Tipo de trabajo *</label>
                        <input
                          type="text"
                          value={newPtw.tipoTrabajo || ''}
                          onChange={e => setNewPtw(prev => ({ ...prev, tipoTrabajo: e.target.value }))}
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <span className="text-xs text-ink-muted block mb-1">Número del permiso</span>
                        <p className="w-full bg-surface-raised border border-line rounded-lg p-2 text-sm text-ink">
                          Se asigna al guardar, con la numeración oficial (o la del servidor si el portal O&M aún no está conectado).
                        </p>
                      </div>
                    </div>

                    {/* VINCULACIÓN MULTI-OT */}
                    <div className="space-y-1.5">
                      <label className="text-xs text-ink-muted block">Vincular otras OTs de la misma planta y día</label>
                      <div className="bg-surface-raised p-3 rounded-lg border border-line max-h-32 overflow-y-auto space-y-1.5 custom-scrollbar">
                        {availableOtsForPlanta.map(ot => {
                          const isChecked = selectedOtsInForm.includes(ot.codigo);
                          return (
                            <label key={ot.codigo} className="flex items-center gap-2 cursor-pointer text-xs text-ink hover:text-ink">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => {
                                  if (isChecked) {
                                    setSelectedOtsInForm(prev => prev.filter(c => c !== ot.codigo));
                                  } else {
                                    setSelectedOtsInForm(prev => [...prev, ot.codigo]);
                                  }
                                }}
                                className="accent-emerald-500"
                              />
                              <span><strong>{ot.codigo}</strong> - {ot.observaciones || ot.tipo} ({ot.responsable})</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    {/* FECHAS & LUGAR */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs text-ink-muted block mb-1">Inicio (fecha y hora) *</label>
                        <input
                          type="text"
                          value={newPtw.fechaInicio || ''}
                          onChange={e => setNewPtw(prev => ({ ...prev, fechaInicio: e.target.value }))}
                          className={inputClass}
                        />
                      </div>

                      <div>
                        <label className="text-xs text-ink-muted block mb-1">Término (fecha y hora) *</label>
                        <input
                          type="text"
                          value={newPtw.fechaFin || ''}
                          onChange={e => setNewPtw(prev => ({ ...prev, fechaFin: e.target.value }))}
                          className={inputClass}
                        />
                      </div>

                      <div>
                        <label className="text-xs text-ink-muted block mb-1">Lugar o sector *</label>
                        <input
                          type="text"
                          value={newPtw.lugar || ''}
                          onChange={e => setNewPtw(prev => ({ ...prev, lugar: e.target.value }))}
                          className={inputClass}
                        />
                      </div>

                      <div>
                        <label className="text-xs text-ink-muted block mb-1">Equipo a intervenir *</label>
                        <input
                          type="text"
                          value={newPtw.equipoIntervenir || ''}
                          onChange={e => setNewPtw(prev => ({ ...prev, equipoIntervenir: e.target.value }))}
                          className={inputClass}
                        />
                      </div>
                    </div>

                    {/* ALCANCE */}
                    <div>
                      <label className="text-xs text-ink-muted block mb-1">Alcance del trabajo *</label>
                      <textarea
                        value={newPtw.alcance || ''}
                        onChange={e => setNewPtw(prev => ({ ...prev, alcance: e.target.value }))}
                        className={textareaClass}
                      />
                    </div>

                    {/* GESTIÓN DE CUADRILLA */}
                    <div className="space-y-1.5">
                      <label className="text-xs text-ink-muted block">Cuadrilla en terreno (máx. 3)</label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          placeholder="Nombre técnico (Ej: Rodrigo Cisterna)"
                          value={newTechnicianInput}
                          onChange={e => setNewTechnicianInput(e.target.value)}
                          className="bg-surface-raised border border-line text-xs text-ink p-2 rounded-lg outline-none flex-1 focus:border-ok/50 placeholder:text-ink-muted"
                        />
                        <button
                          type="button"
                          onClick={handleAddTechnician}
                          className="bg-slate-800 text-ink px-4 rounded-lg hover:bg-slate-700 transition-colors"
                        >
                          + Agregar
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {newPtw.tecnicos?.map(tech => (
                          <span key={tech} className="bg-surface-raised text-ink border border-line px-2 py-1 rounded text-xs flex items-center gap-1">
                            {tech}
                            <button type="button" onClick={() => handleRemoveTechnician(tech)} className="text-rose-500 hover:text-danger font-bold ml-1">×</button>
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* AST & LOTO */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="flex items-center gap-2 bg-surface-raised p-2 rounded-lg border border-line">
                        <input
                          type="checkbox"
                          id="form-ast-req"
                          checked={!!newPtw.requiereAST}
                          onChange={e => setNewPtw(prev => ({ ...prev, requiereAST: e.target.checked }))}
                          className="accent-emerald-500"
                        />
                        <label htmlFor="form-ast-req" className="text-xs text-ink cursor-pointer select-none">
                          Requiere AST Asociado obligatorio
                        </label>
                      </div>

                      {newPtw.requiereAST && (
                        <div>
                          <input
                            type="text"
                            placeholder="AST Código (Ej: AST-CANT-2026-089)"
                            value={newPtw.astAsociadoId || ''}
                            onChange={e => setNewPtw(prev => ({ ...prev, astAsociadoId: e.target.value }))}
                            className={inputClass}
                          />
                        </div>
                      )}

                      <div className="col-span-2">
                        <label className="text-xs text-ink-muted block mb-1">Recomendaciones generales y bloqueo (LOTO)</label>
                        <input
                          type="text"
                          placeholder="Ej: Bloqueo obligatorio de disyuntores de media tensión, candado rojo LOTO"
                          value={newPtw.observaciones || ''}
                          onChange={e => setNewPtw(prev => ({ ...prev, observaciones: e.target.value }))}
                          className={inputClass}
                        />
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div className="p-4 border-t border-line flex justify-end gap-2 bg-surface-raised">
                <button
                  onClick={() => setIsCreating(false)}
                  className={buttonClass('secondary')}
                >
                  Cancelar
                </button>
                <button
                  disabled={guardandoPtw || !newPtw.plantaId || selectedOtsInForm.length === 0}
                  onClick={() => { void handleSavePtw(); }}
                  className={buttonClass('primary')}
                >
                  {guardandoPtw ? 'Obteniendo número…' : 'Crear permiso y enviar a terreno'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
