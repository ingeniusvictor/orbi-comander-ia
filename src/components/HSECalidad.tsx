/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { notify } from './Toaster';
import {
  AlertTriangle,
  CheckCircle,
  PlusCircle,
  Search,
  User,
  Calendar,
  FileCheck,
  Paperclip,
  X,
  Check
} from 'lucide-react';
import { HSEFinding, Planta, OrganigramaNode, HSEFindingType } from '../types';
import { getPlantBadgeInfo } from '../data/plantIdentityMap';
import PageHeader from './ui/PageHeader';
import Button from './ui/Button';
import { Badge, type Tono } from './ui/StatusBadge';
import { Field, inputClass, selectClass, textareaClass } from './ui/FormSection';

/** Texto claro para las plantas que no están confirmadas en la matriz (sin jerga interna). */
const ETIQUETA_PLANTA: Record<string, string | undefined> = {
  'BENCHMARK SANDBOX': 'Planta de referencia',
  'REFERENCIA HISTÓRICA / EXTERNA': 'Planta histórica o externa',
  'MAPEO PENDIENTE DE VALIDACIÓN': 'Planta por validar',
  'REFERENCIA LEGACY NO VINCULADA': 'Planta sin vincular',
};

interface HSECalidadProps {
  findings: HSEFinding[];
  plantas: Planta[];
  organigrama: OrganigramaNode[];
  onUpdate: (updatedFindings: HSEFinding[]) => void;
  userRole: string;
}

export default function HSECalidad({
  findings,
  plantas,
  organigrama,
  onUpdate,
  userRole,
}: HSECalidadProps) {
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [filterType, setFilterType] = useState<string>('Todos');
  const [filterEstado, setFilterEstado] = useState<string>('Todos');
  const [isReporting, setIsReporting] = useState<boolean>(false);

  // Formulario para Reportar Hallazgo
  const [newFinding, setNewFinding] = useState<Partial<HSEFinding>>({
    tipo: 'HSE',
    categoria: 'Condición Insegura',
    plantaId: plantas[0]?.id || '',
    descripcion: '',
    responsableCierre: '',
    fechaCompromiso: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    estado: 'Abierto',
    gravedad: 'Media',
  });

  const canReport = ['SUPER_ADMIN_ORBI', 'HSE', 'CALIDAD', 'JEFE_TERRENO', 'SUPERVISOR_ZONA', 'INGENIERO_OM', 'TECNICO_OM'].includes(userRole);
  const canReview = ['SUPER_ADMIN_ORBI', 'HSE', 'CALIDAD', 'JEFE_TERRENO'].includes(userRole);

  const CATEGORIAS_HSE: string[] = ['Condición Insegura', 'Incidente', 'AST', 'Permiso de Trabajo'];
  const CATEGORIAS_CALIDAD: string[] = ['Hallazgo de Calidad', 'Acción Correctiva'];

  const managers = organigrama.filter((n) => n.role !== 'LECTURA_CLIENTE');

  const handleReportClick = () => {
    setIsReporting(true);
    setNewFinding({
      id: `F-${(findings.length + 1).toString().padStart(3, '0')}`,
      tipo: 'HSE',
      categoria: 'Condición Insegura',
      plantaId: plantas[0]?.id || '',
      plantaNombre: plantas[0]?.name || '',
      descripcion: '',
      responsableCierre: managers[0]?.name || '',
      fechaCompromiso: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      estado: 'Abierto',
      gravedad: 'Media',
    });
  };

  const handleSaveReport = () => {
    if (!newFinding.descripcion) {
      notify('Por favor describa el hallazgo o condición insegura.');
      return;
    }
    const targetPlanta = plantas.find((p) => p.id === newFinding.plantaId);
    const findingToAdd: HSEFinding = {
      id: newFinding.id || `F-${(findings.length + 1).toString().padStart(3, '0')}`,
      tipo: (newFinding.tipo as 'HSE' | 'Calidad') || 'HSE',
      plantaId: newFinding.plantaId || '',
      plantaNombre: targetPlanta ? targetPlanta.name : '',
      categoria: newFinding.categoria || 'Condición Insegura',
      descripcion: newFinding.descripcion,
      responsableCierre: newFinding.responsableCierre || '',
      fechaCompromiso: newFinding.fechaCompromiso || '',
      estado: 'Abierto',
      gravedad: (newFinding.gravedad as any) || 'Media',
    };

    onUpdate([findingToAdd, ...findings]);
    setIsReporting(false);
  };

  const handleToggleState = (id: string, nextState: 'Abierto' | 'En Revisión' | 'Cerrado') => {
    const updated = findings.map((f) => {
      if (f.id === id) {
        return { 
          ...f, 
          estado: nextState,
          evidencia: nextState === 'Cerrado' ? 'cierre_normalizado_evidencia.pdf' : f.evidencia
        };
      }
      return f;
    });
    onUpdate(updated);
  };

  const filteredFindings = findings.filter((f) => {
    const matchesSearch =
      f.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      f.descripcion.toLowerCase().includes(searchTerm.toLowerCase()) ||
      f.plantaNombre.toLowerCase().includes(searchTerm.toLowerCase()) ||
      f.responsableCierre.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesType = filterType === 'Todos' || f.tipo === filterType;
    const matchesEstado = filterEstado === 'Todos' || f.estado === filterEstado;

    return matchesSearch && matchesType && matchesEstado;
  });

  // Métricas rápidas
  const totalAbiertos = findings.filter((f) => f.estado !== 'Cerrado').length;
  const hseCount = findings.filter((f) => f.tipo === 'HSE' && f.estado !== 'Cerrado').length;
  const calidadCount = findings.filter((f) => f.tipo === 'Calidad' && f.estado !== 'Cerrado').length;

  const tasaCierre = findings.length > 0
    ? Math.round((findings.filter(f => f.estado === 'Cerrado').length / findings.length) * 100)
    : 100;

  const tonoEstado = (estado: string): Tono =>
    estado === 'Abierto' ? 'danger' : estado === 'En Revisión' ? 'warn' : estado === 'Cerrado' ? 'ok' : 'neutral';

  const filtroLabel = 'mb-1 block text-xs font-medium text-ink-muted';

  return (
    <div className="space-y-6">
      <PageHeader
        titulo="HSE y Calidad"
        migas={['Inicio', 'HSE y Calidad']}
        registros={filteredFindings.length}
        acciones={
          canReport ? (
            <Button variant="primary" icon={<PlusCircle />} onClick={handleReportClick}>
              Reportar hallazgo
            </Button>
          ) : undefined
        }
      >
        <p className="text-sm text-ink-muted">
          Seguridad operacional, inspecciones en terreno, permisos de trabajo (AST/PT) y aseguramiento de calidad.
        </p>
      </PageHeader>

      {/* Resumen */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="flex items-center justify-between rounded-[var(--radius-card)] border border-line bg-surface p-4">
          <div>
            <div className="text-sm text-ink-muted">Hallazgos HSE abiertos</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums text-danger">{hseCount}</div>
          </div>
          <AlertTriangle aria-hidden="true" className="h-5 w-5 text-danger" />
        </div>

        <div className="flex items-center justify-between rounded-[var(--radius-card)] border border-line bg-surface p-4">
          <div>
            <div className="text-sm text-ink-muted">Desvíos de calidad abiertos</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums text-info">{calidadCount}</div>
          </div>
          <FileCheck aria-hidden="true" className="h-5 w-5 text-info" />
        </div>

        <div className="flex items-center justify-between rounded-[var(--radius-card)] border border-line bg-surface p-4">
          <div>
            <div className="text-sm text-ink-muted">Tasa de cierre</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums text-ok">{tasaCierre}%</div>
            <div className="mt-0.5 text-xs text-ink-muted">{totalAbiertos} abiertos en total</div>
          </div>
          <CheckCircle aria-hidden="true" className="h-5 w-5 text-ok" />
        </div>
      </div>

      {/* Filtros */}
      <div className="grid grid-cols-1 gap-4 rounded-[var(--radius-card)] border border-line bg-surface p-4 md:grid-cols-3">
        <div>
          <label htmlFor="hse-buscar" className={filtroLabel}>Buscar</label>
          <div className="relative">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
            <input
              id="hse-buscar"
              type="text"
              placeholder="ID, descripción, responsable…"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className={`${inputClass} pl-9`}
            />
          </div>
        </div>

        <div>
          <label htmlFor="hse-tipo" className={filtroLabel}>Área</label>
          <select id="hse-tipo" value={filterType} onChange={(e) => setFilterType(e.target.value)} className={selectClass}>
            <option value="Todos">Todas las áreas</option>
            <option value="HSE">HSE (seguridad)</option>
            <option value="Calidad">Calidad (técnico)</option>
          </select>
        </div>

        <div>
          <label htmlFor="hse-estado" className={filtroLabel}>Estado</label>
          <select id="hse-estado" value={filterEstado} onChange={(e) => setFilterEstado(e.target.value)} className={selectClass}>
            <option value="Todos">Todos los estados</option>
            <option value="Abierto">Abiertos</option>
            <option value="En Revisión">En revisión</option>
            <option value="Cerrado">Cerrados</option>
          </select>
        </div>
      </div>

      {/* Formulario de reporte */}
      {isReporting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="hse-nuevo-titulo"
            className="w-full max-w-lg rounded-[var(--radius-card)] border border-line bg-surface p-6 shadow-2xl"
          >
            <div className="mb-5 flex items-center justify-between gap-3">
              <h3 id="hse-nuevo-titulo" className="flex items-center gap-2 text-base font-semibold text-ink">
                <PlusCircle aria-hidden="true" className="h-5 w-5 text-accent" /> Reportar incidente o no conformidad
              </h3>
              <Button variant="ghost" size="sm" aria-label="Cerrar" onClick={() => setIsReporting(false)}>
                <X aria-hidden="true" className="h-5 w-5" />
              </Button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Área">
                  {(id) => (
                    <select
                      id={id}
                      value={newFinding.tipo}
                      onChange={(e) => {
                        const type = e.target.value as 'HSE' | 'Calidad';
                        setNewFinding({
                          ...newFinding,
                          tipo: type,
                          categoria: type === 'HSE' ? 'Condición Insegura' : 'Hallazgo de Calidad'
                        });
                      }}
                      className={selectClass}
                    >
                      <option value="HSE">HSE (seguridad)</option>
                      <option value="Calidad">Calidad (inspección)</option>
                    </select>
                  )}
                </Field>

                <Field label="Categoría">
                  {(id) => (
                    <select
                      id={id}
                      value={newFinding.categoria}
                      onChange={(e) => setNewFinding({ ...newFinding, categoria: e.target.value as HSEFindingType })}
                      className={selectClass}
                    >
                      {newFinding.tipo === 'HSE'
                        ? CATEGORIAS_HSE.map(cat => <option key={cat} value={cat}>{cat}</option>)
                        : CATEGORIAS_CALIDAD.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                    </select>
                  )}
                </Field>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Planta">
                  {(id) => (
                    <select
                      id={id}
                      value={newFinding.plantaId}
                      onChange={(e) => {
                        const pl = plantas.find(p => p.id === e.target.value);
                        setNewFinding({ ...newFinding, plantaId: e.target.value, plantaNombre: pl ? pl.name : '' });
                      }}
                      className={selectClass}
                    >
                      {plantas.map(p => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  )}
                </Field>

                <Field label="Gravedad">
                  {(id) => (
                    <select
                      id={id}
                      value={newFinding.gravedad}
                      onChange={(e) => setNewFinding({ ...newFinding, gravedad: e.target.value as any })}
                      className={selectClass}
                    >
                      <option value="Alta">Alta</option>
                      <option value="Media">Media</option>
                      <option value="Baja">Baja</option>
                    </select>
                  )}
                </Field>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Responsable de cierre">
                  {(id) => (
                    <select
                      id={id}
                      value={newFinding.responsableCierre}
                      onChange={(e) => setNewFinding({ ...newFinding, responsableCierre: e.target.value })}
                      className={selectClass}
                    >
                      {managers.map(m => (
                        <option key={m.id} value={m.name}>{m.name} ({m.role})</option>
                      ))}
                    </select>
                  )}
                </Field>

                <Field label="Fecha de compromiso">
                  {(id) => (
                    <input
                      id={id}
                      type="date"
                      value={newFinding.fechaCompromiso}
                      onChange={(e) => setNewFinding({ ...newFinding, fechaCompromiso: e.target.value })}
                      className={inputClass}
                    />
                  )}
                </Field>
              </div>

              <Field label="Descripción de la observación o condición">
                {(id) => (
                  <textarea
                    id={id}
                    rows={3}
                    value={newFinding.descripcion}
                    onChange={(e) => setNewFinding({ ...newFinding, descripcion: e.target.value })}
                    placeholder="Lo observado (p. ej. malla rota, conductor expuesto, extintor vencido, herramienta sin tarjeta mensual)…"
                    className={textareaClass}
                  />
                )}
              </Field>
            </div>

            <div className="mt-6 flex justify-end gap-3 border-t border-line pt-4">
              <Button variant="secondary" onClick={() => setIsReporting(false)}>Cancelar</Button>
              <Button variant="primary" icon={<Check />} onClick={handleSaveReport}>Registrar reporte</Button>
            </div>
          </div>
        </div>
      )}

      {/* Listado de hallazgos */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {filteredFindings.map((finding) => {
          const isHigh = finding.gravedad === 'Alta';
          const badge = getPlantBadgeInfo((finding as any).legacyPlantId || finding.plantaId || finding.plantaNombre, finding.plantaId);
          const avisoPlanta = ETIQUETA_PLANTA[badge.label];

          return (
            <article
              key={finding.id}
              className="flex flex-col justify-between rounded-[var(--radius-card)] border border-line bg-surface p-5"
            >
              <div>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-ink-muted">{finding.id}</span>
                  <Badge tono={tonoEstado(finding.estado)} punto>{finding.estado}</Badge>
                </div>

                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <Badge tono={finding.tipo === 'Calidad' ? 'info' : 'danger'}>{finding.categoria}</Badge>
                  <Badge tono={isHigh ? 'danger' : 'neutral'}>Gravedad {finding.gravedad.toLowerCase()}</Badge>
                </div>

                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <h4 className="text-sm font-semibold text-ink">{finding.plantaNombre}</h4>
                  {avisoPlanta && (
                    <Badge tono="warn" title={badge.tooltip}>{avisoPlanta}</Badge>
                  )}
                </div>
                <p className="mb-4 text-sm leading-relaxed text-ink-muted">{finding.descripcion}</p>
              </div>

              <div className="space-y-3 border-t border-line pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                  <span className="flex items-center gap-1">
                    <User aria-hidden="true" className="h-3.5 w-3.5" /> Responsable: <strong className="font-medium text-ink">{finding.responsableCierre}</strong>
                  </span>
                  <span className="flex items-center gap-1">
                    <Calendar aria-hidden="true" className="h-3.5 w-3.5" /> Límite: <strong className="font-medium text-ink">{finding.fechaCompromiso}</strong>
                  </span>
                </div>

                {finding.evidencia && (
                  <div className="flex items-center gap-2 rounded-[var(--radius-control)] border border-line bg-surface-raised px-3 py-2 text-xs text-ink-muted">
                    <Paperclip aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                    <span className="min-w-0 truncate">Evidencia: <span className="font-mono text-ink">{finding.evidencia}</span></span>
                  </div>
                )}

                {canReview && finding.estado !== 'Cerrado' && (
                  <div className="flex gap-2 border-t border-line pt-3">
                    {finding.estado === 'Abierto' && (
                      <Button variant="secondary" size="sm" className="flex-1" onClick={() => handleToggleState(finding.id, 'En Revisión')}>
                        Pasar a revisión
                      </Button>
                    )}
                    <Button variant="primary" size="sm" className="flex-1" onClick={() => handleToggleState(finding.id, 'Cerrado')}>
                      Cerrar desvío
                    </Button>
                  </div>
                )}
              </div>
            </article>
          );
        })}

        {filteredFindings.length === 0 && (
          <div className="col-span-full rounded-[var(--radius-card)] border border-dashed border-line bg-surface py-12 text-center text-sm text-ink-muted">
            No hay hallazgos con estos filtros.
          </div>
        )}
      </div>
    </div>
  );
}
