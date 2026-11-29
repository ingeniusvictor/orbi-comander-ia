/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { confirmar } from './Dialogo';
import { notify } from './Toaster';
import {
  Users,
  Plus,
  Edit2,
  Trash2,
  ChevronRight,
  Save,
  X,
  MapPin,
  Layers,
  Search,
  Award,
  Car,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Building2,
  Grid,
  ListFilter,
  GitFork,
  FileCheck2,
  UserCheck
} from 'lucide-react';
import { Persona, AreaOM, NivelJerarquico, OrganigramaNode } from '../types';
import {
  INITIAL_ORGANIGRAMA,
  validateAndCleanOrganigrama,
  saveOrganigramaToStorage,
  resetOrganigramaToDefault,
} from '../data/organigramaData';
import { MASTER_PLANTS_DATA } from '../data/masterPlantsData';
import PageHeader from './ui/PageHeader';
import Button from './ui/Button';
import { Badge } from './ui/StatusBadge';
import Tabs, { panelId, tabId, type TabItem } from './ui/Tabs';
import { Field, inputClass, selectClass } from './ui/FormSection';

interface OrganigramaProps {
  organigrama?: OrganigramaNode[] | Persona[];
  onUpdate?: (updatedList: any[]) => void;
  userRole: string;
}

const AREAS_LIST: AreaOM[] = [
  'Gerencia',
  'Planificación & Control',
  'Control Gestión, Calidad & HSE',
  'Zona Norte',
  'Zona Centro',
  'Zona Sur',
  'Centro de Control',
  'Comisionamiento & MT',
  'Limpieza'
];

export default function Organigrama({
  organigrama: propOrganigrama,
  onUpdate,
  userRole,
}: OrganigramaProps) {
  // Local state for full list of personas
  const [personnel, setPersonnel] = useState<Persona[]>(() => {
    if (propOrganigrama && propOrganigrama.length > 0) {
      return propOrganigrama as Persona[];
    }
    return INITIAL_ORGANIGRAMA;
  });

  // Sync if prop changes
  React.useEffect(() => {
    if (propOrganigrama && propOrganigrama.length > 0) {
      setPersonnel(propOrganigrama as Persona[]);
    }
  }, [propOrganigrama]);

  // View Mode: 'tree' (Arbol Jerárquico), 'areas' (Por Área), 'zones' (Por Zona), 'directory' (Directorio Lista)
  const [viewMode, setViewMode] = useState<'tree' | 'areas' | 'zones' | 'directory'>('tree');

  // Filters
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [filterArea, setFilterArea] = useState<string>('Todas');
  const [filterZona, setFilterZona] = useState<string>('Todas');
  const [filterNivel, setFilterNivel] = useState<string>('Todos');

  // Modal / Detail Selection
  const [selectedPersona, setSelectedPersona] = useState<Persona | null>(null);
  const [editingPersona, setEditingPersona] = useState<Persona | null>(null);
  const [isAdding, setIsAdding] = useState<boolean>(false);
  const [showValidationModal, setShowValidationModal] = useState<boolean>(false);
  const [showResetConfirm, setShowResetConfirm] = useState<boolean>(false);

  // Form for New Persona
  const [newPersona, setNewPersona] = useState<Partial<Persona>>({
    name: '',
    role: '',
    area: 'Zona Centro',
    level: 3,
    email: '',
    phone: '',
    zona: 'Centro',
    activo: true
  });

  const isEditable = ['SUPER_ADMIN_ORBI', 'GERENCIA', 'JEFE_OM', 'COORDINADOR_OM'].includes(userRole);

  // Plant names reference for validation
  const plantNames = useMemo(() => MASTER_PLANTS_DATA.map(p => p.name), []);

  // Validation report
  const validationResult = useMemo(() => {
    return validateAndCleanOrganigrama(personnel, plantNames);
  }, [personnel, plantNames]);

  // Handle Updates
  const updatePersonnelState = (updatedList: Persona[]) => {
    setPersonnel(updatedList);
    saveOrganigramaToStorage(updatedList);
    if (onUpdate) {
      onUpdate(updatedList);
    }
  };

  const handleResetToDefault = () => {
    const res = resetOrganigramaToDefault();
    updatePersonnelState(res);
    setShowResetConfirm(false);
  };

  const handleSaveEdit = () => {
    if (!editingPersona) return;
    const index = personnel.findIndex((n) => n.id === editingPersona.id);
    if (index !== -1) {
      const updated = [...personnel];
      updated[index] = editingPersona;
      updatePersonnelState(updated);
      setEditingPersona(null);
      if (selectedPersona?.id === editingPersona.id) {
        setSelectedPersona(editingPersona);
      }
    }
  };

  const handleSaveAdd = () => {
    if (!newPersona.name || !newPersona.role) {
      notify('Por favor ingrese al menos Nombre y Rol.');
      return;
    }
    const personaToAdd: Persona = {
      id: `org-${Date.now().toString().slice(-4)}`,
      name: newPersona.name,
      role: newPersona.role,
      area: (newPersona.area as AreaOM) || 'Zona Centro',
      level: (newPersona.level as NivelJerarquico) || 3,
      email: newPersona.email || `${newPersona.name.toLowerCase().replace(/\s+/g, '.')}@empresa.cl`,
      phone: newPersona.phone || '+56912345678',
      zona: (newPersona.zona as any) || 'Centro',
      reportsTo: newPersona.reportsTo || 'org-2',
      jefaturaDirecta: newPersona.jefaturaDirecta || 'Raúl Serrano',
      activo: true,
      vehiculo: newPersona.vehiculo,
      plantas: newPersona.plantas
    };

    updatePersonnelState([...personnel, personaToAdd]);
    setIsAdding(false);
    setNewPersona({
      name: '',
      role: '',
      area: 'Zona Centro',
      level: 3,
      email: '',
      phone: '',
      zona: 'Centro',
      activo: true
    });
  };

  const handleDelete = async (id: string) => {
    const nombre = personnel.find((n) => n.id === id)?.name ?? 'este colaborador';
    if (!(await confirmar({ titulo: `¿Quitar a ${nombre} de la dotación O&M?`, accion: 'Quitar', peligro: true }))) return;
    const filtered = personnel.filter((n) => n.id !== id);
    updatePersonnelState(filtered);
    if (selectedPersona?.id === id) {
      setSelectedPersona(null);
    }
  };

  // Filtered List
  const filteredPersonnel = useMemo(() => {
    return personnel.filter((p) => {
      // Search term
      if (searchTerm.trim() !== '') {
        const term = searchTerm.toLowerCase();
        const matchName = p.name.toLowerCase().includes(term);
        const matchRole = p.role.toLowerCase().includes(term);
        const matchEmail = (p.email || '').toLowerCase().includes(term);
        const matchArea = p.area.toLowerCase().includes(term);
        if (!matchName && !matchRole && !matchEmail && !matchArea) return false;
      }
      // Area filter
      if (filterArea !== 'Todas' && p.area !== filterArea) return false;
      // Zone filter
      if (filterZona !== 'Todas' && p.zona && p.zona !== filterZona) return false;
      // Level filter
      if (filterNivel !== 'Todos' && p.level.toString() !== filterNivel) return false;

      return true;
    });
  }, [personnel, searchTerm, filterArea, filterZona, filterNivel]);

  // Direct reports finder
  const getSubordinates = (id: string) => {
    return personnel.filter(p => p.reportsTo === id);
  };

  // Root Nodes (Level 1 or no reportsTo)
  const rootNodes = useMemo(() => {
    return personnel.filter(p => !p.reportsTo || p.level === 1);
  }, [personnel]);


  const iniciales = (nombre: string) => nombre.split(' ').map(n => n[0]).slice(0, 2).join('');

  const VISTAS: TabItem<'tree' | 'areas' | 'zones' | 'directory'>[] = [
    { id: 'tree', label: 'Árbol jerárquico', icon: <GitFork /> },
    { id: 'areas', label: 'Por áreas', icon: <Building2 /> },
    { id: 'zones', label: 'Por zonas', icon: <Grid /> },
    { id: 'directory', label: 'Directorio', icon: <ListFilter /> },
  ];

  const resumen = [
    { label: 'Dotación total', valor: personnel.length, icon: <Users /> },
    { label: 'Áreas operativas', valor: AREAS_LIST.length, icon: <Building2 /> },
    { label: 'Niveles jerárquicos', valor: 4, icon: <Layers /> },
    { label: 'Con acreditación HSE', valor: personnel.filter(p => p.hseCerts && p.hseCerts.length > 0).length, icon: <Award /> },
    { label: 'Con vehículo asignado', valor: personnel.filter(p => !!p.vehiculo).length, icon: <Car /> },
    { label: 'Personal activo', valor: personnel.filter(p => p.activo !== false).length, icon: <UserCheck /> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        titulo="Organigrama O&M"
        migas={['Inicio', 'Organigrama O&M']}
        registros={filteredPersonnel.length}
        acciones={
          <>
            {isEditable && (
              <Button variant="primary" icon={<Plus />} onClick={() => setIsAdding(true)}>
                Registrar colaborador
              </Button>
            )}
            <Button
              variant="secondary"
              icon={validationResult.report.isValid ? <FileCheck2 /> : <AlertTriangle />}
              onClick={() => setShowValidationModal(true)}
            >
              Validación de la estructura
              <Badge tono={validationResult.report.isValid ? 'ok' : 'warn'}>
                {validationResult.report.isValid ? 'Verificada' : 'Con alertas'}
              </Badge>
            </Button>
            {isEditable && (
              <Button
                variant="ghost"
                icon={<RefreshCw />}
                onClick={() => setShowResetConfirm(true)}
                title="Restablecer la base inicial de colaboradores"
              >
                Restablecer
              </Button>
            )}
            {!isEditable && (
              <Badge tono="warn" punto>
                Solo lectura
              </Badge>
            )}
          </>
        }
      >
        <p className="text-sm text-ink-muted text-pretty max-w-3xl">
          Jerarquía de reporte, zonas, vehículos, acreditaciones HSE y plantas asignadas del personal de terreno y gestión.
          Datos referenciales: no se conectan con RR. HH. ni nómina.
        </p>
      </PageHeader>

      {/* Resumen */}
      <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {resumen.map((r) => (
          <div key={r.label} className="bg-surface border border-line rounded-[var(--radius-card)] p-4">
            <dt className="text-xs font-medium text-ink-muted flex items-center gap-1.5">
              <span aria-hidden="true" className="[&>svg]:h-3.5 [&>svg]:w-3.5">{r.icon}</span>
              {r.label}
            </dt>
            <dd className="mt-1 text-2xl font-semibold text-ink tabular-nums">{r.valor}</dd>
          </div>
        ))}
      </dl>

      {/* Vistas y filtros */}
      <div className="space-y-4">
        <Tabs
          tabs={VISTAS}
          value={viewMode}
          onChange={setViewMode}
          ariaLabel="Vista del organigrama"
          idPrefix="organigrama"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor="org-buscar" className="mb-1 block text-xs font-medium text-ink-muted">Buscar</label>
            <div className="relative">
              <Search className="pointer-events-none h-4 w-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                id="org-buscar"
                type="text"
                placeholder="Nombre, rol, correo o área"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className={`${inputClass} pl-9 pr-9`}
              />
              {searchTerm && (
                <button
                  type="button"
                  aria-label="Limpiar búsqueda"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-ink-muted hover:text-ink"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="org-area" className="mb-1 block text-xs font-medium text-ink-muted">Área</label>
            <select id="org-area" value={filterArea} onChange={(e) => setFilterArea(e.target.value)} className={selectClass}>
              <option value="Todas">Todas ({personnel.length})</option>
              {AREAS_LIST.map((a) => (
                <option key={a} value={a}>
                  {a} ({personnel.filter(p => p.area === a).length})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="org-zona" className="mb-1 block text-xs font-medium text-ink-muted">Zona</label>
            <select id="org-zona" value={filterZona} onChange={(e) => setFilterZona(e.target.value)} className={selectClass}>
              <option value="Todas">Todas</option>
              <option value="Norte">Norte</option>
              <option value="Centro">Centro</option>
              <option value="Sur">Sur</option>
            </select>
          </div>

          <div>
            <label htmlFor="org-nivel" className="mb-1 block text-xs font-medium text-ink-muted">Nivel</label>
            <select id="org-nivel" value={filterNivel} onChange={(e) => setFilterNivel(e.target.value)} className={selectClass}>
              <option value="Todos">Todos</option>
              <option value="1">Nivel 1 (Dirección/Jefatura)</option>
              <option value="2">Nivel 2 (Supervisión/Coord)</option>
              <option value="3">Nivel 3 (Especialista/Técnico)</option>
              <option value="4">Nivel 4 (Operador/Asistente)</option>
            </select>
          </div>
        </div>
      </div>

      <div
        role="tabpanel"
        id={panelId('organigrama', viewMode)}
        aria-labelledby={tabId('organigrama', viewMode)}
        className="space-y-6"
      >
        {filteredPersonnel.length === 0 && (
          <p className="rounded-[var(--radius-card)] border border-line bg-surface p-6 text-sm text-ink-muted">
            No hay colaboradores que coincidan con los filtros.
          </p>
        )}

        {/* VISTA 1: ÁRBOL JERÁRQUICO POR NIVELES */}
        {viewMode === 'tree' && [1, 2, 3, 4].map((levelNum) => {
          const levelLabel =
            levelNum === 1 ? 'Nivel 1: Dirección, Gerencia y Jefaturas Principales' :
            levelNum === 2 ? 'Nivel 2: Supervisión de Terreno, Coordinación O&M y Jefatura HSE' :
            levelNum === 3 ? 'Nivel 3: Ingenieros, Especialistas, Analistas y Técnicos O&M' :
            'Nivel 4: Operadores de Centro de Control y Asistentes';

          const levelNodes = filteredPersonnel.filter((p) => p.level === levelNum);

          if (levelNodes.length === 0) return null;

          return (
            <section key={levelNum} aria-label={levelLabel} className="bg-surface border border-line rounded-[var(--radius-card)] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-line">
                <h2 className="text-base font-semibold text-ink flex items-center gap-2">
                  <Layers className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                  {levelLabel}
                </h2>
                <Badge>{levelNodes.length} colaboradores</Badge>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {levelNodes.map((p) => {
                  const subordinates = getSubordinates(p.id);
                  return (
                    <button
                      type="button"
                      key={p.id}
                      onClick={() => setSelectedPersona(p)}
                      className={`text-left bg-surface-raised border border-line hover:border-accent/60 rounded-[var(--radius-card)] p-4 transition-colors group flex flex-col justify-between ${
                        p.activo === false ? 'opacity-60' : ''
                      }`}
                    >
                      <div className="w-full">
                        <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
                          <Badge>{p.area}</Badge>
                          {p.zona && (
                            <span className="text-xs text-ink-muted flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> {p.zona}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-3">
                          <div aria-hidden="true" className="h-10 w-10 shrink-0 rounded-full bg-surface flex items-center justify-center border border-line text-ink-muted font-semibold text-xs">
                            {iniciales(p.name)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <h3 className="text-sm font-semibold text-ink truncate flex items-center gap-1.5">
                              <span className="truncate">{p.name}</span>
                              {p.activo === false && <Badge tono="danger">Inactivo</Badge>}
                            </h3>
                            <p className="text-xs text-ink-muted truncate">{p.role}</p>
                          </div>
                        </div>

                        <dl className="space-y-1.5 mt-3 pt-3 border-t border-line text-xs">
                          {p.jefaturaDirecta && (
                            <div className="flex justify-between gap-2">
                              <dt className="text-ink-muted">Reporta a</dt>
                              <dd className="text-ink font-medium truncate max-w-[60%] text-right">{p.jefaturaDirecta}</dd>
                            </div>
                          )}
                          {p.vehiculo && (
                            <div className="flex justify-between items-center gap-2">
                              <dt className="text-ink-muted flex items-center gap-1"><Car className="h-3.5 w-3.5" aria-hidden="true" /> Vehículo</dt>
                              <dd className="font-mono text-ink">{p.vehiculo}</dd>
                            </div>
                          )}
                          {p.hseCerts && p.hseCerts.length > 0 && (
                            <div className="flex justify-between items-center gap-2">
                              <dt className="text-ink-muted flex items-center gap-1"><Award className="h-3.5 w-3.5" aria-hidden="true" /> Acreditación HSE</dt>
                              <dd className="text-ink">{p.hseCerts.length}</dd>
                            </div>
                          )}
                          {p.plantas && p.plantas.length > 0 && (
                            <div className="flex justify-between gap-2">
                              <dt className="text-ink-muted">Plantas</dt>
                              <dd className="text-ink truncate max-w-[60%] text-right">{p.plantas.join(', ')}</dd>
                            </div>
                          )}
                        </dl>
                      </div>

                      <div className="w-full flex items-center justify-between mt-3 pt-3 border-t border-line text-xs text-ink-muted">
                        <span>{subordinates.length} a cargo</span>
                        <span className="text-accent flex items-center gap-0.5 font-medium">
                          Ver ficha <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}

        {/* VISTA 2: POR ÁREAS OPERATIVAS */}
        {viewMode === 'areas' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
            {AREAS_LIST.map((areaName) => {
              const areaMembers = filteredPersonnel.filter(p => p.area === areaName);
              return (
                <section key={areaName} aria-label={areaName} className="bg-surface border border-line rounded-[var(--radius-card)] p-5">
                  <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-line">
                    <h2 className="text-base font-semibold text-ink flex items-center gap-2">
                      <Building2 className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                      {areaName}
                    </h2>
                    <Badge>{areaMembers.length}</Badge>
                  </div>

                  {areaMembers.length === 0 ? (
                    <p className="p-4 text-center text-sm text-ink-muted">
                      Sin colaboradores con estos filtros.
                    </p>
                  ) : (
                    <ul className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
                      {areaMembers.map((p) => (
                        <li key={p.id}>
                          <button
                            type="button"
                            onClick={() => setSelectedPersona(p)}
                            className="w-full text-left bg-surface-raised border border-line hover:border-accent/60 p-3 rounded-[var(--radius-control)] flex items-center justify-between gap-3 transition-colors"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="text-sm font-medium text-ink truncate">{p.name}</div>
                              <div className="text-xs text-ink-muted truncate">{p.role}</div>
                            </div>
                            <div className="text-right text-xs text-ink-muted shrink-0">
                              <div>Nivel {p.level}</div>
                              {p.zona && <div>{p.zona}</div>}
                            </div>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        )}

        {/* VISTA 3: POR ZONAS */}
        {viewMode === 'zones' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {['Norte', 'Centro', 'Sur'].map((zonaName) => {
              const zoneMembers = filteredPersonnel.filter(p => p.zona === zonaName);
              return (
                <section key={zonaName} aria-label={`Zona ${zonaName}`} className="bg-surface border border-line rounded-[var(--radius-card)] p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-line">
                    <h2 className="text-base font-semibold text-ink flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                      Zona {zonaName}
                    </h2>
                    <Badge>{zoneMembers.length} personas</Badge>
                  </div>

                  <ul className="space-y-2">
                    {zoneMembers.map((p) => (
                      <li key={p.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedPersona(p)}
                          className="w-full text-left bg-surface-raised border border-line hover:border-accent/60 p-3 rounded-[var(--radius-control)] flex items-center justify-between gap-3 transition-colors"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-medium text-ink truncate">{p.name}</div>
                            <div className="text-xs text-ink-muted truncate">{p.role}</div>
                            <div className="text-xs text-ink-subtle mt-0.5">{p.area}</div>
                          </div>
                          {p.vehiculo && (
                            <span className="font-mono text-xs text-ink-muted whitespace-nowrap">{p.vehiculo}</span>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        )}

        {/* VISTA 4: DIRECTORIO */}
        {viewMode === 'directory' && filteredPersonnel.length > 0 && (
          <div className="bg-surface border border-line rounded-[var(--radius-card)] overflow-hidden">
            <div className="px-4 py-3 border-b border-line text-sm text-ink-muted">
              Mostrando {filteredPersonnel.length} de {personnel.length} colaboradores
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-surface-raised text-xs font-medium text-ink-muted border-b border-line">
                  <tr>
                    <th scope="col" className="px-4 py-2.5 font-medium">Colaborador</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Área</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Rol y nivel</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Zona</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Jefatura directa</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Vehículo y HSE</th>
                    <th scope="col" className="px-4 py-2.5 font-medium text-right">Teléfono</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filteredPersonnel.map((p) => (
                    <tr
                      key={p.id}
                      onClick={() => setSelectedPersona(p)}
                      className="hover:bg-surface-raised transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-2.5">
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); setSelectedPersona(p); }}
                          className="font-medium text-ink hover:text-accent text-left flex items-center gap-2"
                        >
                          {p.name}
                          {p.activo === false && <Badge tono="danger">Inactivo</Badge>}
                        </button>
                        <div className="text-xs text-ink-muted">{p.email}</div>
                      </td>
                      <td className="px-4 py-2.5 text-ink-muted">{p.area}</td>
                      <td className="px-4 py-2.5">
                        <div className="text-ink">{p.role}</div>
                        <div className="text-xs text-ink-muted">Nivel {p.level}</div>
                      </td>
                      <td className="px-4 py-2.5 text-ink-muted">{p.zona || 'Transversal'}</td>
                      <td className="px-4 py-2.5 text-ink-muted">{p.jefaturaDirecta || '—'}</td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {p.vehiculo && <span className="font-mono text-xs text-ink">{p.vehiculo}</span>}
                          {p.hseCerts && p.hseCerts.length > 0 && (
                            <Badge tono="info">HSE ({p.hseCerts.length})</Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right text-ink-muted tabular-nums whitespace-nowrap">
                        {p.phone || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* FICHA DEL COLABORADOR */}
      {selectedPersona && (
        <Dialogo titulo={selectedPersona.name} onClose={() => setSelectedPersona(null)} ancho="max-w-xl">
          <div className="flex items-start gap-4 pb-4 border-b border-line">
            <div aria-hidden="true" className="h-14 w-14 shrink-0 rounded-full bg-surface-raised border border-line flex items-center justify-center text-ink font-semibold text-lg">
              {iniciales(selectedPersona.name)}
            </div>
            <div className="min-w-0">
              <p className="text-sm text-ink-muted">{selectedPersona.role}</p>
              <div className="flex flex-wrap items-center gap-2 mt-2">
                <Badge>{selectedPersona.area}</Badge>
                <Badge>Nivel {selectedPersona.level}</Badge>
                {selectedPersona.zona && <Badge tono="info">Zona {selectedPersona.zona}</Badge>}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Jefatura directa" value={selectedPersona.jefaturaDirecta || 'No registrada'} />
            <Field label="Reporta a (ID)" value={selectedPersona.reportsTo || 'Sin jefatura (nivel 1)'} mono={!!selectedPersona.reportsTo} />
            <Field label="Correo" value={selectedPersona.email} />
            <Field label="Teléfono" value={selectedPersona.phone || 'No especificado'} />
            <Field label="Vehículo asignado (patente)" value={selectedPersona.vehiculo || 'Sin vehículo asignado'} mono={!!selectedPersona.vehiculo} />
            <Field label="Personal a cargo directo" value={`${getSubordinates(selectedPersona.id).length} colaboradores`} />
            {selectedPersona.plantas && selectedPersona.plantas.length > 0 && (
              <Field label="Plantas asignadas" span="full">
                <div className="flex flex-wrap gap-1.5">
                  {selectedPersona.plantas.map(pl => (
                    <React.Fragment key={pl}><Badge>{pl}</Badge></React.Fragment>
                  ))}
                </div>
              </Field>
            )}
          </div>

          <section aria-labelledby="org-ficha-hse" className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 id="org-ficha-hse" className="text-sm font-semibold text-ink flex items-center gap-1.5">
                <Award className="h-4 w-4 text-ink-muted" aria-hidden="true" /> Acreditaciones HSE y prevención
              </h3>
              {selectedPersona.hseCerts && selectedPersona.hseCerts.length > 0 && (
                <Badge tono="ok">{selectedPersona.hseCerts.length} activas</Badge>
              )}
            </div>
            {selectedPersona.hseCerts && selectedPersona.hseCerts.length > 0 ? (
              <ul className="space-y-2">
                {selectedPersona.hseCerts.map((cert) => (
                  <li key={cert.id} className="bg-surface-raised border border-line p-3 rounded-[var(--radius-control)] flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-ink">{cert.name}</div>
                      {cert.notes && <div className="text-xs text-ink-muted">{cert.notes}</div>}
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-xs text-ink-muted block">Vencimiento</span>
                      <span className="text-sm text-ink tabular-nums">{cert.expirationDate}</span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-muted">No registra acreditaciones adicionales.</p>
            )}
          </section>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-line">
            {isEditable && (
              <div className="flex gap-2">
                <Button variant="secondary" icon={<Edit2 />} onClick={() => setEditingPersona(selectedPersona)}>
                  Editar ficha
                </Button>
                <Button variant="danger" icon={<Trash2 />} onClick={() => handleDelete(selectedPersona.id)}>
                  Eliminar
                </Button>
              </div>
            )}
            <Button variant="ghost" className="ml-auto" onClick={() => setSelectedPersona(null)}>
              Cerrar
            </Button>
          </div>
        </Dialogo>
      )}

      {/* EDITAR COLABORADOR */}
      {editingPersona && (
        <Dialogo titulo="Editar colaborador" onClose={() => setEditingPersona(null)}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Nombre completo" span="full">
              {(id) => (
                <input id={id} type="text" value={editingPersona.name}
                  onChange={(e) => setEditingPersona({ ...editingPersona, name: e.target.value })}
                  className={inputClass} />
              )}
            </Field>
            <Field label="Rol o cargo">
              {(id) => (
                <input id={id} type="text" value={editingPersona.role}
                  onChange={(e) => setEditingPersona({ ...editingPersona, role: e.target.value })}
                  className={inputClass} />
              )}
            </Field>
            <Field label="Área operativa">
              {(id) => (
                <select id={id} value={editingPersona.area}
                  onChange={(e) => setEditingPersona({ ...editingPersona, area: e.target.value as AreaOM })}
                  className={selectClass}>
                  {AREAS_LIST.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Nivel jerárquico">
              {(id) => (
                <select id={id} value={editingPersona.level}
                  onChange={(e) => setEditingPersona({ ...editingPersona, level: parseInt(e.target.value) as NivelJerarquico })}
                  className={selectClass}>
                  <option value={1}>Nivel 1 (Dirección/Jefatura Principal)</option>
                  <option value={2}>Nivel 2 (Supervisión/Coordinación)</option>
                  <option value={3}>Nivel 3 (Especialista/Ingeniero/Técnico)</option>
                  <option value={4}>Nivel 4 (Operador/Asistente)</option>
                </select>
              )}
            </Field>
            <Field label="Zona">
              {(id) => (
                <select id={id} value={editingPersona.zona || 'Centro'}
                  onChange={(e) => setEditingPersona({ ...editingPersona, zona: e.target.value as any })}
                  className={selectClass}>
                  <option value="Norte">Norte</option>
                  <option value="Centro">Centro</option>
                  <option value="Sur">Sur</option>
                  <option value="Todas">Todas / Transversal</option>
                </select>
              )}
            </Field>
            <Field label="Jefatura directa (nombre)">
              {(id) => (
                <input id={id} type="text" value={editingPersona.jefaturaDirecta || ''}
                  onChange={(e) => setEditingPersona({ ...editingPersona, jefaturaDirecta: e.target.value })}
                  className={inputClass} />
              )}
            </Field>
            <Field label="Vehículo asignado (patente)">
              {(id) => (
                <input id={id} type="text" placeholder="Ej. KTSW99" value={editingPersona.vehiculo || ''}
                  onChange={(e) => setEditingPersona({ ...editingPersona, vehiculo: e.target.value })}
                  className={`${inputClass} font-mono`} />
              )}
            </Field>
            <Field label="Correo">
              {(id) => (
                <input id={id} type="email" value={editingPersona.email || ''}
                  onChange={(e) => setEditingPersona({ ...editingPersona, email: e.target.value })}
                  className={inputClass} />
              )}
            </Field>
            <Field label="Teléfono">
              {(id) => (
                <input id={id} type="text" value={editingPersona.phone || ''}
                  onChange={(e) => setEditingPersona({ ...editingPersona, phone: e.target.value })}
                  className={inputClass} />
              )}
            </Field>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-line">
            <Button variant="secondary" onClick={() => setEditingPersona(null)}>Cancelar</Button>
            <Button variant="primary" icon={<Save />} onClick={handleSaveEdit}>Guardar cambios</Button>
          </div>
        </Dialogo>
      )}

      {/* REGISTRAR COLABORADOR */}
      {isAdding && (
        <Dialogo titulo="Registrar colaborador" onClose={() => setIsAdding(false)}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Nombre completo (obligatorio)" span="full">
              {(id) => (
                <input id={id} type="text" placeholder="Ej. Pedro Morales" value={newPersona.name}
                  onChange={(e) => setNewPersona({ ...newPersona, name: e.target.value })}
                  className={inputClass} />
              )}
            </Field>
            <Field label="Rol o cargo (obligatorio)">
              {(id) => (
                <input id={id} type="text" placeholder="Ej. Técnico O&M" value={newPersona.role}
                  onChange={(e) => setNewPersona({ ...newPersona, role: e.target.value })}
                  className={inputClass} />
              )}
            </Field>
            <Field label="Área operativa">
              {(id) => (
                <select id={id} value={newPersona.area}
                  onChange={(e) => setNewPersona({ ...newPersona, area: e.target.value as AreaOM })}
                  className={selectClass}>
                  {AREAS_LIST.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Nivel jerárquico">
              {(id) => (
                <select id={id} value={newPersona.level}
                  onChange={(e) => setNewPersona({ ...newPersona, level: parseInt(e.target.value) as NivelJerarquico })}
                  className={selectClass}>
                  <option value={1}>Nivel 1 (Dirección/Jefatura)</option>
                  <option value={2}>Nivel 2 (Supervisión/Coord)</option>
                  <option value={3}>Nivel 3 (Especialista/Técnico)</option>
                  <option value={4}>Nivel 4 (Operador/Asistente)</option>
                </select>
              )}
            </Field>
            <Field label="Zona">
              {(id) => (
                <select id={id} value={newPersona.zona || 'Centro'}
                  onChange={(e) => setNewPersona({ ...newPersona, zona: e.target.value as any })}
                  className={selectClass}>
                  <option value="Norte">Norte</option>
                  <option value="Centro">Centro</option>
                  <option value="Sur">Sur</option>
                  <option value="Todas">Todas</option>
                </select>
              )}
            </Field>
            <Field label="Jefatura directa (nombre)" span="full">
              {(id) => (
                <input id={id} type="text" placeholder="Ej. Raynier Quintero" value={newPersona.jefaturaDirecta || ''}
                  onChange={(e) => setNewPersona({ ...newPersona, jefaturaDirecta: e.target.value })}
                  className={inputClass} />
              )}
            </Field>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-line">
            <Button variant="secondary" onClick={() => setIsAdding(false)}>Cancelar</Button>
            <Button variant="primary" icon={<Plus />} onClick={handleSaveAdd}>Registrar colaborador</Button>
          </div>
        </Dialogo>
      )}

      {/* VALIDACIÓN DE LA ESTRUCTURA */}
      {showValidationModal && (
        <Dialogo titulo="Validación de la estructura organizacional" onClose={() => setShowValidationModal(false)} ancho="max-w-xl">
          <div className={`p-4 rounded-[var(--radius-control)] border ${
            validationResult.report.isValid ? 'bg-ok/10 border-ok/30' : 'bg-warn/10 border-warn/30'
          }`}>
            <p className={`font-semibold flex items-center gap-2 text-sm ${validationResult.report.isValid ? 'text-ok' : 'text-warn'}`}>
              {validationResult.report.isValid ? (
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              ) : (
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              )}
              {validationResult.report.isValid ? 'Estructura completa y verificada' : 'La estructura tiene advertencias'}
            </p>
            <p className="text-sm text-ink-muted mt-1">
              Se revisan 10 puntos de control: IDs únicos, referencias de jefatura, niveles, áreas operativas y asignación de plantas.
            </p>
          </div>

          <dl className="divide-y divide-line rounded-[var(--radius-control)] border border-line text-sm">
            {[
              { label: 'Colaboradores revisados', valor: personnel.length, tono: 'text-ink' },
              { label: 'Nodos raíz (nivel 1 / gerencia)', valor: validationResult.report.rootNodesCount, tono: 'text-ink' },
              { label: 'IDs duplicados', valor: validationResult.report.duplicateIds.length, tono: validationResult.report.duplicateIds.length === 0 ? 'text-ok' : 'text-danger font-semibold' },
              { label: 'Referencias a jefaturas inexistentes', valor: validationResult.report.invalidSuperiorRefs.length, tono: validationResult.report.invalidSuperiorRefs.length === 0 ? 'text-ok' : 'text-warn font-semibold' },
              { label: 'Bucles circulares detectados', valor: validationResult.report.circularRefs.length, tono: validationResult.report.circularRefs.length === 0 ? 'text-ok' : 'text-danger font-semibold' },
              { label: 'Plantas asignadas sin coincidencia en la matriz', valor: validationResult.report.unmatchedPlants.length, tono: validationResult.report.unmatchedPlants.length === 0 ? 'text-ok' : 'text-warn' },
            ].map((fila) => (
              <div key={fila.label} className="flex justify-between gap-3 px-4 py-2.5">
                <dt className="text-ink-muted">{fila.label}</dt>
                <dd className={`tabular-nums ${fila.tono}`}>{fila.valor}</dd>
              </div>
            ))}
          </dl>

          <div className="flex justify-end pt-4 border-t border-line">
            <Button variant="secondary" onClick={() => setShowValidationModal(false)}>Entendido</Button>
          </div>
        </Dialogo>
      )}

      {/* CONFIRMACIÓN DE RESTABLECER */}
      {showResetConfirm && (
        <Dialogo titulo="¿Restablecer el organigrama?" onClose={() => setShowResetConfirm(false)} ancho="max-w-md">
          <p className="text-sm text-ink-muted leading-relaxed flex gap-2">
            <AlertTriangle className="h-5 w-5 text-warn shrink-0" aria-hidden="true" />
            Se restaurará la base inicial de 76 colaboradores, 9 áreas y 4 niveles en este equipo. Los cambios hechos aquí se perderán.
          </p>
          <div className="flex justify-end gap-2 pt-4 border-t border-line">
            <Button variant="secondary" onClick={() => setShowResetConfirm(false)}>Cancelar</Button>
            <Button variant="danger" icon={<RefreshCw />} onClick={handleResetToDefault}>Sí, restablecer</Button>
          </div>
        </Dialogo>
      )}
    </div>
  );
}

/** Ventana modal sencilla con tokens de color, título y botón de cierre. */
function Dialogo({
  titulo,
  onClose,
  ancho = 'max-w-lg',
  children,
}: {
  titulo: string;
  onClose: () => void;
  ancho?: string;
  children: React.ReactNode;
}) {
  const tituloId = React.useId();
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        onClick={(e) => e.stopPropagation()}
        className={`bg-surface border border-line rounded-[var(--radius-card)] p-6 w-full ${ancho} max-h-[90vh] overflow-y-auto shadow-2xl space-y-5`}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id={tituloId} className="font-display text-lg font-semibold text-ink">{titulo}</h2>
          <Button variant="ghost" size="sm" aria-label="Cerrar" onClick={onClose} icon={<X />} />
        </div>
        {children}
      </div>
    </div>
  );
}
