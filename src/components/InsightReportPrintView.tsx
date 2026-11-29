/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Reporte PDF de Indicadores (vista previa en pantalla e impresión A4).
 * En pantalla usa los tokens del tema (claro u oscuro). Al imprimir, el contenedor .print-container
 * redefine la paleta a tinta oscura sobre papel blanco y se oculta todo lo demás de la página.
 * Solo lee datos: no modifica OTs, permisos ni inventario.
 */
import React, { useState } from 'react';
import { notify } from './Toaster';
import { Printer, X, Copy } from 'lucide-react';
import { Planta, OT, HSEFinding, PlanPreventivo } from '../types';
import { getBIWorkOrderRecords, BIWorkOrderRecord } from '../data/biDataBridge';
import { esCompletada, esTerminadaEnTerreno, softwrenchCodeOf } from '../domain/otStateMachine';
import Button from './ui/Button';
import StatusBadge, { Badge, type Tono } from './ui/StatusBadge';

interface InsightReportPrintViewProps {
  reportType: 'ejecutivo' | 'cliente' | 'zona' | 'planta' | 'hh' | 'mensual';
  selectedClient: string | null;
  selectedZone: string;
  selectedPlant: string | null;
  plantas: Planta[];
  ots: OT[];
  findings: HSEFinding[];
  planificacion: PlanPreventivo[];
  onClose: () => void;
}

/* Paleta de impresión: los tokens (bg-surface, text-ink, ok/warn/danger…) leen estas variables base.
   Se redefinen dentro del documento para que el PDF salga siempre en tinta oscura sobre blanco. */
const ESTILO_IMPRESION = `
@page { size: A4; margin: 14mm; }
@media print {
  html, body { background: #ffffff !important; margin: 0 !important; padding: 0 !important; }
  body > *:not(.insight-print-overlay) { display: none !important; }
  .insight-print-overlay {
    position: static !important; inset: auto !important; overflow: visible !important;
    height: auto !important; padding: 0 !important; background: #ffffff !important;
  }
  .no-print { display: none !important; }
  .print-container {
    --color-white: #0f172a;
    --color-slate-400: #475569;
    --color-slate-500: #526175;
    --color-slate-700: #cbd5e1;
    --color-slate-800: #d9e0e8;
    --color-slate-850: #f1f5f9;
    --color-slate-900: #ffffff;
    --color-slate-950: #ffffff;
    --color-emerald-400: #047857;
    --color-emerald-500: #047857;
    --color-amber-400: #b45309;
    --color-rose-400: #be123c;
    --color-sky-400: #0369a1;
    color: #0f172a;
    background: #ffffff !important;
    max-width: none !important; margin: 0 !important; padding: 0 !important;
    border: none !important; border-radius: 0 !important; box-shadow: none !important;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .page-break { break-before: page; height: 0; margin: 0; padding: 0; border: 0; }
  .no-break-inside { break-inside: avoid; }
}
`;

const TONO_TEXTO: Record<Tono, string> = {
  neutral: 'text-ink-muted', ok: 'text-ok', warn: 'text-warn', danger: 'text-danger', info: 'text-info', accent: 'text-accent',
};

function Indicador({ titulo, valor, detalle, tono = 'neutral' }: { titulo: string; valor: string; detalle: string; tono?: Tono }) {
  return (
    <div className="no-break-inside space-y-1 rounded-[var(--radius-control)] border border-line bg-surface p-4">
      <div className={`text-xs font-semibold ${TONO_TEXTO[tono]}`}>{titulo}</div>
      <div className="font-display text-2xl font-semibold tabular-nums text-ink">{valor}</div>
      <div className="text-xs text-ink-muted">{detalle}</div>
    </div>
  );
}

function Bloque({ titulo, children, className = '' }: { titulo: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`no-break-inside rounded-[var(--radius-control)] border border-line bg-surface p-5 ${className}`}>
      <h3 className="mb-3 border-b border-line pb-2 text-sm font-semibold text-ink">{titulo}</h3>
      {children}
    </section>
  );
}

function TituloSeccion({ titulo, descripcion }: { titulo: string; descripcion?: string }) {
  return (
    <div className="border-b border-line pb-3">
      <h2 className="text-lg font-semibold text-ink">{titulo}</h2>
      {descripcion && <p className="text-sm text-ink-muted">{descripcion}</p>}
    </div>
  );
}

function Fila({ etiqueta, valor }: { etiqueta: string; valor: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b border-line py-2 text-sm last:border-b-0">
      <span className="text-ink-muted">{etiqueta}</span>
      <span className="text-right font-medium text-ink">{valor}</span>
    </div>
  );
}

function BarraEstado({ etiqueta, n, pct, color }: { etiqueta: string; n: number; pct: number; color: string }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm">
        <span className="text-ink">{etiqueta}</span>
        <span className="tabular-nums text-ink-muted"><span className="font-semibold text-ink">{n}</span> ({pct}%)</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-raised">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

const thClass = 'border-b border-line bg-surface-raised px-3 py-2 text-left text-xs font-semibold text-ink-muted';
const tdClass = 'border-b border-line px-3 py-2 text-ink';

export default function InsightReportPrintView({
  reportType,
  selectedClient,
  selectedZone,
  selectedPlant,
  plantas,
  ots,
  onClose
}: InsightReportPrintViewProps) {

  const biRecords = getBIWorkOrderRecords(ots, plantas);

  const currentDateStr = new Date().toLocaleDateString('es-CL', { day: '2-digit', month: 'long', year: 'numeric' });
  // Número fijo mientras la vista previa está abierta (antes cambiaba en cada render)
  const [reportId] = useState(() => `REP-${reportType.toUpperCase()}-${Math.floor(100000 + Math.random() * 900000)}`);

  let title = 'Reporte ejecutivo O&M';
  let subtitle = 'Resumen del desempeño general de los activos';
  let targetFilterStr = 'Consolidado global';

  const plantaNombre = selectedPlant || (plantas.length > 0 ? plantas[0].name : 'Planta Solar Cantillana');
  if (reportType === 'cliente') {
    title = `Reporte de cliente O&M — ${selectedClient || 'BIWO'}`;
    subtitle = 'Cumplimiento contractual, cierre de OTs y trabajos en terreno';
    targetFilterStr = `Cliente: ${selectedClient || 'BIWO'}`;
  } else if (reportType === 'zona') {
    title = `Desempeño de la Zona ${selectedZone}`;
    subtitle = `Operación técnica y recursos asignados a la Zona ${selectedZone}`;
    targetFilterStr = `Zona: ${selectedZone}`;
  } else if (reportType === 'planta') {
    title = `Reporte técnico de planta — ${plantaNombre}`;
    subtitle = 'Operación, disponibilidad y cumplimiento del mantenimiento preventivo';
    targetFilterStr = `Planta: ${plantaNombre}`;
  } else if (reportType === 'hh') {
    title = 'HH y recursos de terreno';
    subtitle = 'Carga de trabajo, HH registradas y confiabilidad del dato';
    targetFilterStr = 'Asignación y rendimiento del personal';
  } else if (reportType === 'mensual') {
    title = 'Cierre mensual consolidado O&M';
    subtitle = 'Cierre de OTs, permisos de trabajo, inventario, archivo documental y HSE del período';
    targetFilterStr = 'Período: junio y julio 2026';
  }

  const filteredRecords = biRecords.filter(rec => {
    if (reportType === 'zona' && selectedZone !== 'Global' && rec.zona !== selectedZone) return false;
    if (reportType === 'cliente') {
      const clientToMatch = selectedClient || 'BIWO';
      if (rec.cliente !== clientToMatch) return false;
    }
    if (reportType === 'planta' && rec.planta !== plantaNombre) return false;
    return true;
  });

  const totalWO = filteredRecords.length;
  // Agrupación por códigos SoftWrench
  const swCode = (r: BIWorkOrderRecord) => softwrenchCodeOf(r.estado);
  const countCerradas = filteredRecords.filter(r => esCompletada(r.estado)).length;
  const countEjecutadas = filteredRecords.filter(r => esTerminadaEnTerreno(r.estado)).length;
  const countEnCampo = filteredRecords.filter(r => ['RTBSCH', 'DAPPR', 'INPROG', 'HOLD'].includes(swCode(r) || '')).length;
  const countDevueltas = filteredRecords.filter(r => r.estado === 'Devuelta a ejecución' || r.estado === 'Reabierta').length;
  const pct = (n: number) => (filteredRecords.length > 0 ? Math.round((n / filteredRecords.length) * 100) : 0);
  const closedWO = countCerradas + countEjecutadas;
  const pendingWO = totalWO - closedWO;
  const complianceRate = totalWO > 0 ? Math.round((closedWO / totalWO) * 100) : 100;

  const totalHHPlan = filteredRecords.reduce((sum, r) => sum + (r.hhEstimadas || 4), 0);
  const totalHHReal = filteredRecords.reduce((sum, r) => sum + (r.hhReales || 0), 0);
  const hhVariance = totalHHReal - totalHHPlan;
  const avgSLA = complianceRate;

  const plantaSel = plantas.find(p => p.name === plantaNombre);
  const esCantillana = /cantillana/i.test(plantaNombre);

  const handleCopySummary = () => {
    const summaryText = `
=========================================
ORBI O&M Work Center — ${title}
Reporte N.º ${reportId}
Fecha de emisión: ${currentDateStr}
Alcance: ${targetFilterStr}
Indicadores de referencia: incluyen datos de ejemplo; no son cifras oficiales.
-----------------------------------------
INDICADORES PRINCIPALES
- Órdenes de trabajo: ${totalWO}
- Cumplimiento: ${complianceRate}% (${closedWO} cerradas o ejecutadas, ${pendingWO} pendientes)
- HH registradas: ${totalHHReal} (planificadas: ${totalHHPlan})
- Cumplimiento de cierre promedio: ${avgSLA}%
=========================================
`;
    navigator.clipboard.writeText(summaryText)
      .then(() => notify('Resumen del reporte copiado al portapapeles.'))
      .catch(() => notify('No se pudo copiar el resumen al portapapeles.'));
  };

  const filasCliente = filteredRecords.slice(0, 15);

  return (
    <div className="mx-auto max-w-5xl">
      <style dangerouslySetInnerHTML={{ __html: ESTILO_IMPRESION }} />

      {/* Barra de acciones (no se imprime) */}
      <div className="no-print sticky top-0 z-50 mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-card)] border border-line bg-surface px-5 py-3 shadow-md">
        <div className="min-w-0">
          <p className="text-xs text-ink-muted">Vista previa del reporte PDF</p>
          <h2 className="truncate text-base font-semibold text-ink">{title}</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button icon={<Copy />} onClick={handleCopySummary}>Copiar resumen</Button>
          <Button variant="primary" icon={<Printer />} onClick={() => window.print()}>Imprimir o guardar PDF</Button>
          <Button variant="ghost" icon={<X />} aria-label="Cerrar vista previa" onClick={onClose} />
        </div>
      </div>

      {/* Documento */}
      <article className="print-container mb-8 rounded-[var(--radius-card)] border border-line bg-surface p-8 text-ink shadow-xl md:p-12">

        {/* Portada */}
        <div className="space-y-8">
          <header className="flex flex-wrap items-start justify-between gap-6 border-b border-line pb-6">
            <div className="min-w-0 space-y-2">
              <p className="text-sm font-medium text-accent">ORBI O&amp;M Work Center · Indicadores</p>
              <h1 className="font-display text-3xl font-semibold leading-tight text-ink text-balance">{title}</h1>
              <p className="text-sm text-ink-muted">{subtitle}</p>
            </div>
            <dl className="grid grid-cols-[auto_auto] gap-x-3 gap-y-1 text-sm">
              <dt className="text-ink-muted">Reporte N.º</dt><dd className="font-mono text-ink">{reportId}</dd>
              <dt className="text-ink-muted">Emisión</dt><dd className="text-ink">{currentDateStr}</dd>
              <dt className="text-ink-muted">Alcance</dt><dd className="text-ink">{targetFilterStr}</dd>
            </dl>
          </header>

          <p role="note" className="rounded-[var(--radius-control)] border border-warn/30 bg-warn/10 px-4 py-2.5 text-sm text-ink">
            <span className="font-semibold">Indicadores de referencia.</span>{' '}
            <span className="text-ink-muted">Combinan las OTs del piloto con datos de ejemplo de otras plantas y clientes; no son cifras oficiales de la operación.</span>
          </p>

          <section className="space-y-3">
            <h2 className="text-base font-semibold text-ink">Indicadores clave</h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 print:grid-cols-4">
              <Indicador titulo="Cumplimiento global" valor={`${complianceRate}%`} detalle={`${closedWO} de ${totalWO} OTs cerradas o ejecutadas`} tono="ok" />
              <Indicador titulo="Cumplimiento de cierre" valor={`${avgSLA}%`} detalle="Promedio del período" tono="info" />
              <Indicador titulo="HH registradas" valor={`${totalHHReal}`} detalle={`HH planificadas: ${totalHHPlan}`} tono="neutral" />
              <Indicador titulo="Desviación de HH" valor={`${hhVariance > 0 ? '+' : ''}${hhVariance}`} detalle="Registradas menos planificadas" tono={hhVariance > 0 ? 'danger' : 'ok'} />
              <Indicador titulo="Potencia comprometida" valor="254,7 MWp" detalle="Parque solar consolidado" tono="warn" />
              <Indicador titulo="Plantas operadas" valor="9" detalle="Cobertura de contratos" tono="neutral" />
              <Indicador titulo="Riesgos HSE" valor="4 críticos" detalle="Mitigación con LOTO y PTS en curso" tono="danger" />
              <Indicador titulo="Archivo documental" valor="Simulado" detalle="Sin conexión a SharePoint" tono="neutral" />
            </div>
          </section>

          <Bloque titulo="Semáforo de operación por contrato">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3 print:grid-cols-3">
              {([
                ['ok', 'Controlado (cierre sobre 97%)', <>Los contratos <strong>BIWO</strong> e <strong>ICAFAL</strong> cumplen plazos y evidencias, sin desviaciones críticas.</>],
                ['warn', 'En observación (90% a 97%)', <>El contrato <strong>CVE</strong> tiene correctivas pendientes en las plantas Clementina y Liquidámbar por repuestos DC.</>],
                ['danger', 'Crítico (bajo 90%)', <>El contrato <strong>AGR</strong> registra 78,57% de cumplimiento por firmas de cierre pendientes en terreno.</>],
              ] as [Tono, string, React.ReactNode][]).map(([tono, titulo, texto]) => (
                <div key={titulo} className="space-y-2">
                  <Badge tono={tono} punto>{titulo}</Badge>
                  <p className="text-sm leading-relaxed text-ink-muted">{texto}</p>
                </div>
              ))}
            </div>
          </Bloque>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 print:grid-cols-2">
            <Bloque titulo={`Estado de las órdenes del período (${totalWO})`}>
              <div className="space-y-3">
                <BarraEstado etiqueta="Cerradas" n={countCerradas} pct={pct(countCerradas)} color="bg-ok" />
                <BarraEstado etiqueta="Ejecutadas, en revisión" n={countEjecutadas} pct={pct(countEjecutadas)} color="bg-info" />
                <BarraEstado etiqueta="Asignadas o en proceso" n={countEnCampo} pct={pct(countEnCampo)} color="bg-warn" />
                <BarraEstado etiqueta="Devueltas o reabiertas" n={countDevueltas} pct={pct(countDevueltas)} color="bg-danger" />
              </div>
            </Bloque>

            <Bloque titulo="Distribución de HH por tipo">
              <div className="flex h-7 w-full gap-0.5 overflow-hidden rounded-md" role="img" aria-label="Preventivo 45%, correctivo 35%, HSE 20%">
                <div className="flex h-full items-center justify-center bg-accent text-xs font-semibold text-page" style={{ width: '45%' }}>45%</div>
                <div className="flex h-full items-center justify-center bg-info text-xs font-semibold text-page" style={{ width: '35%' }}>35%</div>
                <div className="flex h-full items-center justify-center bg-warn text-xs font-semibold text-page" style={{ width: '20%' }}>20%</div>
              </div>
              <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
                <li className="flex items-center gap-1.5"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm bg-accent" />Mantenimiento preventivo</li>
                <li className="flex items-center gap-1.5"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm bg-info" />Correctivo</li>
                <li className="flex items-center gap-1.5"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm bg-warn" />Seguridad HSE</li>
              </ul>
              <p className="mt-3 border-t border-line pt-3 text-xs text-ink-muted">
                El 45% de las HH se dedica a mantenimiento preventivo, lo que protege la garantía de los inversores Sungrow.
              </p>
            </Bloque>
          </div>

          <footer className="flex flex-wrap items-end justify-between gap-4 border-t border-line pt-6 text-xs text-ink-muted">
            <div className="space-y-1">
              <div>Generado por ORBI O&amp;M Work Center · Indicadores</div>
              <div>Ruta documental (simulada): <span className="font-mono text-ink">/02 - Reportes/REP-{reportType.toUpperCase()}-2026.pdf</span></div>
            </div>
            <div>Documento de uso interno.</div>
          </footer>
        </div>

        <div className="page-break" />

        {/* Ejecutivo */}
        {reportType === 'ejecutivo' && (
          <div className="space-y-8 pt-8">
            <TituloSeccion titulo="Sección I — Desempeño por cliente" descripcion="Resultados consolidados por contrato de mantenimiento." />
            <div className="no-break-inside overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr>
                    <th scope="col" className={thClass}>Cliente</th>
                    <th scope="col" className={`${thClass} text-right`}>Plantas</th>
                    <th scope="col" className={`${thClass} text-right`}>Potencia (MWp)</th>
                    <th scope="col" className={`${thClass} text-right`}>OTs</th>
                    <th scope="col" className={`${thClass} text-right`}>Cerradas</th>
                    <th scope="col" className={`${thClass} text-right`}>Cumplimiento</th>
                    <th scope="col" className={thClass}>Calificación</th>
                  </tr>
                </thead>
                <tbody>
                  {([
                    ['BIWO', 2, '162,0', 93, 92, '98,92%', 'Controlado', 'ok'],
                    ['ICAFAL', 1, '9,5', 28, 28, '100%', 'Excelente', 'ok'],
                    ['CVE', 3, '48,2', 237, 224, '94,51%', 'En observación', 'warn'],
                    ['AGR', 3, '35,0', 14, 11, '78,57%', 'Pendiente de revisión', 'danger'],
                  ] as [string, number, string, number, number, string, string, Tono][]).map(([cli, pl, mwp, total, cerr, sla, calif, tono]) => (
                    <tr key={cli}>
                      <td className={`${tdClass} font-medium`}>{cli}</td>
                      <td className={`${tdClass} text-right tabular-nums`}>{pl}</td>
                      <td className={`${tdClass} text-right tabular-nums`}>{mwp}</td>
                      <td className={`${tdClass} text-right tabular-nums`}>{total}</td>
                      <td className={`${tdClass} text-right tabular-nums`}>{cerr}</td>
                      <td className={`${tdClass} text-right font-semibold tabular-nums ${TONO_TEXTO[tono]}`}>{sla}</td>
                      <td className={tdClass}><Badge tono={tono}>{calif}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Bloque titulo="Hallazgos y recomendaciones">
              <div className="grid grid-cols-1 gap-4 text-sm md:grid-cols-2 print:grid-cols-2">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-ink-muted">Correctivas atrasadas</p>
                  <p className="leading-relaxed text-ink">
                    Las plantas <strong>Clementina</strong> y <strong>Liquidámbar</strong> del cliente CVE concentran el mayor atraso en reparaciones de cableado DC. Se sugiere priorizar técnicos de la Zona Norte en la próxima ventana de mantenimiento.
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-ink-muted">Recomendación</p>
                  <p className="leading-relaxed text-ink">
                    Revisar las firmas de cierre en terreno del contrato <strong>AGR</strong>: el 78,57% de cumplimiento se explica por firmas pendientes de supervisión, no por fallas de planta.
                  </p>
                </div>
              </div>
            </Bloque>

            <div className="page-break" />

            <TituloSeccion titulo="Sección II — Desempeño por zona" />
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3 print:grid-cols-3">
              <Indicador titulo="Zona Norte" valor="99,85%" detalle="Operación estable; soplado de inversores al día." tono="ok" />
              <Indicador titulo="Zona Centro" valor="98,92%" detalle="Mantenimiento de Cantillana en curso según su OT." tono="ok" />
              <Indicador titulo="Zona Sur" valor="94,51%" detalle="Correctivas DC menores en revisión de jefatura." tono="warn" />
            </div>
          </div>
        )}

        {/* Cliente */}
        {reportType === 'cliente' && (
          <div className="space-y-8 pt-8">
            <TituloSeccion titulo={`Contrato — ${selectedClient || 'BIWO'}`} descripcion="Cumplimiento, HH y entregables del contrato." />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 print:grid-cols-2">
              <Bloque titulo="Resumen del contrato">
                <Fila etiqueta="Plantas asociadas" valor={selectedClient === 'CVE' ? 'Clementina, Liquidámbar' : 'Cantillana (PMGD 9,5 MW)'} />
                <Fila etiqueta="Cumplimiento comprometido" valor="98%" />
                <Fila etiqueta="Cumplimiento del período" valor={<span className="tabular-nums">{selectedClient === 'CVE' ? '94,51%' : selectedClient === 'AGR' ? '78,57%' : '98,92%'}</span>} />
              </Bloque>
              <Bloque titulo="Firmas y evidencias">
                <p className="text-sm leading-relaxed text-ink-muted">
                  Las firmas de cierre (supervisor, coordinador y jefatura) y el paquete de evidencias antes, durante y después se verifican en la ficha de cada OT antes de enviar este reporte al cliente.
                </p>
              </Bloque>
            </div>

            <div className="page-break" />

            <section className="space-y-3">
              <h3 className="text-base font-semibold text-ink">Trabajos en terreno{filteredRecords.length > filasCliente.length ? ` (primeros ${filasCliente.length} de ${filteredRecords.length})` : ''}</h3>
              {filasCliente.length === 0 ? (
                <p className="text-sm text-ink-muted">No hay órdenes de trabajo para este cliente.</p>
              ) : (
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr>
                      <th scope="col" className={thClass}>OT</th>
                      <th scope="col" className={thClass}>Planta</th>
                      <th scope="col" className={thClass}>Tipo</th>
                      <th scope="col" className={thClass}>Técnico</th>
                      <th scope="col" className={`${thClass} text-right`}>HH registradas</th>
                      <th scope="col" className={thClass}>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filasCliente.map(r => (
                      <tr key={r.id}>
                        <td className={`${tdClass} font-mono text-[13px]`}>{r.woNum}</td>
                        <td className={tdClass}>{r.planta}</td>
                        <td className={tdClass}>{r.tipoWO}</td>
                        <td className={tdClass}>{r.tecnico}</td>
                        <td className={`${tdClass} text-right tabular-nums`}>{r.hhRegistradas}</td>
                        <td className={tdClass}><StatusBadge estado={r.estado} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>
        )}

        {/* Zona */}
        {reportType === 'zona' && (
          <div className="space-y-8 pt-8">
            <TituloSeccion titulo={`Zona ${selectedZone}`} descripcion="Cuadrillas, logística y seguridad en faena." />
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3 print:grid-cols-3">
              <Indicador titulo="Actividades" valor={`${filteredRecords.length} OTs`} detalle="Órdenes de trabajo de la zona" />
              <Indicador titulo="Cumplimiento" valor={`${complianceRate}%`} detalle="Meta contractual: 95%" tono="info" />
              <Indicador titulo="Dotación" valor="3 técnicos" detalle="Víctor León, Rodrigo Cisterna y Carrasco" tono="ok" />
            </div>
            <Bloque titulo="Logística y tránsito">
              <p className="text-sm leading-relaxed text-ink">
                En el período, la cuadrilla de la Zona {selectedZone} no reportó incidentes vehiculares. La camioneta HT-2921 operó con bitácora normal y consumo de combustible dentro del rango presupuestado para la ruta a la Planta Solar Cantillana.
              </p>
            </Bloque>
          </div>
        )}

        {/* Planta */}
        {reportType === 'planta' && (
          <div className="space-y-8 pt-8">
            <TituloSeccion titulo="Ficha de la planta" descripcion="Datos del catastro y trabajos del período." />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 print:grid-cols-2">
              <Bloque titulo="Datos del activo">
                <Fila etiqueta="Planta" valor={plantaNombre} />
                {plantaSel && <Fila etiqueta="Potencia" valor={`${plantaSel.mwp} MWp`} />}
                {plantaSel && <Fila etiqueta="Cliente" valor={plantaSel.cliente} />}
                {plantaSel && <Fila etiqueta="Región" valor={`${plantaSel.region} · Zona ${plantaSel.zona}`} />}
                {esCantillana && <Fila etiqueta="Inversores" valor="39 inversores Sungrow SG250" />}
                <Fila etiqueta="OTs del período" valor={<span className="tabular-nums">{totalWO}</span>} />
              </Bloque>
              <Bloque titulo="Consumo de repuestos">
                {esCantillana ? (
                  <p className="text-sm leading-relaxed text-ink">
                    En la OT correctiva <span className="font-mono">OT-26-29222</span> se registró el consumo de 1 tarjeta de control y 1 fusible de potencia de inversor, descontados del inventario de la planta.
                  </p>
                ) : (
                  <p className="text-sm text-ink-muted">Sin consumos de repuestos en este reporte.</p>
                )}
              </Bloque>
            </div>

            {esCantillana && (
              <>
                <div className="page-break" />
                <Bloque titulo="Checklist de mantenimiento preventivo (Sungrow)">
                  <Fila etiqueta="1. Soplado y limpieza de rejillas" valor={<Badge tono="ok">Cumplido</Badge>} />
                  <Fila etiqueta="2. Conectores MC4 e inspección termográfica" valor={<Badge tono="ok">Cumplido</Badge>} />
                  <Fila etiqueta="3. Torque en terminales AC" valor={<Badge tono="ok">Cumplido</Badge>} />
                  <Fila etiqueta="4. Resistencia de aislamiento y puesta a tierra" valor={<Badge tono="warn">Próximo ciclo</Badge>} />
                </Bloque>
              </>
            )}
          </div>
        )}

        {/* HH */}
        {reportType === 'hh' && (
          <div className="space-y-8 pt-8">
            <TituloSeccion titulo="HH registradas en faena" descripcion="Asistencia de técnicos y confiabilidad del dato de terreno." />
            <p role="note" className="no-break-inside rounded-[var(--radius-control)] border border-warn/30 bg-warn/10 px-4 py-3 text-sm leading-relaxed text-ink">
              <span className="font-semibold">Calidad del dato de HH.</span>{' '}
              Las HH provienen de la planificación, del registro manual o de estimaciones. Son referenciales: no sirven para remuneraciones ni horas extra hasta contrastarlas con el sistema de asistencia y la validación de supervisión.
            </p>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 print:grid-cols-2">
              <Bloque titulo="HH registradas por técnico">
                <Fila etiqueta="Víctor León (técnico líder)" valor="92 HH" />
                <Fila etiqueta="Daniel Godoy (técnico de terreno)" valor="64 HH" />
                <Fila etiqueta="Rodrigo Cisterna (apoyo)" valor="45 HH" />
                <Fila etiqueta="Carrasco (auxiliar de terreno)" valor="22 HH" />
              </Bloque>
              <Bloque titulo="Desviación frente a la programación">
                <p className="text-sm leading-relaxed text-ink">
                  Se registran <strong>14 HH</strong> sobre la planificación original, asociadas al soplado adicional de los 39 inversores Sungrow de Cantillana para retirar polvo de carbón.
                </p>
                <p className="mt-3 text-sm text-ink-muted">Desviación del período: dentro de lo esperado y autorizada por jefatura.</p>
              </Bloque>
            </div>
          </div>
        )}

        {/* Mensual */}
        {reportType === 'mensual' && (
          <div className="space-y-8 pt-8">
            <TituloSeccion titulo="Cierre mensual y control documental" descripcion="Permisos de trabajo, consumos de bodega e inventario O&M." />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 print:grid-cols-2">
              <Bloque titulo="Checklist de cierre documental">
                <Fila etiqueta="Permisos de trabajo (PT)" valor={<Badge tono="ok">Completo</Badge>} />
                <Fila etiqueta="Análisis de seguridad (AST)" valor={<Badge tono="ok">Archivado</Badge>} />
                <Fila etiqueta="Consumo de repuestos" valor={<Badge tono="ok">Registrado</Badge>} />
                <Fila etiqueta="Archivo en SharePoint" valor={<Badge tono="neutral">Simulado</Badge>} />
              </Bloque>
              <Bloque titulo="Ruta documental (simulada)">
                <ul className="space-y-1 font-mono text-xs text-ink">
                  <li>/01 - Evidencias/Planta_Cantillana_2026.zip</li>
                  <li>/02 - Reportes/REP-EJECUTIVO-2026.pdf</li>
                  <li>/03 - Firmas/Firmas_Cantillana.pdf</li>
                  <li>/04 - Permisos de Trabajo/AST_OT_LOTO_29223.pdf</li>
                </ul>
                <p className="mt-3 text-xs text-ink-muted">La ruta es de referencia: todavía no hay sincronización con SharePoint.</p>
              </Bloque>
            </div>

            <div className="page-break" />

            <Bloque titulo="Directivas para el siguiente ciclo O&M">
              <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-ink">
                <li><strong>Foco preventivo:</strong> mantener el soplado trimestral para evitar alarmas de sobretemperatura en los inversores Sungrow.</li>
                <li><strong>Control de stock:</strong> abastecer la bodega de la Planta Clementina con 10 tarjetas controladoras para reducir las correctivas DC de CVE.</li>
                <li><strong>HSE:</strong> todo trabajo con bloqueo LOTO debe tener su AST y su PT firmados antes de subir evidencias.</li>
              </ol>
            </Bloque>
          </div>
        )}

        {/* Firmas (en blanco: se firman sobre el documento impreso) */}
        <div className="no-break-inside mt-12 grid grid-cols-1 gap-8 border-t border-line pt-10 text-center text-sm sm:grid-cols-3 print:grid-cols-3">
          {['Técnico responsable', 'Supervisor', 'Jefe de terreno'].map(cargo => (
            <div key={cargo} className="space-y-2">
              <div className="mx-auto h-12 w-44 border-b border-ink-subtle" />
              <p className="font-medium text-ink">{cargo}</p>
              <p className="text-xs text-ink-muted">Nombre, firma y fecha</p>
            </div>
          ))}
        </div>
      </article>
    </div>
  );
}
