/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { confirmar } from './Dialogo';
import {
  Cpu,
  Play,
  RefreshCw,
  FileText,
  Share2,
  ExternalLink,
  MessageSquare,
  Calendar,
  Sun,
  Users,
  Truck,
  ShieldAlert,
  ChevronRight,
  Compass,
  Map,
  ClipboardList,
  Check,
  Info
} from 'lucide-react';
import { notify } from './Toaster';
import PageHeader from './ui/PageHeader';
import Button from './ui/Button';
import { Badge } from './ui/StatusBadge';
import { resetAllDatabases } from '../data/db';

interface ExecutiveDemoHubProps {
  onNavigate: (view: string, filters?: any) => void;
  userRole: string;
  activeUserName: string;
  onAddAuditLog?: (
    accion: string,
    modulo: string,
    otCode?: string,
    plantaName?: string,
    comentario?: string,
    criticidad?: 'Baja' | 'Media' | 'Alta' | 'Crítica'
  ) => void;
}

interface EcosystemModule {
  id: string;
  name: string;
  /** Estado en lenguaje de negocio. */
  estado: 'En piloto' | 'Disponible';
  responsibility: string;
  icon: React.ElementType;
  viewId?: string;
  details?: string;
}

interface DemoRoute {
  id: '7m' | '12m' | '20m';
  name: string;
  duration: string;
  focus: string;
  sequence: string[];
  steps: {
    stepNum: number;
    title: string;
    duration: string;
    moduleName: string;
    viewId?: string;
    objective: string;
    phrase: string;
  }[];
}

export default function ExecutiveDemoHub({
  onNavigate,
  userRole,
  activeUserName,
  onAddAuditLog
}: ExecutiveDemoHubProps) {
  const isAuthorized = ['SUPER_ADMIN_ORBI', 'JEFE_OM', 'SUPERVISOR_TERRENO', 'COORDINADOR_OM'].includes(userRole);

  if (!isAuthorized) {
    return (
      <div className="mx-auto my-12 max-w-lg space-y-4 rounded-[var(--radius-card)] border border-line bg-surface p-8 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-danger" aria-hidden="true" />
        <h1 className="text-lg font-semibold text-ink">Acceso restringido</h1>
        <p className="text-sm text-ink-muted">
          La Presentación Ejecutiva está reservada para jefatura, supervisión, coordinación y administración O&amp;M.
        </p>
        <Button onClick={() => onNavigate('Home')}>Volver al inicio</Button>
      </div>
    );
  }

  const [selectedRoute, setSelectedRoute] = useState<'7m' | '12m' | '20m'>('12m');
  const [copiedSummary, setCopiedSummary] = useState<boolean>(false);
  const [copiedScript, setCopiedScript] = useState<boolean>(false);
  const [activeTimelineStep, setActiveTimelineStep] = useState<number>(0);

  // Load selected route from localStorage if available
  useEffect(() => {
    const savedRoute = localStorage.getItem('orbi_selected_demo_route');
    if (savedRoute && ['7m', '12m', '20m'].includes(savedRoute)) {
      setSelectedRoute(savedRoute as '7m' | '12m' | '20m');
    }
  }, []);

  const handleSelectRoute = (routeId: '7m' | '12m' | '20m') => {
    setSelectedRoute(routeId);
    setActiveTimelineStep(0);
    localStorage.setItem('orbi_selected_demo_route', routeId);
  };

  const showFeedback = (msg: string) => {
    notify(msg);
  };

  const handleCopySummary = () => {
    const text = `ORBI O&M Work Center es una suite unificada para la gestión integral de operaciones O&M solares:
- ORBI Workspace: Organiza la planificación, asignación de cuadrillas y control de colisiones horarias (el cuándo, dónde y quién).
- ORBI OT Center: Ejecuta órdenes de trabajo con control estricto de evidencias (Modo Limpieza Inversores), PTW y repuestos de planta (el qué, cómo y cierre).
- ORBI Insight Center: Consolida los datos en una consola ejecutiva para medir SLAs, rankings de plantas y matriz de horas.
- ORBI Insight Report Pack: Convierte los registros en dossiers de formato físico A4 en PDF listos para entrega corporativa.
Las carpetas de SharePoint son una simulación: todavía no se sube nada a SharePoint.`;
    navigator.clipboard.writeText(text);
    setCopiedSummary(true);
    showFeedback("¡Resumen ejecutivo copiado al portapapeles!");
    setTimeout(() => setCopiedSummary(false), 2000);
  };

  const handleResetData = async () => {
    if (await confirmar({ titulo: '¿Reiniciar los datos de este equipo?', mensaje: 'Se borra la copia guardada en este navegador. No lo uses con datos reales del piloto.', accion: 'Reiniciar', peligro: true })) {
      if (onAddAuditLog) {
        onAddAuditLog(
          'Restablecimiento completo de base de datos mock desde Demo Hub',
          'Demo Hub',
          undefined,
          undefined,
          'Acción ejecutada por Jefatura',
          'Media'
        );
      }
      setTimeout(() => {
        resetAllDatabases();
      }, 500);
    }
  };

  // Ecosistema Modules Data
  const modulesList: EcosystemModule[] = [
    {
      id: 'home',
      name: 'Inicio',
      estado: 'Disponible',
      responsibility: 'Pantalla de inicio con los indicadores del día: OTs, recursos, repuestos y alertas.',
      icon: Cpu,
      viewId: 'Home'
    },
    {
      id: 'otcenter',
      name: 'ORBI OT Center',
      estado: 'En piloto',
      responsibility: 'Ciclo completo de las OTs: aprobación, ejecución en terreno, evidencias, permisos de trabajo y cierre.',
      icon: FileText,
      viewId: 'OTs'
    },
    {
      id: 'workspace',
      name: 'ORBI Workspace',
      estado: 'En piloto',
      responsibility: 'Calendario del equipo, OTs por programar, carga de trabajo por técnico y control de choques de horario.',
      icon: Calendar,
      viewId: 'Workspace'
    },
    {
      id: 'insight',
      name: 'ORBI Insight Center',
      estado: 'Disponible',
      responsibility: 'Indicadores ejecutivos: horas por técnico, ranking de plantas y cumplimiento por cliente O&M.',
      icon: Compass,
      viewId: 'BI'
    },
    {
      id: 'reportpack',
      name: 'ORBI Insight Report Pack',
      estado: 'Disponible',
      responsibility: 'Informes PDF en formato A4 para gerencia y clientes, con nota sobre la calidad del dato de HH.',
      icon: FileText,
      viewId: 'BI' // Sourced as a tab inside Insight Center
    },
    {
      id: 'matrizplantas',
      name: 'Matriz de Plantas / Plantas FV',
      estado: 'Disponible',
      responsibility: 'Catastro tradicional de activos fotovoltaicos, criticidad, potencia MWp, asignación de responsables y enlace documental.',
      icon: Sun,
      viewId: 'Plantas'
    },
    {
      id: 'organigrama',
      name: 'Organigrama O&M',
      estado: 'Disponible',
      responsibility: 'Estructura jerárquica de recursos (76 colaboradores, 9 áreas, 4 niveles), zonificación de cuadrillas, roles de terreno y asignaciones de plantas/flota.',
      icon: Users,
      viewId: 'Organigrama'
    },
    {
      id: 'flota',
      name: 'Flota y Logística',
      estado: 'Disponible',
      responsibility: 'Registro de camionetas, vencimiento de SOAP y revisión técnica, y bitácora de mantención en taller.',
      icon: Truck,
      viewId: 'Flota'
    }
  ];

  // Demo Routes Sequences and steps details
  const demoRoutes: Record<'7m' | '12m' | '20m', DemoRoute> = {
    '7m': {
      id: '7m',
      name: 'Demo Rápida',
      duration: '7 minutos',
      focus: 'Visión general de alto impacto',
      sequence: ['Inicio', 'OT Center', 'Workspace', 'Insight Center', 'Report Pack'],
      steps: [
        {
          stepNum: 1,
          title: 'Introducción al Ecosistema',
          duration: '1.0 min',
          moduleName: 'Inicio',
          viewId: 'Home',
          objective: 'Presentar la consola unificada y el flujo lógico transversal del ecosistema ORBI.',
          phrase: '«ORBI centraliza la planificación, ejecución, análisis y reportería ejecutiva O&M en una sola plataforma integrada, resolviendo la desconexión de planillas Excel tradicionales.»'
        },
        {
          stepNum: 2,
          title: 'Gestión y Cierre de Órdenes',
          duration: '1.5 min',
          moduleName: 'ORBI OT Center',
          viewId: 'OTs',
          objective: 'Demostrar la consistencia del workflow técnico de cierre y el control documental.',
          phrase: '«El técnico ejecuta en terreno sin burocracia, mientras que el supervisor controla evidencias fotográficas estructuradas, repuestos de planta y firmas PTW en un click.»'
        },
        {
          stepNum: 3,
          title: 'Planificación Horaria y Despacho',
          duration: '1.5 min',
          moduleName: 'ORBI Workspace',
          viewId: 'Workspace',
          objective: 'Mostrar el calendario interactivo y la asignación del personal de campo.',
          phrase: '«Workspace define cuándo, dónde y quién ejecuta. La bandeja de OTs por programar permite agendar órdenes unificadas de forma rápida, evitando cruce de horarios.»'
        },
        {
          stepNum: 4,
          title: 'Analítica Gerencial e Insights',
          duration: '1.5 min',
          moduleName: 'ORBI Insight Center',
          viewId: 'BI',
          objective: 'Explicar los indicadores agregados del negocio y los reportes de calidad.',
          phrase: '«Insight Center no interfiere con la operación diaria; recopila, procesa y transforma los datos en indicadores ejecutivos para toma de decisiones y control de SLA.»'
        },
        {
          stepNum: 5,
          title: 'Generación de Dossier PDF',
          duration: '1.5 min',
          moduleName: 'ORBI Insight Report Pack',
          viewId: 'BI',
          objective: 'Imprimir el reporte ejecutivo unificado optimizado para A4.',
          phrase: '«El Report Pack exporta un dossier PDF ejecutivo para el cliente final, con una nota sobre la calidad de los datos y su guardado en carpetas de SharePoint (hoy simuladas).»'
        }
      ]
    },
    '12m': {
      id: '12m',
      name: 'Demo Ejecutiva',
      duration: '12 minutos',
      focus: 'Enfoque directivo y valor del negocio',
      sequence: ['Inicio', 'Ecosistema', 'OT Center', 'Workspace', 'Insight Center', 'Dossier PDF', 'Roadmap'],
      steps: [
        {
          stepNum: 1,
          title: 'Home Global & Identidades',
          duration: '1.5 min',
          moduleName: 'Inicio',
          viewId: 'Home',
          objective: 'Explicar ORBI O&M Work Center y cómo cambia la vista según el rol de la persona (supervisor o técnico).',
          phrase: '«La plataforma se adapta al rol de la persona. El técnico de terreno tiene una vista de celular de carga cero, mientras que la jefatura ve la matriz operacional global.»'
        },
        {
          stepNum: 2,
          title: 'Estado de los módulos',
          duration: '1.5 min',
          moduleName: 'Preparación de Demo',
          viewId: 'DemoReadiness',
          objective: 'Mostrar qué módulos ya están en piloto, cuáles están disponibles y qué datos son de prueba.',
          phrase: '«Cada módulo tiene un estado claro: lo que ya usan técnicos y supervisores en el piloto y lo que mostramos con datos de ejemplo.»'
        },
        {
          stepNum: 3,
          title: 'Trazabilidad y Validación en Terreno',
          duration: '2.0 min',
          moduleName: 'ORBI OT Center',
          viewId: 'OTs',
          objective: 'Demostrar los casos clave (PM Anual Cantillana y Correctiva) y el control de repuestos.',
          phrase: '«Garantizamos la inmutabilidad de la información técnica. El sistema geocerca repuestos y rechaza cierres que no cuenten con firmas o evidencias correspondientes.»'
        },
        {
          stepNum: 4,
          title: 'Planificación Avanzada y Resource Planner',
          duration: '2.5 min',
          moduleName: 'ORBI Workspace',
          viewId: 'Workspace',
          objective: 'Navegar por el Resource Planner, cuadrillas por zona y el detector inteligente de colisiones horarias.',
          phrase: '«Workspace previene la fatiga laboral y los bloqueos logísticos al analizar la sobrecarga de HH del equipo antes de que salgan a terreno.»'
        },
        {
          stepNum: 5,
          title: 'Insight Center y KPIs de Clientes',
          duration: '2.0 min',
          moduleName: 'ORBI Insight Center',
          viewId: 'BI',
          objective: 'Ver ranking de plantas solares, cumplimiento de contratos SLA y matriz técnica de horas.',
          phrase: '«Medimos la desviación de horas registradas frente a las estimaciones de planificación, otorgando visibilidad completa de la productividad por parque.»'
        },
        {
          stepNum: 6,
          title: 'Dossier PDF e Impresión A4',
          duration: '1.5 min',
          moduleName: 'ORBI Insight Report Pack',
          viewId: 'BI',
          objective: 'Previsualizar el diseño de impresión limpio y activar el sistema de exportación premium.',
          phrase: '«Generamos un informe listo para imprimir. La nota de calidad del dato de HH resguarda legalmente la información frente a interpretaciones sindicales.»'
        },
        {
          stepNum: 7,
          title: 'Roadmap y Módulos Corporativos',
          duration: '1.0 min',
          moduleName: 'Preparación de Demo',
          viewId: 'DemoReadiness',
          objective: 'Establecer la ruta de extracción de módulos futuros (Matriz de Plantas, Organigrama, Flota).',
          phrase: '«ORBI se expandirá integrando de forma nativa la base de datos de flota, organigramas y plantas actualmente administrados por Corporate Assistant.»'
        }
      ]
    },
    '20m': {
      id: '20m',
      name: 'Demo Completa',
      duration: '20 minutos',
      focus: 'Revisión técnica de procesos extremo a extremo',
      sequence: ['Inicio', 'OT Center', 'Evidence Vault', 'PTW Center', 'Inventario O&M', 'Workspace', 'Insight Center', 'Report Pack', 'Roadmap', 'FAQ'],
      steps: [
        {
          stepNum: 1,
          title: 'Visión general de ORBI O&M Work Center',
          duration: '2.0 min',
          moduleName: 'Inicio',
          viewId: 'Home',
          objective: 'Explicar el modelo operativo general de ORBI y los dolores del negocio solar.',
          phrase: '«ORBI interconecta los pilares de planificación, terreno, seguridad, repuestos y analítica ejecutiva, eliminando hilos de información.»'
        },
        {
          stepNum: 2,
          title: 'Workflow y Cierre de OT',
          duration: '2.5 min',
          moduleName: 'ORBI OT Center',
          viewId: 'OTs',
          objective: 'Revisar estados de bandeja operativa y transiciones rígidas de las órdenes de trabajo.',
          phrase: '«Cada estado operativo se valida mediante un check de requisitos mínimos, evitando que pasen reportes incompletos a bandeja del supervisor.»'
        },
        {
          stepNum: 3,
          title: 'Evidence Vault: Dossier de Fotos',
          duration: '2.0 min',
          moduleName: 'Evidence Vault',
          viewId: 'OTs', // Vault lives inside OTs view
          objective: 'Mostrar el modo de limpieza inversores (Antes/Durante/Después) y clasificación de archivos.',
          phrase: '«Estructuramos las evidencias visuales. Si hay fotos borrosas, el supervisor las devuelve con un comentario que el técnico visualiza de inmediato en su celular.»'
        },
        {
          stepNum: 4,
          title: 'PTW Center y Seguridad Operacional',
          duration: '2.0 min',
          moduleName: 'PTW Center',
          viewId: 'OTs', // PTW lives inside OTs
          objective: 'Demostrar el análisis de seguridad en el trabajo (AST), checklist LOTO y firmas digitales.',
          phrase: '«Aseguramos la vida del personal. Una orden en alta tensión requiere obligatoriamente un PTW abierto con firmas cruzadas para poder iniciarse.»'
        },
        {
          stepNum: 5,
          title: 'Inventario O&M y Reconciliación Excel',
          duration: '2.0 min',
          moduleName: 'Inventario O&M',
          viewId: 'OTs', // Inventory lives inside OTs
          objective: 'Mostrar restricción de stock, movimientos históricos y conciliador de diferencias físicas vs teóricas.',
          phrase: '«Geocercamos los repuestos por parque para resguardar el inventario crítico, proveyendo un módulo de conciliación para auditorías físicas mensuales.»'
        },
        {
          stepNum: 6,
          title: 'Workspace, Calendarios y Planificador',
          duration: '3.0 min',
          moduleName: 'ORBI Workspace',
          viewId: 'Workspace',
          objective: 'Revisar la agenda de los técnicos, control de sobrecarga y resolución de conflictos de planificación.',
          phrase: '«Workspace calcula el uso eficiente del capital humano y previene traslados ineficientes, organizando los turnos y la fatiga laboral.»'
        },
        {
          stepNum: 7,
          title: 'Insight Center y Desviaciones',
          duration: '2.5 min',
          moduleName: 'ORBI Insight Center',
          viewId: 'BI',
          objective: 'Analizar las horas registradas por técnico, ranking de rentabilidad y disponibilidad de plantas.',
          phrase: '«Esta consola otorga a gerencia una visión de pájaro sobre los desvíos operacionales y el cumplimiento del plan anual de mantenimiento.»'
        },
        {
          stepNum: 8,
          title: 'Insight Report Pack A4',
          duration: '1.5 min',
          moduleName: 'ORBI Insight Report Pack',
          viewId: 'BI',
          objective: 'Generar el reporte de la demo e imprimir a formato físico/PDF.',
          phrase: '«Exportamos el expediente listo para entrega al cliente final con advertencias de confidencialidad y notas sobre el dato de HH.»'
        },
        {
          stepNum: 9,
          title: 'Roadmap de Módulos Pendientes',
          duration: '1.5 min',
          moduleName: 'Preparación de Demo',
          viewId: 'DemoReadiness',
          objective: 'Detallar los bloques en desarrollo de plantas, personas y flota.',
          phrase: '«Nuestra visión a mediano plazo integra las bases maestros de Corporate Assistant de manera unificada para eliminar integraciones secundarias.»'
        },
        {
          stepNum: 10,
          title: 'Consultas y Preguntas Frecuentes',
          duration: '1.0 min',
          moduleName: 'Preparación de Demo',
          viewId: 'DemoReadiness',
          objective: 'Abordar las consultas típicas de gerencia (SoftWrench, SharePoint, integraciones).',
          phrase: '«Nuestra arquitectura modular está diseñada para conectar SharePoint o SoftWrench con facilidad gracias al adaptador de datos unificado.»'
        }
      ]
    }
  };

  const activeRouteData = demoRoutes[selectedRoute];

  const NOMBRE_VISTA: Record<string, string> = {
    Home: 'Inicio',
    OTs: 'OT Center',
    Workspace: 'Workspace',
    BI: 'Insight Center',
    DemoReadiness: 'Preparación de Demo',
    Plantas: 'Matriz de Plantas',
    Organigrama: 'Organigrama',
    Flota: 'Flota',
  };

  const tarjeta = 'rounded-[var(--radius-card)] border border-line bg-surface p-5';

  const guion = [
    { titulo: 'Bienvenida y propósito', texto: 'ORBI O&M Work Center centraliza la planificación, ejecución, cierre documental, análisis y reportería ejecutiva en una sola plataforma.' },
    { titulo: 'Valor de OT Center', texto: 'Permite gestionar la trazabilidad de la orden de trabajo: evidencias fotográficas, permisos de trabajo, AST y consumo de repuestos.' },
    { titulo: 'Valor de Workspace', texto: 'Organiza cuándo se ejecuta cada actividad, quién la realiza y qué falta de materiales o sobrecarga de horas puede afectar la jornada.' },
    { titulo: 'Valor de Insight Center', texto: 'Convierte la operación de terreno en indicadores de cumplimiento, horas registradas por técnico y ranking de disponibilidad de plantas.' },
    { titulo: 'Valor del informe PDF', texto: 'Transforma la información operacional en informes PDF en formato A4 para gerencia y auditoría de clientes.' },
    { titulo: 'Próximos pasos', texto: 'Los próximos módulos unificarán el maestro de activos, el organigrama y la asignación de camionetas.' },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        titulo="Presentación Ejecutiva"
        migas={['Inicio', 'Presentación Ejecutiva']}
        acciones={
          <>
            <Button variant="primary" icon={<FileText />} onClick={() => {
              onNavigate('BI', { showReportWizard: true });
              showFeedback('Abriendo Insight Center con el asistente de informe.');
            }}>
              Generar informe PDF
            </Button>
            <Button icon={copiedSummary ? <Check /> : <Share2 />} onClick={handleCopySummary}>
              {copiedSummary ? 'Resumen copiado' : 'Copiar resumen ejecutivo'}
            </Button>
            <Button variant="danger" icon={<RefreshCw />} onClick={handleResetData}>
              Reiniciar datos de demostración
            </Button>
          </>
        }
      >
        <p className="max-w-3xl text-sm text-ink-muted text-pretty">
          Guía para presentar ORBI O&amp;M Work Center a gerentes, directores y clientes: estado de cada módulo, rutas de demostración según el tiempo disponible y guion sugerido.
        </p>
      </PageHeader>

      <div className="flex items-start gap-3 rounded-[var(--radius-card)] border border-info/30 bg-info/10 p-4 text-sm text-ink">
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-info" aria-hidden="true" />
        <div className="space-y-1">
          <p>Las carpetas de SharePoint son una simulación: todavía no se sube nada a SharePoint.</p>
          <p className="text-ink-muted">Las horas hombre (HH) son referenciales: vienen de la planificación y de lo que reporta cada técnico; no sirven para remuneraciones.</p>
        </div>
      </div>

      {/* Estado de los módulos */}
      <section aria-labelledby="edh-modulos" className="space-y-4">
        <div>
          <h2 id="edh-modulos" className="text-base font-semibold text-ink">Estado de los módulos</h2>
          <p className="mt-0.5 text-sm text-ink-muted">Qué hace cada módulo y si ya se usa en el piloto.</p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {modulesList.map((mod) => {
            const Icon = mod.icon;
            return (
              <div key={mod.id} className={`${tarjeta} flex flex-col justify-between gap-4`}>
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-control)] border border-line bg-surface-raised">
                      <Icon className="h-4 w-4 text-accent" aria-hidden="true" />
                    </div>
                    <Badge tono={mod.estado === 'En piloto' ? 'accent' : 'ok'} punto>{mod.estado}</Badge>
                  </div>
                  <h3 className="text-sm font-semibold text-ink">{mod.name}</h3>
                  <p className="text-sm text-ink-muted text-pretty">{mod.responsibility}</p>
                </div>

                {mod.viewId && (
                  <Button size="sm" fullWidth onClick={() => onNavigate(mod.viewId!)}>
                    Abrir módulo <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Cómo se conectan */}
      <section aria-labelledby="edh-mapa" className={`${tarjeta} space-y-4`}>
        <div>
          <h2 id="edh-mapa" className="flex items-center gap-2 text-base font-semibold text-ink">
            <Map className="h-4 w-4 text-accent" aria-hidden="true" /> Cómo se conectan los módulos
          </h2>
          <p className="mt-0.5 text-sm text-ink-muted">Cada etapa entrega su información a la siguiente, sin planillas intermedias.</p>
        </div>

        <ol className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {[
            { etapa: '1. Planificación', modulo: 'ORBI Workspace', texto: 'Define cuándo, dónde y quién ejecuta. Revisa choques de horario, cuadrillas y sobrecarga de horas antes del despacho.' },
            { etapa: '2. Ejecución', modulo: 'ORBI OT Center', texto: 'Define qué se hace y cómo se cierra: checklist, permisos de trabajo, evidencias y consumo de repuestos.' },
            { etapa: '3. Cierre documental', modulo: 'Cola de cierre y SharePoint', texto: 'Revisa que la OT tenga todo lo necesario y ordena el paquete documental en las carpetas de la planta.' },
            { etapa: '4. Indicadores e informes', modulo: 'ORBI Insight Center', texto: 'Mide, compara y resume la operación en indicadores e informes PDF para gerencia y clientes.' },
          ].map(e => (
            <li key={e.etapa} className="space-y-1.5 rounded-[var(--radius-control)] border border-line bg-surface-raised p-4">
              <p className="text-xs font-medium text-accent">{e.etapa}</p>
              <p className="text-sm font-semibold text-ink">{e.modulo}</p>
              <p className="text-sm text-ink-muted text-pretty">{e.texto}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Rutas de demostración */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section aria-labelledby="edh-rutas" className={`${tarjeta} space-y-5 lg:col-span-2`}>
          <div>
            <h2 id="edh-rutas" className="flex items-center gap-2 text-base font-semibold text-ink">
              <Play className="h-4 w-4 text-accent" aria-hidden="true" /> Rutas de demostración
            </h2>
            <p className="mt-0.5 text-sm text-ink-muted">Elige la ruta según quién mira y el tiempo disponible.</p>
          </div>

          <div role="radiogroup" aria-label="Ruta de demostración" className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {(Object.keys(demoRoutes) as Array<'7m' | '12m' | '20m'>).map((rk) => {
              const route = demoRoutes[rk];
              const isSelected = selectedRoute === rk;
              return (
                <button
                  key={rk}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => handleSelectRoute(rk)}
                  className={`rounded-[var(--radius-control)] border p-3 text-left transition-colors ${
                    isSelected ? 'border-accent bg-accent/10' : 'border-line bg-surface hover:bg-surface-raised'
                  }`}
                >
                  <span className="block text-xs text-ink-muted">{route.duration}</span>
                  <span className="mt-0.5 block text-sm font-semibold text-ink">{route.name}</span>
                  <span className="mt-0.5 block text-xs text-ink-muted">{route.focus}</span>
                </button>
              );
            })}
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2">
              <h3 className="text-sm font-semibold text-ink">
                Pasos del recorrido ({activeRouteData?.steps?.length || 0})
              </h3>
              <span className="text-xs text-ink-muted">Sigue el orden indicado</span>
            </div>

            <ol className="max-h-[420px] space-y-3 overflow-y-auto pr-1 custom-scrollbar">
              {(activeRouteData?.steps || []).map((step, idx) => {
                const isCurrent = activeTimelineStep === idx;
                return (
                  <li
                    key={step.stepNum}
                    className={`rounded-[var(--radius-control)] border p-3 transition-colors ${
                      isCurrent ? 'border-accent/40 bg-accent/5' : 'border-line bg-surface'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        aria-expanded={isCurrent}
                        onClick={() => setActiveTimelineStep(idx)}
                        className="flex min-w-0 flex-1 items-start gap-3 text-left"
                      >
                        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
                          isCurrent ? 'bg-accent-strong text-slate-950' : 'border border-line bg-surface-raised text-ink-muted'
                        }`}>
                          {step.stepNum}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-ink">{step.title}</span>
                          <span className="mt-0.5 block text-xs text-ink-muted">{step.moduleName} · {step.duration}</span>
                        </span>
                      </button>

                      {step.viewId && (
                        <Button size="sm" variant="ghost" icon={<ExternalLink />} onClick={() => onNavigate(step.viewId!)}>
                          Ir a {NOMBRE_VISTA[step.viewId] || step.moduleName}
                        </Button>
                      )}
                    </div>

                    {isCurrent && (
                      <div className="mt-3 space-y-3 border-t border-line pt-3 text-sm">
                        <div>
                          <p className="text-xs font-medium text-ink-muted">Objetivo</p>
                          <p className="mt-0.5 text-ink">{step.objective}</p>
                        </div>
                        <blockquote className="rounded-r-[var(--radius-control)] border-l-2 border-accent bg-accent/5 p-3">
                          <p className="text-xs font-medium text-accent">Frase sugerida</p>
                          <p className="mt-0.5 text-ink">{step.phrase}</p>
                        </blockquote>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        <div className="space-y-6">
          <section aria-labelledby="edh-antes" className={`${tarjeta} space-y-3`}>
            <h2 id="edh-antes" className="flex items-center gap-2 text-base font-semibold text-ink">
              <ClipboardList className="h-4 w-4 text-accent" aria-hidden="true" /> Antes de presentar
            </h2>
            <p className="text-sm text-ink-muted">Revisa que estas pantallas abran bien.</p>
            <ul className="space-y-2 text-sm text-ink">
              {[
                'OT Center',
                'Workspace',
                'Insight Center',
                'Informe PDF',
                'Respaldo en SharePoint (simulado)',
                'Aviso de calidad del dato de HH',
                'Datos de demostración cargados',
              ].map((label) => (
                <li key={label} className="flex items-center gap-2">
                  <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-ink-subtle" />
                  <span>{label}</span>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="edh-accesos" className={`${tarjeta} space-y-3`}>
            <h2 id="edh-accesos" className="flex items-center gap-2 text-base font-semibold text-ink">
              <Compass className="h-4 w-4 text-accent" aria-hidden="true" /> Accesos rápidos
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <Button size="sm" onClick={() => onNavigate('Home')}>Inicio</Button>
              <Button size="sm" onClick={() => onNavigate('OTs')}>OT Center</Button>
              <Button size="sm" onClick={() => onNavigate('Workspace')}>Workspace</Button>
              <Button size="sm" onClick={() => onNavigate('BI')}>Insight Center</Button>
              <Button
                size="sm"
                onClick={() => {
                  onNavigate('BI', { showReportWizard: true });
                  showFeedback('Abriendo el informe PDF en Insight Center.');
                }}
              >
                Informe PDF
              </Button>
              <Button size="sm" onClick={() => onNavigate('DemoReadiness')}>Preparación de Demo</Button>
            </div>
          </section>
        </div>
      </div>

      {/* Guion */}
      <section aria-labelledby="edh-guion" className={`${tarjeta} space-y-4`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="edh-guion" className="flex items-center gap-2 text-base font-semibold text-ink">
              <MessageSquare className="h-4 w-4 text-accent" aria-hidden="true" /> Guion sugerido
            </h2>
            <p className="mt-0.5 text-sm text-ink-muted">Mensajes clave para explicar el valor de cada parte.</p>
          </div>
          <Button
            size="sm"
            icon={copiedScript ? <Check /> : <Share2 />}
            onClick={() => {
              const scriptText = `Inicio: "ORBI O&M Work Center centraliza planificación, ejecución, cierre documental, análisis y reportería ejecutiva en una sola plataforma."
OT Center: "Este módulo permite gestionar la trazabilidad de la orden de trabajo, evidencias, permisos, repuestos y cierre documental."
Workspace: "Workspace organiza cuándo se ejecuta cada actividad, quién la realiza y qué bloqueos pueden afectar el despacho."
ORBI Insight Center: "Insight Center convierte la operación en indicadores ejecutivos, estado por cliente, HH, ranking de plantas e insights accionables."
Informe PDF: "El informe PDF transforma la lectura ejecutiva en un documento preparado para gerencia o cliente."
Próximos pasos: "Los próximos módulos completarán la base maestra de plantas, personas y logística."`;
              navigator.clipboard.writeText(scriptText);
              setCopiedScript(true);
              showFeedback('¡Guion de presentación copiado!');
              setTimeout(() => setCopiedScript(false), 2000);
            }}
          >
            {copiedScript ? 'Copiado' : 'Copiar guion'}
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {guion.map((g, i) => (
            <div key={g.titulo} className="space-y-1.5 rounded-[var(--radius-control)] border border-line bg-surface-raised p-4">
              <p className="text-xs font-medium text-ink-muted">{i + 1}. {g.titulo}</p>
              <p className="text-sm text-ink text-pretty">«{g.texto}»</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
