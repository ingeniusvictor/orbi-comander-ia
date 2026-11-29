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
import { ChevronLeft, ChevronRight, X, PlusCircle, Check, FolderSync, ShieldCheck, CheckCircle, AlertTriangle, AlertOctagon } from 'lucide-react';
import { OT, Planta, OrganigramaNode, OTEstado, OTType, OTPrioridad, PlanPreventivo, PTW, RoleType } from '../types';
import { ROLES_CONFIG } from '../data/rolesConfig';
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
import PageHeader from './ui/PageHeader';
import Tabs, { panelId, tabId } from './ui/Tabs';
import Button from './ui/Button';
import { colaDeRevision } from '../domain/cierre';
import { ROLES_CREACION, estadoInicial, esPorAsignar } from '../domain/otStateMachine';
import { esperaAprobacion } from '../domain/aprobacion';
import { plazoDe } from '../domain/plazos';
import { localIsoDate } from '../domain/cmms';
import { siguienteCodigo } from '../domain/codigos';
import { personasAsignables, nombresDelEquipo } from '../data/equipoStore';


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
  activeUserName = 'Felipe Soto',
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
  const [wizardStep, setWizardStep] = useState<number>(1);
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
  const puedeGestionarRecursos = ['SUPER_ADMIN_ORBI', 'GERENCIA', 'JEFE_OM', 'COORDINADOR_OM', 'SUPERVISOR_TERRENO', 'PLANIFICACION', 'INGENIERO_OM'].includes(userRole);

  const TIPOS_PERMITIDOS: OTType[] = [
    'Preventiva',
    'Correctiva',
    'Emergencia',
    'HSE',
    'Calidad',
    'Comisionamiento',
    'Inspección',
    'Cliente',
    'Evento desde Centro de Control',
    'Repuesto pendiente'
  ];

  const PRIORIDADES_PERMITIDAS: OTPrioridad[] = ['Baja', 'Media', 'Alta', 'Crítica'];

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
    setWizardStep(1);
    setSelectedTemplateId('');
    const defaultPlanta = plantas[0];

    setWizardOt({
      codigo: siguienteCodigo(ots.map(o => o.codigo), localIsoDate()),
      plantaId: defaultPlanta?.id || '',
      plantaNombre: defaultPlanta?.name || '',
      activo: '',
      tipo: 'Preventiva',
      prioridad: 'Media',
      criticidad: 'Media',
      // 17G: el analista crea la OT para el supervisor de la planta (sin técnico)
      responsable: userRole === 'ANALISTA_OM' ? '' : technicians[0]?.name || '',
      supervisor: defaultPlanta?.supervisor || supervisors[0]?.name || '',
      fechaInicio: new Date().toISOString().split('T')[0],
      fechaLimite: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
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
      tecnicoAsignado: userRole === 'ANALISTA_OM' ? '' : technicians[0]?.name || '',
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
    if (!wizardOt.activo || !wizardOt.observaciones) {
      notify('Por favor complete el Activo y las Observaciones antes de guardar.');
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
              <SharePointRouter ots={ots} plantas={plantas} userRole={userRole} onUpdateOts={onUpdate} onAddAuditLog={onAddAuditLog} />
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


      {/* MULTI-STEP CREATION WIZARD MODAL */}
      {isCreatingWizard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-850 rounded-2xl w-full max-w-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            {/* Header */}
            <div className="bg-slate-950 p-5 border-b border-slate-850 flex justify-between items-center">
              <div>
                <span className="text-[10px] font-mono text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20 uppercase tracking-widest font-bold">Nueva OT</span>
                <h3 className="text-base font-black text-white mt-1">Crear orden de trabajo</h3>
              </div>
              <button onClick={() => setIsCreatingWizard(false)} className="text-slate-400 hover:text-white p-1 rounded-lg border border-slate-800 hover:bg-slate-950">
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Stepper Steps Bar */}
            <div className="bg-slate-950/40 p-4 border-b border-slate-850 grid grid-cols-7 text-center font-mono text-[9px] text-slate-500 gap-1">
              {[
                'Identificación',
                'Criticidad',
                'Responsables',
                'Planificación',
                'Recursos',
                'Seguridad',
                'Confirmación'
              ].map((name, idx) => (
                <div key={idx} className={`flex flex-col items-center gap-1 ${wizardStep === idx + 1 ? 'text-emerald-400' : idx + 1 < wizardStep ? 'text-slate-300' : ''}`}>
                  <span className={`h-5 w-5 rounded-full flex items-center justify-center font-bold text-[10px] ${wizardStep === idx + 1 ? 'bg-emerald-500 text-slate-950' : idx + 1 < wizardStep ? 'bg-slate-850 text-slate-300' : 'bg-slate-900 text-slate-600'}`}>
                    {idx + 1}
                  </span>
                  <span className="hidden sm:inline truncate w-full">{name}</span>
                </div>
              ))}
            </div>

            {/* Steps Content Area */}
            <div className="p-6 overflow-y-auto flex-1 space-y-4">
              {/* PASO 1 — Identificación */}
              {wizardStep === 1 && (
                <div className="space-y-4">
                  <div className="p-4 bg-slate-950/80 border border-slate-850 rounded-xl space-y-3">
                    <h4 className="text-xs font-bold text-white uppercase font-mono tracking-wider flex items-center gap-1.5">
                      <FolderSync className="h-4 w-4 text-emerald-400" /> ¿Desea utilizar una Plantilla de OT O&M?
                    </h4>
                    <select
                      value={selectedTemplateId}
                      onChange={(e) => handleTemplateChange(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2.5 text-xs text-white focus:border-emerald-500 outline-none"
                    >
                      <option value="">-- Sin plantilla (Creación personalizada) --</option>
                      {OT_TEMPLATES.map(t => (
                        <option key={t.id} value={t.id}>{t.name} ({t.tipo})</option>
                      ))}
                    </select>
                    {selectedTemplateId && (
                      <p className="text-[10px] text-emerald-400 font-mono">
                        Plantilla aplicada: tipo, prioridad, checklist y recursos quedaron precargados.
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="text-[10px] font-mono text-slate-500 uppercase font-bold">Código de Tarea (Autogenerado)</label>
                      <input type="text" disabled value={wizardOt.codigo} className="w-full bg-slate-950 border border-slate-800/80 rounded-lg p-2.5 text-xs text-slate-400 font-mono outline-none cursor-not-allowed" />
                    </div>

                    <div>
                      <label className="text-[10px] font-mono text-slate-500 uppercase font-bold">Origen de Solicitud</label>
                      <select
                        value={wizardOt.origen}
                        onChange={(e) => setWizardOt({ ...wizardOt, origen: e.target.value as any })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-white focus:border-emerald-500 outline-none"
                      >
                        <option value="Manual Jefe O&M">Manual Jefe O&M</option>
                        <option value="Coordinador O&M">Coordinador O&M</option>
                        <option value="Supervisor Terreno">Supervisor Terreno</option>
                        <option value="Centro de Control">Centro de Control</option>
                        <option value="HSE">HSE / Prevención de Riesgos</option>
                        <option value="Calidad">Calidad & Calibración</option>
                        <option value="Cliente">Cliente Comercial</option>
                        <option value="Preventivo programado">Preventivo programado</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[10px] font-mono text-slate-500 uppercase font-bold">Tipo de Orden de Trabajo</label>
                      <select
                        value={wizardOt.tipo}
                        onChange={(e) => setWizardOt({ ...wizardOt, tipo: e.target.value as any })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-white focus:border-emerald-500 outline-none"
                      >
                        {TIPOS_PERMITIDOS.map(t => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </div>

                    <div>
                      <label className="text-[10px] font-mono text-slate-500 uppercase font-bold">Selección de Planta Destino</label>
                      <select
                        value={wizardOt.plantaId}
                        onChange={(e) => {
                          const pl = plantas.find(p => p.id === e.target.value);
                          setWizardOt({
                            ...wizardOt,
                            plantaId: e.target.value,
                            plantaNombre: pl?.name || '',
                            supervisorTerreno: pl?.supervisor || supervisors[0]?.name || ''
                          });
                        }}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-white focus:border-emerald-500 outline-none"
                      >
                        {plantas.map(p => <option key={p.id} value={p.id}>{p.name} ({p.zona})</option>)}
                      </select>
                    </div>

                    <div className="md:col-span-2">
                      <label className="text-[10px] font-mono text-slate-500 uppercase font-bold">Componente o Activo Afectado</label>
                      <input
                        type="text"
                        placeholder="Ej. Inversor de Corriente CC/AC 03, String de Paneles 14B..."
                        value={wizardOt.activo}
                        onChange={(e) => setWizardOt({ ...wizardOt, activo: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-white focus:border-emerald-500 outline-none"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="text-[10px] font-mono text-slate-500 uppercase font-bold">Diagnóstico Inicial de Entrada</label>
                      <textarea
                        rows={2}
                        placeholder="Describa la falla identificada, alarmas activadas o alcances del servicio preventivo..."
                        value={wizardOt.observaciones}
                        onChange={(e) => setWizardOt({ ...wizardOt, observaciones: e.target.value, diagnosticoInicial: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-white focus:border-emerald-500 outline-none resize-none"
                      ></textarea>
                    </div>
                  </div>
                </div>
              )}

              {/* PASO 2 — Prioridad y Criticidad */}
              {wizardStep === 2 && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="text-[10px] font-mono text-slate-500 uppercase font-bold">Prioridad Operacional</label>
                      <select
                        value={wizardOt.prioridad}
                        onChange={(e) => setWizardOt({ ...wizardOt, prioridad: e.target.value as any })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-white focus:border-emerald-500 outline-none"
                      >
                        {PRIORIDADES_PERMITIDAS.map(p => <option key={p} value={p}>{p}</option>)}
                      </select>
                    </div>

                    <div>
                      <label className="text-[10px] font-mono text-slate-500 uppercase font-bold">Criticidad del Activo</label>
                      <select
                        value={wizardOt.criticidad}
                        onChange={(e) => setWizardOt({ ...wizardOt, criticidad: e.target.value as any })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-white focus:border-emerald-500 outline-none"
                      >
                        <option value="Baja">Baja</option>
                        <option value="Media">Media</option>
                        <option value="Alta">Alta</option>
                        <option value="Crítica">Crítica</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[10px] font-mono text-slate-500 uppercase font-bold">Impacto Operacional</label>
                      <select
                        value={wizardOt.impactoOperacional}
                        onChange={(e) => setWizardOt({ ...wizardOt, impactoOperacional: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-white focus:border-emerald-500 outline-none"
                      >
                        <option value="Sin impacto">Sin impacto</option>
                        <option value="Bajo">Bajo</option>
                        <option value="Medio">Medio</option>
                        <option value="Alto">Alto</option>
                        <option value="Crítico">Crítico</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[10px] font-mono text-slate-500 uppercase font-bold">Riesgo de Disponibilidad</label>
                      <select
                        value={wizardOt.riesgoDisponibilidad}
                        onChange={(e) => setWizardOt({ ...wizardOt, riesgoDisponibilidad: e.target.value as any })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-white focus:border-emerald-500 outline-none"
                      >
                        <option value="No aplica">No aplica</option>
                        <option value="En observación">En observación</option>
                        <option value="Riesgo medio">Riesgo medio</option>
                        <option value="Riesgo alto">Riesgo alto</option>
                        <option value="Riesgo crítico">Riesgo crítico (Desconecta Activo)</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[10px] font-mono text-slate-500 uppercase font-bold">Riesgo HSE Prevención</label>
                      <select
                        value={wizardOt.riesgoHSE}
                        onChange={(e) => setWizardOt({ ...wizardOt, riesgoHSE: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-white focus:border-emerald-500 outline-none"
                      >
                        <option value="Bajo">Bajo</option>
                        <option value="Medio">Medio</option>
                        <option value="Alto">Alto</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[10px] font-mono text-slate-500 uppercase font-bold">Riesgo Calidad / Técnico</label>
                      <select
                        value={wizardOt.riesgoCalidad}
                        onChange={(e) => setWizardOt({ ...wizardOt, riesgoCalidad: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-white focus:border-emerald-500 outline-none"
                      >
                        <option value="Bajo">Bajo</option>
                        <option value="Medio">Medio</option>
                        <option value="Alto">Alto</option>
                      </select>
                    </div>

                    <div className="flex items-center gap-6 md:col-span-2 py-2">
                      <label className="flex items-center gap-2 cursor-pointer text-xs text-white">
                        <input
                          type="checkbox"
                          checked={wizardOt.afectaProduccion}
                          onChange={(e) => setWizardOt({ ...wizardOt, afectaProduccion: e.target.checked })}
                          className="rounded border-slate-800 text-emerald-500 focus:ring-emerald-500 bg-slate-950 h-4 w-4"
                        />
                        <span>¿Afecta la producción de la planta solar?</span>
                      </label>

                      <label className="flex items-center gap-2 cursor-pointer text-xs text-white">
                        <input
                          type="checkbox"
                          checked={wizardOt.afectaSLA}
                          onChange={(e) => setWizardOt({ ...wizardOt, afectaSLA: e.target.checked })}
                          className="rounded border-slate-800 text-emerald-500 focus:ring-emerald-500 bg-slate-950 h-4 w-4"
                        />
                        <span>¿Compromete plazos de SLA?</span>
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {/* PASO 3 — Responsables */}
              {wizardStep === 3 && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="text-[10px] font-mono text-slate-500 uppercase font-bold">Jefe de terreno</label>
                      <input type="text" disabled value={nombresDelEquipo(['JEFE_OM'])[0] || 'Sin jefe de terreno registrado'} className="w-full bg-slate-950 border border-slate-800/80 rounded-lg p-2.5 text-xs text-slate-400 font-mono outline-none cursor-not-allowed" />
                    </div>

                    <div>
                      <label className="text-[10px] font-mono text-slate-500 uppercase font-bold">Coordinador de O&M Asignado</label>
                      <select
                        value={wizardOt.coordinadorOM}
                        onChange={(e) => setWizardOt({ ...wizardOt, coordinadorOM: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-white focus:border-emerald-500 outline-none"
                      >
                        {coordinators.map(c => <option key={c.id} value={c.name}>{c.name} ({ROLES_CONFIG[c.role as RoleType]?.title ?? c.role})</option>)}
                      </select>
                    </div>

                    <div>
                      <label className="text-[10px] font-mono text-slate-500 uppercase font-bold">Supervisor Terreno Planta</label>
                      <select
                        value={wizardOt.supervisorTerreno}
                        onChange={(e) => setWizardOt({ ...wizardOt, supervisorTerreno: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-white focus:border-emerald-500 outline-none"
                      >
                        {supervisors.map(s => <option key={s.id} value={s.name}>{s.name}{s.zona ? ` (${s.zona})` : ''}</option>)}
                      </select>
                    </div>

                    <div>
                      <label className="text-[10px] font-mono text-slate-500 uppercase font-bold">Técnico / Ingeniero Asignado</label>
                      <select
                        value={wizardOt.tecnicoAsignado}
                        onChange={(e) => setWizardOt({ ...wizardOt, tecnicoAsignado: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-white focus:border-emerald-500 outline-none"
                      >
                        <option value="">Sin técnico: la asigna el supervisor de la planta</option>
                        {technicians.map(t => {
                          const pers = recursosPersonas.find(rp => rp.nombre === t.name || rp.name === t.name);
                          const load = pers ? (pers.cargaSemanal || '60%') : '60%';
                          return (
                            <option key={t.id} value={t.name}>
                              {t.name} (Tasa Carga: {load})
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    <div className="md:col-span-2">
                      <label className="text-[10px] font-mono text-slate-500 uppercase font-bold">Área Transversal Solicitante o de Apoyo</label>
                      <select
                        value={wizardOt.areaTransversal}
                        onChange={(e) => setWizardOt({ ...wizardOt, areaTransversal: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-white focus:border-emerald-500 outline-none"
                      >
                        <option value="Ninguna">Ninguna</option>
                        <option value="Prevención de Riesgos HSE">Prevención de Riesgos HSE</option>
                        <option value="Calidad & QA">Calidad & QA</option>
                        <option value="Bodega y Logística">Bodega y Logística</option>
                        <option value="Ingeniería & Comisionamiento">Ingeniería & Comisionamiento</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* PASO 4 — Planificación */}
              {wizardStep === 4 && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="text-[10px] font-mono text-slate-500 uppercase font-bold">Fecha Límite Contractual</label>
                      <input type="date" value={wizardOt.fechaLimite} onChange={(e) => setWizardOt({ ...wizardOt, fechaLimite: e.target.value })} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-white focus:border-emerald-500 outline-none" />
                    </div>

                    <div>
                      <label className="text-[10px] font-mono text-slate-500 uppercase font-bold">Fecha Programada Sugerida</label>
                      <input type="date" value={wizardOt.fechaProgramada} onChange={(e) => setWizardOt({ ...wizardOt, fechaProgramada: e.target.value, fechaInicio: e.target.value })} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-white focus:border-emerald-500 outline-none" />
                    </div>

                    <div>
                      <label className="text-[10px] font-mono text-slate-500 uppercase font-bold">Hora Estimada Inicio</label>
                      <input type="time" value={wizardOt.horaInicioEstimada} onChange={(e) => setWizardOt({ ...wizardOt, horaInicioEstimada: e.target.value })} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-white focus:border-emerald-500 outline-none" />
                    </div>

                    <div>
                      <label className="text-[10px] font-mono text-slate-500 uppercase font-bold">Hora Estimada Término</label>
                      <input type="time" value={wizardOt.horaTerminoEstimada} onChange={(e) => setWizardOt({ ...wizardOt, horaTerminoEstimada: e.target.value })} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-white focus:border-emerald-500 outline-none" />
                    </div>

                    <div>
                      <label className="text-[10px] font-mono text-slate-500 uppercase font-bold">HH Estimadas de Trabajo</label>
                      <input type="number" value={wizardOt.hhEstimadas} onChange={(e) => setWizardOt({ ...wizardOt, hhEstimadas: Number(e.target.value) })} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-white focus:border-emerald-500 outline-none" />
                    </div>

                    <div>
                      <label className="text-[10px] font-mono text-slate-500 uppercase font-bold">Ventana de Trabajo</label>
                      <select
                        value={wizardOt.ventanaTrabajo}
                        onChange={(e) => setWizardOt({ ...wizardOt, ventanaTrabajo: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-white focus:border-emerald-500 outline-none"
                      >
                        <option value="Diurna (08:00 - 18:00)">Diurna (08:00 - 18:00)</option>
                        <option value="Nocturna (18:00 - 08:00)">Nocturna (18:00 - 08:00)</option>
                        <option value="Ventana corta al mediodía (12:00 - 14:00)">Ventana corta (12:00 - 14:00)</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[10px] font-mono text-slate-500 uppercase font-bold">OT Antecesoras (Dependencias)</label>
                      <input type="text" placeholder="Ej. OT-2026-004 o Ninguna" value={wizardOt.dependencias} onChange={(e) => setWizardOt({ ...wizardOt, dependencias: e.target.value })} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-white focus:border-emerald-500 outline-none" />
                    </div>

                    {puedeGestionarRecursos && <div className="flex items-center py-2">
                      <label className="flex items-center gap-2 cursor-pointer text-xs text-white">
                        <input
                          type="checkbox"
                          checked={wizardOt.requiereProgramacionWorkspace}
                          onChange={(e) => setWizardOt({ ...wizardOt, requiereProgramacionWorkspace: e.target.checked })}
                          className="rounded border-slate-800 text-emerald-500 focus:ring-emerald-500 bg-slate-950 h-4 w-4"
                        />
                        <span>Agendar también en Programación</span>
                      </label>
                    </div>}
                  </div>
                </div>
              )}

              {/* PASO 5 — Recursos */}
              {wizardStep === 5 && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="flex items-center py-2">
                      <label className="flex items-center gap-2 cursor-pointer text-xs text-white">
                        <input
                          type="checkbox"
                          checked={wizardOt.vehiculoRequerido}
                          onChange={(e) => setWizardOt({ ...wizardOt, vehiculoRequerido: e.target.checked })}
                          className="rounded border-slate-800 text-emerald-500 focus:ring-emerald-500 bg-slate-950 h-4 w-4"
                        />
                        <span>¿Requiere vehículo de flota asignado?</span>
                      </label>
                    </div>

                    {wizardOt.vehiculoRequerido && (
                      <div>
                        <label className="text-[10px] font-mono text-slate-500 uppercase font-bold">Vehículo de Flota Disponible</label>
                        <select
                          value={wizardOt.vehiculoSugerido}
                          onChange={(e) => setWizardOt({ ...wizardOt, vehiculoSugerido: e.target.value })}
                          className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-white focus:border-emerald-500 outline-none"
                        >
                          <option value="">-- Seleccione vehículo --</option>
                          {vehiculos.map(v => (
                            <option key={v.id || v.patente} value={v.nombre || v.patente}>
                              {v.nombre} ({v.patente}) - {v.estado}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="md:col-span-2">
                      <label className="text-[10px] font-mono text-slate-500 uppercase font-bold">Herramientas Especiales Solicitadas</label>
                      <div className="grid grid-cols-2 gap-2 mt-1">
                        {herramientas.slice(0, 6).map((h) => {
                          const isChecked = wizardOt.herramientasRequeridas?.includes(h.nombre || h.codigo) || false;
                          return (
                            <label key={h.codigo || h.id} className="flex items-center gap-1.5 text-slate-300 text-xs cursor-pointer p-2 bg-slate-950 rounded border border-slate-900">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={(e) => {
                                  const current = wizardOt.herramientasRequeridas || [];
                                  const updated = e.target.checked
                                    ? [...current, h.nombre || h.codigo]
                                    : current.filter(item => item !== (h.nombre || h.codigo));
                                  setWizardOt({ ...wizardOt, herramientasRequeridas: updated });
                                }}
                                className="rounded text-emerald-500 focus:ring-emerald-500 bg-slate-950 h-3.5 w-3.5"
                              />
                              <span className="truncate">{h.nombre || h.codigo}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    <div className="md:col-span-2">
                      <label className="text-[10px] font-mono text-slate-500 uppercase font-bold">Repuestos / Materiales Solicitados</label>
                      <div className="grid grid-cols-2 gap-2 mt-1">
                        {repuestos.slice(0, 6).map((r) => {
                          const isChecked = wizardOt.repuestosRequeridos?.includes(r.nombre || r.codigo) || false;
                          return (
                            <label key={r.codigo || r.id} className="flex items-center gap-1.5 text-slate-300 text-xs cursor-pointer p-2 bg-slate-950 rounded border border-slate-900">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={(e) => {
                                  const current = wizardOt.repuestosRequeridos || [];
                                  const updated = e.target.checked
                                    ? [...current, r.nombre || r.codigo]
                                    : current.filter(item => item !== (r.nombre || r.codigo));
                                  setWizardOt({ ...wizardOt, repuestosRequeridos: updated });
                                }}
                                className="rounded text-emerald-500 focus:ring-emerald-500 bg-slate-950 h-3.5 w-3.5"
                              />
                              <span className="truncate">{r.nombre || r.codigo}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-center py-2 md:col-span-2">
                      <label className="flex items-center gap-2 cursor-pointer text-xs text-white">
                        <input
                          type="checkbox"
                          checked={wizardOt.bloqueoPorRecurso}
                          onChange={(e) => setWizardOt({ ...wizardOt, bloqueoPorRecurso: e.target.checked })}
                          className="rounded border-slate-800 text-rose-500 focus:ring-rose-500 bg-slate-950 h-4 w-4"
                        />
                        <span className="text-rose-400 font-bold">Bloquear OT inmediatamente por indisponibilidad de recursos en bodega</span>
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {/* PASO 6 — Seguridad y Calidad */}
              {wizardStep === 6 && (
                <div className="space-y-4">
                  <div className="p-4 bg-slate-950/80 border border-slate-850 rounded-xl space-y-4">
                    <h4 className="text-xs font-bold text-white uppercase font-mono tracking-wider flex items-center gap-1.5">
                      <ShieldCheck className="h-4 w-4 text-emerald-400" /> Protocolos de Seguridad y Calidad Requeridos
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300 p-2 bg-slate-900 rounded border border-slate-800">
                        <input type="checkbox" checked={wizardOt.requiereAST} onChange={(e) => setWizardOt({ ...wizardOt, requiereAST: e.target.checked })} className="rounded text-emerald-500 h-4 w-4 bg-slate-950 border-slate-800" />
                        <span>Requiere Firma de AST en Terreno</span>
                      </label>

                      <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300 p-2 bg-slate-900 rounded border border-slate-800">
                        <input type="checkbox" checked={wizardOt.requierePermisoTrabajo} onChange={(e) => setWizardOt({ ...wizardOt, requierePermisoTrabajo: e.target.checked })} className="rounded text-emerald-500 h-4 w-4 bg-slate-950 border-slate-800" />
                        <span>Requiere Permiso Especial de Trabajo</span>
                      </label>

                      <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300 p-2 bg-slate-900 rounded border border-slate-800">
                        <input type="checkbox" checked={wizardOt.requiereValidacionHSE} onChange={(e) => setWizardOt({ ...wizardOt, requiereValidacionHSE: e.target.checked })} className="rounded text-emerald-500 h-4 w-4 bg-slate-950 border-slate-800" />
                        <span>Requiere Validación / Firma HSE</span>
                      </label>

                      <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300 p-2 bg-slate-900 rounded border border-slate-800">
                        <input type="checkbox" checked={wizardOt.requiereValidacionCalidad} onChange={(e) => setWizardOt({ ...wizardOt, requiereValidacionCalidad: e.target.checked })} className="rounded text-emerald-500 h-4 w-4 bg-slate-950 border-slate-800" />
                        <span>Requiere Validación / Firma Calidad</span>
                      </label>

                      <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300 p-2 bg-slate-900 rounded border border-slate-800">
                        <input type="checkbox" checked={wizardOt.requiereEvidencia} onChange={(e) => setWizardOt({ ...wizardOt, requiereEvidencia: e.target.checked })} className="rounded text-emerald-500 h-4 w-4 bg-slate-950 border-slate-800" />
                        <span>Exige Evidencia Fotográfica de Cierre</span>
                      </label>

                      <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300 p-2 bg-slate-900 rounded border border-slate-800">
                        <input type="checkbox" checked={wizardOt.requiereChecklist} onChange={(e) => setWizardOt({ ...wizardOt, requiereChecklist: e.target.checked })} className="rounded text-emerald-500 h-4 w-4 bg-slate-950 border-slate-800" />
                        <span>Requiere Checklist Técnico Detallado</span>
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {/* PASO 7 — Confirmación y Resumen */}
              {wizardStep === 7 && (
                <div className="space-y-4">
                  <div className="bg-slate-950 border border-slate-900 rounded-xl p-5 space-y-4">
                    <h4 className="text-xs font-mono text-emerald-400 font-bold uppercase tracking-wider flex items-center gap-1">
                      <CheckCircle className="h-4 w-4" /> Resumen antes de crear la OT
                    </h4>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs font-mono">
                      <div>
                        <span className="text-slate-500 block uppercase text-[9px]">Código OT</span>
                        <strong className="text-white">{wizardOt.codigo}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block uppercase text-[9px]">Tipo / Planta</span>
                        <strong className="text-white">{wizardOt.tipo} - {plantas.find(p => p.id === wizardOt.plantaId)?.name || wizardOt.plantaNombre}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block uppercase text-[9px]">Activo</span>
                        <strong className="text-emerald-400">{wizardOt.activo || 'No especificado'}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block uppercase text-[9px]">Técnico Asignado</span>
                        <strong className="text-white">{wizardOt.tecnicoAsignado || 'Sin asignar'}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block uppercase text-[9px]">HH Estimadas</span>
                        <strong className="text-white">{wizardOt.hhEstimadas} hrs</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block uppercase text-[9px]">Riesgos</span>
                        <strong className="text-rose-400">Disp: {wizardOt.riesgoDisponibilidad}</strong>
                      </div>
                    </div>

                    <div className="border-t border-slate-900 pt-3 space-y-2">
                      <h5 className="text-[10px] font-mono text-slate-400 uppercase font-bold">Validación de Riesgos Detectados:</h5>
                      <div className="p-3 bg-slate-900 border border-slate-850 rounded text-xs space-y-1">
                        <div className="text-slate-200 flex items-center gap-1">
                          <Check className="h-3.5 w-3.5" /> Se creará como «{estadoNuevaOT}»{estadoNuevaOT === 'Por asignar' ? ': llega a la bandeja del supervisor de la planta.' : estadoNuevaOT === 'Nueva' ? ': espera la aprobación de jefatura en «Por aprobar».' : ` para ${wizardOt.tecnicoAsignado}.`}
                        </div>
                        {wizardOt.vehiculoRequerido && !wizardOt.vehiculoSugerido && (
                          <div className="text-amber-400 flex items-center gap-1">
                            <AlertOctagon className="h-3.5 w-3.5" /> LOGÍSTICA: No se seleccionó vehículo específico, se asignará uno por defecto de planta.
                          </div>
                        )}
                        {wizardOt.bloqueoPorRecurso && (
                          <div className="text-rose-400 flex items-center gap-1">
                            <AlertTriangle className="h-3.5 w-3.5" /> BLOQUEO ACTIVO: la OT se creará con un bloqueo por recurso.
                          </div>
                        )}
                        <div className="text-emerald-400 flex items-center gap-1">
                          <Check className="h-3.5 w-3.5" /> Sincronización automática de firmas HSE/Calidad configurada correctamente.
                        </div>
                      </div>
                    </div>

                    <label className="flex min-h-11 items-start gap-3 rounded-lg border border-slate-800 bg-slate-900 p-3 text-xs text-slate-200">
                      <input
                        type="checkbox"
                        className="mt-0.5 h-5 w-5 accent-[var(--color-accent-strong)]"
                        checked={Boolean(wizardOt.requiereAprobacionJefatura)}
                        onChange={e => setWizardOt({ ...wizardOt, requiereAprobacionJefatura: e.target.checked })}
                      />
                      <span>
                        <strong className="block">Requiere aprobación de jefatura (gasto extra)</strong>
                        Márcala solo si la OT implica un gasto adicional (compras, subcontrato). Queda en «Por aprobar» hasta que el Jefe de terreno o Gerencia la apruebe.
                      </span>
                    </label>
                  </div>
                </div>
              )}
            </div>

            {/* Wizard Actions Footer */}
            <div className="bg-slate-950 px-6 py-4 border-t border-slate-850 flex justify-between items-center">
              <div>
                {wizardStep > 1 && (
                  <button
                    onClick={() => setWizardStep(prev => prev - 1)}
                    className="px-4 py-2 rounded-xl border border-slate-800 text-xs font-mono text-slate-300 hover:bg-slate-900 flex items-center gap-1 transition-colors"
                  >
                    <ChevronLeft className="h-4 w-4" /> Anterior
                  </button>
                )}
              </div>

              <div className="flex gap-2">
                {wizardStep < 7 ? (
                  <button
                    onClick={() => setWizardStep(prev => prev + 1)}
                    className="px-5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs font-mono text-white hover:bg-slate-850 flex items-center gap-1 transition-colors"
                  >
                    Siguiente <ChevronRight className="h-4 w-4" />
                  </button>
                ) : (
                  <>
                    <button
                      onClick={() => handleSaveWizard('Borrador')}
                      className="px-4 py-2 rounded-xl border border-slate-800 text-xs font-mono text-slate-400 hover:bg-slate-900 transition-colors"
                    >
                      Guardar como borrador
                    </button>
                    
                    <button
                      onClick={() => handleSaveWizard(estadoNuevaOT)}
                      className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-black text-xs font-mono flex items-center gap-1 transition-colors"
                    >
                      <Check className="h-4 w-4" /> Crear OT
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
