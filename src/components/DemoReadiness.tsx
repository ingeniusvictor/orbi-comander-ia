/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { confirmar } from './Dialogo';
import {
  CheckCircle,
  AlertTriangle,
  XCircle,
  RefreshCw,
  Play,
  FileText,
  Layers,
  ShieldAlert,
  Share2,
  Check,
  Eye,
  Info,
  Lock,
  BookOpen,
  Award,
  ExternalLink,
  Clock,
  User,
  HelpCircle,
  Lightbulb,
  TrendingUp,
  MessageSquare,
  X
} from 'lucide-react';
import PageHeader from './ui/PageHeader';
import Button from './ui/Button';
import { Badge, type Tono } from './ui/StatusBadge';
import Tabs, { panelId, tabId } from './ui/Tabs';
import { OT, Planta } from '../types';
import { resetAllDatabases } from '../data/db';

interface DemoReadinessProps {
  ots: OT[];
  plantas: Planta[];
  userRole: string;
  activeUserName: string;
  onUpdateOts?: (updatedOts: OT[]) => void;
  onAddAuditLog?: (
    accion: string,
    modulo: string,
    otCode?: string,
    plantaName?: string,
    comentario?: string,
    criticidad?: 'Baja' | 'Media' | 'Alta' | 'Crítica'
  ) => void;
  onNavigate?: (view: string) => void;
}

interface DemoChecklistItem {
  id: string;
  label: string;
  status: 'Listo' | 'Revisar' | 'No mostrar';
  notes: string;
}

interface WalkthroughStep {
  id: number;
  title: string;
  duration: string;
  roles: string[];
  show: string;
  keyMessage: string;
  tips: string[];
  inTimeline: {
    short: boolean; // 7m
    standard: boolean; // 12m
    full: boolean; // 18m
  };
}

type EstadoModulo = 'En piloto' | 'Disponible' | 'Simulado';

/** Estado de cada parte en lenguaje de negocio. */
const MODULOS: { nombre: string; estado: EstadoModulo; descripcion: string }[] = [
  { nombre: 'Vista Terreno y Mi Agenda', estado: 'En piloto', descripcion: 'Trabajo del técnico en el teléfono, también sin señal.' },
  { nombre: 'OT Center', estado: 'En piloto', descripcion: 'Ciclo de la OT: aprobación, ejecución, plazos y cola de cierre.' },
  { nombre: 'Evidencias fotográficas', estado: 'En piloto', descripcion: 'Fotos por OT y por pregunta del checklist, con aprobación del supervisor.' },
  { nombre: 'Permisos de trabajo (PT/AST)', estado: 'En piloto', descripcion: 'AST, bloqueo LOTO y firmas de apertura y cierre.' },
  { nombre: 'Inventario O&M', estado: 'Disponible', descripcion: 'Stock por planta, consumos desde la OT y conciliación mensual.' },
  { nombre: 'Workspace', estado: 'Disponible', descripcion: 'Calendario, OTs por programar y carga de trabajo del equipo.' },
  { nombre: 'Cierre documental e informes', estado: 'Disponible', descripcion: 'Revisión de lo necesario para cerrar e informe A4 para el cliente.' },
  { nombre: 'Insight Center', estado: 'Disponible', descripcion: 'Indicadores de cumplimiento, horas y ranking de plantas.' },
  { nombre: 'Respaldo en SharePoint', estado: 'Simulado', descripcion: 'Carpetas ordenadas por planta y OT; todavía no se sube nada a SharePoint.' },
];

const NOMBRE_ROL: Record<string, string> = {
  SUPER_ADMIN_ORBI: 'Administración',
  JEFE_OM: 'Jefe de terreno',
  SUPERVISOR_TERRENO: 'Supervisor de terreno',
  COORDINADOR_OM: 'Coordinación O&M',
  TECNICO_OM: 'Técnico O&M',
};

function Segmentado<V extends string>({ opciones, valor, onCambio, etiquetaGrupo }: {
  opciones: { v: V; texto: string; tono: Tono }[];
  valor: V;
  onCambio: (v: V) => void;
  etiquetaGrupo: string;
}) {
return (
  <div role="radiogroup" aria-label={etiquetaGrupo} className="inline-flex shrink-0 rounded-[var(--radius-control)] border border-line bg-surface-raised p-0.5">
    {opciones.map(o => {
      const activo = o.v === valor;
      const color = o.tono === 'ok' ? 'bg-ok/15 text-ok' : o.tono === 'warn' ? 'bg-warn/15 text-warn' : 'bg-surface text-ink';
      return (
        <button
          key={o.v}
          type="button"
          role="radio"
          aria-checked={activo}
          onClick={() => onCambio(o.v)}
          className={`min-h-8 rounded px-2.5 text-xs font-medium transition-colors ${activo ? color : 'text-ink-muted hover:text-ink'}`}
        >
          {o.texto}
        </button>
      );
    })}
  </div>
);
}

export default function DemoReadiness({
  ots,
  plantas,
  userRole,
  activeUserName,
  onUpdateOts,
  onAddAuditLog,
  onNavigate
}: DemoReadinessProps) {
  // Navigation tabs for Demo Readiness
  const [activeTab, setActiveTab] = useState<'control' | 'walkthrough' | 'summary'>('control');
  const [isShortVersion, setIsShortVersion] = useState<boolean>(false);
  const [copiedSummary, setCopiedSummary] = useState<boolean>(false);

  // Demo Timeline Mode: short (7m), standard (12m), full (18m)
  const [demoTimeline, setDemoTimeline] = useState<'short' | 'standard' | 'full'>('standard');

  // Selected Walkthrough step (1 - 11)
  const [activeStep, setActiveStep] = useState<number>(1);

  // States for walkthrough steps saved in localStorage
  const [stepStates, setStepStates] = useState<Record<number, 'Listo' | 'Revisar' | 'Omitir'>>({
    1: 'Listo', 2: 'Listo', 3: 'Listo', 4: 'Listo', 5: 'Listo',
    6: 'Listo', 7: 'Listo', 8: 'Listo', 9: 'Listo', 10: 'Listo', 11: 'Listo'
  });

  // Demo Checklist state - saved in localStorage
  const [checklist, setChecklist] = useState<DemoChecklistItem[]>([
    { id: 'flujo-tecnico', label: 'Flujo del técnico en terreno', status: 'Listo', notes: 'Pantalla simple para el teléfono, sin paneles de administración.' },
    { id: 'flujo-supervisor', label: 'Flujo de revisión del supervisor', status: 'Listo', notes: 'Bandejas de aprobación y cierre, semáforos documentales y cierre de permisos de trabajo.' },
    { id: 'scheduler', label: 'Calendario y programación', status: 'Listo', notes: 'Calendario del equipo (mes, semana y día) con la lista de OTs por programar.' },
    { id: 'resource-planner', label: 'Carga de trabajo del equipo', status: 'Listo', notes: 'Detecta sobrecarga de horas (más de 12 h al día o 45 h a la semana) y muestra la ruta del día de cada técnico.' },
    { id: 'evidence-vault', label: 'Evidencias fotográficas', status: 'Listo', notes: 'Limpieza de inversores con fotos antes, durante y después, y fotos por clasificar.' },
    { id: 'ptw', label: 'PTW Center (Permisos de Trabajo)', status: 'Listo', notes: 'AST, bloqueo LOTO y firmas de apertura y cierre.' },
    { id: 'inventario', label: 'Inventario O&M', status: 'Listo', notes: 'Stock por planta sin valores negativos y conciliación mensual con Excel.' },
    { id: 'report-center', label: 'Cierre documental e informes', status: 'Listo', notes: 'Bandejas documentales, semáforos de cumplimiento e informe A4.' },
    { id: 'sharepoint-router', label: 'Respaldo en SharePoint (simulado)', status: 'Listo', notes: 'Carpetas ordenadas por planta y OT, con nombres de archivo estándar. Todavía no se sube nada a SharePoint.' },
    { id: 'casos-cantillana', label: 'Casos de Cantillana', status: 'Listo', notes: 'OT-26-29221 (PM anual) y OT-26-29222 (correctivo con repuestos) se mantienen coherentes.' }
  ]);

  // Load state from local storage on mount
  useEffect(() => {
    const savedChecklist = localStorage.getItem('orbi_demo_readiness_checklist');
    if (savedChecklist) {
      try {
        setChecklist(JSON.parse(savedChecklist));
      } catch (e) {
        console.error("Error al cargar checklist de demo", e);
      }
    }

    const savedStepStates = localStorage.getItem('orbi_walkthrough_step_states');
    if (savedStepStates) {
      try {
        setStepStates(JSON.parse(savedStepStates));
      } catch (e) {
        console.error("Error al cargar estados de pasos de walkthrough", e);
      }
    }
  }, []);

  const handleUpdateStatus = (id: string, newStatus: 'Listo' | 'Revisar' | 'No mostrar') => {
    const updated = checklist.map(item => item.id === id ? { ...item, status: newStatus } : item);
    setChecklist(updated);
    localStorage.setItem('orbi_demo_readiness_checklist', JSON.stringify(updated));
    if (onAddAuditLog) {
      onAddAuditLog(
        `Actualizó estado de demo para item: ${id} a ${newStatus}`,
        'Release Center',
        undefined,
        undefined,
        `Se configuró estado de preparación en: ${newStatus}`,
        'Baja'
      );
    }
  };

  const handleUpdateStepState = (stepId: number, newState: 'Listo' | 'Revisar' | 'Omitir') => {
    const updated = { ...stepStates, [stepId]: newState };
    setStepStates(updated);
    localStorage.setItem('orbi_walkthrough_step_states', JSON.stringify(updated));
    if (onAddAuditLog) {
      onAddAuditLog(
        `Actualizó estado de paso de walkthrough #${stepId} a ${newState}`,
        'Release Center',
        undefined,
        undefined,
        `Paso #${stepId} marcado como ${newState}`,
        'Baja'
      );
    }
  };

  // State for raw JSON preview
  const [showJsonSnapshot, setShowJsonSnapshot] = useState<boolean>(false);
  const [copyConfirmed, setCopyConfirmed] = useState<boolean>(false);
  const [mockNavAlert, setMockNavAlert] = useState<string | null>(null);

  // Find demo OTs state
  const getOtStatus = (codigo: string) => {
    const normalized = codigo.replace(/^OT-/i, '');
    const ot = ots.find(o => {
      const candidate = (o.codigo || '').replace(/^OT-/i, '');
      return o.codigo === codigo || candidate === normalized;
    });
    return ot ? ot.estado : 'Pendiente de inicialización';
  };

  // Generate dynamic snapshot payload
  const getSnapshotPayload = () => {
    return {
      producto: 'ORBI O&M Work Center',
      estado: 'En piloto',
      responsable: activeUserName,
      roleActive: userRole,
      timestamp: new Date().toISOString(),
      modulos: MODULOS.map(m => ({ nombre: m.nombre, estado: m.estado })),
      checklistDemo: checklist.reduce((acc, curr) => {
        acc[curr.id] = curr.status;
        return acc;
      }, {} as Record<string, string>),
      walkthroughStepsStates: stepStates,
      casosDemo: [
        { codigo: 'OT-26-29221', tipo: 'Preventiva', estadoActual: getOtStatus('26-29221') },
        { codigo: 'OT-26-29222', tipo: 'Correctiva', estadoActual: getOtStatus('OT-26-29222') }
      ],
      integraciones: {
        softwrench: 'Importación desde extracciones; sin conexión directa',
        sharepoint: 'Simulado: todavía no se sube nada a SharePoint',
        googleCalendar: 'No conectado',
        googleMaps: 'No conectado',
        pdf: 'Vista previa en pantalla'
      }
    };
  };

  const handleCopyJson = () => {
    const jsonStr = JSON.stringify(getSnapshotPayload(), null, 2);
    navigator.clipboard.writeText(jsonStr);
    setCopyConfirmed(true);
    setTimeout(() => setCopyConfirmed(false), 2000);
  };

  const handleCopySummary = () => {
    const text = isShortVersion ? `ORBI O&M Work Center — resumen de 30 segundos

Mensaje central: "El técnico ejecuta, el sistema organiza y el supervisor controla."

Objetivo: unir en un solo flujo la programación, la ejecución en terreno, el inventario por planta y el cierre documental.
Problema que resuelve: menos trabajo administrativo para el técnico y datos O&M en un solo lugar.
Casos clave: OT-26-29221 (PM anual de inversores, Cantillana) y OT-26-29222 (correctiva del inversor central C2, Cantillana, con consumo de repuestos).
Datos simulados: las carpetas de SharePoint son una simulación; todavía no se sube nada a SharePoint.` : `ORBI O&M Work Center — resumen ejecutivo

Mensaje central: "El técnico ejecuta, el sistema organiza y el supervisor controla."

Objetivo general:
Ordenar el ciclo completo de las órdenes de trabajo O&M, conectando planificación, ejecución en terreno, evidencias, permisos, inventario, informes y cierre documental.

Problemas que resuelve:
- Órdenes de trabajo dispersas
- Evidencias fotográficas desordenadas o perdidas
- Permisos de trabajo firmados fuera del flujo principal
- Inventario en planillas Excel
- Informes finales armados a mano
- Carpetas de SharePoint ordenadas a mano y a destiempo
- Técnicos sobrecargados con trabajo administrativo

Módulos:
1. Vista Terreno y Mi Agenda (técnicos)
2. OT Center (ciclo de vida de la OT)
3. Evidencias fotográficas (limpieza de inversores antes, durante y después)
4. Permisos de trabajo (AST, LOTO y firmas)
5. Inventario O&M (stock por planta y conciliación mensual)
6. Respaldo en SharePoint (carpetas ordenadas automáticamente)
7. Calendario y programación
8. Carga de trabajo del equipo y cuadrillas
9. Cierre documental e informes A4

Casos de referencia:
- Preventivo (OT-26-29221): PM anual de inversores, Planta Solar Cantillana (PMGD 9,5 MW), 39 inversores Sungrow SG250, sin repuestos.
- Correctivo (OT-26-29222): inversor central C2 de Cantillana, cambio de tarjeta de control o fusible de potencia, descuento de inventario, evidencias antes y después.

Beneficios:
- Técnico: interfaz simple en el teléfono, solo sus tareas y avisos claros de corrección.
- Supervisor: programación del equipo, control de carga, validación de evidencias, permisos e inventario, y cierre ordenado.
- Jefatura: trazabilidad de activos, evidencias que no se pierden e informes sin rehacer.

Lo que aún es simulado:
- Las carpetas de SharePoint son una simulación: todavía no se sube nada a SharePoint.
- Google Calendar y Google Maps no están conectados.
- El PDF se muestra como vista previa A4 en pantalla.`;

    navigator.clipboard.writeText(text);
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2000);
  };

  const handleResetData = async () => {
    if (await confirmar({ titulo: '¿Reiniciar los datos de este equipo?', mensaje: 'Se borra la copia guardada en este navegador y se recarga la aplicación.', accion: 'Reiniciar', peligro: true })) {
      if (onAddAuditLog) {
        onAddAuditLog('Restablecimiento completo de base de datos mock desde Release Center', 'Release Center', undefined, undefined, 'Acción ejecutada por Jefatura', 'Media');
      }
      setTimeout(() => {
        resetAllDatabases();
      }, 500);
    }
  };

  // 11 steps for executive walkthrough
  const walkthroughSteps: WalkthroughStep[] = [
    {
      id: 1,
      title: 'Problema Operacional Actual',
      duration: '1.5 min',
      roles: ['SUPERVISOR_TERRENO', 'JEFE_OM'],
      show: 'Comience la presentación explicando el dolor tradicional de las operaciones de O&M: planillas Excel de planificación desincronizadas, fotografías de terreno perdidas en chats de WhatsApp, permisos de trabajo (PTW) firmados en papel, repuestos ingresados manualmente a destiempo y reportes PDF confeccionados artesanalmente. Enfatice que el técnico gasta un tercio de su jornada redactando reportes en vez de realizar labores preventivas.',
      keyMessage: '«ORBI no busca ser otro SoftWrench ni rellenar dashboards de telemetría abstracta; busca simplificar y conectar la planificación de agenda, la ejecución técnica de terreno y el cierre documental de un solo click.»',
      tips: [
        'Explique que la pantalla está pensada para leerse de un vistazo.',
        'Explique que es un piloto en uso con técnicos y supervisores reales.',
        'No ingrese en configuraciones profundas de servidor, muestre la visión de negocio.'
      ],
      inTimeline: { short: true, standard: true, full: true }
    },
    {
      id: 2,
      title: 'Vista Técnico Simple (Terreno)',
      duration: '2.0 min',
      roles: ['TECNICO_OM'],
      show: 'Inicie sesión con un usuario técnico. Muestre "Mi Agenda" en el teléfono. Seleccione la orden PM Anual (OT-26-29221). Muestre la simplicidad del checklist técnico anual de inversores, la subida de fotos antes/durante/después (Modo Limpieza) y el registro del diagnóstico de ejecución.',
      keyMessage: '«El técnico en terreno solo ve lo que necesita para trabajar hoy. Se remueve toda complejidad administrativa o de catálogos globales para evitar errores.»',
      tips: [
        'Enfatice que la pantalla del técnico carece de menús corporativos complejos, barras laterales o importadores Excel.',
        'Muestre la carga de evidencias y cómo se validan en tiempo real los campos mínimos.'
      ],
      inTimeline: { short: true, standard: true, full: true }
    },
    {
      id: 3,
      title: 'Programación del supervisor',
      duration: '1.5 min',
      roles: ['SUPERVISOR_TERRENO', 'COORDINADOR_OM'],
      show: 'Inicie sesión como supervisor y abra Workspace. Muestre la vista del calendario en modo Mes, Semana y Día. Abra la lista de OTs por programar y asigne una OT pendiente a un técnico, fijando fecha, hora estimada y horas hombre. Muestre cómo los badges indican estado de Evidencias, PTW, SharePoint e Inventario en tiempo real.',
      keyMessage: '«El supervisor puede asignar y programar la carga del día con control completo de la trazabilidad documental de cada orden desde una misma pantalla.»',
      tips: [
        'Muestre la barra lateral de detalles de la OT en el calendario para ver cómo calcula el estado de evidencias y repuestos de manera reactiva.',
        'Explique que la asignación actualiza inmediatamente la agenda del técnico respectivo.'
      ],
      inTimeline: { short: true, standard: true, full: true }
    },
    {
      id: 4,
      title: 'Carga de trabajo del equipo',
      duration: '2.0 min',
      roles: ['SUPERVISOR_TERRENO', 'JEFE_OM'],
      show: 'Dentro de Scheduler, abra la vista de carga del equipo. Muestre las tarjetas de carga horaria de cada técnico, las cuadrillas configuradas por zona y planta, y el Detector de Conflictos Inteligente que reporta sobrecarga horaria (>12h/día, >45h/semana), colisiones horarias o permisos de trabajo sin responsable asignado.',
      keyMessage: '«La vista de carga previene el cansancio y la fatiga laboral en terreno detectando colisiones geográficas o exceso de horas semanales antes de enviar al equipo a planta.»',
      tips: [
        'Muestre las sugerencias de reasignación por zona.',
        'Haga click en "Ruta del Día" para mostrar la secuencia cronológica de tareas del técnico.'
      ],
      inTimeline: { short: false, standard: true, full: true }
    },
    {
      id: 5,
      title: 'Evidencias fotográficas',
      duration: '1.5 min',
      roles: ['SUPERVISOR_TERRENO', 'COORDINADOR_OM'],
      show: 'Abra la pestaña de evidencias en OT Center. Muestre el listado de paquetes de evidencias ordenados por planta, OT y activos (ej. Inversores Sungrow SG250). Muestre el Modo Limpieza de Inversores de la OT-26-29221, visualizando las secuencias cronológicas del mantenimiento preventivo. Demuestre la bandeja de clasificación para fotos cargadas externamente.',
      keyMessage: '«Las fotografías de terreno dejan de ser archivos sueltos en WhatsApp y pasan a ser un expediente estructurado auditable por el cliente final.»',
      tips: [
        'Enfatice el flujo de aprobación/rechazo: si el supervisor rechaza, el técnico recibe una alerta de corrección inmediata.'
      ],
      inTimeline: { short: true, standard: true, full: true }
    },
    {
      id: 6,
      title: 'Permisos de trabajo',
      duration: '1.5 min',
      roles: ['SUPERVISOR_TERRENO', 'TECNICO_OM'],
      show: 'Abra la pestaña de permisos de trabajo. Muestre los permisos de trabajo de alto riesgo activos e históricos. Revise el flujo de creación de un permiso AST y check LOTO (bloqueo de energía). Muestre las firmas digitales requeridas para la apertura del permiso y el cierre de faena.',
      keyMessage: '«Ninguna orden crítica en media o alta tensión puede transicionar a estado de cierre si no cuenta con un permiso de trabajo (PTW) debidamente firmado y registrado.»',
      tips: [
        'Explique cómo el sistema asocia de forma rígida el permiso de trabajo a la orden de mantenimiento correspondiente.'
      ],
      inTimeline: { short: false, standard: true, full: true }
    },
    {
      id: 7,
      title: 'Inventario O&M',
      duration: '1.5 min',
      roles: ['TECNICO_OM', 'SUPERVISOR_TERRENO'],
      show: 'Navegue al módulo "Inventario O&M". Explique que cada planta solar mantiene un stock físico estanco. Muestre el caso correctivo de Cantillana (OT-26-29222) donde se consume una tarjeta de control de inversor Sungrow SG250, restándose instantáneamente del inventario. Pruebe que el sistema bloquea valores negativos e impone una justificación escrita para ajustes.',
      keyMessage: '«El inventario de repuestos está geocercado por parque solar. Los técnicos consumen directamente de su OT y el sistema previene saldos negativos protegiendo la veracidad física.»',
      tips: [
        'Muestre la sección de "Reconciliación Mensual Excel" que analiza diferencias teóricas versus auditorías físicas sin borrar datos históricos.'
      ],
      inTimeline: { short: false, standard: true, full: true }
    },
    {
      id: 8,
      title: 'Cierre documental',
      duration: '2.0 min',
      roles: ['JEFE_OM', 'COORDINADOR_OM'],
      show: 'Abra el cierre documental. Muestre las 7 bandejas de seguimiento operativo. Revise los Semáforos Documentales en tiempo real (Checklist, Evidencias, PTW, Repuestos, SharePoint). Abra la OT-26-29221 ya finalizada en terreno, muestre el Preview A4 de entrega al cliente, y genere el paquete del informe.',
      keyMessage: '«El cierre documental elimina las horas de confección manual de informes. El sistema audita todos los entregables mínimos y genera el entregable en un click.»',
      tips: [
        'Haga especial énfasis en el botón "Devolver a Terreno". Al usarlo con un comentario de corrección, la OT vuelve instantáneamente a la agenda del técnico como pendiente.'
      ],
      inTimeline: { short: true, standard: true, full: true }
    },
    {
      id: 9,
      title: 'Respaldo en SharePoint',
      duration: '1.5 min',
      roles: ['SUPER_ADMIN_ORBI', 'JEFE_OM'],
      show: 'Abra la pestaña SharePoint en OT Center. Muestre las carpetas estructuradas por parque solar, año, mes y tipo de OT. Revise la carpeta "01 - Reportes OT" y muestre el dossier PDF generado de Cantillana, renombrado con la nomenclatura corporativa estandarizada.',
      keyMessage: '«Antes de conectar SharePoint, ORBI ya ordena, valida y renombra los archivos con la estructura de carpetas de la empresa.»',
      tips: [
        'Muestre cómo se evitan duplicados y mantiene tres estados claros: Pendiente, Preparado y Respaldado.'
      ],
      inTimeline: { short: false, standard: true, full: true }
    },
    {
      id: 10,
      title: 'Datos de prueba y seguridad',
      duration: '1.0 min',
      roles: ['SUPER_ADMIN_ORBI'],
      show: 'Vuelva a Preparación de Demo (esta vista). Explique qué partes son simuladas (SharePoint, calendario, mapas) y muestre la exportación del estado de la demo.',
      keyMessage: '«Lo que aún no está conectado se dice con claridad: hoy no se sube nada a SharePoint ni se usan mapas reales.»',
      tips: [
        'Muestre el botón "Reiniciar datos de demostración" y explique que con un solo click se puede restaurar el estado inicial para la siguiente reunión.'
      ],
      inTimeline: { short: false, standard: false, full: true }
    },
    {
      id: 11,
      title: 'Cierre Ejecutivo',
      duration: '1.0 min',
      roles: ['SUPERVISOR_TERRENO', 'JEFE_OM'],
      show: 'Concluya la presentación resumiendo el flujo de extremo a extremo: programación simple, ejecución en el teléfono sin burocracia para el técnico, revisión de evidencias, control de repuestos, y generación documental instantánea directa a SharePoint.',
      keyMessage: '«ORBI no es una base de datos estática; es un motor vivo que conecta terreno con jefatura para garantizar entregas documentales perfectas y libres de fricciones.»',
      tips: [
        'Pregunte a los asistentes qué les pareció la simplicidad de la aplicación.',
        'Mencione las Frases Clave de O&M si es oportuno.'
      ],
      inTimeline: { short: true, standard: true, full: true }
    }
  ];

  const isAuthorized = ['SUPER_ADMIN_ORBI', 'JEFE_OM', 'SUPERVISOR_TERRENO', 'COORDINADOR_OM'].includes(userRole);

  if (!isAuthorized) {
    return (
      <div className="mx-auto my-12 max-w-xl space-y-4 rounded-[var(--radius-card)] border border-line bg-surface p-8 text-center">
        <Lock className="mx-auto h-10 w-10 text-danger" aria-hidden="true" />
        <h1 className="text-lg font-semibold text-ink">Acceso restringido</h1>
        <p className="text-sm text-ink-muted">
          Esta sección es solo para administración, jefatura O&amp;M, supervisión y coordinación.
        </p>
      </div>
    );
  }

  const tarjeta = 'rounded-[var(--radius-card)] border border-line bg-surface p-5';
  const tituloSeccion = 'flex items-center gap-2 text-base font-semibold text-ink';
  const etiqueta = 'text-xs font-medium text-ink-muted';

  /** Quita códigos internos ("(7A)", "(Módulo 6)") de etiquetas guardadas antes en el equipo. */
  const limpiarEtiqueta = (l: string) => l.replace(/\s*\((?:Módulo\s*)?\d+[A-C]?\)/gi, '').replace(/^ORBI\s+/, '');

  const tonoModulo = (e: EstadoModulo): Tono => (e === 'En piloto' ? 'accent' : e === 'Disponible' ? 'ok' : 'warn');

  const casos = [
    {
      codigo: 'OT-26-29221',
      estado: getOtStatus('26-29221'),
      titulo: 'Planta Solar Cantillana · PM anual de inversores',
      texto: 'Mantenimiento anual de 39 inversores Sungrow SG250: checklist anual, limpieza con fotos antes, durante y después, y respaldo en las carpetas de SharePoint. Sin repuestos ni trabajos correctivos.',
      roles: 'Técnico O&M (ejecución) y luego Supervisor de terreno (revisión y OT completada).',
      nota: 'Se mantiene separado de los consumos correctivos.',
    },
    {
      codigo: 'OT-26-29222',
      estado: getOtStatus('OT-26-29222'),
      titulo: 'Planta Solar Cantillana · Correctiva del inversor central C2',
      texto: 'Cambio de tarjeta de control o fusible de potencia del inversor central C2. Muestra el descuento de inventario de Cantillana, el bloqueo de stock negativo y el historial de movimientos.',
      roles: 'Técnico O&M (consumo) y luego Supervisor de terreno (revisión).',
      nota: 'Consumo de repuesto con trazabilidad del stock de Cantillana.',
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        titulo="Preparación de Demo"
        migas={['Inicio', 'Preparación de Demo']}
        acciones={
          <>
            {onNavigate && (
              <Button id="btn-open-demohub" icon={<Award />} onClick={() => onNavigate('DemoHub')}>
                Presentación Ejecutiva
              </Button>
            )}
            <Button id="btn-export-snapshot" icon={<Share2 />} onClick={() => setShowJsonSnapshot(true)}>
              Exportar estado de la demo
            </Button>
            <Button id="btn-reset-demo" variant="danger" icon={<RefreshCw />} onClick={handleResetData}>
              Reiniciar datos de demostración
            </Button>
          </>
        }
      >
        <p className="mb-4 max-w-3xl text-sm text-ink-muted text-pretty">
          Revisa el estado de cada módulo antes de presentar y usa la guía paso a paso para reuniones con gerencia de 7 a 18 minutos.
        </p>
        <Tabs<'control' | 'walkthrough' | 'summary'>
          ariaLabel="Secciones de preparación"
          idPrefix="demo"
          value={activeTab}
          onChange={setActiveTab}
          tabs={[
            { id: 'control', label: 'Estado y preparación', icon: <Layers /> },
            { id: 'walkthrough', label: 'Guía de presentación', icon: <Play /> },
            { id: 'summary', label: 'Resumen ejecutivo', icon: <FileText /> },
          ]}
        />
      </PageHeader>

      <div role="tabpanel" id={panelId('demo', activeTab)} aria-labelledby={tabId('demo', activeTab)} className="space-y-8">

      {/* Estado y preparación */}
      {activeTab === 'control' && (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <section aria-labelledby="dr-modulos" className={`${tarjeta} space-y-4 lg:col-span-2`}>
              <h2 id="dr-modulos" className={tituloSeccion}>
                <Info className="h-4 w-4 text-accent" aria-hidden="true" /> Estado de los módulos
              </h2>
              <ul className="divide-y divide-line">
                {MODULOS.map(m => (
                  <li key={m.nombre} className="flex flex-wrap items-start justify-between gap-2 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink">{m.nombre}</p>
                      <p className="text-sm text-ink-muted">{m.descripcion}</p>
                    </div>
                    <Badge tono={tonoModulo(m.estado)} punto>{m.estado}</Badge>
                  </li>
                ))}
              </ul>
            </section>

            <section aria-labelledby="dr-simulado" className={`${tarjeta} space-y-4`}>
              <h2 id="dr-simulado" className={tituloSeccion}>
                <ShieldAlert className="h-4 w-4 text-warn" aria-hidden="true" /> Lo que aún no está conectado
              </h2>
              <ul className="space-y-3 text-sm">
                <li>
                  <p className="font-medium text-ink">SharePoint</p>
                  <p className="text-ink-muted">Las carpetas de SharePoint son una simulación: todavía no se sube nada a SharePoint.</p>
                </li>
                <li>
                  <p className="font-medium text-ink">SoftWrench</p>
                  <p className="text-ink-muted">Las OTs se traen desde extracciones; no hay conexión directa.</p>
                </li>
                <li>
                  <p className="font-medium text-ink">Google Calendar y Maps</p>
                  <p className="text-ink-muted">No están conectados; la agenda y las rutas se calculan dentro de ORBI.</p>
                </li>
                <li>
                  <p className="font-medium text-ink">PDF</p>
                  <p className="text-ink-muted">Se muestra como vista previa A4 en pantalla.</p>
                </li>
              </ul>
            </section>
          </div>

          <section aria-labelledby="dr-check" className={`${tarjeta} space-y-4`}>
            <div>
              <h2 id="dr-check" className={tituloSeccion}>
                <CheckCircle className="h-4 w-4 text-accent" aria-hidden="true" /> Lista de preparación
              </h2>
              <p className="mt-0.5 max-w-3xl text-sm text-ink-muted">
                Marca cada parte según si la mostrarás. Queda guardado en este equipo.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {checklist.map((item) => (
                <div key={item.id} className="flex flex-col justify-between gap-3 rounded-[var(--radius-control)] border border-line bg-surface-raised p-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <span className="text-sm font-semibold text-ink">{limpiarEtiqueta(item.label)}</span>
                      <Segmentado<'Listo' | 'Revisar' | 'No mostrar'>
                        etiquetaGrupo={`Estado de ${limpiarEtiqueta(item.label)}`}
                        valor={item.status}
                        onCambio={v => handleUpdateStatus(item.id, v)}
                        opciones={[
                          { v: 'Listo', texto: 'Listo', tono: 'ok' },
                          { v: 'Revisar', texto: 'Revisar', tono: 'warn' },
                          { v: 'No mostrar', texto: 'Omitir', tono: 'neutral' },
                        ]}
                      />
                    </div>
                    <p className="text-sm text-ink-muted">{item.notes}</p>
                  </div>
                  <div className="border-t border-line pt-2">
                    {item.status === 'Listo' && <Badge tono="ok" punto>Lista para mostrar</Badge>}
                    {item.status === 'Revisar' && <Badge tono="warn" punto>Revisar antes de presentar</Badge>}
                    {item.status === 'No mostrar' && <Badge punto>No se mostrará</Badge>}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section aria-labelledby="dr-casos" className={`${tarjeta} space-y-4`}>
            <div>
              <h2 id="dr-casos" className={tituloSeccion}>
                <BookOpen className="h-4 w-4 text-accent" aria-hidden="true" /> Casos de demostración
              </h2>
              <p className="mt-0.5 text-sm text-ink-muted">
                El estado se actualiza solo cuando cambia la OT en OT Center.
              </p>
            </div>

            <div className="space-y-4">
              {casos.map(c => (
                <div key={c.codigo} className="space-y-3 rounded-[var(--radius-control)] border border-line bg-surface-raised p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-ink">{c.codigo}</span>
                      <span className="text-sm font-medium text-ink">{c.titulo}</span>
                    </div>
                    <span className="flex items-center gap-2 text-xs text-ink-muted">
                      Estado actual <Badge tono="info">{c.estado}</Badge>
                    </span>
                  </div>
                  <p className="text-sm text-ink-muted">{c.texto}</p>
                  <div className="grid grid-cols-1 gap-3 border-t border-line pt-3 text-sm sm:grid-cols-2">
                    <p><span className="text-ink-muted">Roles sugeridos: </span><span className="text-ink">{c.roles}</span></p>
                    <p><span className="text-ink-muted">Nota: </span><span className="text-ink">{c.nota}</span></p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      {/* Guía de presentación */}
      {activeTab === 'walkthrough' && (
        <>
          <section aria-labelledby="dr-duracion" className={`${tarjeta} space-y-4`}>
            <div className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
              <div>
                <h2 id="dr-duracion" className={tituloSeccion}>
                  <Clock className="h-4 w-4 text-accent" aria-hidden="true" /> Duración de la presentación
                </h2>
                <p className="mt-0.5 text-sm text-ink-muted">
                  Los pasos recomendados cambian según el tiempo de la reunión.
                </p>
              </div>
              <Segmentado<'short' | 'standard' | 'full'>
                etiquetaGrupo="Duración de la presentación"
                valor={demoTimeline}
                onCambio={setDemoTimeline}
                opciones={[
                  { v: 'short', texto: '7 min (corta)', tono: 'neutral' },
                  { v: 'standard', texto: '12 min (estándar)', tono: 'neutral' },
                  { v: 'full', texto: '18 min (completa)', tono: 'neutral' },
                ]}
              />
            </div>

            <div className="flex items-start gap-2.5 rounded-[var(--radius-control)] border border-line bg-surface-raised p-3.5 text-sm text-ink-muted">
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <p>
                {demoTimeline === 'short' && (
                  <><strong className="text-ink">Corta (7 minutos):</strong> para decisión ejecutiva. Se omiten permisos de trabajo e inventario. Pasos prioritarios: 1 (contexto), 2 (técnico), 3 (programación), 5 (evidencias), 8 (cierre documental) y 11 (cierre).</>
                )}
                {demoTimeline === 'standard' && (
                  <><strong className="text-ink">Estándar (12 minutos):</strong> para jefes de área y coordinación. Muestra el ciclo completo, incluida la carga del equipo, el stock y el cierre documental. Se resume la parte de datos de prueba.</>
                )}
                {demoTimeline === 'full' && (
                  <><strong className="text-ink">Completa (18 minutos):</strong> para equipos técnicos y auditoría O&amp;M. Se revisan los 11 pasos en orden, incluido el respaldo en SharePoint y el reinicio de datos.</>
                )}
              </p>
            </div>
          </section>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <nav aria-label="Pasos de la guía" className={`${tarjeta} max-h-[640px] space-y-2 overflow-y-auto p-4 custom-scrollbar`}>
              <p className={`${etiqueta} border-b border-line px-1 pb-2`}>Elige un paso para ver la guía</p>
              <ol className="space-y-1.5 pt-1">
                {walkthroughSteps.map((step) => {
                  const isHighlighted =
                    demoTimeline === 'full' ||
                    (demoTimeline === 'short' && step.inTimeline.short) ||
                    (demoTimeline === 'standard' && step.inTimeline.standard);
                  const stepState = stepStates[step.id] || 'Listo';
                  const activo = activeStep === step.id;

                  return (
                    <li key={step.id}>
                      <button
                        type="button"
                        aria-current={activo ? 'step' : undefined}
                        onClick={() => setActiveStep(step.id)}
                        className={`flex w-full items-start gap-3 rounded-[var(--radius-control)] border p-2.5 text-left transition-colors ${
                          activo ? 'border-accent/40 bg-accent/10' : isHighlighted ? 'border-line bg-surface hover:bg-surface-raised' : 'border-transparent bg-surface opacity-70 hover:opacity-100'
                        }`}
                      >
                        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
                          activo ? 'bg-accent-strong text-slate-950' : 'border border-line bg-surface-raised text-ink-muted'
                        }`}>
                          {step.id}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-1">
                            <span className="truncate text-sm font-medium text-ink">{step.title}</span>
                            <span className="shrink-0 text-xs text-ink-muted">{step.duration}</span>
                          </span>
                          <span className="mt-1 flex items-center justify-between text-xs">
                            <span className="text-ink-muted">{NOMBRE_ROL[step.roles[0]] || step.roles[0]}</span>
                            <span className={stepState === 'Listo' ? 'text-ok' : stepState === 'Revisar' ? 'text-warn' : 'text-ink-subtle'}>
                              {stepState === 'Listo' ? 'Listo' : stepState === 'Revisar' ? 'Revisar' : 'Omitido'}
                            </span>
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </nav>

            {(() => {
              const step = walkthroughSteps.find(s => s.id === activeStep);
              if (!step) return null;

              const stepState = stepStates[step.id] || 'Listo';
              const isRecommended =
                (demoTimeline === 'short' && step.inTimeline.short) ||
                (demoTimeline === 'standard' && step.inTimeline.standard) ||
                demoTimeline === 'full';

              return (
                <section aria-labelledby="dr-paso" className={`${tarjeta} flex flex-col justify-between space-y-6 lg:col-span-2`}>
                  <div className="space-y-3 border-b border-line pb-4">
                    <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent-strong text-sm font-semibold text-slate-950 tabular-nums">
                          {step.id}
                        </span>
                        <h2 id="dr-paso" className="text-lg font-semibold text-ink">{step.title}</h2>
                      </div>
                      <Segmentado<'Listo' | 'Revisar' | 'Omitir'>
                        etiquetaGrupo={`Estado del paso ${step.id}`}
                        valor={stepState}
                        onCambio={v => handleUpdateStepState(step.id, v)}
                        opciones={[
                          { v: 'Listo', texto: 'Listo', tono: 'ok' },
                          { v: 'Revisar', texto: 'Revisar', tono: 'warn' },
                          { v: 'Omitir', texto: 'Omitir', tono: 'neutral' },
                        ]}
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-ink-muted">
                      <span className="flex items-center gap-1.5">
                        <Clock className="h-4 w-4" aria-hidden="true" /> Duración sugerida: <strong className="text-ink">{step.duration}</strong>
                      </span>
                      <span className="flex items-center gap-1.5">
                        <User className="h-4 w-4" aria-hidden="true" /> Roles: <strong className="text-ink">{step.roles.map(r => NOMBRE_ROL[r] || r).join(', ')}</strong>
                      </span>
                      {isRecommended ? <Badge tono="ok">Recomendado en esta duración</Badge> : <Badge>Se puede omitir o resumir</Badge>}
                    </div>
                  </div>

                  <div className="flex-1 space-y-5">
                    <div className="space-y-1.5">
                      <p className={etiqueta}>Qué mostrar</p>
                      <p className="text-sm text-ink">{step.show}</p>
                    </div>

                    <blockquote className="rounded-r-[var(--radius-control)] border-l-4 border-accent bg-accent/5 p-4">
                      <p className="text-xs font-medium text-accent">Frase clave</p>
                      <p className="mt-1 text-sm text-ink">{step.keyMessage}</p>
                    </blockquote>

                    <div className="space-y-2">
                      <p className={etiqueta}>Consejos para este paso</p>
                      <ul className="space-y-1.5">
                        {step.tips.map((tip, idx) => (
                          <li key={idx} className="flex items-start gap-2 text-sm text-ink">
                            <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                            <span>{tip}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="space-y-3 border-t border-line pt-4">
                    {mockNavAlert && (
                      <div role="status" className="flex items-start justify-between gap-3 rounded-[var(--radius-control)] border border-info/30 bg-info/10 p-3 text-sm text-ink">
                        <p>{mockNavAlert}</p>
                        <Button variant="ghost" size="sm" aria-label="Cerrar aviso" onClick={() => setMockNavAlert(null)}>
                          <X className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </div>
                    )}
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<ExternalLink />}
                        onClick={() => {
                          const viewsMap: Record<number, string> = {
                            1: 'Inicio',
                            2: 'Vista Terreno',
                            3: 'Workspace',
                            4: 'Workspace',
                            5: 'OT Center (evidencias)',
                            6: 'OT Center (permisos de trabajo)',
                            7: 'Repuestos y Herramientas',
                            8: 'OT Center (cierre documental)',
                            9: 'OT Center (SharePoint)',
                            10: 'Preparación de Demo',
                            11: 'Preparación de Demo'
                          };
                          const vName = viewsMap[step.id] || 'Inicio';
                          setMockNavAlert(`Con un usuario ${step.roles.map(r => NOMBRE_ROL[r] || r).join(' o ')}, abre "${vName}" en el menú lateral para mostrar este paso.`);
                        }}
                      >
                        Dónde mostrarlo
                      </Button>
                      <Button
                        size="sm"
                        disabled={step.id === 1}
                        onClick={() => { setMockNavAlert(null); setActiveStep(prev => prev - 1); }}
                      >
                        Anterior
                      </Button>
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={step.id === 11}
                        onClick={() => { setMockNavAlert(null); setActiveStep(prev => prev + 1); }}
                      >
                        Siguiente paso
                      </Button>
                    </div>
                  </div>
                </section>
              );
            })()}
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            <section aria-labelledby="dr-consejos" className={`${tarjeta} space-y-4`}>
              <h2 id="dr-consejos" className={tituloSeccion}>
                <Lightbulb className="h-4 w-4 text-accent" aria-hidden="true" /> Consejos para presentar
              </h2>
              <ul className="space-y-3 text-sm text-ink-muted">
                {[
                  ['No se detenga en la configuración', 'quienes dirigen O&M quieren ver flujos rápidos y poca burocracia para el técnico.'],
                  ['Separe los roles', 'no muestre pantallas de administración mientras explica el trabajo en terreno.'],
                  ['Diga qué es simulado', 'aclare al inicio que SharePoint todavía no está conectado.'],
                  ['Muestre el problema primero', 'parta por el desorden de planillas Excel para que la solución se entienda mejor.'],
                ].map(([t, d]) => (
                  <li key={t} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-ok" aria-hidden="true" />
                    <p><strong className="text-ink">{t}:</strong> {d}</p>
                  </li>
                ))}
              </ul>
            </section>

            <section aria-labelledby="dr-frases" className={`${tarjeta} space-y-4`}>
              <h2 id="dr-frases" className={tituloSeccion}>
                <MessageSquare className="h-4 w-4 text-accent" aria-hidden="true" /> Frases clave
              </h2>
              <div className="space-y-3">
                {[
                  'ORBI no reemplaza la operación; la ordena antes de que los informes lleguen al cliente final.',
                  'El técnico ejecuta, el sistema organiza. Quitamos la burocracia del teléfono del técnico.',
                  'Cada evidencia fotográfica queda ligada a una OT, a un activo y a una aprobación.',
                ].map(f => (
                  <p key={f} className="rounded-[var(--radius-control)] border border-line bg-surface-raised p-3 text-sm text-ink">«{f}»</p>
                ))}
              </div>
            </section>

            <section aria-labelledby="dr-faq" className={`${tarjeta} space-y-4`}>
              <h2 id="dr-faq" className={tituloSeccion}>
                <HelpCircle className="h-4 w-4 text-accent" aria-hidden="true" /> Preguntas frecuentes
              </h2>
              <dl className="space-y-3 text-sm">
                <div className="space-y-1">
                  <dt className="font-medium text-ink">¿Se conecta a SoftWrench?</dt>
                  <dd className="text-ink-muted">Todavía no hay conexión directa. Las OTs de SoftWrench se importan desde extracciones para trabajar en paralelo.</dd>
                </div>
                <div className="space-y-1 border-t border-line pt-3">
                  <dt className="font-medium text-ink">¿Se conecta a SharePoint?</dt>
                  <dd className="text-ink-muted">Todavía no. ORBI ya ordena y nombra las carpetas; la subida real se habilitará después.</dd>
                </div>
                <div className="space-y-1 border-t border-line pt-3">
                  <dt className="font-medium text-ink">¿El técnico ve este panel?</dt>
                  <dd className="text-ink-muted">No. El técnico solo ve su agenda y sus OTs. Este panel es para supervisión y jefatura.</dd>
                </div>
              </dl>
            </section>
          </div>
        </>
      )}

      {/* Resumen ejecutivo */}
      {activeTab === 'summary' && (
        <>
          <section aria-labelledby="dr-resumen" className={`${tarjeta} flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center`}>
            <div>
              <h2 id="dr-resumen" className={tituloSeccion}>
                <FileText className="h-4 w-4 text-accent" aria-hidden="true" /> Resumen ejecutivo
              </h2>
              <p className="mt-0.5 text-sm text-ink-muted">Para presentaciones de menos de 2 minutos a gerencia y directorio.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" icon={<Eye />} aria-pressed={isShortVersion} onClick={() => setIsShortVersion(!isShortVersion)}>
                {isShortVersion ? 'Ver versión completa' : 'Ver versión de 30 segundos'}
              </Button>
              <Button size="sm" variant="primary" icon={copiedSummary ? <Check /> : <Share2 />} onClick={handleCopySummary}>
                {copiedSummary ? 'Copiado' : 'Copiar resumen'}
              </Button>
            </div>
          </section>

          {isShortVersion ? (
            <section aria-label="Versión de 30 segundos" className={`${tarjeta} space-y-6 p-8`}>
              <div className="space-y-1">
                <p className={etiqueta}>Versión de 30 segundos</p>
                <h3 className="font-display text-xl font-semibold text-ink">ORBI O&amp;M Work Center: el ciclo O&amp;M de punta a punta</h3>
              </div>

              <blockquote className="rounded-r-[var(--radius-control)] border-l-4 border-accent bg-accent/5 p-4">
                <p className="text-base text-ink">
                  «El técnico ejecuta sin burocracia, el sistema ordena los respaldos y el supervisor controla todo el flujo documental con semáforos al día.»
                </p>
              </blockquote>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {[
                  { t: 'El problema', d: 'Planillas Excel desordenadas, fotos perdidas en chats de WhatsApp, permisos de trabajo en papel y horas redactando informes a mano.' },
                  { t: 'La solución', d: 'Un clic para armar el paquete del informe (checklist, firmas, AST y repuestos) y ordenarlo en las carpetas de SharePoint.' },
                  { t: 'Casos de referencia', d: null },
                ].map(b => (
                  <div key={b.t} className="space-y-1 rounded-[var(--radius-control)] border border-line bg-surface-raised p-4">
                    <p className="text-xs font-medium text-accent">{b.t}</p>
                    {b.d ? (
                      <p className="text-sm text-ink">{b.d}</p>
                    ) : (
                      <p className="text-sm text-ink">
                        <span className="font-mono font-semibold">OT-26-29221</span> (PM anual de inversores Sungrow) y <span className="font-mono font-semibold">OT-26-29222</span> (correctiva del inversor central C2 de Cantillana con consumo de repuestos).
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          ) : (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              <section aria-labelledby="dr-obj" className={`${tarjeta} flex flex-col justify-between gap-4`}>
                <div className="space-y-3">
                  <h3 id="dr-obj" className={tituloSeccion}>
                    <Info className="h-4 w-4 text-accent" aria-hidden="true" /> Objetivo general
                  </h3>
                  <p className="text-sm text-ink">
                    ORBI ordena el ciclo completo de las órdenes de trabajo O&amp;M: planificación, ejecución en terreno, evidencias, permisos, inventario, informes y cierre documental.
                  </p>
                </div>
                <div className="space-y-1 rounded-[var(--radius-control)] border border-line bg-surface-raised p-4">
                  <p className={etiqueta}>Mensaje principal</p>
                  <p className="text-sm font-semibold text-ink">«El técnico ejecuta, el sistema organiza y el supervisor controla.»</p>
                </div>
              </section>

              <section aria-labelledby="dr-dolores" className={`${tarjeta} space-y-3`}>
                <h3 id="dr-dolores" className={tituloSeccion}>
                  <AlertTriangle className="h-4 w-4 text-warn" aria-hidden="true" /> Problemas que resuelve
                </h3>
                <ul className="space-y-2 text-sm text-ink">
                  {[
                    'OTs desincronizadas en varios sistemas.',
                    'Evidencias fotográficas desordenadas o perdidas en WhatsApp.',
                    'Permisos de trabajo firmados fuera del flujo de la OT.',
                    'Inventario de planta en planillas Excel desactualizadas.',
                    'Informes de terreno armados a mano, que quitan tiempo técnico.',
                  ].map(t => (
                    <li key={t} className="flex items-start gap-2">
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
                      <span>{t}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <section aria-labelledby="dr-incluidos" className={`${tarjeta} space-y-3`}>
                <h3 id="dr-incluidos" className={tituloSeccion}>
                  <Layers className="h-4 w-4 text-accent" aria-hidden="true" /> Módulos incluidos
                </h3>
                <ul className="grid grid-cols-1 gap-2 text-sm text-ink sm:grid-cols-2">
                  {MODULOS.map(m => (
                    <li key={m.nombre} className="flex items-center gap-1.5">
                      <CheckCircle className="h-4 w-4 shrink-0 text-ok" aria-hidden="true" /> {m.nombre}
                    </li>
                  ))}
                </ul>
              </section>

              <section aria-labelledby="dr-casos-res" className={`${tarjeta} space-y-4 lg:col-span-2`}>
                <h3 id="dr-casos-res" className={tituloSeccion}>
                  <BookOpen className="h-4 w-4 text-accent" aria-hidden="true" /> Casos de referencia
                </h3>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="space-y-2 rounded-[var(--radius-control)] border border-line bg-surface-raised p-4">
                    <Badge tono="info">Preventivo · <span className="font-mono">OT-26-29221</span></Badge>
                    <h4 className="text-sm font-semibold text-ink">PM anual de inversores — Cantillana</h4>
                    <p className="text-sm text-ink-muted">
                      Mantenimiento de 39 inversores Sungrow SG250: checklist de inspección, fotos antes, durante y después de la limpieza, y respaldo sin repuestos correctivos.
                    </p>
                  </div>
                  <div className="space-y-2 rounded-[var(--radius-control)] border border-line bg-surface-raised p-4">
                    <Badge tono="danger">Correctivo · <span className="font-mono">OT-26-29222</span></Badge>
                    <h4 className="text-sm font-semibold text-ink">Correctiva del inversor central C2</h4>
                    <p className="text-sm text-ink-muted">
                      Reemplazo de tarjeta de control o fusible de potencia: consumo de inventario de la planta, bloqueo de saldos negativos e historial de movimientos.
                    </p>
                  </div>
                </div>
              </section>

              <section aria-labelledby="dr-beneficios" className={`${tarjeta} space-y-3`}>
                <h3 id="dr-beneficios" className={tituloSeccion}>
                  <TrendingUp className="h-4 w-4 text-accent" aria-hidden="true" /> Beneficios por rol
                </h3>
                <dl className="space-y-3 text-sm">
                  <div>
                    <dt className="font-medium text-ink">Técnico en terreno</dt>
                    <dd className="text-ink-muted">Vista simple, solo su agenda del día, carga rápida de evidencias y comentarios claros si la OT vuelve para corrección.</dd>
                  </div>
                  <div className="border-t border-line pt-3">
                    <dt className="font-medium text-ink">Supervisor</dt>
                    <dd className="text-ink-muted">Programación con la lista de OTs por agendar, carga del equipo y cuadrillas, y control de permisos, inventario y evidencias.</dd>
                  </div>
                  <div className="border-t border-line pt-3">
                    <dt className="font-medium text-ink">Jefatura O&amp;M</dt>
                    <dd className="text-ink-muted">Informes revisados y ordenados para SharePoint, sin rehacer documentos para el cliente final.</dd>
                  </div>
                </dl>
              </section>

              <section aria-labelledby="dr-limites" className={`${tarjeta} space-y-4 lg:col-span-3`}>
                <h3 id="dr-limites" className={tituloSeccion}>
                  <ShieldAlert className="h-4 w-4 text-warn" aria-hidden="true" /> Lo que aún es simulado
                </h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4">
                  {[
                    { t: 'SoftWrench', d: 'Las OTs se importan desde extracciones; no hay conexión directa.' },
                    { t: 'SharePoint', d: 'Las carpetas de SharePoint son una simulación: todavía no se sube nada a SharePoint.' },
                    { t: 'Google Calendar y Maps', d: 'No están conectados; no se transmiten ubicaciones GPS.' },
                    { t: 'PDF y Excel', d: 'Los PDF se ven como vista previa A4 en pantalla.' },
                  ].map(b => (
                    <div key={b.t} className="rounded-[var(--radius-control)] border border-line bg-surface-raised p-3">
                      <p className="text-sm font-medium text-ink">{b.t}</p>
                      <p className="mt-1 text-sm text-ink-muted">{b.d}</p>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}
        </>
      )}
      </div>

      {/* Exportar estado de la demo */}
      {showJsonSnapshot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div role="dialog" aria-modal="true" aria-labelledby="dr-export-titulo" className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-[var(--radius-card)] border border-line bg-surface p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-line pb-3">
              <h2 id="dr-export-titulo" className="text-base font-semibold text-ink">Estado de la demo (JSON)</h2>
              <Button variant="ghost" size="sm" aria-label="Cerrar" onClick={() => setShowJsonSnapshot(false)}>
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>

            <div className="my-4 flex-1 overflow-y-auto rounded-[var(--radius-control)] border border-line bg-surface-raised p-4 custom-scrollbar">
              <pre className="whitespace-pre-wrap font-mono text-xs leading-normal text-ink">
                {JSON.stringify(getSnapshotPayload(), null, 2)}
              </pre>
            </div>

            <div className="flex justify-end gap-3 border-t border-line pt-3">
              <Button onClick={() => setShowJsonSnapshot(false)}>Cerrar</Button>
              <Button variant="primary" icon={copyConfirmed ? <Check /> : <Share2 />} onClick={handleCopyJson}>
                {copyConfirmed ? 'Copiado' : 'Copiar al portapapeles'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
