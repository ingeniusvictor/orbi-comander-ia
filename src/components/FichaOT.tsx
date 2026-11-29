/**
 * Ficha "Editar OT" de OT Center (estructura de "Edit Work Order" de SoftWrench, más clara).
 *
 * Encabezado con OT / Planta / Descripción, Anterior/Siguiente sobre la lista filtrada, Volver a la lista,
 * Imprimir y Guardar (única acción principal). Pestañas: Detalle · Checklist · Horas · Bitácora ·
 * Evidencias · Permisos · Repuestos · Relacionadas.
 *
 * Reglas que se conservan de la ficha anterior:
 *  - Todo cambio de estado pasa por `transitionOT` (selector con solo las transiciones válidas).
 *  - 17G: revisión de lo terminado (Completar / Pasar a revisión QA / Devolver a terreno) según rol;
 *    sin cadena de firmas. Las validaciones HSE y Calidad se guardan al momento.
 *  - Devolución a terreno con motivo; reapertura por jefatura.
 *  - Cobrable, hallazgos/seguimientos, alarmas de origen, enlace a SoftWrench y campos CMMS
 *    (activo, motivo de espera, codificación de falla, líneas de HH).
 */
import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, ArrowLeft, Check, ChevronLeft, ChevronRight, Copy, ExternalLink, FileText, History,
  Image as ImageIcon, PenLine, Printer, RotateCcw, Undo2,
} from 'lucide-react';
import type { OT, OTEstado, PTW, Planta, RoleType } from '../types';
import { transitionOT, nextEstados, softwrenchCodeOf, closureBlockers, esCompletada, esRevisionQA, esTerminadaEnTerreno, rolesQueRevisan, ROLES_REVISION } from '../domain/otStateMachine';
import { completarOT, devolverATerreno, pasarARevisionQA, etapaRevision, ETAPAS_REVISION } from '../domain/cierre';
import HallazgoSeguimiento from './HallazgoSeguimiento';
import InformeOT from './InformeOT';
import { requiresFailureCode } from '../domain/cmms';
import { followUpsOf } from '../domain/seguimiento';
import { ROLES_COBRO } from '../domain/aprobacion';
import { plazoDe } from '../domain/plazos';
import { localIsoDate } from '../domain/cmms';
import { loadInventoryMovements } from '../data/db';
import { notify } from './Toaster';
import PageHeader from './ui/PageHeader';
import Button from './ui/Button';
import Tabs, { panelId, tabId } from './ui/Tabs';
import StatusBadge, { Badge } from './ui/StatusBadge';
import { FormSection, Field, inputClass, selectClass, textareaClass } from './ui/FormSection';
import {
  OrigenAlarmas, EnlaceSoftwrench, OrigenHallazgo, PlazoOT, CobrableOT, ActivoOT, MotivoEspera, CodigoFalla, LineasHH,
} from './OTMaintenanceFields';
import { fechaCorta, PrioridadTexto } from './TablaOTs';

type Pestaña = 'detalle' | 'checklist' | 'horas' | 'bitacora' | 'evidencias' | 'permisos' | 'repuestos' | 'relacionadas';

type Stage = 'HSE' | 'Calidad';

export interface FichaOTProps {
  ot: OT;
  ots: OT[];
  plantas: Planta[];
  ptws: PTW[];
  userRole: string;
  activeUserName: string;
  escalaciones?: any[];
  repuestos?: any[];
  recursosPersonas?: any[];
  onUpdate: (ots: OT[]) => void;
  onAddAuditLog: (accion: string, modulo: string, otCode?: string, plantaName?: string, comentario?: string, criticidad?: 'Baja' | 'Media' | 'Alta' | 'Crítica') => void;
  onClose: () => void;
  /** OT anterior y siguiente de la lista filtrada. */
  anterior?: OT | null;
  siguiente?: OT | null;
  posicion?: { indice: number; total: number };
  /** Abrir otra OT (Anterior/Siguiente u OT relacionada). */
  onIr: (codigo: string) => void;
  /** Ir a la pestaña Permisos de trabajo de OT Center. */
  onIrPermisos?: () => void;
}

const MOTIVOS_DEVOLUCION = [
  ['Evidencia insuficiente', 'Evidencia fotográfica insuficiente o poco clara'],
  ['Checklist incompleto', 'Checklist técnico incompleto'],
  ['Falta firma AST', 'Falta la firma de la AST en terreno'],
  ['Bloqueo no resuelto', 'Bloqueo reportado sin solucionar'],
  ['Falta registrar HH', 'Horas hombre no registradas'],
  ['Otro motivo', 'Otro motivo operacional'],
] as const;

function sinVacios(...xs: (string | undefined | null | false)[]) {
  return xs.filter(Boolean).join(' · ');
}

function fechaHora(s?: string) {
  if (!s) return '';
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? s : d.toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'short' });
}

/** Indicador de criterio de cierre: texto con color de estado. */
function Criterio({ label, ok, texto, pendiente = 'danger' }: { label: string; ok: boolean; texto: string; pendiente?: 'danger' | 'warn' }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-line bg-surface-raised px-3 py-2 text-sm">
      <span className="text-ink-muted">{label}</span>
      <span className={`font-medium ${ok ? 'text-ok' : pendiente === 'warn' ? 'text-warn' : 'text-danger'}`}>{texto}</span>
    </div>
  );
}

function Tabla({ caption, columnas, filas, vacio }: { caption: string; columnas: string[]; filas: React.ReactNode[][]; vacio: string }) {
  return (
    <div className="overflow-x-auto rounded-[var(--radius-card)] border border-line">
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-surface-raised">
          <tr>{columnas.map(c => <th key={c} scope="col" className="px-3 py-2 text-left text-xs font-semibold text-ink-muted">{c}</th>)}</tr>
        </thead>
        <tbody>
          {filas.map((f, i) => (
            <tr key={i} className="border-t border-line align-top">
              {f.map((c, j) => <td key={j} className="px-3 py-2 text-ink">{c}</td>)}
            </tr>
          ))}
          {filas.length === 0 && <tr><td colSpan={columnas.length} className="px-3 py-8 text-center text-ink-muted">{vacio}</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

export default function FichaOT({
  ot, ots, plantas, ptws, userRole, activeUserName, escalaciones = [], repuestos = [], recursosPersonas = [],
  onUpdate, onAddAuditLog, onClose, anterior, siguiente, posicion, onIr, onIrPermisos,
}: FichaOTProps) {
  const rol = userRole as RoleType;
  const [draft, setDraft] = useState<OT>(ot);
  const [base, setBase] = useState<OT>(ot);
  const [tab, setTab] = useState<Pestaña>('detalle');
  const [transitionError, setTransitionError] = useState<string | null>(null);
  const [comentarioRevisor, setComentarioRevisor] = useState('');
  const [comentarioEstado, setComentarioEstado] = useState('');
  const [qaAbierta, setQaAbierta] = useState(false);
  const [motivoQA, setMotivoQA] = useState('');
  const [devolucionAbierta, setDevolucionAbierta] = useState(false);
  const [motivoDevolucion, setMotivoDevolucion] = useState<string>('Evidencia insuficiente');
  const [comentarioDevolucion, setComentarioDevolucion] = useState('');
  const [detallesFaltantes, setDetallesFaltantes] = useState('');
  const [archivoNombre, setArchivoNombre] = useState('');
  const [archivoDesc, setArchivoDesc] = useState('');

  const sucio = JSON.stringify(draft) !== JSON.stringify(base) || Boolean(archivoNombre || archivoDesc);

  // Si la OT cambia en el servidor y no hay cambios locales, se muestra la versión nueva
  useEffect(() => {
    if (JSON.stringify(draft) === JSON.stringify(base)) {
      setDraft(ot);
      setBase(ot);
    }
  }, [ot]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (patch: Partial<OT>) => setDraft(d => ({ ...d, ...patch }));
  const canEditPlanning = ['SUPER_ADMIN_ORBI', 'GERENCIA', 'JEFE_OM', 'COORDINADOR_OM', 'PLANIFICACION', 'SUPERVISOR_TERRENO'].includes(userRole);
  const puedeCobrar = ROLES_COBRO.includes(rol);
  const planta = plantas.find(p => p.id === draft.plantaId);
  const hoy = localIsoDate();

  /** Persiste la OT en la lista y deja la ficha sin cambios pendientes. */
  const persistir = (updated: OT) => {
    const idx = ots.findIndex(o => o.codigo === updated.codigo);
    if (idx === -1) return false;
    const list = [...ots];
    list[idx] = updated;
    onUpdate(list);
    setDraft(updated);
    setBase(updated);
    return true;
  };

  // ── Cambio de estado: siempre por la máquina de estados ──
  const cambiarEstado = (targetState: OTEstado) => {
    setTransitionError(null);
    // Revisión QA y devolución necesitan un comentario real (no el texto automático)
    if ((targetState === 'Revisión QA' || targetState === 'Devuelta a ejecución') && comentarioEstado.trim().length < 5) {
      setTransitionError(`Escribe en "Comentario del cambio" el motivo para pasar a "${targetState}" (al menos 5 caracteres).`);
      return;
    }
    const result = transitionOT(draft, targetState, {
      usuario: activeUserName,
      rol,
      escalaciones,
      comentario: comentarioEstado.trim() || `Cambio de estado manual a ${targetState}`,
    });
    if (result.ok === false) {
      setTransitionError(result.error);
      return;
    }
    setDraft(result.ot);
    setComentarioEstado('');
    if (targetState === 'Reabierta') {
      onAddAuditLog('Reapertura', 'ORBI OT Center', draft.codigo, draft.plantaNombre,
        `La OT ${draft.codigo} ha sido reabierta manualmente por ${activeUserName} (${userRole}).`, 'Alta');
    } else {
      onAddAuditLog(`Estado OT → ${targetState}`, 'ORBI OT Center', draft.codigo, draft.plantaNombre,
        `OT ${draft.codigo} cambió de estado a ${targetState}.`, esCompletada(targetState) || esRevisionQA(targetState) ? 'Alta' : 'Media');
    }
    notify(`Estado cambiado a "${targetState}". Recuerda guardar la OT.`);
  };

  const guardar = () => {
    let updated = { ...draft };
    if (archivoNombre && archivoDesc) {
      const newEv = { url: 'attached_evidence.png', nombreArchivo: archivoNombre, descripcion: archivoDesc, fecha: hoy };
      updated.evidencia = newEv;
      updated.evidencias = [...(updated.evidencias || []), newEv];
    } else if (archivoNombre || archivoDesc) {
      notify('Para registrar la evidencia completa el nombre y la descripción, o deja ambos vacíos.');
      return;
    }
    if (!persistir(updated)) return;
    setArchivoNombre('');
    setArchivoDesc('');
    setTransitionError(null);
    onAddAuditLog('Modificación OT', 'ORBI OT Center', updated.codigo, updated.plantaNombre,
      `Se actualizaron parámetros de ejecución en la ficha de la OT ${updated.codigo}.`);
    notify(`OT ${updated.codigo} guardada.`);
  };

  // ── Firmas rápidas (sin cambio de estado) ──
  const firmaRapida = (roleLabel: string) => {
    const updated: OT = {
      ...draft,
      approvals: [...(draft.approvals || []), { rol: roleLabel, nombre: activeUserName, fecha: new Date().toISOString(), comentario: `Firma digital acreditada por rol ${roleLabel}.` }],
      historialCambios: [...(draft.historialCambios || []), { fecha: hoy, usuario: activeUserName, accion: 'Firma Digital', detalle: `Se firmó el protocolo como ${roleLabel}` }],
    };
    if (roleLabel === 'HSE') updated.validacionHSE = 'Aprobado';
    if (roleLabel === 'CALIDAD') updated.validacionCalidad = 'Aprobado';
    setDraft(updated);
    notify('Firma agregada. Guarda la OT para registrarla.');
  };

  // ── Validación HSE o Calidad (sin cambio de estado): se guarda al momento ──
  const aprobarEtapa = (stage: Stage) => {
    const now = new Date().toISOString();
    const updated: OT = {
      ...draft,
      approvals: [...(draft.approvals || []), { rol: stage, nombre: activeUserName, fecha: now, comentario: comentarioRevisor || `Validación ${stage} por ${activeUserName}.` }],
      historialCambios: [...(draft.historialCambios || []), { fecha: now.split('T')[0], usuario: activeUserName, accion: `Validación ${stage}`, detalle: 'Validación otorgada' }],
    };
    if (stage === 'HSE') {
      updated.validacionHSE = 'Aprobado';
      updated.firmaHSESimulada = activeUserName;
      updated.comentarioHSE = comentarioRevisor;
    } else {
      updated.validacionCalidad = 'Aprobado';
      updated.firmaCalidadSimulada = activeUserName;
      updated.comentarioCalidad = comentarioRevisor;
    }
    persistir(updated);
    setComentarioRevisor('');
    onAddAuditLog(`Validación ${stage}`, 'ORBI OT Center', updated.codigo, updated.plantaNombre, `Validación ${stage} otorgada por ${activeUserName}.`, 'Media');
    notify(`Validación ${stage} registrada.`);
  };

  // ── 17G: revisión de lo terminado en terreno ──
  const etapa = etapaRevision(draft);
  const puedeRevisarla = Boolean(etapa) && rolesQueRevisan(draft.estado).includes(rol);

  const completar = () => {
    const r = completarOT(draft, { usuario: activeUserName, rol, escalaciones, comentario: comentarioRevisor });
    if (r.ok === false) return notify(r.error);
    persistir(r.ot);
    setComentarioRevisor('');
    onAddAuditLog('OT completada', 'ORBI OT Center', r.ot.codigo, r.ot.plantaNombre,
      `OT ${r.ot.codigo} completada por ${activeUserName} (${etapa ? ETAPAS_REVISION[etapa] : ''}).`, 'Alta');
    notify(`OT ${r.ot.codigo} completada.`);
  };

  const pasarQA = () => {
    const r = pasarARevisionQA(draft, motivoQA, { usuario: activeUserName, rol, escalaciones });
    if (r.ok === false) return notify(r.error);
    persistir(r.ot);
    setQaAbierta(false);
    setMotivoQA('');
    onAddAuditLog('Revisión QA', 'ORBI OT Center', r.ot.codigo, r.ot.plantaNombre, `OT pasada a Revisión QA por ${activeUserName}: ${r.ot.motivoQA}`, 'Alta');
    notify('La OT pasó a Revisión QA.');
  };

  const devolver = () => {
    if (!comentarioDevolucion.trim() || !detallesFaltantes.trim()) {
      notify('Indica qué debe completar el técnico y las instrucciones de corrección.');
      return;
    }
    const r = transitionOT(draft, 'Devuelta a ejecución', {
      usuario: activeUserName, rol,
      comentario: `Devuelta por ${activeUserName}: ${motivoDevolucion}. ${comentarioDevolucion}`,
    }, { motivoDevolucion, comentarioDevolucion, detallesFaltantes });
    if (r.ok === false) {
      notify(r.error);
      return;
    }
    persistir(r.ot);
    setDevolucionAbierta(false);
    setComentarioDevolucion('');
    setDetallesFaltantes('');
    onAddAuditLog('Devolución a ejecución', 'ORBI OT Center', r.ot.codigo, r.ot.plantaNombre,
      `OT devuelta a ejecución por ${activeUserName}. Motivo: ${motivoDevolucion}. Comentario: ${comentarioDevolucion}`, 'Alta');
    notify('La OT fue devuelta a terreno.');
  };

  const reporte = useMemo(() => reporteCierre(draft, planta?.zona), [draft, planta?.zona]);
  const [informe, setInforme] = useState(false);

  const copiarReporte = () => {
    navigator.clipboard?.writeText(reporte).then(() => notify('Reporte de cierre copiado.'), () => notify('No se pudo copiar el reporte.'));
  };

  const ir = (o?: OT | null) => {
    if (!o) return;
    if (sucio) {
      notify('Tienes cambios sin guardar en esta OT. Guárdalos o vuelve a la lista para descartarlos.');
      return;
    }
    onIr(o.codigo);
  };

  // ── Datos de las pestañas ──
  const checklistExec = draft.checklistExecution || [];
  const checklistPlantilla = draft.checklist || [];
  const evidencias = draft.evidencias || (draft.evidencia ? [draft.evidencia] : []);
  const pack = draft.evidencePack || [];
  const permisos = ptws.filter(p => p.otCodigos?.includes(draft.codigo));
  const movimientos = useMemo(() => {
    try { return loadInventoryMovements().filter(m => m.otAsociada === draft.codigo); } catch { return []; }
  }, [draft.codigo]);
  const seguimientos = followUpsOf(draft, ots);
  const escalamientos = escalaciones.filter(e => e.otVinculada === draft.codigo);
  const relacionadas = (draft.alarmasOrigen?.length || 0) + (draft.otOrigen ? 1 : 0) + seguimientos.length + escalamientos.length;
  const historial = draft.lifecycleHistory || [];
  const bloqueosCierre = closureBlockers(draft, { escalaciones });
  // Último paso a terminada en terreno (Por revisar / Revisión QA desde la ejecución)
  const terminoTerreno = [...(draft.lifecycleHistory || [])].reverse().find(h => esTerminadaEnTerreno(h.estadoNuevo) && !esTerminadaEnTerreno(h.estadoAnterior));
  const persona = recursosPersonas.find(rp => rp.nombre === draft.responsable || rp.name === draft.responsable);
  const plazo = plazoDe(draft, hoy);

  const tabs: { id: Pestaña; label: string; count?: number }[] = [
    { id: 'detalle', label: 'Detalle' },
    { id: 'checklist', label: 'Checklist', count: checklistExec.length || checklistPlantilla.length },
    { id: 'horas', label: 'Horas', count: draft.laborLines?.length || 0 },
    { id: 'bitacora', label: 'Bitácora', count: historial.length },
    { id: 'evidencias', label: 'Evidencias', count: evidencias.length + pack.filter(e => e.fileUrl || e.simulatedFileName).length },
    { id: 'permisos', label: 'Permisos', count: permisos.length },
    { id: 'repuestos', label: 'Repuestos', count: (draft.repuestosRequeridos?.length || 0) + movimientos.length },
    { id: 'relacionadas', label: 'Relacionadas', count: relacionadas },
  ];

  const descripcion = draft.diagnosticoInicial || draft.observaciones;

  return (
    <div id="panel-editor-ot" className="space-y-5">
      {informe && <InformeOT ot={draft} plantas={plantas} permisos={permisos} generadoPor={activeUserName} onClose={() => setInforme(false)} />}
      <PageHeader
        titulo="Editar OT"
        migas={['Órdenes de trabajo', 'Lista', draft.codigo]}
        acciones={
          <div className="flex w-full flex-wrap items-center gap-2 print:hidden">
            <Button variant="ghost" icon={<ArrowLeft />} onClick={onClose}>Volver a la lista</Button>
            <span className="mx-1 h-6 w-px bg-line" aria-hidden="true" />
            <Button variant="ghost" icon={<ChevronLeft />} disabled={!anterior} onClick={() => ir(anterior)}>Anterior</Button>
            {posicion && posicion.indice >= 0 && (
              <span className="text-sm text-ink-muted tabular-nums">{posicion.indice + 1} de {posicion.total}</span>
            )}
            <Button variant="ghost" disabled={!siguiente} onClick={() => ir(siguiente)}>
              Siguiente <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
            <span className="mx-1 h-6 w-px bg-line" aria-hidden="true" />
            <Button variant="ghost" icon={<Printer />} onClick={() => setInforme(true)}>Imprimir / PDF</Button>
            <Button variant="ghost" icon={<Copy />} onClick={copiarReporte}>Copiar reporte</Button>
            <div className="ml-auto flex items-center gap-3">
              {sucio && <span className="text-sm text-warn" role="status">Cambios sin guardar</span>}
              <Button variant="primary" icon={<Check />} onClick={guardar}>Guardar</Button>
            </div>
          </div>
        }
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="min-w-0 text-base text-ink">
            <span className="font-mono font-semibold">{draft.codigo}</span>
            <span className="px-2 text-ink-muted" aria-hidden="true">/</span>
            <span>{draft.plantaNombre}</span>
            <span className="px-2 text-ink-muted" aria-hidden="true">/</span>
            <span>{draft.activo}</span>
          </p>
          <StatusBadge estado={draft.estado} />
          <span className="text-sm text-ink-muted">Prioridad <PrioridadTexto prioridad={draft.prioridad} /></span>
          {draft.cobrable && <Badge tono="ok">Cobrable</Badge>}
        </div>
        {descripcion && <p className="mt-1 max-w-4xl text-sm text-ink-muted text-pretty">{descripcion}</p>}
      </PageHeader>

      {/* Estado: solo transiciones válidas, siempre por transitionOT */}
      <div className="flex flex-wrap items-end gap-3 print:hidden">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-muted">Estado</span>
          <select
            className={`${selectClass} min-w-72`}
            value={draft.estado}
            onChange={e => cambiarEstado(e.target.value as OTEstado)}
          >
            <option value={draft.estado}>{draft.estado} · {softwrenchCodeOf(draft.estado)}</option>
            {nextEstados(draft.estado).map(st => <option key={st} value={st}>{st} · {softwrenchCodeOf(st)}</option>)}
          </select>
        </label>
        <label className="block min-w-64 flex-1">
          <span className="mb-1 block text-xs font-medium text-ink-muted">Comentario del cambio (obligatorio para Revisión QA o devolver)</span>
          <input className={inputClass} value={comentarioEstado} onChange={e => setComentarioEstado(e.target.value)} placeholder="Motivo o detalle del cambio de estado" />
        </label>
        <Button variant="secondary" icon={<History />} onClick={() => setTab('bitacora')}>Historial</Button>
        {esCompletada(draft.estado) && ['JEFE_OM', 'SUPER_ADMIN_ORBI'].includes(userRole) && (
          <Button variant="secondary" icon={<RotateCcw />} onClick={() => cambiarEstado('Reabierta')}>Reabrir OT</Button>
        )}
      </div>
      {transitionError && (
        <div role="alert" className="flex items-start gap-2 rounded-[var(--radius-control)] border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{transitionError}</span>
        </div>
      )}

      <Tabs tabs={tabs} value={tab} onChange={setTab} ariaLabel="Pestañas de la OT" idPrefix="ficha-ot" className="print:hidden" />

      <div role="tabpanel" id={panelId('ficha-ot', tab)} aria-labelledby={tabId('ficha-ot', tab)} className="space-y-5">
        {tab === 'detalle' && (
          <>
            <FormSection titulo="Datos de la OT" columnas={4}>
              <Field label="OT" value={draft.codigo} mono />
              <Field label="Planta" value={sinVacios(draft.plantaNombre, planta?.zona && `Zona ${planta.zona}`)} />
              <div className="sm:col-span-2"><ActivoOT ot={draft} canEditPlanning={canEditPlanning} onChange={set} denso /></div>
              <Field label="Tipo" value={draft.tipo} />
              <Field label="Prioridad" value={draft.prioridad} />
              <Field label="Criticidad" value={draft.criticidad} />
              <Field label="Origen" value={draft.origen} />
              <Field label="Riesgo de disponibilidad" value={draft.riesgoDisponibilidad} />
              <Field label="Impacto operacional" value={draft.impactoOperacional || draft.impacto} />
              <Field label="Estado SoftWrench" value={sinVacios(softwrenchCodeOf(draft.estado), draft.softwrench && `OT ${draft.softwrench.wonum} en SoftWrench`)} mono />
              <div className="sm:col-span-1"><MotivoEspera ot={draft} onChange={set} denso /></div>
              <Field label={`Avance (${draft.avance || 0} %)`}>
                {id => (
                  <input id={id} type="range" min={0} max={100} value={draft.avance || 0} onChange={e => set({ avance: Number(e.target.value) })}
                    className="mt-3 w-full accent-[var(--color-accent-strong)]" />
                )}
              </Field>
              <Field label="Bloqueo operacional">
                {id => (
                  <label htmlFor={id} className="flex min-h-10 items-center gap-2 text-sm text-ink">
                    <input id={id} type="checkbox" className="h-4 w-4 accent-[var(--color-danger)]" checked={Boolean(draft.bloqueada)} onChange={e => set({ bloqueada: e.target.checked })} />
                    <span className={draft.bloqueada ? 'font-medium text-danger' : ''}>{draft.bloqueada ? 'Sí, bloqueada' : 'No'}</span>
                  </label>
                )}
              </Field>
              {draft.softwrench && <div className="col-span-full"><EnlaceSoftwrench ot={draft} /></div>}
            </FormSection>

            <FormSection titulo="Responsables" columnas={4}>
              <Field label="Técnico responsable" value={draft.responsable || draft.tecnicoAsignado || 'Sin asignar'} hint={persona?.cargaSemanal ? `Carga semanal: ${persona.cargaSemanal}` : undefined} />
              <Field label="Supervisor de terreno" value={draft.supervisorTerreno || draft.supervisor} />
              <Field label="Coordinador O&M" value={draft.coordinadorOM || draft.coordinador} />
              <Field label="Jefe de terreno" value={draft.jefeOM} />
              {(draft.aprobadaPor || draft.fechaAprobacion) && <Field label="Aprobada por" value={sinVacios(draft.aprobadaPor, fechaCorta(draft.fechaAprobacion))} />}
              {draft.reportadoPor && <Field label="Reportada por" value={draft.reportadoPor} />}
              {draft.areaTransversal && draft.areaTransversal !== 'Ninguna' && <Field label="Área transversal" value={draft.areaTransversal} />}
            </FormSection>

            <FormSection titulo="Fechas y plazo" columnas={4}>
              <Field label="Fecha programada" value={fechaCorta(draft.fechaProgramada || draft.fechaInicio)} mono />
              <Field label="Horario estimado" value={draft.horaInicioEstimada && `${draft.horaInicioEstimada}–${draft.horaTerminoEstimada || ''}`} mono />
              <Field label="Fecha límite" value={fechaCorta(draft.fechaLimite)} mono />
              <Field label="Fecha objetivo del contrato" value={fechaCorta(draft.fechaObjetivo)} mono />
              <Field label="Plazo" span={2} value={plazo.estado === 'sin_plazo' ? '' : <PlazoOT ot={draft} />} />
              <Field label="Fecha de cierre" value={fechaCorta(draft.fechaCierre)} mono />
              <Field label="Reprogramaciones" value={draft.reprogramacionesCount ? `${draft.reprogramacionesCount}${draft.ultimoMotivoReprogramacion ? ` · ${draft.ultimoMotivoReprogramacion}` : ''}` : ''} />
              <Field label="Dependencias" span="full" value={draft.dependencias && draft.dependencias !== 'Ninguna' ? draft.dependencias : ''} />
            </FormSection>

            <FormSection
              titulo="Reporte de falla"
              columnas={1}
              descripcion={requiresFailureCode(draft.tipo) ? 'Problema, causa y acción: obligatorio para completar correctivas y emergencias.' : `No se exige en OTs de tipo ${draft.tipo}.`}
            >
              {requiresFailureCode(draft.tipo) ? <CodigoFalla ot={draft} onChange={set} denso /> : <p className="text-sm text-ink-muted">Sin codificación de falla.</p>}
            </FormSection>

            <FormSection titulo="Notas" columnas={2}>
              <Field label="Diagnóstico inicial" span="full" value={draft.diagnosticoInicial || draft.observaciones} />
              <Field label="Diagnóstico de terreno" value={draft.diagnosticoFinalTerreno} />
              <Field label="Acción realizada en terreno" value={draft.accionRealizadaTerreno} />
              <Field label="Resultado en terreno" value={draft.resultadoTerreno} />
              <Field label="Comentario de propuesta de cierre" value={draft.comentarioPropuestaCierre} />
              <Field label="Diagnóstico final técnico" span="full">
                {id => (
                  <textarea id={id} rows={3} className={textareaClass} value={draft.closeSummary || ''} onChange={e => set({ closeSummary: e.target.value })}
                    placeholder="Hallazgos finales, fallas confirmadas y solución aplicada en terreno" />
                )}
              </Field>
            </FormSection>

            {(puedeCobrar || draft.cobrable) && (
              <FormSection titulo="Cobro al cliente" columnas={1} descripcion="Marca la OT como cobrable cuando el cliente aprobó pagar el trabajo.">
                <CobrableOT ot={draft} puedeCobrar={puedeCobrar} onChange={set} denso />
              </FormSection>
            )}

            <FormSection titulo="Revisión" columnas={1} descripcion="Estado de la revisión, lo que falta para completar la OT y las acciones según tu rol. Lo que hagas aquí se guarda al momento.">
              <div className="grid gap-2 sm:grid-cols-3">
                <Criterio label="Etapa" ok={esCompletada(draft.estado)} pendiente="warn"
                  texto={esCompletada(draft.estado) ? 'Completada' : etapa ? ETAPAS_REVISION[etapa] : 'Aún en terreno'} />
                <Criterio label="Terminó en terreno" ok={Boolean(terminoTerreno)} pendiente="warn"
                  texto={terminoTerreno ? `${terminoTerreno.usuario} · ${fechaHora(terminoTerreno.fecha)}` : 'Pendiente'} />
                <Criterio label="Completada por" ok={esCompletada(draft.estado)} pendiente="warn"
                  texto={esCompletada(draft.estado) ? sinVacios(draft.completadaPor || draft.approvals?.at(-1)?.nombre || 'Registrada', fechaCorta(draft.fechaCierre)) : 'Pendiente'} />
              </div>
              {draft.motivoQA && (esRevisionQA(draft.estado) || esCompletada(draft.estado)) && (
                <div className="rounded-[var(--radius-control)] border border-danger/30 bg-danger/5 px-4 py-3 text-sm">
                  <p className="font-medium text-danger">Motivo de la revisión QA</p>
                  <p className="text-ink">{draft.motivoQA}</p>
                </div>
              )}
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                <Criterio label="Horas hombre" ok={(draft.hhReales || 0) > 0} texto={`${draft.hhReales || 0} HH`} />
                <Criterio label="AST" ok={!draft.requiereAST || Boolean(draft.astFirmado)} texto={draft.astFirmado ? 'Firmada' : draft.requiereAST ? 'Pendiente' : 'No requerida'} />
                <Criterio label="Validación HSE" ok={!draft.requiereValidacionHSE || draft.validacionHSE === 'Aprobado'} pendiente="warn" texto={draft.validacionHSE === 'Aprobado' ? 'Aprobada' : draft.requiereValidacionHSE ? 'Pendiente' : 'No requerida'} />
                <Criterio label="Validación Calidad" ok={!draft.requiereValidacionCalidad || draft.validacionCalidad === 'Aprobado'} pendiente="warn" texto={draft.validacionCalidad === 'Aprobado' ? 'Aprobada' : draft.requiereValidacionCalidad ? 'Pendiente' : 'No requerida'} />
                <Criterio label="Bloqueos" ok={!draft.bloqueada} texto={draft.bloqueada ? 'OT bloqueada' : 'Sin bloqueos'} />
                <Criterio label="Checklist" ok={checklistExec.every(c => c.completado || c.noAplica)} pendiente="warn" texto={`${checklistExec.filter(c => c.completado || c.noAplica).length} de ${checklistExec.length}`} />
                <Criterio label="Resultado" ok={Boolean(draft.resultadoTerreno)} pendiente="warn" texto={draft.resultadoTerreno || 'Sin definir'} />
                <Criterio label="Avance" ok={(draft.avance || 0) >= 100} pendiente="warn" texto={`${draft.avance || 0} %`} />
              </div>

              {bloqueosCierre.length > 0 ? (
                <div className="rounded-[var(--radius-control)] border border-warn/30 bg-warn/5 px-4 py-3 text-sm">
                  <p className="font-medium text-warn">Para completar falta:</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5 text-ink">{bloqueosCierre.map(b => <li key={b}>{b}</li>)}</ul>
                </div>
              ) : (
                <p className="text-sm text-ok">No falta nada para completar esta OT.</p>
              )}

              {draft.estado === 'Devuelta a ejecución' && (
                <div className="rounded-[var(--radius-control)] border border-danger/30 bg-danger/5 px-4 py-3 text-sm space-y-1">
                  <p className="font-medium text-danger">Última devolución a terreno</p>
                  <p className="text-ink"><span className="text-ink-muted">Motivo:</span> {draft.motivoDevolucion || 'Sin motivo'}</p>
                  {draft.comentarioDevolucion && <p className="text-ink"><span className="text-ink-muted">Instrucciones:</span> {draft.comentarioDevolucion}</p>}
                  {draft.detallesFaltantes && <p className="text-ink"><span className="text-ink-muted">Qué debe completar:</span> {draft.detallesFaltantes}</p>}
                </div>
              )}

              {(puedeRevisarla || userRole === 'HSE' || userRole === 'CALIDAD') && (
                <Field label="Comentario de quien revisa (opcional)">
                  {id => <textarea id={id} rows={2} className={textareaClass} value={comentarioRevisor} onChange={e => setComentarioRevisor(e.target.value)} placeholder="Observaciones de la revisión" />}
                </Field>
              )}

              <div className="flex flex-wrap gap-2">
                {puedeRevisarla && (
                  <Button variant="primary" icon={<Check />} disabled={bloqueosCierre.length > 0} onClick={completar}
                    title={bloqueosCierre.length ? 'Primero resuelve lo que falta para completar' : undefined}>
                    Completar OT
                  </Button>
                )}
                {puedeRevisarla && etapa === 'Supervisor' && ROLES_REVISION.includes(rol) && (
                  <Button variant="secondary" icon={<AlertTriangle />} aria-expanded={qaAbierta} onClick={() => setQaAbierta(!qaAbierta)}>Pasar a revisión QA</Button>
                )}
                {puedeRevisarla && (
                  <Button variant="danger" icon={<Undo2 />} aria-expanded={devolucionAbierta} onClick={() => setDevolucionAbierta(!devolucionAbierta)}>Devolver a terreno</Button>
                )}
                {userRole === 'HSE' && <Button icon={<PenLine />} disabled={draft.validacionHSE === 'Aprobado'} onClick={() => aprobarEtapa('HSE')}>Validar HSE</Button>}
                {userRole === 'CALIDAD' && <Button icon={<PenLine />} disabled={draft.validacionCalidad === 'Aprobado'} onClick={() => aprobarEtapa('Calidad')}>Validar Calidad</Button>}
              </div>
              {etapa && !puedeRevisarla && (
                <p className="text-sm text-ink-muted">
                  {etapa === 'QA' ? 'La Revisión QA la resuelve supervisión, coordinación, el analista O&M o jefatura.' : 'La revisión la hace el supervisor de terreno (o jefatura).'}
                </p>
              )}

              {qaAbierta && (
                <div className="space-y-3 rounded-[var(--radius-control)] border border-danger/30 p-4">
                  <Field label="Problema que requiere revisión QA">
                    {id => <textarea id={id} rows={2} className={textareaClass} value={motivoQA} onChange={e => setMotivoQA(e.target.value)} placeholder="Describe el problema que requiere una revisión más profunda" />}
                  </Field>
                  <div className="flex gap-2">
                    <Button variant="danger" icon={<AlertTriangle />} onClick={pasarQA}>Enviar a revisión QA</Button>
                    <Button variant="ghost" onClick={() => setQaAbierta(false)}>Cancelar</Button>
                  </div>
                </div>
              )}

              {/* 17G: desde QA se puede crear un correctivo de seguimiento si el problema requiere otra OT */}
              {esRevisionQA(draft.estado) && puedeRevisarla && (
                <HallazgoSeguimiento
                  origin={draft}
                  pregunta={`Revisión QA de la OT ${draft.codigo}`}
                  observacion={draft.motivoQA}
                  ots={ots}
                  userName={activeUserName}
                  onCreate={nueva => onUpdate([nueva, ...ots])}
                />
              )}

              {devolucionAbierta && (
                <div className="space-y-3 rounded-[var(--radius-control)] border border-danger/30 p-4">
                  <p className="text-sm font-semibold text-danger">Devolver la OT a terreno</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Motivo principal">
                      {id => (
                        <select id={id} className={selectClass} value={motivoDevolucion} onChange={e => setMotivoDevolucion(e.target.value)}>
                          {MOTIVOS_DEVOLUCION.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                        </select>
                      )}
                    </Field>
                    <Field label="Qué debe completar el técnico">
                      {id => <input id={id} className={inputClass} value={detallesFaltantes} onChange={e => setDetallesFaltantes(e.target.value)} placeholder="Ej.: foto de la placa del inversor y registrar HH" />}
                    </Field>
                  </div>
                  <Field label="Instrucciones de corrección">
                    {id => <textarea id={id} rows={2} className={textareaClass} value={comentarioDevolucion} onChange={e => setComentarioDevolucion(e.target.value)} placeholder="Qué corregir antes de volver a enviarla a revisión" />}
                  </Field>
                  <div className="flex gap-2">
                    <Button variant="danger" icon={<Undo2 />} onClick={devolver}>Enviar devolución</Button>
                    <Button variant="ghost" onClick={() => setDevolucionAbierta(false)}>Cancelar</Button>
                  </div>
                </div>
              )}

            </FormSection>
          </>
        )}

        {tab === 'checklist' && (
          <>
            <FormSection titulo="Checklist de terreno" columnas={1} descripcion="Respuestas registradas por el técnico en Vista Terreno.">
              <Tabla
                caption="Respuestas del checklist de terreno"
                columnas={['Pregunta', 'Resultado', 'Observación', 'Fotos']}
                vacio="El técnico aún no registra respuestas."
                filas={checklistExec.map(c => [
                  c.item,
                  c.hallazgo ? <Badge tono="danger">Hallazgo</Badge> : c.noAplica ? <Badge>No aplica</Badge> : c.completado ? <Badge tono="ok">Completado</Badge> : <Badge tono="warn">Pendiente</Badge>,
                  c.observacion || <span className="text-ink-muted">—</span>,
                  c.fotos?.length ? (
                    <span className="flex flex-wrap gap-2">
                      {c.fotos.map((f, i) => <a key={f.fileId} href={f.url} target="_blank" rel="noopener noreferrer" className="text-accent underline underline-offset-2">Foto {i + 1}</a>)}
                    </span>
                  ) : c.evidenciaRequerida ? <span className="text-warn">Requiere foto</span> : <span className="text-ink-muted">—</span>,
                ])}
              />
            </FormSection>
            {(draft.requiereChecklist || checklistPlantilla.length > 0) && (
              <FormSection titulo="Checklist de la OT" columnas={1} descripcion="Tareas definidas al crear la OT.">
                {checklistPlantilla.length === 0 ? <p className="text-sm text-ink-muted">Sin tareas definidas.</p> : (
                  <ul className="divide-y divide-line rounded-[var(--radius-control)] border border-line">
                    {checklistPlantilla.map((item, idx) => (
                      <li key={idx}>
                        <label className="flex min-h-10 cursor-pointer items-center gap-3 px-3 text-sm text-ink hover:bg-surface-raised">
                          <input type="checkbox" className="h-4 w-4 accent-[var(--color-accent-strong)]" checked={item.completado}
                            onChange={e => {
                              const nuevo = [...checklistPlantilla];
                              nuevo[idx] = { ...item, completado: e.target.checked };
                              set({ checklist: nuevo });
                            }} />
                          {item.item}
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
              </FormSection>
            )}
          </>
        )}

        {tab === 'horas' && (
          <>
            <FormSection titulo="Resumen de horas" columnas={4}>
              <Field label="HH estimadas" value={`${draft.hhEstimadas || 0} HH`} />
              <Field label="HH registradas" hint="Con líneas de HH, el total lo recalcula el servidor.">
                {id => <input id={id} type="number" min={0} className={inputClass} value={draft.hhReales ?? 0} onChange={e => set({ hhReales: Number(e.target.value) })} />}
              </Field>
              <Field label="Desviación" value={`${(draft.hhReales || 0) - (draft.hhEstimadas || 0) > 0 ? '+' : ''}${(draft.hhReales || 0) - (draft.hhEstimadas || 0)} HH`} />
            </FormSection>
            <FormSection titulo="Líneas de horas hombre" columnas={1}>
              <div className="text-sm"><LineasHH ot={draft} userName={activeUserName} onChange={set} /></div>
            </FormSection>
          </>
        )}

        {tab === 'bitacora' && (
          <>
            <FormSection titulo="Historial de estados" columnas={1}>
              <Tabla
                caption="Historial de estados de la OT"
                columnas={['Fecha', 'Estado', 'Usuario', 'Comentario']}
                vacio="Sin cambios de estado registrados."
                filas={[...historial].reverse().map(h => [
                  <span className="font-mono text-[13px] whitespace-nowrap">{fechaHora(h.fecha)}</span>,
                  <span className="inline-flex flex-wrap items-center gap-1">
                    {h.estadoAnterior && <span className="text-ink-muted">{h.estadoAnterior} →</span>}
                    <StatusBadge estado={h.estadoNuevo} />
                  </span>,
                  h.usuario,
                  h.comentario || <span className="text-ink-muted">—</span>,
                ])}
              />
            </FormSection>
            {(draft.approvals?.length || 0) > 0 && (
              <FormSection titulo="Firmas" columnas={1}>
                <Tabla
                  caption="Firmas de la OT"
                  columnas={['Fecha', 'Rol', 'Nombre', 'Comentario']}
                  vacio=""
                  filas={(draft.approvals || []).map(a => [<span className="font-mono text-[13px]">{fechaHora(a.fecha)}</span>, a.rol, a.nombre, a.comentario || '—'])}
                />
              </FormSection>
            )}
            {(draft.historialCambios?.length || 0) > 0 && (
              <FormSection titulo="Cambios registrados" columnas={1}>
                <Tabla
                  caption="Cambios registrados en la OT"
                  columnas={['Fecha', 'Usuario', 'Acción', 'Detalle']}
                  vacio=""
                  filas={[...(draft.historialCambios || [])].reverse().map(h => [<span className="font-mono text-[13px] whitespace-nowrap">{h.fecha?.includes('T') ? fechaHora(h.fecha) : fechaCorta(h.fecha) || h.fecha}</span>, h.usuario, h.accion, h.detalle])}
                />
              </FormSection>
            )}
            <FormSection titulo="Reporte de cierre" columnas={1} acciones={<Button size="sm" variant="secondary" icon={<Copy />} onClick={copiarReporte}>Copiar reporte</Button>}>
              <textarea readOnly rows={14} aria-label="Reporte de cierre en texto" value={reporte} className={`${textareaClass} font-mono text-xs`} />
            </FormSection>
          </>
        )}

        {tab === 'evidencias' && (
          <>
            <FormSection titulo="Fotos de terreno" columnas={1} descripcion="Las fotos las sube el técnico desde Vista Terreno.">
              {pack.length === 0 ? <p className="text-sm text-ink-muted">Aún no hay fotos de terreno.</p> : (
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {pack.map(ev => (
                    <li key={ev.evidenceId} className="overflow-hidden rounded-[var(--radius-control)] border border-line">
                      {ev.fileUrl ? (
                        <a href={ev.fileUrl} target="_blank" rel="noopener noreferrer" className="block aspect-[4/3] bg-surface-raised">
                          <img src={ev.fileUrl} alt={ev.description || ev.label} className="h-full w-full object-cover" loading="lazy" />
                        </a>
                      ) : (
                        <div className="flex aspect-[4/3] items-center justify-center bg-surface-raised text-ink-muted">
                          <ImageIcon className="h-6 w-6" aria-hidden="true" />
                          <span className="sr-only">Sin foto</span>
                        </div>
                      )}
                      <div className="space-y-1 p-3 text-sm">
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-medium text-ink">{ev.label}</span>
                          <Badge tono={['Completado', 'Aprobada', 'Cargada'].includes(ev.status) ? 'ok' : ev.status === 'Rechazada' ? 'danger' : 'warn'}>{ev.status}</Badge>
                        </div>
                        {ev.description && <p className="text-ink-muted">{ev.description}</p>}
                        {(ev.uploadedAt || ev.uploadedBy) && <p className="text-xs text-ink-muted">{sinVacios(ev.uploadedBy, ev.uploadedAt)}</p>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </FormSection>
            <FormSection titulo="Evidencia documental" columnas={2} descripcion="Registro de documentos por nombre y descripción; los archivos de foto se suben desde Vista Terreno.">
              {evidencias.length > 0 && (
                <ul className="col-span-full divide-y divide-line rounded-[var(--radius-control)] border border-line">
                  {evidencias.map((ev, i) => (
                    <li key={`${ev.nombreArchivo}-${i}`} className="flex items-start justify-between gap-3 px-3 py-2 text-sm">
                      <div>
                        <div className="inline-flex items-center gap-1.5 font-medium text-ink"><FileText className="h-4 w-4 text-ink-muted" aria-hidden="true" />{ev.nombreArchivo}</div>
                        <p className="text-ink-muted">{sinVacios(ev.descripcion, ev.fecha)}</p>
                      </div>
                      {draft.evidencia && ev === draft.evidencia && (
                        <Button size="sm" variant="ghost" onClick={() => set({ evidencia: null, evidencias: (draft.evidencias || []).filter(x => x !== ev) })}>Quitar</Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <Field label="Nombre del archivo">
                {id => <input id={id} className={inputClass} value={archivoNombre} onChange={e => setArchivoNombre(e.target.value)} placeholder="Ej.: termografia_inv_3.jpg" />}
              </Field>
              <Field label="Descripción">
                {id => <input id={id} className={inputClass} value={archivoDesc} onChange={e => setArchivoDesc(e.target.value)} placeholder="Qué muestra el documento" />}
              </Field>
              <p className="col-span-full text-xs text-ink-muted">Se registra al guardar la OT.</p>
            </FormSection>
          </>
        )}

        {tab === 'permisos' && (
          <>
            <FormSection titulo="Seguridad" columnas={4}>
              <Field label="AST">
                {id => (
                  <label htmlFor={id} className="flex min-h-10 items-center gap-2 text-sm text-ink">
                    <input id={id} type="checkbox" className="h-4 w-4 accent-[var(--color-accent-strong)]" checked={Boolean(draft.astFirmado)} onChange={e => set({ astFirmado: e.target.checked })} />
                    {draft.astFirmado ? 'Firmada' : draft.requiereAST ? 'Pendiente (requerida)' : 'No requerida'}
                  </label>
                )}
              </Field>
              <Field label="Permiso de trabajo" value={draft.requierePermisoTrabajo ? sinVacios('Requerido', draft.permisoTrabajoNumero) : 'No requerido'} />
              <Field label="Validación HSE" value={draft.requiereValidacionHSE ? sinVacios(draft.validacionHSE || 'Pendiente', draft.firmaHSESimulada) : 'No requerida'} />
              <Field label="Validación Calidad" value={draft.requiereValidacionCalidad ? sinVacios(draft.validacionCalidad || 'Pendiente', draft.firmaCalidadSimulada) : 'No requerida'} />
              {draft.riesgosDetectadosTerreno && <Field label="Riesgos detectados en terreno" span={2} value={draft.riesgosDetectadosTerreno} />}
              {draft.condicionInseguraTerreno && <Field label="Condición insegura" span={2} value={draft.condicionInseguraTerreno} />}
            </FormSection>
            <FormSection
              titulo="Permisos de trabajo (PT/AST)"
              columnas={1}
              acciones={onIrPermisos && <Button size="sm" variant="secondary" icon={<ExternalLink />} onClick={onIrPermisos}>Ir a Permisos de trabajo</Button>}
            >
              <Tabla
                caption="Permisos de trabajo vinculados a la OT"
                columnas={['Permiso', 'Estado', 'Trabajo', 'Desde', 'Hasta']}
                vacio="Esta OT no tiene permisos de trabajo vinculados."
                filas={permisos.map(p => [<span className="font-mono">{p.codigo}</span>, p.estado, p.tipoTrabajo, p.fechaInicio, p.fechaFin])}
              />
            </FormSection>
          </>
        )}

        {tab === 'repuestos' && (
          <>
            <FormSection titulo="Repuestos requeridos" columnas={1}>
              <Tabla
                caption="Repuestos requeridos por la OT"
                columnas={['Repuesto', 'Stock informado']}
                vacio="No se asociaron repuestos a esta OT."
                filas={(draft.repuestosRequeridos || []).map(rep => {
                  const r = repuestos.find(x => x.nombre === rep || x.codigo === rep);
                  return [rep, r?.cantidadDisponible != null ? `${r.cantidadDisponible} unid.` : <span className="text-ink-muted">Sin dato</span>];
                })}
              />
            </FormSection>
            <FormSection titulo="Consumo de inventario" columnas={1} descripcion="Movimientos de bodega registrados con esta OT.">
              <Tabla
                caption="Consumo de inventario de la OT"
                columnas={['Fecha', 'Ítem', 'Cantidad', 'Stock', 'Técnico']}
                vacio="Sin consumos registrados para esta OT."
                filas={movimientos.map(m => [<span className="font-mono text-[13px]">{fechaHora(m.fecha)}</span>, sinVacios(m.itemCodigo, m.itemDescripcion), m.cantidad, `${m.stockAnterior} → ${m.stockFinal}`, m.tecnico || '—'])}
              />
            </FormSection>
            <FormSection titulo="Herramientas y vehículo" columnas={3}>
              <Field label="Herramientas" span={2} value={(draft.herramientasRequeridas || []).join(', ')} />
              <Field label="Vehículo" value={draft.vehiculoRequerido ? draft.vehiculoSugerido || 'Requerido, sin asignar' : 'No requerido'} />
              {draft.observacionLogistica && <Field label="Observación logística" span="full" value={draft.observacionLogistica} />}
            </FormSection>
          </>
        )}

        {tab === 'relacionadas' && (
          <>
            <FormSection titulo="Origen de la OT" columnas={1}>
              {draft.alarmasOrigen?.length || draft.otOrigen || draft.softwrench ? (
                <div className="space-y-3">
                  <OrigenAlarmas ot={draft} />
                  <OrigenHallazgo ot={draft} />
                  {draft.otOrigen && ots.some(o => o.codigo === draft.otOrigen) && (
                    <Button size="sm" variant="secondary" onClick={() => ir(ots.find(o => o.codigo === draft.otOrigen))}>Abrir OT {draft.otOrigen}</Button>
                  )}
                  <EnlaceSoftwrench ot={draft} />
                </div>
              ) : <p className="text-sm text-ink-muted">Origen: {draft.origen || 'Manual'}.</p>}
            </FormSection>
            <FormSection titulo="Correctivos creados desde esta OT" columnas={1}>
              <Tabla
                caption="Correctivos de seguimiento"
                columnas={['OT', 'Prioridad', 'Estado', '']}
                vacio="No se han creado correctivos desde esta OT."
                filas={seguimientos.map(codigo => {
                  const s = ots.find(o => o.codigo === codigo);
                  return [
                    <span className="font-mono">{codigo}</span>,
                    s ? <PrioridadTexto prioridad={s.prioridad} /> : '—',
                    s ? <StatusBadge estado={s.estado} /> : 'Registrado',
                    s ? <Button size="sm" variant="ghost" onClick={() => ir(s)}>Abrir</Button> : null,
                  ];
                })}
              />
            </FormSection>
            <FormSection titulo="Escalamientos" columnas={1}>
              <Tabla
                caption="Escalamientos vinculados"
                columnas={['Escalamiento', 'Criticidad', 'Estado', 'Detalle']}
                vacio="Sin escalamientos vinculados."
                filas={escalamientos.map((e: any) => [<span className="font-mono">{e.id || '—'}</span>, e.criticidad, e.estado, e.titulo || e.descripcion || '—'])}
              />
            </FormSection>
          </>
        )}
      </div>
    </div>
  );
}

/** Reporte de cierre en texto (para copiar o archivar). Solo datos registrados en la OT. */
export function reporteCierre(ot: OT, zona?: string): string {
  const desv = (ot.hhReales || 0) - (ot.hhEstimadas || 0);
  const hechos = ot.checklistExecution?.filter(c => c.completado || c.noAplica).length || 0;
  const total = ot.checklistExecution?.length || ot.checklist?.length || 0;
  const l = (s: string) => s;
  return [
    'REPORTE DE CIERRE DE OT — ORBI O&M Work Center',
    '============================================================',
    `Fecha del reporte: ${localIsoDate()}`,
    '',
    '1. ANTECEDENTES',
    `- OT: ${ot.codigo}${ot.softwrench ? ` (SoftWrench ${ot.softwrench.wonum})` : ''}`,
    `- Planta: ${ot.plantaNombre}${zona ? ` (zona ${zona})` : ''}`,
    `- Activo: ${ot.activo}`,
    `- Tipo: ${ot.tipo} · Prioridad: ${ot.prioridad} · Criticidad: ${ot.criticidad}`,
    `- Estado: ${ot.estado} (${softwrenchCodeOf(ot.estado) ?? ''})`,
    `- Diagnóstico inicial: ${ot.diagnosticoInicial || ot.observaciones || 'Sin registro'}`,
    '',
    '2. PERSONAS Y HORAS',
    `- Coordinador O&M: ${ot.coordinadorOM || ot.coordinador || 'Sin asignar'}`,
    `- Supervisor de terreno: ${ot.supervisorTerreno || ot.supervisor || 'Sin asignar'}`,
    `- Técnico: ${ot.responsable || 'Sin asignar'}`,
    `- HH estimadas: ${ot.hhEstimadas || 0} · HH registradas: ${ot.hhReales || 0} · Desviación: ${desv > 0 ? '+' : ''}${desv} HH`,
    '',
    '3. EJECUCIÓN EN TERRENO',
    `- Llegada confirmada: ${ot.llegadaConfirmada ? `Sí${ot.horaLlegadaSimulada ? ` (${ot.horaLlegadaSimulada})` : ''}` : 'No registrada'}`,
    `- AST: ${ot.astFirmado ? 'Firmada' : ot.requiereAST ? 'Pendiente' : 'No requerida'}`,
    `- Avance declarado: ${ot.avance || 0} %`,
    `- Checklist: ${hechos} de ${total} ítems`,
    `- Diagnóstico de terreno: ${ot.diagnosticoFinalTerreno || 'Sin registro'}`,
    `- Acción realizada: ${ot.accionRealizadaTerreno || 'Sin registro'}`,
    `- Resultado: ${ot.resultadoTerreno || 'Sin registro'}`,
    `- Comentario de cierre: ${ot.comentarioPropuestaCierre || 'Sin registro'}`,
    ...(ot.codigoFalla ? [`- Falla: problema ${ot.codigoFalla.problema || '—'} · causa ${ot.codigoFalla.causa || '—'} · acción ${ot.codigoFalla.accion || '—'}`] : []),
    '',
    '4. MATERIALES',
    `- Herramientas: ${ot.herramientasRequeridas?.join(', ') || 'Sin registro'}`,
    `- Repuestos: ${ot.repuestosRequeridos?.join(', ') || 'Ninguno'}`,
    `- Vehículo: ${ot.vehiculoSugerido || 'No requerido'}`,
    '',
    '5. EVIDENCIAS Y BLOQUEOS',
    `- Fotos de terreno: ${ot.evidencePack?.filter(e => e.fileUrl).length || 0}`,
    ...(ot.evidencePack || []).map((e, i) => `  [${i + 1}] ${e.label}: ${e.description || 'Sin descripción'}${e.uploadedAt ? ` (${e.uploadedAt})` : ''}`),
    `- Bloqueo activo: ${ot.bloqueada ? 'Sí' : 'No'}`,
    '',
    '6. VALIDACIONES',
    `- HSE: ${ot.validacionHSE || 'Pendiente'}${ot.firmaHSESimulada ? ` (${ot.firmaHSESimulada})` : ''}`,
    `- Calidad: ${ot.validacionCalidad || 'Pendiente'}${ot.firmaCalidadSimulada ? ` (${ot.firmaCalidadSimulada})` : ''}`,
    `- Supervisor: ${ot.comentarioSupervisor || 'Sin comentarios'}`,
    `- Coordinador O&M: ${ot.comentarioCoordinador || 'Sin comentarios'}`,
    `- Jefe de terreno: ${ot.comentarioJefeOM || 'Sin comentarios'}`,
    ...(ot.estado === 'Devuelta a ejecución'
      ? ['', 'DEVOLUCIÓN A TERRENO', `- Motivo: ${ot.motivoDevolucion || 'Sin motivo'}`, `- Instrucciones: ${ot.comentarioDevolucion || 'Sin instrucciones'}`, `- Qué falta: ${ot.detallesFaltantes || 'Sin detalle'}`]
      : []),
    '============================================================',
  ].map(l).join('\n');
}
