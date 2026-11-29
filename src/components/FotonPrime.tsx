/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Brain,
  BarChart2,
  AlertTriangle,
  Play,
  RotateCcw,
  Truck,
  Users,
  CheckCircle,
  Info
} from 'lucide-react';
import { OT, Planta, RecursoPersona, Vehiculo, Repuesto, Herramienta } from '../types';
import PageHeader from './ui/PageHeader';
import Button from './ui/Button';
import Tabs, { panelId, tabId } from './ui/Tabs';
import { Badge, type Tono } from './ui/StatusBadge';

interface FotonPrimeProps {
  ots: OT[];
  plantas: Planta[];
  personas: RecursoPersona[];
  vehiculos: Vehiculo[];
  repuestos: Repuesto[];
  herramientas: Herramienta[];
}

export default function FotonPrime({
  ots,
  plantas,
  personas,
  vehiculos,
  repuestos,
  herramientas
}: FotonPrimeProps) {
  const [activeAnalysisMode, setActiveAnalysisMode] = useState<string>('logistica'); // 'logistica' | 'recursos' | 'riesgos' | 'disponibilidad'
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [analysisProgress, setAnalysisProgress] = useState<number>(0);
  const [analysisResult, setAnalysisResult] = useState<any | null>(null);

  const startAnalysis = () => {
    setIsAnalyzing(true);
    setAnalysisProgress(0);
    setAnalysisResult(null);

    const interval = setInterval(() => {
      setAnalysisProgress((prev) => {
        if (prev >= 100) {
          clearInterval(interval);
          generateAnalysisReport();
          return 100;
        }
        return prev + 25;
      });
    }, 400);
  };

  const generateAnalysisReport = () => {
    setIsAnalyzing(false);

    if (activeAnalysisMode === 'logistica') {
      // Análisis Logística
      const vehiculosEnRuta = vehiculos.filter(v => v.estado === 'En ruta' || v.estado === 'En planta').length;
      const vehiculosBloqueados = vehiculos.filter(v => v.estado === 'Bloqueado' || v.estado === 'Mantención vehículo').length;
      const totalRutasActivas = vehiculos.filter(v => v.rutaSimulada).length;

      setAnalysisResult({
        title: 'Eficiencia de flota y logística en terreno',
        summary: 'La flota operada muestra una tasa de disponibilidad media con focos de ineficiencia por falta de coordinación horaria. Se detectan traslados duplicados hacia zonas norte y centro.',
        insights: [
          `Se identifican ${vehiculosEnRuta} vehículos activos en terreno y ${vehiculosBloqueados} inactivos por mantenimiento preventivo del móvil.`,
          `Zona Centro presenta la mayor concentración de rutas activas (${totalRutasActivas}), requiriendo optimización de despacho agrupado.`,
          'Recomendación: Implementar ruteo consolidado para OTs preventivas adyacentes para reducir el consumo de combustible en un 18%.',
          'Alerta: El móvil patente KOPX-42 reporta viaje hacia Atacama Solar sin el kit de herramientas termográficas completo. Riesgo de inspección trunca.'
        ],
        kpis: [
          { label: 'Eficiencia Despacho', value: '82%', status: 'nominal' },
          { label: 'HH en Ruta / HH Operativas', value: '2.4 hrs', status: 'alerta' },
          { label: 'Huella de Carbono Diaria', value: '240 kg CO2', status: 'nominal' }
        ]
      });
    } else if (activeAnalysisMode === 'recursos') {
      // Análisis de Recursos Humanos
      const personasCargaAlta = personas.filter(p => p.cargaSemanal > 80).length;
      const totalHhPlanificadas = personas.reduce((acc, p) => acc + p.hhPlanificadas, 0);

      setAnalysisResult({
        title: 'Carga de trabajo y HH',
        summary: 'Se visualiza una asimetría marcada en la asignación de actividades semanales. Un porcentaje acotado del equipo de supervisión concentra el grueso de las HH complejas.',
        insights: [
          `Existen ${personasCargaAlta} técnicos de terreno con sobrecarga laboral crítica (>80% de su carga útil semanal).`,
          `Total horas hombre planificadas para este período: ${totalHhPlanificadas} HH.`,
          'El rol de "Supervisor de Terreno" es el cuello de botella actual de la operación, bloqueando el cierre oportuno de OTs preventivas en Santiago Solar.',
          'Recomendación: Redistribuir 15 HH preventivas de Alejandro Rojas hacia ingenieros de apoyo locales en Zona Centro.',
          'Brecha Técnica: Se detecta falta de acreditación en Altura Física vigente para 2 técnicos asignados a la inspección de trackers en Pelícano Solar.'
        ],
        kpis: [
          { label: 'Saturación Promedio', value: '74%', status: 'nominal' },
          { label: 'HH Balanceadas', value: '45 HH', status: 'excelente' },
          { label: 'Brechas de Competencia', value: '2 alertas', status: 'critico' }
        ]
      });
    } else if (activeAnalysisMode === 'riesgos') {
      // Análisis de Riesgos, Bloqueos e Integridad de Terreno v0.1.2B
      const otsBloqueadas = ots.filter(o => o.bloqueada || o.estado === 'Bloqueada').length;
      const repuestosSinStock = repuestos.filter(r => r.stockSimulado === 0).length;
      const totalEvidencias = ots.reduce((acc, curr) => acc + (curr.evidencePack?.length || 0), 0);
      const propuestasCierre = ots.filter(o => o.propuestaCierreTerreno || o.estado === 'Lista para revisión').length;
      const totalOts = ots.length;
      const progressSum = ots.reduce((acc, curr) => acc + (curr.avance || 0), 0);
      const avgChecklistProgress = totalOts > 0 ? Math.round(progressSum / totalOts) : 0;

      setAnalysisResult({
        title: 'Trazabilidad, bloqueos en terreno e integridad de evidencias',
        summary: `La operación en terreno reporta actualmente ${otsBloqueadas} bloqueos activos que alargan el tiempo de reparación. No obstante, se registra una alta adherencia al registro de evidencias, registrando ${totalEvidencias} evidencias fotográficas completadas para soporte documental contractual.`,
        insights: [
          `Se registran ${otsBloqueadas} bloqueos activos reportados desde terreno que requieren acción de descarte inmediato por repuestos o herramientas.`,
          `El equipo de campo ha recopilado e integrado un total de ${totalEvidencias} registros de evidencia fotográfica (antes/durante/después).`,
          `Existen ${propuestasCierre} propuestas de cierre técnico pendientes de validación final por los Supervisores de Terreno en el panel móvil.`,
          `El avance de checklist consolidado a nivel nacional de las OTs activas alcanza el ${avgChecklistProgress}%, demostrando un avance riguroso en el cumplimiento de tareas.`
        ],
        kpis: [
          { label: 'Bloqueos de Sitio', value: `${otsBloqueadas} Activos`, status: otsBloqueadas > 0 ? 'critico' : 'excelente' },
          { label: 'Evidencias Recibidas', value: `${totalEvidencias} Archivos`, status: totalEvidencias > 0 ? 'excelente' : 'alerta' },
          { label: 'Cierres Pendientes', value: `${propuestasCierre} Solicitudes`, status: propuestasCierre > 0 ? 'alerta' : 'excelente' }
        ]
      });
    } else if (activeAnalysisMode === 'disponibilidad') {
      // Análisis de Disponibilidad e Inversores
      const plantasBajoRendimiento = plantas.filter(p => p.estado === 'Limitada' || p.estado === 'Fuera de Servicio').length;

      setAnalysisResult({
        title: 'Generación y disponibilidad',
        summary: 'Las plantas del portafolio se comportan estables dentro de la curva de radiación de la estación invernal, con variaciones leves en Zona Centro debido a nubosidad parcial.',
        insights: [
          `Se detectan ${plantasBajoRendimiento} plantas solares operando bajo la curva de rendimiento simulado esperado para el día.`,
          'La planta Maule Solar muestra un delta de degradación del 4.2% por ensuciamiento acumulado de módulos en bloques 3 y 4.',
          'Recomendación: Adelantar la campaña de lavado de módulos en Maule Solar utilizando el camión aljibe de Zona Sur.',
          'Diagnóstico Predictivo: El transformador principal de Santiago Solar reporta aumento progresivo de temperatura de aceite (+2.8°C sobre media). Se sugiere inspección termográfica aérea inmediata.'
        ],
        kpis: [
          { label: 'PR Promedio Portafolio', value: '81.4%', status: 'nominal' },
          { label: 'Disponibilidad Técnica', value: '98.2%', status: 'excelente' },
          { label: 'Pérdida por suciedad', value: '2.1%', status: 'alerta' }
        ]
      });
    } else {
      // Análisis de Aseguramiento de Calidad y Cierre (v0.1.2C)
      const otsCerradas = ots.filter(o => o.estado === 'Cerrada').length;
      const otsDevueltas = ots.filter(o => o.estado === 'Devuelta a ejecución').length;
      const otsPendientes = ots.filter(o => ['Lista para revisión', 'En revisión Supervisor', 'En revisión Coordinador', 'En revisión HSE', 'En revisión Calidad', 'Pendiente aprobación Jefe O&M'].includes(o.estado)).length;
      const totalHhEstimadas = ots.reduce((acc, o) => acc + (o.hhEstimadas || 0), 0);
      const totalHhReales = ots.reduce((acc, o) => acc + (o.hhReales || 0), 0);
      const deltaHh = totalHhReales - totalHhEstimadas;

      setAnalysisResult({
        title: 'Calidad de los cierres',
        summary: `Se revisó la cola de cierres detectando ${otsCerradas} OTs con acreditación formal finalizada. Se observa un volumen de ${otsPendientes} solicitudes en revisión por supervisión, y un índice de devolución a campo de ${otsDevueltas} órdenes por brechas de evidencia o firma AST.`,
        insights: [
          `Auditoría Documental: Un total de ${otsCerradas} órdenes de trabajo han completado el circuito de 4 validaciones (HSE, Calidad, Supervisor, Coordinador, Jefe O&M).`,
          `Bandeja de Devoluciones: ${otsDevueltas} órdenes se encuentran en estado "Devuelta a ejecución" en terreno. Principal causa detectada: Evidencia fotográfica insuficiente en inversores o firma AST.`,
          `Desviación Operativa de HH: Se registra un total de ${totalHhReales} HH reportadas ejecutadas frente a ${totalHhEstimadas} HH estimadas (Delta Neto de ${deltaHh >= 0 ? '+' : ''}${deltaHh} HH).`,
          'Recomendación Predictiva de Calidad: Configurar un umbral de pre-auditoría automática para pre-validar que la firma AST y un mínimo de 2 fotos existan antes de permitir al técnico proponer el cierre.'
        ],
        kpis: [
          { label: 'Tasa Aprobación Cierre', value: `${otsCerradas + otsPendientes > 0 ? Math.round((otsCerradas / (otsCerradas + otsDevueltas + otsPendientes)) * 100) : 100}%`, status: otsDevueltas > 0 ? 'alerta' : 'excelente' },
          { label: 'OTs en revisión', value: `${otsPendientes} OTs`, status: otsPendientes > 3 ? 'alerta' : 'nominal' },
          { label: 'Desviación HH Neta', value: `${deltaHh >= 0 ? '+' : ''}${deltaHh} HH`, status: Math.abs(deltaHh) > 20 ? 'critico' : 'nominal' }
        ]
      });
    }
  };


  const TONO_KPI: Record<string, Tono> = {
    critico: 'danger',
    alerta: 'warn',
    excelente: 'ok',
    nominal: 'info',
  };

  const ETIQUETA_KPI: Record<string, string> = {
    critico: 'Crítico',
    alerta: 'Alerta',
    excelente: 'Bien',
    nominal: 'Normal',
  };

  const MODOS: { id: string; label: string; descripcion: string; icon: React.ReactNode }[] = [
    { id: 'logistica', label: 'Logística', descripcion: 'Flota, rutas, combustible y tiempos de traslado.', icon: <Truck /> },
    { id: 'recursos', label: 'Horas hombre', descripcion: 'Carga de trabajo, roles, competencias y balance del personal.', icon: <Users /> },
    { id: 'riesgos', label: 'Riesgos y bloqueos', descripcion: 'OTs bloqueadas, repuestos sin stock y evidencias en terreno.', icon: <AlertTriangle /> },
    { id: 'disponibilidad', label: 'Generación', descripcion: 'Pérdidas de generación, rendimiento (PR) e inversores con fallas.', icon: <BarChart2 /> },
    { id: 'cierre', label: 'Calidad de cierre', descripcion: 'Firmas, evidencias de terreno y desviación de HH.', icon: <CheckCircle /> },
  ];

  const modoActivo = MODOS.find(m => m.id === activeAnalysisMode) ?? MODOS[0];

  return (
    <div className="space-y-6">
      <PageHeader titulo="FOTON PRIME O&M IA" migas={['Inicio', 'FOTON PRIME O&M IA']}>
        <p className="text-sm text-ink-muted">
          Asistente de análisis: revisa OTs, flota, horas hombre e inventario y propone alertas y recomendaciones.
        </p>
        <p className="mt-3 flex items-start gap-2 rounded-[var(--radius-control)] border border-info/30 bg-info/10 px-3 py-2 text-sm text-ink">
          <Info aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-info" />
          <span>
            Análisis de ejemplo: los conteos salen de los datos cargados, pero las recomendaciones y algunos indicadores son textos de muestra. Aún no hay un modelo de IA conectado.
          </span>
        </p>
      </PageHeader>

      <div className="space-y-3">
        <Tabs
          tabs={MODOS.map(m => ({ id: m.id, label: m.label, icon: m.icon }))}
          value={activeAnalysisMode}
          onChange={(id) => {
            setActiveAnalysisMode(id);
            setAnalysisResult(null);
          }}
          ariaLabel="Tipo de análisis"
          idPrefix="foton"
        />
        <p className="text-sm text-ink-muted">{modoActivo.descripcion}</p>
      </div>

      <section
        role="tabpanel"
        id={panelId('foton', activeAnalysisMode)}
        aria-labelledby={tabId('foton', activeAnalysisMode)}
        className="flex min-h-[300px] flex-col items-center justify-center rounded-[var(--radius-card)] border border-line bg-surface p-6 text-center"
      >
        {!isAnalyzing && !analysisResult && (
          <div className="max-w-md space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-accent/30 bg-accent/10">
              <Brain aria-hidden="true" className="h-6 w-6 text-accent" />
            </div>
            <h3 className="text-base font-semibold text-ink">Diagnóstico de {modoActivo.label.toLowerCase()}</h3>
            <p className="text-sm leading-relaxed text-ink-muted">
              Revisa el estado actual de las OTs, la disponibilidad de vehículos, el stock de repuestos críticos y los escalamientos para emitir alertas y recomendaciones.
            </p>
            <div className="flex justify-center">
              <Button variant="primary" icon={<Play />} onClick={startAnalysis}>
                Ejecutar diagnóstico
              </Button>
            </div>
          </div>
        )}

        {isAnalyzing && (
          <div className="w-full max-w-xs space-y-4" role="status" aria-live="polite">
            <Brain aria-hidden="true" className="mx-auto h-8 w-8 text-accent" />
            <div className="text-sm text-ink">Analizando datos…</div>
            <div className="h-2 w-full overflow-hidden rounded-full border border-line bg-surface-raised">
              <div className="h-full rounded-full bg-accent transition-all duration-300" style={{ width: `${analysisProgress}%` }} />
            </div>
            <div className="text-xs text-ink-muted tabular-nums">{analysisProgress}%</div>
          </div>
        )}

        {analysisResult && (
          <div className="w-full space-y-6 text-left">
            <div className="flex flex-col items-start justify-between gap-3 border-b border-line pb-4 md:flex-row md:items-center">
              <div>
                <div className="text-sm text-ink-muted">Resultado del diagnóstico</div>
                <h3 className="mt-1 text-lg font-semibold text-ink">{analysisResult.title}</h3>
              </div>
              <Button variant="secondary" size="sm" icon={<RotateCcw />} onClick={() => setAnalysisResult(null)}>
                Volver a evaluar
              </Button>
            </div>

            <div className="rounded-[var(--radius-control)] border border-line bg-surface-raised p-4 text-sm leading-relaxed text-ink">
              <div className="mb-1 font-semibold">Resumen</div>
              {analysisResult.summary}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {analysisResult.kpis.map((kpi: any, idx: number) => (
                <div key={idx} className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-line bg-surface-raised p-4">
                  <div>
                    <div className="text-sm text-ink-muted">{kpi.label}</div>
                    <div className="mt-0.5 text-lg font-semibold tabular-nums text-ink">{kpi.value}</div>
                  </div>
                  <Badge tono={TONO_KPI[kpi.status] ?? 'neutral'} punto>{ETIQUETA_KPI[kpi.status] ?? kpi.status}</Badge>
                </div>
              ))}
            </div>

            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-ink">Hallazgos y recomendaciones</h4>
              <ol className="space-y-2">
                {analysisResult.insights.map((insight: string, idx: number) => (
                  <li key={idx} className="flex items-start gap-3 rounded-[var(--radius-control)] border border-line bg-surface p-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent/10 text-xs font-semibold text-accent tabular-nums">
                      {idx + 1}
                    </span>
                    <p className="text-sm leading-relaxed text-ink">{insight}</p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
