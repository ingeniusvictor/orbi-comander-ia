/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * OT Center: lista de órdenes de trabajo (tabla tipo SoftWrench), bandejas de trabajo
 * (Por aprobar, Cola de cierre, Plazos) y ficha "Editar OT" (FichaOT.tsx).
 */
import React, { useEffect, useMemo, useState } from 'react';
import { notify } from './Toaster';
import { PlusCircle } from 'lucide-react';
import { OT, Planta, OrganigramaNode, OTEstado, OTType, OTPrioridad, PlanPreventivo, PTW } from '../types';
import EvidenceVault from './EvidenceVault';
import SharePointRouter from './SharePointRouter';
import PTWCenter from './PTWCenter';
import OMInventory from './OMInventory';
import SchedulerIA from './SchedulerIA';
import ReportCenter from './ReportCenter';
import BandejaAprobacion from './BandejaAprobacion';
import TableroPlazos from './TableroPlazos';
import ColaCierre from './ColaCierre';
import BandejaPorAsignar from './BandejaPorAsignar';
import TablaOTs, { estadoTablaInicial, type EstadoTabla } from './TablaOTs';
import FichaOT from './FichaOT';
import NuevaOTForm from './NuevaOTForm';
import PageHeader from './ui/PageHeader';
import Tabs, { panelId, tabId } from './ui/Tabs';
import Button from './ui/Button';
import { colaDeRevision } from '../domain/cierre';
import { ROLES_CREACION, estadoInicial, esPorAsignar } from '../domain/otStateMachine';
import { esperaAprobacion } from '../domain/aprobacion';
import { plazoDe } from '../domain/plazos';
import { localIsoDate } from '../domain/cmms';
import { siguienteCodigo } from '../domain/codigos';
import { personasAsignables } from '../data/equipoStore';


interface OTManagerProps {
  ots: OT[];
  plantas: Planta[];
  organigrama: OrganigramaNode[];
  onUpdate: (updatedOts: OT[]) => void;
  userRole: string;
  initialFilters?: any;
  onAddAuditLog: (
    accion: string,
    modulo: string,
    otCode?: string,
    plantaName?: string,
    comentario?: string,
    criticidad?: 'Baja' | 'Media' | 'Alta' | 'Crítica'
  ) => void;
  escalaciones?: any[];
  onUpdateEscalaciones?: (updated: any[]) => void;
  vehiculos?: any[];
  onUpdateVehiculos?: (updated: any[]) => void;
  recursosPersonas?: any[];
  onUpdateRecursosPersonas?: (updated: any[]) => void;
  repuestos?: any[];
  onUpdateRepuestos?: (updated: any[]) => void;
  herramientas?: any[];
  onUpdateHerramientas?: (updated: any[]) => void;
  planificacion?: any[];
  onUpdatePlanificacion?: (updated: any[]) => void;
  activeUserName?: string;
  ptws: PTW[];
  onUpdatePtws: (updatedPtws: PTW[]) => void;
}

// 10 OT Templates defined compactly
const OT_TEMPLATES = [
  {
    id: 'temp_prev_inv',
    name: 'Preventivo Inversor',
    tipo: 'Preventiva' as OTType,
    prioridad: 'Media' as OTPrioridad,
    criticidad: 'Media' as const,
    hhEstimadas: 6,
    requiereAST: true,
    requierePermisoTrabajo: false,
    requiereValidacionHSE: false,
    requiereValidacionCalidad: true,
    requiereEvidencia: true,
    requiereChecklist: true,
    checklist: [
      { item: 'Verificación visual general', completado: false },
      { item: 'Limpieza externa', completado: false },
      { item: 'Revisión ventilación', completado: false },
      { item: 'Revisión alarmas', completado: false },
      { item: 'Revisión comunicación', completado: false }
    ],
    repuestos: ['Filtros de aire', 'Fusibles CC'],
    herramientas: ['Multímetro calibrado', 'Soplador eléctrico']
  },
  {
    id: 'temp_corr_inv',
    name: 'Correctivo Inversor',
    tipo: 'Correctiva' as OTType,
    prioridad: 'Alta' as OTPrioridad,
    criticidad: 'Alta' as const,
    hhEstimadas: 8,
    requiereAST: true,
    requierePermisoTrabajo: true,
    requiereValidacionHSE: true,
    requiereValidacionCalidad: true,
    requiereEvidencia: true,
    requiereChecklist: true,
    checklist: [
      { item: 'Confirmar alarma y código de falla', completado: false },
      { item: 'Revisar estado DC/AC y aislamiento', completado: false },
      { item: 'Revisar comunicación y placas de control', completado: false },
      { item: 'Registrar diagnóstico final', completado: false }
    ],
    repuestos: ['Módulo de potencia IGBT', 'Tarjeta de control'],
    herramientas: ['Kit herramientas aisladas', 'Analizador de redes']
  },
  {
    id: 'temp_limp_mod',
    name: 'Limpieza de Módulos',
    tipo: 'Preventiva' as OTType,
    prioridad: 'Baja' as OTPrioridad,
    criticidad: 'Baja' as const,
    hhEstimadas: 16,
    requiereAST: true,
    requierePermisoTrabajo: false,
    requiereValidacionHSE: false,
    requiereValidacionCalidad: false,
    requiereEvidencia: true,
    requiereChecklist: true,
    checklist: [
      { item: 'Revisar suciedad (soiling index)', completado: false },
      { item: 'Limpieza de módulos strings', completado: false },
      { item: 'Inspección post-lavado por microfisuras', completado: false }
    ],
    repuestos: [] as string[],
    herramientas: ['Cepillo rotativo', 'Medidor conductividad']
  },
  {
    id: 'temp_cctv_com',
    name: 'Revisión CCTV / Comunicaciones',
    tipo: 'Preventiva' as OTType,
    prioridad: 'Media' as OTPrioridad,
    criticidad: 'Media' as const,
    hhEstimadas: 4,
    requiereAST: true,
    requierePermisoTrabajo: false,
    requiereValidacionHSE: false,
    requiereValidacionCalidad: false,
    requiereEvidencia: true,
    requiereChecklist: true,
    checklist: [
      { item: 'Verificar switches PoE', completado: false },
      { item: 'Verificar enlace radioenlace', completado: false },
      { item: 'Comprobar grabador NVR', completado: false }
    ],
    repuestos: ['Inyector PoE', 'Patch cord exterior'],
    herramientas: ['Tester de red RJ45', 'Escalera de fibra']
  },
  {
    id: 'temp_meteo_pira',
    name: 'Revisión Meteorológica / Piranómetro',
    tipo: 'Preventiva' as OTType,
    prioridad: 'Media' as OTPrioridad,
    criticidad: 'Media' as const,
    hhEstimadas: 3,
    requiereAST: true,
    requierePermisoTrabajo: false,
    requiereValidacionHSE: false,
    requiereValidacionCalidad: true,
    requiereEvidencia: true,
    requiereChecklist: true,
    checklist: [
      { item: 'Limpieza de cúpula de piranómetro', completado: false },
      { item: 'Verificación de nivel de burbuja', completado: false },
      { item: 'Prueba de lectura Modbus', completado: false }
    ],
    repuestos: ['Piranómetro de repuesto'],
    herramientas: ['Nivel de burbuja', 'Limpia-cristales']
  },
  {
    id: 'temp_tracker',
    name: 'Revisión Tracker',
    tipo: 'Preventiva' as OTType,
    prioridad: 'Media' as OTPrioridad,
    criticidad: 'Media' as const,
    hhEstimadas: 5,
    requiereAST: true,
    requierePermisoTrabajo: false,
    requiereValidacionHSE: false,
    requiereValidacionCalidad: false,
    requiereEvidencia: true,
    requiereChecklist: true,
    checklist: [
      { item: 'Verificar estado mecánico de uniones', completado: false },
      { item: 'Revisar calibración inclinómetro', completado: false },
      { item: 'Validar movimiento automático', completado: false }
    ],
    repuestos: ['Motor de tracker', 'Cojinete de teflón'],
    herramientas: ['Llave dinamométrica', 'Grasa de litio']
  },
  {
    id: 'temp_hse_finding',
    name: 'Hallazgo HSE',
    tipo: 'HSE' as OTType,
    prioridad: 'Alta' as OTPrioridad,
    criticidad: 'Alta' as const,
    hhEstimadas: 3,
    requiereAST: true,
    requierePermisoTrabajo: false,
    requiereValidacionHSE: true,
    requiereValidacionCalidad: false,
    requiereEvidencia: true,
    requiereChecklist: true,
    checklist: [
      { item: 'Identificar condición insegura', completado: false },
      { item: 'Clasificar riesgo y gravedad', completado: false },
      { item: 'Definir acción preventiva o correctiva', completado: false }
    ],
    repuestos: ['Cinta de peligro', 'Letreros de seguridad'],
    herramientas: ['Elementos de bloqueo LOTO']
  },
  {
    id: 'temp_qa_finding',
    name: 'Hallazgo Calidad',
    tipo: 'Calidad' as OTType,
    prioridad: 'Media' as OTPrioridad,
    criticidad: 'Media' as const,
    hhEstimadas: 4,
    requiereAST: true,
    requierePermisoTrabajo: false,
    requiereValidacionHSE: false,
    requiereValidacionCalidad: true,
    requiereEvidencia: true,
    requiereChecklist: true,
    checklist: [
      { item: 'Identificar desviación técnica', completado: false },
      { item: 'Definir acción de mitigación de calidad', completado: false },
      { item: 'Validar torque o conexión en terreno', completado: false }
    ],
    repuestos: ['Prensaestopas IP68', 'Terminales MC4'],
    herramientas: ['Prensa terminales crimpeadora', 'Torquímetro']
  },
  {
    id: 'temp_commissioning',
    name: 'Comisionamiento / Puesta en Servicio',
    tipo: 'Comisionamiento' as OTType,
    prioridad: 'Alta' as OTPrioridad,
    criticidad: 'Alta' as const,
    hhEstimadas: 12,
    requiereAST: true,
    requierePermisoTrabajo: true,
    requiereValidacionHSE: true,
    requiereValidacionCalidad: true,
    requiereEvidencia: true,
    requiereChecklist: true,
    checklist: [
      { item: 'Verificar aislamiento de cables', completado: false },
      { item: 'Prueba de disparo de protecciones', completado: false },
      { item: 'Verificar secuencia de fases AC', completado: false },
      { item: 'Firma de acta de comisionamiento', completado: false }
    ],
    repuestos: [] as string[],
    herramientas: ['Megger de aislamiento', 'Cámara termográfica']
  },
  {
    id: 'temp_general_inspect',
    name: 'Inspección General Planta',
    tipo: 'Inspección' as any,
    prioridad: 'Baja' as OTPrioridad,
    criticidad: 'Baja' as const,
    hhEstimadas: 8,
    requiereAST: true,
    requierePermisoTrabajo: false,
    requiereValidacionHSE: true,
    requiereValidacionCalidad: true,
    requiereEvidencia: true,
    requiereChecklist: true,
    checklist: [
      { item: 'Inspección visual cercos y portones', completado: false },
      { item: 'Inspección visual caminos interiores', completado: false },
      { item: 'Comprobación extintores de incendio', completado: false }
    ],
    repuestos: [] as string[],
    herramientas: ['Kit de primeros auxilios', 'Linterna de alta potencia']
  }
];

export default function OTManager({
  ots,
  plantas,
  organigrama,
  onUpdate,
  userRole,
  initialFilters,
  onAddAuditLog,
  escalaciones = [],
  onUpdateEscalaciones,
  vehiculos = [],
  onUpdateVehiculos,
  recursosPersonas = [],
  onUpdateRecursosPersonas,
  repuestos = [],
  onUpdateRepuestos,
  herramientas = [],
  onUpdateHerramientas,
  planificacion = [],
  onUpdatePlanificacion,
  activeUserName = '',
  ptws,
  onUpdatePtws
}: OTManagerProps) {
  const isTechnician = ['TECNICO_OM', 'INGENIERO_OM'].includes(userRole);

  type SubVista = 'ots' | 'asignar' | 'aprobar' | 'cierre' | 'plazos' | 'vault' | 'sharepoint' | 'ptw' | 'inventory' | 'scheduler' | 'reports';
  // El Inicio puede abrir una bandeja directamente: initialFilters.bandeja = 'asignar' | 'aprobar' | 'cierre' | 'plazos'
  const bandejaInicial = (b: unknown): SubVista | null =>
    !isTechnician && (b === 'asignar' || b === 'aprobar' || b === 'cierre' || b === 'plazos') ? b : null;
  const [activeSubView, setActiveSubView] = useState<SubVista>(() => bandejaInicial(initialFilters?.bandeja) ?? 'ots');
  useEffect(() => {
    const b = bandejaInicial(initialFilters?.bandeja);
    if (b) { setActiveSubView(b); setFichaCodigo(null); }
  }, [initialFilters]); // eslint-disable-line react-hooks/exhaustive-deps
  // Ficha abierta (por código: siempre muestra la versión vigente de la OT)
  const [fichaCodigo, setFichaCodigo] = useState<string | null>(null);
  // Estado de la tabla (filtros, orden, columnas): se conserva al abrir y cerrar fichas
  const [estadoTabla, setEstadoTabla] = useState<EstadoTabla>(() => estadoTablaInicial(initialFilters?.zona));
  const [listaFiltrada, setListaFiltrada] = useState<OT[]>([]);

  // States for Wizard
  const [isCreatingWizard, setIsCreatingWizard] = useState<boolean>(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');

  // Draft OT state for Wizard
  const [wizardOt, setWizardOt] = useState<Partial<OT>>({
    codigo: '',
    plantaId: plantas[0]?.id || '',
    plantaNombre: plantas[0]?.name || '',
    activo: '',
    tipo: 'Preventiva',
    prioridad: 'Media',
    criticidad: 'Media',
    responsable: '',
    supervisor: '',
    fechaInicio: new Date().toISOString().split('T')[0],
    fechaLimite: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    estado: 'Nueva',
    avance: 0,
    hhEstimadas: 8,
    hhReales: 0,
    observaciones: '',
    riesgoDisponibilidad: 'No aplica',
    impacto: 'Medio' as any,
    origen: 'Manual Jefe O&M',
    diagnosticoInicial: '',
    impactoOperacional: 'Medio',
    riesgoHSE: 'Medio',
    riesgoCalidad: 'Medio',
    afectaProduccion: false,
    afectaSLA: false,
    coordinadorOM: 'Rodolfo Garcés',
    supervisorTerreno: '',
    tecnicoAsignado: '',
    areaTransversal: 'Ninguna',
    fechaProgramada: new Date().toISOString().split('T')[0],
    horaInicioEstimada: '08:30',
    horaTerminoEstimada: '17:30',
    ventanaTrabajo: 'Diurna (08:00 - 18:00)',
    dependencias: 'Ninguna',
    requiereProgramacionWorkspace: true,
    vehiculoRequerido: false,
    vehiculoSugerido: '',
    herramientasRequeridas: [],
    repuestosRequeridos: [],
    instrumentosRequeridas: [],
    bloqueoPorRecurso: false,
    observacionLogistica: '',
    requiereAST: true,
    astFirmado: false,
    requierePermisoTrabajo: false,
    requiereValidacionHSE: false,
    validacionHSE: 'Pendiente',
    requiereValidacionCalidad: false,
    validacionCalidad: 'Pendiente',
    requiereEvidencia: true,
    requiereChecklist: true,
    checklist: []
  });

  // 17G: crean OTs supervisión, coordinación, planificación, analista, centro de control y jefatura
  const canCreate = (ROLES_CREACION as string[]).includes(userRole);
  const ORIGEN_POR_ROL: Record<string, OT['origen']> = {
    ANALISTA_OM: 'Analista O&M',
    CENTRO_CONTROL: 'Centro de Control',
    SUPERVISOR_TERRENO: 'Supervisor Terreno',
    COORDINADOR_OM: 'Coordinador O&M',
  };
  // Usuarios de la plataforma primero (pueden recibir la OT), luego el organigrama de referencia
  const technicians = personasAsignables(organigrama, ['TECNICO_OM', 'INGENIERO_OM']);
  const supervisors = personasAsignables(organigrama, ['SUPERVISOR_TERRENO']);
  const coordinators = personasAsignables(organigrama, ['COORDINADOR_OM', 'JEFE_OM']);
  // Reservar flota, repuestos y herramientas y agendar en Programación es de supervisión y planificación
  // (mismas reglas que el servidor). Analista y centro de control crean la OT; el supervisor la programa.
  const puedeGestionarRecursos = ['SUPER_ADMIN_ORBI', 'GERENCIA', 'JEFE_OM', 'COORDINADOR_OM', 'SUPERVISOR_TERRENO', 'PLANIFICACION'].includes(userRole);

  // Handle template selection in step 1
  const handleTemplateChange = (templateId: string) => {
    setSelectedTemplateId(templateId);
    const tmpl = OT_TEMPLATES.find(t => t.id === templateId);
    if (tmpl) {
      setWizardOt(prev => ({
        ...prev,
        tipo: tmpl.tipo,
        prioridad: tmpl.prioridad,
        criticidad: tmpl.criticidad,
        hhEstimadas: tmpl.hhEstimadas,
        requiereAST: tmpl.requiereAST,
        requierePermisoTrabajo: tmpl.requierePermisoTrabajo,
        requiereValidacionHSE: tmpl.requiereValidacionHSE,
        requiereValidacionCalidad: tmpl.requiereValidacionCalidad,
        requiereEvidencia: tmpl.requiereEvidencia,
        requiereChecklist: tmpl.requiereChecklist,
        checklist: tmpl.checklist.map(c => ({ ...c })),
        repuestosRequeridos: tmpl.repuestos,
        herramientasRequeridas: tmpl.herramientas
      }));
    }
  };

  const handleOpenWizard = () => {
    setSelectedTemplateId('');
    // El supervisor parte en una de sus plantas; el resto, en la primera del catastro
    const defaultPlanta = (userRole === 'SUPERVISOR_TERRENO' && plantas.find(p => p.supervisor === activeUserName)) || plantas[0];

    setWizardOt({
      codigo: siguienteCodigo(ots.map(o => o.codigo), localIsoDate()),
      plantaId: defaultPlanta?.id || '',
      plantaNombre: defaultPlanta?.name || '',
      activo: '',
      tipo: 'Correctiva', // las preventivas las generan los planes
      prioridad: 'Media',
      criticidad: 'Media',
      // 17G: el analista crea la OT para el supervisor de la planta (sin técnico)
      // Sin técnico por defecto: quien crea elige a alguien o la deja al supervisor de la planta
      responsable: '',
      supervisor: defaultPlanta?.supervisor || supervisors[0]?.name || '',
      fechaInicio: localIsoDate(),
      fechaLimite: localIsoDate(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)),
      estado: 'Nueva',
      avance: 0,
      hhEstimadas: 8,
      hhReales: 0,
      observaciones: '',
      riesgoDisponibilidad: 'No aplica',
      impacto: 'Medio' as any,
      origen: ORIGEN_POR_ROL[userRole] ?? 'Manual Jefe O&M',
      requiereAprobacionJefatura: false,
      diagnosticoInicial: '',
      impactoOperacional: 'Medio',
      riesgoHSE: 'Medio',
      riesgoCalidad: 'Medio',
      afectaProduccion: false,
      afectaSLA: false,
      coordinadorOM: coordinators[0]?.name || 'Rodolfo Garcés',
      supervisorTerreno: defaultPlanta?.supervisor || supervisors[0]?.name || '',
      tecnicoAsignado: '',
      areaTransversal: 'Ninguna',
      fechaProgramada: undefined,
      horaInicioEstimada: '08:30',
      horaTerminoEstimada: '17:30',
      ventanaTrabajo: 'Diurna (08:00 - 18:00)',
      dependencias: 'Ninguna',
      requiereProgramacionWorkspace: true,
      vehiculoRequerido: false,
      vehiculoSugerido: '',
      herramientasRequeridas: [],
      repuestosRequeridos: [],
      instrumentosRequeridas: [],
      bloqueoPorRecurso: false,
      observacionLogistica: '',
      requiereAST: true,
      astFirmado: false,
      requierePermisoTrabajo: false,
      requiereValidacionHSE: false,
      validacionHSE: 'Pendiente',
      requiereValidacionCalidad: false,
      validacionCalidad: 'Pendiente',
      requiereEvidencia: true,
      requiereChecklist: true,
      checklist: [
        { item: 'Verificación general preliminar', completado: false },
        { item: 'Inspección de conexiones eléctricas', completado: false },
        { item: 'Prueba funcional de operación', completado: false }
      ]
    });
    setIsCreatingWizard(true);
  };

  // 17G: estado con el que nace la OT (gasto extra → Nueva; sin técnico → Por asignar; con técnico → Asignada/Programada)
  const estadoNuevaOT = estadoInicial({ responsable: wizardOt.tecnicoAsignado || '', fechaProgramada: wizardOt.fechaProgramada, requiereAprobacionJefatura: wizardOt.requiereAprobacionJefatura });

  // Perform multi-module integrations on Wizard save
  const handleSaveWizard = (targetState: OTEstado) => {
    if (!wizardOt.plantaId || !wizardOt.activo?.trim() || !wizardOt.observaciones?.trim()) {
      notify('Completa la planta, el equipo y la descripción del trabajo.');
      return;
    }

    const plantaSelected = plantas.find(p => p.id === wizardOt.plantaId);
    
    const finalOt: OT = {
      ...(wizardOt as OT),
      estado: targetState,
      plantaNombre: plantaSelected ? plantaSelected.name : wizardOt.plantaNombre || '',
      responsable: wizardOt.tecnicoAsignado || '',
      tecnicoAsignado: wizardOt.tecnicoAsignado || undefined,
      bloqueada: wizardOt.bloqueoPorRecurso || undefined,
      motivoBloqueo: wizardOt.bloqueoPorRecurso ? (wizardOt.observacionLogistica || 'Bloqueo por recurso al crear la OT') : undefined,
      supervisor: wizardOt.supervisorTerreno || wizardOt.supervisor || '',
      coordinador: wizardOt.coordinadorOM || 'Rodolfo Garcés',
      evidencias: [],
      lifecycleHistory: [
        {
          estadoNuevo: targetState,
          fecha: new Date().toISOString(),
          usuario: activeUserName,
          comentario: 'Orden de trabajo creada desde OT Center.'
        }
      ],
      historialCambios: [
        {
          fecha: new Date().toISOString().split('T')[0],
          usuario: activeUserName,
          accion: 'Creación',
          detalle: `OT despachada con estado: ${targetState}`
        }
      ]
    };

    // 1. Audit Log integration
    onAddAuditLog(
      `Despacho OT (${targetState})`,
      'ORBI OT Center',
      finalOt.codigo,
      finalOt.plantaNombre,
      `Nueva OT creada para ${finalOt.activo}. Prioridad: ${finalOt.prioridad}.`,
      finalOt.prioridad === 'Crítica' ? 'Crítica' : finalOt.prioridad === 'Alta' ? 'Alta' : 'Media'
    );

    // 2. Fleet integration
    if (puedeGestionarRecursos && finalOt.vehiculoRequerido && finalOt.vehiculoSugerido && onUpdateVehiculos) {
      const updatedVehiculos = vehiculos.map(v => {
        if (v.nombre === finalOt.vehiculoSugerido || v.patente === finalOt.vehiculoSugerido) {
          return {
            ...v,
            estado: 'Asignado',
            otVinculada: finalOt.codigo,
            plantaDestinoId: finalOt.plantaId,
            plantaDestinoNombre: finalOt.plantaNombre
          };
        }
        return v;
      });
      onUpdateVehiculos(updatedVehiculos);
    }

    // 3. Spares integration
    if (puedeGestionarRecursos && finalOt.repuestosRequeridos && finalOt.repuestosRequeridos.length > 0 && onUpdateRepuestos) {
      const updatedRepuestos = repuestos.map(r => {
        if (finalOt.repuestosRequeridos?.includes(r.nombre || r.codigo)) {
          return {
            ...r,
            estado: 'Asignado',
            otVinculada: finalOt.codigo,
            plantaDestinoNombre: finalOt.plantaNombre,
            responsable: finalOt.responsable
          };
        }
        return r;
      });
      onUpdateRepuestos(updatedRepuestos);
    }

    // 4. Tools integration
    if (puedeGestionarRecursos && finalOt.herramientasRequeridas && finalOt.herramientasRequeridas.length > 0 && onUpdateHerramientas) {
      const updatedHerramientas = herramientas.map(h => {
        if (finalOt.herramientasRequeridas?.includes(h.nombre || h.codigo)) {
          return {
            ...h,
            estado: 'Asignado',
            otVinculada: finalOt.codigo,
            plantaDestinoNombre: finalOt.plantaNombre,
            responsable: finalOt.responsable
          };
        }
        return h;
      });
      onUpdateHerramientas(updatedHerramientas);
    }

    // 5. Workspace Calendar integration
    if (puedeGestionarRecursos && finalOt.requiereProgramacionWorkspace && targetState !== 'Borrador' && onUpdatePlanificacion) {
      const newPlan: PlanPreventivo = {
        id: `PLAN-${Date.now().toString().substring(6)}`,
        plantaId: finalOt.plantaId,
        plantaNombre: finalOt.plantaNombre,
        actividad: `[OT ${finalOt.codigo}] ${finalOt.activo} - ${finalOt.observaciones.substring(0, 45)}...`,
        mes: new Date(finalOt.fechaProgramada || finalOt.fechaInicio).toLocaleString('es-ES', { month: 'long' }),
        semana: 1,
        estado: 'Programado',
        hhAsignadas: finalOt.hhEstimadas,
        recursos: finalOt.responsable,
        dependencias: finalOt.dependencias || 'Ninguna',
        riesgos: `Riesgo Disp: ${finalOt.riesgoDisponibilidad}`
      };
      onUpdatePlanificacion([newPlan, ...planificacion]);
    }

    onUpdate([finalOt, ...ots]);
    setIsCreatingWizard(false);
  };

  // ── Ficha y navegación Anterior/Siguiente sobre la lista filtrada ──
  const abrirFicha = (codigo: string) => {
    setFichaCodigo(codigo);
    setActiveSubView('ots');
    window.scrollTo?.({ top: 0 });
  };
  const otFicha = fichaCodigo ? ots.find(o => o.codigo === fichaCodigo) ?? null : null;
  const recorrido = otFicha && listaFiltrada.some(o => o.codigo === otFicha.codigo) ? listaFiltrada : ots;
  const indiceFicha = otFicha ? recorrido.findIndex(o => o.codigo === otFicha.codigo) : -1;

  // ── Contadores de las pestañas ──
  const hoy = localIsoDate();
  const nPorAprobar = useMemo(() => ots.filter(esperaAprobacion).length, [ots]);
  const nCierre = useMemo(() => colaDeRevision(ots, hoy, escalaciones).length, [ots, hoy, escalaciones]);
  const nPorAsignar = useMemo(() => ots.filter(o => esPorAsignar(o.estado)).length, [ots]);
  const nVencidas = useMemo(() => ots.filter(o => plazoDe(o, hoy).estado === 'vencida').length, [ots, hoy]);

  const pestañas = ([
    { id: 'ots', label: 'Órdenes de trabajo', show: true },
    { id: 'asignar', label: 'Por asignar', count: nPorAsignar, alerta: true, show: !isTechnician },
    { id: 'cierre', label: 'Por revisar', count: nCierre, alerta: true, show: !isTechnician },
    { id: 'aprobar', label: 'Por aprobar', count: nPorAprobar, alerta: true, show: !isTechnician },
    { id: 'plazos', label: 'Plazos', count: nVencidas, alerta: true, show: !isTechnician },
    { id: 'scheduler', label: isTechnician ? 'Mi agenda' : 'Programación', show: true },
    { id: 'vault', label: 'Evidencias', show: true },
    { id: 'ptw', label: 'Permisos de trabajo', show: true },
    { id: 'inventory', label: 'Inventario O&M', show: !isTechnician },
    { id: 'reports', label: 'Cierre documental', show: !isTechnician },
    { id: 'sharepoint', label: 'Archivo SharePoint (simulado)', show: !isTechnician },
  ] as { id: SubVista; label: string; count?: number; alerta?: boolean; show: boolean }[]).filter(t => t.show);

  const actual = pestañas.find(t => t.id === activeSubView) ?? pestañas[0];
  const registros = activeSubView === 'ots' ? listaFiltrada.length
    : activeSubView === 'aprobar' ? nPorAprobar
    : activeSubView === 'cierre' ? nCierre
    : activeSubView === 'asignar' ? nPorAsignar
    : undefined;

  return (
    <div className="space-y-6">
      {otFicha ? (
        <React.Fragment key={otFicha.codigo}>
        <FichaOT
          ot={otFicha}
          ots={ots}
          plantas={plantas}
          ptws={ptws}
          userRole={userRole}
          activeUserName={activeUserName}
          escalaciones={escalaciones}
          repuestos={repuestos}
          recursosPersonas={recursosPersonas}
          onUpdate={onUpdate}
          onAddAuditLog={onAddAuditLog}
          onClose={() => setFichaCodigo(null)}
          anterior={indiceFicha > 0 ? recorrido[indiceFicha - 1] : null}
          siguiente={indiceFicha >= 0 && indiceFicha < recorrido.length - 1 ? recorrido[indiceFicha + 1] : null}
          posicion={{ indice: indiceFicha, total: recorrido.length }}
          onIr={abrirFicha}
          onIrPermisos={() => { setFichaCodigo(null); setActiveSubView('ptw'); }}
        />
        </React.Fragment>
      ) : (
        <>
          <PageHeader
            titulo="Órdenes de trabajo"
            migas={['Órdenes de trabajo', activeSubView === 'ots' ? 'Lista' : actual.label]}
            registros={registros}
            acciones={canCreate && activeSubView === 'ots' ? (
              <Button variant="primary" id="btn-create-ot" icon={<PlusCircle />} onClick={handleOpenWizard}>Nueva OT</Button>
            ) : undefined}
          >
            <Tabs tabs={pestañas} value={actual.id} onChange={setActiveSubView} ariaLabel="Secciones de OT Center" idPrefix="ot-center" className="-mb-[17px] border-b-0" />
          </PageHeader>

          <div role="tabpanel" id={panelId('ot-center', actual.id)} aria-labelledby={tabId('ot-center', actual.id)}>
            {activeSubView === 'scheduler' ? (
              <SchedulerIA
                ots={ots}
                plantas={plantas}
                organigrama={organigrama}
                onUpdateOts={onUpdate}
                userRole={userRole}
                activeUserName={activeUserName}
                onOpenOt={(ot) => abrirFicha(ot.codigo)}
              />
            ) : activeSubView === 'vault' ? (
              <EvidenceVault ots={ots} plantas={plantas} userRole={userRole} onUpdateOts={onUpdate} onAddAuditLog={onAddAuditLog} />
            ) : activeSubView === 'sharepoint' ? (
              <SharePointRouter ots={ots} plantas={plantas} userRole={userRole} onUpdateOts={onUpdate} onAddAuditLog={onAddAuditLog} activeUserName={activeUserName} />
            ) : activeSubView === 'ptw' ? (
              <PTWCenter
                ptws={ptws}
                ots={ots}
                plantas={plantas}
                organigrama={organigrama}
                onUpdatePtws={onUpdatePtws}
                onUpdateOts={onUpdate}
                userRole={userRole}
                activeUserName={activeUserName}
                onAddAuditLog={onAddAuditLog}
              />
            ) : activeSubView === 'inventory' ? (
              <OMInventory ots={ots} plantas={plantas} userRole={userRole} activeUserName={activeUserName} onAddAuditLog={onAddAuditLog} />
            ) : activeSubView === 'cierre' ? (
              <ColaCierre ots={ots} plantas={plantas} userRole={userRole} activeUserName={activeUserName} escalaciones={escalaciones} onUpdate={onUpdate} onAbrir={abrirFicha} />
            ) : activeSubView === 'plazos' ? (
              <TableroPlazos ots={ots} plantas={plantas} onAbrir={abrirFicha} />
            ) : activeSubView === 'asignar' ? (
              <BandejaPorAsignar ots={ots} plantas={plantas} organigrama={organigrama} userRole={userRole} activeUserName={activeUserName} onUpdate={onUpdate} onAbrir={abrirFicha} />
            ) : activeSubView === 'aprobar' ? (
              <BandejaAprobacion ots={ots} organigrama={organigrama} userRole={userRole} activeUserName={activeUserName} onUpdate={onUpdate} onAbrir={abrirFicha} />
            ) : activeSubView === 'reports' ? (
              <ReportCenter
                ots={ots}
                plantas={plantas}
                userRole={userRole}
                activeUserName={activeUserName}
                escalaciones={escalaciones}
                onUpdateOts={onUpdate}
                onAddAuditLog={onAddAuditLog}
              />
            ) : (
              <TablaOTs
                ots={ots}
                plantas={plantas}
                estado={estadoTabla}
                onEstado={setEstadoTabla}
                onAbrir={ot => abrirFicha(ot.codigo)}
                onFiltradas={setListaFiltrada}
                activeUserName={activeUserName}
              />
            )}
          </div>
        </>
      )}


      {isCreatingWizard && (
        <NuevaOTForm
          ot={wizardOt}
          onChange={patch => setWizardOt(prev => ({ ...prev, ...patch }))}
          plantas={plantas}
          tecnicos={technicians}
          supervisores={supervisors}
          coordinadores={coordinators}
          plantillas={OT_TEMPLATES}
          plantillaId={selectedTemplateId}
          onPlantilla={handleTemplateChange}
          puedeGestionarRecursos={puedeGestionarRecursos}
          vehiculos={vehiculos}
          herramientas={herramientas}
          repuestos={repuestos}
          estadoPrevisto={estadoNuevaOT}
          onCancelar={() => setIsCreatingWizard(false)}
          onCrear={() => handleSaveWizard(estadoNuevaOT)}
        />
      )}
    </div>
  );
}
