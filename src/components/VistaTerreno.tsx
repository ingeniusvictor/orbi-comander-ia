/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { notify } from './Toaster';
import { Sun, Moon, CornerDownRight } from 'lucide-react';
import Button from './ui/Button';
import BandejaTerreno, { type FiltroTerreno } from './terreno/BandejaTerreno';
import CabeceraOT from './terreno/CabeceraOT';
import PasoChecklist from './terreno/PasoChecklist';
import PasoFotos from './terreno/PasoFotos';
import { PasoEntrada, PasoAST, PasoRecursos, PasoCierre } from './terreno/PasosEjecucion';
import PanelSupervisor from './terreno/PanelSupervisor';
import ModalBloqueo from './terreno/ModalBloqueo';
import PanelEscritorio from './terreno/PanelEscritorio';
import { Campo, Plegable, campoClass } from './terreno/ui';
import { OT, Planta, OTEstado, OTEvidencia, OTEvidencePackItem, Escalation, Repuesto, Herramienta, OMInventoryItem, OMInventoryMovement } from '../types';
import { transitionOT, enProgreso, esPausada, esPorEjecutar, esTerminadaEnTerreno, esFinal } from '../domain/otStateMachine';
import AccionesEstado from './terreno/AccionesEstado';
import { uploadPhoto } from '../data/serverSync';
import OTMaintenanceFields from './OTMaintenanceFields';
import { isOutOfRange, localIsoDate, addDaysIso } from '../domain/cmms';

/** 17A Fase 2: equivalencia entre el tipo de bloqueo de terreno y el código de espera. */
const BLOCKER_TO_WAIT_CODE: Record<string, string> = {
  'Falta de repuesto': 'REPUESTO',
  'Condición insegura': 'SEGURIDAD',
  'Clima adverso': 'CLIMA',
  'Acceso bloqueado': 'CLIENTE',
  'Falta de herramienta': 'RECURSO',
  'Sin permiso de trabajo': 'PERMISO',
  'Equipo no disponible': 'CLIENTE',
};
import type { RoleType } from '../types';
import { loadInventory, saveInventory, loadInventoryMovements, saveInventoryMovements } from '../data/db';

interface VistaTerrenoProps {
  ots: OT[];
  plantas: Planta[];
  onUpdateOts: (updatedOts: OT[]) => void;
  activeUserName: string;
  userRole: string;
  onAddAuditLog: (
    accion: string,
    modulo: string,
    otCode?: string,
    plantaName?: string,
    comentario?: string,
    criticidad?: 'Baja' | 'Media' | 'Alta' | 'Crítica'
  ) => void;
  escalaciones: Escalation[];
  onUpdateEscalaciones: (updated: Escalation[]) => void;
  repuestos: Repuesto[];
  onUpdateRepuestos: (updated: Repuesto[]) => void;
  herramientas: Herramienta[];
  onUpdateHerramientas: (updated: Herramienta[]) => void;
}

export default function VistaTerreno({
  ots,
  plantas,
  onUpdateOts,
  activeUserName,
  userRole,
  onAddAuditLog,
  escalaciones,
  onUpdateEscalaciones,
  repuestos,
  onUpdateRepuestos,
  herramientas,
  onUpdateHerramientas,
}: VistaTerrenoProps) {
  // Configuración de visualización y estados de simulación
  const [selectedOt, setSelectedOt] = useState<OT | null>(null);
  const [activeTab, setActiveTab] = useState<'ejecucion' | 'supervisor'>('ejecucion');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [quickFilter, setQuickFilter] = useState<FiltroTerreno>('todos');

  // Funciones de acoplamiento e integridad de datos de terreno
  const logFieldExecution = (otId: string, step: string, details: string) => {
    try {
      const raw = localStorage.getItem('orbi_om_db_field_execution_v1') || '[]';
      const list = JSON.parse(raw);
      list.push({
        id: `EXEC-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        otId,
        step,
        details,
        timestamp: new Date().toISOString().replace('T', ' ').substring(0, 16),
        user: activeUserName
      });
      localStorage.setItem('orbi_om_db_field_execution_v1', JSON.stringify(list));
    } catch (e) {
      console.error(e);
    }
  };

  const saveChecklistExecution = (otId: string, items: any[], progress: number) => {
    try {
      const raw = localStorage.getItem('orbi_om_db_checklist_execution_v1') || '[]';
      let list = JSON.parse(raw);
      list = list.filter((item: any) => item.otId !== otId);
      list.push({
        otId,
        progress,
        items,
        updatedAt: new Date().toISOString().replace('T', ' ').substring(0, 16),
        updatedBy: activeUserName
      });
      localStorage.setItem('orbi_om_db_checklist_execution_v1', JSON.stringify(list));
    } catch (e) {
      console.error(e);
    }
  };

  const saveEvidencePackToDB = (evidence: OTEvidencePackItem) => {
    try {
      const raw = localStorage.getItem('orbi_om_db_evidence_pack_v1') || '[]';
      const list = JSON.parse(raw);
      list.push(evidence);
      localStorage.setItem('orbi_om_db_evidence_pack_v1', JSON.stringify(list));
    } catch (e) {
      console.error(e);
    }
  };

  const removeEvidenceFromDB = (evidenceId: string) => {
    try {
      const raw = localStorage.getItem('orbi_om_db_evidence_pack_v1') || '[]';
      let list = JSON.parse(raw);
      list = list.filter((e: any) => e.evidenceId !== evidenceId);
      localStorage.setItem('orbi_om_db_evidence_pack_v1', JSON.stringify(list));
    } catch (e) {
      console.error(e);
    }
  };

  const saveFieldBlockerToDB = (otId: string, type: string, comment: string) => {
    try {
      const raw = localStorage.getItem('orbi_om_db_field_blockers_v1') || '[]';
      const list = JSON.parse(raw);
      list.push({
        blockerId: `BLK-${Date.now()}`,
        otId,
        type,
        comment,
        reportedAt: new Date().toISOString().replace('T', ' ').substring(0, 16),
        reportedBy: activeUserName,
        status: 'Active'
      });
      localStorage.setItem('orbi_om_db_field_blockers_v1', JSON.stringify(list));
    } catch (e) {
      console.error(e);
    }
  };

  const saveClosureRequestToDB = (otId: string, comment: string) => {
    try {
      const raw = localStorage.getItem('orbi_om_db_field_closure_requests_v1') || '[]';
      const list = JSON.parse(raw);
      list.push({
        requestId: `REQ-${Date.now()}`,
        otId,
        comment,
        requestedAt: new Date().toISOString().replace('T', ' ').substring(0, 16),
        requestedBy: activeUserName,
        status: 'Pending'
      });
      localStorage.setItem('orbi_om_db_field_closure_requests_v1', JSON.stringify(list));
    } catch (e) {
      console.error(e);
    }
  };
  
  // Paso activo en el flujo de ejecución (1: Llegada, 2: AST, 3: Checklist, 4: Evidence, 5: HH/Diagnosis, 6: Cierre/Bloqueo)
  const [executionStep, setExecutionStep] = useState<number>(1);

  // Estados temporales de formulario para la OT seleccionada
  const [tempHoraLlegada, setTempHoraLlegada] = useState<string>('');
  const [tempObsLlegada, setTempObsLlegada] = useState<string>('');
  const [tempASTFirmado, setTempASTFirmado] = useState<boolean>(false);
  const [tempRiesgos, setTempRiesgos] = useState<string[]>([]);
  const [tempCondicionInsegura, setTempCondicionInsegura] = useState<string>('');
  const [tempPermisoTrabajoNum, setTempPermisoTrabajoNum] = useState<string>('');
  const [tempFirmaEjecutor, setTempFirmaEjecutor] = useState<string>('');
  const [tempFirmaSupervisor, setTempFirmaSupervisor] = useState<string>('');

  // Checklist de terreno temporal
  const [tempChecklist, setTempChecklist] = useState<any[]>([]);
  
  // Evidencias temporal
  const [tempEvidenceList, setTempEvidenceList] = useState<OTEvidencePackItem[]>([]);
  const [simulatingPhoto, setSimulatingPhoto] = useState<boolean>(false);
  const [newEvidenceLabel, setNewEvidenceLabel] = useState<string>('');
  const [newEvidenceDesc, setNewEvidenceDesc] = useState<string>('');
  const [newEvidenceType, setNewEvidenceType] = useState<any>('during');

  // Horas y Diagnóstico temporal
  const [tempHhReales, setTempHhReales] = useState<number>(0);
  const [tempDiagnosticoFinal, setTempDiagnosticoFinal] = useState<string>('');
  const [tempAccionRealizada, setTempAccionRealizada] = useState<string>('');
  
  // Búsqueda y uso de repuestos / herramientas en el terreno
  const [selectedRepuestoId, setSelectedRepuestoId] = useState<string>('');
  const [repuestoCantidad, setRepuestoCantidad] = useState<number>(1);
  const [selectedHerramientaId, setSelectedHerramientaId] = useState<string>('');
  const [tempSparesUsed, setTempSparesUsed] = useState<{ id: string; codigo: string; nombre: string; cantidad: number }[]>([]);
  const [tempToolsUsed, setTempToolsUsed] = useState<string[]>([]);

  // Bloqueo temporal
  const [showBlockerModal, setShowBlockerModal] = useState<boolean>(false);
  const [blockerReason, setBlockerReason] = useState<string>('');
  const [blockerType, setBlockerType] = useState<string>('Falta de repuesto');
  const [blockerComment, setBlockerComment] = useState<string>('');

  // Proponer cierre temporal
  const [comentarioCierre, setComentarioCierre] = useState<string>('');

  // Estado de tipo de OT Mockeada (Regla 8)
  const [mockOtType, setMockOtType] = useState<string>('');

  // Helper para obtener los pasos visibles de una OT (Regla 2, 3)
  const getVisibleSteps = (ot: OT) => {
    const steps = [1];
    if (ot.requiereAST) steps.push(2);
    if (ot.requiereChecklist !== false) steps.push(3);
    if (ot.requiereEvidencia !== false) steps.push(4);
    steps.push(5, 6);
    return steps;
  };

  // Helper para avanzar al siguiente paso visible
  const setNextVisibleStep = (currentStep: number) => {
    if (!selectedOt) return;
    const steps = getVisibleSteps(selectedOt);
    const currIdx = steps.indexOf(currentStep);
    if (currIdx !== -1 && currIdx < steps.length - 1) {
      setExecutionStep(steps[currIdx + 1]);
    }
  };

  // Helper para aplicar el Mock de tipo de OT (Regla 8)
  const handleApplyMockType = (typeKey: string) => {
    if (!selectedOt) return;
    
    let updated: Partial<OT> = {};
    if (typeKey === 'simple') {
      updated = {
        tipo: 'Preventiva',
        prioridad: 'Baja',
        criticidad: 'Baja',
        requiereAST: false,
        astFirmado: false,
        requierePermisoTrabajo: false,
        requiereValidacionHSE: false,
        requiereValidacionCalidad: false,
        requiereChecklist: false,
        requiereEvidencia: false,
        checklistExecution: [],
        evidencePack: [],
      };
    } else if (typeKey === 'preventivo') {
      updated = {
        tipo: 'Preventiva',
        prioridad: 'Media',
        criticidad: 'Media',
        requiereAST: false,
        astFirmado: false,
        requierePermisoTrabajo: false,
        requiereValidacionHSE: false,
        requiereValidacionCalidad: false,
        requiereChecklist: true,
        requiereEvidencia: true,
        checklistExecution: (selectedOt.checklistExecution && selectedOt.checklistExecution.length > 0) ? selectedOt.checklistExecution : [
          { item: 'Inspección de estructura y soportes', completado: false },
          { item: 'Limpieza de polvo y suciedad', completado: false },
        ]
      };
    } else if (typeKey === 'correctivo_repuesto') {
      updated = {
        tipo: 'Correctiva',
        prioridad: 'Alta',
        criticidad: 'Alta',
        requiereAST: false,
        astFirmado: false,
        requierePermisoTrabajo: false,
        requiereValidacionHSE: false,
        requiereValidacionCalidad: false,
        requiereChecklist: true,
        requiereEvidencia: true,
        repuestosRequeridos: ['Fusible gPV 15A 1000V', 'Conector MC4 Hembra'],
        checklistExecution: (selectedOt.checklistExecution && selectedOt.checklistExecution.length > 0) ? selectedOt.checklistExecution : [
          { item: 'Reemplazo de componente averiado', completado: false },
          { item: 'Prueba de aislamiento y torque', completado: false },
        ]
      };
    } else if (typeKey === 'critica_ast') {
      updated = {
        tipo: 'Emergencia',
        prioridad: 'Crítica',
        criticidad: 'Crítica',
        requiereAST: true,
        astFirmado: false,
        requierePermisoTrabajo: false,
        requiereValidacionHSE: false,
        requiereValidacionCalidad: false,
        requiereChecklist: true,
        requiereEvidencia: true,
        checklistExecution: (selectedOt.checklistExecution && selectedOt.checklistExecution.length > 0) ? selectedOt.checklistExecution : [
          { item: 'Aislamiento seguro de línea de media tensión', completado: false },
          { item: 'Verificación de ausencia de tensión', completado: false },
        ]
      };
    } else if (typeKey === 'loto_hse') {
      updated = {
        tipo: 'HSE',
        prioridad: 'Crítica',
        criticidad: 'Crítica',
        requiereAST: true,
        astFirmado: false,
        requierePermisoTrabajo: true,
        requiereValidacionHSE: true,
        requiereValidacionCalidad: true,
        requiereChecklist: true,
        requiereEvidencia: true,
        checklistExecution: (selectedOt.checklistExecution && selectedOt.checklistExecution.length > 0) ? selectedOt.checklistExecution : [
          { item: 'Bloqueo y etiquetado LOTO en celda', completado: false },
          { item: 'Verificación de puesta a tierra', completado: false },
        ]
      };
    }

    const merged = { ...selectedOt, ...updated } as OT;
    setSelectedOt(merged);

    // Actualizar la lista global de OTs
    const idx = ots.findIndex(o => o.codigo === selectedOt.codigo);
    if (idx !== -1) {
      const copy = [...ots];
      copy[idx] = merged;
      onUpdateOts(copy);
    }

    // Recargar checklist temporal
    if (merged.checklistExecution) {
      setTempChecklist(merged.checklistExecution);
    } else {
      setTempChecklist([]);
    }

    // Recargar evidencias temporales
    setTempEvidenceList(merged.evidencePack || []);

    // Reiniciar paso de ejecución a uno válido
    setExecutionStep(1);

    triggerSuccess(`Prueba: la OT quedó configurada como "${typeKey.toUpperCase().replace('_', ' ')}"`);
  };

  // Determinar si el rol tiene capacidades de supervisor
  const isSupervisorRole = ['SUPERVISOR_TERRENO', 'JEFE_TERRENO', 'JEFE_OM', 'COORDINADOR_OM', 'SUPER_ADMIN_ORBI'].includes(userRole);

  // Al iniciar o al cambiar el rol, ajustar la pestaña activa
  useEffect(() => {
    if (isSupervisorRole) {
      setActiveTab('supervisor');
    } else {
      setActiveTab('ejecucion');
    }
  }, [userRole]);

  // Si se selecciona una OT, cargar sus datos actuales en los estados temporales
  const handleSelectOt = (ot: OT) => {
    setSelectedOt(ot);
    setTempHoraLlegada(ot.horaLlegadaSimulada || new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' }));
    setTempObsLlegada(ot.observacionLlegada || 'Llegada segura a instalación.');
    setTempASTFirmado(ot.astFirmado || false);
    setTempRiesgos(ot.riesgosDetectadosTerreno ? ot.riesgosDetectadosTerreno.split(', ').filter(Boolean) : []);
    setTempCondicionInsegura(ot.condicionInseguraTerreno || '');
    setTempPermisoTrabajoNum(ot.permisoTrabajoNumero || '');
    setTempFirmaEjecutor(ot.firmaEjecutorSimulada || '');
    setTempFirmaSupervisor(ot.firmaSupervisorSimulada || '');

    // Cargar checklist
    const loadedChecklist = ot.checklistExecution || (ot.checklist || []).map((c, index) => ({
      item: c.item,
      completado: c.completado,
      noAplica: false,
      observacion: '',
      hallazgo: false,
      evidenciaRequerida: index === 0
    }));
    setTempChecklist(loadedChecklist);

    // Cargar evidence pack
    setTempEvidenceList(ot.evidencePack || []);

    // Cargar horas y diagnóstico
    setTempHhReales(ot.hhReales || ot.hhEstimadas || 2);
    setTempDiagnosticoFinal(ot.diagnosticoFinalTerreno || '');
    setTempAccionRealizada(ot.accionRealizadaTerreno || '');
    setTempSparesUsed([]);
    setTempToolsUsed(ot.herramientasRequeridas || []);

    // Determinar qué paso mostrar de acuerdo al estado actual de la OT
    const steps = getVisibleSteps(ot);
    let initialStep = 1;
    if (!ot.llegadaConfirmada) {
      initialStep = 1;
    } else if (ot.requiereAST && !ot.astFirmado) {
      initialStep = 2;
    } else if (ot.requiereChecklist !== false && loadedChecklist.length > 0 && loadedChecklist.some(c => !c.completado && !c.noAplica)) {
      initialStep = 3;
    } else if (ot.requiereEvidencia !== false && (!ot.evidencePack || ot.evidencePack.length === 0)) {
      initialStep = 4;
    } else if (!ot.diagnosticoFinalTerreno) {
      initialStep = 5;
    } else {
      initialStep = 6;
    }

    // Asegurarse de que el step inicial esté en la lista de permitidos
    if (!steps.includes(initialStep)) {
      if (initialStep === 2) {
        initialStep = steps.includes(3) ? 3 : (steps.includes(4) ? 4 : 5);
      } else if (initialStep === 3) {
        initialStep = steps.includes(4) ? 4 : 5;
      } else if (initialStep === 4) {
        initialStep = 5;
      } else {
        initialStep = 1;
      }
    }
    setExecutionStep(initialStep);
  };

  // Filtrado de OTs asignadas al técnico actual (Técnico / Ingeniero)
  const myOts = ots.filter(
    (ot) =>
      ot.responsable.toLowerCase().includes(activeUserName.toLowerCase()) ||
      ot.tecnicoAsignado?.toLowerCase().includes(activeUserName.toLowerCase()) ||
      activeUserName === 'Usuario Demostración'
  );

  // Bandeja del técnico: búsqueda y filtros rápidos (Hoy y Semana según la fecha de este teléfono)
  const hoyLocal = localIsoDate();
  const finSemana = addDaysIso(hoyLocal, 6);
  const coincideFiltro = (ot: OT, filtro: FiltroTerreno): boolean => {
    const fecha = (ot.fechaProgramada || ot.fechaInicio || '').slice(0, 10);
    switch (filtro) {
      case 'hoy':
        return fecha === hoyLocal;
      case 'semana':
        return Boolean(fecha) && fecha >= hoyLocal && fecha <= finSemana;
      case 'criticas':
        return ot.prioridad === 'Crítica' || ot.impactoOperacional === 'Alta' || ot.impacto === 'Alto' || ot.impacto === 'Crítico';
      case 'en_terreno':
        return esPorEjecutar(ot.estado);
      case 'en_ejecucion':
        return enProgreso(ot.estado);
      case 'bloqueadas':
        return Boolean(ot.bloqueada) || esPausada(ot.estado);
      case 'listas_revision':
        return esTerminadaEnTerreno(ot.estado);
      case 'evidencia_pendiente':
        return Boolean(ot.requiereEvidencia) && (!ot.evidencePack || ot.evidencePack.length === 0);
      case 'ast_pendiente':
        return Boolean(ot.requiereAST) && !ot.astFirmado;
      case 'todos':
      default:
        return true;
    }
  };
  const q = searchQuery.toLowerCase();
  const myOtsBuscadas = myOts.filter(ot =>
    !esFinal(ot.estado) &&
    (ot.codigo.toLowerCase().includes(q) || ot.activo.toLowerCase().includes(q) || ot.plantaNombre.toLowerCase().includes(q))
  );
  const filteredMyOts = myOtsBuscadas.filter(ot => coincideFiltro(ot, quickFilter));
  const conteosFiltro = Object.fromEntries(
    (['todos', 'hoy', 'semana', 'criticas', 'bloqueadas', 'en_terreno', 'en_ejecucion', 'listas_revision', 'evidencia_pendiente', 'ast_pendiente'] as FiltroTerreno[])
      .map(f => [f, myOtsBuscadas.filter(ot => coincideFiltro(ot, f)).length])
  ) as Record<FiltroTerreno, number>;

  // Lista para mostrar de OTs en modo Supervisor
  const supervisorOts = ots.filter((ot) => {
    const matchesSearch = ot.codigo.toLowerCase().includes(searchQuery.toLowerCase()) ||
      ot.activo.toLowerCase().includes(searchQuery.toLowerCase()) ||
      ot.plantaNombre.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesSearch;
  });

  // OTs listas para aprobación o propuesta de cierre
  const closureProposalOts = supervisorOts.filter(o => esTerminadaEnTerreno(o.estado));
  const blockedOts = supervisorOts.filter(o => o.bloqueada || esPausada(o.estado));
  const pendingEvidenceOts = supervisorOts.filter(o => o.evidencePack && o.evidencePack.some(ev => ev.status === 'Pendiente'));

  // 17A: toda transición de estado pasa por la máquina de estados única
  const runTransition = (base: OT, desired: OT, comentario: string): OT | null => {
    const { estado, lifecycleHistory: _lh, historialCambios: _hc, ...patch } = desired;
    if (estado === base.estado) return { ...base, ...patch };
    const result = transitionOT(base, estado, {
      usuario: activeUserName,
      rol: userRole as RoleType,
      escalaciones,
      comentario
    }, patch);
    if (result.ok === false) {
      notify(result.error);
      return null;
    }
    return result.ot;
  };

  // 1. CONFIRMAR LLEGADA A PLANTA
  const handleConfirmArrival = () => {
    if (!selectedOt) return;
    
    const desiredOT: OT = {
      ...selectedOt,
      llegadaConfirmada: true,
      horaLlegadaSimulada: tempHoraLlegada,
      observacionLlegada: tempObsLlegada,
      // 17G: confirmar la llegada inicia el trabajo
      estado: enProgreso(selectedOt.estado) ? selectedOt.estado : 'En progreso'
    };
    const updatedOT = runTransition(selectedOt, desiredOT, 'Llegada confirmada a planta: trabajo iniciado');
    if (!updatedOT) return;

    const index = ots.findIndex((o) => o.codigo === selectedOt.codigo);
    if (index !== -1) {
      const copy = [...ots];
      copy[index] = updatedOT;
      onUpdateOts(copy);
      setSelectedOt(updatedOT);
    }

    logFieldExecution(selectedOt.codigo, 'Arrival', `Llegada confirmada a las ${tempHoraLlegada}. Obs: ${tempObsLlegada}`);

    onAddAuditLog(
      'Confirmación de Llegada',
      'Terreno (móvil)',
      selectedOt.codigo,
      selectedOt.plantaNombre,
      `Técnico confirma arribo simulado a las ${tempHoraLlegada}. Obs: ${tempObsLlegada}`,
      'Baja'
    );

    triggerSuccess('Llegada confirmada. La OT quedó "En progreso".');
    setNextVisibleStep(1);
  };

  // 2. REGISTRAR SEGURIDAD (AST / LOTO)
  const handleSaveSecurity = () => {
    if (!selectedOt) return;

    if (!tempASTFirmado) {
      notify('Debe firmar el AST (Análisis Seguro de Trabajo) físicamente/digitalmente para poder continuar.');
      return;
    }
    if (!tempFirmaEjecutor) {
      notify('Debe ingresar el nombre para la firma digital del ejecutor.');
      return;
    }

    const desiredOT: OT = {
      ...selectedOt,
      astFirmado: true,
      firmaEjecutorSimulada: tempFirmaEjecutor,
      firmaSupervisorSimulada: tempFirmaSupervisor,
      riesgosDetectadosTerreno: tempRiesgos.join(', '),
      condicionInseguraTerreno: tempCondicionInsegura,
      permisoTrabajoNumero: tempPermisoTrabajoNum,
      estado: enProgreso(selectedOt.estado) ? selectedOt.estado : 'En progreso'
    };
    const updatedOT = runTransition(selectedOt, desiredOT, 'AST firmada, inicio de ejecución');
    if (!updatedOT) return;

    const index = ots.findIndex((o) => o.codigo === selectedOt.codigo);
    if (index !== -1) {
      const copy = [...ots];
      copy[index] = updatedOT;
      onUpdateOts(copy);
      setSelectedOt(updatedOT);
    }

    logFieldExecution(selectedOt.codigo, 'AST', `AST Visado y firmado por ${tempFirmaEjecutor}. Permiso Nº: ${tempPermisoTrabajoNum}. Riesgos: ${tempRiesgos.join(', ') || 'Ninguno'}`);

    onAddAuditLog(
      'Firma AST & Inicio Ejecución',
      'Terreno (móvil)',
      selectedOt.codigo,
      selectedOt.plantaNombre,
      `AST firmado por ${tempFirmaEjecutor}. Riesgos: ${tempRiesgos.join(', ') || 'Ninguno detectado'}. La OT sigue "En progreso".`,
      'Media'
    );

    triggerSuccess('AST registrada. La OT sigue "En progreso".');
    setNextVisibleStep(2);
  };

  // 3. ACTUALIZAR CHECKLIST TÉCNICO
  const handleToggleChecklistField = (index: number, field: 'completado' | 'noAplica' | 'hallazgo') => {
    const copy = [...tempChecklist];
    if (field === 'completado') {
      copy[index].completado = !copy[index].completado;
      if (copy[index].completado) copy[index].noAplica = false;
    } else if (field === 'noAplica') {
      copy[index].noAplica = !copy[index].noAplica;
      if (copy[index].noAplica) copy[index].completado = false;
    } else if (field === 'hallazgo') {
      copy[index].hallazgo = !copy[index].hallazgo;
    }
    setTempChecklist(copy);
  };

  // 17A Fase 2: respuesta numérica o de texto; un valor fuera de rango se marca como hallazgo
  // 17A Fase 3: foto asociada a una pregunta del checklist (se guarda en el teléfono si no hay señal)
  const [checklistPhotoBusy, setChecklistPhotoBusy] = useState<number | null>(null);
  const tempChecklistRef = useRef(tempChecklist);
  tempChecklistRef.current = tempChecklist;
  const handleChecklistPhoto = async (index: number, file: File | undefined) => {
    if (!selectedOt || !file) return;
    setChecklistPhotoBusy(index);
    try {
      const uploaded = await uploadPhoto(selectedOt.codigo, file);
      // La subida puede tardar: se usa el checklist más reciente (no el del momento del clic)
      const copy = [...tempChecklistRef.current];
      copy[index] = { ...copy[index], fotos: [...(copy[index].fotos || []), { fileId: uploaded.id, url: uploaded.url }] };
      setTempChecklist(copy);
      // Se guarda de inmediato en la OT para no perder la referencia a la foto
      const latest = otsLatestRef.current.find(o => o.codigo === selectedOt.codigo) ?? selectedOt;
      const updated: OT = { ...latest, checklistExecution: copy };
      setSelectedOt(updated);
      onUpdateOts(otsLatestRef.current.map(o => (o.codigo === updated.codigo ? updated : o)));
      triggerSuccess(uploaded.pending ? 'Foto guardada en el teléfono; se subirá al volver la señal.' : 'Foto agregada a la pregunta.');
    } catch (error) {
      notify(`No se pudo guardar la foto: ${(error as Error).message}`);
    } finally {
      setChecklistPhotoBusy(null);
    }
  };

  const handleChecklistValue = (index: number, valor: string) => {
    const copy = [...tempChecklist];
    const item = { ...copy[index], valor };
    item.fueraDeRango = isOutOfRange(item);
    item.completado = valor.trim() !== '';
    if (item.completado) item.noAplica = false;
    if (item.fueraDeRango) item.hallazgo = true;
    copy[index] = item;
    setTempChecklist(copy);
  };

  const handleUpdateChecklistObs = (index: number, text: string) => {
    const copy = [...tempChecklist];
    copy[index].observacion = text;
    setTempChecklist(copy);
  };

  const handleSaveChecklist = () => {
    if (!selectedOt) return;

    // Calcular avance basado en el checklist
    const totalItems = tempChecklist.length;
    const completedItems = tempChecklist.filter(c => c.completado || c.noAplica).length;
    const progressPercent = totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 100;

    const updatedOT: OT = {
      ...selectedOt,
      checklistExecution: tempChecklist,
      avance: progressPercent,
      checklist: tempChecklist.map(c => ({ item: c.item, completado: c.completado }))
    };

    const index = ots.findIndex((o) => o.codigo === selectedOt.codigo);
    if (index !== -1) {
      const copy = [...ots];
      copy[index] = updatedOT;
      onUpdateOts(copy);
      setSelectedOt(updatedOT);
    }

    saveChecklistExecution(selectedOt.codigo, tempChecklist, progressPercent);
    logFieldExecution(selectedOt.codigo, 'Checklist', `Checklist actualizado. Progreso: ${progressPercent}%.`);

    onAddAuditLog(
      'Checklist Actualizado',
      'Terreno (móvil)',
      selectedOt.codigo,
      selectedOt.plantaNombre,
      `Progreso del checklist: ${completedItems}/${totalItems} completados (${progressPercent}% de avance).`,
      'Baja'
    );

    triggerSuccess(`¡Checklist guardado! Avance de la OT actualizado a ${progressPercent}%.`);
    setNextVisibleStep(3);
  };

  // 4. SUBIR EVIDENCIA (17A Fase 1: foto real desde la cámara o la galería del teléfono)
  const otsLatestRef = useRef(ots);
  otsLatestRef.current = ots;
  const handleUploadPhoto = async (file: File | undefined) => {
    if (!selectedOt || !file) return;
    if (!newEvidenceLabel.trim()) {
      notify('Indique una etiqueta para la evidencia fotográfica (ej: Inversor cerrado, Termografía, etc.)');
      return;
    }
    setSimulatingPhoto(true);
    try {
      const uploaded = await uploadPhoto(selectedOt.codigo, file);
      const newEvidence: OTEvidencePackItem = {
        evidenceId: `EV-PK-${Date.now()}`,
        otId: selectedOt.codigo,
        type: newEvidenceType,
        label: newEvidenceLabel,
        description: newEvidenceDesc || 'Foto tomada en terreno.',
        simulatedFileName: file.name || `${uploaded.id}.jpg`,
        uploadedBy: activeUserName,
        uploadedAt: new Date().toISOString().replace('T', ' ').substring(0, 16),
        status: 'Completado',
        fileId: uploaded.id,
        fileUrl: uploaded.url
      };

      // La subida puede tardar: se usa la versión más reciente de la OT y de la lista (no la del momento del clic)
      const latestOts = otsLatestRef.current;
      const latestOt = latestOts.find(o => o.codigo === selectedOt.codigo) ?? selectedOt;
      const updatedEvidencePack = [...(latestOt.evidencePack || tempEvidenceList), newEvidence];
      setTempEvidenceList(updatedEvidencePack);

      const updatedOT: OT = {
        ...latestOt,
        evidencePack: updatedEvidencePack,
        evidencias: updatedEvidencePack.map(e => ({
          url: e.fileUrl || '',
          nombreArchivo: e.simulatedFileName,
          descripcion: e.label + ': ' + e.description,
          fecha: e.uploadedAt.substring(0, 10)
        }))
      };

      const index = latestOts.findIndex((o) => o.codigo === selectedOt.codigo);
      if (index !== -1) {
        const copy = [...latestOts];
        copy[index] = updatedOT;
        onUpdateOts(copy);
        setSelectedOt(updatedOT);
      }

      saveEvidencePackToDB(newEvidence);
      logFieldExecution(selectedOt.codigo, 'Evidence', `Evidencia de tipo ${newEvidenceType} agregada: ${newEvidenceLabel}`);
      onAddAuditLog(
        'Evidencia Fotográfica Terreno',
        'Terreno (móvil)',
        selectedOt.codigo,
        selectedOt.plantaNombre,
        `Se adjuntó foto de tipo "${newEvidenceType}": ${newEvidence.label}`,
        'Baja'
      );
      setNewEvidenceLabel('');
      setNewEvidenceDesc('');
      triggerSuccess(uploaded.pending ? 'Sin señal: la foto quedó guardada en el teléfono y se subirá sola al volver la conexión.' : '¡Foto subida y guardada en la OT!');
    } catch (error) {
      notify(`No se pudo subir la foto: ${(error as Error).message}. Revisa la señal e intenta de nuevo.`);
    } finally {
      setSimulatingPhoto(false);
    }
  };

  const handleDeleteEvidence = (evidenceId: string) => {
    if (!selectedOt) return;
    const filtered = tempEvidenceList.filter(e => e.evidenceId !== evidenceId);
    setTempEvidenceList(filtered);

    const updatedOT: OT = {
      ...selectedOt,
      evidencePack: filtered,
      evidencias: filtered.map(e => ({
        url: e.fileUrl || '',
        nombreArchivo: e.simulatedFileName,
        descripcion: e.label + ': ' + e.description,
        fecha: e.uploadedAt.substring(0, 10)
      }))
    };

    const index = ots.findIndex((o) => o.codigo === selectedOt.codigo);
    if (index !== -1) {
      const copy = [...ots];
      copy[index] = updatedOT;
      onUpdateOts(copy);
      setSelectedOt(updatedOT);
    }

    removeEvidenceFromDB(evidenceId);
    logFieldExecution(selectedOt.codigo, 'EvidenceDeleted', `Evidencia eliminada: ${evidenceId}`);
  };

  // 5. REGISTRAR HH, DIAGNÓSTICO, REPUESTOS & HERRAMIENTAS
  const handleAddRepuestoTerreno = () => {
    if (!selectedRepuestoId || !selectedOt) return;
    
    // Load current inventory
    const currentInventory = loadInventory();
    
    // Find the item in the active inventory database
    const invItemIndex = currentInventory.findIndex(item => item.codigo === selectedRepuestoId);
    if (invItemIndex === -1) {
      notify("El repuesto no existe en el catálogo.");
      return;
    }
    
    const invItem = currentInventory[invItemIndex];
    
    // Check if the item belongs to the current plant
    if (invItem.plantaNombre !== selectedOt.plantaNombre) {
      notify(`Este repuesto corresponde a la planta ${invItem.plantaNombre}, no a ${selectedOt.plantaNombre}.`);
      return;
    }

    // Validate stock
    if (invItem.stockActual < repuestoCantidad) {
      notify(`Stock insuficiente en esta planta. Stock disponible: ${invItem.stockActual} ${invItem.unidad}.`);
      return;
    }

    const stockAnterior = invItem.stockActual;
    const stockFinal = stockAnterior - repuestoCantidad;

    // Update stock in inventory
    currentInventory[invItemIndex] = {
      ...invItem,
      stockActual: stockFinal,
      estado: stockFinal === 0 
        ? 'Sin Stock' 
        : stockFinal <= invItem.stockMinimo 
          ? 'Bajo Mínimo' 
          : 'Disponible',
      ultimaActualizacion: new Date().toISOString().replace('T', ' ').substring(0, 16)
    };
    saveInventory(currentInventory);

    // Register movement in the database
    const currentMovements = loadInventoryMovements();
    const movId = `MOV-C-${Math.random().toString(36).substring(2, 9).toUpperCase()}`;
    const newMovementItem: OMInventoryMovement = {
      id: movId,
      itemCodigo: invItem.codigo,
      itemDescripcion: invItem.descripcion,
      plantaId: invItem.plantaId,
      plantaNombre: invItem.plantaNombre,
      tipoMovimiento: 'Consumo por OT',
      otAsociada: selectedOt.codigo,
      tecnico: activeUserName,
      cantidad: repuestoCantidad,
      stockAnterior,
      stockFinal,
      fecha: new Date().toISOString().replace('T', ' ').substring(0, 16),
      observacion: `Consumo registrado desde Vista Terreno por el técnico ${activeUserName} para la OT Correctiva ${selectedOt.codigo}.`
    };
    currentMovements.unshift(newMovementItem);
    saveInventoryMovements(currentMovements);

    // Update local state tempSparesUsed
    const existIndex = tempSparesUsed.findIndex(s => s.codigo === selectedRepuestoId);
    if (existIndex !== -1) {
      const copy = [...tempSparesUsed];
      copy[existIndex].cantidad += repuestoCantidad;
      setTempSparesUsed(copy);
    } else {
      setTempSparesUsed([...tempSparesUsed, {
        id: invItem.id,
        codigo: invItem.codigo,
        nombre: invItem.descripcion,
        cantidad: repuestoCantidad
      }]);
    }

    // Add Audit Log
    onAddAuditLog(
      'Consumo Repuesto Terreno',
      'Inventario O&M',
      selectedOt.codigo,
      selectedOt.plantaNombre,
      `Técnico consume ${repuestoCantidad} unidades de "${invItem.descripcion}" (${invItem.codigo}) para OT ${selectedOt.codigo}. Stock anterior: ${stockAnterior} → Final: ${stockFinal}.`,
      'Media'
    );

    setSelectedRepuestoId('');
    setRepuestoCantidad(1);
  };

  const handleRemoveRepuestoTerreno = (repId: string, cantidad: number) => {
    if (!selectedOt) return;

    // Load current inventory
    const currentInventory = loadInventory();
    const invItemIndex = currentInventory.findIndex(item => item.codigo === repId);
    
    if (invItemIndex !== -1) {
      const invItem = currentInventory[invItemIndex];
      const stockAnterior = invItem.stockActual;
      const stockFinal = stockAnterior + cantidad;

      // Restore stock
      currentInventory[invItemIndex] = {
        ...invItem,
        stockActual: stockFinal,
        estado: stockFinal === 0 
          ? 'Sin Stock' 
          : stockFinal <= invItem.stockMinimo 
            ? 'Bajo Mínimo' 
            : 'Disponible',
        ultimaActualizacion: new Date().toISOString().replace('T', ' ').substring(0, 16)
      };
      saveInventory(currentInventory);

      // Register reversal/return movement
      const currentMovements = loadInventoryMovements();
      const movId = `MOV-R-${Math.random().toString(36).substring(2, 9).toUpperCase()}`;
      const newMovementItem: OMInventoryMovement = {
        id: movId,
        itemCodigo: invItem.codigo,
        itemDescripcion: invItem.descripcion,
        plantaId: invItem.plantaId,
        plantaNombre: invItem.plantaNombre,
        tipoMovimiento: 'Ingreso de repuesto',
        otAsociada: selectedOt.codigo,
        tecnico: activeUserName,
        cantidad,
        stockAnterior,
        stockFinal,
        fecha: new Date().toISOString().replace('T', ' ').substring(0, 16),
        observacion: `Reverso de consumo por cancelación de recurso en Vista Terreno para la OT ${selectedOt.codigo}.`
      };
      currentMovements.unshift(newMovementItem);
      saveInventoryMovements(currentMovements);

      // Add Audit Log
      onAddAuditLog(
        'Devolución Repuesto Terreno',
        'Inventario O&M',
        selectedOt.codigo,
        selectedOt.plantaNombre,
        `Técnico devuelve/cancela ${cantidad} unidades de "${invItem.descripcion}" (${invItem.codigo}) para OT ${selectedOt.codigo}. Stock anterior: ${stockAnterior} → Final: ${stockFinal}.`,
        'Baja'
      );
    }

    setTempSparesUsed(tempSparesUsed.filter(s => s.codigo !== repId));
  };

  const handleToggleHerramientaTerreno = (toolId: string) => {
    if (tempToolsUsed.includes(toolId)) {
      setTempToolsUsed(tempToolsUsed.filter(id => id !== toolId));
    } else {
      setTempToolsUsed([...tempToolsUsed, toolId]);
    }
  };

  const handleSaveHHAndDiagnosis = () => {
    if (!selectedOt) return;
    if (tempHhReales <= 0) {
      notify('Debe registrar horas referenciales mayores a 0.');
      return;
    }
    if (!tempDiagnosticoFinal.trim()) {
      notify('Debe ingresar un diagnóstico final técnico de terreno.');
      return;
    }
    if (!tempAccionRealizada.trim()) {
      notify('Debe ingresar la descripción de la acción realizada.');
      return;
    }

    const updatedOT: OT = {
      ...selectedOt,
      // Con líneas de HH el total lo calcula el servidor: no se envía (evita un falso conflicto)
      hhReales: (selectedOt.laborLines?.length ?? 0) > 0 ? selectedOt.hhReales : tempHhReales,
      diagnosticoFinalTerreno: tempDiagnosticoFinal,
      accionRealizadaTerreno: tempAccionRealizada,
      repuestosRequeridas: tempSparesUsed.map(s => `${s.nombre} (x${s.cantidad})`),
      herramientasRequeridas: tempToolsUsed
    };

    const index = ots.findIndex((o) => o.codigo === selectedOt.codigo);
    if (index !== -1) {
      const copy = [...ots];
      copy[index] = updatedOT;
      onUpdateOts(copy);
      setSelectedOt(updatedOT);
    }

    logFieldExecution(selectedOt.codigo, 'HHAndDiagnosis', `HH reportadas: ${tempHhReales}. Diagnóstico: ${tempDiagnosticoFinal}. Acciones: ${tempAccionRealizada}`);

    onAddAuditLog(
      'HH & Diagnóstico Terreno',
      'Terreno (móvil)',
      selectedOt.codigo,
      selectedOt.plantaNombre,
      `HH registradas: ${tempHhReales}. Diagnóstico: ${tempDiagnosticoFinal}.`,
      'Baja'
    );

    triggerSuccess('¡Datos de HH y Diagnóstico salvados!');
    setNextVisibleStep(5);
  };

  // 6. TERMINAR: enviar a revisión del supervisor ("Por revisar") o pedir revisión QA (con comentario)
  const handleProposeClosure = (destino: 'Por revisar' | 'Revisión QA' = 'Por revisar') => {
    if (!selectedOt) return;
    if (esPausada(selectedOt.estado)) {
      notify('La OT está pausada: reanúdala antes de terminarla.');
      return;
    }
    if (destino === 'Revisión QA' && comentarioCierre.trim().length < 5) {
      notify('Para pedir revisión QA describe el problema encontrado (al menos 5 caracteres).');
      return;
    }

    // Validar HH registradas (Regla 4)
    if (!selectedOt.hhReales || selectedOt.hhReales <= 0) {
      notify('Falta registrar horas trabajadas.');
      return;
    }

    // Validar diagnóstico final (Regla 4)
    if (!selectedOt.diagnosticoFinalTerreno || !selectedOt.diagnosticoFinalTerreno.trim()) {
      notify('Falta registrar diagnóstico y acciones realizadas.');
      return;
    }

    // Validar checklist terminado (Regla 4)
    if (selectedOt.requiereChecklist !== false) {
      const pendingCount = tempChecklist.filter(c => !c.completado && !c.noAplica).length;
      if (pendingCount > 0) {
        notify(`Falta completar ${pendingCount} actividades.`);
        return;
      }
    }

    // Validar evidencias adjuntas (Regla 4)
    if (selectedOt.requiereEvidencia !== false && tempEvidenceList.length === 0) {
      notify('Falta adjuntar evidencia requerida.');
      return;
    }

    // Validar AST / Permiso firmado (Regla 4)
    if (selectedOt.requiereAST && !selectedOt.astFirmado) {
      notify('Falta firmar permiso de trabajo / análisis seguro (AST).');
      return;
    }

    // Validar que no esté bloqueada internamente (Regla 4)
    if (selectedOt.bloqueada) {
      notify('La orden de trabajo se encuentra bloqueada.');
      return;
    }

    const desiredOT: OT = {
      ...selectedOt,
      checklistExecution: tempChecklist,
      propuestaCierreTerreno: true,
      comentarioPropuestaCierre: comentarioCierre || 'Trabajo terminado sin novedades.',
      estado: destino,
      resultadoTerreno: destino === 'Revisión QA' ? 'Requiere revisión QA' : 'Exitoso'
    };
    const updatedOT = runTransition(selectedOt, desiredOT, destino === 'Revisión QA'
      ? comentarioCierre.trim()
      : `Trabajo terminado en terreno${comentarioCierre.trim() ? `: ${comentarioCierre.trim()}` : ''}`);
    if (!updatedOT) return;

    const index = ots.findIndex((o) => o.codigo === selectedOt.codigo);
    if (index !== -1) {
      const copy = [...ots];
      copy[index] = updatedOT;
      onUpdateOts(copy);
      setSelectedOt(null);
    }

    saveClosureRequestToDB(selectedOt.codigo, comentarioCierre || 'Checklist finalizado sin novedades.');
    logFieldExecution(selectedOt.codigo, 'ClosureProposal', `Cierre propuesto por el técnico: ${comentarioCierre || 'Checklist finalizado sin novedades'}`);

    onAddAuditLog(
      destino === 'Revisión QA' ? 'Terminada: requiere revisión QA' : 'Terminada: enviada a revisión',
      'Terreno (móvil)',
      selectedOt.codigo,
      selectedOt.plantaNombre,
      `Técnico terminó la OT. Comentario: ${comentarioCierre || 'N/A'}. Estado: ${destino}.`,
      destino === 'Revisión QA' ? 'Alta' : 'Media'
    );
    setComentarioCierre('');

    triggerSuccess(destino === 'Revisión QA'
      ? 'OT terminada y enviada a revisión QA.'
      : 'OT terminada. Queda "Por revisar" para tu supervisor.');
  };

  // 7. PAUSAR LA OT (17G: "Pausada" con su motivo; una condición insegura además bloquea y se escala)
  const handleRegisterBlocker = () => {
    if (!selectedOt) return;
    if (!blockerComment.trim()) {
      notify('Explica por qué se pausa el trabajo.');
      return;
    }
    const inseguro = blockerType === 'Condición insegura';

    const desiredOT: OT = {
      ...selectedOt,
      ...(inseguro ? { bloqueada: true } : {}),
      motivoBloqueo: `[${blockerType}] - ${blockerComment}`,
      // 17A Fase 2: motivo de espera codificado (como en SoftWrench)
      motivoEsperaCodigo: BLOCKER_TO_WAIT_CODE[blockerType] || 'OTRO',
      estado: 'Pausada'
    };
    const updatedOT = runTransition(selectedOt, desiredOT, `Pausada en terreno: ${blockerType}. ${blockerComment.trim()}`);
    if (!updatedOT) return;

    const index = ots.findIndex((o) => o.codigo === selectedOt.codigo);
    if (index !== -1) {
      const copy = [...ots];
      copy[index] = updatedOT;
      onUpdateOts(copy);
    }

    saveFieldBlockerToDB(selectedOt.codigo, blockerType, blockerComment);
    logFieldExecution(selectedOt.codigo, 'Blocker', `Bloqueo registrado: [${blockerType}] - ${blockerComment}`);

    // Una condición insegura se escala a Riesgos y Escalamientos
    if (inseguro) {
      const newEscalation: Escalation = {
        id: `ESC-FLD-${Date.now().toString().substring(7)}`,
        tipo: 'HSE',
        estado: 'En revisión',
        responsable: 'Alejandro Rojas',
        comentario: `Condición insegura en terreno: ${blockerComment}`,
        otVinculada: selectedOt.codigo,
        plantaVinculada: selectedOt.plantaNombre,
        fechaHora: new Date().toISOString().replace('T', ' ').substring(0, 16),
        criticidad: selectedOt.prioridad === 'Crítica' || selectedOt.prioridad === 'Alta' ? 'Alta' : 'Media',
        escaladoA: 'Jefe O&M'
      };
      onUpdateEscalaciones([newEscalation, ...escalaciones]);
    }

    onAddAuditLog(
      'OT pausada en terreno',
      'Terreno (móvil)',
      selectedOt.codigo,
      selectedOt.plantaNombre,
      `Trabajo pausado por: ${blockerType}. Justificación: ${blockerComment}.`,
      inseguro ? 'Alta' : 'Media'
    );

    setShowBlockerModal(false);
    setBlockerComment('');
    setSelectedOt(updatedOT);
    triggerSuccess(inseguro ? 'OT pausada y condición insegura escalada.' : 'OT pausada. Toca "Reanudar" cuando puedas seguir.');
  };

  // 7b. REANUDAR UNA OT PAUSADA
  const handleResume = () => {
    if (!selectedOt) return;
    const latest = otsLatestRef.current.find(o => o.codigo === selectedOt.codigo) ?? selectedOt;
    const updatedOT = runTransition(latest, { ...latest, estado: 'En progreso' }, 'Trabajo reanudado en terreno');
    if (!updatedOT) return;
    onUpdateOts(otsLatestRef.current.map(o => (o.codigo === updatedOT.codigo ? updatedOT : o)));
    setSelectedOt(updatedOT);
    onAddAuditLog('OT reanudada', 'Terreno (móvil)', updatedOT.codigo, updatedOT.plantaNombre, 'El técnico reanudó el trabajo.', 'Baja');
    triggerSuccess('OT "En progreso" de nuevo.');
  };

  // 8. ACCIONES DE SUPERVISOR DE TERRENO
  const handleSupervisorApproveEvidence = (otCode: string, evidenceId: string) => {
    const ot = ots.find(o => o.codigo === otCode);
    if (!ot || !ot.evidencePack) return;

    const updatedPack = ot.evidencePack.map(ev => {
      if (ev.evidenceId === evidenceId) {
        return { ...ev, status: 'Completado' as const };
      }
      return ev;
    });

    const updatedOT: OT = {
      ...ot,
      evidencePack: updatedPack
    };

    const index = ots.findIndex((o) => o.codigo === otCode);
    if (index !== -1) {
      const copy = [...ots];
      copy[index] = updatedOT;
      onUpdateOts(copy);
    }

    onAddAuditLog(
      'Evidencia Validada',
      'Terreno (supervisión)',
      otCode,
      ot.plantaNombre,
      `Supervisor valida y aprueba ítem fotográfico de evidencia ${evidenceId}.`,
      'Baja'
    );

    triggerSuccess('Evidencia aprobada correctamente por Supervisor.');
  };

  const handleSupervisorRejectToExecution = (otCode: string, comments: string) => {
    const ot = ots.find(o => o.codigo === otCode);
    if (!ot) return;

    if (!comments.trim()) {
      notify('Escribe el motivo para devolver la OT a terreno.');
      return;
    }
    const desiredOT: OT = {
      ...ot,
      propuestaCierreTerreno: false,
      estado: 'Devuelta a ejecución',
      motivoDevolucion: comments.trim(),
      comentarioDevolucion: comments.trim(),
    };
    const updatedOT = runTransition(ot, desiredOT, comments.trim());
    if (!updatedOT) return;

    const index = ots.findIndex((o) => o.codigo === otCode);
    if (index !== -1) {
      const copy = [...ots];
      copy[index] = updatedOT;
      onUpdateOts(copy);
    }

    onAddAuditLog(
      'OT Devuelta a Ejecución',
      'Terreno (supervisión)',
      otCode,
      ot.plantaNombre,
      `Supervisor devuelve OT a terreno. Comentario: ${comments || 'N/A'}.`,
      'Media'
    );

    triggerSuccess('OT rechazada y devuelta a ejecución en terreno.');
  };

  const handleSupervisorApproveFinalClosure = (otCode: string, comments: string) => {
    const ot = ots.find(o => o.codigo === otCode);
    if (!ot) return;

    const desiredOT: OT = {
      ...ot,
      propuestaCierreTerreno: false,
      estado: 'Completada',
      comentarioSupervisor: comments || undefined,
    };
    const updatedOT = runTransition(ot, desiredOT, comments.trim() || 'Revisada y completada por el supervisor de terreno.');
    if (!updatedOT) return;

    const index = ots.findIndex((o) => o.codigo === otCode);
    if (index !== -1) {
      const copy = [...ots];
      copy[index] = updatedOT;
      onUpdateOts(copy);
    }

    onAddAuditLog(
      'OT completada',
      'Terreno (supervisión)',
      otCode,
      ot.plantaNombre,
      `Supervisor revisó y completó la OT ${otCode}.`,
      'Alta'
    );

    triggerSuccess('OT completada.');
  };

  const handleSupervisorEscalate = (otCode: string, motive: string) => {
    const ot = ots.find(o => o.codigo === otCode);
    if (!ot) return;

    const updatedOT: OT = {
      ...ot,
      escalada: true,
      motivoEscalamiento: motive || 'Supervisor escala control a Coordinador O&M.'
    };

    const index = ots.findIndex((o) => o.codigo === otCode);
    if (index !== -1) {
      const copy = [...ots];
      copy[index] = updatedOT;
      onUpdateOts(copy);
    }

    const newEscalation: Escalation = {
      id: `ESC-SUP-${Date.now().toString().substring(7)}`,
      tipo: 'Técnico',
      estado: 'Escalado',
      responsable: 'Rodolfo Garcés',
      comentario: `Escalamiento de Supervisor: ${motive || 'Se requiere revisión jerárquica.'}`,
      otVinculada: otCode,
      plantaVinculada: ot.plantaNombre,
      fechaHora: new Date().toISOString().replace('T', ' ').substring(0, 16),
      criticidad: 'Alta',
      escaladoA: 'Jefe O&M'
    };

    onUpdateEscalaciones([newEscalation, ...escalaciones]);

    onAddAuditLog(
      'Escalamiento Jerárquico',
      'Terreno (supervisión)',
      otCode,
      ot.plantaNombre,
      `Supervisor escala formalmente el control de la OT al Coordinador O&M. Motivo: ${motive || 'N/A'}`,
      'Alta'
    );

    triggerSuccess('¡OT escalada formalmente al Coordinador O&M!');
  };

  // 17A UX P1: "Modo sol" (tema claro de alto contraste), recordado en este equipo
  // 17G: en un PC o laptop (≥1024 px) el técnico trabaja con lista a la izquierda y la OT completa a la derecha
  const consultaEscritorio = '(min-width: 1024px)';
  const [escritorio, setEscritorio] = useState<boolean>(() => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(consultaEscritorio).matches);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(consultaEscritorio);
    const cambio = () => setEscritorio(mq.matches);
    mq.addEventListener?.('change', cambio);
    return () => mq.removeEventListener?.('change', cambio);
  }, []);

  const [modoSol, setModoSol] = useState<boolean>(() => {
    try { return localStorage.getItem('orbi_tema_sol') === '1'; } catch { return false; }
  });
  const toggleModoSol = () => setModoSol(prev => {
    const next = !prev;
    try { localStorage.setItem('orbi_tema_sol', next ? '1' : '0'); } catch { /* sin almacenamiento */ }
    return next;
  });
  const etiquetaModoSol = modoSol ? 'Modo oscuro' : 'Modo sol';
  const IconoModoSol = modoSol ? Moon : Sun;
  const botonModoSol = (
    <Button variant="secondary" onClick={toggleModoSol} aria-pressed={modoSol} icon={<IconoModoSol />} className="shrink-0">
      {etiquetaModoSol}
    </Button>
  );
  const botonModoSolIcono = (
    <button
      type="button"
      onClick={toggleModoSol}
      aria-pressed={modoSol}
      aria-label={etiquetaModoSol}
      title={etiquetaModoSol}
      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-ink hover:bg-surface-raised"
    >
      <IconoModoSol className="h-5 w-5" aria-hidden="true" />
    </button>
  );

  // Los avisos de éxito usan el aviso común de la app (visible aunque el técnico haya bajado en la pantalla)
  const triggerSuccess = (msg: string) => notify(msg, 'success');

  // Estado de cada paso para la cabecera
  const pasoHecho = (n: number): boolean => {
    if (!selectedOt) return false;
    switch (n) {
      case 1: return Boolean(selectedOt.llegadaConfirmada);
      case 2: return Boolean(selectedOt.astFirmado);
      case 3: return tempChecklist.length > 0 && tempChecklist.every(c => c.completado || c.noAplica);
      case 4: return tempEvidenceList.length > 0;
      case 5: return Boolean(selectedOt.diagnosticoFinalTerreno);
      case 6: return Boolean(selectedOt.propuestaCierreTerreno) || esTerminadaEnTerreno(selectedOt.estado);
      default: return false;
    }
  };
  const pasoBloqueado = (n: number): boolean =>
    Boolean(selectedOt) && ((n > 1 && !selectedOt!.llegadaConfirmada) || (n > 2 && !selectedOt!.astFirmado && Boolean(selectedOt!.requiereAST)));

  const renderOT = (ot: OT) => {
    const pasos = getVisibleSteps(ot);
    const numPaso = Math.max(1, pasos.indexOf(executionStep) + 1);
    const total = pasos.length;
    const permisoOk = Boolean(tempPermisoTrabajoNum && tempPermisoTrabajoNum.trim());
    const requisitos = [
      ...(ot.requiereChecklist !== false ? [{ texto: 'Checklist completo', ok: tempChecklist.every(c => c.completado || c.noAplica) }] : []),
      ...(ot.requiereEvidencia !== false ? [{ texto: 'Al menos una foto', ok: tempEvidenceList.length > 0 }] : []),
      ...(ot.requiereAST ? [{ texto: 'AST firmado', ok: Boolean(ot.astFirmado) }] : []),
      ...(ot.requierePermisoTrabajo ? [{ texto: 'Permiso de trabajo registrado', ok: permisoOk }] : []),
    ];

    return (
      <div className="space-y-6">
        <CabeceraOT
            ot={ot}
            pasos={pasos}
            pasoActual={executionStep}
            onPaso={setExecutionStep}
            onVolver={() => setSelectedOt(null)}
            pasoHecho={pasoHecho}
            pasoBloqueado={pasoBloqueado}
            modoSol={botonModoSolIcono}
          />

        {/* 17G: Iniciar / Pausar / Reanudar con botones grandes */}
        <AccionesEstado
          ot={ot}
          onIniciar={handleConfirmArrival}
          onPausar={() => setShowBlockerModal(true)}
          onReanudar={handleResume}
        />

        {ot.estado === 'Devuelta a ejecución' && (
          <div className="space-y-1.5 border-l-4 border-danger pl-3 text-sm">
            <p className="flex items-center gap-1.5 font-semibold text-danger">
              <CornerDownRight className="h-4 w-4" aria-hidden="true" /> Devuelta para corregir
            </p>
            {ot.motivoDevolucion && <p className="text-ink"><span className="text-ink-muted">Motivo:</span> {ot.motivoDevolucion}</p>}
            {ot.comentarioDevolucion && <p className="text-ink"><span className="text-ink-muted">Revisor:</span> {ot.comentarioDevolucion}</p>}
            {ot.detallesFaltantes && <p className="text-ink"><span className="text-ink-muted">Falta:</span> {ot.detallesFaltantes}</p>}
            <p className="text-ink-muted">Corrige lo pedido y reenvía desde el paso Cierre.</p>
          </div>
        )}

        {/* Herramienta de pruebas (solo Super Admin; cambia datos reales de la OT) */}
        {userRole === 'SUPER_ADMIN_ORBI' && (
          <Plegable titulo="Herramienta de pruebas" resumen="solo Super Admin">
            <Campo label="Cambiar el tipo de esta OT para pruebas">
              <select
                value={mockOtType}
                onChange={(e) => { const val = e.target.value; setMockOtType(val); handleApplyMockType(val); }}
                className={campoClass}
              >
                <option value="">Elegir tipo…</option>
                <option value="simple">Simple (sin AST, checklist ni fotos)</option>
                <option value="preventivo">Preventiva (checklist y fotos)</option>
                <option value="correctivo_repuesto">Correctiva con repuestos</option>
                <option value="critica_ast">Crítica con AST</option>
                <option value="loto_hse">Con bloqueo LOTO y HSE</option>
              </select>
            </Campo>
          </Plegable>
        )}

        {executionStep === 1 && (
          <PasoEntrada
            ot={ot} paso={numPaso} totalPasos={total}
            hora={tempHoraLlegada} onHora={setTempHoraLlegada}
            observacion={tempObsLlegada} onObservacion={setTempObsLlegada}
            onConfirmar={handleConfirmArrival}
          />
        )}

        {executionStep === 2 && (
          <PasoAST
            paso={numPaso} totalPasos={total}
            firmado={tempASTFirmado} onFirmado={setTempASTFirmado}
            riesgos={tempRiesgos} onRiesgos={setTempRiesgos}
            permiso={tempPermisoTrabajoNum} onPermiso={setTempPermisoTrabajoNum}
            firma={tempFirmaEjecutor} onFirma={setTempFirmaEjecutor}
            onRegistrar={handleSaveSecurity}
          />
        )}

        {executionStep === 3 && (
          <PasoChecklist
            ot={ot}
            ots={ots}
            items={tempChecklist}
            paso={numPaso}
            totalPasos={total}
            userName={activeUserName}
            fotoOcupada={checklistPhotoBusy}
            onToggle={handleToggleChecklistField}
            onValor={handleChecklistValue}
            onObservacion={handleUpdateChecklistObs}
            onFoto={(idx, f) => { void handleChecklistPhoto(idx, f); }}
            onCrearSeguimiento={(nueva) => onUpdateOts([...otsLatestRef.current, nueva])}
            onGuardar={handleSaveChecklist}
          />
        )}

        {executionStep === 4 && (
          <PasoFotos
            paso={numPaso} totalPasos={total}
            fotos={tempEvidenceList}
            tipo={newEvidenceType} onTipo={setNewEvidenceType}
            etiqueta={newEvidenceLabel} onEtiqueta={setNewEvidenceLabel}
            descripcion={newEvidenceDesc} onDescripcion={setNewEvidenceDesc}
            subiendo={simulatingPhoto}
            onFoto={(f) => { void handleUploadPhoto(f); }}
            onBorrar={handleDeleteEvidence}
            onSiguiente={() => setNextVisibleStep(4)}
          />
        )}

        {executionStep === 5 && (
          <PasoRecursos
            ot={ot} paso={numPaso} totalPasos={total}
            mantenimiento={
              /* 17A Fase 2: horas por técnico, codificación de falla y motivo de espera */
              <OTMaintenanceFields
                ot={ot}
                ots={ots}
                userName={activeUserName}
                canEditPlanning={false}
                compact
                onChange={(patch) => {
                  const latest = otsLatestRef.current.find(o => o.codigo === ot.codigo) ?? ot;
                  const updated: OT = { ...latest, ...patch };
                  setSelectedOt(updated);
                  onUpdateOts(otsLatestRef.current.map(o => (o.codigo === updated.codigo ? updated : o)));
                }}
              />
            }
            hh={tempHhReales} onHh={setTempHhReales}
            diagnostico={tempDiagnosticoFinal} onDiagnostico={setTempDiagnosticoFinal}
            accion={tempAccionRealizada} onAccion={setTempAccionRealizada}
            repuestosUsados={tempSparesUsed}
            inventario={loadInventory().filter(item => item.plantaNombre === ot.plantaNombre)}
            repuestoId={selectedRepuestoId} onRepuestoId={setSelectedRepuestoId}
            cantidad={repuestoCantidad} onCantidad={setRepuestoCantidad}
            onAgregarRepuesto={handleAddRepuestoTerreno}
            onQuitarRepuesto={handleRemoveRepuestoTerreno}
            onGuardar={handleSaveHHAndDiagnosis}
          />
        )}

        {executionStep === 6 && (
          <PasoCierre
            ot={ot} paso={numPaso} totalPasos={total}
            requisitos={requisitos}
            comentario={comentarioCierre} onComentario={setComentarioCierre}
            onTerminar={handleProposeClosure}
            onBloqueo={() => setShowBlockerModal(true)}
          />
        )}
      </div>
    );
  };

  const pestañaRol = (id: 'ejecucion' | 'supervisor', label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={activeTab === id}
      onClick={() => { setActiveTab(id); setSelectedOt(null); }}
      className={`min-h-11 flex-1 rounded-[var(--radius-control)] px-3 text-sm font-semibold transition-colors ${
        activeTab === id ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
      }`}
    >
      {label}
    </button>
  );

  return (
    <div id="vista-terreno-container" className={`min-h-full bg-page text-ink sm:p-6 sm:rounded-[var(--radius-card)] ${modoSol ? 'tema-sol' : ''}`}>
      {/* En el PC: título de la vista. En un teléfono real se muestra solo la app de terreno, a pantalla completa */}
      <div className="mb-6 hidden items-end justify-between gap-4 border-b border-line pb-5 sm:flex">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink">{escritorio && !isSupervisorRole ? "Mis órdenes de trabajo" : "Vista Terreno"}</h1>
          <p className="mt-1 text-sm text-ink-muted">{escritorio && !isSupervisorRole ? "Tus OTs asignadas, listas para trabajar desde este equipo." : "Así ven los técnicos sus OTs en el teléfono."}</p>
        </div>
        <p className="text-sm text-ink-muted">Usuario: <span className="font-semibold text-ink">{activeUserName}</span></p>
      </div>

      {escritorio && activeTab === 'ejecucion' ? (
        /* 17G: vista de escritorio del técnico: mis OTs a la izquierda, la OT completa a la derecha */
        <div className="space-y-4" data-vista="escritorio">
          {isSupervisorRole && (
            <div role="tablist" aria-label="Modo de Vista Terreno" className="flex max-w-sm gap-1 rounded-[var(--radius-control)] bg-surface-raised p-1">
              {pestañaRol('ejecucion', 'Mi trabajo')}
              {pestañaRol('supervisor', 'Supervisión')}
            </div>
          )}
          <div className="grid grid-cols-12 items-start gap-6">
            <aside aria-label="Mis OTs" className="col-span-4 max-h-[calc(100vh-9rem)] overflow-y-auto rounded-[var(--radius-card)] border border-line bg-surface p-4 xl:col-span-3">
              <BandejaTerreno
                ots={filteredMyOts}
                conteos={conteosFiltro}
                filtro={quickFilter}
                onFiltro={setQuickFilter}
                busqueda={searchQuery}
                onBusqueda={setSearchQuery}
                onAbrir={handleSelectOt}
                hoy={hoyLocal}
                botonModoSol={botonModoSol}
              />
            </aside>
            <section aria-label="OT seleccionada" className="col-span-8 rounded-[var(--radius-card)] border border-line bg-surface p-4 xl:col-span-9">
              {selectedOt ? renderOT(selectedOt) : (
                <div className="space-y-6">
                  <p className="text-base text-ink-muted">Elige una OT de la lista para trabajarla: checklist, fotos, horas y término, todo en esta pantalla.</p>
                  <PanelEscritorio ots={myOts} />
                </div>
              )}
            </section>
          </div>
        </div>
      ) : (
      <div className="grid grid-cols-1 items-start sm:gap-8 lg:grid-cols-12">
        <div className="flex justify-center lg:col-span-5 xl:col-span-4">
          <div className="flex w-full flex-col sm:max-w-[400px] sm:overflow-hidden sm:rounded-[28px] sm:border sm:border-line sm:shadow-xl">
            {isSupervisorRole && (
              <div role="tablist" aria-label="Modo de Vista Terreno" className="m-4 mb-0 flex gap-1 rounded-[var(--radius-control)] bg-surface-raised p-1">
                {pestañaRol('ejecucion', 'Mi trabajo')}
                {pestañaRol('supervisor', 'Supervisión')}
              </div>
            )}

            <div className="flex-1 p-4 sm:h-[720px] sm:overflow-y-auto">
              {activeTab === 'ejecucion' && (
                selectedOt ? renderOT(selectedOt) : (
                  <BandejaTerreno
                    ots={filteredMyOts}
                    conteos={conteosFiltro}
                    filtro={quickFilter}
                    onFiltro={setQuickFilter}
                    busqueda={searchQuery}
                    onBusqueda={setSearchQuery}
                    onAbrir={handleSelectOt}
                    hoy={hoyLocal}
                    botonModoSol={botonModoSol}
                  />
                )
              )}

              {activeTab === 'supervisor' && (
                <PanelSupervisor
                  porRevisar={closureProposalOts}
                  bloqueadas={blockedOts}
                  busqueda={searchQuery}
                  onBusqueda={setSearchQuery}
                  onDevolver={handleSupervisorRejectToExecution}
                  onAprobar={handleSupervisorApproveFinalClosure}
                  onEscalar={handleSupervisorEscalate}
                />
              )}
            </div>
          </div>
        </div>

        <div className="hidden sm:block lg:col-span-7 xl:col-span-8">
          <PanelEscritorio ots={ots} />
        </div>
      </div>
      )}

      {showBlockerModal && selectedOt && (
        <ModalBloqueo
          tipo={blockerType}
          onTipo={setBlockerType}
          comentario={blockerComment}
          onComentario={setBlockerComment}
          onCerrar={() => setShowBlockerModal(false)}
          onRegistrar={handleRegisterBlocker}
        />
      )}
    </div>
  );
}
