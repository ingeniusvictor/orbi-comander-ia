/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Indicadores (ORBI Insight Center): lectura de los indicadores O&M, sin editar OTs.
 * Mismo diseño que Inicio, la lista de OTs y las bandejas: PageHeader, Tabs, DataGrid, Kpi
 * y solo tokens de color (tema claro y oscuro). Un único aviso explica que parte de las cifras
 * son datos de ejemplo. Los cálculos vienen de biDataBridge.ts (sin cambios).
 */
import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Info,
  FileText,
  Printer,
  X,
  Send,
  RefreshCw,
  Sparkles,
  ChevronRight,
  ArrowLeft,
  Inbox,
} from 'lucide-react';
import { Planta, OT, HSEFinding, PlanPreventivo, Vehiculo, RecursoPersona, Repuesto, Herramienta, Escalation } from '../types';
import { getBIWorkOrderRecords, BIWorkOrderRecord } from '../data/biDataBridge';
import { getPlantBadgeInfo } from '../data/plantIdentityMap';
import InsightReportPrintView from './InsightReportPrintView';
import PageHeader from './ui/PageHeader';
import Button from './ui/Button';
import Tabs, { tabId, panelId } from './ui/Tabs';
import DataGrid, { type GridColumn } from './ui/DataGrid';
import StatusBadge, { Badge, type Tono } from './ui/StatusBadge';
import { Field, inputClass, selectClass } from './ui/FormSection';
import { Kpi } from './TableroPlazos';
import { esActiva, esCompletada, esTerminadaEnTerreno } from '../domain/otStateMachine';

interface InsightCenterProps {
  plantas: Planta[];
  ots: OT[];
  findings: HSEFinding[];
  planificacion: PlanPreventivo[];
  vehiculos?: Vehiculo[];
  recursosPersonas?: RecursoPersona[];
  repuestos?: Repuesto[];
  herramientas?: Herramienta[];
  escalaciones?: Escalation[];
  onNavigate?: (view: string, filters?: any) => void;
  initialFilters?: any;
}

type InsightTab = 'landing' | 'resumen' | 'cumplimiento' | 'hh' | 'ranking' | 'clientes' | 'hhmix' | 'gerencia';

const PESTANAS: { id: InsightTab; label: string }[] = [
  { id: 'landing', label: 'Vista general' },
  { id: 'resumen', label: 'Resumen ejecutivo' },
  { id: 'cumplimiento', label: 'Cumplimiento OT' },
  { id: 'hh', label: 'HH y recursos' },
  { id: 'ranking', label: 'Ranking de plantas' },
  { id: 'clientes', label: 'Clientes' },
  { id: 'hhmix', label: 'HH por tipo de OT' },
  { id: 'gerencia', label: 'Reporte gerencial' },
];

const TONO_TEXTO: Record<Tono, string> = {
  neutral: 'text-ink-muted', ok: 'text-ok', warn: 'text-warn', danger: 'text-danger', info: 'text-info', accent: 'text-accent',
};
const TONO_FONDO: Record<Tono, string> = {
  neutral: 'bg-ink-subtle', ok: 'bg-ok', warn: 'bg-warn', danger: 'bg-danger', info: 'bg-info', accent: 'bg-accent',
};

/** Los nombres de cliente de ejemplo llegan con la marca "(MOCK)" desde el adaptador; no se muestra. */
const nombreCliente = (c: string) => c.replace(/\s*\(MOCK\)\s*$/i, '');
/** Completada (o "Cerrada" de datos antiguos). */
const esCerrada = (estado: string) => esCompletada(estado);
/** Activa con trabajo pendiente en terreno (no terminada, completada ni cancelada). */
const pendienteEnTerreno = (estado: string) => esActiva(estado) && !esTerminadaEnTerreno(estado);
const tonoCumplimiento = (pct: number): Tono => (pct >= 90 ? 'ok' : pct >= 70 ? 'warn' : 'danger');
const fmt = (n: number) => n.toLocaleString('es-CL');

/** Rótulo claro para la identidad de la planta (el mapa de plantas devuelve rótulos internos). */
function identidadPlanta(planta: Planta): { texto: string; tono: Tono; detalle: string } {
  const badge = getPlantBadgeInfo((planta as any).legacyPlantId || planta.id, (planta as any).orbi_id || planta.id);
  const porRotulo: Record<string, { texto: string; tono: Tono }> = {
    'PLANTA MASTER CONFIRMADA': { texto: 'En catastro', tono: 'ok' },
    'BENCHMARK SANDBOX': { texto: 'Ejemplo', tono: 'info' },
    'REFERENCIA HISTÓRICA / EXTERNA': { texto: 'Histórica', tono: 'neutral' },
    'MAPEO PENDIENTE DE VALIDACIÓN': { texto: 'Por validar', tono: 'warn' },
  };
  const r = porRotulo[badge.label] ?? { texto: 'Sin vínculo', tono: 'danger' as Tono };
  return { ...r, detalle: badge.tooltip };
}

/** Tarjeta de sección (mismo borde, radio y fondo que FormSection). */
function Seccion({ titulo, descripcion, acciones, children, className = '' }: {
  titulo: string; descripcion?: React.ReactNode; acciones?: React.ReactNode; children: React.ReactNode; className?: string;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={`rounded-[var(--radius-card)] border border-line bg-surface p-5 ${className}`}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 id={id} className="text-base font-semibold text-ink">{titulo}</h3>
          {descripcion && <p className="mt-0.5 text-sm text-ink-muted text-pretty">{descripcion}</p>}
        </div>
        {acciones && <div className="flex flex-wrap items-center gap-2">{acciones}</div>}
      </div>
      {children}
    </section>
  );
}

/** Barra horizontal con su valor (una serie, un color). */
function Barra({ etiqueta, pct, detalle, tono = 'accent' }: { key?: string; etiqueta: string; pct: number; detalle?: string; tono?: Tono }) {
  const ancho = Math.max(0, Math.min(100, pct));
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
        <span className="text-ink">{etiqueta}</span>
        <span className="tabular-nums text-ink-muted">
          <span className="font-semibold text-ink">{Math.round(pct)}%</span>
          {detalle && <span className="ml-1.5">{detalle}</span>}
        </span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-surface-raised" role="presentation">
        <div className={`h-full rounded-full ${TONO_FONDO[tono]}`} style={{ width: `${ancho}%` }} />
      </div>
    </div>
  );
}

/** Selector segmentado (zona). */
function Segmentado<T extends string>({ opciones, valor, onCambio, etiqueta }: {
  opciones: T[]; valor: T; onCambio: (v: T) => void; etiqueta: string;
}) {
  return (
    <div role="group" aria-label={etiqueta} className="inline-flex rounded-[var(--radius-control)] border border-line bg-surface p-1">
      {opciones.map(o => (
        <button
          key={o}
          type="button"
          aria-pressed={valor === o}
          onClick={() => onCambio(o)}
          className={`min-h-9 rounded-md px-3 text-sm font-medium transition-colors ${
            valor === o ? 'bg-accent/15 text-ink' : 'text-ink-muted hover:text-ink'
          }`}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

export default function InsightCenter({
  plantas = [],
  ots = [],
  findings = [],
  planificacion = [],
  recursosPersonas = [],
  onNavigate,
  initialFilters
}: InsightCenterProps) {
  const [activeTab, setActiveTab] = useState<InsightTab>('landing');
  const [customQuestion, setCustomQuestion] = useState<string>('');
  const [aiAnswer, setAiAnswer] = useState<string>('');
  const [isAiLoading, setIsAiLoading] = useState<boolean>(false);

  // Asistente de reporte PDF
  const [showReportWizard, setShowReportWizard] = useState<boolean>(false);
  const [wizardReportType, setWizardReportType] = useState<'ejecutivo' | 'cliente' | 'zona' | 'planta' | 'hh' | 'mensual'>('ejecutivo');
  const [wizardClient, setWizardClient] = useState<string | null>('BIWO');
  const [wizardZone, setWizardZone] = useState<string>('Centro');
  const [wizardPlant, setWizardPlant] = useState<string | null>(plantas && plantas.length > 0 ? plantas[0].name : null);
  const [showPrintPreview, setShowPrintPreview] = useState<boolean>(false);

  useEffect(() => {
    if (initialFilters) {
      if (initialFilters.tab) setActiveTab(initialFilters.tab);
      if (initialFilters.showReportWizard) setShowReportWizard(true);
    }
  }, [initialFilters]);

  // Filtros
  const [selectedScope, setSelectedScope] = useState<'ALL' | 'MASTER_PORTFOLIO' | 'LEGACY_DEMO' | 'BENCHMARK_EXTERNAL'>('ALL');
  const [selectedZone, setSelectedZone] = useState<string>('Global');
  const [selectedClient, setSelectedClient] = useState<string | null>(null);
  const [selectedTechnician, setSelectedTechnician] = useState<string | null>(null);
  const [selectedPlant, setSelectedPlant] = useState<string | null>(null);

  const biRecords = getBIWorkOrderRecords(ots, plantas);

  const filteredRecords = biRecords.filter(rec => {
    if (selectedScope !== 'ALL' && rec.recordScope !== selectedScope) return false;
    if (selectedZone !== 'Global' && rec.zona !== selectedZone) return false;
    if (selectedClient && rec.cliente !== selectedClient) return false;
    if (selectedTechnician && rec.tecnico !== selectedTechnician) return false;
    if (selectedPlant && rec.planta !== selectedPlant) return false;
    return true;
  });

  const activeFiltersCount =
    (selectedScope !== 'ALL' ? 1 : 0) +
    (selectedZone !== 'Global' ? 1 : 0) +
    (selectedClient ? 1 : 0) +
    (selectedTechnician ? 1 : 0) +
    (selectedPlant ? 1 : 0);

  const resetAllFilters = () => {
    setSelectedScope('ALL');
    setSelectedZone('Global');
    setSelectedClient(null);
    setSelectedTechnician(null);
    setSelectedPlant(null);
  };

  // 1. Indicadores principales (con los filtros activos)
  const totalOts = filteredRecords.length;
  const otsAbiertas = filteredRecords.filter(o => esActiva(o.estado)).length;
  const otsCerradas = filteredRecords.filter(o => esCerrada(o.estado)).length;
  const otsVencidas = filteredRecords.filter(o => o.isOverdue).length;
  const otsBloqueadas = filteredRecords.filter(o => o.isBlocked).length;
  const otsCriticas = filteredRecords.filter(o => o.prioridad === 'Crítica' && pendienteEnTerreno(o.estado)).length;

  const SLACompliance = totalOts > 0 ? Math.round((otsCerradas / totalOts) * 100) : 100;

  const activePlants = plantas.length;
  const plantsUp = plantas.filter(p => p.estado === 'Operacional').length;
  const plantAvailability = activePlants > 0 ? Math.round((plantsUp / activePlants) * 100) : 100;

  const totalCapacityMWp = plantas.reduce((acc, p) => acc + (p.mwp || 0), 0);
  const compromisedMWp = parseFloat(filteredRecords.reduce((acc, o) => acc + o.mwAfectado, 0).toFixed(1));

  const hhEstimadas = filteredRecords.reduce((acc, o) => acc + o.hhEstimadas, 0);
  const hhReales = filteredRecords.reduce((acc, o) => acc + o.hhReales, 0);
  const desviacionHH = hhReales - hhEstimadas;

  const hseAbiertos = findings.filter(f => f.tipo === 'HSE' && f.estado !== 'Cerrado').length;
  const totalRiesgos = findings.filter(f => f.estado !== 'Cerrado').length;

  const overloadedStaff = recursosPersonas.filter(p => p.cargaSemanal > 80 && p.activo).length;

  // Índice de salud O&M: 40% disponibilidad, 40% cierre, 20% seguridad
  const safetyFactor = totalRiesgos > 0 ? Math.max(0, 100 - (hseAbiertos * 10)) : 100;
  const healthScore = Math.round((plantAvailability * 0.4) + (SLACompliance * 0.4) + (safetyFactor * 0.2));

  const regions = ['Norte', 'Centro', 'Sur'];
  const regionalMetrics = regions.map(reg => {
    const regPlants = plantas.filter(p => p.zona === reg);
    const regCapacity = regPlants.reduce((acc, p) => acc + p.mwp, 0);
    const regOts = biRecords.filter(o => o.zona === reg);
    const regClosed = regOts.filter(o => esCerrada(o.estado)).length;
    const regSla = regOts.length > 0 ? Math.round((regClosed / regOts.length) * 100) : 100;
    const regCritical = regOts.filter(o => o.prioridad === 'Crítica' && pendienteEnTerreno(o.estado)).length;
    return { name: reg, plants: regPlants.length, capacity: regCapacity, ots: regOts.length, sla: regSla, critical: regCritical };
  });

  const clientsMap: Record<string, { plants: number; mwp: number; ots: number; closed: number; sla: number }> = {};
  biRecords.forEach(rec => {
    const cli = rec.cliente || 'Otros Clientes';
    if (!clientsMap[cli]) {
      const cliPlants = plantas.filter(p => p.cliente === cli);
      const cliMwp = cliPlants.reduce((acc, p) => acc + p.mwp, 0);
      clientsMap[cli] = { plants: cliPlants.length, mwp: cliMwp, ots: 0, closed: 0, sla: 100 };
    }
    clientsMap[cli].ots += 1;
    if (esCerrada(rec.estado)) clientsMap[cli].closed += 1;
  });
  plantas.forEach(p => {
    const cli = p.cliente;
    if (!clientsMap[cli]) clientsMap[cli] = { plants: 1, mwp: p.mwp, ots: 0, closed: 0, sla: 100 };
  });
  const clientRecords = Object.entries(clientsMap).map(([name, data]) => {
    const sla = data.ots > 0 ? Math.round((data.closed / data.ots) * 100) : 100;
    return { name, ...data, sla };
  }).sort((a, b) => b.mwp - a.mwp);

  // HH por tipo de OT (con los filtros activos)
  let hhPreventiva = 0;
  let hhCorrectiva = 0;
  let hhHse = 0;
  let hhAdmin = 0;
  filteredRecords.forEach(o => {
    const hh = o.hhRegistradas || o.hhPlanificadas || 4;
    if (o.tipoWO === 'Preventiva') hhPreventiva += hh;
    else if (o.tipoWO === 'Correctiva') hhCorrectiva += hh;
    else if (o.tipoWO === 'HSE' || (o.tipoWO as string) === 'LOTO/HSE' || o.prioridad === 'Crítica') hhHse += hh;
    else hhAdmin += hh;
  });
  const hhTotal = hhPreventiva + hhCorrectiva + hhHse + hhAdmin;
  const pctPreventiva = hhTotal > 0 ? Math.round((hhPreventiva / hhTotal) * 100) : 60;
  const pctCorrectiva = hhTotal > 0 ? Math.round((hhCorrectiva / hhTotal) * 100) : 25;
  const pctHse = hhTotal > 0 ? Math.round((hhHse / hhTotal) * 100) : 10;
  const pctAdmin = hhTotal > 0 ? Math.round((hhAdmin / hhTotal) * 100) : 5;

  // Asistente de reporte gerencial (servidor: /api/bi/reporte-ia)
  const SIN_ASISTENTE = 'No se pudo generar el reporte: el asistente no está disponible en este momento. Intente nuevamente en unos minutos.';

  const handlePreconfiguredQuestion = async (qType: string) => {
    setIsAiLoading(true);
    setAiAnswer('');

    let prompt = '';
    if (qType === 'status_equipo') {
      prompt = 'Dame un informe detallado sobre la carga de trabajo y desempeño del personal técnico de O&M.';
    } else if (qType === 'zonas_carga') {
      prompt = '¿Qué zonas operacionales presentan mayor saturación y cómo equilibrar las camionetas y brigadas?';
    } else if (qType === 'plantas_criticas') {
      prompt = 'Haz un diagnóstico profundo de las plantas críticas en alerta y cuánta energía/potencia nominal tenemos en riesgo.';
    } else if (qType === 'temas_escalar') {
      prompt = '¿Qué desviaciones de HH, bloqueos logísticos de repuestos y riesgos HSE requieren escalamiento a nivel corporativo?';
    }

    try {
      const response = await fetch('/api/bi/reporte-ia', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-ORBI-Request': '1' },
        body: JSON.stringify({
          prompt,
          contextData: {
            totalOts, otsAbiertas, otsCerradas, otsVencidas, otsBloqueadas, otsCriticas,
            SLACompliance, plantAvailability, totalCapacityMWp, compromisedMWp, desviacionHH,
            hseAbiertos, overloadedStaff, healthScore, regionalMetrics,
            clientRecords: clientRecords.slice(0, 4)
          }
        })
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      setAiAnswer(data.text || SIN_ASISTENTE);
    } catch {
      setAiAnswer(SIN_ASISTENTE);
    } finally {
      setIsAiLoading(false);
    }
  };

  const handleCustomQuestionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customQuestion.trim()) return;
    setIsAiLoading(true);
    setAiAnswer('');
    try {
      const response = await fetch('/api/bi/reporte-ia', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-ORBI-Request': '1' },
        body: JSON.stringify({
          prompt: customQuestion,
          contextData: {
            totalOts, otsAbiertas, otsCerradas, otsVencidas, otsBloqueadas, otsCriticas,
            SLACompliance, plantAvailability, totalCapacityMWp, compromisedMWp, desviacionHH,
            hseAbiertos, overloadedStaff, healthScore
          }
        })
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      setAiAnswer(data.text || SIN_ASISTENTE);
    } catch {
      setAiAnswer(SIN_ASISTENTE);
    } finally {
      setIsAiLoading(false);
    }
  };

  const triggerNavigation = (view: string, filterObj?: any) => {
    if (onNavigate) onNavigate(view, filterObj);
  };

  const cambiarPestana = (id: InsightTab) => {
    if (id === 'landing') resetAllFilters();
    if (id === 'clientes') setSelectedClient(null);
    setActiveTab(id);
  };

  // ── Columnas de tablas ───────────────────────────────────────────────────
  const columnasOTs: GridColumn<BIWorkOrderRecord>[] = [
    { id: 'ot', header: 'OT', value: r => r.woNum, mono: true, width: '11rem', canHide: false },
    { id: 'cliente', header: 'Cliente', value: r => nombreCliente(r.cliente), filter: 'select', width: '8rem' },
    { id: 'planta', header: 'Planta', value: r => r.planta, filter: 'select', width: '12rem' },
    { id: 'tipo', header: 'Tipo', value: r => r.tipoWO, filter: 'select', width: '7.5rem' },
    { id: 'estado', header: 'Estado', value: r => r.estado, filter: 'select', width: '11.5rem', render: r => <StatusBadge estado={r.estado} /> },
    { id: 'descripcion', header: 'Descripción', value: r => r.descripcion },
    { id: 'tecnico', header: 'Técnico', value: r => r.tecnico, filter: 'select', width: '9rem' },
    {
      id: 'detenida', header: 'Detenida', value: r => (r.hold ? 'Sí' : 'No'), filter: 'select', width: '6rem',
      render: r => (r.hold ? <Badge tono="danger">Sí</Badge> : <span className="text-ink-muted">No</span>),
    },
    { id: 'programada', header: 'Programada', value: r => r.fechaProgramada || 'Sin programar', sortValue: r => r.fechaProgramada || '', width: '7.5rem' },
  ];

  const filasRanking = plantas.map(planta => {
    const pOts = biRecords.filter(o => o.plantaId === planta.id || o.planta === planta.name);
    const correctivos = pOts.filter(o => o.tipoWO === 'Correctiva').length;
    const pClosed = pOts.filter(o => esCerrada(o.estado)).length;
    const sla = pOts.length > 0 ? Math.round((pClosed / pOts.length) * 100) : 100;
    return { planta, ots: pOts.length, correctivos, sla, identidad: identidadPlanta(planta) };
  })
    .sort((a, b) => b.sla - a.sla || b.ots - a.ots)
    .map((f, i) => ({ ...f, posicion: i + 1 }));
  type FilaRanking = typeof filasRanking[number];

  const columnasRanking: GridColumn<FilaRanking>[] = [
    { id: 'pos', header: 'N.º', value: f => f.posicion, width: '4rem', align: 'right', filter: false, canHide: false },
    { id: 'planta', header: 'Planta', value: f => f.planta.name, canHide: false },
    {
      id: 'identidad', header: 'Catastro', value: f => f.identidad.texto, filter: 'select', width: '8.5rem',
      render: f => <Badge tono={f.identidad.tono} title={f.identidad.detalle}>{f.identidad.texto}</Badge>,
    },
    { id: 'cliente', header: 'Cliente', value: f => f.planta.cliente, filter: 'select', width: '10rem' },
    { id: 'region', header: 'Región', value: f => f.planta.region, filter: 'select', width: '9rem' },
    { id: 'mwp', header: 'MWp', value: f => f.planta.mwp, sortValue: f => f.planta.mwp || 0, align: 'right', width: '5.5rem', filter: false },
    { id: 'ots', header: 'OTs', value: f => f.ots, sortValue: f => f.ots, align: 'right', width: '5rem', filter: false },
    { id: 'correctivas', header: 'Correctivas', value: f => f.correctivos, sortValue: f => f.correctivos, align: 'right', width: '7rem', filter: false },
    {
      id: 'cierre', header: 'Cierre', value: f => `${f.sla}%`, sortValue: f => f.sla, align: 'right', width: '6rem', filter: false,
      render: f => <span className={`font-semibold tabular-nums ${TONO_TEXTO[tonoCumplimiento(f.sla)]}`}>{f.sla}%</span>,
    },
  ];

  const CLIENTES_EJEMPLO: { name: string; plants: number; mwp: number; ots: number; sla: number; estado: string; tono: Tono }[] = [
    { name: 'ICAFAL', plants: 2, mwp: 265.0, ots: 28, sla: 100, estado: 'Controlado', tono: 'ok' },
    { name: 'BIWO', plants: 2, mwp: 162.0, ots: 93, sla: 98.92, estado: 'Observación leve', tono: 'warn' },
    { name: 'CVE', plants: 3, mwp: 31.2, ots: 237, sla: 94.51, estado: 'En observación', tono: 'warn' },
    { name: 'AGR', plants: 3, mwp: 405.0, ots: 60, sla: 80.0, estado: 'Planificado', tono: 'info' },
    { name: 'ECOM', plants: 0, mwp: 0.0, ots: 0, sla: 100, estado: 'Sin actividad', tono: 'neutral' },
  ];
  type FilaCliente = typeof CLIENTES_EJEMPLO[number];
  const columnasClientes: GridColumn<FilaCliente>[] = [
    { id: 'cliente', header: 'Cliente', value: c => c.name, canHide: false, render: c => <span className="font-medium text-accent underline-offset-2 hover:underline">{c.name}</span> },
    { id: 'plantas', header: 'Plantas', value: c => c.plants, align: 'right', width: '6rem' },
    { id: 'mwp', header: 'Capacidad (MWp)', value: c => c.mwp.toFixed(1), sortValue: c => c.mwp, align: 'right', width: '9rem' },
    { id: 'ots', header: 'OTs', value: c => c.ots, sortValue: c => c.ots, align: 'right', width: '6rem' },
    { id: 'sla', header: 'Cierre', value: c => `${c.sla}%`, sortValue: c => c.sla, align: 'right', width: '6.5rem' },
    { id: 'estado', header: 'Estado', value: c => c.estado, width: '10rem', render: c => <Badge tono={c.tono} punto>{c.estado}</Badge> },
  ];

  const MATRIZ_HH = [
    { name: 'Víctor León', h: [120, 0, 80, 40, 0], tot: 240 },
    { name: 'Eduardo Carvallo', h: [0, 110, 30, 10, 50], tot: 200 },
    { name: 'Daniel Godoy', h: [40, 0, 0, 0, 120], tot: 160 },
    { name: 'Cristián Barraza', h: [150, 0, 0, 0, 0], tot: 150 },
    { name: 'Rodrigo Cisterna', h: [0, 80, 40, 0, 0], tot: 120 },
  ];
  type FilaMatriz = typeof MATRIZ_HH[number];
  const PLANTAS_MATRIZ = ['Atacama', 'Santiago', 'Cantillana', 'Maule', 'Parral'];
  const columnasMatriz: GridColumn<FilaMatriz>[] = [
    { id: 'tecnico', header: 'Técnico', value: f => f.name },
    ...PLANTAS_MATRIZ.map((pl, i): GridColumn<FilaMatriz> => ({
      id: pl, header: pl, value: f => f.h[i] || '', sortValue: f => f.h[i], align: 'right', width: '6.5rem',
      render: f => (f.h[i] ? <span className="tabular-nums">{f.h[i]}</span> : <span className="text-ink-muted">—</span>),
    })),
    { id: 'total', header: 'Total HH', value: f => f.tot, sortValue: f => f.tot, align: 'right', width: '6.5rem', render: f => <span className="font-semibold tabular-nums">{f.tot}</span> },
  ];

  // Situación de la zona seleccionada (con los mismos cálculos de cierre por zona)
  const zonaSel = regionalMetrics.find(r => r.name === selectedZone);
  const slaZona = zonaSel ? zonaSel.sla : SLACompliance;
  const estadoZona = slaZona >= 90 ? 'Controlada' : slaZona >= 75 ? 'En observación' : 'Crítica';
  const tonoZona: Tono = slaZona >= 90 ? 'ok' : slaZona >= 75 ? 'warn' : 'danger';
  const capacidadZona = selectedZone === 'Global' ? totalCapacityMWp : plantas.filter(p => p.zona === selectedZone).reduce((acc, p) => acc + p.mwp, 0);

  const estadoSalud = healthScore >= 85 ? 'Óptimo' : healthScore >= 70 ? 'En observación' : 'Crítico';
  const tonoSalud: Tono = healthScore >= 85 ? 'ok' : healthScore >= 70 ? 'warn' : 'danger';

  const sinProgramar = biRecords.filter(o => !o.fechaProgramada).length;

  const porTipo = (filtro: (o: BIWorkOrderRecord) => boolean) => {
    const todos = biRecords.filter(filtro);
    const cerradas = todos.filter(o => esCerrada(o.estado)).length;
    return { total: todos.length, cerradas, pct: todos.length > 0 ? (cerradas / todos.length) * 100 : 0 };
  };
  const cierrePorTipo = [
    { etiqueta: 'Preventiva', ...porTipo(o => o.tipoWO === 'Preventiva') },
    { etiqueta: 'Correctiva', ...porTipo(o => o.tipoWO === 'Correctiva') },
    { etiqueta: 'HSE / LOTO', ...porTipo(o => o.tipoWO === 'HSE') },
    { etiqueta: 'Prioridad crítica', ...porTipo(o => o.prioridad === 'Crítica') },
  ];

  const mezclaHH = [
    { id: 'prev', etiqueta: 'Preventivo', pct: pctPreventiva, hh: hhPreventiva, meta: 60, color: 'bg-accent' },
    { id: 'corr', etiqueta: 'Correctivo', pct: pctCorrectiva, hh: hhCorrectiva, meta: 25, color: 'bg-info' },
    { id: 'hse', etiqueta: 'HSE / LOTO', pct: pctHse, hh: hhHse, meta: 15, color: 'bg-warn' },
    { id: 'otros', etiqueta: 'Otros', pct: pctAdmin, hh: hhAdmin, meta: null as number | null, color: 'bg-ink-subtle' },
  ];

  return (
    <div>
      <PageHeader
        titulo="Indicadores"
        migas={['Inicio', 'Indicadores']}
        acciones={
          <>
            <Button variant="primary" icon={<FileText />} onClick={() => setShowReportWizard(true)}>
              Generar reporte PDF
            </Button>
            {activeFiltersCount > 0 && (
              <>
                <Badge tono="warn">{activeFiltersCount === 1 ? '1 filtro activo' : `${activeFiltersCount} filtros activos`}</Badge>
                <Button variant="ghost" size="sm" onClick={resetAllFilters}>Quitar filtros</Button>
              </>
            )}
          </>
        }
      >
        <Tabs tabs={PESTANAS} value={activeTab} onChange={cambiarPestana} ariaLabel="Pestañas de indicadores" idPrefix="insight" />
      </PageHeader>

      <div role="note" className="mb-6 flex items-start gap-2.5 rounded-[var(--radius-card)] border border-warn/30 bg-warn/10 px-4 py-3 text-sm text-ink">
        <Info aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
        <p>
          <span className="font-semibold">Indicadores de referencia.</span>{' '}
          <span className="text-ink-muted">Combinan las OTs del piloto con datos de ejemplo de otras plantas y clientes; no son cifras oficiales de la operación.</span>
        </p>
      </div>

      <div role="tabpanel" id={panelId('insight', activeTab)} aria-labelledby={tabId('insight', activeTab)} className="space-y-6">

        {/* ── Vista general ───────────────────────────────────────────── */}
        {activeTab === 'landing' && (
          <>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <section aria-labelledby="insight-salud" className="flex flex-col items-center rounded-[var(--radius-card)] border border-line bg-surface p-5 text-center">
                <h3 id="insight-salud" className="self-start text-base font-semibold text-ink">Índice de salud O&M</h3>
                <div className="relative mt-4 h-36 w-36">
                  <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
                    <circle cx="50" cy="50" r="42" strokeWidth="9" fill="none" className="stroke-surface-raised" />
                    <circle
                      cx="50" cy="50" r="42" strokeWidth="9" fill="none" strokeLinecap="round"
                      className="stroke-accent"
                      strokeDasharray={263.9}
                      strokeDashoffset={263.9 - (263.9 * Math.max(0, Math.min(100, healthScore))) / 100}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="font-display text-4xl font-semibold tabular-nums text-ink">{healthScore}%</span>
                  </div>
                </div>
                <div className="mt-3"><Badge tono={tonoSalud} punto>{estadoSalud}</Badge></div>
                <p className="mt-3 max-w-xs text-sm text-ink-muted text-pretty">
                  Ponderación: 40% disponibilidad de plantas, 40% cumplimiento de cierre y 20% hallazgos HSE cerrados.
                </p>
              </section>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-2 xl:grid-cols-3">
                <Kpi titulo="Disponibilidad de plantas" valor={`${plantAvailability}%`} detalle={`${plantsUp} de ${activePlants} plantas operacionales`} tono="ok" />
                <Kpi titulo="Potencia comprometida" valor={`${compromisedMWp} MW`} detalle={`De ${totalCapacityMWp.toFixed(1)} MWp instalados`} tono="warn" />
                <Kpi titulo="Cumplimiento de cierre" valor={`${SLACompliance}%`} detalle="Meta contractual: 90%" tono={tonoCumplimiento(SLACompliance)} />
                <Kpi
                  titulo="Desviación de HH"
                  valor={`${desviacionHH > 0 ? '+' : ''}${fmt(desviacionHH)} HH`}
                  detalle={`HH registradas: ${fmt(hhReales)} · HH estimadas: ${fmt(hhEstimadas)}`}
                  tono={desviacionHH > 0 ? 'danger' : 'ok'}
                />
                <Kpi titulo="Hallazgos HSE abiertos" valor={String(hseAbiertos)} detalle="Abiertos o en revisión" tono={hseAbiertos > 0 ? 'danger' : 'ok'} />
                <Kpi titulo="Técnicos con alta carga" valor={String(overloadedStaff)} detalle="Sobre 80% de carga semanal" tono="info" />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Seccion titulo="Zonas" descripcion="Abre el resumen ejecutivo filtrado por zona.">
                <div className="grid grid-cols-3 gap-2">
                  {regions.map(z => (
                    <Button key={z} size="sm" onClick={() => { setSelectedZone(z); setActiveTab('resumen'); }}>{z}</Button>
                  ))}
                </div>
              </Seccion>
              <Seccion titulo="Clientes" descripcion="Abre el detalle del cliente.">
                <div className="grid grid-cols-2 gap-2">
                  {['ICAFAL', 'BIWO', 'CVE', 'AGR'].map(c => (
                    <Button key={c} size="sm" onClick={() => { setSelectedClient(c); setActiveTab('clientes'); }}>{c}</Button>
                  ))}
                </div>
              </Seccion>
              <Seccion titulo="OTs sin programar" descripcion={<><span className="font-semibold text-ink tabular-nums">{fmt(sinProgramar)}</span> órdenes de trabajo sin fecha programada.</>}>
                <Button size="sm" icon={<ChevronRight />} onClick={() => triggerNavigation('Workspace')}>Abrir Workspace</Button>
              </Seccion>
            </div>
          </>
        )}

        {/* ── Resumen ejecutivo ───────────────────────────────────────── */}
        {activeTab === 'resumen' && (
          <>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-ink">Desempeño por zona</h2>
                <p className="text-sm text-ink-muted">Comportamiento operacional general o de una zona.</p>
              </div>
              <Segmentado opciones={['Global', 'Norte', 'Centro', 'Sur']} valor={selectedZone} onCambio={setSelectedZone} etiqueta="Zona" />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Kpi
                titulo={selectedZone === 'Global' ? 'Situación general' : `Zona ${selectedZone}`}
                valor={estadoZona}
                detalle={zonaSel ? `${zonaSel.critical} OTs críticas abiertas · ${zonaSel.plants} plantas` : `${otsCriticas} OTs críticas abiertas`}
                tono={tonoZona}
              />
              <Kpi titulo="Órdenes de trabajo" valor={fmt(totalOts)} detalle={`Cerradas: ${fmt(otsCerradas)} · Pendientes: ${fmt(otsAbiertas)}`} tono="neutral" />
              <Kpi titulo="Cumplimiento de cierre" valor={`${SLACompliance}%`} detalle="Meta contractual: 90%" tono={tonoCumplimiento(SLACompliance)} />
              <Kpi titulo="Potencia en riesgo" valor={`${compromisedMWp} MW`} detalle={`Por OTs abiertas · de ${capacidadZona.toFixed(1)} MWp instalados`} tono="warn" />
            </div>

            <div>
              <h3 className="mb-2 text-base font-semibold text-ink">Órdenes de trabajo</h3>
              <DataGrid
                rows={filteredRecords}
                columns={columnasOTs}
                rowKey={r => r.id}
                caption="Órdenes de trabajo incluidas en los indicadores"
                onRowClick={r => triggerNavigation('OTs', { search: r.woNum })}
                rowLabel={r => `Abrir OT ${r.woNum} en Órdenes de trabajo`}
                rowTone={r => (r.isOverdue ? 'danger' : r.hold ? 'warn' : undefined)}
                minWidth="1100px"
                barra={<span className="text-sm text-ink-muted tabular-nums">{fmt(filteredRecords.length)} registros</span>}
              />
            </div>
          </>
        )}

        {/* ── Cumplimiento OT ─────────────────────────────────────────── */}
        {activeTab === 'cumplimiento' && (
          <>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <Seccion titulo="Cumplimiento de cierre" descripcion="OTs cerradas sobre el total del período.">
                <div className="font-display text-5xl font-semibold tabular-nums text-ink">{SLACompliance}%</div>
                <div className="mt-4"><Barra etiqueta="Cumplimiento actual" pct={SLACompliance} tono={tonoCumplimiento(SLACompliance)} /></div>
                <p className="mt-2 text-xs text-ink-muted">Meta contractual: 90%</p>
              </Seccion>

              <Seccion titulo="Cierre por tipo de actividad" descripcion="Porcentaje de OTs cerradas de cada tipo." className="lg:col-span-2">
                <div className="space-y-4">
                  {cierrePorTipo.map(t => (
                    <Barra key={t.etiqueta} etiqueta={t.etiqueta} pct={t.pct} detalle={`· ${fmt(t.cerradas)} de ${fmt(t.total)}`} />
                  ))}
                </div>
              </Seccion>
            </div>

            <div>
              <h3 className="mb-2 text-base font-semibold text-ink">Cumplimiento por prioridad</h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {['Crítica', 'Alta', 'Media', 'Baja'].map(prio => {
                  const prioRecs = biRecords.filter(r => r.prioridad === prio);
                  const prioClosed = prioRecs.filter(r => esCerrada(r.estado)).length;
                  const prioSla = prioRecs.length > 0 ? Math.round((prioClosed / prioRecs.length) * 100) : 100;
                  return (
                    <React.Fragment key={prio}>
                    <Kpi
                      titulo={`Prioridad ${prio.toLowerCase()} · ${prioSla}% cerradas`}
                      valor={`${fmt(prioRecs.length)} OTs`}
                      detalle={`Cerradas: ${fmt(prioClosed)} · Pendientes: ${fmt(prioRecs.length - prioClosed)}`}
                      tono={tonoCumplimiento(prioSla)}
                    />
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {/* ── HH y recursos ───────────────────────────────────────────── */}
        {activeTab === 'hh' && (
          <>
            <p className="text-sm text-ink-muted text-pretty">
              Las HH vienen de la planificación, del registro en terreno o de estimaciones. Son referenciales: no sirven para remuneraciones ni control de asistencia hasta que supervisión las valide.
            </p>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Kpi titulo="HH estimadas" valor={fmt(hhEstimadas)} detalle="Según la planificación" tono="neutral" />
              <Kpi titulo="HH registradas" valor={fmt(hhReales)} detalle="Informadas en las OTs" tono="info" />
              <Kpi
                titulo="Desviación"
                valor={`${desviacionHH > 0 ? '+' : ''}${fmt(desviacionHH)} HH`}
                detalle={`Confiabilidad del dato: alta (88%) · HH con permiso aprobado: ${fmt(biRecords.filter(o => o.ptwEstado === 'Aprobado').reduce((acc, o) => acc + o.hhRegistradas, 0))}`}
                tono={desviacionHH > 0 ? 'danger' : 'ok'}
              />
            </div>

            <div>
              <h3 className="text-base font-semibold text-ink">HH por técnico y planta</h3>
              <p className="mb-2 text-sm text-ink-muted">HH reportadas en el período.</p>
              <DataGrid
                rows={MATRIZ_HH}
                columns={columnasMatriz}
                rowKey={f => f.name}
                caption="HH reportadas por técnico y planta"
                mostrarFiltros={false}
                mostrarSelectorColumnas={false}
                minWidth="720px"
              />
            </div>

            <div>
              <h3 className="mb-2 text-base font-semibold text-ink">Confiabilidad de las HH</h3>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <Kpi titulo="Alta confianza (sobre 80%)" valor="280 HH" detalle="Validadas con firma de cierre" tono="ok" />
                <Kpi titulo="Confianza media (50% a 80%)" valor="140 HH" detalle="Estimadas según asignación histórica" tono="warn" />
                <Kpi titulo="Baja confianza (bajo 50%)" valor="50 HH" detalle="Sin bitácora técnica ni repuestos registrados" tono="danger" />
              </div>
            </div>
          </>
        )}

        {/* ── Ranking de plantas ──────────────────────────────────────── */}
        {activeTab === 'ranking' && (
          <div>
            <h2 className="text-lg font-semibold text-ink">Ranking de plantas por cumplimiento de cierre</h2>
            <p className="mb-3 text-sm text-ink-muted">Ordenadas de mayor a menor cumplimiento. Abra una fila para ver sus OTs.</p>
            <DataGrid
              rows={filasRanking}
              columns={columnasRanking}
              rowKey={f => f.planta.id}
              caption="Ranking de plantas por cumplimiento de cierre"
              onRowClick={f => triggerNavigation('OTs', { plantaNombre: f.planta.name })}
              rowLabel={f => `Ver OTs de ${f.planta.name}`}
              minWidth="980px"
            />
          </div>
        )}

        {/* ── Clientes ────────────────────────────────────────────────── */}
        {activeTab === 'clientes' && (
          !selectedClient ? (
            <div>
              <h2 className="text-lg font-semibold text-ink">Cumplimiento por cliente</h2>
              <p className="mb-3 text-sm text-ink-muted">Seleccione un cliente para ver su detalle.</p>
              <DataGrid
                rows={CLIENTES_EJEMPLO}
                columns={columnasClientes}
                rowKey={c => c.name}
                caption="Cumplimiento por cliente"
                onRowClick={c => setSelectedClient(c.name)}
                rowLabel={c => `Ver detalle de ${c.name}`}
                mostrarFiltros={false}
                mostrarSelectorColumnas={false}
                minWidth="720px"
              />
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Button variant="ghost" size="sm" icon={<ArrowLeft />} onClick={() => setSelectedClient(null)}>Volver a clientes</Button>
                  <h2 className="text-lg font-semibold text-ink">{nombreCliente(selectedClient)}</h2>
                </div>
              </div>

              {selectedClient === 'ICAFAL' && (
                <>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    <Kpi titulo="Estado del contrato" valor="Controlado" detalle="100% de cumplimiento en las 28 órdenes del período" tono="ok" />
                    <Kpi titulo="Órdenes de trabajo" valor="28" detalle="22 preventivas · 6 correctivas" tono="neutral" />
                    <Kpi titulo="Cumplimiento de cierre" valor="100%" detalle="Sin desviaciones contractuales" tono="ok" />
                  </div>
                  <Seccion titulo="Actividad del período">
                    <p className="text-sm leading-relaxed text-ink-muted text-pretty">
                      Las 28 órdenes de trabajo fueron ejecutadas por la brigada de Víctor León y Eduardo Carvallo. El mantenimiento preventivo anual en Atacama se cerró en plazo, con el informe de termografía completo. No hay bloqueos logísticos ni incidentes HSE en los activos del contrato.
                    </p>
                  </Seccion>
                </>
              )}

              {selectedClient === 'BIWO' && (
                <>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    <Kpi titulo="Estado del servicio" valor="Observación leve" detalle="1 orden de trabajo atrasada de 93" tono="warn" />
                    <Kpi titulo="Órdenes de trabajo" valor="93" detalle="92 cerradas · 1 en ejecución" tono="neutral" />
                    <Kpi titulo="Cumplimiento de cierre" valor="98,92%" detalle="Sobre el 90% contractual" tono="ok" />
                  </div>
                  <Seccion titulo="OT atrasada">
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] border border-line bg-surface-raised px-4 py-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-ink"><span className="font-mono">BIW-93</span> · Mantenimiento trimestral de inversores</div>
                        <div className="text-xs text-ink-muted">Daniel Godoy · Zona Centro · Esperando repuesto (fusible)</div>
                      </div>
                      <Badge tono="danger" punto>Atrasada</Badge>
                    </div>
                  </Seccion>
                </>
              )}

              {selectedClient === 'CVE' && (
                <>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    <Kpi titulo="Estado del contrato" valor="En observación" detalle="13 correctivas atrasadas de 237. Requiere atención de la jefatura." tono="warn" />
                    <Kpi titulo="OTs atrasadas" valor="13" detalle="224 ejecutadas y cerradas" tono="danger" />
                    <Kpi titulo="Cumplimiento de cierre" valor="94,51%" detalle="Cerca del límite del estándar" tono="warn" />
                  </div>
                  <Seccion titulo="Plantas con atraso">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="rounded-[var(--radius-control)] border border-line bg-surface-raised p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-ink">Planta Clementina</span>
                          <Badge tono="warn" punto>Correctivas atrasadas</Badge>
                        </div>
                        <p className="mt-2 text-sm text-ink-muted">8 correctivas en ruta por reparación de cableado DC e inversores Sungrow SG250.</p>
                      </div>
                      <div className="rounded-[var(--radius-control)] border border-line bg-surface-raised p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-ink">Planta Liquidámbar</span>
                          <Badge tono="warn" punto>Comunicación RS-485</Badge>
                        </div>
                        <p className="mt-2 text-sm text-ink-muted">5 correctivas en ruta por desconexión del anillo de fibra óptica interno del parque.</p>
                      </div>
                    </div>
                  </Seccion>
                </>
              )}

              {selectedClient === 'AGR' && (
                <>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <Kpi titulo="Cumplimiento acumulado" valor="80%" detalle="Bajo la meta de 90%" tono="warn" />
                    <Kpi titulo="Cerradas" valor="48" detalle="Órdenes de trabajo" tono="ok" />
                    <Kpi titulo="Programadas" valor="8" detalle="Órdenes de trabajo" tono="info" />
                    <Kpi titulo="Detenidas" valor="4" detalle="Órdenes de trabajo" tono="danger" />
                  </div>
                  <Seccion titulo="Cumplimiento por planta">
                    <div className="space-y-4">
                      <Barra etiqueta="Pozo de Almonte 2" pct={100} detalle="· 0% de atraso" tono="ok" />
                      <Barra etiqueta="Pozo de Almonte 3" pct={85} detalle="· 15% de atraso" tono="warn" />
                      <Barra etiqueta="Calama Solar 3" pct={60} detalle="· 40% de atraso, esperando LOTO" tono="danger" />
                    </div>
                  </Seccion>
                </>
              )}

              {selectedClient === 'ECOM' && (
                <div className="mx-auto max-w-xl rounded-[var(--radius-card)] border border-line bg-surface p-10 text-center">
                  <Inbox aria-hidden="true" className="mx-auto h-10 w-10 text-ink-subtle" />
                  <h3 className="mt-3 text-base font-semibold text-ink">Cliente sin actividad</h3>
                  <p className="mt-1 text-sm text-ink-muted text-pretty">
                    ECOM está registrado en el maestro, pero no tiene órdenes de trabajo activas, programadas ni históricas en el período.
                  </p>
                </div>
              )}

              {!['ICAFAL', 'BIWO', 'CVE', 'AGR', 'ECOM'].includes(selectedClient) && (
                <p className="text-sm text-ink-muted">No hay un detalle preparado para este cliente.</p>
              )}
            </div>
          )
        )}

        {/* ── HH por tipo de OT ───────────────────────────────────────── */}
        {activeTab === 'hhmix' && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Seccion titulo="Metas de la dirección" descripcion="60% preventivo; el resto se reparte entre correctivo (25%) y HSE / LOTO (15%).">
              <table className="w-full text-sm">
                <caption className="sr-only">Distribución actual de HH frente a la meta</caption>
                <thead>
                  <tr className="border-b border-line text-xs text-ink-muted">
                    <th scope="col" className="py-2 text-left font-semibold">Tipo</th>
                    <th scope="col" className="py-2 text-right font-semibold">Actual</th>
                    <th scope="col" className="py-2 text-right font-semibold">Meta</th>
                  </tr>
                </thead>
                <tbody>
                  {mezclaHH.filter(m => m.meta !== null).map(m => (
                    <tr key={m.id} className="border-b border-line last:border-b-0">
                      <th scope="row" className="py-2 text-left font-normal text-ink">
                        <span className="inline-flex items-center gap-2"><span aria-hidden="true" className={`h-2.5 w-2.5 rounded-sm ${m.color}`} />{m.etiqueta}</span>
                      </th>
                      <td className="py-2 text-right font-semibold tabular-nums text-ink">{m.pct}%</td>
                      <td className="py-2 text-right tabular-nums text-ink-muted">{m.meta}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Seccion>

            <Seccion
              titulo="Distribución de HH por tipo de OT"
              descripcion="HH registradas en cada OT; si una OT aún no tiene registro se usan sus HH planificadas."
              className="lg:col-span-2"
            >
              <div className="flex h-8 w-full gap-0.5 overflow-hidden rounded-[var(--radius-control)]" role="img"
                aria-label={mezclaHH.map(m => `${m.etiqueta} ${m.pct}%`).join(', ')}>
                {mezclaHH.filter(m => m.pct > 0).map(m => (
                  <div key={m.id} className={`flex h-full items-center justify-center ${m.color}`} style={{ width: `${m.pct}%` }} title={`${m.etiqueta}: ${m.pct}%`}>
                    {m.pct >= 8 && <span className="text-xs font-semibold tabular-nums text-page">{m.pct}%</span>}
                  </div>
                ))}
              </div>
              <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
                {mezclaHH.map(m => (
                  <li key={m.id} className="flex items-start gap-2">
                    <span aria-hidden="true" className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-sm ${m.color}`} />
                    <div>
                      <div className="text-sm font-medium text-ink">{m.etiqueta} <span className="tabular-nums">{m.pct}%</span></div>
                      <div className="text-xs text-ink-muted tabular-nums">{fmt(m.hh)} HH</div>
                    </div>
                  </li>
                ))}
              </ul>
            </Seccion>
          </div>
        )}

        {/* ── Reporte gerencial ───────────────────────────────────────── */}
        {activeTab === 'gerencia' && (
          <Seccion
            titulo="Reporte gerencial con IA"
            descripcion="El asistente responde con los indicadores de esta pantalla. Revise la respuesta antes de usarla en una decisión."
          >
            <div className="space-y-3">
              <div>
                <p className="mb-2 text-xs font-medium text-ink-muted">Preguntas frecuentes</p>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" disabled={isAiLoading} onClick={() => handlePreconfiguredQuestion('status_equipo')}>Estado del equipo O&M</Button>
                  <Button size="sm" disabled={isAiLoading} onClick={() => handlePreconfiguredQuestion('zonas_carga')}>¿Qué zonas tienen más carga?</Button>
                  <Button size="sm" disabled={isAiLoading} onClick={() => handlePreconfiguredQuestion('plantas_criticas')}>¿Qué plantas están críticas?</Button>
                  <Button size="sm" disabled={isAiLoading} onClick={() => handlePreconfiguredQuestion('temas_escalar')}>¿Qué temas hay que escalar?</Button>
                </div>
              </div>

              <form onSubmit={handleCustomQuestionSubmit} className="flex gap-2 border-t border-line pt-3">
                <label htmlFor="insight-pregunta" className="sr-only">Pregunta para el asistente</label>
                <input
                  id="insight-pregunta"
                  type="text"
                  placeholder="Escriba otra pregunta sobre la operación"
                  value={customQuestion}
                  onChange={(e) => setCustomQuestion(e.target.value)}
                  className={`${inputClass} min-h-11 flex-1`}
                />
                <Button type="submit" variant="primary" icon={<Send />} disabled={isAiLoading || !customQuestion.trim()}>Preguntar</Button>
              </form>

              <div aria-live="polite" className="min-h-[220px] rounded-[var(--radius-control)] border border-line bg-surface-raised p-5 text-sm leading-relaxed text-ink select-text">
                {isAiLoading ? (
                  <div className="flex flex-col items-center justify-center gap-3 py-10 text-ink-muted">
                    <RefreshCw aria-hidden="true" className="h-5 w-5 animate-spin text-accent" />
                    <span>Preparando el reporte con los indicadores actuales…</span>
                  </div>
                ) : aiAnswer ? (
                  <div className="space-y-2">
                    {aiAnswer.split('\n').map((line, idx) => {
                      if (line.startsWith('###')) {
                        return <h4 key={idx} className="mt-3 border-b border-line pb-1.5 text-sm font-semibold text-ink first:mt-0">{line.replace(/^#+\s*/, '')}</h4>;
                      }
                      const negritas = (t: string) => t.split('**').map((p, i) => (i % 2 === 1 ? <strong key={i} className="font-semibold">{p}</strong> : p));
                      if (line.startsWith('* ') || line.startsWith('- ')) {
                        return <div key={idx} className="border-l-2 border-line pl-3 text-ink">{negritas(line.slice(2))}</div>;
                      }
                      if (!line.trim()) return null;
                      return <p key={idx} className="text-ink">{negritas(line)}</p>;
                    })}
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2 py-12 text-center text-ink-muted">
                    <Sparkles aria-hidden="true" className="h-5 w-5 text-accent" />
                    <span>Elija una pregunta o escriba la suya para generar el reporte.</span>
                  </div>
                )}
              </div>
            </div>
          </Seccion>
        )}
      </div>

      {showReportWizard && (
        <AsistenteReporte
          tipo={wizardReportType}
          onTipo={setWizardReportType}
          cliente={wizardClient}
          onCliente={setWizardClient}
          zona={wizardZone}
          onZona={setWizardZone}
          planta={wizardPlant}
          onPlanta={setWizardPlant}
          plantas={plantas}
          onCerrar={() => setShowReportWizard(false)}
          onVistaPrevia={() => { setShowReportWizard(false); setShowPrintPreview(true); }}
        />
      )}

      {showPrintPreview && createPortal(
        <div className="insight-print-overlay fixed inset-0 z-[9999] overflow-y-auto bg-page p-4 md:p-8">
          <InsightReportPrintView
            reportType={wizardReportType}
            selectedClient={wizardClient}
            selectedZone={wizardZone}
            selectedPlant={wizardPlant}
            plantas={plantas}
            ots={ots}
            findings={findings}
            planificacion={planificacion}
            onClose={() => setShowPrintPreview(false)}
          />
        </div>,
        document.body
      )}
    </div>
  );
}

type TipoReporte = 'ejecutivo' | 'cliente' | 'zona' | 'planta' | 'hh' | 'mensual';

/** Diálogo para elegir el reporte PDF. */
function AsistenteReporte({ tipo, onTipo, cliente, onCliente, zona, onZona, planta, onPlanta, plantas, onCerrar, onVistaPrevia }: {
  tipo: TipoReporte; onTipo: (t: TipoReporte) => void;
  cliente: string | null; onCliente: (c: string | null) => void;
  zona: string; onZona: (z: string) => void;
  planta: string | null; onPlanta: (p: string | null) => void;
  plantas: Planta[];
  onCerrar: () => void; onVistaPrevia: () => void;
}) {
  const tituloId = useId();
  const cajaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null;
    cajaRef.current?.querySelector<HTMLElement>('select, button')?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar(); };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); previo?.focus?.(); };
  }, [onCerrar]);

  return (
    <div className="fixed inset-0 z-[999] flex items-center justify-center bg-black/50 p-4" onMouseDown={e => { if (e.target === e.currentTarget) onCerrar(); }}>
      <div ref={cajaRef} role="dialog" aria-modal="true" aria-labelledby={tituloId} className="w-full max-w-lg overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h2 id={tituloId} className="text-lg font-semibold text-ink">Generar reporte PDF</h2>
            <p className="text-sm text-ink-muted">Elija el tipo de reporte y revise la vista previa antes de imprimir.</p>
          </div>
          <Button variant="ghost" size="sm" icon={<X />} aria-label="Cerrar" onClick={onCerrar} />
        </div>

        <div className="space-y-4 px-5 py-5">
          <Field label="Tipo de reporte">
            {(id: string) => (
              <select id={id} value={tipo} onChange={(e) => onTipo(e.target.value as TipoReporte)} className={selectClass}>
                <option value="ejecutivo">Reporte ejecutivo O&M (interno)</option>
                <option value="cliente">Reporte para cliente (cumplimiento y avance)</option>
                <option value="zona">Desempeño por zona</option>
                <option value="planta">Reporte técnico de planta</option>
                <option value="hh">HH y recursos</option>
                <option value="mensual">Cierre mensual consolidado</option>
              </select>
            )}
          </Field>

          {tipo === 'cliente' && (
            <Field label="Cliente">
              {(id: string) => (
                <select id={id} value={cliente || ''} onChange={(e) => onCliente(e.target.value || null)} className={selectClass}>
                  {['BIWO', 'ICAFAL', 'CVE', 'AGR', 'ECOM'].map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              )}
            </Field>
          )}

          {tipo === 'zona' && (
            <Field label="Zona">
              {(id: string) => (
                <select id={id} value={zona} onChange={(e) => onZona(e.target.value)} className={selectClass}>
                  <option value="Norte">Zona Norte</option>
                  <option value="Centro">Zona Centro</option>
                  <option value="Sur">Zona Sur</option>
                </select>
              )}
            </Field>
          )}

          {tipo === 'planta' && (
            <Field label="Planta">
              {(id: string) => (
                <select id={id} value={planta || ''} onChange={(e) => onPlanta(e.target.value || null)} className={selectClass}>
                  {plantas.map((p) => <option key={p.id} value={p.name}>{p.name} ({p.region})</option>)}
                </select>
              )}
            </Field>
          )}

          <p className="text-sm text-ink-muted">El reporte solo lee los indicadores; no modifica OTs, permisos ni inventario.</p>
        </div>

        <div className="flex justify-end gap-2 border-t border-line px-5 py-4">
          <Button onClick={onCerrar}>Cancelar</Button>
          <Button variant="primary" icon={<Printer />} onClick={onVistaPrevia}>Ver vista previa</Button>
        </div>
      </div>
    </div>
  );
}
