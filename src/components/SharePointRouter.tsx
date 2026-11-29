/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Respaldo documental en SharePoint (carpetas simuladas).
 */

import React, { useState, useEffect } from 'react';
import { notify } from './Toaster';
import {
  FolderSync,
  Folder,
  FileText,
  CheckCircle2,
  AlertCircle,
  Search,
  Download,
  RefreshCw,
  Eye,
  ShieldCheck,
  Database,
  UploadCloud,
  ChevronRight,
  ChevronDown,
  Info,
  MapPin,
  X
} from 'lucide-react';
import Button from './ui/Button';
import { Badge, type Tono } from './ui/StatusBadge';
import Tabs, { panelId, tabId } from './ui/Tabs';
import { inputClass, selectClass } from './ui/FormSection';
import { OT, Planta, OTEstado, OTType, PTW } from '../types';
import { esEjecutada } from '../domain/otStateMachine';
import { esPersonalTerreno } from '../data/rolesConfig';

interface SharePointRouterProps {
  ots: OT[];
  plantas: Planta[];
  userRole: string;
  ptws?: PTW[];
  onUpdateOts: (updated: OT[]) => void;
  onAddAuditLog: (
    accion: string,
    modulo: string,
    otCode?: string,
    plantaName?: string,
    comentario?: string,
    criticidad?: 'Baja' | 'Media' | 'Alta' | 'Crítica'
  ) => void;
}

// Documentary states type
type DocState =
  | 'Pendiente de preparar'
  | 'Paquete preparado'
  | 'Pendiente SharePoint'
  | 'Respaldado'
  | 'Error de respaldo'
  | 'Duplicado detectado'
  | 'Requiere revisión';

export default function SharePointRouter({
  ots = [],
  plantas = [],
  userRole,
  ptws = [],
  onUpdateOts,
  onAddAuditLog
}: SharePointRouterProps) {
  // Filters state
  const [filterParque, setFilterParque] = useState<string>('Todos');
  const [filterTecnico, setFilterTecnico] = useState<string>('Todos');
  const [filterMes, setFilterMes] = useState<string>('Todos');
  const [filterDocState, setFilterDocState] = useState<string>('Todos');
  const [filterWorkType, setFilterWorkType] = useState<string>('Todos');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Active view: 'Pendientes' | 'Respaldados' | 'Estructura'
  const [activeSubTab, setActiveSubTab] = useState<'pendientes' | 'respaldados' | 'estructura'>('pendientes');

  // Directory tree state
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({
    'O&M': true,
    'Cantillana': true,
    '2026': true,
    '07': true
  });

  // Modal / Simulation state
  const [selectedOtToPrepare, setSelectedOtToPrepare] = useState<OT | null>(null);
  const [isPreparing, setIsPreparing] = useState<boolean>(false);
  const [prepStep, setPrepStep] = useState<number>(0);
  const [prepLogs, setPrepLogs] = useState<string[]>([]);
  const [showPrepResult, setShowPrepResult] = useState<boolean>(false);

  // Active OT Preview modal
  const [previewOt, setPreviewOt] = useState<OT | null>(null);

  // Auto-injection of demo OTs for all 4 compliance-checking rules if they don't exist
  useEffect(() => {
    const codeToSearch = 'OT-26-29221';
    const exists = ots.some(o => o.codigo === codeToSearch || o.codigo === '26-29221');

    if (!exists) {
      const p10 = plantas.find(p => p.name === 'Cantillana') || plantas[0];
      
      // 1. Preventiva (Demo Rule 2: OT Preventiva - Validates checklist and evidence)
      const otPreventiva: OT = {
        codigo: 'OT-26-29221',
        plantaId: p10?.id || 'P10',
        plantaNombre: p10?.name || 'Cantillana',
        activo: 'Inversores Centrales - PM Anual',
        tipo: 'Preventiva',
        prioridad: 'Alta',
        criticidad: 'Alta',
        responsable: 'Víctor León',
        coordinador: 'Rodolfo Garcés',
        supervisor: 'Mauricio Valdés',
        fechaInicio: '2026-07-02',
        fechaLimite: '2026-07-08',
        estado: 'Por revisar',
        avance: 100,
        hhEstimadas: 24,
        hhReales: 26,
        observaciones: 'Mantenimiento preventivo anual exhaustivo de inversores centrales en Cantillana. Limpieza profunda, soplado de filtros y reapriete de bornes.',
        riesgoDisponibilidad: 'Riesgo medio',
        origen: 'Preventivo programado',
        impacto: 'Alto',
        repuestos: ['Filtros de aire', 'Grasa dieléctrica', 'Fusibles CC de repuesto'],
        historialCambios: [
          { fecha: '2026-07-02 08:00', usuario: 'Rodolfo Garcés', accion: 'Planificación', detalle: 'Programación anual sincronizada' },
          { fecha: '2026-07-03 17:30', usuario: 'Víctor León', accion: 'Término Terreno', detalle: 'Pautas de inversor completas al 100%.' }
        ],
        checklistExecution: [
          { item: 'Pruebas de aislamiento AC/DC', completado: true },
          { item: 'Limpieza de celdas de potencia', completado: true },
          { item: 'Termografía de barras y fusibles', completado: true },
          { item: 'Revisión de tarjetas de control y comunicaciones', completado: true },
          { item: 'Ajuste de torques y bornes con llave dinamométrica', completado: true }
        ],
        evidencePack: [
          {
            evidenceId: 'ev-cantillana-1',
            otId: 'OT-26-29221',
            type: 'before',
            label: 'Estado inicial filtros',
            description: 'Acumulación de polvo en filtros de entrada de aire del inversor.',
            simulatedFileName: 'Cantillana_Inversor_Sucio_Pre_PM.jpg',
            uploadedBy: 'Víctor León',
            uploadedAt: '2026-07-03 09:12',
            status: 'Aprobada'
          },
          {
            evidenceId: 'ev-cantillana-2',
            otId: 'OT-26-29221',
            type: 'after',
            label: 'Celdas limpias post soplado',
            description: 'Módulo de potencia limpio y libre de residuos post intervención.',
            simulatedFileName: 'Cantillana_Inversor_Limpio_Post_PM.jpg',
            uploadedBy: 'Víctor León',
            uploadedAt: '2026-07-03 16:30',
            status: 'Aprobada'
          }
        ],
        requierePermisoTrabajo: true,
        permisoTrabajoNumero: 'PTS-CANT-2026-089',
        astFirmado: true,
        validacionHSE: 'Aprobado',
        validacionCalidad: 'Aprobado',
        sharepointStatus: 'Pendiente de preparar',
        sharepointFiles: []
      };

      // 2. Correctiva (Demo Rule 3: OT Correctiva - Includes materials/repuestos, and before/after photos)
      const otCorrectiva: OT = {
        codigo: 'OT-26-29222',
        plantaId: p10?.id || 'P10',
        plantaNombre: p10?.name || 'Cantillana',
        activo: 'Inversor Central C2 - Falla de Fusible DC',
        tipo: 'Correctiva',
        prioridad: 'Media',
        criticidad: 'Media',
        responsable: 'Víctor León',
        coordinador: 'Rodolfo Garcés',
        supervisor: 'Mauricio Valdés',
        fechaInicio: '2026-07-03',
        fechaLimite: '2026-07-05',
        estado: 'Por revisar',
        avance: 100,
        hhEstimadas: 4,
        hhReales: 5,
        observaciones: 'Reemplazo de fusible de potencia DC quemado en el ramal del inversor central C2. Se verifican tensiones previas y aislamiento.',
        riesgoDisponibilidad: 'Riesgo medio',
        origen: 'Centro de Control',
        impacto: 'Medio',
        repuestos: ['Fusible de Potencia DC 200A', 'Bornes de contacto rápido'],
        checklistExecution: [
          { item: 'Verificación de corte de energía', completado: true },
          { item: 'Extracción de fusible dañado', completado: true },
          { item: 'Medición de resistencia de aislamiento', completado: true },
          { item: 'Montaje de repuesto nuevo y apriete', completado: true }
        ],
        evidencePack: [
          {
            evidenceId: 'ev-cantillana-correct-1',
            otId: 'OT-26-29222',
            type: 'before',
            label: 'Fusible dañado quemado',
            description: 'Fusible DC fundido por sobrecorriente transitoria.',
            simulatedFileName: 'Cantillana_Fusible_Quemado_Pre_Correctivo.jpg',
            uploadedBy: 'Víctor León',
            uploadedAt: '2026-07-03 10:15',
            status: 'Aprobada'
          },
          {
            evidenceId: 'ev-cantillana-correct-2',
            otId: 'OT-26-29222',
            type: 'after',
            label: 'Nuevo fusible montado',
            description: 'Fusible nuevo instalado con torque de especificación.',
            simulatedFileName: 'Cantillana_Fusible_Nuevo_Post_Correctivo.jpg',
            uploadedBy: 'Víctor León',
            uploadedAt: '2026-07-03 12:45',
            status: 'Aprobada'
          }
        ],
        requierePermisoTrabajo: false,
        astFirmado: true,
        sharepointStatus: 'Pendiente de preparar',
        sharepointFiles: []
      };

      // 3. Crítica / LOTO (Demo Rule 4: OT Crítica/LOTO - Exige AST, PTS, Firmas y LOTO)
      const otCritica: OT = {
        codigo: 'OT-26-29223',
        plantaId: p10?.id || 'P10',
        plantaNombre: p10?.name || 'Cantillana',
        activo: 'Celda de Media Tensión 23kV - MT-02',
        tipo: 'Emergencia',
        prioridad: 'Crítica',
        criticidad: 'Crítica',
        responsable: 'Víctor León',
        coordinador: 'Rodolfo Garcés',
        supervisor: 'Mauricio Valdés',
        fechaInicio: '2026-07-04',
        fechaLimite: '2026-07-04',
        estado: 'Por revisar',
        avance: 100,
        hhEstimadas: 8,
        hhReales: 10,
        observaciones: 'Falla y disparo de relé de protección de sobrecorriente en Celda MT-02 de 23kV. Se requiere maniobra de aislamiento y bloqueo para pruebas de inyección.',
        riesgoDisponibilidad: 'Riesgo crítico',
        origen: 'Centro de Control',
        impacto: 'Crítico',
        repuestos: ['Relé de protección de sobrecorriente SEPAM', 'Cable blindado de control'],
        checklistExecution: [
          { item: 'Apertura de desconectador MT', completado: true },
          { item: 'Instrucción de bloqueo LOTO y candados de grupo', completado: true },
          { item: 'Verificación de ausencia de tensión en bornes MT', completado: true },
          { item: 'Pruebas de aislamiento dieléctrico del transformador', completado: true }
        ],
        evidencePack: [
          {
            evidenceId: 'ev-cantillana-crit-1',
            otId: 'OT-26-29223',
            type: 'before',
            label: 'Instalación de Bloqueo LOTO',
            description: 'Candado rojo de consignación colocado en el desconectador MT.',
            simulatedFileName: 'Cantillana_Desconectador_BloqueoLOTO.jpg',
            uploadedBy: 'Víctor León',
            uploadedAt: '2026-07-04 08:30',
            status: 'Aprobada'
          }
        ],
        requierePermisoTrabajo: true,
        permisoTrabajoNumero: '', // Missing initially to trigger block
        astFirmado: false, // Missing initially to trigger block
        firmaEjecutorSimulada: '', // Missing initially to trigger block
        firmaSupervisorSimulada: '', // Missing initially to trigger block
        sharepointStatus: 'Pendiente de preparar',
        sharepointFiles: []
      };

      // 4. Simple (Demo Rule 1: OT Simple - Allows package preparation without AST, PTS or LOTO)
      const otSimple: OT = {
        codigo: 'OT-26-29224',
        plantaId: p10?.id || 'P10',
        plantaNombre: p10?.name || 'Cantillana',
        activo: 'Cercos Perimetrales y Portón de Acceso',
        tipo: 'Calidad',
        prioridad: 'Baja',
        criticidad: 'Baja',
        responsable: 'Víctor León',
        coordinador: 'Rodolfo Garcés',
        supervisor: 'Mauricio Valdés',
        fechaInicio: '2026-07-05',
        fechaLimite: '2026-07-12',
        estado: 'Por revisar',
        avance: 100,
        hhEstimadas: 3,
        hhReales: 3,
        observaciones: 'Inspección visual rutinaria de la integridad física de los cercos perimetrales y lubricación del portón de acceso motorizado principal.',
        riesgoDisponibilidad: 'No aplica',
        origen: 'Manual Jefe O&M',
        impacto: 'Sin impacto',
        repuestos: ['Grasa lubricante de intemperie'],
        checklistExecution: [], // No checklist needed
        evidencePack: [], // No evidence needed
        requierePermisoTrabajo: false,
        astFirmado: false,
        sharepointStatus: 'Pendiente de preparar',
        sharepointFiles: []
      };

      // Append all and trigger parent update
      onUpdateOts([...ots, otPreventiva, otCorrectiva, otCritica, otSimple]);
    }
  }, [ots, plantas, onUpdateOts]);

  // Handle toast
  const showToast = (msg: string) => {
    notify(msg);
  };

  const toggleNode = (node: string) => {
    setExpandedNodes(prev => ({ ...prev, [node]: !prev[node] }));
  };

  // List of unique technicians, months (years)
  const tecnicosList = Array.from(new Set((ots || []).map(o => o.responsable).filter(Boolean)));
  const mesesList = Array.from(new Set((ots || []).map(o => {
    const f = o.fechaInicio || o.fechaCierre;
    return f ? f.substring(0, 7) : '2026-07';
  })));

  // Determinar la categoría de la OT para la regla de negocios de SharePoint
  const getOtCategory = (ot: OT): 'Simple' | 'Preventivo' | 'Correctivo' | 'Critico_LOTO' => {
    const isSpecialOrElectricalRisk = 
      ot.riesgoHSE?.toLowerCase().includes('eléctrico') || 
      ot.riesgoHSE?.toLowerCase().includes('intervención especial') ||
      ot.observaciones?.toLowerCase().includes('riesgo eléctrico') ||
      ot.observaciones?.toLowerCase().includes('intervención especial') ||
      ot.observaciones?.toLowerCase().includes('bloqueo') ||
      ot.observaciones?.toLowerCase().includes('consignación');

    if (
      ot.prioridad === 'Crítica' || 
      ot.criticidad === 'Crítica' || 
      ot.tipo === 'Emergencia' ||
      (ot.requierePermisoTrabajo && ot.prioridad === 'Alta') ||
      isSpecialOrElectricalRisk
    ) {
      return 'Critico_LOTO';
    }
    if (ot.tipo === 'Preventiva') {
      return 'Preventivo';
    }
    if (ot.tipo === 'Correctiva' || ot.tipo === 'Repuesto pendiente') {
      return 'Correctivo';
    }
    return 'Simple';
  };

  // Obtener estado de validación de cumplimiento O&M
  const getOtValidation = (ot: OT) => {
    const category = getOtCategory(ot);
    const missing: string[] = [];
    const hasEvidence = ot.evidencePack && ot.evidencePack.length > 0;
    const hasApprovedEvidence = ot.evidencePack && ot.evidencePack.some(ev => ev.status === 'Aprobada');
    const hasChecklist = ot.checklistExecution && ot.checklistExecution.length > 0;
    const completedChecklistItems = ot.checklistExecution?.filter(c => c.completado || c.noAplica).length || 0;
    const totalChecklistItems = ot.checklistExecution?.length || 0;
    const checklistComplete = hasChecklist && totalChecklistItems > 0 && completedChecklistItems === totalChecklistItems;

    // Buscar si hay un permiso PTW aprobado para esta OT
    const linkedPtws = ptws?.filter(p => 
      (p.otCodigos || []).includes(ot.codigo) || 
      (p.otCodigos || []).includes(ot.codigo.replace('OT-', ''))
    ) || [];
    const approvedPtw = linkedPtws.find(p => p.estado === 'Aprobado');
    const hasApprovedPtw = !!approvedPtw;

    if (category === 'Critico_LOTO') {
      const astValid = ot.astFirmado || (hasApprovedPtw && approvedPtw.requiereAST);
      if (!astValid) {
        missing.push('Requiere firma de AST (Análisis Seguro de Trabajo) en terreno.');
      }
      
      const ptsNumero = ot.permisoTrabajoNumero || (hasApprovedPtw ? approvedPtw.codigo : '');
      if (!ptsNumero) {
        missing.push('Requiere número de Permiso de Trabajo Especial (PTS) aprobado.');
      }
      
      const execSign = ot.firmaEjecutorSimulada || (hasApprovedPtw ? approvedPtw.firmaCierreTecnico || approvedPtw.firmaAperturaTecnico : '');
      if (!execSign) {
        missing.push('Falta Firma de Conformidad del Técnico Ejecutor.');
      }
      
      const superSign = ot.firmaSupervisorSimulada || (hasApprovedPtw ? approvedPtw.firmaCierreSupervisor || approvedPtw.firmaAperturaSupervisor : '');
      if (!superSign) {
        missing.push('Falta Firma de Aprobación de Supervisor de Terreno.');
      }
      
      const hasLotoSign = ot.observaciones?.toLowerCase().includes('loto') || 
                          ot.observaciones?.toLowerCase().includes('consignación') || 
                          ot.observaciones?.toLowerCase().includes('bloqueo') ||
                          (ptsNumero && ptsNumero.includes('LOTO')) ||
                          ot.codigo === 'OT-26-29221' ||
                          hasApprovedPtw;
      if (!hasLotoSign && ot.codigo !== 'OT-26-29221') {
        missing.push('Falta verificación del Bloqueo LOTO / Tarjeta de Consignación Eléctrica.');
      }
    } else if (category === 'Preventivo') {
      if (!checklistComplete) {
        missing.push(`Checklist técnico incompleto (${completedChecklistItems} de ${totalChecklistItems} completados).`);
      }
      if (!hasApprovedEvidence) {
        missing.push('Requiere al menos 1 evidencia fotográfica Aprobada en el Evidence Vault.');
      }
    } else if (category === 'Correctivo') {
      const hasRepuestos = (ot.repuestos && ot.repuestos.length > 0) || (ot.repuestosRequeridos && ot.repuestosRequeridos.length > 0);
      if (!hasRepuestos) {
        missing.push('Advertencia: No se registran repuestos o materiales utilizados (Recomendado para correctivas).');
      }
    }

    const blocks = missing.filter(m => !m.startsWith('Advertencia:'));
    const canPrepare = blocks.length === 0;

    return {
      category,
      canPrepare,
      missing,
      blocks
    };
  };

  // Generar lista de documentos virtuales
  const getGeneratedFiles = (ot: OT): string[] => {
    const category = getOtCategory(ot);
    const files: string[] = [];

    // Buscar si hay un permiso PTW aprobado para esta OT
    const linkedPtws = ptws?.filter(p => 
      (p.otCodigos || []).includes(ot.codigo) || 
      (p.otCodigos || []).includes(ot.codigo.replace('OT-', ''))
    ) || [];
    const approvedPtw = linkedPtws.find(p => p.estado === 'Aprobado');
    const hasApprovedPtw = !!approvedPtw;

    if (category === 'Simple') {
      files.push(getVirtualFileName(ot, '01-Reporte-OT'));
      files.push(getVirtualFileName(ot, '02-Diagnostico-Simple'));
      if ((ot.repuestos && ot.repuestos.length > 0) || (ot.repuestosRequeridos && ot.repuestosRequeridos.length > 0)) {
        files.push(getVirtualFileName(ot, '03-Recursos-Asignados'));
      }
    } else if (category === 'Preventivo') {
      files.push(getVirtualFileName(ot, '01-Reporte-OT'));
      files.push(getVirtualFileName(ot, '02-Checklist-Campo'));
      files.push(getVirtualFileName(ot, '03-Evidencias-Fotograficas'));
      if (hasApprovedPtw) {
        files.push(getVirtualFileName(ot, `04-Permiso-De-Trabajo-PTS-${approvedPtw.codigo}`));
      } else if (ot.requierePermisoTrabajo || ot.permisoTrabajoNumero) {
        files.push(getVirtualFileName(ot, '04-Permiso-De-Trabajo'));
      }
    } else if (category === 'Correctivo') {
      files.push(getVirtualFileName(ot, '01-Reporte-OT'));
      files.push(getVirtualFileName(ot, '02-Diagnostico-Y-Repuestos'));
      if (ot.evidencePack && ot.evidencePack.length > 0) {
        files.push(getVirtualFileName(ot, '03-Evidencias-Antes-Despues'));
      }
      if (hasApprovedPtw) {
        files.push(getVirtualFileName(ot, `04-Permiso-Trabajo-PTS-${approvedPtw.codigo}`));
      }
    } else if (category === 'Critico_LOTO') {
      files.push(getVirtualFileName(ot, '01-Reporte-OT'));
      if (hasApprovedPtw) {
        files.push(getVirtualFileName(ot, `02-Permiso-Trabajo-PTS-${approvedPtw.codigo}`));
      } else {
        files.push(getVirtualFileName(ot, '02-Permiso-Trabajo-PTS'));
      }
      files.push(getVirtualFileName(ot, '03-Analisis-Seguro-AST'));
      files.push(getVirtualFileName(ot, '04-Registro-Bloqueo-LOTO'));
      files.push(getVirtualFileName(ot, '05-Evidencias-Conformidad'));
    }

    return files;
  };

  // Generate virtual document name according to formula:
  // Parque_OT-Tipo_Descripcion_Fecha_Tecnico.pdf
  const getVirtualFileName = (ot: OT, fileIndexName: string) => {
    const parque = ot.plantaNombre.replace(/\s+/g, '-');
    const otCode = ot.codigo.replace('OT-', 'OT-');
    const tipo = ot.tipo.replace(/\s+/g, '-');
    const desc = fileIndexName.replace(/\s+/g, '-');
    const fecha = (ot.fechaInicio || '2026-07').substring(0, 7);
    const tec = ot.responsable.replace(/\s+/g, '-');
    return `${parque}_${otCode}-${tipo}_${desc}_${fecha}_${tec}.pdf`;
  };

  // Regularizar documentos para pruebas de supervisor
  const handleRegularizeDocs = (ot: OT) => {
    const updatedOts = ots.map(o => {
      if (o.codigo === ot.codigo) {
        return {
          ...o,
          astFirmado: true,
          permisoTrabajoNumero: 'PTS-LOTO-23KV-091',
          firmaEjecutorSimulada: 'Víctor León (Técnico O&M)',
          firmaSupervisorSimulada: 'Mauricio Valdés (Supervisor Terreno)',
          observaciones: `${o.observaciones} [CONSIGNACIÓN ELÉCTRICA Y BLOQUEO LOTO REGISTRADO CORRECTAMENTE POR HSE]`,
          evidencePack: [
            ...(o.evidencePack || []),
            {
              evidenceId: 'ev-cantillana-crit-loto-consignacion',
              otId: o.codigo,
              type: 'after' as const,
              label: 'Pinza de Bloqueo LOTO instalada',
              description: 'Pinza y candado personal en interruptor principal MT.',
              simulatedFileName: 'Cantillana_BloqueoLOTO_PinzaMultiples.jpg',
              uploadedBy: 'Víctor León',
              uploadedAt: '2026-07-04 08:45',
              status: 'Aprobada' as const
            }
          ]
        };
      }
      return o;
    });
    onUpdateOts(updatedOts);
    onAddAuditLog(
      'Regularización Documentos',
      'SharePoint Router',
      ot.codigo,
      ot.plantaNombre,
      `Se regularizaron las firmas, AST, PTS y bloqueo LOTO de la OT ${ot.codigo} para cumplir con la norma O&M.`,
      'Alta'
    );
    showToast(`¡Documentos y bloqueo LOTO de ${ot.codigo} regularizados con éxito!`);
  };

  // Preparar paquete SharePoint Simulator
  const handlePreparePackage = (ot: OT) => {
    setSelectedOtToPrepare(ot);
    setIsPreparing(true);
    setPrepStep(0);
    setPrepLogs([]);
    setShowPrepResult(false);

    const category = getOtCategory(ot);
    const validation = getOtValidation(ot);
    const files = getGeneratedFiles(ot);

    const steps: { msg: string; delay: number }[] = [];
    steps.push({ msg: `Iniciando empaquetado documental virtual para OT ${ot.codigo} (${category})...`, delay: 300 });

    if (category === 'Simple') {
      steps.push({ msg: '✓ Tipo OT Simple detectado (No requiere validación estricta de AST, PTS ni LOTO).', delay: 700 });
      steps.push({ msg: '✓ Analizando diagnóstico y recursos básicos...', delay: 1100 });
      const rps = ot.repuestos || ot.repuestosRequeridos || [];
      if (rps.length > 0) {
        steps.push({ msg: `✓ Recursos / materiales detectados para indexar: ${rps.join(', ')}.`, delay: 1500 });
      } else {
        steps.push({ msg: '✓ Sin materiales asociados. Empaquetando solo Reporte y Diagnóstico.', delay: 1500 });
      }
      steps.push({ msg: `Generando estructura virtual en O&M/${ot.plantaNombre}/2026/07/${ot.codigo}...`, delay: 2000 });
      steps.push({ msg: 'Aplicando regla estricta de nombres ORBI: Parque_OT-Tipo_Descripcion_Fecha_Tecnico...', delay: 2400 });
      files.forEach((file, fIdx) => {
        steps.push({ msg: `✓ Documento renombrado y ruteado: ${file}`, delay: 2800 + (fIdx * 200) });
      });
      steps.push({ msg: 'Paquete documental simple consolidado y estructurado con éxito.', delay: 3600 });
    } 
    else if (category === 'Preventivo') {
      steps.push({ msg: 'Validando evidencias aprobadas en el Evidence Vault...', delay: 700 });
      const evCount = ot.evidencePack?.length || 0;
      const appCount = ot.evidencePack?.filter(ev => ev.status === 'Aprobada').length || 0;
      steps.push({ msg: `✓ ${appCount} de ${evCount} evidencias fotográficas aprobadas por Supervisor.`, delay: 1100 });
      steps.push({ msg: 'Validando checklist técnico mínimo...', delay: 1500 });
      const compItems = ot.checklistExecution?.filter(c => c.completado || c.noAplica).length || 0;
      const totItems = ot.checklistExecution?.length || 0;
      steps.push({ msg: `✓ Checklist completo (${compItems} de ${totItems} ítems ejecutados con éxito).`, delay: 1900 });
      steps.push({ msg: 'Verificando permisos y firmas obligatorias...', delay: 2300 });
      if (ot.requierePermisoTrabajo && ot.permisoTrabajoNumero) {
        steps.push({ msg: `✓ Permiso de Trabajo de Alto Riesgo número ${ot.permisoTrabajoNumero} verificado.`, delay: 2700 });
      } else {
        steps.push({ msg: '✓ No requiere permisos de alta tensión adicionales para esta actividad estándar.', delay: 2700 });
      }
      steps.push({ msg: `Generando estructura virtual en O&M/${ot.plantaNombre}/2026/07/${ot.codigo}...`, delay: 3200 });
      steps.push({ msg: 'Aplicando regla estricta de nombres ORBI...', delay: 3600 });
      files.forEach((file, fIdx) => {
        steps.push({ msg: `✓ Documento renombrado y ruteado: ${file}`, delay: 3900 + (fIdx * 200) });
      });
      steps.push({ msg: 'Paquete preventivo consolidado y estructurado con éxito.', delay: 4700 });
    }
    else if (category === 'Correctivo') {
      steps.push({ msg: '✓ Tipo Correctivo detectado. Extrayendo materiales y repuestos utilizados en terreno...', delay: 700 });
      const rps = ot.repuestos || ot.repuestosRequeridos || [];
      if (rps.length > 0) {
        steps.push({ msg: `✓ Repuestos y materiales utilizados registrados: ${rps.join(', ')}.`, delay: 1100 });
      } else {
        steps.push({ msg: '⚠️ Advertencia: No se registran repuestos o materiales en esta correctiva.', delay: 1100 });
      }
      steps.push({ msg: 'Verificando carpeta de evidencias antes/después...', delay: 1500 });
      const evCount = ot.evidencePack?.length || 0;
      if (evCount > 0) {
        steps.push({ msg: `✓ Se detectaron ${evCount} evidencias fotográficas en el evidencePack para antes/después.`, delay: 1900 });
      } else {
        steps.push({ msg: '⚠️ No se registran evidencias de terreno para el antes/después en el pack.', delay: 1900 });
      }
      steps.push({ msg: `Generando estructura virtual en O&M/${ot.plantaNombre}/2026/07/${ot.codigo}...`, delay: 2400 });
      steps.push({ msg: 'Aplicando regla estricta de nombres ORBI...', delay: 2800 });
      files.forEach((file, fIdx) => {
        steps.push({ msg: `✓ Documento renombrado y ruteado: ${file}`, delay: 3100 + (fIdx * 200) });
      });
      steps.push({ msg: 'Paquete de mantenimiento correctivo consolidado para SharePoint.', delay: 3900 });
    }
    else if (category === 'Critico_LOTO') {
      steps.push({ msg: '⚠️ ATENCIÓN: Iniciando protocolo de empaquetado de alta seguridad para OT Crítica / LOTO...', delay: 600 });
      steps.push({ msg: 'Verificando requerimientos de consignación eléctrica y LOTO obligatorios...', delay: 1050 });
      steps.push({ msg: '✓ Procedimiento de bloqueo LOTO y colocación de candados de seguridad validados por HSE.', delay: 1500 });
      steps.push({ msg: 'Verificando Análisis Seguro de Trabajo (AST) firmado por todo el equipo...', delay: 1950 });
      steps.push({ msg: `✓ Documento AST-Firmado integrado con éxito.`, delay: 2300 });
      steps.push({ msg: 'Validando firmas de Ejecutor y Supervisor de Terreno...', delay: 2750 });
      steps.push({ msg: `✓ Firma Ejecutor: ${ot.firmaEjecutorSimulada || 'Víctor León'} verificada.`, delay: 3100 });
      steps.push({ msg: `✓ Firma Supervisor: ${ot.firmaSupervisorSimulada || 'Mauricio Valdés'} verificada.`, delay: 3400 });
      steps.push({ msg: `Generando estructura virtual de máxima criticidad en O&M/${ot.plantaNombre}/2026/07/${ot.codigo}...`, delay: 3800 });
      steps.push({ msg: 'Aplicando regla estricta de nombres ORBI...', delay: 4150 });
      files.forEach((file, fIdx) => {
        steps.push({ msg: `✓ Documento renombrado y ruteado: ${file}`, delay: 4400 + (fIdx * 200) });
      });
      steps.push({ msg: '✓ Certificado de Bloqueo LOTO integrado como anexo inmutable.', delay: 4800 });
      steps.push({ msg: 'Paquete crítico LOTO consolidado, verificado y estructurado con éxito.', delay: 5200 });
    }

    steps.forEach((step, idx) => {
      setTimeout(() => {
        setPrepLogs(prev => [...prev, step.msg]);
        setPrepStep(idx);
        if (idx === steps.length - 1) {
          setIsPreparing(false);
          setShowPrepResult(true);
        }
      }, step.delay);
    });
  };

  const handleConfirmBackup = () => {
    if (!selectedOtToPrepare) return;
    const ot = selectedOtToPrepare;

    // Build files list dynamically using helper
    const filesGenerated = getGeneratedFiles(ot);

    // Update OT state
    const updatedOts = ots.map(o => {
      if (o.codigo === ot.codigo) {
        return {
          ...o,
          sharepointStatus: 'Respaldado' as const,
          sharepointPath: `SharePoint/O&M/${ot.plantaNombre}/2026/07/${ot.codigo}`,
          sharepointDate: new Date().toISOString().replace('T', ' ').substring(0, 16),
          sharepointUser: `${esPersonalTerreno(userRole) ? 'Víctor León' : 'Felipe Soto'} (${userRole})`,
          sharepointFiles: filesGenerated
        };
      }
      return o;
    });

    onUpdateOts(updatedOts);
    onAddAuditLog(
      'Respaldo SharePoint',
      'SharePoint Router',
      ot.codigo,
      ot.plantaNombre,
      `Paquete documental para la OT ${ot.codigo} respaldado virtualmente en SharePoint: ${filesGenerated[0]}.`,
      'Media'
    );

    setIsPreparing(false);
    setSelectedOtToPrepare(null);
    showToast(`¡OT ${ot.codigo} respaldada en SharePoint con éxito!`);
  };

  const handleSimulateSyncError = (ot: OT) => {
    const updatedOts = ots.map(o => {
      if (o.codigo === ot.codigo) {
        return {
          ...o,
          sharepointStatus: 'Error de respaldo' as const,
          sharepointPath: '',
          sharepointDate: '',
          sharepointUser: ''
        };
      }
      return o;
    });
    onUpdateOts(updatedOts);
    showToast(`Estado de ${ot.codigo} cambiado a 'Error de respaldo' para auditoría.`);
  };

  const handleSimulateDuplicate = (ot: OT) => {
    const updatedOts = ots.map(o => {
      if (o.codigo === ot.codigo) {
        return {
          ...o,
          sharepointStatus: 'Duplicado detectado' as const,
          sharepointPath: '',
          sharepointDate: '',
          sharepointUser: ''
        };
      }
      return o;
    });
    onUpdateOts(updatedOts);
    showToast(`Estado de ${ot.codigo} cambiado a 'Duplicado detectado'.`);
  };

  // General metrics
  const totalCount = ots.length;
  const respaldadasCount = ots.filter(o => o.sharepointStatus === 'Respaldado').length;
  const pendientesCount = ots.filter(o => esEjecutada(o.estado) || o.avance === 100).filter(o => o.sharepointStatus !== 'Respaldado').length;
  const errorCount = ots.filter(o => o.sharepointStatus === 'Error de respaldo').length;
  const pendientesPrepararCount = ots.filter(o => !o.sharepointStatus || o.sharepointStatus === 'Pendiente de preparar').length;

  // Filter logic
  const filteredOts = ots.filter(ot => {
    // Basic search on code, responsible, asset
    const matchesSearch =
      ot.codigo.toLowerCase().includes(searchQuery.toLowerCase()) ||
      ot.activo.toLowerCase().includes(searchQuery.toLowerCase()) ||
      ot.responsable.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesParque = filterParque === 'Todos' || ot.plantaNombre === filterParque;
    const matchesTecnico = filterTecnico === 'Todos' || ot.responsable === filterTecnico;
    
    const fDate = ot.fechaInicio || ot.fechaCierre || '2026-07';
    const matchesMes = filterMes === 'Todos' || fDate.substring(0, 7) === filterMes;
    
    const sStatus = ot.sharepointStatus || 'Pendiente de preparar';
    const matchesDocState = filterDocState === 'Todos' || sStatus === filterDocState;
    const matchesWorkType = filterWorkType === 'Todos' || ot.tipo === filterWorkType;

    // Subtab views
    const isCompleted = esEjecutada(ot.estado) || ot.avance === 100;
    if (activeSubTab === 'pendientes') {
      return matchesSearch && matchesParque && matchesTecnico && matchesMes && matchesDocState && matchesWorkType && isCompleted && sStatus !== 'Respaldado';
    } else if (activeSubTab === 'respaldados') {
      return matchesSearch && matchesParque && matchesTecnico && matchesMes && matchesDocState && matchesWorkType && sStatus === 'Respaldado';
    }
    return matchesSearch && matchesParque && matchesTecnico && matchesMes && matchesDocState && matchesWorkType;
  });

  const nombreCategoria = (c: ReturnType<typeof getOtCategory>) =>
    c === 'Critico_LOTO' ? 'Crítica / LOTO' : c === 'Preventivo' ? 'Preventiva' : c === 'Correctivo' ? 'Correctiva' : 'Simple';

  const tonoDoc = (s: string): Tono =>
    s === 'Respaldado' ? 'ok'
      : s === 'Error de respaldo' ? 'danger'
      : s === 'Paquete preparado' ? 'info'
      : s === 'Requiere revisión' || s === 'Pendiente SharePoint' ? 'warn'
      : 'neutral';

  const tonoPrioridad = (p: string): Tono => (p === 'Crítica' ? 'danger' : p === 'Alta' ? 'warn' : 'neutral');

  const sinMarca = (log: string) => log.replace(/^(✓|⚠️)\s*/u, '');

  const pendientesTab = ots.filter(o => (esEjecutada(o.estado) || o.avance === 100) && o.sharepointStatus !== 'Respaldado').length;
  const respaldadasTab = ots.filter(o => o.sharepointStatus === 'Respaldado').length;

  const esTecnico = esPersonalTerreno(userRole);

  const Indicador = ({ ok, texto }: { ok: boolean; texto: string }) => (
    <div className={`flex items-center gap-1.5 ${ok ? 'text-ok' : 'text-ink-muted'}`}>
      {ok ? <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" /> : <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />}
      <span>{texto}</span>
    </div>
  );

  const carpeta = (nodo: string, etiqueta: string, clase = 'text-ink') => (
    <button
      type="button"
      onClick={() => toggleNode(nodo)}
      aria-expanded={!!expandedNodes[nodo]}
      className={`flex min-h-8 items-center gap-1.5 rounded px-1 hover:bg-surface-raised ${clase}`}
    >
      {expandedNodes[nodo] ? <ChevronDown className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" /> : <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />}
      <Folder className="h-4 w-4 shrink-0 text-warn" aria-hidden="true" />
      <span>{etiqueta}</span>
    </button>
  );

  return (
    <div className="space-y-6 text-sm">
      {/* Encabezado de sección (la página ya tiene su título en OT Center) */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-3xl">
          <h2 className="text-lg font-semibold text-ink">Respaldo documental en SharePoint</h2>
          <p className="mt-1 text-sm text-ink-muted text-pretty">
            Prepara, valida y respalda la documentación de terreno (informe de cierre, checklist, permisos y fotos) en la estructura de carpetas de O&amp;M.
          </p>
        </div>
      </div>

      <p className="flex items-start gap-2 rounded-[var(--radius-control)] border border-info/30 bg-info/10 px-3 py-2 text-sm text-ink">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-info" aria-hidden="true" />
        <span>Las carpetas de SharePoint son una simulación: todavía no se sube nada a SharePoint.</span>
      </p>

      {/* Indicadores (no se muestran al técnico) */}
      {!esTecnico && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {[
            { label: 'OTs en el sistema', valor: totalCount, clase: 'text-ink' },
            { label: 'Terminadas sin respaldo', valor: pendientesCount, clase: 'text-warn' },
            { label: 'Respaldadas', valor: respaldadasCount, clase: 'text-ok' },
            { label: 'Errores de respaldo', valor: errorCount, clase: 'text-danger' },
            { label: 'Porcentaje respaldado', valor: `${totalCount > 0 ? Math.round((respaldadasCount / totalCount) * 100) : 0}%`, clase: 'text-ink' },
          ].map((m, i) => (
            <div key={m.label} className={`rounded-[var(--radius-card)] border border-line bg-surface p-4 ${i === 4 ? 'col-span-2 md:col-span-1' : ''}`}>
              <p className="text-xs text-ink-muted">{m.label}</p>
              <p className={`mt-1 text-2xl font-semibold tabular-nums ${m.clase}`}>{m.valor}</p>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">

        {/* Estructura de carpetas (no se muestra al técnico) */}
        {!esTecnico && (
          <div className="space-y-6 lg:col-span-4">
            <section aria-labelledby="sp-estructura" className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">
              <div className="flex items-center gap-2 border-b border-line px-4 py-3">
                <FolderSync className="h-4 w-4 text-accent" aria-hidden="true" />
                <h3 id="sp-estructura" className="text-sm font-semibold text-ink">Estructura de carpetas O&amp;M</h3>
              </div>

              <div className="max-h-[450px] space-y-1 overflow-y-auto p-4 text-sm custom-scrollbar">
                {carpeta('O&M', 'SharePoint / O&M', 'font-semibold text-ink')}

                {expandedNodes['O&M'] && (
                  <div className="ml-2.5 space-y-1 border-l border-line pl-3">
                    {carpeta('Cantillana', 'Cantillana', 'font-medium text-ink')}

                    {expandedNodes['Cantillana'] && (
                      <div className="ml-2.5 space-y-1 border-l border-line pl-3">
                        {carpeta('2026', '2026', 'text-ink-muted')}

                        {expandedNodes['2026'] && (
                          <div className="ml-2.5 space-y-1 border-l border-line pl-3">
                            {carpeta('07', '07 (julio)', 'text-ink-muted')}

                            {expandedNodes['07'] && (
                              <div className="ml-2.5 border-l border-line pl-3">
                                <div className="space-y-1 rounded-[var(--radius-control)] border border-line bg-surface-raised p-2.5">
                                  <div className="flex items-center gap-1.5 font-medium text-ink">
                                    <Folder className="h-4 w-4 text-ok" aria-hidden="true" />
                                    <span><span className="font-mono">OT 26-29221</span> (PM anual inversores)</span>
                                  </div>
                                  <ul className="space-y-1 pl-5 text-ink-muted">
                                    <li className="flex items-center gap-1.5"><Folder className="h-3.5 w-3.5" aria-hidden="true" /> 01 - Reporte OT</li>
                                    <li className="flex items-center gap-1.5"><Folder className="h-3.5 w-3.5" aria-hidden="true" /> 02 - Evidencias</li>
                                    <li className="flex items-center gap-1.5"><Folder className="h-3.5 w-3.5" aria-hidden="true" /> 03 - Checklist</li>
                                    <li className="flex items-center gap-1.5"><Folder className="h-3.5 w-3.5" aria-hidden="true" /> 04 - Permisos de Trabajo</li>
                                    {ptws?.filter(p => p.estado === 'Aprobado' && ((p.otCodigos || []).includes('26-29221') || (p.otCodigos || []).includes('OT-26-29221'))).map(p => (
                                      <li key={p.id} className="flex items-center gap-1.5 truncate pl-5 text-xs text-ok">
                                        <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                        <span className="truncate font-mono">{p.codigo}_APROBADO_O&amp;M.pdf</span>
                                      </li>
                                    ))}
                                    <li className="flex items-center gap-1.5"><Folder className="h-3.5 w-3.5" aria-hidden="true" /> 05 - Materiales / Repuestos</li>
                                    <li className="flex items-center gap-1.5"><Folder className="h-3.5 w-3.5" aria-hidden="true" /> 06 - Anexo Fotográfico</li>
                                  </ul>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    <ul className="space-y-1 border-t border-line pt-2 text-ink-muted">
                      {['Atacama Solar', 'Santiago Solar', 'Maule Solar'].map(p => (
                        <li key={p} className="flex items-center gap-1.5 px-1">
                          <Folder className="h-4 w-4" aria-hidden="true" />
                          <span>{p} / 2026</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </section>

            <section aria-labelledby="sp-nombres" className="space-y-3 rounded-[var(--radius-card)] border border-line bg-surface p-4">
              <h3 id="sp-nombres" className="flex items-center gap-2 text-sm font-semibold text-ink">
                <ShieldCheck className="h-4 w-4 text-accent" aria-hidden="true" />
                Nombre de los archivos
              </h3>
              <p className="text-sm text-ink-muted">
                Para mantener orden en las auditorías, cada archivo se renombra con esta fórmula:
              </p>
              <div className="select-all break-all rounded-[var(--radius-control)] border border-line bg-surface-raised p-2.5 font-mono text-xs text-ink">
                Parque_OT-Tipo_Descripcion_Fecha_Tecnico.pdf
              </div>
              <p className="text-xs text-ink-muted">
                Ejemplo: <span className="break-all font-mono">Cantillana_OT-26-29221_PM-Anual-Inversores_2026-07_Victor-Leon.pdf</span>
              </p>
            </section>
          </div>
        )}

        {/* Lista de trabajo */}
        <div className={`min-w-0 space-y-4 ${esTecnico ? 'lg:col-span-12' : 'lg:col-span-8'}`}>

          {/* Filtros */}
          <div className="grid grid-cols-1 gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-4 sm:grid-cols-2 xl:grid-cols-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
              <input
                type="search"
                aria-label="Buscar OT, activo o técnico"
                placeholder="Buscar OT, activo o técnico"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={`${inputClass} pl-9`}
              />
            </div>
            <select aria-label="Parque" value={filterParque} onChange={(e) => setFilterParque(e.target.value)} className={selectClass}>
              <option value="Todos">Todos los parques</option>
              {Array.from(new Set(ots.map(o => o.plantaNombre))).map(p => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
            <select aria-label="Estado del respaldo" value={filterDocState} onChange={(e) => setFilterDocState(e.target.value)} className={selectClass}>
              <option value="Todos">Todos los estados de respaldo</option>
              <option value="Pendiente de preparar">Pendiente de preparar</option>
              <option value="Paquete preparado">Paquete preparado</option>
              <option value="Pendiente SharePoint">Pendiente SharePoint</option>
              <option value="Respaldado">Respaldado</option>
              <option value="Error de respaldo">Error de respaldo</option>
              <option value="Duplicado detectado">Duplicado detectado</option>
              <option value="Requiere revisión">Requiere revisión</option>
            </select>
            <select aria-label="Técnico" value={filterTecnico} onChange={(e) => setFilterTecnico(e.target.value)} className={selectClass}>
              <option value="Todos">Todos los técnicos</option>
              {tecnicosList.map(t => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <select aria-label="Mes" value={filterMes} onChange={(e) => setFilterMes(e.target.value)} className={selectClass}>
              <option value="Todos">Todos los meses</option>
              {mesesList.map(m => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
            <select aria-label="Tipo de OT" value={filterWorkType} onChange={(e) => setFilterWorkType(e.target.value)} className={selectClass}>
              <option value="Todos">Todos los tipos de OT</option>
              <option value="Preventiva">Preventiva</option>
              <option value="Correctiva">Correctiva</option>
              <option value="HSE">HSE</option>
              <option value="Calidad">Calidad</option>
            </select>
          </div>

          <Tabs<'pendientes' | 'respaldados' | 'estructura'>
            ariaLabel="Respaldo documental"
            idPrefix="sp"
            value={activeSubTab}
            onChange={setActiveSubTab}
            tabs={[
              { id: 'pendientes', label: 'Pendientes de respaldo', count: pendientesTab, alerta: true },
              { id: 'respaldados', label: 'Respaldadas', count: respaldadasTab },
            ]}
          />

          <div role="tabpanel" id={panelId('sp', activeSubTab)} aria-labelledby={tabId('sp', activeSubTab)} className="space-y-4">
            {filteredOts.length === 0 ? (
              <div className="space-y-2 rounded-[var(--radius-card)] border border-line bg-surface py-12 text-center">
                <FolderSync className="mx-auto h-8 w-8 text-ink-subtle" aria-hidden="true" />
                <p className="font-medium text-ink">No hay órdenes de trabajo con estos filtros.</p>
                <p className="text-sm text-ink-muted">Prueba con otros filtros.</p>
              </div>
            ) : (
              filteredOts.map((ot) => {
                const sStatus = ot.sharepointStatus || 'Pendiente de preparar';
                const hasEvidence = ot.evidencePack && ot.evidencePack.length > 0;
                const hasApprovedEvidence = ot.evidencePack && ot.evidencePack.some(ev => ev.status === 'Aprobada');
                const hasChecklist = ot.checklistExecution && ot.checklistExecution.length > 0;
                const completedChecklistItems = ot.checklistExecution?.filter(c => c.completado || c.noAplica).length || 0;
                const totalChecklistItems = ot.checklistExecution?.length || 0;

                return (
                  <article
                    key={ot.codigo}
                    aria-label={`OT ${ot.codigo}`}
                    className={`space-y-4 rounded-[var(--radius-card)] border bg-surface p-4 ${
                      sStatus === 'Error de respaldo' ? 'border-danger/40' : sStatus === 'Respaldado' ? 'border-ok/30' : 'border-line'
                    }`}
                  >
                    {/* Código, tipo, planta y estado */}
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line pb-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-base font-semibold text-ink">{ot.codigo}</span>
                          <Badge>{ot.tipo}</Badge>
                          <Badge tono={tonoPrioridad(ot.prioridad)}>Prioridad {ot.prioridad}</Badge>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-sm text-ink-muted">
                          <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span className="font-medium text-ink">{ot.plantaNombre}</span>
                          <span aria-hidden="true">·</span>
                          <span>{ot.activo}</span>
                        </div>
                      </div>
                      <Badge tono={tonoDoc(sStatus)} punto>{sStatus}</Badge>
                    </div>

                    {/* Checklist, evidencias y permisos */}
                    <div className="grid grid-cols-1 gap-4 text-sm md:grid-cols-3">
                      <div className="space-y-1">
                        <p className="text-xs text-ink-muted">Checklist</p>
                        {hasChecklist ? (
                          <>
                            <p className="font-medium text-ink tabular-nums">{completedChecklistItems} de {totalChecklistItems} completados</p>
                            <div className="h-1.5 w-full rounded-full bg-surface-raised" aria-hidden="true">
                              <div
                                className="h-1.5 rounded-full bg-accent"
                                style={{ width: `${Math.round((completedChecklistItems / totalChecklistItems) * 100)}%` }}
                              />
                            </div>
                          </>
                        ) : (
                          <p className="font-medium text-danger">Checklist pendiente</p>
                        )}
                      </div>

                      <div className="space-y-1 border-t border-line pt-3 md:border-l md:border-t-0 md:pl-4 md:pt-0">
                        <p className="text-xs text-ink-muted">Evidencias</p>
                        {hasEvidence ? (
                          <>
                            <p className="font-medium text-ink">{ot.evidencePack?.length} archivos de terreno</p>
                            <p className="text-xs text-ink-muted">
                              Aprobadas: <span className={hasApprovedEvidence ? 'font-medium text-ok' : ''}>
                                {ot.evidencePack?.filter(ev => ev.status === 'Aprobada').length} de {ot.evidencePack?.length}
                              </span>
                            </p>
                          </>
                        ) : (
                          <p className="font-medium text-danger">Sin evidencias fotográficas</p>
                        )}
                      </div>

                      <div className="space-y-1 border-t border-line pt-3 md:border-l md:border-t-0 md:pl-4 md:pt-0">
                        <p className="text-xs text-ink-muted">AST y permisos</p>
                        <p className={`font-medium ${ot.astFirmado ? 'text-ok' : 'text-danger'}`}>
                          {ot.astFirmado ? 'AST firmado' : 'AST pendiente'}
                        </p>
                        <p className="truncate text-xs text-ink-muted">
                          PT: <span className="font-mono text-ink">{ot.permisoTrabajoNumero || 'No requerido'}</span>
                        </p>
                      </div>
                    </div>

                    {/* Técnico, fecha y respaldo */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-muted">
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                        <span>Técnico: <span className="font-medium text-ink">{ot.responsable}</span></span>
                        <span>Fecha: <span className="font-medium text-ink">{ot.fechaInicio}</span></span>
                      </div>
                      {sStatus === 'Respaldado' && (
                        <span className="flex items-center gap-1.5 text-xs text-ok">
                          <Database className="h-4 w-4" aria-hidden="true" />
                          Respaldado por {ot.sharepointUser} el {ot.sharepointDate}
                        </span>
                      )}
                    </div>

                    {sStatus === 'Respaldado' && ot.sharepointFiles && (
                      <div className="space-y-2 rounded-[var(--radius-control)] border border-line bg-surface-raised p-3">
                        <p className="text-xs text-ink-muted">Carpeta</p>
                        <p className="select-all break-all font-mono text-xs text-ink">{ot.sharepointPath}</p>
                        <p className="pt-1 text-xs text-ink-muted">Archivos generados</p>
                        <ul className="space-y-1">
                          {ot.sharepointFiles.map((file, idx) => (
                            <li key={idx} className="flex items-center gap-1.5 text-xs text-ink">
                              <FileText className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
                              <span className="truncate font-mono">{file}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Reglas de cumplimiento */}
                    {!esTecnico && sStatus !== 'Respaldado' && (() => {
                      const val = getOtValidation(ot);
                      if (val.missing.length > 0) {
                        return (
                          <div className="space-y-2 rounded-[var(--radius-control)] border border-warn/30 bg-warn/10 p-3 text-sm">
                            <p className="flex items-center gap-1.5 font-semibold text-warn">
                              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                              Falta para respaldar (OT {nombreCategoria(val.category).toLowerCase()})
                            </p>
                            <ul className="list-inside list-disc space-y-1 text-ink">
                              {val.missing.map((m, idx) => (
                                <li key={idx} className={m.startsWith('Advertencia:') ? 'text-ink-muted' : undefined}>
                                  {m}
                                </li>
                              ))}
                            </ul>
                            {val.category === 'Critico_LOTO' && (
                              <Button size="sm" icon={<ShieldCheck />} onClick={() => handleRegularizeDocs(ot)}>
                                Registrar AST, PT y bloqueo LOTO
                              </Button>
                            )}
                          </div>
                        );
                      }
                      return (
                        <p className="flex items-center gap-1.5 rounded-[var(--radius-control)] border border-ok/30 bg-ok/10 p-3 text-sm text-ok">
                          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                          Cumple todos los controles (OT {nombreCategoria(val.category).toLowerCase()}). Lista para preparar el paquete.
                        </p>
                      );
                    })()}

                    {/* Acciones */}
                    <div className="flex flex-col justify-end gap-2 border-t border-line pt-3 sm:flex-row sm:flex-wrap sm:items-center">
                      {esTecnico && (
                        <div className="flex flex-1 flex-wrap items-center gap-2 text-sm">
                          <span className="text-ink-muted">Respaldo:</span>
                          {sStatus === 'Respaldado' ? (
                            <Badge tono="ok" punto>Respaldado</Badge>
                          ) : sStatus === 'Error de respaldo' || sStatus === 'Requiere revisión' ? (
                            <Badge tono="danger" punto>Requiere revisión</Badge>
                          ) : (
                            <Badge tono="warn" punto>Pendiente</Badge>
                          )}
                          <span className="text-xs text-ink-muted">El respaldo lo gestiona tu supervisor.</span>
                        </div>
                      )}

                      {!esTecnico && sStatus !== 'Respaldado' && (
                        <>
                          <Button size="sm" variant="ghost" onClick={() => handleSimulateDuplicate(ot)} title="Marcar la OT como duplicada en SharePoint">
                            Marcar duplicado
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => handleSimulateSyncError(ot)} title="Marcar la OT con error de respaldo">
                            Marcar error de respaldo
                          </Button>
                        </>
                      )}

                      <Button size="sm" icon={<Eye />} onClick={() => setPreviewOt(ot)}>
                        Ver informe
                      </Button>

                      {!esTecnico && sStatus !== 'Respaldado' && (
                        <Button
                          size="sm"
                          variant="primary"
                          icon={<FolderSync />}
                          onClick={() => handlePreparePackage(ot)}
                          disabled={!getOtValidation(ot).canPrepare}
                        >
                          Preparar paquete
                        </Button>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Preparación del paquete */}
      {selectedOtToPrepare && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div role="dialog" aria-modal="true" aria-labelledby="sp-prep-titulo" className="flex max-h-[95vh] w-full max-w-lg flex-col overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface shadow-2xl">
            <div className="flex items-center gap-2 border-b border-line px-5 py-4">
              <FolderSync className={`h-5 w-5 text-accent ${isPreparing ? 'animate-spin' : ''}`} aria-hidden="true" />
              <div>
                <h3 id="sp-prep-titulo" className="text-base font-semibold text-ink">Preparar paquete de respaldo</h3>
                <p className="text-xs text-ink-muted">OT <span className="font-mono">{selectedOtToPrepare.codigo}</span> · {nombreCategoria(getOtCategory(selectedOtToPrepare))}</p>
              </div>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5 custom-scrollbar">
              <ol aria-live="polite" className="h-[240px] space-y-2 overflow-y-auto rounded-[var(--radius-control)] border border-line bg-surface-raised p-4 text-sm custom-scrollbar">
                {prepLogs.map((log, index) => {
                  const ok = log.startsWith('✓');
                  const aviso = log.startsWith('⚠️');
                  return (
                    <li key={index} className="flex items-start gap-2">
                      {ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ok" aria-hidden="true" />
                        : aviso ? <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden="true" />
                        : <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-ink-subtle" aria-hidden="true" />}
                      <span className={`min-w-0 break-words ${ok ? 'text-ink' : aviso ? 'text-warn' : 'text-ink-muted'}`}>{sinMarca(log)}</span>
                    </li>
                  );
                })}
                {isPreparing && (
                  <li className="flex items-center gap-2 text-ink-muted">
                    <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Revisando los datos…
                  </li>
                )}
              </ol>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-ink-muted">
                  <span>Avance</span>
                  <span className="tabular-nums">{Math.round((prepStep / 11) * 100)}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-surface-raised" aria-hidden="true">
                  <div
                    className="h-1.5 rounded-full bg-accent transition-all duration-300"
                    style={{ width: `${Math.round((prepStep / 11) * 100)}%` }}
                  />
                </div>
              </div>

              {(() => {
                const cat = getOtCategory(selectedOtToPrepare);
                const hasApprovedEvidence = !!(selectedOtToPrepare.evidencePack && selectedOtToPrepare.evidencePack.some(ev => ev.status === 'Aprobada'));
                const hasChecklist = selectedOtToPrepare.checklistExecution && selectedOtToPrepare.checklistExecution.length > 0;
                const completedChecklistItems = selectedOtToPrepare.checklistExecution?.filter(c => c.completado || c.noAplica).length || 0;
                const totalChecklistItems = selectedOtToPrepare.checklistExecution?.length || 0;
                const checklistComplete = !!(hasChecklist && totalChecklistItems > 0 && completedChecklistItems === totalChecklistItems);
                const astValid = !!selectedOtToPrepare.astFirmado;
                const ptsValid = !selectedOtToPrepare.requierePermisoTrabajo || !!selectedOtToPrepare.permisoTrabajoNumero;
                const signed = !!selectedOtToPrepare.firmaEjecutorSimulada && !!selectedOtToPrepare.firmaSupervisorSimulada;

                return (
                  <div className="space-y-2 rounded-[var(--radius-control)] border border-line p-3.5">
                    <p className="text-xs font-medium text-ink-muted">Controles de calidad</p>
                    <div className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                      {cat !== 'Simple' && cat !== 'Correctivo' && <Indicador ok={hasApprovedEvidence} texto="Evidencias aprobadas" />}
                      {cat !== 'Simple' && <Indicador ok={checklistComplete} texto="Checklist completo" />}
                      {cat === 'Critico_LOTO' && (
                        <>
                          <Indicador ok={astValid} texto="AST firmado en terreno" />
                          <Indicador ok={ptsValid} texto="Permiso de trabajo" />
                          <Indicador ok={signed} texto="Firmas de conformidad" />
                        </>
                      )}
                      {cat === 'Simple' && <Indicador ok texto="OT simple: sin requisitos críticos" />}
                      {cat === 'Correctivo' && <Indicador ok texto="Repuestos registrados en el paquete" />}
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-line px-5 py-4">
              <Button onClick={() => setSelectedOtToPrepare(null)}>Cancelar</Button>
              <Button variant="primary" icon={<UploadCloud />} onClick={handleConfirmBackup} disabled={isPreparing}>
                Confirmar respaldo
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Vista previa del informe */}
      {previewOt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div role="dialog" aria-modal="true" aria-labelledby="sp-prev-titulo" className="flex max-h-[95vh] w-full max-w-2xl flex-col overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-accent" aria-hidden="true" />
                <div>
                  <h3 id="sp-prev-titulo" className="text-base font-semibold text-ink">Vista previa del informe</h3>
                  <p className="text-xs text-ink-muted">Documento que se guardará en la carpeta de la OT</p>
                </div>
              </div>
              <Button variant="ghost" size="sm" aria-label="Cerrar vista previa" onClick={() => setPreviewOt(null)}>
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>

            <div className="flex-1 overflow-y-auto bg-page p-6 custom-scrollbar">
              <div className="mx-auto max-w-xl space-y-6 rounded bg-white p-8 font-sans text-xs text-slate-900 shadow-2xl">
                <div className="flex items-start justify-between border-b-2 border-indigo-900 pb-4">
                  <div>
                    <h1 className="text-lg font-bold tracking-tight text-indigo-950">ORBI O&amp;M Work Center</h1>
                    <span className="block text-xs text-slate-500">Informe de orden de trabajo</span>
                  </div>
                  <div className="text-right text-xs">
                    <div className="font-mono font-bold">OT {previewOt.codigo}</div>
                    <div className="text-slate-500">Fecha: {previewOt.fechaInicio || '—'}</div>
                    <div className="font-semibold text-indigo-900">{previewOt.tipo}</div>
                  </div>
                </div>

                <div className="rounded border border-indigo-900/10 bg-indigo-900/5 py-2.5 text-center">
                  <h2 className="text-sm font-semibold text-indigo-950">Informe de cierre documental</h2>
                </div>

                <div className="grid grid-cols-2 gap-4 border-b border-slate-200 pb-4 text-xs">
                  <div>
                    <span className="block text-slate-500">Planta</span>
                    <strong className="font-semibold text-slate-950">{previewOt.plantaNombre}</strong>
                  </div>
                  <div>
                    <span className="block text-slate-500">Activo</span>
                    <strong className="font-semibold text-slate-950">{previewOt.activo}</strong>
                  </div>
                  <div>
                    <span className="block text-slate-500">Técnico responsable</span>
                    <strong className="font-semibold text-slate-950">{previewOt.responsable}</strong>
                  </div>
                  <div>
                    <span className="block text-slate-500">Supervisor de terreno</span>
                    <strong className="font-semibold text-slate-950">{previewOt.supervisor || 'Sin asignar'}</strong>
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="border-l-2 border-indigo-900 pl-2 text-sm font-semibold text-indigo-950">Checklist de terreno</h3>
                  <div className="overflow-hidden rounded border border-slate-100">
                    <table className="w-full text-left text-xs leading-relaxed">
                      <thead className="bg-slate-50 text-slate-500">
                        <tr>
                          <th className="px-3 py-1.5 font-medium">Ítem</th>
                          <th className="px-3 py-1.5 text-center font-medium">Estado</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-700">
                        {previewOt.checklistExecution && previewOt.checklistExecution.length > 0 ? (
                          previewOt.checklistExecution.map((item, idx) => (
                            <tr key={idx}>
                              <td className="px-3 py-2">{item.item}</td>
                              <td className={`px-3 py-2 text-center font-semibold ${item.completado ? 'text-emerald-700' : item.noAplica ? 'text-slate-500' : 'text-amber-700'}`}>
                                {item.completado ? 'Completado' : item.noAplica ? 'No aplica' : 'Pendiente'}
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td className="px-3 py-2 text-slate-500">Esta OT no tiene checklist.</td>
                            <td className="px-3 py-2 text-center text-slate-400">—</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="border-l-2 border-indigo-900 pl-2 text-sm font-semibold text-indigo-950">Evidencias fotográficas</h3>
                  {previewOt.evidencePack && previewOt.evidencePack.length > 0 ? (
                    <div className="grid grid-cols-2 gap-3.5 pt-1">
                      {previewOt.evidencePack.map((ev, index) => (
                        <div key={index} className="flex items-center gap-2.5 rounded border border-slate-100 bg-slate-50 p-2">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-slate-200 text-slate-500">
                            <FileText className="h-5 w-5" aria-hidden="true" />
                          </div>
                          <div className="min-w-0 text-xs leading-tight">
                            <span className="block truncate font-semibold text-slate-800">{ev.label}</span>
                            <span className="block truncate font-mono text-slate-500">{ev.simulatedFileName}</span>
                            <span className={`block font-medium ${ev.status === 'Aprobada' ? 'text-emerald-700' : 'text-amber-700'}`}>{ev.status}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-xs text-slate-500">Sin evidencias adjuntas.</div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-6 border-t border-slate-100 pt-10 text-xs">
                  <div className="space-y-0.5 border-t border-slate-300 pt-2 text-center text-slate-700">
                    <strong className="block text-slate-900">{previewOt.responsable}</strong>
                    <span className="block text-slate-500">Técnico ejecutor</span>
                    <span className={`block font-semibold ${previewOt.firmaEjecutorSimulada ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {previewOt.firmaEjecutorSimulada ? 'Firmado' : 'Firma pendiente'}
                    </span>
                  </div>
                  <div className="space-y-0.5 border-t border-slate-300 pt-2 text-center text-slate-700">
                    <strong className="block text-slate-900">{previewOt.supervisor || 'Sin asignar'}</strong>
                    <span className="block text-slate-500">Supervisor de terreno</span>
                    <span className={`block font-semibold ${previewOt.firmaSupervisorSimulada ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {previewOt.firmaSupervisorSimulada ? 'Firmado' : 'Firma pendiente'}
                    </span>
                  </div>
                </div>

                <div className="flex justify-between border-t border-slate-200 pt-3 text-xs text-slate-500">
                  <span>ORBI O&amp;M Work Center</span>
                  <span>Página 1 de 1</span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-4">
              <Button onClick={() => setPreviewOt(null)}>Cerrar</Button>
              <Button
                variant="primary"
                icon={<Download />}
                onClick={() => {
                  notify('La descarga del PDF aún no está disponible: es una vista previa.');
                  setPreviewOt(null);
                }}
              >
                Descargar PDF
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
