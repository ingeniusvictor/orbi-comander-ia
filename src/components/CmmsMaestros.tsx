/**
 * Activos y Preventivos: maestros de mantenimiento.
 *
 * Activos (jerarquía e importación CSV), planes preventivos (con generación de OTs),
 * plantillas de checklist y catálogos de códigos. Los datos se guardan como colecciones
 * compartidas en el servidor (ver server/collections.ts).
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Boxes, CalendarClock, ClipboardList, Tags, Plus, Upload, Play, Save, X } from 'lucide-react';
import type { Planta } from '../types';
import {
  ASSET_TYPES, PERIODICIDADES, DEFAULT_CODES, assetPath, validateAssets, parseAssetsCsv, validatePlan, validateTemplate, localIsoDate, TOLERANCIA_POR_DEFECTO,
  type Asset, type AssetType, type ChecklistTemplate, type ChecklistTemplateItem, type PmPlan, type Periodicidad, type CmmsCodes,
} from '../domain/cmms';
import { writeStorageCollection } from '../data/storage';
import { api, SYNC_EVENTS } from '../data/serverSync';
import PageHeader from './ui/PageHeader';
import Tabs, { panelId, tabId } from './ui/Tabs';
import Button from './ui/Button';
import { Badge } from './ui/StatusBadge';
import DataGrid, { type GridColumn } from './ui/DataGrid';
import { inputClass, selectClass, textareaClass } from './ui/FormSection';

export { CMMS_STORAGE, loadAssets, loadTemplates, loadPlans, loadCodes } from '../data/cmmsStore';
import { CMMS_STORAGE, loadAssets, loadTemplates, loadPlans, loadCodes } from '../data/cmmsStore';

const PLANNER_ROLES = ['SUPER_ADMIN_ORBI', 'GERENCIA', 'JEFE_OM', 'COORDINADOR_OM', 'PLANIFICACION'];

const input = inputClass;
const card = 'rounded-[var(--radius-card)] border border-line bg-surface';
const etiqueta = 'mb-1 block text-xs font-medium text-ink-muted';

type Tab = 'activos' | 'planes' | 'plantillas' | 'codigos';

interface Props {
  plantas: Planta[];
  userRole: string;
}

export default function CmmsMaestros({ plantas, userRole }: Props) {
  const canEdit = PLANNER_ROLES.includes(userRole);
  const [tab, setTab] = useState<Tab>('planes');
  const [assets, setAssets] = useState<Asset[]>([]);
  const [templates, setTemplates] = useState<ChecklistTemplate[]>([]);
  const [plans, setPlans] = useState<PmPlan[]>([]);
  const [codes, setCodes] = useState<CmmsCodes>(DEFAULT_CODES);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const reload = () => {
      setAssets(loadAssets());
      setTemplates(loadTemplates());
      setPlans(loadPlans());
      setCodes(loadCodes());
    };
    reload();
    window.addEventListener(SYNC_EVENTS.COLLECTIONS_UPDATED, reload);
    return () => window.removeEventListener(SYNC_EVENTS.COLLECTIONS_UPDATED, reload);
  }, []);

  const saveAssets = (next: Asset[]): boolean => {
    const errors = validateAssets(next);
    if (errors.length) {
      setMessage({ ok: false, text: `No se guardó. ${errors.slice(0, 3).join(' ')}` });
      return false;
    }
    setAssets(next);
    writeStorageCollection(CMMS_STORAGE.ASSETS, next);
    setMessage({ ok: true, text: 'Activos guardados.' });
    return true;
  };
  const savePlans = (next: PmPlan[]) => {
    setPlans(next);
    writeStorageCollection(CMMS_STORAGE.PLANS, next);
  };
  const saveTemplates = (next: ChecklistTemplate[]) => {
    setTemplates(next);
    writeStorageCollection(CMMS_STORAGE.TEMPLATES, next);
  };

  const tabs: { id: Tab; label: string; icon: React.ElementType }[] = [
    { id: 'planes', label: 'Planes preventivos', icon: CalendarClock },
    { id: 'activos', label: 'Activos', icon: Boxes },
    { id: 'plantillas', label: 'Plantillas de checklist', icon: ClipboardList },
    { id: 'codigos', label: 'Códigos', icon: Tags },
  ];

  const cuenta: Record<Tab, number> = { planes: plans.length, activos: assets.length, plantillas: templates.length, codigos: codes.espera.length + codes.fallaProblema.length + codes.fallaCausa.length + codes.fallaAccion.length };

  return (
    <div>
      <PageHeader titulo="Activos y Preventivos" migas={['Inicio', 'Activos y Preventivos', tabs.find(t => t.id === tab)?.label || '']}>
        <p className="mb-4 max-w-3xl text-sm text-ink-muted">
          Activos de cada planta, planes preventivos que generan OTs, plantillas de checklist y códigos de espera y falla.
          {!canEdit && ' Solo lectura: planificación y jefatura pueden modificar estos datos.'}
        </p>
        <Tabs
          ariaLabel="Maestros de mantenimiento"
          idPrefix="maestros"
          value={tab}
          onChange={id => { setTab(id); setMessage(null); }}
          tabs={tabs.map(t => ({ id: t.id, label: t.label, count: cuenta[t.id], icon: <t.icon /> }))}
        />
      </PageHeader>

      {message && (
        <div role="status" className={`mb-6 rounded-[var(--radius-control)] border px-4 py-3 text-sm ${message.ok ? 'border-ok/30 bg-ok/10 text-ink' : 'border-danger/30 bg-danger/10 text-ink'}`}>
          <span className={`font-semibold ${message.ok ? 'text-ok' : 'text-danger'}`}>{message.ok ? 'Listo. ' : 'Atención. '}</span>{message.text}
        </div>
      )}

      <div role="tabpanel" id={panelId('maestros', tab)} aria-labelledby={tabId('maestros', tab)}>
        {tab === 'activos' && <AssetsTab assets={assets} plantas={plantas} canEdit={canEdit} onSave={saveAssets} onMessage={setMessage} />}
        {tab === 'planes' && <PlansTab plans={plans} templates={templates} assets={assets} plantas={plantas} canEdit={canEdit} onSave={savePlans} onMessage={setMessage} />}
        {tab === 'plantillas' && <TemplatesTab templates={templates} canEdit={canEdit} onSave={saveTemplates} onMessage={setMessage} />}
        {tab === 'codigos' && <CodesTab codes={codes} />}
      </div>
    </div>
  );
}

// ---------------- Activos ----------------

function AssetsTab({ assets, plantas, canEdit, onSave, onMessage }: {
  assets: Asset[]; plantas: Planta[]; canEdit: boolean; onSave: (a: Asset[]) => boolean; onMessage: (m: { ok: boolean; text: string }) => void;
}) {
  const plantIds = useMemo(() => Array.from(new Set(assets.map(a => a.plantaId))), [assets]);
  const [planta, setPlanta] = useState<string>('');
  const [draft, setDraft] = useState<Partial<Asset>>({ tipo: 'Inversor' });
  const [csv, setCsv] = useState('');
  const selectedPlant = planta || plantIds[0] || '';
  const plantAssets = assets.filter(a => a.plantaId === selectedPlant);
  const plantName = (id: string) => plantas.find(p => p.id === id)?.name || id;

  const children = (parentId?: string) => plantAssets.filter(a => (a.parentId || '') === (parentId || ''));
  const renderNode = (a: Asset, depth: number): React.ReactNode => (
    <div key={a.id}>
      <div className="flex min-h-10 items-center justify-between gap-3 border-b border-line py-1.5 pr-1 text-sm" style={{ paddingLeft: 8 + depth * 20 }}>
        <span className={`flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 ${a.activo ? 'text-ink' : 'text-ink-muted line-through'}`}>
          <span className="font-mono text-xs text-ink-muted">{a.codigo}</span>
          <span className="min-w-0">{a.nombre}</span>
          <Badge tono="info">{a.tipo}</Badge>
          {a.modelo && <span className="text-xs text-ink-muted">{a.fabricante} {a.modelo}</span>}
          {!a.activo && <Badge>De baja</Badge>}
        </span>
        {canEdit && (
          <Button size="sm" variant="ghost" onClick={() => onSave(assets.map(x => x.id === a.id ? { ...x, activo: !x.activo } : x))}>
            {a.activo ? 'Dar de baja' : 'Reactivar'}
          </Button>
        )}
      </div>
      {children(a.id).map(c => renderNode(c, depth + 1))}
    </div>
  );

  const addAsset = () => {
    if (!draft.codigo || !draft.nombre || !draft.tipo) return onMessage({ ok: false, text: 'Completa código, nombre y tipo.' });
    const plantaId = draft.plantaId || selectedPlant;
    if (!plantaId) return onMessage({ ok: false, text: 'Selecciona la planta.' });
    // El id incluye el padre: el mismo código (p. ej. INV-01) puede repetirse en distintas estaciones
    const id = `${draft.parentId || plantaId}-${draft.codigo}`.replace(/\s+/g, '-');
    if (assets.some(a => a.id === id)) return onMessage({ ok: false, text: `Ya existe un activo ${draft.codigo} bajo ese padre.` });
    onSave([...assets, { id, plantaId, codigo: draft.codigo, nombre: draft.nombre, tipo: draft.tipo as AssetType, parentId: draft.parentId || undefined, fabricante: draft.fabricante, modelo: draft.modelo, activo: true }]);
    setDraft({ tipo: draft.tipo, parentId: draft.parentId });
  };

  const importCsv = () => {
    const { assets: imported, errors } = parseAssetsCsv(csv);
    if (errors.length) return onMessage({ ok: false, text: `No se importó nada. ${errors.slice(0, 3).join(' ')}` });
    const existing = new Set(assets.map(a => a.id));
    const nuevos = imported.filter(a => !existing.has(a.id));
    if (!onSave([...assets, ...nuevos])) return; // el error ya se mostró; se conserva el texto pegado
    setCsv('');
    onMessage({ ok: true, text: `Importados ${nuevos.length} activos (${imported.length - nuevos.length} ya existían).` });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <section aria-labelledby="activos-arbol" className={`${card} p-5 lg:col-span-2`}>
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <h2 id="activos-arbol" className="mr-auto text-base font-semibold text-ink">Jerarquía de activos</h2>
          <label className="min-w-56">
            <span className={etiqueta}>Planta</span>
            <select className={selectClass} value={selectedPlant} onChange={e => setPlanta(e.target.value)}>
              {plantIds.length === 0 && <option value="">Sin activos cargados</option>}
              {plantIds.map(id => <option key={id} value={id}>{plantName(id)}</option>)}
            </select>
          </label>
          <span className="pb-2.5 text-sm text-ink-muted tabular-nums">{plantAssets.length} activos</span>
        </div>
        <div className="max-h-[560px] overflow-y-auto">
          {children(undefined).map(a => renderNode(a, 0))}
          {plantAssets.length === 0 && <p className="py-8 text-center text-sm text-ink-muted">No hay activos para esta planta. Agrégalos o impórtalos desde CSV.</p>}
        </div>
      </section>
      {canEdit && (
        <div className="space-y-6">
          <section aria-labelledby="activo-nuevo" className={`${card} space-y-3 p-5`}>
            <h2 id="activo-nuevo" className="text-base font-semibold text-ink">Agregar activo</h2>
            <label className="block"><span className={etiqueta}>Planta</span>
              <select className={selectClass} value={draft.plantaId || selectedPlant} onChange={e => setDraft({ ...draft, plantaId: e.target.value, parentId: '' })}>
                <option value="">Seleccionar…</option>
                {plantas.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <label className="block"><span className={etiqueta}>Depende de</span>
              <select className={selectClass} value={draft.parentId || ''} onChange={e => setDraft({ ...draft, parentId: e.target.value })}>
                <option value="">Sin padre (raíz de la planta)</option>
                {assets.filter(a => a.plantaId === (draft.plantaId || selectedPlant)).map(a => <option key={a.id} value={a.id}>{assetPath(assets, a.id)}</option>)}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block"><span className={etiqueta}>Código</span>
                <input className={input} value={draft.codigo || ''} onChange={e => setDraft({ ...draft, codigo: e.target.value })} /></label>
              <label className="block"><span className={etiqueta}>Tipo</span>
                <select className={selectClass} value={draft.tipo} onChange={e => setDraft({ ...draft, tipo: e.target.value as AssetType })}>
                  {ASSET_TYPES.map(t => <option key={t}>{t}</option>)}
                </select></label>
            </div>
            <label className="block"><span className={etiqueta}>Nombre</span>
              <input className={input} value={draft.nombre || ''} onChange={e => setDraft({ ...draft, nombre: e.target.value })} /></label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block"><span className={etiqueta}>Fabricante</span>
                <input className={input} value={draft.fabricante || ''} onChange={e => setDraft({ ...draft, fabricante: e.target.value })} /></label>
              <label className="block"><span className={etiqueta}>Modelo</span>
                <input className={input} value={draft.modelo || ''} onChange={e => setDraft({ ...draft, modelo: e.target.value })} /></label>
            </div>
            <Button variant="primary" icon={<Plus />} onClick={addAsset}>Agregar activo</Button>
          </section>
          <section aria-labelledby="activo-csv" className={`${card} space-y-3 p-5`}>
            <h2 id="activo-csv" className="text-base font-semibold text-ink">Importar desde CSV</h2>
            <p className="text-sm text-ink-muted">Columnas separadas por punto y coma, en este orden:</p>
            <p className="rounded-[var(--radius-control)] bg-surface-raised px-3 py-2 font-mono text-xs text-ink">id;padre;planta;codigo;nombre;tipo;fabricante;modelo;serie</p>
            <label className="block"><span className={etiqueta}>Contenido del CSV</span>
              <textarea className={`${textareaClass} h-32 font-mono`} value={csv} onChange={e => setCsv(e.target.value)} placeholder="Pega aquí el contenido (Excel → Guardar como CSV)" /></label>
            <Button icon={<Upload />} onClick={importCsv} disabled={!csv.trim()}>Importar</Button>
          </section>
        </div>
      )}
    </div>
  );
}

// ---------------- Planes preventivos ----------------

const emptyPlan = (): PmPlan => ({
  id: `PLAN-${Date.now()}`, codigo: '', descripcion: '', plantaId: '', plantaNombre: '', periodicidad: 'mensual',
  proximaFecha: localIsoDate(), anticipacionDias: 14, plantillaIds: [], hhEstimadas: 4, requiereAST: false, activo: true,
});

function PlansTab({ plans, templates, assets, plantas, canEdit, onSave, onMessage }: {
  plans: PmPlan[]; templates: ChecklistTemplate[]; assets: Asset[]; plantas: Planta[]; canEdit: boolean;
  onSave: (p: PmPlan[]) => void; onMessage: (m: { ok: boolean; text: string }) => void;
}) {
  const [editing, setEditing] = useState<PmPlan | null>(null);
  const [busy, setBusy] = useState(false);

  const save = () => {
    if (!editing) return;
    const errors = validatePlan(editing, templates, plans);
    if (errors.length) return onMessage({ ok: false, text: errors.join(' ') });
    const exists = plans.some(p => p.id === editing.id);
    onSave(exists ? plans.map(p => (p.id === editing.id ? editing : p)) : [...plans, editing]);
    setEditing(null);
    onMessage({ ok: true, text: 'Plan guardado.' });
  };

  const generate = async () => {
    setBusy(true);
    try {
      const { creadas } = await api<{ creadas: string[] }>('/pm/generate', { method: 'POST' });
      onMessage({ ok: true, text: creadas.length ? `OTs preventivas creadas: ${creadas.join(', ')}` : 'No hay planes con OTs por generar en su ventana de anticipación.' });
      // Pide a la app traer las OTs nuevas y el plan actualizado (la app sincroniza al recibir foco)
      window.dispatchEvent(new Event('focus'));
    } catch (error) {
      onMessage({ ok: false, text: (error as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const tplCodigos = (p: PmPlan) => p.plantillaIds.map(id => templates.find(t => t.id === id)?.codigo || id).join(', ');
  const columnas: GridColumn<PmPlan>[] = [
    { id: 'codigo', header: 'Plan', value: p => p.codigo, mono: true, width: '90px', canHide: false },
    { id: 'descripcion', header: 'Descripción', value: p => p.descripcion, width: '28%' },
    { id: 'planta', header: 'Planta', value: p => p.plantaNombre, filter: 'select' },
    { id: 'periodicidad', header: 'Periodicidad', value: p => p.periodicidad, filter: 'select' },
    { id: 'proxima', header: 'Próxima fecha', value: p => p.proximaFecha, render: p => <span className="tabular-nums">{p.proximaFecha}</span> },
    { id: 'responsable', header: 'Responsable', value: p => p.responsable || 'Sin asignar', render: p => p.responsable || <span className="text-warn">Sin asignar</span> },
    { id: 'plantillas', header: 'Plantillas', value: tplCodigos, render: p => <span className="font-mono text-xs">{tplCodigos(p)}</span> },
    { id: 'estado', header: 'Estado', value: p => (p.activo ? 'Activo' : 'Inactivo'), filter: 'select', render: p => <Badge tono={p.activo ? 'ok' : 'neutral'} punto>{p.activo ? 'Activo' : 'Inactivo'}</Badge> },
  ];
  const acciones: GridColumn<PmPlan> = {
    id: 'acciones', header: 'Acciones', value: () => '', filter: false, sortable: false, canHide: false, width: '100px',
    render: p => <Button size="sm" variant="ghost" onClick={e => { e.stopPropagation(); setEditing({ ...p }); }}>Editar</Button>,
  };

  return (
    <div className="space-y-6">
      {canEdit && (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary" icon={<Plus />} onClick={() => setEditing(emptyPlan())}>Nuevo plan</Button>
          <Button icon={<Play />} onClick={generate} disabled={busy}>{busy ? 'Generando…' : 'Generar OTs ahora'}</Button>
          <span className="text-sm text-ink-muted">El servidor también genera las OTs automáticamente una vez al día.</span>
        </div>
      )}

      {editing && (
        <section aria-labelledby="plan-edit" className={`${card} space-y-5 p-5`}>
          <div className="flex items-center justify-between">
            <h2 id="plan-edit" className="text-base font-semibold text-ink">{plans.some(p => p.id === editing.id) ? `Editar plan ${editing.codigo}` : 'Nuevo plan preventivo'}</h2>
            <Button variant="ghost" size="sm" icon={<X />} onClick={() => setEditing(null)}>Cerrar</Button>
          </div>
          <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block"><span className={etiqueta}>N° de plan</span>
              <input className={input} value={editing.codigo} onChange={e => setEditing({ ...editing, codigo: e.target.value })} /></label>
            <label className="block sm:col-span-2"><span className={etiqueta}>Descripción</span>
              <input className={input} value={editing.descripcion} onChange={e => setEditing({ ...editing, descripcion: e.target.value })} /></label>
            <label className="block"><span className={etiqueta}>Planta</span>
              <select className={selectClass} value={editing.plantaId} onChange={e => {
                const pl = plantas.find(p => p.id === e.target.value);
                setEditing({ ...editing, plantaId: e.target.value, plantaNombre: pl?.name || '', activoId: undefined });
              }}>
                <option value="">Seleccionar…</option>
                {plantas.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select></label>
            <label className="block sm:col-span-2"><span className={etiqueta}>Activo (opcional)</span>
              <select className={selectClass} value={editing.activoId || ''} onChange={e => setEditing({ ...editing, activoId: e.target.value || undefined })}>
                <option value="">Toda la planta</option>
                {assets.filter(a => a.plantaId === editing.plantaId && a.activo).map(a => <option key={a.id} value={a.id}>{assetPath(assets, a.id)}</option>)}
              </select></label>
            <label className="block"><span className={etiqueta}>Periodicidad</span>
              <select className={selectClass} value={editing.periodicidad} onChange={e => setEditing({ ...editing, periodicidad: e.target.value as Periodicidad })}>
                {Object.keys(PERIODICIDADES).map(p => <option key={p}>{p}</option>)}
              </select></label>
            <label className="block"><span className={etiqueta}>Próxima fecha</span>
              <input type="date" className={input} value={editing.proximaFecha} onChange={e => setEditing({ ...editing, proximaFecha: e.target.value })} /></label>
            <label className="block"><span className={etiqueta}>Generar con anticipación (días)</span>
              <input type="number" min={0} className={input} value={editing.anticipacionDias} onChange={e => setEditing({ ...editing, anticipacionDias: Number(e.target.value) })} /></label>
            <label className="block"><span className={etiqueta}>Margen del contrato (días tras la fecha objetivo)</span>
              <input type="number" min={0} max={365} className={input} placeholder={`Por defecto ${TOLERANCIA_POR_DEFECTO[editing.periodicidad] ?? 7}`}
                value={editing.toleranciaDias ?? ''} onChange={e => setEditing({ ...editing, toleranciaDias: e.target.value === '' ? undefined : Number(e.target.value) })} /></label>
            <label className="block"><span className={etiqueta}>Técnico responsable (como en las OTs)</span>
              <input className={input} value={editing.responsable || ''} onChange={e => setEditing({ ...editing, responsable: e.target.value })} /></label>
            <label className="block"><span className={etiqueta}>Supervisor</span>
              <input className={input} value={editing.supervisor || ''} onChange={e => setEditing({ ...editing, supervisor: e.target.value })} /></label>
            <label className="block"><span className={etiqueta}>HH estimadas</span>
              <input type="number" min={0} step={0.5} className={input} value={editing.hhEstimadas} onChange={e => setEditing({ ...editing, hhEstimadas: Number(e.target.value) })} /></label>
          </div>
          <fieldset>
            <legend className={etiqueta}>Plantillas de checklist</legend>
            <div className="flex flex-wrap gap-2">
              {templates.filter(t => t.activo).map(t => (
                <label key={t.id} className="flex min-h-10 items-center gap-2 rounded-[var(--radius-control)] border border-line bg-surface-raised px-3 text-sm text-ink">
                  <input type="checkbox" className="h-4 w-4" checked={editing.plantillaIds.includes(t.id)} onChange={e => setEditing({
                    ...editing, plantillaIds: e.target.checked ? [...editing.plantillaIds, t.id] : editing.plantillaIds.filter(x => x !== t.id),
                  })} />
                  <span className="font-mono text-xs">{t.codigo}</span> <span className="text-ink-muted">{t.nombre}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-wrap gap-6 text-sm text-ink">
            <label className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4" checked={editing.requiereAST} onChange={e => setEditing({ ...editing, requiereAST: e.target.checked })} /> Requiere AST</label>
            <label className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4" checked={editing.activo} onChange={e => setEditing({ ...editing, activo: e.target.checked })} /> Plan activo</label>
          </div>
          <div className="flex gap-2 border-t border-line pt-4">
            <Button variant="primary" icon={<Save />} onClick={save}>Guardar plan</Button>
            <Button variant="ghost" onClick={() => setEditing(null)}>Cancelar</Button>
          </div>
        </section>
      )}

      <DataGrid
        rows={plans}
        columns={canEdit ? [...columnas, acciones] : columnas}
        rowKey={p => p.id}
        caption="Planes preventivos"
        vacio="No hay planes preventivos."
        minWidth="960px"
      />
    </div>
  );
}

// ---------------- Plantillas ----------------

function TemplatesTab({ templates, canEdit, onSave, onMessage }: {
  templates: ChecklistTemplate[]; canEdit: boolean; onSave: (t: ChecklistTemplate[]) => void; onMessage: (m: { ok: boolean; text: string }) => void;
}) {
  const [editing, setEditing] = useState<ChecklistTemplate | null>(null);

  const save = () => {
    if (!editing) return;
    const errors = validateTemplate(editing);
    if (errors.length) return onMessage({ ok: false, text: errors.join(' ') });
    const prev = templates.find(t => t.id === editing.id);
    // Cada cambio de una plantilla existente crea una nueva versión (las OTs ya generadas conservan la suya)
    const next = prev ? { ...editing, version: prev.version + (JSON.stringify(prev.items) === JSON.stringify(editing.items) ? 0 : 1) } : editing;
    onSave(prev ? templates.map(t => (t.id === next.id ? next : t)) : [...templates, next]);
    setEditing(null);
    onMessage({ ok: true, text: `Plantilla ${next.codigo} guardada (versión ${next.version}).` });
  };

  const setItem = (i: number, patch: Partial<ChecklistTemplateItem>) =>
    editing && setEditing({ ...editing, items: editing.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) });

  return (
    <div className="space-y-6">
      {canEdit && (
        <Button variant="primary" icon={<Plus />} onClick={() => setEditing({ id: `TPL-${Date.now()}`, codigo: '', nombre: '', version: 1, activo: true, items: [{ id: '1', texto: '', tipo: 'ok_nok' }] })}>
          Nueva plantilla
        </Button>
      )}

      {editing && (
        <section aria-labelledby="tpl-edit" className={`${card} space-y-4 p-5`}>
          <div className="flex items-center justify-between">
            <h2 id="tpl-edit" className="text-base font-semibold text-ink">Plantilla de checklist</h2>
            <Button variant="ghost" size="sm" icon={<X />} onClick={() => setEditing(null)}>Cerrar</Button>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="block"><span className={etiqueta}>Código</span>
              <input className={input} placeholder="p. ej. BLUETREE_2.08_INV_A1" value={editing.codigo} onChange={e => setEditing({ ...editing, codigo: e.target.value })} /></label>
            <label className="block"><span className={etiqueta}>Nombre</span>
              <input className={input} value={editing.nombre} onChange={e => setEditing({ ...editing, nombre: e.target.value })} /></label>
          </div>
          <div className="space-y-2">
            <div className={etiqueta}>Preguntas</div>
            {editing.items.map((it, i) => (
              <div key={it.id} className="grid grid-cols-12 items-center gap-2">
                <input aria-label={`Pregunta ${i + 1}`} className={input + ' col-span-12 md:col-span-5'} placeholder={`Pregunta ${i + 1}`} value={it.texto} onChange={e => setItem(i, { texto: e.target.value })} />
                <select aria-label="Tipo de respuesta" className={selectClass + ' col-span-6 md:col-span-2'} value={it.tipo} onChange={e => setItem(i, { tipo: e.target.value as ChecklistTemplateItem['tipo'] })}>
                  <option value="ok_nok">OK / No OK</option><option value="numero">Número</option><option value="texto">Texto</option>
                </select>
                {it.tipo === 'numero' ? (
                  <>
                    <input aria-label="Unidad" className={input + ' col-span-2 md:col-span-1'} placeholder="Unidad" value={it.unidad || ''} onChange={e => setItem(i, { unidad: e.target.value })} />
                    <input aria-label="Mínimo" className={input + ' col-span-2 md:col-span-1'} type="number" placeholder="Mín" value={it.min ?? ''} onChange={e => setItem(i, { min: e.target.value === '' ? undefined : Number(e.target.value) })} />
                    <input aria-label="Máximo" className={input + ' col-span-2 md:col-span-1'} type="number" placeholder="Máx" value={it.max ?? ''} onChange={e => setItem(i, { max: e.target.value === '' ? undefined : Number(e.target.value) })} />
                  </>
                ) : <span className="hidden md:col-span-3 md:block" />}
                <label className="col-span-4 flex items-center gap-2 text-sm text-ink md:col-span-1"><input type="checkbox" className="h-4 w-4" checked={Boolean(it.requiereFoto)} onChange={e => setItem(i, { requiereFoto: e.target.checked })} /> Foto</label>
                <button type="button" aria-label={`Quitar pregunta ${i + 1}`} className="col-span-2 inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] text-ink-muted hover:bg-danger/10 hover:text-danger md:col-span-1" onClick={() => setEditing({ ...editing, items: editing.items.filter((_, j) => j !== i) })}><X className="h-4 w-4" aria-hidden="true" /></button>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 border-t border-line pt-4">
            <Button variant="primary" icon={<Save />} onClick={save}>Guardar plantilla</Button>
            <Button icon={<Plus />} onClick={() => setEditing({ ...editing, items: [...editing.items, { id: String(Math.max(0, ...editing.items.map(x => Number(x.id) || 0)) + 1), texto: '', tipo: 'ok_nok' }] })}>
              Agregar pregunta
            </Button>
          </div>
        </section>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        {templates.map(t => (
          <section key={t.id} className={`${card} p-5`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-ink">{t.nombre}</h2>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-ink-muted">
                  <span className="font-mono">{t.codigo}</span><span>Versión {t.version}</span><span>{t.items.length} preguntas</span>
                </div>
              </div>
              {canEdit && <Button size="sm" variant="ghost" onClick={() => setEditing(JSON.parse(JSON.stringify(t)))}>Editar</Button>}
            </div>
            <ol className="mt-4 list-inside list-decimal space-y-1.5 text-sm text-ink">
              {t.items.map(it => (
                <li key={it.id}>
                  {it.texto}
                  <span className="ml-1 text-xs text-ink-muted">
                    ({it.tipo === 'ok_nok' ? 'OK / No OK' : it.tipo === 'numero' ? `número${it.unidad ? ' ' + it.unidad : ''}${it.min !== undefined || it.max !== undefined ? ` [${it.min ?? '–'}…${it.max ?? '–'}]` : ''}` : 'texto'}{it.requiereFoto ? ', foto' : ''})
                  </span>
                </li>
              ))}
            </ol>
          </section>
        ))}
        {templates.length === 0 && <p className="text-sm text-ink-muted">No hay plantillas.</p>}
      </div>
    </div>
  );
}

// ---------------- Códigos ----------------

function CodesTab({ codes }: { codes: CmmsCodes }) {
  const groups: { title: string; list: { codigo: string; descripcion: string }[] }[] = [
    { title: 'Motivos de espera', list: codes.espera },
    { title: 'Falla — problema', list: codes.fallaProblema },
    { title: 'Falla — causa', list: codes.fallaCausa },
    { title: 'Falla — acción', list: codes.fallaAccion },
  ];
  return (
    <div className="grid gap-6 md:grid-cols-2">
      {groups.map(g => (
        <section key={g.title} className={`${card} p-5`}>
          <h2 className="mb-3 text-base font-semibold text-ink">{g.title}</h2>
          <dl>
            {g.list.map(c => (
              <div key={c.codigo} className="flex gap-4 border-b border-line py-2 text-sm last:border-0">
                <dt className="w-32 shrink-0 font-mono text-xs leading-5 text-ink">{c.codigo}</dt>
                <dd className="text-ink-muted">{c.descripcion}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
