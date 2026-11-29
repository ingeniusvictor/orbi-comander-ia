import React, { useState, useEffect } from "react";
import { confirmar } from '../../../components/Dialogo';
import {
  Search,
  X,
  PlusCircle,
  Navigation,
  Radio,
  Check,
  Edit2,
  MapPin,
  Clock,
  Wrench,
  ChevronRight,
  Building2,
  Truck,
  RotateCcw,
  CheckCircle2,
  Info,
  Layers
} from "lucide-react";

import PageHeader from "../../../components/ui/PageHeader";
import Button from "../../../components/ui/Button";
import Tabs, { panelId, tabId } from "../../../components/ui/Tabs";
import { Badge, type Tono } from "../../../components/ui/StatusBadge";
import { FormSection, Field, inputClass, selectClass } from "../../../components/ui/FormSection";
import { notify } from "../../../components/Toaster";

import { 
  Vehiculo, 
  MantenimientoVehiculo, 
  loadFleetMasterVehicles, 
  INITIAL_VEHICLE_MAINTENANCE, 
  getVehicleDocumentsAlerts 
} from "../utils/fleet";

import { getActiveRole } from "../../../data/db";

export default function OrbiFleetStandaloneShell({ userRole: propUserRole }: { userRole?: string } = {}) {
  const activeRole = propUserRole || getActiveRole();
  const todayISO = new Date().toISOString().split('T')[0];

  // Vehicles initialized via idempotent master database loader
  const [vehicles, setVehicles] = useState<Vehiculo[]>(() => {
    return loadFleetMasterVehicles();
  });

  const [maintenances, setMaintenances] = useState<MantenimientoVehiculo[]>(() => {
    try {
      const stored = localStorage.getItem("orbi_fleet_standalone_maintenances");
      if (stored) {
        return JSON.parse(stored);
      }
    } catch (e) {
      console.error("Failed to read standalone maintenances:", e);
    }
    return INITIAL_VEHICLE_MAINTENANCE;
  });

  // Search & Filter states
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [providerFilter, setProviderFilter] = useState<string>("All");
  const [zoneFilter, setZoneFilter] = useState<string>("All");
  const [qualityFilter, setQualityFilter] = useState<string>("All");
  const [devOnlyFilter, setDevOnlyFilter] = useState<boolean>(false);

  // Forms states
  const [isAddingVehicle, setIsAddingVehicle] = useState(false);
  const [newVehicle, setNewVehicle] = useState<Partial<Vehiculo>>({
    fleet_id: "",
    plate_display: "",
    patente: "",
    brand: "Toyota",
    marca: "Toyota",
    model: "Hilux 4x4",
    modelo: "Hilux 4x4",
    ano: 2024,
    color: "Blanco Minero",
    kilometraje: 0,
    vencimientoPermiso: "2027-03-31",
    vencimientoRevision: "2026-11-15",
    vencimientoSeguro: "2027-03-31",
    zona: "Centro",
    conductor: "",
    asignadoA: ""
  });

  const [isAddingMaint, setIsAddingMaint] = useState(false);
  const [newMaint, setNewMaint] = useState<Partial<MantenimientoVehiculo>>({
    patente: "",
    fecha: new Date().toISOString().split("T")[0],
    tipo: "Preventivo",
    km: 0,
    responsable: "",
    descripcion: ""
  });

  // Ubicación simulada (no hay GPS conectado)
  const [isGpsLinked, setIsGpsLinked] = useState(false);
  const [isGpsConnecting, setIsGpsConnecting] = useState(false);
  const [gpsProvider, setGpsProvider] = useState("Proveedor Enlace Sandbox SIM");
  const [gpsApiResponseLog, setGpsApiResponseLog] = useState<any>(null);

  // Editing mileage inline
  const [editingKmPatente, setEditingKmPatente] = useState<string | null>(null);
  const [editingKmValue, setEditingKmValue] = useState<number>(0);

  // Selected vehicle for detail view
  const [selectedVehicle, setSelectedVehicle] = useState<Vehiculo | null>(null);

  // Detail Modal Tab
  const [detailTab, setDetailTab] = useState<'id' | 'assign' | 'leasing' | 'delivery' | 'maint' | 'docs' | 'gps'>('id');

  // Set default selected vehicle once loaded
  useEffect(() => {
    if (!selectedVehicle && vehicles.length > 0) {
      setSelectedVehicle(vehicles[0]);
    }
  }, [vehicles]);

  // Avisos (componente común de la app)
  const triggerNotification = (text: string, type: "success" | "info" | "error" = "success") => {
    notify(text, type);
  };

  // Persist vehicles to localStorage
  useEffect(() => {
    localStorage.setItem("orbi_fleet_standalone_vehicles", JSON.stringify(vehicles));
  }, [vehicles]);

  useEffect(() => {
    localStorage.setItem("orbi_fleet_standalone_maintenances", JSON.stringify(maintenances));
  }, [maintenances]);

  // GPS Simulation Trigger (SANDBOX strictly)
  const handleToggleGps = async () => {
    setIsGpsConnecting(true);
    setGpsApiResponseLog(null);
    
    const nextLinkedState = !isGpsLinked;

    setTimeout(() => {
      try {
        if (nextLinkedState) {
          setIsGpsLinked(true);
          setGpsApiResponseLog({
            success: true,
            message: "Simulación activada: se muestran posiciones de ejemplo para cada camioneta."
          });
          triggerNotification("Ubicación simulada activada.", "success");

          setVehicles(prev => prev.map(v => {
            let lat = -33.45;
            let lng = -70.66;
            let speed = 35 + Math.floor(Math.random() * 45);
            let heading = "Norte";
            let locationDesc = "Ruta 5 Sur - Tránsito Terreno";

            if (v.zona === "Norte") {
              lat = -23.65 + (Math.random() * 2);
              lng = -70.40 - (Math.random() * 1);
              locationDesc = "Ruta 5 Norte - Tramo Copiapó/Calama";
              heading = "Norte";
            } else if (v.zona === "Centro" || v.zona === "Centro (Lavado)") {
              lat = -33.04 + (Math.random() * 1);
              lng = -71.37 - (Math.random() * 0.5);
              locationDesc = "Zona Central - Acceso Planta Solar";
              heading = "Este";
            } else {
              lat = -36.62 - (Math.random() * 1);
              lng = -72.11 - (Math.random() * 0.5);
              locationDesc = "Zona Sur - Tramo Parral/Chillán";
              heading = "Sur";
            }

            return {
              ...v,
              gpsConnected: true,
              gpsProvider: gpsProvider,
              latitude: lat,
              longitude: lng,
              speedKmh: speed,
              heading: heading,
              lastLocationName: locationDesc
            };
          }));
        } else {
          setIsGpsLinked(false);
          setGpsApiResponseLog({
            success: true,
            message: "Simulación apagada."
          });
          triggerNotification("Ubicación simulada apagada.", "info");

          setVehicles(prev => prev.map(v => ({
            ...v,
            gpsConnected: false,
            speedKmh: 0,
            heading: "N/A",
            lastLocationName: "Sin ubicación"
          })));
        }
      } catch (err: any) {
        setGpsApiResponseLog({
          success: false,
          message: `No se pudo activar la simulación: ${err.message}`
        });
        setIsGpsLinked(false);
      } finally {
        setIsGpsConnecting(false);
      }
    }, 1000);
  };

  // Restore factory canonical master database
  const handleResetToFactory = async () => {
    if (await confirmar({ titulo: '¿Restablecer la flota?', mensaje: 'Vuelven las 28 camionetas originales y se pierden los cambios hechos en este equipo.', accion: 'Restablecer', peligro: true })) {
      localStorage.removeItem("orbi_fleet_standalone_vehicles");
      const masterList = loadFleetMasterVehicles();
      setVehicles(masterList);
      setMaintenances(INITIAL_VEHICLE_MAINTENANCE);
      setIsGpsLinked(false);
      setGpsApiResponseLog(null);
      setSelectedVehicle(masterList[0] || null);
      triggerNotification("Flota restablecida (28 camionetas).", "info");
    }
  };

  // Filter logic matching canonical specs
  const filteredVehicles = vehicles.filter(v => {
    const q = searchQuery.toLowerCase().trim();
    const plateDisp = (v.plate_display || v.patente || "").toLowerCase();
    const plateNorm = (v.plate || v.patente || "").toLowerCase().replace(/-/g, "");
    const brandStr = (v.brand || v.marca || "").toLowerCase();
    const modelStr = (v.model || v.modelo || "").toLowerCase();
    const assigneeStr = (v.assignment?.assignee || v.asignadoA || v.conductor || "").toLowerCase();
    const fleetIdStr = (v.fleet_id || "").toLowerCase();
    const companyStr = (v.leasing?.company || "").toLowerCase();

    const matchesSearch = 
      !q ||
      plateDisp.includes(q) ||
      plateNorm.includes(q) ||
      brandStr.includes(q) ||
      modelStr.includes(q) ||
      assigneeStr.includes(q) ||
      fleetIdStr.includes(q) ||
      companyStr.includes(q);
    
    // Status Filter
    const currentStatus = v.assignment?.status || v.estado || "Asignado";
    const matchesStatus = statusFilter === "All" || currentStatus === statusFilter;

    // Provider Filter
    const currentProvider = v.leasing?.company || "Econorent";
    const matchesProvider = providerFilter === "All" || currentProvider === providerFilter;

    // Zone Filter
    const currentZone = v.assignment?.zone || v.zona || "Centro";
    const matchesZone = zoneFilter === "All" || currentZone === zoneFilter;

    // Quality Filter
    const currentQuality = v.data_quality || "Enriquecida";
    const matchesQuality = qualityFilter === "All" || currentQuality === qualityFilter;

    // Return required toggle
    const requiresReturn = v.replacement?.return_required === true;
    const matchesDev = !devOnlyFilter || requiresReturn;

    return matchesSearch && matchesStatus && matchesProvider && matchesZone && matchesQuality && matchesDev;
  });

  // Global fleet metrics calculations
  const totalVehicles = vehicles.length;
  const assignedCount = vehicles.filter(v => (v.assignment?.status || v.estado) === "Asignado").length;
  const pendingDeliveryCount = vehicles.filter(v => (v.assignment?.status || v.estado) === "Pendiente entrega").length;
  const pendingPlateCount = vehicles.filter(v => (v.assignment?.status || v.estado) === "Pendiente patente").length;
  const returnRequiredCount = vehicles.filter(v => v.replacement?.return_required === true).length;
  
  const econorentCount = vehicles.filter(v => (v.leasing?.company) === "Econorent").length;
  const gamaCount = vehicles.filter(v => (v.leasing?.company) === "Gama Leasing").length;

  const enrichedCount = vehicles.filter(v => (v.data_quality || "Enriquecida") === "Enriquecida").length;
  const criticalDocsCount = vehicles.filter(v => getVehicleDocumentsAlerts(v).alerts.length > 0).length;
  const activeGpsCount = isGpsLinked ? vehicles.filter(v => v.gpsConnected).length : 0;
  const totalMileage = vehicles.reduce((acc, v) => acc + (v.odometer_km_last_known || v.kilometraje || 0), 0);

  // Active vehicle state resolution for detail view
  const activeSelectedVehicle = selectedVehicle 
    ? (vehicles.find(v => (v.fleet_id && v.fleet_id === selectedVehicle.fleet_id) || v.patente === selectedVehicle.patente) || selectedVehicle) 
    : null;

  const handleGuardarVehiculo = () => {
    const dispPlate = newVehicle.plate_display || newVehicle.patente || "PENDIENTE";
    const normPlate = dispPlate.replace(/-/g, "").toUpperCase();
    const fid = newVehicle.fleet_id || `FLEET-CH-${String(vehicles.length + 1).padStart(3, '0')}`;

    const freshV: Vehiculo = {
      fleet_id: fid,
      portfolio: "Chile O&M",
      patente: dispPlate,
      plate: normPlate === "PENDIENTE" ? null : normPlate,
      plate_display: dispPlate,
      brand: newVehicle.brand || "Toyota",
      marca: newVehicle.brand || "Toyota",
      model: newVehicle.model || "Hilux 4x4",
      modelo: newVehicle.model || "Hilux 4x4",
      vehicle_type: "Pick-Up 4x4",
      drive: "4x4",
      fuel: "Diésel",
      conductor: newVehicle.conductor || "Sin asignar",
      asignadoA: newVehicle.conductor || "Sin asignar",
      personalAsociado: [newVehicle.conductor || "Técnico O&M"],
      zona: newVehicle.zona || "Centro",
      estado: newVehicle.estado || "Asignado",
      kilometraje: newVehicle.kilometraje || 0,
      odometer_km_last_known: newVehicle.kilometraje || 0,
      odometer_date: todayISO,
      assignment: {
        assignee: newVehicle.conductor || "Sin asignar",
        zone: newVehicle.zona || "Centro",
        base_city: newVehicle.zona === "Norte" ? "Copiapó" : newVehicle.zona === "Sur" ? "Chillán" : "Santiago",
        status: (newVehicle.estado as any) || "Asignado"
      },
      leasing: {
        company: (newVehicle.leasing?.company as any) || "Econorent",
        contract_reference: `CTR-${Math.floor(Math.random()*9000)+1000}`,
        start_date: "2025-01-01",
        end_date: "2028-01-01",
        term_months: 36,
        monthly_uf: 24.5,
        contract_status: "Vigente"
      },
      delivery: {
        date: todayISO,
        status: newVehicle.estado === "Pendiente entrega" ? "Pendiente" : "Entregado"
      },
      replacement: {
        previous_provider: null,
        previous_plate: null,
        return_required: false
      },
      documentsMaster: {
        soap_expiry: "2027-03-31",
        technical_inspection_expiry: "2026-11-15",
        circulation_permit_expiry: "2027-03-31",
        status: "OK"
      },
      checklistMaster: {
        last_date: todayISO,
        status: "Aprobado",
        compliance_pct: 100
      },
      gpsMaster: {
        mode: "sandbox",
        real_gps_enabled: false,
        provider: "Enlace Sandbox SIM"
      },
      incidentsMaster: {
        open_count: 0,
        notes: []
      },
      data_quality: "Enriquecida",
      vencimientoPermiso: "2027-03-31",
      vencimientoRevision: "2026-11-15",
      vencimientoSeguro: "2027-03-31"
    };

    setVehicles(prev => [freshV, ...prev]);
    setIsAddingVehicle(false);
    triggerNotification(`Camioneta ${freshV.fleet_id} (${freshV.plate_display}) registrada.`, "success");
  };

  const handleGuardarMantencion = () => {
    if (!newMaint.patente) {
      notify("Seleccione una camioneta.", "error");
      return;
    }
    const freshM: MantenimientoVehiculo = {
      id: `maint-${Date.now()}`,
      patente: newMaint.patente,
      fecha: newMaint.fecha || new Date().toISOString().split("T")[0],
      tipo: newMaint.tipo as any,
      km: newMaint.km || 0,
      responsable: newMaint.responsable || "Taller Mecánico",
      descripcion: newMaint.descripcion || "Mantenimiento preventivo general"
    };

    setMaintenances(prev => [freshM, ...prev]);

    // Actualiza el kilometraje del vehículo
    setVehicles(prev => prev.map(v => {
      if ((v.plate_display || v.patente) === freshM.patente) {
        return {
          ...v,
          kilometraje: Math.max(v.kilometraje || 0, freshM.km),
          odometer_km_last_known: Math.max(v.odometer_km_last_known || 0, freshM.km),
          odometer_date: freshM.fecha
        };
      }
      return v;
    }));

    setIsAddingMaint(false);
    triggerNotification(`Mantención registrada para la camioneta ${freshM.patente}.`, "success");
    setNewMaint({ patente: "", fecha: new Date().toISOString().split("T")[0], tipo: "Preventivo", km: 0, responsable: "", descripcion: "" });
  };

  const guardarKm = (v: Vehiculo) => {
    setVehicles(prev => prev.map(item => {
      if ((item.fleet_id || item.patente) === (v.fleet_id || v.patente)) {
        return {
          ...item,
          kilometraje: editingKmValue,
          odometer_km_last_known: editingKmValue
        };
      }
      return item;
    }));
    setEditingKmPatente(null);
    triggerNotification(`Kilometraje de ${v.fleet_id} actualizado.`, "success");
  };

  const estadoDe = (v: Vehiculo) => v.assignment?.status || v.estado || "Asignado";
  const tonoAsignacion = (estado: string): Tono =>
    estado === "Asignado" ? "ok" : estado === "Pendiente entrega" ? "warn" : estado === "Pendiente patente" ? "info" : "neutral";

  const chip = (activo: boolean) =>
    `min-h-9 rounded-full border px-3 text-xs font-medium transition-colors ${
      activo ? "border-accent bg-accent/10 text-ink" : "border-line bg-surface text-ink-muted hover:text-ink"
    }`;

  const TABS_FICHA: { id: typeof detailTab; label: string }[] = [
    { id: 'id', label: 'Vehículo' },
    { id: 'assign', label: 'Asignación' },
    { id: 'leasing', label: 'Leasing' },
    { id: 'delivery', label: 'Entrega' },
    { id: 'maint', label: 'Odómetro' },
    { id: 'docs', label: 'Documentos' },
    { id: 'gps', label: 'Ubicación' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        titulo="Flota y Logística"
        migas={['Inicio', 'Flota y Logística']}
        registros={filteredVehicles.length}
        acciones={
          <>
            <Button variant="primary" icon={<PlusCircle />} onClick={() => setIsAddingVehicle(!isAddingVehicle)}>
              {isAddingVehicle ? "Cerrar formulario" : "Registrar camioneta"}
            </Button>
            <Button variant="secondary" icon={<Wrench />} onClick={() => setIsAddingMaint(!isAddingMaint)}>
              {isAddingMaint ? "Cerrar mantención" : "Registrar mantención"}
            </Button>
            <Button variant="ghost" icon={<RotateCcw />} onClick={handleResetToFactory}>
              Restablecer flota
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-muted">
          Camionetas de O&M: proveedores de leasing, entregas, reemplazos, odómetro, checklist y documentos al día.
        </p>
      </PageHeader>

      {/* Indicadores */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
        <div className="space-y-1 rounded-[var(--radius-card)] border border-line bg-surface p-4">
          <div className="flex items-center justify-between text-sm text-ink-muted">
            <span>Total de camionetas</span>
            <Layers aria-hidden="true" className="h-4 w-4" />
          </div>
          <div className="text-2xl font-semibold tabular-nums text-ink">{totalVehicles}</div>
        </div>

        <div className="space-y-1 rounded-[var(--radius-card)] border border-line bg-surface p-4">
          <div className="flex items-center justify-between text-sm text-ink-muted">
            <span>Asignadas</span>
            <CheckCircle2 aria-hidden="true" className="h-4 w-4 text-ok" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold tabular-nums text-ok">{assignedCount}</span>
            <span className="text-xs text-ink-muted tabular-nums">
              {totalVehicles > 0 ? ((assignedCount / totalVehicles) * 100).toFixed(0) : 0}%
            </span>
          </div>
        </div>

        <div className="space-y-1 rounded-[var(--radius-card)] border border-line bg-surface p-4">
          <div className="flex items-center justify-between text-sm text-ink-muted">
            <span>Pendientes</span>
            <Clock aria-hidden="true" className="h-4 w-4 text-warn" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold tabular-nums text-warn">{pendingDeliveryCount + pendingPlateCount}</span>
            <span className="text-xs text-ink-muted">{pendingDeliveryCount} entrega · {pendingPlateCount} patente</span>
          </div>
        </div>

        <div className="space-y-1 rounded-[var(--radius-card)] border border-line bg-surface p-4">
          <div className="flex items-center justify-between text-sm text-ink-muted">
            <span>Proveedores de leasing</span>
            <Building2 aria-hidden="true" className="h-4 w-4 text-info" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold tabular-nums text-ink">2</span>
            <span className="text-xs text-ink-muted">{econorentCount} Econorent · {gamaCount} Gama</span>
          </div>
        </div>

        <div className="col-span-2 space-y-1 rounded-[var(--radius-card)] border border-line bg-surface p-4 md:col-span-1">
          <div className="flex items-center justify-between text-sm text-ink-muted">
            <span>Por devolver</span>
            <RotateCcw aria-hidden="true" className="h-4 w-4 text-warn" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold tabular-nums text-ink">{returnRequiredCount}</span>
            <span className="text-xs text-ink-muted">por reemplazo</span>
          </div>
        </div>
      </div>

      {/* Registrar camioneta */}
      {isAddingVehicle && (
        <FormSection
          titulo="Registrar camioneta"
          columnas={4}
          acciones={
            <>
              <Button variant="secondary" size="sm" onClick={() => setIsAddingVehicle(false)}>Cancelar</Button>
              <Button variant="primary" size="sm" icon={<Check />} onClick={handleGuardarVehiculo}>Guardar camioneta</Button>
            </>
          }
        >
          <Field label="ID de flota (p. ej. FLEET-CH-029)">
            {(id) => (
              <input
                id={id}
                type="text"
                placeholder="FLEET-CH-029"
                value={newVehicle.fleet_id}
                onChange={(e) => setNewVehicle(prev => ({...prev, fleet_id: e.target.value.toUpperCase()}))}
                className={`${inputClass} font-mono`}
              />
            )}
          </Field>
          <Field label="Patente (p. ej. VVBP-62)">
            {(id) => (
              <input
                id={id}
                type="text"
                placeholder="VVBP-62 o PENDIENTE"
                value={newVehicle.plate_display}
                onChange={(e) => setNewVehicle(prev => ({...prev, plate_display: e.target.value.toUpperCase(), patente: e.target.value.toUpperCase()}))}
                className={`${inputClass} font-mono`}
              />
            )}
          </Field>
          <Field label="Marca y modelo">
            {(id) => (
              <input
                id={id}
                type="text"
                placeholder="Ej. Toyota Hilux 4x4"
                value={newVehicle.brand}
                onChange={(e) => setNewVehicle(prev => ({...prev, brand: e.target.value, marca: e.target.value}))}
                className={inputClass}
              />
            )}
          </Field>
          <Field label="Proveedor de leasing">
            {(id) => (
              <select
                id={id}
                value={newVehicle.leasing?.company || "Econorent"}
                onChange={(e) => setNewVehicle(prev => ({...prev, leasing: { ...prev.leasing, company: e.target.value as any, contract_reference: null, start_date: null, end_date: null, term_months: 36, monthly_uf: 24.5, contract_status: "Vigente" }}))}
                className={selectClass}
              >
                <option value="Econorent">Econorent</option>
                <option value="Gama Leasing">Gama Leasing</option>
              </select>
            )}
          </Field>
          <Field label="Conductor o asignado a">
            {(id) => (
              <input
                id={id}
                type="text"
                placeholder="Ej. Víctor León"
                value={newVehicle.conductor}
                onChange={(e) => setNewVehicle(prev => ({...prev, conductor: e.target.value, asignadoA: e.target.value}))}
                className={inputClass}
              />
            )}
          </Field>
          <Field label="Zona">
            {(id) => (
              <select
                id={id}
                value={newVehicle.zona}
                onChange={(e) => setNewVehicle(prev => ({...prev, zona: e.target.value as any}))}
                className={selectClass}
              >
                <option value="Sur">Sur</option>
                <option value="Centro">Centro</option>
                <option value="Norte">Norte</option>
                <option value="Centro (Lavado)">Centro (Lavado)</option>
              </select>
            )}
          </Field>
          <Field label="Estado de asignación">
            {(id) => (
              <select
                id={id}
                value={newVehicle.estado}
                onChange={(e) => setNewVehicle(prev => ({...prev, estado: e.target.value as any}))}
                className={selectClass}
              >
                <option value="Asignado">Asignado</option>
                <option value="Pendiente entrega">Pendiente entrega</option>
                <option value="Pendiente patente">Pendiente patente</option>
              </select>
            )}
          </Field>
          <Field label="Kilometraje inicial">
            {(id) => (
              <input
                id={id}
                type="number"
                value={newVehicle.kilometraje}
                onChange={(e) => setNewVehicle(prev => ({...prev, kilometraje: Number(e.target.value), odometer_km_last_known: Number(e.target.value)}))}
                className={inputClass}
              />
            )}
          </Field>
        </FormSection>
      )}

      {/* Registrar mantención */}
      {isAddingMaint && (
        <FormSection
          titulo="Registrar mantención en taller"
          columnas={4}
          acciones={
            <>
              <Button variant="secondary" size="sm" onClick={() => setIsAddingMaint(false)}>Cancelar</Button>
              <Button variant="primary" size="sm" icon={<Check />} onClick={handleGuardarMantencion}>Guardar mantención</Button>
            </>
          }
        >
          <Field label="Camioneta">
            {(id) => (
              <select
                id={id}
                value={newMaint.patente}
                onChange={(e) => setNewMaint(prev => ({...prev, patente: e.target.value}))}
                className={selectClass}
              >
                <option value="">Seleccione camioneta…</option>
                {vehicles.map(v => (
                  <option key={v.fleet_id || v.patente} value={v.plate_display || v.patente}>
                    {v.fleet_id} — {v.plate_display || v.patente} ({v.brand || v.marca})
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Fecha en taller">
            {(id) => (
              <input
                id={id}
                type="date"
                value={newMaint.fecha}
                onChange={(e) => setNewMaint(prev => ({...prev, fecha: e.target.value}))}
                className={inputClass}
              />
            )}
          </Field>
          <Field label="Tipo de servicio">
            {(id) => (
              <select
                id={id}
                value={newMaint.tipo}
                onChange={(e) => setNewMaint(prev => ({...prev, tipo: e.target.value as any}))}
                className={selectClass}
              >
                <option value="Preventivo">Preventivo (mantención de pauta)</option>
                <option value="Correctivo">Correctivo (reparación de falla)</option>
                <option value="Cambio de Aceite">Cambio de aceite</option>
                <option value="Revisión Técnica">Revisión técnica</option>
                <option value="Frenos/Alineación">Frenos / alineación</option>
              </select>
            )}
          </Field>
          <Field label="Kilometraje en taller">
            {(id) => (
              <input
                id={id}
                type="number"
                value={newMaint.km}
                onChange={(e) => setNewMaint(prev => ({...prev, km: Number(e.target.value)}))}
                className={inputClass}
              />
            )}
          </Field>
          <Field label="Taller o responsable" span={2}>
            {(id) => (
              <input
                id={id}
                type="text"
                placeholder="Ej. Derco Center / Taller Econorent"
                value={newMaint.responsable}
                onChange={(e) => setNewMaint(prev => ({...prev, responsable: e.target.value}))}
                className={inputClass}
              />
            )}
          </Field>
          <Field label="Descripción del trabajo" span={2}>
            {(id) => (
              <input
                id={id}
                type="text"
                placeholder="Mantención de pauta 40.000 km, cambio de filtros y pastillas…"
                value={newMaint.descripcion}
                onChange={(e) => setNewMaint(prev => ({...prev, descripcion: e.target.value}))}
                className={inputClass}
              />
            )}
          </Field>
        </FormSection>
      )}

      {/* Ubicación simulada */}
      <section aria-labelledby="flota-gps-titulo" className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
        <div className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
          <div className="flex items-start gap-3">
            <Navigation aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-ink-muted" />
            <div>
              <h2 id="flota-gps-titulo" className="flex flex-wrap items-center gap-2 text-base font-semibold text-ink">
                Ubicación de la flota
                {isGpsLinked ? (
                  <Badge tono="info" punto>Simulación activa ({vehicles.filter(v => v.gpsConnected).length} camionetas)</Badge>
                ) : (
                  <Badge tono="neutral">Apagada</Badge>
                )}
              </h2>
              <p className="mt-1 text-sm text-ink-muted">
                Ubicación simulada: aún no hay GPS conectado. Al activarla se muestran posiciones de ejemplo para revisar el seguimiento de la flota.
              </p>
              {gpsApiResponseLog && (
                <p className={`mt-2 text-sm ${gpsApiResponseLog.success ? "text-ink" : "text-danger"}`} role="status">
                  {gpsApiResponseLog.message}
                </p>
              )}
            </div>
          </div>
          <Button
            variant={isGpsLinked ? "secondary" : "primary"}
            icon={isGpsLinked ? <X /> : <Radio />}
            onClick={handleToggleGps}
            disabled={isGpsConnecting}
            className="shrink-0"
          >
            {isGpsConnecting ? "Procesando…" : isGpsLinked ? "Apagar simulación" : "Activar simulación"}
          </Button>
        </div>
      </section>

      {/* Búsqueda y filtros */}
      <div className="space-y-4 rounded-[var(--radius-card)] border border-line bg-surface p-4">
        <div className="relative w-full sm:w-96">
          <label htmlFor="flota-buscar" className="sr-only">Buscar camioneta</label>
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
          <input
            id="flota-buscar"
            type="text"
            placeholder="Buscar por ID, patente, modelo, conductor o leasing…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className={`${inputClass} pl-9 pr-10`}
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Limpiar búsqueda"
              onClick={() => setSearchQuery("")}
              className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded text-ink-muted hover:text-ink"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 border-t border-line pt-4 md:grid-cols-2 xl:grid-cols-4">
          <fieldset className="space-y-2">
            <legend className="text-xs font-medium text-ink-muted">Estado de asignación</legend>
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: "All", label: "Todos" },
                { id: "Asignado", label: `Asignado (${assignedCount})` },
                { id: "Pendiente entrega", label: `Pendiente entrega (${pendingDeliveryCount})` },
                { id: "Pendiente patente", label: `Pendiente patente (${pendingPlateCount})` }
              ].map(f => (
                <button key={f.id} type="button" aria-pressed={statusFilter === f.id} onClick={() => setStatusFilter(f.id)} className={chip(statusFilter === f.id)}>
                  {f.label}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="text-xs font-medium text-ink-muted">Proveedor de leasing</legend>
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: "All", label: "Todos" },
                { id: "Econorent", label: `Econorent (${econorentCount})` },
                { id: "Gama Leasing", label: `Gama (${gamaCount})` }
              ].map(f => (
                <button key={f.id} type="button" aria-pressed={providerFilter === f.id} onClick={() => setProviderFilter(f.id)} className={chip(providerFilter === f.id)}>
                  {f.label}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="text-xs font-medium text-ink-muted">Zona</legend>
            <div className="flex flex-wrap gap-1.5">
              {["All", "Sur", "Centro", "Norte", "Centro (Lavado)"].map(z => (
                <button key={z} type="button" aria-pressed={zoneFilter === z} onClick={() => setZoneFilter(z)} className={chip(zoneFilter === z)}>
                  {z === "All" ? "Todas" : z}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="text-xs font-medium text-ink-muted">Alertas</legend>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" aria-pressed={devOnlyFilter} onClick={() => setDevOnlyFilter(!devOnlyFilter)} className={chip(devOnlyFilter)}>
                Por devolver ({returnRequiredCount})
              </button>
            </div>
          </fieldset>
        </div>
      </div>

      {/* Lista y ficha */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          {filteredVehicles.length === 0 ? (
            <div className="rounded-[var(--radius-card)] border border-line bg-surface p-12 text-center text-sm text-ink-muted">
              Ninguna camioneta coincide con la búsqueda y los filtros.
            </div>
          ) : (
            filteredVehicles.map((v) => {
              const isSelected = activeSelectedVehicle?.fleet_id === v.fleet_id || activeSelectedVehicle?.patente === v.patente;
              const docAlerts = getVehicleDocumentsAlerts(v);
              const estado = estadoDe(v);
              const requiresReturn = v.replacement?.return_required === true;
              const editando = editingKmPatente === (v.fleet_id || v.patente);

              return (
                <div
                  key={v.fleet_id || v.patente}
                  onClick={() => setSelectedVehicle(v)}
                  className={`flex cursor-pointer flex-col items-start justify-between gap-4 rounded-[var(--radius-card)] border bg-surface p-4 transition-colors hover:bg-surface-raised sm:flex-row sm:items-center ${
                    isSelected ? "border-accent" : "border-line"
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <Truck aria-hidden="true" className={`mt-0.5 h-5 w-5 shrink-0 ${isSelected ? "text-accent" : "text-ink-muted"}`} />

                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-ink">{v.plate_display || v.patente}</span>
                        <span className="font-mono text-xs text-ink-muted">{v.fleet_id}</span>
                        <Badge tono={tonoAsignacion(estado)} punto>{estado}</Badge>
                        <Badge>{v.leasing?.company || "Econorent"}</Badge>
                        {requiresReturn && <Badge tono="warn">Por devolver</Badge>}
                        {docAlerts.isCritical && <Badge tono="danger">Documentos por vencer</Badge>}
                      </div>

                      <div className="truncate text-sm font-medium text-ink">
                        {v.brand || v.marca} {v.model || v.modelo}
                        <span className="font-normal text-ink-muted"> · {v.vehicle_type || "PickUp 4x4"} ({v.ano || 2024})</span>
                      </div>

                      <div className="grid grid-cols-1 gap-x-4 gap-y-1 text-sm text-ink-muted sm:grid-cols-3">
                        <div className="truncate">
                          Conductor: <span className="text-ink">{v.assignment?.assignee || v.conductor || v.asignadoA || "Sin asignar"}</span>
                        </div>
                        <div>
                          Zona: <span className="text-ink">{v.assignment?.zone || v.zona}</span>
                        </div>
                        <div className="flex items-center gap-1.5" onClick={e => e.stopPropagation()}>
                          {editando ? (
                            <>
                              <label htmlFor={`km-${v.fleet_id || v.patente}`} className="sr-only">Kilometraje</label>
                              <input
                                id={`km-${v.fleet_id || v.patente}`}
                                type="number"
                                value={editingKmValue}
                                onChange={(e) => setEditingKmValue(parseInt(e.target.value) || 0)}
                                className={`${inputClass} w-28`}
                                autoFocus
                              />
                              <Button variant="secondary" size="sm" aria-label="Guardar kilometraje" icon={<Check />} onClick={() => guardarKm(v)} />
                              <Button variant="ghost" size="sm" aria-label="Cancelar" icon={<X />} onClick={() => setEditingKmPatente(null)} />
                            </>
                          ) : (
                            <>
                              <span>Km: <span className="tabular-nums text-ink">{(v.odometer_km_last_known || v.kilometraje || 0).toLocaleString('es-CL')}</span></span>
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={`Actualizar kilometraje de ${v.plate_display || v.patente}`}
                                title="Actualizar kilometraje"
                                icon={<Edit2 />}
                                onClick={() => {
                                  setEditingKmPatente(v.fleet_id || v.patente);
                                  setEditingKmValue(v.odometer_km_last_known || v.kilometraje || 0);
                                }}
                              />
                            </>
                          )}
                        </div>
                      </div>

                      {isGpsLinked && v.gpsConnected && (
                        <div className="flex items-center gap-1.5 text-xs text-ink-muted">
                          <MapPin aria-hidden="true" className="h-3.5 w-3.5 text-info" />
                          <span className="truncate">Ubicación simulada: {v.lastLocationName} ({v.speedKmh} km/h)</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <Button
                    variant="ghost"
                    size="sm"
                    className="self-end sm:self-center"
                    aria-label={`Ver ficha de ${v.plate_display || v.patente}`}
                    onClick={(e) => { e.stopPropagation(); setSelectedVehicle(v); }}
                  >
                    Ver ficha <ChevronRight aria-hidden="true" className="h-4 w-4" />
                  </Button>
                </div>
              );
            })
          )}
        </div>

        {/* Ficha y bitácora de taller */}
        <div className="space-y-6">
          {activeSelectedVehicle ? (
            <section aria-label="Ficha de la camioneta" className="space-y-4 rounded-[var(--radius-card)] border border-line bg-surface p-5">
              <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
                <div className="min-w-0">
                  <span className="font-mono text-xs text-ink-muted">{activeSelectedVehicle.fleet_id}</span>
                  <h3 className="mt-0.5 text-base font-semibold text-ink">
                    {activeSelectedVehicle.brand || activeSelectedVehicle.marca} {activeSelectedVehicle.model || activeSelectedVehicle.modelo}
                  </h3>
                </div>
                <span className="shrink-0 font-mono text-sm font-semibold text-ink">
                  {activeSelectedVehicle.plate_display || activeSelectedVehicle.patente}
                </span>
              </div>

              <Tabs
                tabs={TABS_FICHA}
                value={detailTab}
                onChange={(id) => setDetailTab(id)}
                ariaLabel="Secciones de la ficha"
                idPrefix="flota-ficha"
              />

              <div
                role="tabpanel"
                id={panelId('flota-ficha', detailTab)}
                aria-labelledby={tabId('flota-ficha', detailTab)}
                className="min-h-[220px]"
              >
                {detailTab === 'id' && (
                  <dl className="divide-y divide-line">
                    <Dato label="ID de flota" mono>{activeSelectedVehicle.fleet_id}</Dato>
                    <Dato label="Portafolio">{activeSelectedVehicle.portfolio || "Chile O&M"}</Dato>
                    <Dato label="Patente" mono>{activeSelectedVehicle.plate_display || activeSelectedVehicle.patente}</Dato>
                    <Dato label="Patente sin guion" mono>{activeSelectedVehicle.plate || "Pendiente"}</Dato>
                    <Dato label="Marca y modelo">{activeSelectedVehicle.brand || activeSelectedVehicle.marca} {activeSelectedVehicle.model || activeSelectedVehicle.modelo}</Dato>
                    <Dato label="Tipo y tracción">{activeSelectedVehicle.vehicle_type || "PickUp"} · {activeSelectedVehicle.drive || "4x4"}</Dato>
                    <Dato label="Combustible">{activeSelectedVehicle.fuel || "Diésel"}</Dato>
                    <Dato label="Año y color">{activeSelectedVehicle.ano || 2024} · {activeSelectedVehicle.color || "Blanco"}</Dato>
                    <Dato label="Calidad del dato">{activeSelectedVehicle.data_quality || "Enriquecida"}</Dato>
                  </dl>
                )}

                {detailTab === 'assign' && (
                  <div className="space-y-4">
                    <dl className="divide-y divide-line">
                      <Dato label="Conductor">{activeSelectedVehicle.assignment?.assignee || activeSelectedVehicle.conductor || "Sin asignar"}</Dato>
                      <Dato label="Zona">{activeSelectedVehicle.assignment?.zone || activeSelectedVehicle.zona}</Dato>
                      <Dato label="Ciudad base">{activeSelectedVehicle.assignment?.base_city || "Sin registro"}</Dato>
                      <Dato label="Estado">
                        <Badge tono={tonoAsignacion(estadoDe(activeSelectedVehicle))} punto>{estadoDe(activeSelectedVehicle)}</Badge>
                      </Dato>
                    </dl>
                    <div className="rounded-[var(--radius-control)] border border-line bg-surface-raised p-3">
                      <div className="text-xs font-medium text-ink-muted">Personal asociado en terreno</div>
                      <div className="mt-1 text-sm text-ink">
                        {(activeSelectedVehicle.personalAsociado || [activeSelectedVehicle.conductor || "Técnico O&M"]).join(", ")}
                      </div>
                    </div>
                  </div>
                )}

                {detailTab === 'leasing' && (
                  <dl className="divide-y divide-line">
                    <Dato label="Empresa">{activeSelectedVehicle.leasing?.company || "Econorent"}</Dato>
                    <Dato label="N.º de contrato" mono>{activeSelectedVehicle.leasing?.contract_reference || "Sin contrato registrado"}</Dato>
                    <Dato label="Vigencia">{activeSelectedVehicle.leasing?.start_date || "—"} a {activeSelectedVehicle.leasing?.end_date || "—"}</Dato>
                    <Dato label="Plazo">{activeSelectedVehicle.leasing?.term_months ? `${activeSelectedVehicle.leasing.term_months} meses` : "—"}</Dato>
                    <Dato label="Canon mensual">{activeSelectedVehicle.leasing?.monthly_uf ? `${activeSelectedVehicle.leasing.monthly_uf} UF` : "—"}</Dato>
                    <Dato label="Estado del contrato">{activeSelectedVehicle.leasing?.contract_status || "Sin registro"}</Dato>
                  </dl>
                )}

                {detailTab === 'delivery' && (
                  <dl className="divide-y divide-line">
                    <Dato label="Fecha de entrega">{activeSelectedVehicle.delivery?.date || "Pendiente"}</Dato>
                    <Dato label="Estado de entrega">
                      <Badge tono={activeSelectedVehicle.delivery?.status === "Entregado" ? "ok" : "warn"} punto>
                        {activeSelectedVehicle.delivery?.status || "Pendiente"}
                      </Badge>
                    </Dato>
                    <Dato label="Proveedor anterior">{activeSelectedVehicle.replacement?.previous_provider || "—"}</Dato>
                    <Dato label="Patente anterior" mono>{activeSelectedVehicle.replacement?.previous_plate || "—"}</Dato>
                    <Dato label="Devolución requerida">
                      <Badge tono={activeSelectedVehicle.replacement?.return_required ? "warn" : "neutral"}>
                        {activeSelectedVehicle.replacement?.return_required ? "Sí, devolver" : "No"}
                      </Badge>
                    </Dato>
                  </dl>
                )}

                {detailTab === 'maint' && (
                  <dl className="divide-y divide-line">
                    <Dato label="Kilometraje registrado">
                      <span className="tabular-nums">{(activeSelectedVehicle.odometer_km_last_known || activeSelectedVehicle.kilometraje || 0).toLocaleString('es-CL')} km</span>
                    </Dato>
                    <Dato label="Fecha de la última lectura">{activeSelectedVehicle.odometer_date || "Sin registro"}</Dato>
                    <Dato label="Próxima mantención">
                      {activeSelectedVehicle.maintenanceMaster?.next_service_km ? `${activeSelectedVehicle.maintenanceMaster.next_service_km.toLocaleString('es-CL')} km` : "Según pauta por km"}
                    </Dato>
                    <Dato label="Estado de mantención">{activeSelectedVehicle.maintenanceMaster?.status || "Sin registro"}</Dato>
                  </dl>
                )}

                {detailTab === 'docs' && (
                  <dl className="divide-y divide-line">
                    <Dato label="Permiso de circulación / SOAP">{activeSelectedVehicle.documentsMaster?.soap_expiry || activeSelectedVehicle.vencimientoPermiso || "Sin registro"}</Dato>
                    <Dato label="Revisión técnica">{activeSelectedVehicle.documentsMaster?.technical_inspection_expiry || activeSelectedVehicle.vencimientoRevision || "Sin registro"}</Dato>
                    <Dato label="Cumplimiento del checklist">
                      {activeSelectedVehicle.checklistMaster?.compliance_pct !== null && activeSelectedVehicle.checklistMaster?.compliance_pct !== undefined
                        ? `${activeSelectedVehicle.checklistMaster.compliance_pct}%`
                        : "Sin registro"}
                    </Dato>
                    <Dato label="Estado de documentos">{activeSelectedVehicle.documentsMaster?.status || "Sin registro"}</Dato>
                  </dl>
                )}

                {detailTab === 'gps' && (
                  <div className="space-y-4">
                    <p className="flex items-start gap-2 rounded-[var(--radius-control)] border border-info/30 bg-info/10 px-3 py-2 text-sm text-ink">
                      <Info aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-info" />
                      Ubicación simulada: aún no hay GPS conectado a esta camioneta.
                    </p>
                    <dl className="divide-y divide-line">
                      <Dato label="Ubicación">
                        {isGpsLinked && activeSelectedVehicle.gpsConnected ? activeSelectedVehicle.lastLocationName : "Sin datos"}
                      </Dato>
                      <Dato label="Velocidad">
                        {isGpsLinked && activeSelectedVehicle.gpsConnected ? `${activeSelectedVehicle.speedKmh} km/h` : "—"}
                      </Dato>
                    </dl>
                  </div>
                )}
              </div>
            </section>
          ) : (
            <div className="rounded-[var(--radius-card)] border border-line bg-surface p-8 text-center text-sm text-ink-muted">
              Seleccione una camioneta para ver su ficha.
            </div>
          )}

          <section aria-labelledby="flota-taller-titulo" className="space-y-4 rounded-[var(--radius-card)] border border-line bg-surface p-5">
            <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
              <div>
                <h3 id="flota-taller-titulo" className="flex items-center gap-2 text-base font-semibold text-ink">
                  <Wrench aria-hidden="true" className="h-4 w-4 text-ink-muted" />
                  Ingresos a taller
                </h3>
                <p className="mt-0.5 text-sm text-ink-muted">Mantención de pauta y correctiva.</p>
              </div>
              <Badge>{maintenances.length} registros</Badge>
            </div>

            <ul className="max-h-[320px] space-y-2 overflow-y-auto pr-1">
              {maintenances.length === 0 ? (
                <li className="py-6 text-center text-sm text-ink-muted">Sin ingresos a taller registrados.</li>
              ) : (
                maintenances.map(m => (
                  <li key={m.id} className="space-y-1 rounded-[var(--radius-control)] border border-line bg-surface-raised p-3 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-ink-muted">{m.fecha}</span>
                      <Badge tono={m.tipo === "Correctivo" ? "warn" : "neutral"}>{m.tipo}</Badge>
                    </div>
                    <div className="font-medium text-ink">
                      <span className="font-mono">{m.patente}</span> · <span className="tabular-nums">{m.km.toLocaleString('es-CL')} km</span>
                    </div>
                    <p className="leading-normal text-ink-muted">{m.descripcion}</p>
                    <div className="text-xs text-ink-muted">Taller: {m.responsable}</div>
                  </li>
                ))
              )}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

/** Fila etiqueta/valor de la ficha. */
function Dato({ label, mono, children }: { label: string; mono?: boolean; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2 text-sm">
      <dt className="text-ink-muted">{label}</dt>
      <dd className={`text-right text-ink ${mono ? "font-mono" : ""}`}>{children}</dd>
    </div>
  );
}
