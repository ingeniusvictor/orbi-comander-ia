/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  FileText,
  CheckCircle,
  Clock,
  User,
  AlertTriangle,
  Camera,
  FolderSync,
  X,
  Check,
  Search,
  Filter,
  ArrowLeftRight,
  Send,
  FileCheck,
  RefreshCw,
  Eye,
  Shield,
  Briefcase,
  Layers,
  ArrowDownToLine,
  ExternalLink
} from 'lucide-react';
import { OT, Planta, OTEstado, OTEvidencia, OTEvidencePackItem, RoleType, Escalation } from '../types';
import { transitionOT } from '../domain/otStateMachine';
import Tabs from './ui/Tabs';
import { buttonClass } from './ui/Button';
import { inputClass, selectClass, textareaClass } from './ui/FormSection';

interface ReportCenterProps {
  ots: OT[];
  plantas: Planta[];
  userRole: string;
  activeUserName: string;
  escalaciones?: Escalation[];
  onUpdateOts: (updatedOts: OT[]) => void;
  onAddAuditLog: (
    accion: string,
    modulo: string,
    otCode?: string,
    plantaName?: string,
    comentario?: string,
    criticidad?: 'Baja' | 'Media' | 'Alta' | 'Crítica'
  ) => void;
}

type TrayType =
  | 'field-complete'
  | 'in-review'
  | 'returned'
  | 'ready-close'
  | 'closed'
  | 'pending-sharepoint'
  | 'observations';

export default function ReportCenter({
  ots = [],
  plantas = [],
  userRole,
  activeUserName,
  escalaciones = [],
  onUpdateOts,
  onAddAuditLog
}: ReportCenterProps) {
  // Active Tray (Bandeja)
  const [activeTray, setActiveTray] = useState<TrayType>('field-complete');
  
  // Searching and Filtering
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedPlanta, setSelectedPlanta] = useState<string>('Todas');
  
  // Selected OT for Preview
  const [selectedOtCode, setSelectedOtCode] = useState<string | null>(null);
  
  // Devolution Modal State
  const [devolvingOt, setDevolvingOt] = useState<OT | null>(null);
  const [motivoDevolucion, setMotivoDevolucion] = useState<string>('Evidencia insuficiente');
  const [comentarioDevolucion, setComentarioDevolucion] = useState<string>('');
  const [detallesFaltantes, setDetallesFaltantes] = useState<string>('');

  // Local notification banner state
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Auto-dismiss notification
  useEffect(() => {
    if (notification) {
      const timer = setTimeout(() => setNotification(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [notification]);

  // 17A: se eliminó la preparación automática de casos demo al abrir el módulo (alteraba datos reales).

  // Filter OTs into their respective Trays (Bandejas)
  const getOtsInTray = (tray: TrayType): OT[] => {
    return ots.filter(ot => {
      // Apply Search filter
      const matchesSearch =
        ot.codigo.toLowerCase().includes(searchTerm.toLowerCase()) ||
        ot.activo.toLowerCase().includes(searchTerm.toLowerCase()) ||
        ot.plantaNombre.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (ot.responsable && ot.responsable.toLowerCase().includes(searchTerm.toLowerCase()));

      // Apply Planta filter
      const matchesPlanta = selectedPlanta === 'Todas' || ot.plantaNombre === selectedPlanta;

      if (!matchesSearch || !matchesPlanta) return false;

      // Classify by Tray rules
      switch (tray) {
        case 'field-complete':
          // Field work complete: OT has completed status from terrain but not closed/archived yet.
          return (
            (ot.estado === 'Finalizada' || ot.estado === 'Lista para revisión' || ot.propuestaCierreTerreno) &&
            ot.estado !== 'Cerrada' &&
            ot.estado !== 'Devuelta a ejecución' &&
            !ot.estado.startsWith('En revisión')
          );
        case 'in-review':
          // Currently in administrative/supervisor review
          return (
            ot.estado.startsWith('En revisión') ||
            ot.estado === 'Pendiente aprobación Jefe O&M'
          );
        case 'returned':
          // Returned to technicians for corrections
          return ot.estado === 'Devuelta a ejecución';
        case 'ready-close':
          // All documentary requirements are approved and complete, ready for formal closing approval
          const hasEvidence = !ot.requiereEvidencia || (ot.evidencePack && ot.evidencePack.every(e => e.status === 'Aprobada' || e.status === 'Completado')) || ot.evidencia;
          const hasChecklist = !ot.requiereChecklist || (ot.checklistExecution && ot.checklistExecution.every(c => c.completado || c.noAplica));
          const hasDiagnostic = !!(ot.diagnosticoFinalTerreno || ot.accionRealizadaTerreno);
          const isApprovedHse = !ot.requiereValidacionHSE || ot.validacionHSE === 'Aprobado';
          const isApprovedCalidad = !ot.requiereValidacionCalidad || ot.validacionCalidad === 'Aprobado';
          
          return (
            (ot.estado === 'Finalizada' || ot.estado === 'Lista para revisión' || ot.estado.startsWith('En revisión') || ot.estado === 'Pendiente aprobación Jefe O&M') &&
            hasEvidence &&
            hasChecklist &&
            hasDiagnostic &&
            isApprovedHse &&
            isApprovedCalidad &&
            ot.estado !== 'Cerrada'
          );
        case 'closed':
          // Formally closed OTs
          return ot.estado === 'Cerrada';
        case 'pending-sharepoint':
          // Closed or finished OTs whose SharePoint folder backup is pending
          return (
            (ot.estado === 'Cerrada' || ot.estado === 'Finalizada') &&
            ot.sharepointStatus !== 'Respaldado'
          );
        case 'observations':
          // Blocked or has active rejection comments
          return ot.estado === 'Bloqueada' || !!ot.motivoDevolucion || !!ot.comentarioDevolucion;
        default:
          return false;
      }
    });
  };

  // Helper to compute Documentary Semaphores for each OT
  const getDocumentaryStatus = (ot: OT) => {
    // 1. Checklist
    let checklist = { status: 'gray' as 'green' | 'amber' | 'gray', label: 'N/A' };
    if (ot.requiereChecklist) {
      const total = ot.checklistExecution?.length || 0;
      const completed = ot.checklistExecution?.filter(c => c.completado || c.noAplica).length || 0;
      if (total > 0 && completed === total) {
        checklist = { status: 'green', label: 'Completo' };
      } else {
        checklist = { status: 'amber', label: `${completed}/${total}` };
      }
    }

    // 2. Evidences
    let evidences = { status: 'gray' as 'green' | 'amber' | 'red' | 'gray', label: 'N/A' };
    if (ot.requiereEvidencia) {
      const pack = ot.evidencePack || [];
      if (pack.length > 0) {
        const approved = pack.every(e => e.status === 'Aprobada' || e.status === 'Completado');
        const rejected = pack.some(e => e.status === 'Rechazada');
        if (approved) {
          evidences = { status: 'green', label: 'Aprobadas' };
        } else if (rejected) {
          evidences = { status: 'red', label: 'Rechazadas' };
        } else {
          evidences = { status: 'amber', label: 'En Revisión' };
        }
      } else if (ot.evidencia) {
        evidences = { status: 'green', label: 'Registrada' };
      } else {
        evidences = { status: 'amber', label: 'Pendiente' };
      }
    }

    // 3. PTW / Permisos
    let ptwStatus = { status: 'gray' as 'green' | 'amber' | 'gray', label: 'N/A' };
    if (ot.requierePermisoTrabajo) {
      if (ot.permisoTrabajoNumero || ot.astFirmado) {
        ptwStatus = { status: 'green', label: 'Aprobado' };
      } else {
        ptwStatus = { status: 'amber', label: 'Pendiente' };
      }
    }

    // 4. Inventario / Repuestos
    let inventory = { status: 'gray' as 'green' | 'amber' | 'gray', label: 'N/A' };
    if (ot.repuestosRequeridos && ot.repuestosRequeridos.length > 0) {
      if (ot.repuestos && ot.repuestos.length > 0) {
        inventory = { status: 'green', label: 'Descontado' };
      } else {
        inventory = { status: 'amber', label: 'Pendiente' };
      }
    }

    // 5. SharePoint Archiving
    let sharepoint = { status: 'amber' as 'green' | 'amber' | 'gray', label: 'Pendiente' };
    if (ot.sharepointStatus === 'Respaldado') {
      sharepoint = { status: 'green', label: 'Archivado' };
    } else if (ot.sharepointStatus === 'Paquete preparado') {
      sharepoint = { status: 'green', label: 'Preparado' };
    }

    // 6. Technical Diagnosis
    let diagnosis = { status: 'amber' as 'green' | 'amber' | 'gray', label: 'Pendiente' };
    if (ot.diagnosticoFinalTerreno || ot.accionRealizadaTerreno) {
      diagnosis = { status: 'green', label: 'Completo' };
    }

    return { checklist, evidences, ptwStatus, inventory, sharepoint, diagnosis };
  };

  // Generate Report Pack Simulation
  const handleGenerateReportPack = (ot: OT) => {
    const updated = ots.map(o => {
      if (o.codigo === ot.codigo) {
        return {
          ...o,
          sharepointStatus: 'Paquete preparado' as const,
          sharepointPath: `01 - Reportes OT/Planta_${o.plantaNombre}_${o.codigo}_${new Date().toISOString().substring(0, 7)}.pdf`,
          sharepointDate: new Date().toISOString().replace('T', ' ').substring(0, 16),
          sharepointUser: activeUserName,
          sharepointFiles: [
            `${o.codigo}_INFORME_TECNICO.pdf`,
            `${o.codigo}_CHECKLIST_FIRMANTE.pdf`,
            `${o.codigo}_REPORT_FOTOGRAFICO.pdf`
          ]
        };
      }
      return o;
    });

    onUpdateOts(updated);
    onAddAuditLog(
      'Generar Report Pack',
      'Report Center',
      ot.codigo,
      ot.plantaNombre,
      `Se consolidó el dossier documental y se generó el Report Pack para la OT ${ot.codigo}.`,
      'Media'
    );

    setNotification({
      type: 'success',
      message: `Report Pack generado con éxito para ${ot.codigo}. Archivos estructurados para SharePoint.`
    });
  };

  // Enviar a Cierre Workflow
  const handleSendToClose = (ot: OT) => {
    // Document validation checks
    const docs = getDocumentaryStatus(ot);
    
    // Check if mandatory parts are pending
    if (ot.requiereChecklist && docs.checklist.status === 'amber') {
      setNotification({
        type: 'error',
        message: 'No se puede enviar a cierre: El checklist técnico de campo no está completado.'
      });
      return;
    }

    if (ot.requiereEvidencia && docs.evidences.status === 'amber') {
      setNotification({
        type: 'error',
        message: 'No se puede enviar a cierre: Las evidencias fotográficas no han sido aprobadas.'
      });
      return;
    }

    if (docs.diagnosis.status === 'amber') {
      setNotification({
        type: 'error',
        message: 'No se puede enviar a cierre: Falta registrar el diagnóstico y actividades finales.'
      });
      return;
    }

    const closeResult = transitionOT(ot, 'Cerrada', {
      usuario: activeUserName,
      rol: userRole as RoleType,
      comentario: 'Aprobación del Report Pack y cierre documental',
      escalaciones
    }, {
      fechaCierre: new Date().toISOString().split('T')[0],
      jefeOM: activeUserName,
      estadoCierre: 'Cerrado Total',
      sharepointStatus: ot.sharepointStatus === 'Paquete preparado' ? 'Respaldado' : ot.sharepointStatus
    });
    if (closeResult.ok === false) {
      setNotification({ type: 'error', message: closeResult.error });
      return;
    }
    onUpdateOts(ots.map(o => o.codigo === ot.codigo ? closeResult.ot : o));
    onAddAuditLog(
      'Aprobación Cierre Documental',
      'Report Center',
      ot.codigo,
      ot.plantaNombre,
      `Aprobación formal del Report Pack y cierre definitivo de la OT ${ot.codigo} por ${activeUserName}.`,
      'Alta'
    );

    setNotification({
      type: 'success',
      message: `¡OT ${ot.codigo} cerrada oficialmente! Estado actualizado a Cerrada.`
    });
  };

  // Devolver a Terreno workflow
  const openDevolutionModal = (ot: OT) => {
    setDevolvingOt(ot);
    setMotivoDevolucion('Evidencia insuficiente');
    setComentarioDevolucion('');
    setDetallesFaltantes('');
  };

  const handleDevolveConfirm = () => {
    if (!devolvingOt) return;

    const devResult = transitionOT(devolvingOt, 'Devuelta a ejecución', {
      usuario: activeUserName,
      rol: userRole as RoleType,
      comentario: `Devuelta a terreno: ${motivoDevolucion}. ${comentarioDevolucion}`
    }, {
      avance: 70,
      motivoDevolucion: motivoDevolucion,
      comentarioDevolucion: comentarioDevolucion || 'Requiere correcciones en terreno.',
      detallesFaltantes: detallesFaltantes || 'Por favor revisar el reporte adjunto para subsanar observaciones.',
      evidencePack: devolvingOt.evidencePack?.map(ev =>
        ev.status === 'Requiere revisión' || ev.status === 'Rechazada' ? { ...ev, status: 'Requiere revisión' as const } : ev
      )
    });
    if (devResult.ok === false) {
      setNotification({ type: 'error', message: devResult.error });
      return;
    }
    onUpdateOts(ots.map(o => o.codigo === devolvingOt.codigo ? devResult.ot : o));
    onAddAuditLog(
      'Devolución a Terreno',
      'Report Center',
      devolvingOt.codigo,
      devolvingOt.plantaNombre,
      `OT ${devolvingOt.codigo} devuelta a terreno por el supervisor. Motivo: ${motivoDevolucion}.`,
      'Alta'
    );

    setNotification({
      type: 'success',
      message: `Orden de trabajo ${devolvingOt.codigo} devuelta a terreno para correcciones.`
    });

    setDevolvingOt(null);
  };

  // Get selected OT object
  const activeOt = ots.find(o => o.codigo === selectedOtCode);

  // Simple list of plants for the dropdown
  const uniquePlantNames = Array.from(new Set((plantas || []).map(p => p.name)));

  // Count helper for trays
  const getTrayCount = (tray: TrayType): number => {
    return getOtsInTray(tray).length;
  };

  // 17A: Report Center restringido a supervisión y gestión (antes cualquier rol podía cerrar desde aquí)
  const REPORT_CENTER_ROLES = ['SUPER_ADMIN_ORBI', 'GERENCIA', 'JEFE_OM', 'COORDINADOR_OM', 'SUPERVISOR_TERRENO'];
  if (!REPORT_CENTER_ROLES.includes(userRole)) {
    return (
      <div className="p-6 rounded-[var(--radius-control)] border border-line bg-surface-raised text-ink text-sm">
        El Report Center está disponible solo para Supervisor, Coordinador, Jefe O&amp;M, Gerencia y Super Admin.
      </div>
    );
  }

  return (
    <div className="space-y-6 font-sans">

      {/* ENCABEZADO DE SECCIÓN (la página ya tiene título: Órdenes de trabajo) */}
      <div className="min-w-0">
        <h2 className="text-lg font-semibold text-ink">Cierre documental</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink-muted">
          Revisa checklist, evidencias y permisos que cargaron los técnicos, genera el informe final de la OT y déjalo listo para respaldar en SharePoint.
        </p>
      </div>

      {notification && (
        <div role="status" className={`flex items-start gap-3 rounded-[var(--radius-control)] border px-4 py-3 text-sm text-ink ${
          notification.type === 'success' ? 'border-ok/30 bg-ok/10' : 'border-danger/30 bg-danger/10'
        }`}>
          <AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 ${notification.type === 'success' ? 'text-ok' : 'text-danger'}`} aria-hidden="true" />
          <p>{notification.message}</p>
        </div>
      )}

      {/* BANDEJAS */}
      <Tabs
        ariaLabel="Bandejas de cierre documental"
        idPrefix="cierre-doc"
        value={activeTray}
        onChange={(id) => { setActiveTray(id); setSelectedOtCode(null); }}
        tabs={([
          { id: 'field-complete', label: 'Ejecutadas en terreno' },
          { id: 'in-review', label: 'En revisión' },
          { id: 'ready-close', label: 'Listas para cerrar' },
          { id: 'returned', label: 'Devueltas', alerta: true },
          { id: 'observations', label: 'Con observaciones', alerta: true },
          { id: 'pending-sharepoint', label: 'Pendientes de SharePoint' },
          { id: 'closed', label: 'Cerradas' },
        ] as { id: TrayType; label: string; alerta?: boolean }[]).map(t => ({ ...t, count: getTrayCount(t.id) }))}
      />

      {/* 3. SEARCH & MAIN WORKSPACE */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        
        {/* LEFT COLUMN: TRAYS AND OTS TABLE (7 columns) */}
        <div className="xl:col-span-7 space-y-4">
          
          {/* BÚSQUEDA Y FILTRO */}
          <div className="grid grid-cols-1 gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-4 sm:grid-cols-3">
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-xs font-medium text-ink-muted">Buscar</span>
              <span className="relative block">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
                <input
                  type="search"
                  placeholder="Código, planta o técnico"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className={`${inputClass} pl-9`}
                />
              </span>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-ink-muted">Planta</span>
              <select value={selectedPlanta} onChange={(e) => setSelectedPlanta(e.target.value)} className={selectClass}>
                <option value="Todas">Todas</option>
                {uniquePlantNames.map(p => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </label>
          </div>

          {/* TABLE / LIST OF OTS */}
          <div className="bg-surface border border-line rounded-[var(--radius-control)] overflow-hidden">
            <div className="p-4 bg-surface-raised border-b border-line flex justify-between items-center">
              <h3 className="text-xs font-bold text-ink">
                OTs en la bandeja
              </h3>
              <span className="text-xs text-ink-muted">
                {getOtsInTray(activeTray).length} OTs
              </span>
            </div>

            <div className="divide-y divide-line max-h-[580px] overflow-y-auto">
              {getOtsInTray(activeTray).map((ot) => {
                const isSelected = selectedOtCode === ot.codigo;
                const statusInfo = getDocumentaryStatus(ot);
                
                return (
                  <div
                    key={ot.codigo}
                    className={`p-4 flex flex-col 2xl:flex-row justify-between items-start 2xl:items-center gap-4 transition-all hover:bg-surface cursor-pointer ${
                      isSelected ? 'bg-accent/5 border-l-[3px] border-accent' : ''
                    }`}
                    onClick={() => setSelectedOtCode(ot.codigo)}
                  >
                    {/* OT Core Info */}
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="whitespace-nowrap font-mono text-sm font-semibold text-ink">
                          {ot.codigo}
                        </span>
                        <span className="text-xs text-ink-muted">
                          {ot.tipo}
                        </span>
                        <span className={`text-xs px-1.5 py-0.5 rounded ${
                          ot.prioridad === 'Crítica' ? 'bg-danger/20 text-danger font-bold' : 'bg-surface-raised text-ink-muted'
                        }`}>
                          {ot.prioridad}
                        </span>
                      </div>
                      <h4 className="text-sm font-medium text-ink">{ot.activo}</h4>
                      <p className="text-xs text-ink-muted truncate max-w-xs">{ot.plantaNombre} &bull; {ot.responsable}</p>
                    </div>

                    {/* Documentary Semaphore Grid */}
                    <div className="space-y-1.5">
                      <span className="text-xs font-medium text-ink-muted block">Estado de la documentación</span>
                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 text-xs">
                        
                        {/* Checklist Indicator */}
                        <div className="flex flex-col items-center p-1 rounded bg-surface-raised border border-line min-w-[72px]">
                          <span className="text-xs text-ink-muted">Checklist</span>
                          <span className={`mt-0.5 font-bold ${
                            statusInfo.checklist.status === 'green' ? 'text-ok' : statusInfo.checklist.status === 'amber' ? 'text-warn' : 'text-ink-muted'
                          }`}>
                            {statusInfo.checklist.label}
                          </span>
                        </div>

                        {/* Evidence Indicator */}
                        <div className="flex flex-col items-center p-1 rounded bg-surface-raised border border-line min-w-[72px]">
                          <span className="text-xs text-ink-muted">Evidencia</span>
                          <span className={`mt-0.5 font-bold ${
                            statusInfo.evidences.status === 'green' ? 'text-ok' : statusInfo.evidences.status === 'red' ? 'text-danger' : statusInfo.evidences.status === 'amber' ? 'text-warn' : 'text-ink-muted'
                          }`}>
                            {statusInfo.evidences.label}
                          </span>
                        </div>

                        {/* PTW Indicator */}
                        <div className="flex flex-col items-center p-1 rounded bg-surface-raised border border-line min-w-[72px]">
                          <span className="text-xs text-ink-muted">Permiso</span>
                          <span className={`mt-0.5 font-bold ${
                            statusInfo.ptwStatus.status === 'green' ? 'text-ok' : statusInfo.ptwStatus.status === 'amber' ? 'text-warn' : 'text-ink-muted'
                          }`}>
                            {statusInfo.ptwStatus.label}
                          </span>
                        </div>

                        {/* Inventory Indicator */}
                        <div className="flex flex-col items-center p-1 rounded bg-surface-raised border border-line min-w-[72px]">
                          <span className="text-xs text-ink-muted">Repuesto</span>
                          <span className={`mt-0.5 font-bold ${
                            statusInfo.inventory.status === 'green' ? 'text-ok' : statusInfo.inventory.status === 'amber' ? 'text-warn' : 'text-ink-muted'
                          }`}>
                            {statusInfo.inventory.label}
                          </span>
                        </div>

                        {/* Technical Diagnosis Indicator */}
                        <div className="flex flex-col items-center p-1 rounded bg-surface-raised border border-line min-w-[72px]">
                          <span className="text-xs text-ink-muted">Diagnóstico</span>
                          <span className={`mt-0.5 font-bold ${
                            statusInfo.diagnosis.status === 'green' ? 'text-ok' : 'text-warn'
                          }`}>
                            {statusInfo.diagnosis.label}
                          </span>
                        </div>

                        {/* SharePoint Sync Indicator */}
                        <div className="flex flex-col items-center p-1 rounded bg-surface-raised border border-line min-w-[72px]">
                          <span className="text-xs text-ink-muted">SharePoint</span>
                          <span className={`mt-0.5 font-bold ${
                            statusInfo.sharepoint.status === 'green' ? 'text-ok' : 'text-warn'
                          }`}>
                            {statusInfo.sharepoint.label}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Quick Button Actions */}
                    <div className="flex items-center gap-1.5 self-end md:self-auto">
                      <button
                        title="Ver vista previa" aria-label="Ver vista previa del informe"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedOtCode(ot.codigo);
                        }}
                        className="p-1.5 bg-surface-raised hover:bg-surface rounded-lg border border-line text-ink-muted hover:text-ink"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}

              {getOtsInTray(activeTray).length === 0 && (
                <div className="p-12 text-center text-ink-muted text-xs">
                  No hay órdenes de trabajo registradas en esta bandeja.
                </div>
              )}
            </div>
          </div>

          {/* DOCUMENTATION INFO CARD */}
          <div className="bg-surface border border-line p-4 rounded-[var(--radius-control)] space-y-2">
            <h4 className="text-xs font-semibold text-ink flex items-center gap-1.5">
              <FolderSync className="h-4 w-4 text-ink-muted" aria-hidden="true" /> Cómo funciona
            </h4>
            <p className="text-xs text-ink-muted leading-relaxed">
              Al presionar <strong>Generar informe</strong>, ORBI reúne checklist, fotos y permisos de la OT, nombra los archivos según la norma de la empresa y los deja en la carpeta que corresponde. Por ahora la carpeta de SharePoint es una simulación: todavía no se sube nada.
            </p>
          </div>
        </div>

        {/* RIGHT COLUMN: PREVIEW PANEL (A4 Style Report) (5 columns) */}
        <div className="xl:col-span-5 space-y-4">
          {activeOt ? (
            <div className="space-y-4">
              
              {/* BUTTONS BAR ABOVE THE REPORT CARD */}
              <div className="bg-surface border border-line p-3.5 rounded-[var(--radius-control)] space-y-3.5">
                <span className="text-sm font-semibold text-ink block">
                  Acciones sobre la OT <span className="font-mono">{activeOt.codigo}</span>
                </span>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => handleGenerateReportPack(activeOt)}
                    className={buttonClass('secondary')}
                  >
                    <FolderSync className="h-4 w-4" aria-hidden="true" /> Generar informe
                  </button>

                  <button
                    onClick={() => handleSendToClose(activeOt)}
                    disabled={activeOt.estado === 'Cerrada'}
                    className={buttonClass('primary')}
                  >
                    <CheckCircle className="h-4 w-4" aria-hidden="true" /> Enviar a cierre
                  </button>
                </div>

                <div className="border-t border-line pt-3 flex justify-between items-center gap-2">
                  <span className="text-xs text-ink-muted leading-tight">
                    ¿La documentación técnica tiene errores o faltan fotos?
                  </span>
                  
                  <button
                    onClick={() => openDevolutionModal(activeOt)}
                    disabled={activeOt.estado === 'Cerrada' || activeOt.estado === 'Devuelta a ejecución'}
                    className={buttonClass('danger', 'sm', 'shrink-0')}
                  >
                    <ArrowLeftRight className="h-4 w-4" aria-hidden="true" /> Devolver a terreno
                  </button>
                </div>
              </div>

              {/* DRAFT PREVIEW HEADER */}
              <div className="flex justify-between items-center">
                <span className="text-xs font-semibold text-ink flex items-center gap-1.5">
                  <Eye className="h-4 w-4 text-ink-muted" aria-hidden="true" /> Vista previa del informe (A4)
                </span>
                <span className="bg-surface-raised text-ink-muted text-xs px-2 py-0.5 rounded border border-line">
                  Respaldo: <span className="font-semibold text-ink">{activeOt.sharepointStatus || 'Pendiente'}</span>
                </span>
              </div>

              {/* A4 REPORT CONTAINER */}
              <div className="bg-white text-slate-900 p-6 rounded-xl border-2 border-slate-800 font-sans shadow-2xl relative overflow-hidden text-[11px] leading-relaxed max-h-[750px] overflow-y-auto">
                
                {/* A4 Page Decorative Background Watermark */}
                <div className="absolute top-10 right-10 text-[70px] font-black text-slate-100 font-mono tracking-tighter select-none pointer-events-none uppercase">
                  ORBI O&amp;M
                </div>

                {/* Report Header */}
                <div className="border-b-2 border-slate-800 pb-4 flex justify-between items-start relative z-10">
                  <div>
                    <span className="text-[9px] font-mono font-bold tracking-widest text-emerald-600 block">ORBI ENERGY COMMAND</span>
                    <h1 className="text-sm font-black text-slate-950 tracking-tight uppercase">Informe de Entrega y Cierre Técnico</h1>
                    <span className="text-[10px] font-mono text-slate-500">Mantenimiento de Parques Fotovoltaicos</span>
                  </div>
                  <div className="text-right font-mono text-[9px]">
                    <p className="font-bold text-slate-900">DOC-ID: {activeOt.codigo}</p>
                    <p className="text-slate-500">Fecha Emisión: {new Date().toISOString().split('T')[0]}</p>
                    <p className="text-slate-500">Sincronización: LocalState</p>
                  </div>
                </div>

                {/* Section 1: OT Metadata */}
                <div className="mt-4 grid grid-cols-2 gap-y-2 gap-x-4 border-b border-slate-200 pb-3 relative z-10 bg-slate-50 p-2.5 rounded-lg">
                  <div>
                    <span className="text-[8px] font-mono text-slate-500 uppercase block font-bold">Orden de Trabajo</span>
                    <strong className="text-slate-900 text-xs font-mono">{activeOt.codigo}</strong>
                  </div>
                  <div>
                    <span className="text-[8px] font-mono text-slate-500 uppercase block font-bold">Parque Solar (PMGD)</span>
                    <strong className="text-slate-900 text-xs">{activeOt.plantaNombre}</strong>
                  </div>
                  <div>
                    <span className="text-[8px] font-mono text-slate-500 uppercase block font-bold">Activo Afectado</span>
                    <strong className="text-emerald-700 text-xs font-mono">{activeOt.activo}</strong>
                  </div>
                  <div>
                    <span className="text-[8px] font-mono text-slate-500 uppercase block font-bold">Tipo de Servicio</span>
                    <strong className="text-slate-900 text-xs">{activeOt.tipo}</strong>
                  </div>
                  <div>
                    <span className="text-[8px] font-mono text-slate-500 uppercase block font-bold">Técnico Ejecutor</span>
                    <strong className="text-slate-900">{activeOt.responsable}</strong>
                  </div>
                  <div>
                    <span className="text-[8px] font-mono text-slate-500 uppercase block font-bold">Supervisor Terreno</span>
                    <strong className="text-slate-900">{activeOt.supervisor || 'Mauricio Valdés'}</strong>
                  </div>
                </div>

                {/* Section 2: Technical Summary and Diagnosis */}
                <div className="mt-4 space-y-3 border-b border-slate-200 pb-4">
                  <h3 className="text-[10px] font-mono font-bold text-slate-950 uppercase border-b border-slate-800 pb-1 flex items-center gap-1">
                    <Briefcase className="h-3 w-3 text-emerald-600" /> Diagnóstico y Actividades Realizadas
                  </h3>
                  
                  <div>
                    <span className="text-[8px] font-mono text-slate-500 uppercase block font-bold">Diagnóstico Inicial de Entrada:</span>
                    <p className="text-slate-700 bg-slate-50 p-2 rounded border border-slate-100 italic">
                      "{activeOt.diagnosticoInicial || activeOt.observaciones || 'No se cargó diagnóstico inicial.'}"
                    </p>
                  </div>

                  <div>
                    <span className="text-[8px] font-mono text-slate-500 uppercase block font-bold">Diagnóstico Final de Terreno:</span>
                    <p className="text-slate-900 bg-slate-50 p-2 rounded border border-slate-100 font-semibold font-mono">
                      {activeOt.diagnosticoFinalTerreno || 'No se ha cargado diagnóstico final en terreno.'}
                    </p>
                  </div>

                  <div>
                    <span className="text-[8px] font-mono text-slate-500 uppercase block font-bold">Trabajos y Acciones Correctivas de Campo:</span>
                    <p className="text-slate-800 leading-relaxed">
                      {activeOt.accionRealizadaTerreno || 'No se han registrado trabajos de campo aún.'}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <span className="text-[8px] font-mono text-slate-500 uppercase block font-bold">Resultado de Operaciones:</span>
                      <strong className="text-slate-950 font-mono text-xs block uppercase">
                        {activeOt.resultadoTerreno || 'Exitoso'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[8px] font-mono text-slate-500 uppercase block font-bold">Horas Hombre Totales:</span>
                      <strong className="text-slate-950 font-mono block">
                        {activeOt.hhReales} de {activeOt.hhEstimadas} HH Estimadas
                      </strong>
                    </div>
                  </div>
                </div>

                {/* Section 3: Technical Checklist */}
                {activeOt.checklistExecution && activeOt.checklistExecution.length > 0 && (
                  <div className="mt-4 space-y-1.5 border-b border-slate-200 pb-4">
                    <h3 className="text-[10px] font-mono font-bold text-slate-950 uppercase border-b border-slate-800 pb-1 flex items-center gap-1">
                      <Layers className="h-3 w-3 text-emerald-600" /> Checklist Técnico de Campo
                    </h3>
                    <div className="grid grid-cols-1 gap-1">
                      {(activeOt.checklistExecution || []).map((item, idx) => (
                        <div key={idx} className="flex items-center justify-between py-1 px-1.5 hover:bg-slate-50 rounded">
                          <span className="text-slate-800 font-mono text-[10px]">{idx+1}. {item.item}</span>
                          <span className={`text-[9px] font-bold font-mono px-2 py-0.2 rounded-full ${
                            item.completado ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                          }`}>
                            {item.completado ? 'COMPLETO' : 'PENDIENTE'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Section 4: Spares / Materials Consumed */}
                <div className="mt-4 space-y-1.5 border-b border-slate-200 pb-4">
                  <h3 className="text-[10px] font-mono font-bold text-slate-950 uppercase border-b border-slate-800 pb-1 flex items-center gap-1">
                    <Layers className="h-3 w-3 text-emerald-600" /> Repuestos y Materiales Consumidos
                  </h3>
                  {activeOt.repuestos && activeOt.repuestos.length > 0 ? (
                    <div className="grid grid-cols-1 gap-1">
                      {activeOt.repuestos.map((item, idx) => (
                        <div key={idx} className="flex justify-between items-center bg-slate-50 p-1.5 rounded font-mono text-[10px] text-slate-800">
                          <span>{item}</span>
                          <span className="text-emerald-700 font-bold font-sans">1 Unidad &bull; Stock Sincronizado</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[10px] text-slate-500 italic">No se registraron consumos de repuestos para esta orden de trabajo.</p>
                  )}
                </div>

                {/* Section 5: Evidence Pack Images */}
                <div className="mt-4 space-y-2 border-b border-slate-200 pb-4">
                  <h3 className="text-[10px] font-mono font-bold text-slate-950 uppercase border-b border-slate-800 pb-1 flex items-center gap-1">
                    <Camera className="h-3 w-3 text-emerald-600" /> Dossier Fotográfico (Evidencia Registrada)
                  </h3>

                  {activeOt.evidencePack && activeOt.evidencePack.length > 0 ? (
                    <div className="grid grid-cols-2 gap-3">
                      {activeOt.evidencePack.map((ev) => (
                        <div key={ev.evidenceId} className="bg-slate-50 border border-slate-200 p-2 rounded-lg font-mono text-[9px] flex flex-col justify-between">
                          <div className="flex justify-between items-start gap-1">
                            <span className="font-bold text-slate-950 block truncate max-w-[130px]">{ev.label}</span>
                            <span className="bg-slate-200 text-slate-800 px-1 py-0.2 rounded-full font-bold uppercase text-[7px]">
                              {ev.type}
                            </span>
                          </div>
                          
                          {/* Visual mock image placeholder */}
                          <div className="bg-slate-200 h-20 w-full rounded my-1.5 flex items-center justify-center border border-slate-300 text-slate-500 font-sans italic text-[10px] tracking-wide relative overflow-hidden">
                            <div className="absolute top-1 left-1 bg-slate-950/60 text-white font-mono text-[7px] px-1 py-0.2 rounded">
                              Referencia
                            </div>
                            <span>[Imagen de {ev.type}]</span>
                          </div>

                          <p className="text-slate-600 line-clamp-1 italic">"{ev.description}"</p>
                          <span className="text-[8px] text-slate-400 block mt-1">Cargado: {ev.uploadedBy} &bull; {ev.uploadedAt}</span>
                        </div>
                      ))}
                    </div>
                  ) : activeOt.evidencia ? (
                    <div className="bg-slate-50 border border-slate-200 p-2 rounded-lg font-mono text-[9px] flex flex-col justify-between max-w-sm">
                      <div className="flex justify-between items-start">
                        <span className="font-bold text-slate-950 block">{activeOt.evidencia.nombreArchivo}</span>
                        <span className="bg-emerald-100 text-emerald-800 px-1 rounded">Evidencia</span>
                      </div>
                      <div className="bg-slate-200 h-24 w-full rounded my-1.5 flex items-center justify-center border border-slate-300 text-slate-500 font-sans italic text-[10px]">
                        <span>[Imagen de Evidencia]</span>
                      </div>
                      <p className="text-slate-600 italic">"{activeOt.evidencia.descripcion}"</p>
                      <span className="text-[8px] text-slate-400 block mt-1">Fecha Carga: {activeOt.evidencia.fecha}</span>
                    </div>
                  ) : (
                    <p className="text-[10px] text-slate-500 italic">No hay evidencias cargadas para esta orden de trabajo.</p>
                  )}
                </div>

                {/* Section 6: Signatures and Approvals */}
                <div className="mt-4 pt-2">
                  <div className="grid grid-cols-2 gap-4 text-center text-[9px] font-mono">
                    <div className="border-t border-slate-300 pt-3">
                      <strong className="text-slate-950 block text-xs italic">Firma Digital Registrada</strong>
                      <span className="text-slate-500 block uppercase font-bold text-[8px] mt-0.5">Operador Técnico de Terreno</span>
                      <span className="text-slate-900 block font-bold font-sans">{activeOt.responsable}</span>
                      <span className="text-slate-400 block text-[7px]">ID: OP-{(activeOt.responsable || 'LEON').substring(0,3).toUpperCase()}-942</span>
                    </div>

                    <div className="border-t border-slate-300 pt-3">
                      {activeOt.estado === 'Cerrada' ? (
                        <>
                          <strong className="text-slate-950 block text-xs italic">Firma de Cierre Digital</strong>
                          <span className="text-emerald-700 block uppercase font-bold text-[8px] mt-0.5">Supervisor Autorizado</span>
                          <span className="text-slate-900 block font-bold font-sans">{activeOt.jefeOM || activeUserName}</span>
                          <span className="text-slate-400 block text-[7px]">Sello de Seguridad ORBI SECURE</span>
                        </>
                      ) : (
                        <div className="flex flex-col items-center justify-center h-full text-slate-400">
                          <span className="border border-dashed border-slate-300 px-3 py-1.5 rounded bg-slate-50 text-[8px] uppercase font-bold tracking-wider">
                            Firma Pendiente
                          </span>
                          <span className="text-[8px] text-slate-400 mt-1 block">Requiere "Enviar a Cierre"</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Footer and Security Stamp */}
                <div className="mt-6 border-t border-slate-300 pt-3 text-[10px] text-slate-500 flex justify-between items-center">
                  <span>ORBI O&amp;M Work Center · Informe de cierre de OT</span>
                  <span className="bg-slate-100 text-slate-600 px-2 py-0.5 rounded border border-slate-200">
                    Vista previa
                  </span>
                </div>

              </div>

              {/* Extra Document Details (SharePoint Folder Path) */}
              <div className="bg-surface border border-line p-4 rounded-[var(--radius-control)] space-y-2">
                <span className="text-sm font-semibold text-ink block">
                  Carpeta de SharePoint (simulada)
                </span>
                <p className="text-xs font-mono text-ink bg-surface-raised p-2.5 rounded border border-line break-all leading-normal">
                  {activeOt.sharepointPath || `01 - Reportes OT/Planta_${activeOt.plantaNombre}_${activeOt.codigo}_PENDIENTE.pdf`}
                </p>
                {activeOt.sharepointFiles && (
                  <div className="space-y-1">
                    <span className="text-xs text-ink-muted block">Archivos del informe:</span>
                    <ul className="text-xs font-mono text-ink list-disc list-inside pl-1 space-y-0.5">
                      {activeOt.sharepointFiles.map((file, i) => (
                        <li key={i}>{file}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

            </div>
          ) : (
            <div className="bg-surface border border-dashed border-line rounded-[var(--radius-card)] p-12 text-center text-ink-muted text-xs">
              Selecciona una OT de la bandeja para ver la vista previa del informe y sus acciones de cierre.
            </div>
          )}
        </div>

      </div>

      {/* 4. DEVOLUTION TO TERRAIN MODAL/OVERLAY */}
      {devolvingOt && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-surface border border-line rounded-[var(--radius-card)] w-full max-w-lg shadow-2xl overflow-hidden animate-scale-up text-sm text-ink">
            
            {/* Modal Header */}
            <div className="bg-surface-raised p-5 border-b border-line flex justify-between items-center">
              <div>
                <span className="text-xs text-danger bg-danger/10 px-2 py-0.5 rounded border border-danger/20 font-bold">
                  Devolver a ejecución
                </span>
                <h3 className="text-sm font-semibold text-ink mt-1">
                  Devolver la OT {devolvingOt.codigo} a terreno
                </h3>
              </div>
              <button
                onClick={() => setDevolvingOt(null)}
                className="text-ink-muted hover:text-ink p-1 rounded-lg border border-line hover:bg-surface"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4">
              
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-ink-muted">Motivo principal</label>
                <select
                  value={motivoDevolucion}
                  onChange={(e) => setMotivoDevolucion(e.target.value)}
                  className={inputClass}
                >
                  <option value="Evidencia insuficiente">Evidencia fotográfica insuficiente o borrosa</option>
                  <option value="Checklist incompleto">Checklist técnico de campo incompleto</option>
                  <option value="Falta de torque / pruebas">Falta registrar valores de torque o mediciones I-V</option>
                  <option value="Observación HSE abierta">Existe una observación de seguridad HSE pendiente</option>
                  <option value="Error de repuestos">Error en la declaración de repuestos consumidos</option>
                  <option value="Falta firma AST">Falta firma digital de Análisis de Seguridad en el Trabajo</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-ink-muted">Qué debe corregir el técnico</label>
                <textarea
                  rows={3}
                  placeholder="Escriba comentarios claros para el técnico en terreno sobre qué debe corregir..."
                  value={comentarioDevolucion}
                  onChange={(e) => setComentarioDevolucion(e.target.value)}
                  className={textareaClass}
                ></textarea>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-ink-muted">Elementos que faltan</label>
                <input
                  type="text"
                  placeholder="Ej: Foto 'Después' de filtros limpios en Inversor INV-02"
                  value={detallesFaltantes}
                  onChange={(e) => setDetallesFaltantes(e.target.value)}
                  className={inputClass}
                />
              </div>

              {/* Informative warning */}
              <div className="bg-danger/10 border border-danger/20 p-3 rounded-lg flex items-start gap-2 text-sm text-ink">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-danger" aria-hidden="true" />
                <p>
                  Al confirmar, la OT pasa a <strong>Devuelta a ejecución</strong> y el técnico responsable ve las correcciones en su bandeja de terreno.
                </p>
              </div>

            </div>

            {/* Modal Footer */}
            <div className="bg-surface-raised p-4 border-t border-line flex gap-3">
              <button
                onClick={() => setDevolvingOt(null)}
                className={buttonClass('ghost', 'md', 'flex-1')}
              >
                Cancelar
              </button>
              
              <button
                onClick={handleDevolveConfirm}
                className={buttonClass('danger', 'md', 'flex-1')}
              >
                <Send className="h-4 w-4" aria-hidden="true" /> Devolver a terreno
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
