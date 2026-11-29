/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Matriz de Plantas: catastro de plantas en tabla (estilo lista de SoftWrench) y ficha por pestañas.
 */

import React, { useId, useState } from 'react';
import { Search, ExternalLink, AlertTriangle, MapPin, X, Check, Plus, Trash2, RotateCcw, Zap, Globe, Radio, Layers, Eye } from 'lucide-react';
import { Planta, OrganigramaNode } from '../types';
import { INITIAL_PLANTAS } from '../data/db';
import PageHeader from './ui/PageHeader';
import Button from './ui/Button';
import Tabs, { panelId, tabId } from './ui/Tabs';
import DataGrid, { type GridColumn } from './ui/DataGrid';
import { Badge, type Tono } from './ui/StatusBadge';
import { inputClass, selectClass, textareaClass } from './ui/FormSection';

interface MatrizPlantasProps {
  plantas: Planta[];
  organigrama: OrganigramaNode[];
  onUpdate: (updatedPlantas: Planta[]) => void;
  userRole: string;
  initialFilters?: any;
}

export default function MatrizPlantas({
  plantas = [],
  organigrama = [],
  onUpdate,
  userRole,
  initialFilters,
}: MatrizPlantasProps) {
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [filterZona, setFilterZona] = useState<string>(initialFilters?.zona || 'Todas');
  const [filterEstado, setFilterEstado] = useState<string>('Todos');
  const [filterDataLevel, setFilterDataLevel] = useState<string>('Todos');
  const [filterCliente, setFilterCliente] = useState<string>('Todos');
  const [filterConfidence, setFilterConfidence] = useState<string>('Todas');

  const [editingPlanta, setEditingPlanta] = useState<Planta | null>(null);
  const [activeModalTab, setActiveModalTab] = useState<'identificacion' | 'tecnicos' | 'publica' | 'infraestructura' | 'telemetria'>('identificacion');
  const [editError, setEditError] = useState<string | null>(null);

  // CRUD & Modal states
  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [retiringPlanta, setRetiringPlanta] = useState<Planta | null>(null);
  const [showRestoreConfirm, setShowRestoreConfirm] = useState<boolean>(false);

  const supervisors = (organigrama || []).filter((n) => n.role === 'SUPERVISOR_TERRENO');
  const engineers = (organigrama || []).filter((n) => n.role === 'INGENIERO_OM');

  const [newPlanta, setNewPlanta] = useState<Partial<Planta>>({
    orbi_id: '',
    name: '',
    cliente: '',
    commune: '',
    region: 'Metropolitana',
    zona: 'Centro',
    mwp: 3.0,
    data_level: 'Base inicial',
    confidence: 'Sin validar',
    supervisor: supervisors[0]?.name || 'Alejandro Rojas',
    ingeniero: engineers[0]?.name || 'Yasmín Castro',
    estado: 'Operacional',
    ultimoMantenimiento: new Date().toISOString().split('T')[0],
    proximoMantenimiento: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString().split('T')[0],
    criticidad: 'Sin validar',
    linkDocumental: 'https://sharepoint.orbi.internal/om/docs',
    credentials_included: false,
  });

  const canEdit = ['SUPER_ADMIN_ORBI', 'GERENCIA', 'JEFE_OM', 'COORDINADOR_OM'].includes(userRole);

  // Extract unique clients for filter dropdown
  const uniqueClients = Array.from(new Set(plantas.map(p => p.cliente || p.client).filter(Boolean))).sort();

  const handleEditClick = (planta: Planta) => {
    setEditError(null);
    setActiveModalTab('identificacion');
    setEditingPlanta({ ...planta });
  };

  const handleSaveEdit = () => {
    if (!editingPlanta) return;
    setEditError(null);

    const cleanName = editingPlanta.name.trim();
    const cleanCliente = (editingPlanta.cliente || editingPlanta.client || '').trim();

    if (!cleanName) {
      setEditError('El nombre de la planta no puede estar vacío.');
      return;
    }

    if (!cleanCliente) {
      setEditError('El nombre del cliente no puede estar vacío.');
      return;
    }

    const key = editingPlanta.orbi_id || editingPlanta.id;
    const index = plantas.findIndex((p) => (p.orbi_id || p.id) === key);
    if (index !== -1) {
      const updated = [...plantas];
      updated[index] = {
        ...editingPlanta,
        name: cleanName,
        plant_name: cleanName,
        cliente: cleanCliente,
        client: cleanCliente,
      };
      onUpdate(updated);
      setEditingPlanta(null);
    }
  };

  const handleCreatePlanta = () => {
    if (!canEdit) return;
    setCreateError(null);

    const cleanId = (newPlanta.orbi_id || newPlanta.id || '').trim();
    const cleanName = (newPlanta.name || '').trim();
    const cleanCliente = (newPlanta.cliente || '').trim();

    if (!cleanId) {
      setCreateError('El identificador (ID / ORBI-ID) de la planta es obligatorio.');
      return;
    }

    if (plantas.some((p) => (p.orbi_id || p.id).toLowerCase() === cleanId.toLowerCase())) {
      setCreateError(`El ID "${cleanId}" ya existe en el catastro.`);
      return;
    }

    if (!cleanName) {
      setCreateError('El nombre de la planta es obligatorio.');
      return;
    }

    if (!cleanCliente) {
      setCreateError('El nombre del cliente es obligatorio.');
      return;
    }

    const plantaToCreate: Planta = {
      id: cleanId,
      orbi_id: cleanId,
      portfolio: 'TRITEC-INTERVENTO O&M',
      name: cleanName,
      plant_name: cleanName,
      cliente: cleanCliente,
      client: cleanCliente,
      commune: newPlanta.commune || '',
      region: newPlanta.region || 'Metropolitana',
      zona: newPlanta.zona || 'Centro',
      mwp: Number(newPlanta.mwp) || 3.0,
      data_level: newPlanta.data_level || 'Base inicial',
      confidence: newPlanta.confidence || 'Sin validar',
      review_status: 'PENDIENTE ENRIQUECIMIENTO',
      validation_note: 'Planta creada manualmente por supervisor.',
      supervisor: newPlanta.supervisor || (supervisors[0]?.name || 'Alejandro Rojas'),
      ingeniero: newPlanta.ingeniero || (engineers[0]?.name || 'Yasmín Castro'),
      estado: newPlanta.estado || 'Operacional',
      ultimoMantenimiento: newPlanta.ultimoMantenimiento || new Date().toISOString().split('T')[0],
      proximoMantenimiento: newPlanta.proximoMantenimiento || new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString().split('T')[0],
      criticidad: newPlanta.confidence === 'Alta' ? 'Alta' : 'Baja',
      linkDocumental: newPlanta.linkDocumental || 'https://sharepoint.orbi.internal/om/docs',
      credentials_included: false,
      last_master_update: '2026-08-02',
      scada: { status: 'unknown' },
      meteorology: { status: 'unknown' },
      cctv: { status: 'unknown' },
      communications: { status: 'unknown' },
      operational_risk: { level: 'unknown' },
    };

    const updated = [...plantas, plantaToCreate];
    onUpdate(updated);
    setShowCreateModal(false);
  };

  const handleConfirmRetiro = () => {
    if (!canEdit || !retiringPlanta) return;

    const key = retiringPlanta.orbi_id || retiringPlanta.id;
    const updated = plantas.filter((p) => (p.orbi_id || p.id) !== key);
    onUpdate(updated);

    if (editingPlanta && (editingPlanta.orbi_id || editingPlanta.id) === key) {
      setEditingPlanta(null);
    }

    setRetiringPlanta(null);
  };

  const filteredPlantas = (plantas || []).filter((planta) => {
    const searchLower = searchTerm.toLowerCase();
    const pName = (planta.name || planta.plant_name || '').toLowerCase();
    const pClient = (planta.cliente || planta.client || '').toLowerCase();
    const pId = (planta.orbi_id || planta.id || '').toLowerCase();
    const pCommune = (planta.commune || '').toLowerCase();
    const pCenName = (planta.public_name_cen || '').toLowerCase();

    const matchesSearch =
      pName.includes(searchLower) ||
      pClient.includes(searchLower) ||
      pId.includes(searchLower) ||
      pCommune.includes(searchLower) ||
      pCenName.includes(searchLower);

    const matchesZona = filterZona === 'Todas' || planta.zona === filterZona;
    const matchesEstado = filterEstado === 'Todos' || planta.estado === filterEstado;
    const matchesDataLevel = filterDataLevel === 'Todos' || planta.data_level === filterDataLevel;
    const matchesCliente = filterCliente === 'Todos' || (planta.cliente || planta.client) === filterCliente;
    const matchesConfidence = filterConfidence === 'Todas' || planta.confidence === filterConfidence;

    return matchesSearch && matchesZona && matchesEstado && matchesDataLevel && matchesCliente && matchesConfidence;
  });

  // Calculate master database stats
  const totalPlantas = plantas.length;
  const enrichedCount = plantas.filter(p => p.data_level === 'Enriquecida').length;
  const baseCount = totalPlantas - enrichedCount;
  const altaConfidenceCount = plantas.filter(p => p.confidence === 'Alta').length;

  const abrirRegistro = () => {
    setCreateError(null);
    setNewPlanta({
      orbi_id: `ORBI-PV-${(plantas.length + 1).toString().padStart(3, '0')}`,
      name: '',
      cliente: '',
      commune: '',
      region: 'Metropolitana',
      zona: 'Centro',
      mwp: 3.0,
      data_level: 'Base inicial',
      confidence: 'Sin validar',
      supervisor: supervisors[0]?.name || 'Alejandro Rojas',
      ingeniero: engineers[0]?.name || 'Yasmín Castro',
      estado: 'Operacional',
      ultimoMantenimiento: new Date().toISOString().split('T')[0],
      proximoMantenimiento: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString().split('T')[0],
      criticidad: 'Sin validar',
      linkDocumental: 'https://sharepoint.orbi.internal/om/docs',
      credentials_included: false,
    });
    setShowCreateModal(true);
  };

  const pct = (n: number) => (totalPlantas ? Math.round((n / totalPlantas) * 100) : 0);
  const potenciaInterna = (p: Planta) => (p.internal_power_mw !== null && p.internal_power_mw !== undefined ? p.internal_power_mw : p.mwp);
  const hayFiltros = searchTerm || filterZona !== 'Todas' || filterEstado !== 'Todos' || filterDataLevel !== 'Todos' || filterCliente !== 'Todos' || filterConfidence !== 'Todas';
  const limpiarFiltros = () => {
    setSearchTerm(''); setFilterZona('Todas'); setFilterEstado('Todos'); setFilterDataLevel('Todos'); setFilterCliente('Todos'); setFilterConfidence('Todas');
  };

  const columnas: GridColumn<Planta>[] = [
    { id: 'id', header: 'ID', value: p => p.orbi_id || p.id, mono: true, width: '120px', canHide: false },
    { id: 'nombre', header: 'Planta', value: p => p.name || p.plant_name, render: p => <span className="font-medium text-ink">{p.name || p.plant_name}</span>, canHide: false, width: '16%' },
    { id: 'cliente', header: 'Cliente', value: p => p.cliente || p.client },
    { id: 'ubicacion', header: 'Comuna', value: p => (p.commune ? `${p.commune}, ${p.region}` : p.region) },
    { id: 'zona', header: 'Zona', value: p => p.zona, width: '90px' },
    { id: 'potencia', header: 'Potencia', value: p => `${potenciaInterna(p)} MW`, sortValue: p => Number(potenciaInterna(p)) || 0, align: 'right', width: '110px' },
    { id: 'dc', header: 'Potencia DC', value: p => (p.construction_dc_mwp !== null && p.construction_dc_mwp !== undefined ? `${p.construction_dc_mwp} MWp` : '—'), sortValue: p => Number(p.construction_dc_mwp) || 0, align: 'right', width: '110px', defaultHidden: true },
    { id: 'inversor', header: 'Inversores', value: p => p.inverter_model || '—', defaultHidden: true },
    { id: 'datos', header: 'Ficha', value: p => (p.data_level === 'Enriquecida' ? 'Completa' : 'Datos iniciales'), render: p => <Badge tono={p.data_level === 'Enriquecida' ? 'ok' : 'info'}>{p.data_level === 'Enriquecida' ? 'Completa' : 'Datos iniciales'}</Badge>, width: '140px' },
    { id: 'confiabilidad', header: 'Confiabilidad CEN', value: p => p.confidence, render: p => <Badge tono={TONO_CONFIABILIDAD[p.confidence] || 'neutral'}>{p.confidence}</Badge>, width: '150px' },
    { id: 'estado', header: 'Estado', value: p => p.estado, render: p => <Badge tono={TONO_ESTADO[p.estado] || 'neutral'} punto>{p.estado}</Badge>, width: '160px' },
  ];

  const filtroSelect = (label: string, value: string, onChange: (v: string) => void, opciones: { value: string; label: string }[]) => (
    <label className="block min-w-0">
      <span className={etiqueta}>{label}</span>
      <select className={selectClass} value={value} onChange={e => onChange(e.target.value)}>
        {opciones.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );

  return (
    <div>
      <PageHeader
        titulo="Matriz de Plantas"
        migas={['Inicio', 'Matriz de Plantas']}
        registros={filteredPlantas.length}
        acciones={canEdit ? (
          <>
            <Button variant="primary" icon={<Plus />} onClick={abrirRegistro}>Registrar planta</Button>
            <Button variant="ghost" icon={<RotateCcw />} onClick={() => setShowRestoreConfirm(true)}>Restaurar catastro original</Button>
          </>
        ) : (
          <Badge tono="neutral"><Eye className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />Solo lectura</Badge>
        )}
      >
        <p className="max-w-3xl text-sm text-ink-muted">
          Catastro técnico de las {totalPlantas} plantas solares del portafolio, con su validación pública en el CEN y el estado operacional de cada una.
        </p>
      </PageHeader>

      <div className="space-y-6">
        {/* Resumen */}
        <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            { label: 'Plantas en catastro', valor: totalPlantas, detalle: 'activas', tono: 'text-ink' },
            { label: 'Fichas completas', valor: enrichedCount, detalle: `${pct(enrichedCount)} %`, tono: 'text-ok' },
            { label: 'Fichas con datos iniciales', valor: baseCount, detalle: `${pct(baseCount)} %`, tono: 'text-info' },
            { label: 'Validadas en el CEN (confiabilidad alta)', valor: altaConfidenceCount, detalle: `${pct(altaConfidenceCount)} %`, tono: 'text-ink' },
          ].map(k => (
            <div key={k.label} className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
              <dt className="text-sm text-ink-muted">{k.label}</dt>
              <dd className="mt-1 flex items-baseline gap-2">
                <span className={`font-display text-2xl font-semibold tabular-nums ${k.tono}`}>{k.valor}</span>
                <span className="text-sm text-ink-muted">{k.detalle}</span>
              </dd>
            </div>
          ))}
        </dl>

        {/* Filtros */}
        <section aria-label="Filtros" className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6">
            <label className="block sm:col-span-2">
              <span className={etiqueta}>Buscar</span>
              <span className="relative block">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
                <input
                  type="search"
                  placeholder="ID, planta, cliente, comuna o nombre CEN"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className={`${inputClass} pl-9`}
                />
              </span>
            </label>
            {filtroSelect('Cliente', filterCliente, setFilterCliente, [{ value: 'Todos', label: `Todos (${uniqueClients.length})` }, ...uniqueClients.map(c => ({ value: String(c), label: String(c) }))])}
            {filtroSelect('Zona', filterZona, setFilterZona, [{ value: 'Todas', label: 'Todas' }, { value: 'Norte', label: 'Zona Norte' }, { value: 'Centro', label: 'Zona Centro' }, { value: 'Sur', label: 'Zona Sur' }])}
            {filtroSelect('Estado', filterEstado, setFilterEstado, [{ value: 'Todos', label: 'Todos' }, ...['Operacional', 'Limitada', 'Fuera de Servicio', 'En Mantenimiento'].map(v => ({ value: v, label: v }))])}
            {filtroSelect('Confiabilidad CEN', filterConfidence, setFilterConfidence, [{ value: 'Todas', label: 'Todas' }, { value: 'Alta', label: 'Alta (validadas)' }, { value: 'Media', label: 'Media' }, { value: 'Baja', label: 'Baja' }, { value: 'Sin validar', label: 'Sin validar' }])}
          </div>
          <div className="mt-4 flex flex-wrap items-end gap-4">
            <div className="w-full sm:w-64">
              {filtroSelect('Ficha', filterDataLevel, setFilterDataLevel, [{ value: 'Todos', label: 'Todas' }, { value: 'Enriquecida', label: `Completa (${enrichedCount})` }, { value: 'Base inicial', label: `Datos iniciales (${baseCount})` }])}
            </div>
            {hayFiltros && <Button variant="ghost" icon={<X />} onClick={limpiarFiltros}>Quitar filtros</Button>}
          </div>
        </section>

        <DataGrid
          rows={filteredPlantas}
          columns={columnas}
          rowKey={p => p.orbi_id || p.id}
          caption="Plantas del catastro"
          onRowClick={handleEditClick}
          rowLabel={p => `Abrir ficha de ${p.name || p.plant_name}`}
          rowTone={p => (p.estado === 'Fuera de Servicio' ? 'danger' : undefined)}
          mostrarFiltros={false}
          vacio="Ninguna planta coincide con los filtros."
          minWidth="1000px"
        />
      </div>

      {/* FICHA DE LA PLANTA */}
      {editingPlanta && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setEditingPlanta(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ficha-planta-titulo"
            onClick={e => e.stopPropagation()}
            className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-5">
              <div className="min-w-0">
                <h2 id="ficha-planta-titulo" className="font-display text-xl font-semibold text-ink">
                  {editingPlanta.name || editingPlanta.plant_name}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-muted">
                  <span className="font-mono text-xs">{editingPlanta.orbi_id || editingPlanta.id}</span>
                  <span>{editingPlanta.cliente || editingPlanta.client}</span>
                  <Badge tono={TONO_ESTADO[editingPlanta.estado] || 'neutral'} punto>{editingPlanta.estado}</Badge>
                  {!canEdit && <Badge>Solo lectura</Badge>}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingPlanta(null)}
                aria-label="Cerrar ficha"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-ink-muted hover:bg-surface-raised hover:text-ink"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="px-6">
              <Tabs
                ariaLabel="Secciones de la ficha"
                idPrefix="ficha-planta"
                value={activeModalTab}
                onChange={setActiveModalTab}
                tabs={[
                  { id: 'identificacion', label: 'Ubicación', icon: <MapPin /> },
                  { id: 'tecnicos', label: 'Datos técnicos', icon: <Zap /> },
                  { id: 'publica', label: 'Registro CEN', icon: <Globe /> },
                  { id: 'infraestructura', label: 'Conexión a la red', icon: <Layers /> },
                  { id: 'telemetria', label: 'Monitoreo', icon: <Radio /> },
                ]}
              />
            </div>

            <fieldset
              disabled={!canEdit}
              role="tabpanel"
              id={panelId('ficha-planta', activeModalTab)}
              aria-labelledby={tabId('ficha-planta', activeModalTab)}
              className="min-w-0 flex-1 space-y-6 overflow-y-auto px-6 py-6"
            >
              {editError && (
                <div role="alert" className="flex items-center gap-2 rounded-[var(--radius-control)] border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-ink">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
                  <span>{editError}</span>
                </div>
              )}

              {activeModalTab === 'identificacion' && (
                <div className="grid grid-cols-1 gap-x-5 gap-y-4 md:grid-cols-3">
                  <Campo label="ID de la planta">
                    {id => <input id={id} type="text" disabled value={editingPlanta.orbi_id || editingPlanta.id} className={`${inputClass} font-mono`} />}
                  </Campo>
                  <Campo label="Nombre de la planta">
                    {id => <input id={id} type="text" value={editingPlanta.name || editingPlanta.plant_name || ''} onChange={(e) => setEditingPlanta({ ...editingPlanta, name: e.target.value, plant_name: e.target.value })} className={inputClass} />}
                  </Campo>
                  <Campo label="Cliente o propietario">
                    {id => <input id={id} type="text" value={editingPlanta.cliente || editingPlanta.client || ''} onChange={(e) => setEditingPlanta({ ...editingPlanta, cliente: e.target.value, client: e.target.value })} className={inputClass} />}
                  </Campo>
                  <Campo label="Comuna">
                    {id => <input id={id} type="text" value={editingPlanta.commune || ''} onChange={(e) => setEditingPlanta({ ...editingPlanta, commune: e.target.value })} className={inputClass} />}
                  </Campo>
                  <Campo label="Región">
                    {id => <input id={id} type="text" value={editingPlanta.region || ''} onChange={(e) => setEditingPlanta({ ...editingPlanta, region: e.target.value })} className={inputClass} />}
                  </Campo>
                  <Campo label="Zona operacional">
                    {id => (
                      <select id={id} value={editingPlanta.zona} onChange={(e) => setEditingPlanta({ ...editingPlanta, zona: e.target.value as any })} className={selectClass}>
                        <option value="Norte">Zona Norte</option>
                        <option value="Centro">Zona Centro</option>
                        <option value="Sur">Zona Sur</option>
                      </select>
                    )}
                  </Campo>
                  <Campo label="Enlace de Google Maps" span2>
                    {id => (
                      <div className="flex gap-2">
                        <input id={id} type="url" value={editingPlanta.maps_url || ''} onChange={(e) => setEditingPlanta({ ...editingPlanta, maps_url: e.target.value })} placeholder="https://maps.app.goo.gl/..." className={inputClass} />
                        {editingPlanta.maps_url && (
                          <a href={editingPlanta.maps_url} target="_blank" rel="noreferrer" className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-[var(--radius-control)] border border-line px-3 text-sm font-medium text-ink hover:bg-surface-raised">
                            <ExternalLink className="h-4 w-4" aria-hidden="true" /> Abrir
                          </a>
                        )}
                      </div>
                    )}
                  </Campo>
                  <Campo label="Tipo de activo">
                    {id => <input id={id} type="text" value={editingPlanta.asset_type || 'PMGD/PMG Solar FV'} onChange={(e) => setEditingPlanta({ ...editingPlanta, asset_type: e.target.value })} className={inputClass} />}
                  </Campo>
                </div>
              )}

              {activeModalTab === 'tecnicos' && (
                <>
                  <section>
                    <h3 className="mb-3 text-base font-semibold text-ink">Potencia</h3>
                    <div className="grid grid-cols-1 gap-x-5 gap-y-4 md:grid-cols-3">
                      <Campo label="Potencia interna AC (MW)">
                        {id => <input id={id} type="number" step="0.1" value={potenciaInterna(editingPlanta)} onChange={(e) => setEditingPlanta({ ...editingPlanta, internal_power_mw: parseFloat(e.target.value), mwp: parseFloat(e.target.value) })} className={inputClass} />}
                      </Campo>
                      <Campo label="Potencia AC registrada en el CEN (MW)">
                        {id => <input id={id} type="number" step="0.01" value={editingPlanta.public_ac_mw || ''} onChange={(e) => setEditingPlanta({ ...editingPlanta, public_ac_mw: e.target.value ? parseFloat(e.target.value) : null })} placeholder="Ej: 6.0" className={inputClass} />}
                      </Campo>
                      <Campo label="Potencia de construcción DC (MWp)">
                        {id => <input id={id} type="number" step="0.01" value={editingPlanta.construction_dc_mwp || ''} onChange={(e) => setEditingPlanta({ ...editingPlanta, construction_dc_mwp: e.target.value ? parseFloat(e.target.value) : null })} placeholder="Ej: 8.3" className={inputClass} />}
                      </Campo>
                    </div>
                  </section>
                  <section>
                    <h3 className="mb-3 text-base font-semibold text-ink">Equipos</h3>
                    <div className="grid grid-cols-1 gap-x-5 gap-y-4 md:grid-cols-3">
                      <Campo label="Seguidor (tracker)">
                        {id => <input id={id} type="text" value={editingPlanta.tracker || ''} onChange={(e) => setEditingPlanta({ ...editingPlanta, tracker: e.target.value })} placeholder="Ej: TRINA VANGUARD / ARTECH" className={inputClass} />}
                      </Campo>
                      <Campo label="Modelo de inversores">
                        {id => <input id={id} type="text" value={editingPlanta.inverter_model || ''} onChange={(e) => setEditingPlanta({ ...editingPlanta, inverter_model: e.target.value })} placeholder="Ej: SUNGROW SG250HX" className={inputClass} />}
                      </Campo>
                      <Campo label="Cantidad de inversores / CT">
                        {id => <input id={id} type="text" value={editingPlanta.inverter_quantity || ''} onChange={(e) => setEditingPlanta({ ...editingPlanta, inverter_quantity: e.target.value })} placeholder="Ej: 39 INV / 2 CT" className={inputClass} />}
                      </Campo>
                    </div>
                  </section>
                </>
              )}

              {activeModalTab === 'publica' && (
                <section>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-semibold text-ink">Registro del Coordinador Eléctrico Nacional (CEN)</h3>
                    <Badge tono={TONO_CONFIABILIDAD[editingPlanta.confidence] || 'neutral'}>Confiabilidad: {editingPlanta.confidence}</Badge>
                  </div>
                  <div className="grid grid-cols-1 gap-x-5 gap-y-4 md:grid-cols-2">
                    <Campo label="Nombre registrado en el CEN">
                      {id => <input id={id} type="text" value={editingPlanta.public_name_cen || ''} onChange={(e) => setEditingPlanta({ ...editingPlanta, public_name_cen: e.target.value })} placeholder="Ej: PMGD PFV PARQUE CANTILLANA" className={inputClass} />}
                    </Campo>
                    <Campo label="Titular registrado">
                      {id => <input id={id} type="text" value={editingPlanta.public_owner || ''} onChange={(e) => setEditingPlanta({ ...editingPlanta, public_owner: e.target.value })} placeholder="Ej: PARQUE SOLAR CANTILLANA SPA" className={inputClass} />}
                    </Campo>
                    <Campo label="Nota de validación" span2>
                      {id => <textarea id={id} rows={3} value={editingPlanta.validation_note || ''} onChange={(e) => setEditingPlanta({ ...editingPlanta, validation_note: e.target.value })} className={textareaClass} />}
                    </Campo>
                  </div>
                </section>
              )}

              {activeModalTab === 'infraestructura' && (
                <div className="grid grid-cols-1 gap-x-5 gap-y-4 md:grid-cols-3">
                  <Campo label="Distribuidora">
                    {id => <input id={id} type="text" value={editingPlanta.internal_distributor || ''} onChange={(e) => setEditingPlanta({ ...editingPlanta, internal_distributor: e.target.value })} placeholder="Ej: CGE" className={inputClass} />}
                  </Campo>
                  <Campo label="Reconectador">
                    {id => <input id={id} type="text" value={editingPlanta.recloser || ''} onChange={(e) => setEditingPlanta({ ...editingPlanta, recloser: e.target.value })} placeholder="Ej: NOJA POWER" className={inputClass} />}
                  </Campo>
                  <Campo label="Montaje del reconectador">
                    {id => <input id={id} type="text" value={editingPlanta.recloser_mount || ''} onChange={(e) => setEditingPlanta({ ...editingPlanta, recloser_mount: e.target.value })} placeholder="Ej: Bajo / Alto / Telescópica" className={inputClass} />}
                  </Campo>
                  <Campo label="Subestación de conexión">
                    {id => <input id={id} type="text" value={editingPlanta.substation || ''} onChange={(e) => setEditingPlanta({ ...editingPlanta, substation: e.target.value })} placeholder="Ej: HOSPITAL" className={inputClass} />}
                  </Campo>
                  <Campo label="Alimentador">
                    {id => <input id={id} type="text" value={editingPlanta.feeder || ''} onChange={(e) => setEditingPlanta({ ...editingPlanta, feeder: e.target.value })} placeholder="Ej: Alimentador Champa" className={inputClass} />}
                  </Campo>
                  <Campo label="Medidor principal">
                    {id => <input id={id} type="text" value={editingPlanta.meter || ''} onChange={(e) => setEditingPlanta({ ...editingPlanta, meter: e.target.value })} placeholder="Ej: ION7400 / ION8650" className={inputClass} />}
                  </Campo>
                </div>
              )}

              {activeModalTab === 'telemetria' && (
                <section>
                  <h3 className="mb-1 text-base font-semibold text-ink">Monitoreo</h3>
                  <p className="mb-4 text-sm text-ink-muted">Estado de los sistemas de monitoreo registrados en el catastro. Las claves de acceso no se guardan en ORBI.</p>
                  <dl className="grid grid-cols-2 gap-4 md:grid-cols-3">
                    {[
                      ['SCADA', editingPlanta.scada?.status],
                      ['Estación meteorológica', editingPlanta.meteorology?.status],
                      ['Cámaras (CCTV)', editingPlanta.cctv?.status],
                    ].map(([label, estado]) => (
                      <div key={label} className="rounded-[var(--radius-control)] border border-line bg-surface-raised px-4 py-3">
                        <dt className="text-xs font-medium text-ink-muted">{label}</dt>
                        <dd className="mt-1 text-sm font-semibold text-ink">{ESTADO_MONITOREO[String(estado || 'unknown')] || String(estado)}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              )}
            </fieldset>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-6 py-4">
              {canEdit ? (
                <Button variant="danger" icon={<Trash2 />} onClick={() => setRetiringPlanta(editingPlanta)}>Retirar del catastro</Button>
              ) : <span className="text-sm text-ink-muted">Solo jefatura y coordinación pueden modificar el catastro.</span>}
              <div className="flex items-center gap-2">
                <Button variant="ghost" onClick={() => setEditingPlanta(null)}>{canEdit ? 'Cancelar' : 'Cerrar'}</Button>
                {canEdit && <Button variant="primary" icon={<Check />} onClick={handleSaveEdit}>Guardar cambios</Button>}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* REGISTRAR PLANTA */}
      {showCreateModal && canEdit && (
        <Dialogo titulo="Registrar planta" onCerrar={() => setShowCreateModal(false)} ancho="max-w-2xl">
          {createError && (
            <div role="alert" className="flex items-center gap-2 rounded-[var(--radius-control)] border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-ink">
              <AlertTriangle className="h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
              <span>{createError}</span>
            </div>
          )}
          <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2">
            <Campo label="ID de la planta">
              {id => <input id={id} type="text" value={newPlanta.orbi_id || ''} onChange={e => setNewPlanta({ ...newPlanta, orbi_id: e.target.value })} className={`${inputClass} font-mono`} />}
            </Campo>
            <Campo label="Nombre de la planta">
              {id => <input id={id} type="text" value={newPlanta.name || ''} onChange={e => setNewPlanta({ ...newPlanta, name: e.target.value })} className={inputClass} />}
            </Campo>
            <Campo label="Cliente o propietario">
              {id => <input id={id} type="text" value={newPlanta.cliente || ''} onChange={e => setNewPlanta({ ...newPlanta, cliente: e.target.value })} className={inputClass} />}
            </Campo>
            <Campo label="Potencia (MWp)">
              {id => <input id={id} type="number" step="0.1" min={0} value={newPlanta.mwp ?? ''} onChange={e => setNewPlanta({ ...newPlanta, mwp: parseFloat(e.target.value) })} className={inputClass} />}
            </Campo>
            <Campo label="Comuna">
              {id => <input id={id} type="text" value={newPlanta.commune || ''} onChange={e => setNewPlanta({ ...newPlanta, commune: e.target.value })} className={inputClass} />}
            </Campo>
            <Campo label="Región">
              {id => <input id={id} type="text" value={newPlanta.region || ''} onChange={e => setNewPlanta({ ...newPlanta, region: e.target.value })} className={inputClass} />}
            </Campo>
            <Campo label="Zona operacional">
              {id => (
                <select id={id} value={newPlanta.zona} onChange={e => setNewPlanta({ ...newPlanta, zona: e.target.value as any })} className={selectClass}>
                  <option value="Norte">Zona Norte</option>
                  <option value="Centro">Zona Centro</option>
                  <option value="Sur">Zona Sur</option>
                </select>
              )}
            </Campo>
            <Campo label="Estado">
              {id => (
                <select id={id} value={newPlanta.estado} onChange={e => setNewPlanta({ ...newPlanta, estado: e.target.value as any })} className={selectClass}>
                  {['Operacional', 'Limitada', 'Fuera de Servicio', 'En Mantenimiento'].map(v => <option key={v} value={v}>{v}</option>)}
                </select>
              )}
            </Campo>
            <Campo label="Supervisor">
              {id => (
                <select id={id} value={newPlanta.supervisor} onChange={e => setNewPlanta({ ...newPlanta, supervisor: e.target.value })} className={selectClass}>
                  {supervisors.length === 0 && <option value={newPlanta.supervisor}>{newPlanta.supervisor}</option>}
                  {supervisors.map(s => <option key={s.id} value={s.name}>{s.name}</option>)}
                </select>
              )}
            </Campo>
            <Campo label="Ingeniero">
              {id => (
                <select id={id} value={newPlanta.ingeniero} onChange={e => setNewPlanta({ ...newPlanta, ingeniero: e.target.value })} className={selectClass}>
                  {engineers.length === 0 && <option value={newPlanta.ingeniero}>{newPlanta.ingeniero}</option>}
                  {engineers.map(s => <option key={s.id} value={s.name}>{s.name}</option>)}
                </select>
              )}
            </Campo>
          </div>
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button variant="ghost" onClick={() => setShowCreateModal(false)}>Cancelar</Button>
            <Button variant="primary" icon={<Plus />} onClick={handleCreatePlanta}>Registrar planta</Button>
          </div>
        </Dialogo>
      )}

      {/* RESTAURAR CATASTRO */}
      {showRestoreConfirm && (
        <Dialogo titulo={`Restaurar el catastro original (${INITIAL_PLANTAS.length} plantas)`} onCerrar={() => setShowRestoreConfirm(false)}>
          <p className="text-sm leading-relaxed text-ink">
            Se reemplazan todas las fichas por los datos originales del catastro. Los cambios hechos a mano en las fichas se pierden.
          </p>
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button variant="ghost" onClick={() => setShowRestoreConfirm(false)}>Cancelar</Button>
            <Button variant="danger" icon={<RotateCcw />} onClick={() => { onUpdate(INITIAL_PLANTAS); setShowRestoreConfirm(false); }}>Restaurar catastro</Button>
          </div>
        </Dialogo>
      )}

      {/* RETIRAR PLANTA */}
      {retiringPlanta && (
        <Dialogo titulo="Retirar planta del catastro" onCerrar={() => setRetiringPlanta(null)}>
          <p className="text-sm leading-relaxed text-ink">
            ¿Retirar <strong>{retiringPlanta.name || retiringPlanta.plant_name}</strong> (<span className="font-mono text-xs">{retiringPlanta.orbi_id || retiringPlanta.id}</span>) del catastro? Deja de aparecer en filtros y listas.
          </p>
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button variant="ghost" onClick={() => setRetiringPlanta(null)}>Cancelar</Button>
            <Button variant="danger" icon={<Trash2 />} onClick={handleConfirmRetiro}>Retirar planta</Button>
          </div>
        </Dialogo>
      )}
    </div>
  );
}

const etiqueta = 'mb-1 block text-xs font-medium text-ink-muted';

const TONO_ESTADO: Record<string, Tono> = {
  Operacional: 'ok',
  Limitada: 'warn',
  'Fuera de Servicio': 'danger',
  'En Mantenimiento': 'info',
};

const TONO_CONFIABILIDAD: Record<string, Tono> = {
  Alta: 'ok',
  Media: 'warn',
  Baja: 'danger',
};

const ESTADO_MONITOREO: Record<string, string> = {
  unknown: 'Sin información',
  ok: 'Operativo',
  online: 'En línea',
  offline: 'Sin conexión',
  partial: 'Parcial',
};

/** Etiqueta y control enlazados. */
function Campo({ label, span2, children }: { label: string; span2?: boolean; children: (id: string) => React.ReactNode }) {
  const id = useId();
  return (
    <div className={`min-w-0 ${span2 ? 'md:col-span-2' : ''}`}>
      <label htmlFor={id} className={etiqueta}>{label}</label>
      {children(id)}
    </div>
  );
}

function Dialogo({ titulo, onCerrar, ancho = 'max-w-md', children }: { titulo: string; onCerrar: () => void; ancho?: string; children: React.ReactNode }) {
  const id = useId();
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" onClick={onCerrar}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        onClick={e => e.stopPropagation()}
        className={`max-h-[92vh] w-full ${ancho} space-y-4 overflow-y-auto rounded-[var(--radius-card)] border border-line bg-surface p-6 shadow-2xl`}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id={id} className="text-lg font-semibold text-ink">{titulo}</h2>
          <button type="button" onClick={onCerrar} aria-label="Cerrar" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-ink-muted hover:bg-surface-raised hover:text-ink">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
