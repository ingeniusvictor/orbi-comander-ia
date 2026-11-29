import Button from './ui/Button';
import Tabs from './ui/Tabs';
import React, { useState } from 'react';
import {
  Camera,
  Folder,
  User,
  Check,
  X,
  Eye,
  ShieldAlert,
  AlertTriangle,
  RefreshCw,
  Layers,
  FileText,
  ChevronRight,
  HelpCircle,
  HardDrive,
  Download,
  CheckCircle2,
  ShieldCheck,
  Share2,
  Info,
  Calendar,
  MapPin,
  Clock,
  ExternalLink,
  Lock,
  Search,
  Filter,
  CheckSquare,
  ThumbsUp,
  ThumbsDown,
  Sparkles,
  Upload
} from 'lucide-react';
import { OT, Planta, OTEvidencePackItem } from '../types';
import { esPersonalTerreno } from '../data/rolesConfig';

interface ExternalEvidenceItem {
  id: string;
  fileName: string;
  originalPath: string;
  importDate: string;
  importedBy: string;
  sourceType: 'Fotos sueltas' | 'Carpeta' | 'ZIP' | 'App Externa';
  status: 'Importada' | 'Sin clasificar' | 'Clasificada' | 'Vinculada a OT' | 'Requiere revisión' | 'Aprobada' | 'Rechazada';
  gpsCoords?: string;
  otId?: string;
  plantaNombre?: string;
  activoId?: string;
  evidenceType?: 'before' | 'during' | 'after' | 'hse' | 'spare';
  checklistAsociado?: string;
  sugerencias?: {
    otId?: string;
    activoId?: string;
    evidenceType?: 'before' | 'during' | 'after' | 'hse' | 'spare';
    motivo: string;
  };
}

interface EvidenceVaultProps {
  ots: OT[];
  plantas: Planta[];
  userRole: string;
  onUpdateOts: (updated: OT[]) => void;
  onAddAuditLog: (
    accion: string,
    modulo: string,
    otCode?: string,
    plantaName?: string,
    comentario?: string,
    criticidad?: 'Baja' | 'Media' | 'Alta' | 'Crítica'
  ) => void;
}

// Interfaz para la representación de activos del Evidence Vault
interface AssetEvidenceGroup {
  activoId: string;
  tecnico: string;
  evidenciasCargadas: number;
  evidenciasPendientes: number;
  estado: 'Pendiente' | 'Cargada' | 'Incompleta' | 'Requiere revisión' | 'Aprobada' | 'Rechazada';
  ultimaActualizacion: string;
  checklistCompletado: number;
  checklistTotal: number;
  observaciones: string;
}

export default function EvidenceVault({
  ots = [],
  plantas = [],
  userRole,
  onUpdateOts,
  onAddAuditLog
}: EvidenceVaultProps) {
  // Encontrar OTs que tengan evidencias o pack de evidencias
  const otConEvidencias = (ots || []).filter(ot => ot.evidencePack && ot.evidencePack.length > 0) || [];
  
  // Por defecto, pre-seleccionar la OT de Cantillana 26-29221 si existe, o la primera disponible
  const defaultOtCode = (ots || []).some(o => o.codigo === '26-29221') ? '26-29221' : (otConEvidencias[0]?.codigo || '');
  const [selectedOtCode, setSelectedOtCode] = useState<string>(defaultOtCode);
  const selectedOt = (ots || []).find(o => o.codigo === selectedOtCode);

  // Filtros
  const [filterParque, setFilterParque] = useState<string>('Todos');
  const [filterTecnico, setFilterTecnico] = useState<string>('Todos');
  const [filterEstado, setFilterEstado] = useState<string>('Todos');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Modos de Visualización
  const [modoLimpieza, setModoLimpieza] = useState<boolean>(true); // Activo por defecto como modo principal solicitado
  const [selectedAsset, setSelectedAsset] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  // Módulo 3B - Estados de transición y evidencias externas
  const [activeVaultTab, setActiveVaultTab] = useState<'orbi_geo' | 'external'>('orbi_geo');
  const [isImportModalOpen, setIsImportModalOpen] = useState<boolean>(false);
  const [selectedExternalEvidence, setSelectedExternalEvidence] = useState<ExternalEvidenceItem | null>(null);
  const [isClassifyModalOpen, setIsClassifyModalOpen] = useState<boolean>(false);

  // Formulario de importación (técnico / supervisor)
  const [importSourceType, setImportSourceType] = useState<'Fotos sueltas' | 'Carpeta' | 'ZIP' | 'App Externa'>('Carpeta');
  const [importSelectedOt, setImportSelectedOt] = useState<string>('');
  const [importSelectedPlanta, setImportSelectedPlanta] = useState<string>('');
  const [importTecnico, setImportTecnico] = useState<string>('Víctor León');
  const [importActivo, setImportActivo] = useState<string>('');
  const [importEvidenceType, setImportEvidenceType] = useState<'before' | 'during' | 'after' | 'hse' | 'spare'>('during');
  const [importChecklist, setImportChecklist] = useState<string>('');
  const [importFilesCount, setImportFilesCount] = useState<number>(3);
  const [isImporting, setIsImporting] = useState<boolean>(false);

  // Formulario de clasificación (Supervisor)
  const [classifyOt, setClassifyOt] = useState<string>('');
  const [classifyPlanta, setClassifyPlanta] = useState<string>('');
  const [classifyTecnico, setClassifyTecnico] = useState<string>('');
  const [classifyActivo, setClassifyActivo] = useState<string>('');
  const [classifyType, setClassifyType] = useState<'before' | 'during' | 'after' | 'hse' | 'spare'>('during');
  const [classifyChecklist, setClassifyChecklist] = useState<string>('');
  const [classifyStatus, setClassifyStatus] = useState<string>('Sin clasificar');

  const [externalEvidences, setExternalEvidences] = useState<ExternalEvidenceItem[]>([
    {
      id: 'EXT-001',
      fileName: 'despues_inv02_limpieza.jpg',
      originalPath: 'Cantillana_July6/despues_inv02_limpieza.jpg',
      importDate: '2026-07-07 10:15',
      importedBy: 'Rodrigo Cisterna',
      sourceType: 'Carpeta',
      status: 'Sin clasificar',
      gpsCoords: 'Lat: -33.8423, Lon: -70.7413',
      sugerencias: {
        otId: '26-29221',
        activoId: 'INV-02',
        evidenceType: 'after',
        motivo: 'Nombre contiene "despues" e "inv02". Ubicación GPS coincide con Cantillana.'
      }
    },
    {
      id: 'EXT-002',
      fileName: 'LOTO_seguridad_antes.jpg',
      originalPath: 'Trabajos_Atacama/LOTO_seguridad_antes.jpg',
      importDate: '2026-07-07 11:20',
      importedBy: 'Víctor León',
      sourceType: 'Fotos sueltas',
      status: 'Sin clasificar',
      gpsCoords: 'Lat: -27.3611, Lon: -70.3321',
      sugerencias: {
        otId: 'OT-2026-001',
        activoId: 'General',
        evidenceType: 'before',
        motivo: 'Nombre contiene "antes". Coordenadas GPS coinciden con Atacama Solar.'
      }
    },
    {
      id: 'EXT-003',
      fileName: 'repuesto_fusible_nuevo.png',
      originalPath: 'export_gps_app/repuesto_fusible_nuevo.png',
      importDate: '2026-07-07 14:02',
      importedBy: 'Carrasco',
      sourceType: 'App Externa',
      status: 'Sin clasificar',
      gpsCoords: 'Lat: -33.8422, Lon: -70.7412',
      sugerencias: {
        otId: '26-29221',
        activoId: 'General',
        evidenceType: 'spare',
        motivo: 'Nombre contiene "repuesto". Dispositivo pertenece a Rodrigo Cisterna.'
      }
    }
  ]);

  // Formulario de edición/revisión en el modal
  const [tempAssetStatus, setTempAssetStatus] = useState<string>('Aprobada');
  const [tempAssetComment, setTempAssetComment] = useState<string>('');

  // Obtener todos los técnicos del evidence pack de la OT actual
  const tecnicosDisponibles = selectedOt?.evidencePack 
    ? Array.from(new Set(selectedOt.evidencePack.map(e => e.uploadedBy)))
    : ['Víctor León', 'Rodrigo Cisterna', 'Carrasco'];

  // Obtener todas las plantas de la lista de OTs con evidencias
  const parquesDisponibles = Array.from(new Set((ots || []).map(o => o.plantaNombre)));

  // Mock de activos para el "Modo Limpieza Inversores" de Cantillana
  const mockAssetsLimpieza: AssetEvidenceGroup[] = [
    {
      activoId: 'INV-01',
      tecnico: 'Víctor León',
      evidenciasCargadas: 2,
      evidenciasPendientes: 0,
      estado: 'Aprobada',
      ultimaActualizacion: '2026-07-06 09:45',
      checklistCompletado: 4,
      checklistTotal: 5,
      observaciones: 'Limpieza de filtros e interior completada de forma óptima. Parámetros estables.'
    },
    {
      activoId: 'INV-02',
      tecnico: 'Rodrigo Cisterna',
      evidenciasCargadas: 2,
      evidenciasPendientes: 0,
      estado: 'Requiere revisión',
      ultimaActualizacion: '2026-07-06 10:40',
      checklistCompletado: 3,
      checklistTotal: 5,
      observaciones: 'Se detecta polvo acumulado persistente en ventiladores secundarios. Requiere soplado adicional.'
    },
    {
      activoId: 'INV-03',
      tecnico: 'Carrasco',
      evidenciasCargadas: 2,
      evidenciasPendientes: 1,
      estado: 'Rechazada',
      ultimaActualizacion: '2026-07-06 15:30',
      checklistCompletado: 2,
      checklistTotal: 5,
      observaciones: 'Termografía rechazada por falta de foco y rango térmico incorrecto.'
    },
    {
      activoId: 'INV-04',
      tecnico: 'Víctor León',
      evidenciasCargadas: 1,
      evidenciasPendientes: 2,
      estado: 'Cargada',
      ultimaActualizacion: '2026-07-06 14:15',
      checklistCompletado: 1,
      checklistTotal: 5,
      observaciones: 'Captura de sincronización RS485 enviada. Esperando término de soplado de celdas.'
    },
    {
      activoId: 'INV-05',
      tecnico: 'Rodrigo Cisterna',
      evidenciasCargadas: 0,
      evidenciasPendientes: 3,
      estado: 'Pendiente',
      ultimaActualizacion: 'Sin registros',
      checklistCompletado: 0,
      checklistTotal: 5,
      observaciones: 'Equipo bloqueado por mantenimiento mecánico. Ejecución programada para tarde.'
    },
    {
      activoId: 'INV-06',
      tecnico: 'Carrasco',
      evidenciasCargadas: 1,
      evidenciasPendientes: 2,
      estado: 'Incompleta',
      ultimaActualizacion: '2026-07-06 16:10',
      checklistCompletado: 1,
      checklistTotal: 5,
      observaciones: 'Sólo se cargó foto antes. Falta subir foto después de intervenir.'
    }
  ];

  // Si estamos en la OT de Cantillana, cargamos el mock completo de Inversores. 
  // Si no, generamos un mock de activos dinámico basado en los datos reales del evidencePack de la OT seleccionada.
  const getAssetsList = (): AssetEvidenceGroup[] => {
    if (selectedOtCode === '26-29221' && modoLimpieza) {
      return mockAssetsLimpieza.filter(asset => {
        const matchesSearch = asset.activoId.toLowerCase().includes(searchTerm.toLowerCase()) || asset.tecnico.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesTecnico = filterTecnico === 'Todos' || asset.tecnico === filterTecnico;
        const matchesEstado = filterEstado === 'Todos' || asset.estado === filterEstado;
        return matchesSearch && matchesTecnico && matchesEstado;
      });
    }

    // Listado dinámico basado en el evidencePack real de la OT
    if (!selectedOt || !selectedOt.evidencePack) return [];

    const assetMap = new Map<string, AssetEvidenceGroup>();
    
    selectedOt.evidencePack.forEach((ev) => {
      const assetId = ev.label.includes('INV-') 
        ? ev.label.substring(ev.label.indexOf('INV-'), ev.label.indexOf('INV-') + 6).trim()
        : 'General';
      
      const existing = assetMap.get(assetId);
      if (existing) {
        existing.evidenciasCargadas += ev.status === 'Completado' || ev.simulatedFileName ? 1 : 0;
        existing.evidenciasPendientes += ev.status === 'Pendiente' ? 1 : 0;
        if (ev.uploadedAt && ev.uploadedAt > existing.ultimaActualizacion) {
          existing.ultimaActualizacion = ev.uploadedAt;
        }
      } else {
        assetMap.set(assetId, {
          activoId: assetId,
          tecnico: ev.uploadedBy || selectedOt.responsable,
          evidenciasCargadas: ev.simulatedFileName ? 1 : 0,
          evidenciasPendientes: ev.simulatedFileName ? 0 : 1,
          estado: ev.simulatedFileName ? 'Cargada' : 'Pendiente',
          ultimaActualizacion: ev.uploadedAt || 'Sin registros',
          checklistCompletado: selectedOt.checklistExecution?.filter(c => c.completado).length || 0,
          checklistTotal: selectedOt.checklistExecution?.length || 5,
          observaciones: ev.description || 'Evidencia enviada de terreno.'
        });
      }
    });

    return Array.from(assetMap.values()).filter(asset => {
      const matchesSearch = asset.activoId.toLowerCase().includes(searchTerm.toLowerCase()) || asset.tecnico.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesTecnico = filterTecnico === 'Todos' || asset.tecnico === filterTecnico;
      const matchesEstado = filterEstado === 'Todos' || asset.estado === filterEstado;
      return matchesSearch && matchesTecnico && matchesEstado;
    });
  };

  const assets = getAssetsList();

  // Contadores del Dashboard
  const totalEvidenciasCargadas = selectedOtCode === '26-29221'
    ? 9 // 7 en evidencePack + 2 adicionales de limpieza
    : (selectedOt?.evidencePack?.filter(e => e.simulatedFileName).length || 0);

  const totalEvidenciasPendientes = selectedOtCode === '26-29221'
    ? 8
    : (selectedOt?.evidencePack?.filter(e => !e.simulatedFileName).length || 0);

  const totalAntesDespuesPares = selectedOtCode === '26-29221' ? 12 : 3;

  // Manejar cambio de estado de evidencia de activo
  const handleOpenAssetModal = (assetId: string) => {
    setSelectedAsset(assetId);
    const asset = assets.find(a => a.activoId === assetId);
    if (asset) {
      setTempAssetStatus(asset.estado);
      setTempAssetComment(asset.observaciones);
    }
    setModalOpen(true);
  };

  const handleSaveAssetStatus = () => {
    if (!selectedAsset) return;

    // Simular guardado
    onAddAuditLog(
      `Auditoría Evidencia ${selectedAsset}`,
      'ORBI Evidence Vault',
      selectedOt?.codigo,
      selectedOt?.plantaNombre,
      `Activo ${selectedAsset} marcado como ${tempAssetStatus}. Comentario: ${tempAssetComment}`,
      tempAssetStatus === 'Rechazada' ? 'Media' : 'Baja'
    );

    setActionMessage(`Estado de ${selectedAsset} actualizado a "${tempAssetStatus}" exitosamente.`);
    setTimeout(() => setActionMessage(null), 4000);

    setModalOpen(false);
  };

  // Acción mock: Preparar paquete documental (Supervisor)
  const handlePrepareReportPack = () => {
    onAddAuditLog(
      'Compilación de Report Pack',
      'ORBI Evidence Vault',
      selectedOt?.codigo,
      selectedOt?.plantaNombre,
      'Generación de Report Pack integrado para despacho a SharePoint.',
      'Baja'
    );
    setActionMessage('Preparando paquete documental... Compilando fotos, checklist y telemetría de Cantillana... ¡Listo! Exportado a SharePoint con éxito.');
    setTimeout(() => setActionMessage(null), 6000);
  };

  // Módulo 3B: Simular la importación de evidencias externas
  const handleImportExternal = () => {
    setIsImporting(true);
    setTimeout(() => {
      const newItems: ExternalEvidenceItem[] = [];
      const currentTimestamp = new Date().toISOString().replace('T', ' ').substring(0, 16);

      for (let i = 1; i <= importFilesCount; i++) {
        const id = `EXT-${Date.now().toString().slice(-4)}-${i}`;
        const randomActive = importActivo || (i === 1 ? 'INV-02' : i === 2 ? 'INV-03' : 'General');
        const fileName = `${importEvidenceType}_activo_${randomActive.toLowerCase()}_${i}.jpg`;
        const originalPath = importSourceType === 'ZIP' 
          ? `backup_terreno_export.zip/${fileName}` 
          : `DCIM_TRANSICION/${fileName}`;

        // Generar sugerencias automáticas de clasificación
        const suggestedOt = importSelectedOt || '26-29221';
        const suggestedPlanta = importSelectedPlanta || 'Cantillana';
        
        let sugerenciaMotivo = `Analizado de patrón "${fileName}". `;
        if (fileName.includes('before')) sugerenciaMotivo += 'Contiene "before" (Fase Antes). ';
        if (fileName.includes('during')) sugerenciaMotivo += 'Contiene "during" (Fase Durante). ';
        if (fileName.includes('after')) sugerenciaMotivo += 'Contiene "after" (Fase Después). ';
        sugerenciaMotivo += `Ubicación coincide con ${suggestedPlanta}.`;

        newItems.push({
          id,
          fileName,
          originalPath,
          importDate: currentTimestamp,
          importedBy: importTecnico,
          sourceType: importSourceType,
          status: esPersonalTerreno(userRole) ? 'Requiere revisión' : (importSelectedOt ? 'Clasificada' : 'Sin clasificar'),
          gpsCoords: importSelectedPlanta === 'Atacama Solar' ? 'Lat: -27.3611, Lon: -70.3321' : 'Lat: -33.8422, Lon: -70.7412',
          otId: importSelectedOt || undefined,
          plantaNombre: importSelectedPlanta || undefined,
          activoId: randomActive || undefined,
          evidenceType: importEvidenceType,
          checklistAsociado: importChecklist || undefined,
          sugerencias: {
            otId: suggestedOt,
            activoId: randomActive,
            evidenceType: importEvidenceType,
            motivo: sugerenciaMotivo
          }
        });
      }

      setExternalEvidences((prev) => [...newItems, ...prev]);
      setIsImporting(false);
      setIsImportModalOpen(false);

      // Log the audit
      onAddAuditLog(
        'Importación Evidencias Externas',
        'ORBI Evidence Vault',
        importSelectedOt || undefined,
        importSelectedPlanta || undefined,
        `Importación de ${importFilesCount} fotos externas vía ${importSourceType} por ${importTecnico}.`,
        'Baja'
      );

      setActionMessage(`Se importaron ${importFilesCount} evidencias de terreno exitosamente (${importSourceType}).`);
      setTimeout(() => setActionMessage(null), 5000);

      // Reset form
      setImportActivo('');
      setImportChecklist('');
    }, 1000);
  };

  // Abrir modal de clasificación de evidencia externa (Supervisor)
  const handleOpenClassifyModal = (ev: ExternalEvidenceItem) => {
    setSelectedExternalEvidence(ev);
    setClassifyOt(ev.otId || ev.sugerencias?.otId || '');
    setClassifyPlanta(ev.plantaNombre || (ev.sugerencias?.otId ? ots.find(o => o.codigo === ev.sugerencias?.otId)?.plantaNombre || '' : ''));
    setClassifyTecnico(ev.importedBy);
    setClassifyActivo(ev.activoId || ev.sugerencias?.activoId || '');
    setClassifyType(ev.evidenceType || ev.sugerencias?.evidenceType || 'during');
    setClassifyChecklist(ev.checklistAsociado || '');
    setClassifyStatus(ev.status === 'Sin clasificar' ? 'Clasificada' : ev.status);
    setIsClassifyModalOpen(true);
  };

  // Aplicar sugerencias de IA/sistema (Supervisor)
  const handleApplySuggestions = () => {
    if (!selectedExternalEvidence || !selectedExternalEvidence.sugerencias) return;
    const sug = selectedExternalEvidence.sugerencias;
    if (sug.otId) {
      setClassifyOt(sug.otId);
      const linkedOt = ots.find(o => o.codigo === sug.otId);
      if (linkedOt) setClassifyPlanta(linkedOt.plantaNombre);
    }
    if (sug.activoId) setClassifyActivo(sug.activoId);
    if (sug.evidenceType) setClassifyType(sug.evidenceType);
    setClassifyStatus('Clasificada');
  };

  // Guardar la clasificación de la evidencia (Supervisor)
  const handleSaveClassification = (approveInstantly: boolean = false) => {
    if (!selectedExternalEvidence) return;

    const finalStatus = approveInstantly ? 'Aprobada' : (classifyStatus as any);

    setExternalEvidences(prev => prev.map(ev => {
      if (ev.id === selectedExternalEvidence.id) {
        return {
          ...ev,
          otId: classifyOt || undefined,
          plantaNombre: classifyPlanta || undefined,
          activoId: classifyActivo || undefined,
          evidenceType: classifyType,
          checklistAsociado: classifyChecklist || undefined,
          status: finalStatus
        };
      }
      return ev;
    }));

    // Si se aprueba e integra al pack real de la OT (si existe el código de la OT)
    if (approveInstantly && classifyOt) {
      const updatedOts = ots.map(ot => {
        if (ot.codigo === classifyOt) {
          const currentPack = ot.evidencePack || [];
          const newId = `EV-EXT-${Date.now().toString().slice(-4)}`;
          const newItem: OTEvidencePackItem = {
            evidenceId: newId,
            otId: ot.codigo,
            type: classifyType as any,
            label: `${classifyType === 'before' ? 'Antes' : classifyType === 'after' ? 'Después' : 'Durante'} - Activo ${classifyActivo || 'General'} (Externa)`,
            description: `Foto externa importada y clasificada. Archivo original: ${selectedExternalEvidence.fileName}`,
            simulatedFileName: selectedExternalEvidence.fileName,
            uploadedBy: selectedExternalEvidence.importedBy,
            uploadedAt: selectedExternalEvidence.importDate,
            status: 'Aprobada'
          };
          return {
            ...ot,
            evidencePack: [...currentPack, newItem]
          };
        }
        return ot;
      });
      onUpdateOts(updatedOts);
    }

    onAddAuditLog(
      approveInstantly ? 'Aprobación Evidencia Externa' : 'Clasificación Evidencia Externa',
      'ORBI Evidence Vault',
      classifyOt || undefined,
      classifyPlanta || undefined,
      `Evidencia externa ${selectedExternalEvidence.fileName} clasificada para activo ${classifyActivo}. Estado: ${finalStatus}`,
      'Baja'
    );

    setActionMessage(approveInstantly 
      ? `Evidencia "${selectedExternalEvidence.fileName}" aprobada y vinculada a la OT ${classifyOt} exitosamente.`
      : `Clasificación de "${selectedExternalEvidence.fileName}" actualizada.`
    );
    setTimeout(() => setActionMessage(null), 5000);

    setIsClassifyModalOpen(false);
    setSelectedExternalEvidence(null);
  };

  // Rechazar / devolver evidencia a revisión
  const handleReturnEvidence = () => {
    if (!selectedExternalEvidence) return;

    setExternalEvidences(prev => prev.map(ev => {
      if (ev.id === selectedExternalEvidence.id) {
        return {
          ...ev,
          status: 'Requiere revisión'
        };
      }
      return ev;
    }));

    onAddAuditLog(
      'Rechazo Evidencia Externa',
      'ORBI Evidence Vault',
      classifyOt || undefined,
      classifyPlanta || undefined,
      `Evidencia externa ${selectedExternalEvidence.fileName} rechazada por supervisor. Devuelta a revisión técnico.`,
      'Media'
    );

    setActionMessage(`Evidencia "${selectedExternalEvidence.fileName}" devuelta a revisión del técnico.`);
    setTimeout(() => setActionMessage(null), 5000);

    setIsClassifyModalOpen(false);
    setSelectedExternalEvidence(null);
  };

  // Helper para renderizar los placeholders de fotos de inversores
  const renderPhotoPlaceholder = (type: 'antes' | 'despues' | 'frontal' | 'vegetacion' | 'app', label: string, status: string) => {
    const isDirty = type === 'antes';
    const isClean = type === 'despues';
    const isApp = type === 'app';

    const getBgColor = () => {
      if (status === 'Aprobada') return 'border-ok/30 bg-emerald-950/20';
      if (status === 'Requiere revisión') return 'border-warn/30 bg-amber-950/20';
      if (status === 'Rechazada') return 'border-danger/30 bg-rose-950/20';
      return 'border-line bg-surface';
    };

    return (
      <div className={`border p-3 rounded-[var(--radius-control)] space-y-2 flex flex-col justify-between ${getBgColor()}`}>
        <div className="flex justify-between items-center text-xs">
          <span className="text-ink-muted font-bold">{label}</span>
          <span className={`px-1.5 py-0.5 rounded-md font-semibold uppercase ${
            status === 'Aprobada' ? 'bg-ok/15 text-ok' :
            status === 'Requiere revisión' ? 'bg-warn/15 text-warn' :
            status === 'Rechazada' ? 'bg-danger/15 text-danger' :
            'bg-surface-raised text-ink-muted'
          }`}>{status}</span>
        </div>

        {/* Simulador visual de foto de terreno */}
        <div className="h-28 rounded-lg bg-surface-raised flex flex-col justify-center items-center relative overflow-hidden border border-line">
          {/* Raster Line lines */}
          <div className="absolute inset-0 opacity-5 pointer-events-none bg-[linear-gradient(rgba(18,24,38,0)_95%,rgba(0,0,0,0.4)_95%)] bg-[length:100%_4px]"></div>
          
          {/* Contenido Visual */}
          {isDirty && (
            <div className="text-center space-y-1 z-10 px-2">
              <Camera className="h-5 w-5 text-amber-500/40 mx-auto" />
              <p className="text-xs text-amber-500/70 font-bold">Rejilla obstruida</p>
              <p className="text-xs text-ink-muted">Partículas y polvo &gt; 15%</p>
            </div>
          )}
          {isClean && (
            <div className="text-center space-y-1 z-10 px-2">
              <CheckCircle2 className="h-5 w-5 text-ok/50 mx-auto" />
              <p className="text-xs text-ok/80 font-bold font-semibold">Rejilla limpia</p>
              <p className="text-xs text-ink-muted">Soplado con aire seco</p>
            </div>
          )}
          {isApp && (
            <div className="text-center space-y-1 z-10 px-2">
              <Sparkles className="h-5 w-5 text-info/50 mx-auto" />
              <p className="text-xs text-info/80 font-bold">App sincronizada</p>
              <p className="text-xs text-ink-muted">Modbus TCP / Parametrización</p>
            </div>
          )}
          {!isDirty && !isClean && !isApp && (
            <div className="text-center space-y-1 z-10 px-2">
              <Camera className="h-5 w-5 text-ink-muted mx-auto" />
              <p className="text-xs text-ink-muted font-bold">Evidencia registrada</p>
              <p className="text-xs text-ink-muted">Placeholder seguro</p>
            </div>
          )}

          {/* GPS Overlay Watermark */}
          <div className="absolute bottom-1 right-1 left-1 flex justify-between text-[6px] text-ink-muted bg-surface-raised p-1 rounded">
            <span>Lat: -33.8422, Lon: -70.7412</span>
            <span>ALT: 412m</span>
          </div>
        </div>

        {/* Metadata */}
        <div className="text-xs text-ink-muted space-y-0.5">
          <p className="truncate"><span className="text-ink-muted">Archivo:</span> inv_{type}.jpg</p>
          <p><span className="text-ink-muted">Sincronizado:</span> 2026-07-06 09:45</p>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* ENCABEZADO DE SECCIÓN (la página ya tiene título: Órdenes de trabajo) */}
      <div className="flex flex-col items-start justify-between gap-4 lg:flex-row lg:items-end">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-ink">Evidencias</h2>
          <p className="mt-1 max-w-3xl text-sm text-ink-muted">
            Fotos y respaldos de terreno de cada OT, ordenados por activo, para revisarlos y aprobarlos. Durante la transición también puedes importar fotos tomadas fuera de ORBI.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            icon={<Upload />}
            onClick={() => {
              setIsImportModalOpen(true);
              setImportSelectedOt(selectedOtCode);
              const o = ots.find(ot => ot.codigo === selectedOtCode);
              if (o) {
                setImportSelectedPlanta(o.plantaNombre);
                setImportTecnico(o.responsable || 'Víctor León');
              }
            }}
          >
            Importar evidencias externas
          </Button>

          {!esPersonalTerreno(userRole) && (
            <Button variant="primary" icon={<Download />} onClick={handlePrepareReportPack}>
              Preparar paquete documental
            </Button>
          )}
        </div>
      </div>

      {actionMessage && (
        <div role="status" className="flex items-center gap-2 rounded-[var(--radius-control)] border border-ok/30 bg-ok/10 px-4 py-3 text-sm text-ink">
          <CheckSquare className="h-4 w-4 flex-shrink-0 text-ok" aria-hidden="true" />
          <span>{actionMessage}</span>
        </div>
      )}

      {/* RESUMEN */}
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          { label: 'Fotos recibidas', valor: totalEvidenciasCargadas, detalle: 'en las OTs visibles', icono: <Camera className="h-5 w-5" /> },
          { label: 'Pares antes / después', valor: totalAntesDespuesPares, detalle: 'limpieza de inversores', icono: <Layers className="h-5 w-5" /> },
          { label: 'Cargas pendientes', valor: totalEvidenciasPendientes, detalle: 'esperando envío desde terreno', icono: <Clock className="h-5 w-5" /> },
        ].map(k => (
          <div key={k.label} className="flex items-center justify-between rounded-[var(--radius-card)] border border-line bg-surface p-4">
            <div>
              <dt className="text-sm text-ink-muted">{k.label}</dt>
              <dd className="mt-1 flex items-baseline gap-2">
                <span className="font-display text-2xl font-semibold tabular-nums text-ink">{k.valor}</span>
                <span className="text-sm text-ink-muted">{k.detalle}</span>
              </dd>
            </div>
            <span aria-hidden="true" className="text-ink-muted">{k.icono}</span>
          </div>
        ))}
      </dl>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* COLUMNA IZQUIERDA: EVIDENCE VAULT MAIN WORKSPACE */}
        <div className="lg:col-span-8 space-y-4">
          
          <Tabs
            ariaLabel="Origen de las evidencias"
            idPrefix="evidencias"
            value={activeVaultTab}
            onChange={setActiveVaultTab}
            tabs={[
              { id: 'orbi_geo', label: 'Fotos desde el teléfono', icon: <Camera /> },
              { id: 'external', label: 'Evidencias externas', icon: <Upload />, count: externalEvidences.filter(e => e.status === 'Sin clasificar').length, alerta: true },
            ]}
          />

          {activeVaultTab === 'orbi_geo' ? (
            <>
              {/* TAB BAR DENTRO DE VAULT */}
              <div className="bg-surface-raised p-3 rounded-[var(--radius-control)] border border-line flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-ink-muted">Filtrar por OT:</span>
                  <select
                    value={selectedOtCode}
                    onChange={(e) => {
                      setSelectedOtCode(e.target.value);
                      setModoLimpieza(e.target.value === '26-29221');
                    }}
                    className="bg-surface border border-line rounded px-2.5 py-1 text-xs text-ok font-bold outline-none cursor-pointer focus:border-ok/50"
                  >
                    <option value="">-- Seleccionar OT --</option>
                    {ots.map((o) => (
                      <option key={o.codigo} value={o.codigo} className="bg-surface-raised text-ink font-mono">
                        {o.codigo} - {o.plantaNombre} ({o.tipo})
                      </option>
                    ))}
                  </select>
                </div>

                {selectedOtCode === '26-29221' && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setModoLimpieza(!modoLimpieza)}
                      className={`px-3 py-1 text-xs font-bold rounded-lg border transition-all ${
                        modoLimpieza 
                          ? 'bg-accent-strong text-slate-950 border-accent '
                          : 'bg-surface text-ink-muted border-line hover:text-ink'
                      }`}
                    >
                      {modoLimpieza ? 'Modo limpieza de inversores: activo' : 'Activar modo limpieza de inversores'}
                    </button>
                  </div>
                )}
              </div>

              {/* FILTRO SECUNDARIO */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-surface-raised p-3 rounded-[var(--radius-control)] border border-line">
                <div className="flex items-center gap-1.5 bg-surface border border-line px-2.5 py-1 rounded-lg">
                  <User className="h-3.5 w-3.5 text-ink-muted" />
                  <select
                    value={filterTecnico}
                    onChange={(e) => setFilterTecnico(e.target.value)}
                    className="bg-transparent text-xs text-ink outline-none border-none cursor-pointer flex-1"
                  >
                    <option value="Todos" className="bg-surface-raised text-ink">Todos los Técnicos</option>
                    {tecnicosDisponibles.map(t => (
                      <option key={t} value={t} className="bg-surface-raised text-ink">{t}</option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1.5 bg-surface border border-line px-2.5 py-1 rounded-lg">
                  <Filter className="h-3.5 w-3.5 text-ink-muted" />
                  <select
                    value={filterEstado}
                    onChange={(e) => setFilterEstado(e.target.value)}
                    className="bg-transparent text-xs text-ink outline-none border-none cursor-pointer flex-1"
                  >
                    <option value="Todos" className="bg-surface-raised text-ink">Todos los Estados</option>
                    <option value="Aprobada" className="bg-surface-raised text-ok">Aprobada</option>
                    <option value="Requiere revisión" className="bg-surface-raised text-warn">Requiere revisión</option>
                    <option value="Cargada" className="bg-surface-raised text-info">Cargada</option>
                    <option value="Pendiente" className="bg-surface-raised text-ink-muted">Pendiente</option>
                    <option value="Incompleta" className="bg-surface-raised text-danger">Incompleta</option>
                    <option value="Rechazada" className="bg-surface-raised text-danger">Rechazada</option>
                  </select>
                </div>

                <div className="relative">
                  <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-ink-muted" />
                  <input
                    type="text"
                    placeholder="Buscar activo (ej: INV-01)..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full bg-surface border border-line rounded-lg py-1 pl-8 pr-3 text-xs text-ink outline-none focus:border-ok/30"
                  />
                </div>
              </div>

              {/* ASSET LIST / CARDS */}
              {assets.length === 0 ? (
                <div className="bg-surface border border-line rounded-[var(--radius-control)] p-8 text-center space-y-2">
                  <Folder className="h-10 w-10 text-ink-muted mx-auto" />
                  <h4 className="text-xs font-bold text-ink">No se encontraron evidencias</h4>
                  <p className="text-xs text-ink-muted">Intente modificando los filtros de técnico o estado.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {assets.map((asset) => {
                    const getStatusColor = (st: string) => {
                      switch (st) {
                        case 'Aprobada': return 'bg-ok/10 text-ok border border-ok/20';
                        case 'Requiere revisión': return 'bg-warn/10 text-warn border border-warn/20';
                        case 'Cargada': return 'bg-info/10 text-info border border-info/20';
                        case 'Pendiente': return 'bg-surface text-ink-muted border border-line';
                        case 'Incompleta': return 'bg-danger/10 text-danger border border-danger/20';
                        case 'Rechazada': return 'bg-rose-950/20 text-rose-500 border border-rose-900/30';
                        default: return 'bg-surface text-ink-muted';
                      }
                    };

                    return (
                      <div
                        key={asset.activoId}
                        className="bg-surface-raised p-4 rounded-[var(--radius-control)] border border-line space-y-3.5 flex flex-col justify-between transition-all hover:border-line hover:"
                      >
                        <div className="space-y-1.5">
                          <div className="flex justify-between items-start">
                            <div>
                              <span className="text-xs text-ink-muted">Activo</span>
                              <h3 className="text-sm font-semibold text-ink leading-none mt-0.5">{asset.activoId}</h3>
                            </div>
                            <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${getStatusColor(asset.estado)}`}>
                              {asset.estado}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-xs text-ink-muted pt-1.5 border-t border-line">
                            <div>
                              <span className="text-ink-muted block text-xs">Técnico</span>
                              <span className="text-ink font-bold">{asset.tecnico}</span>
                            </div>
                            <div>
                              <span className="text-ink-muted block text-xs">Checklist</span>
                              <span className="text-ink font-bold">{asset.checklistCompletado} / {asset.checklistTotal}</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 text-xs bg-surface p-2 rounded-lg border border-line">
                            <Camera className="h-3.5 w-3.5 text-info shrink-0" />
                            <div className="flex-1 flex justify-between items-center text-xs">
                              <span className="text-ink-muted font-bold">Cargadas: <span className="text-info font-semibold">{asset.evidenciasCargadas}</span></span>
                              <span className="text-ink-muted">Pendientes: <span className="text-ink-muted">{asset.evidenciasPendientes}</span></span>
                            </div>
                          </div>

                          {asset.observaciones && (
                            <p className="text-xs text-ink-muted bg-surface p-2 rounded-lg border border-line truncate">
                              &ldquo;{asset.observaciones}&rdquo;
                            </p>
                          )}
                        </div>

                        <div className="flex justify-between items-center pt-2 border-t border-line text-xs text-ink-muted">
                          <span>Ref: {asset.ultimaActualizacion}</span>
                          <button
                            onClick={() => handleOpenAssetModal(asset.activoId)}
                            className="bg-surface-raised hover:bg-line/60 text-ink font-bold text-xs px-2.5 py-1 rounded-lg border border-line transition-all flex items-center gap-1"
                          >
                            <Eye className="h-3.5 w-3.5" /> Ver paquete
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            /* BANDEJA DE EVIDENCIAS EXTERNAS (MÓDULO 3B - REQUISITOS 4, 5, 6, 7) */
            <div className="space-y-4">
              <div className="bg-surface-raised p-4 rounded-[var(--radius-control)] border border-line space-y-2">
                <h3 className="text-sm font-bold text-ink flex items-center gap-1.5">
                  <Layers className="h-4 w-4 text-info" />
                  Evidencias Sin Clasificar / Importadas
                </h3>
                <p className="text-xs text-ink-muted leading-relaxed">
                  Fotos, carpetas e informes georreferenciados cargados por técnicos que siguen utilizando herramientas de captura externa. El supervisor debe revisar y vincular estas evidencias a las OTs correspondientes.
                </p>
              </div>

              {externalEvidences.length === 0 ? (
                <div className="bg-surface border border-line rounded-[var(--radius-control)] p-8 text-center space-y-2">
                  <Folder className="h-10 w-10 text-ink-muted mx-auto" />
                  <h4 className="text-xs font-bold text-ink">Bandeja de transición vacía</h4>
                  <p className="text-xs text-ink-muted">Usa "Importar evidencias externas" para traer fotos desde carpetas o archivos ZIP.</p>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {externalEvidences.map((ev) => {
                    const getSourceIcon = (src: string) => {
                      switch(src) {
                        case 'ZIP': return <HardDrive className="h-4 w-4 text-warn" />;
                        case 'Carpeta': return <Folder className="h-4 w-4 text-info" />;
                        case 'Fotos sueltas': return <Camera className="h-4 w-4 text-ok" />;
                        default: return <ExternalLink className="h-4 w-4 text-ink-muted" />;
                      }
                    };

                    const getStatusColor = (st: string) => {
                      switch (st) {
                        case 'Aprobada': return 'bg-ok/10 text-ok border border-ok/20';
                        case 'Requiere revisión': return 'bg-warn/10 text-warn border border-warn/20';
                        case 'Clasificada': return 'bg-info/10 text-info border border-info/20';
                        case 'Vinculada a OT': return 'bg-ok/10 text-ok border border-ok/20';
                        case 'Rechazada': return 'bg-danger/10 text-danger border border-danger/20';
                        default: return 'bg-surface text-ink-muted border border-line';
                      }
                    };

                    return (
                      <div
                        key={ev.id}
                        className="bg-surface-raised p-4 rounded-[var(--radius-control)] border border-line space-y-3 transition-all hover:border-info/30"
                      >
                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                          <div className="flex items-center gap-2">
                            <div className="h-8 w-8 rounded-lg bg-surface border border-line flex items-center justify-center">
                              {getSourceIcon(ev.sourceType)}
                            </div>
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-mono text-ink-muted">[{ev.id}]</span>
                                <h4 className="text-xs font-bold text-ink">{ev.fileName}</h4>
                              </div>
                              <p className="text-xs text-ink-muted">Ruta: {ev.originalPath}</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 self-stretch sm:self-auto justify-between">
                            <span className={`text-xs font-semibold px-2 py-0.5 rounded-md ${getStatusColor(ev.status)}`}>
                              {ev.status}
                            </span>
                          </div>
                        </div>

                        {/* GPS Metadata */}
                        {ev.gpsCoords && (
                          <div className="flex items-center gap-1 text-xs text-info bg-indigo-950/20 px-2 py-1 rounded-md border border-info/10 w-fit">
                            <MapPin className="h-3 w-3 shrink-0" />
                            <span>Metadatos GPS: {ev.gpsCoords}</span>
                          </div>
                        )}

                        {/* SUGERENCIAS DE IA / CLASIFICACIÓN SISTEMA (REQUISITO 6) */}
                        {ev.sugerencias && ev.status === 'Sin clasificar' && (
                          <div className="bg-indigo-950/20 border border-info/20 p-2.5 rounded-lg text-xs text-info space-y-1">
                            <div className="flex items-center gap-1 text-ink font-semibold text-xs">
                              <Sparkles className="h-3.5 w-3.5 text-info shrink-0" /> Sugerencia de Clasificación:
                            </div>
                            <p className="text-ink leading-normal">{ev.sugerencias.motivo}</p>
                            <div className="flex flex-wrap gap-x-3 gap-y-1 text-ink-muted text-xs pt-1 border-t border-line">
                              <span>OT Sugerida: <strong className="text-info">{ev.sugerencias.otId}</strong></span>
                              <span>Activo Sugerido: <strong className="text-info">{ev.sugerencias.activoId}</strong></span>
                              <span>Fase: <strong className="text-info">{ev.sugerencias.evidenceType}</strong></span>
                            </div>
                          </div>
                        )}

                        {/* Detalles de Vinculación */}
                        {ev.otId && (
                          <div className="bg-surface p-2.5 rounded-lg border border-line grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-ink-muted">
                            <div>
                              <span className="text-ink-muted block text-xs">OT Asociada</span>
                              <span className="text-ok font-bold">{ev.otId}</span>
                            </div>
                            <div>
                              <span className="text-ink-muted block text-xs">Parque/Planta</span>
                              <span className="text-ink">{ev.plantaNombre || 'Cantillana'}</span>
                            </div>
                            <div>
                              <span className="text-ink-muted block text-xs">Activo</span>
                              <span className="text-info font-bold">{ev.activoId || 'General'}</span>
                            </div>
                            <div>
                              <span className="text-ink-muted block text-xs">Fase Evidencia</span>
                              <span className="text-ink">{ev.evidenceType}</span>
                            </div>
                          </div>
                        )}

                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 pt-2 border-t border-line text-xs text-ink-muted">
                          <div className="flex items-center gap-1.5">
                            <User className="h-3.5 w-3.5 text-ink-muted" />
                            <span>Cargado por: <strong className="text-ink-muted">{ev.importedBy}</strong> ({ev.sourceType})</span>
                            <span className="text-ink-muted">•</span>
                            <span>{ev.importDate}</span>
                          </div>

                          {/* ACCIONES DE SUPERVISOR VS TÉCNICO (REQUISITOS 7 Y 8) */}
                          <div className="self-stretch sm:self-auto flex gap-1.5 justify-end">
                            {!esPersonalTerreno(userRole) ? (
                              <button
                                onClick={() => handleOpenClassifyModal(ev)}
                                className="bg-surface-raised hover:bg-line/60 text-ink font-semibold text-xs px-3 py-1.5 rounded-lg border border-line transition-all flex items-center gap-1 shadow-sm"
                              >
                                <Sparkles className="h-3.5 w-3.5" /> Revisar y Vincular
                              </button>
                            ) : (
                              <div className="text-xs text-info font-bold bg-info/5 px-2 py-1 rounded border border-info/10 flex items-center gap-1">
                                <Clock className="h-3 w-3 shrink-0" />
                                {ev.status === 'Sin clasificar' || ev.status === 'Requiere revisión' 
                                  ? 'Esperando aprobación del Supervisor' 
                                  : 'Vinculada e integrada con éxito'}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* COLUMNA DERECHA: ORBI GEO CONNECT PORTAL & SUPERVISOR SUMMARY */}
        <div className="lg:col-span-4 space-y-6">
          {/* BLOQUE INFORMATIVO: CONEXIÓN FUTURA ORBI GEO */}
          <div className="bg-surface p-5 rounded-[var(--radius-card)] border border-line space-y-4 relative overflow-hidden">

            <div className="space-y-1.5">
              <h3 className="text-sm font-semibold text-ink">Cada foto tomada en terreno queda con estos datos</h3>
              <p className="text-xs text-ink-muted leading-normal">
                Más adelante las fotos llegarán con su ubicación de forma automática.
              </p>
            </div>

            <ul className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-[var(--radius-control)] border border-line bg-surface-raised p-3 text-sm text-ink">
              {['OT', 'Planta', 'Técnico', 'Activo', 'Etapa (antes, durante, después)', 'Fecha y hora', 'Ubicación GPS', 'Archivo de la foto'].map(campo => (
                <li key={campo} className="flex items-center gap-1.5"><Check className="h-3.5 w-3.5 shrink-0 text-ok" aria-hidden="true" />{campo}</li>
              ))}
            </ul>

          </div>

          {/* PANEL DE MONITOREO SUPERVISOR (REGRESA A LA REGLA 8) */}
          {!esPersonalTerreno(userRole) && (
            <div className="bg-surface-raised p-5 rounded-[var(--radius-card)] border border-line space-y-4">
              <h3 className="text-xs font-bold text-ok block border-b border-line pb-2 flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" /> Revisión del supervisor
              </h3>

              <div className="space-y-3 text-xs">
                {/* Cuadros Rápidos de Estado */}
                <div className="space-y-2">
                  <div className="flex justify-between items-center text-ink-muted">
                    <span>Evidencias Pendientes de Firma:</span>
                    <span className="text-warn font-bold">{assets.filter(a => a.estado === 'Requiere revisión' || a.estado === 'Cargada').length}</span>
                  </div>
                  <div className="flex justify-between items-center text-ink-muted">
                    <span>Activos Incompletos:</span>
                    <span className="text-danger font-bold">{assets.filter(a => a.estado === 'Incompleta' || a.estado === 'Pendiente').length}</span>
                  </div>
                  <div className="flex justify-between items-center text-ink-muted">
                    <span>Técnicos con Carga Pendiente:</span>
                    <span className="text-info font-bold">2</span>
                  </div>
                </div>

                {/* Listado de técnicos pendientes */}
                <div className="bg-surface p-3 rounded-[var(--radius-control)] border border-line space-y-2 text-xs">
                  <span className="text-ink-muted font-bold text-xs block">Alertas de Carga Operativa</span>
                  <div className="flex justify-between items-center bg-surface-raised px-2 py-1.5 rounded border border-line">
                    <span className="text-ink">Víctor León</span>
                    <span className="bg-warn/10 text-warn px-1.5 rounded">1 Pendiente</span>
                  </div>
                  <div className="flex justify-between items-center bg-surface-raised px-2 py-1.5 rounded border border-line">
                    <span className="text-ink">Rodrigo Cisterna</span>
                    <span className="bg-danger/10 text-danger px-1.5 rounded">1 Incompleta</span>
                  </div>
                </div>

                <div className="bg-warn/10 border border-warn/20 p-2.5 rounded-[var(--radius-control)] text-xs text-warn flex items-start gap-1.5">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-warn" />
                  <span>
                    La jefatura de O&amp;M necesita todas las evidencias aprobadas antes de cerrar esta OT de preventivo anual.
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* MODAL DETALLADO DE ACTIVO (VER PAQUETE) */}
      {modalOpen && selectedAsset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-surface border border-line rounded-[var(--radius-card)] w-full max-w-3xl shadow-2xl overflow-hidden flex flex-col max-h-[95vh] animate-fade-in">
            {/* Header */}
            <div className="bg-surface-raised p-4 border-b border-line flex justify-between items-center">
              <div>
                <span className="text-xs text-info bg-info/10 px-2.5 py-0.5 rounded border border-info/20 font-bold">Paquete de evidencia por activo</span>
                <h3 className="text-sm font-semibold text-ink mt-1">Activo: {selectedAsset} — Planta: Cantillana (OT: {selectedOtCode})</h3>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="text-ink-muted hover:text-ink p-1 rounded-lg border border-line hover:bg-surface-raised"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-5 overflow-y-auto space-y-5 flex-1 custom-scrollbar text-xs">
              
              {/* Fotos Antes / Después pares */}
              <div className="space-y-2">
                <span className="text-xs text-info font-semibold flex items-center gap-1">
                  <Camera className="h-4 w-4" aria-hidden="true" /> Pares antes / después (imágenes de ejemplo)
                </span>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {renderPhotoPlaceholder('antes', 'Fase 1: Antes de intervenir (Filtros Sucios)', tempAssetStatus)}
                  {renderPhotoPlaceholder('despues', 'Fase 2: Después de limpiar (Soplado y Reemplazo)', tempAssetStatus)}
                </div>
              </div>

              {/* Otras evidencias / Sincronización */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <span className="text-xs text-info font-semibold">Evidencias frontal y LED</span>
                  {renderPhotoPlaceholder('frontal', 'Estado LED / Indicadores Frontales', tempAssetStatus)}
                </div>
                <div className="space-y-2">
                  <span className="text-xs text-info font-semibold">Sincronización de parámetros</span>
                  {renderPhotoPlaceholder('app', 'Parámetros App Fabricante (RS485 Sinc)', tempAssetStatus)}
                </div>
              </div>

              {/* Checklist Asociado al Activo */}
              <div className="bg-surface-raised p-4 rounded-[var(--radius-control)] border border-line space-y-2">
                <span className="text-xs text-ink-muted font-bold block border-b border-line pb-1.5">Checklist asociado de terreno</span>
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between items-center p-1 hover:bg-surface rounded">
                    <span className="text-ink">Limpieza e inspección de gabinetes y celdas</span>
                    <span className="text-ok font-bold text-xs bg-ok/10 px-1.5 rounded">Completado</span>
                  </div>
                  <div className="flex justify-between items-center p-1 hover:bg-surface rounded">
                    <span className="text-ink">Revisión y soplado de rejillas de ventilación</span>
                    <span className="text-ok font-bold text-xs bg-ok/10 px-1.5 rounded">Completado</span>
                  </div>
                  <div className="flex justify-between items-center p-1 hover:bg-surface rounded">
                    <span className="text-ink">Registro de termografía infrarroja en interruptor principal AC</span>
                    <span className="text-ok font-bold text-xs bg-ok/10 px-1.5 rounded">Completado</span>
                  </div>
                  <div className="flex justify-between items-center p-1 hover:bg-surface rounded">
                    <span className="text-ink">Medición de torque y apriete de bornes de potencia</span>
                    <span className="text-warn font-bold text-xs bg-warn/10 px-1.5 rounded">No Aplica</span>
                  </div>
                </div>
              </div>

              {/* Observación y Auditoría */}
              <div className="space-y-2">
                <label className="text-xs text-ink-muted block font-bold">Observaciones del Técnico de Terreno</label>
                <textarea
                  value={tempAssetComment}
                  onChange={(e) => setTempAssetComment(e.target.value)}
                  className="w-full bg-surface-raised border border-line rounded-[var(--radius-control)] p-3 text-xs text-ink focus:border-indigo-500 outline-none h-20"
                ></textarea>
              </div>

              {/* Formulario Supervisor (Regla 8) */}
              {!esPersonalTerreno(userRole) && (
                <div className="bg-surface-raised p-4 rounded-[var(--radius-control)] border border-line space-y-3">
                  <span className="text-xs text-ok font-bold flex items-center gap-1">
                    <ShieldAlert className="h-4 w-4" /> PANEL DE AUDITORÍA SUPERVISOR O&amp;M
                  </span>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs text-ink-muted block">Cambiar Estado de la Evidencia</label>
                      <select
                        value={tempAssetStatus}
                        onChange={(e) => setTempAssetStatus(e.target.value)}
                        className="w-full bg-surface-raised border border-line rounded p-1.5 text-xs text-ink outline-none mt-1 focus:border-accent"
                      >
                        <option value="Aprobada">Aprobada (válida para el informe)</option>
                        <option value="Requiere revisión">Requiere revisión (Corrección en terreno)</option>
                        <option value="Rechazada">Rechazada (Insatisfactoria / Repetir)</option>
                        <option value="Incompleta">Incompleta (Faltan imágenes)</option>
                        <option value="Cargada">Cargada (Recibida desde móvil)</option>
                        <option value="Pendiente">Pendiente</option>
                      </select>
                    </div>
                    <div className="flex items-end">
                      <p className="text-xs text-ink-muted leading-relaxed">
                        *Al aprobar, estas fotos se inyectarán de forma automática en el SharePoint definitivo asociado al parque.
                      </p>
                    </div>
                  </div>
                </div>
              )}

            </div>

            {/* Footer */}
            <div className="bg-surface-raised p-4 border-t border-line flex justify-between items-center">
              <span className="text-xs text-ink-muted">Último cambio por supervisor: Hace 10 min</span>
              <div className="flex gap-2">
                <button
                  onClick={() => setModalOpen(false)}
                  className="px-3.5 py-1.5 border border-line hover:bg-surface rounded-[var(--radius-control)] text-ink-muted hover:text-ink text-xs transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleSaveAssetStatus}
                  className="px-4 py-1.5 bg-accent-strong hover:bg-accent text-slate-950 font-bold text-xs rounded-[var(--radius-control)] transition-all"
                >
                  Guardar Estado
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL MOCK DE IMPORTACIÓN DE EVIDENCIAS (REQUISITO 2, 3) */}
      {isImportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 animate-fade-in">
          <div className="bg-surface border border-line rounded-[var(--radius-card)] w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[95vh]">
            {/* Header */}
            <div className="bg-surface-raised p-4 border-b border-line flex justify-between items-center">
              <div className="flex items-center gap-2">
                <Upload className="h-5 w-5 text-info" />
                <div>
                  <h3 className="text-sm font-semibold text-ink">Importar Evidencias Externas</h3>
                  <span className="text-xs text-ink-muted block mt-0.5">Vía de adopción gradual O&amp;M</span>
                </div>
              </div>
              <button
                onClick={() => setIsImportModalOpen(false)}
                className="text-ink-muted hover:text-ink p-1 rounded-lg border border-line hover:bg-surface-raised"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Content */}
            <div className="p-5 overflow-y-auto space-y-4 flex-1 custom-scrollbar text-xs">
              <div className="bg-indigo-950/20 border border-info/20 p-3 rounded-[var(--radius-control)] text-xs text-info leading-normal flex items-start gap-2">
                <Info className="h-4 w-4 text-info shrink-0 mt-0.5" />
                <span>
                  Sube tus archivos capturados desde aplicaciones externas de fotos georreferenciadas. El sistema simulará la ingesta, lectura de metadatos GPS y los dejará en la bandeja sin clasificar.
                </span>
              </div>

              {/* Método de importación */}
              <div className="space-y-1.5">
                <label className="text-xs text-ink-muted font-bold block">Método de Captura Externa</label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'Fotos sueltas', desc: 'Fotos Individuales' },
                    { id: 'Carpeta', desc: 'Carpeta Ordenada' },
                    { id: 'ZIP', desc: 'ZIP Completo (.zip)' },
                    { id: 'App Externa', desc: 'Exportación App GPS' }
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setImportSourceType(m.id as any)}
                      className={`p-2.5 rounded-lg border text-center font-bold text-xs transition-all flex flex-col items-center justify-center gap-1 ${
                        importSourceType === m.id
                          ? 'bg-info/15 border-indigo-400 text-info'
                          : 'bg-surface-raised border-line text-ink-muted hover:text-ink'
                      }`}
                    >
                      <span>{m.desc}</span>
                      <span className="text-xs font-normal text-ink-muted">Vía {m.id}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* OT Asociada */}
              <div className="space-y-1.5">
                <label className="text-xs text-ink-muted font-bold block">Vincular a Orden de Trabajo (OT)</label>
                <select
                  value={importSelectedOt}
                  onChange={(e) => {
                    setImportSelectedOt(e.target.value);
                    const o = ots.find(ot => ot.codigo === e.target.value);
                    if (o) setImportSelectedPlanta(o.plantaNombre);
                  }}
                  className="w-full bg-surface-raised border border-line rounded-lg p-2 text-xs text-ink outline-none focus:border-indigo-500"
                >
                  <option value="">-- Dejar Sin Clasificar (No Vincular de Inmediato) --</option>
                  {ots.map((o) => (
                    <option key={o.codigo} value={o.codigo} className="bg-surface-raised text-ink font-mono">
                      {o.codigo} - {o.plantaNombre} ({o.tipo})
                    </option>
                  ))}
                </select>
              </div>

              {/* Campos Avanzados si es Supervisor o si quiere clasificar ya */}
              <div className="border-t border-slate-855 pt-3.5 space-y-3.5">
                <div className="flex justify-between items-center pb-1">
                  <span className="text-xs text-ink-muted font-bold">Asignaciones Iniciales</span>
                  <span className="text-xs text-ink-muted bg-surface-raised px-2 py-0.5 rounded border border-line">
                    {esPersonalTerreno(userRole) ? 'Campos Simplificados' : 'Consola Avanzada'}
                  </span>
                </div>

                {/* Campos para Supervisor / Avanzado */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label className="text-xs text-ink-muted block">Técnico Responsable</label>
                    <input
                      type="text"
                      disabled={esPersonalTerreno(userRole)}
                      value={importTecnico}
                      onChange={(e) => setImportTecnico(e.target.value)}
                      className="w-full bg-surface-raised border border-line rounded-lg p-2 text-xs text-ink outline-none disabled:opacity-60 disabled:cursor-not-allowed"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs text-ink-muted block">Identificador Activo</label>
                    <input
                      type="text"
                      placeholder="Ej: INV-02"
                      value={importActivo}
                      onChange={(e) => setImportActivo(e.target.value)}
                      className="w-full bg-surface-raised border border-line rounded-lg p-2 text-xs text-ink outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label className="text-xs text-ink-muted block">Tipo de Evidencia</label>
                    <select
                      value={importEvidenceType}
                      onChange={(e) => setImportEvidenceType(e.target.value as any)}
                      className="w-full bg-surface-raised border border-line rounded-lg p-2 text-xs text-ink outline-none focus:border-indigo-500"
                    >
                      <option value="before">Antes de intervención (Sucio)</option>
                      <option value="during">Durante la intervención</option>
                      <option value="after">Después de intervenir (Limpio)</option>
                      <option value="hse">Firma Seguridad / HSE</option>
                      <option value="spare">Repuestos / Materiales Usados</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs text-ink-muted block">Checklist Asociado (Opcional)</label>
                    <input
                      type="text"
                      placeholder="Ej: Limpieza de celdas"
                      value={importChecklist}
                      onChange={(e) => setImportChecklist(e.target.value)}
                      className="w-full bg-surface-raised border border-line rounded-lg p-2 text-xs text-ink outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs text-ink-muted block">Simular cantidad de fotos capturadas</label>
                  <input
                    type="range"
                    min="1"
                    max="6"
                    value={importFilesCount}
                    onChange={(e) => setImportFilesCount(parseInt(e.target.value))}
                    className="w-full h-1.5 bg-surface-raised rounded-lg appearance-none cursor-pointer accent-indigo-500"
                  />
                  <div className="flex justify-between text-xs text-ink-muted font-bold px-1 mt-1">
                    <span>1 Foto</span>
                    <span className="text-info font-semibold">{importFilesCount} fotos a importar (simulado)</span>
                    <span>6 Fotos</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="bg-surface-raised p-4 border-t border-line flex justify-between items-center">
              <span className="text-xs text-ink-muted">Importación simulada: no se suben archivos reales</span>
              <div className="flex gap-2">
                <button
                  disabled={isImporting}
                  onClick={() => setIsImportModalOpen(false)}
                  className="px-3.5 py-1.5 border border-line hover:bg-surface rounded-[var(--radius-control)] text-ink-muted hover:text-ink text-xs transition-colors disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  disabled={isImporting}
                  onClick={handleImportExternal}
                  className="px-4 py-1.5 bg-accent-strong hover:bg-accent text-slate-950 font-semibold text-xs rounded-[var(--radius-control)] transition-all flex items-center gap-1  disabled:opacity-50"
                >
                  {isImporting ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      Analizando archivos...
                    </>
                  ) : (
                    <>
                      <Upload className="h-3.5 w-3.5" />
                      Sincronizar e Importar
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE CLASIFICACIÓN / VINCULACIÓN DE EVIDENCIAS (REQUISITOS 5, 6, 7) */}
      {isClassifyModalOpen && selectedExternalEvidence && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 animate-fade-in">
          <div className="bg-surface border border-line rounded-[var(--radius-card)] w-full max-w-xl shadow-2xl overflow-hidden flex flex-col max-h-[95vh]">
            {/* Header */}
            <div className="bg-surface-raised p-4 border-b border-line flex justify-between items-center">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-info" />
                <div>
                  <h3 className="text-sm font-semibold text-ink">Consola de Clasificación y Auditoría</h3>
                  <span className="text-xs text-info block mt-0.5">Vincular evidencia externa a OT</span>
                </div>
              </div>
              <button
                onClick={() => {
                  setIsClassifyModalOpen(false);
                  setSelectedExternalEvidence(null);
                }}
                className="text-ink-muted hover:text-ink p-1 rounded-lg border border-line hover:bg-surface-raised"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Content */}
            <div className="p-5 overflow-y-auto space-y-4 flex-1 custom-scrollbar text-xs">
              
              {/* Información de archivo */}
              <div className="bg-surface-raised p-3.5 rounded-[var(--radius-control)] border border-line space-y-1.5">
                <span className="text-xs text-ink-muted block">Archivo Original Recibido</span>
                <div className="text-xs text-ink font-bold font-mono">{selectedExternalEvidence.fileName}</div>
                <div className="grid grid-cols-2 gap-2 text-xs text-ink-muted pt-1 border-t border-line">
                  <div>
                    <span className="text-ink-muted block text-xs">Origen</span>
                    <span>{selectedExternalEvidence.sourceType}</span>
                  </div>
                  <div>
                    <span className="text-ink-muted block text-xs">Fecha de importación</span>
                    <span>{selectedExternalEvidence.importDate}</span>
                  </div>
                </div>
              </div>

              {/* SUGERENCIAS DE IA / CLASIFICACIÓN SISTEMA CON ACCIÓN CLICKEABLE (REQUISITO 6) */}
              {selectedExternalEvidence.sugerencias && (
                <div className="bg-indigo-950/20 border border-info/30 p-3.5 rounded-[var(--radius-control)] text-xs text-info space-y-2">
                  <div className="flex items-center gap-1.5 text-ink font-semibold text-xs">
                    <Sparkles className="h-4 w-4 text-info shrink-0" /> SUGERENCIA DE CLASIFICACIÓN DETECTADA:
                  </div>
                  <p className="text-ink leading-normal">{selectedExternalEvidence.sugerencias.motivo}</p>
                  
                  <button
                    type="button"
                    onClick={handleApplySuggestions}
                    className="bg-surface-raised hover:bg-line/60 text-ink font-semibold px-3 py-1.5 rounded-lg border border-line transition-all text-xs flex items-center justify-center gap-1 w-full"
                  >
                    Aplicar clasificación sugerida por el sistema
                  </button>
                </div>
              )}

              {/* Formulario de Clasificación */}
              <div className="space-y-3.5 border-t border-line pt-3.5">
                <span className="text-xs text-ink-muted font-semibold block">Datos para ordenar la evidencia</span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label className="text-xs text-ink-muted block">Asociar a OT de Destino</label>
                    <select
                      value={classifyOt}
                      onChange={(e) => {
                        setClassifyOt(e.target.value);
                        const o = ots.find(ot => ot.codigo === e.target.value);
                        if (o) setClassifyPlanta(o.plantaNombre);
                      }}
                      className="w-full bg-surface-raised border border-line rounded-lg p-2 text-xs text-ink outline-none focus:border-indigo-500"
                    >
                      <option value="">-- Dejar sin vincular --</option>
                      {ots.map((o) => (
                        <option key={o.codigo} value={o.codigo} className="bg-surface-raised text-ink font-mono">
                          {o.codigo} - {o.plantaNombre}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs text-ink-muted block">Planta / Parque</label>
                    <input
                      type="text"
                      disabled
                      value={classifyPlanta}
                      onChange={(e) => setClassifyPlanta(e.target.value)}
                      className="w-full bg-surface-raised border border-line rounded-lg p-2 text-xs text-ink-muted outline-none opacity-70"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label className="text-xs text-ink-muted block">Identificador Activo</label>
                    <input
                      type="text"
                      placeholder="Ej: INV-02"
                      value={classifyActivo}
                      onChange={(e) => setClassifyActivo(e.target.value)}
                      className="w-full bg-surface-raised border border-line rounded-lg p-2 text-xs text-ink outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs text-ink-muted block">Fase de Evidencia</label>
                    <select
                      value={classifyType}
                      onChange={(e) => setClassifyType(e.target.value as any)}
                      className="w-full bg-surface-raised border border-line rounded-lg p-2 text-xs text-ink outline-none focus:border-indigo-500"
                    >
                      <option value="before">Antes de la intervención (Sucio)</option>
                      <option value="during">Durante el mantenimiento</option>
                      <option value="after">Después de la intervención (Limpio)</option>
                      <option value="hse">Firma Seguridad / HSE / LOTO</option>
                      <option value="spare">Repuestos / Materiales de reemplazo</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label className="text-xs text-ink-muted block">Checklist Relacionado (Opcional)</label>
                    <input
                      type="text"
                      placeholder="Ej: Soplado filtros"
                      value={classifyChecklist}
                      onChange={(e) => setClassifyChecklist(e.target.value)}
                      className="w-full bg-surface-raised border border-line rounded-lg p-2 text-xs text-ink outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs text-ink-muted block">Estado de Clasificación</label>
                    <select
                      value={classifyStatus}
                      onChange={(e) => setClassifyStatus(e.target.value)}
                      className="w-full bg-surface-raised border border-line rounded-lg p-2 text-xs text-ink outline-none mt-1 focus:border-indigo-500"
                    >
                      <option value="Sin clasificar">Sin clasificar (Permanecer en bandeja)</option>
                      <option value="Clasificada">Clasificada (Revisada, no aprobada)</option>
                      <option value="Vinculada a OT">Vinculada a OT (Pendiente aprobación)</option>
                      <option value="Requiere revisión">Requiere revisión (Enviar alerta a técnico)</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="bg-surface-raised p-4 border-t border-line flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
              <button
                type="button"
                onClick={handleReturnEvidence}
                className="px-3.5 py-1.5 bg-rose-950/30 hover:bg-rose-900 hover:text-ink text-danger font-bold text-xs rounded-[var(--radius-control)] border border-rose-900/40 transition-colors flex items-center justify-center gap-1.5"
              >
                <ThumbsDown className="h-4 w-4" /> Devolver a Técnico
              </button>
              
              <div className="flex gap-2 justify-end">
                <button
                  onClick={() => {
                    setIsClassifyModalOpen(false);
                    setSelectedExternalEvidence(null);
                  }}
                  className="px-3.5 py-1.5 border border-line hover:bg-surface rounded-[var(--radius-control)] text-ink-muted hover:text-ink text-xs transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={() => handleSaveClassification(false)}
                  className="px-3.5 py-1.5 bg-surface hover:bg-surface-raised border border-line text-info font-bold text-xs rounded-[var(--radius-control)] transition-all"
                >
                  Guardar
                </button>
                <button
                  onClick={() => handleSaveClassification(true)}
                  className="px-4 py-1.5 bg-accent-strong hover:bg-accent text-slate-950 font-semibold text-xs rounded-[var(--radius-control)] transition-all flex items-center gap-1 "
                >
                  <CheckCircle2 className="h-4 w-4" /> Aprobar e Integrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
