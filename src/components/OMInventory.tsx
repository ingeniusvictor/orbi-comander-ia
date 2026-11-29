import Button from './ui/Button';
import Tabs from './ui/Tabs';
import React, { useState, useEffect } from 'react';
import { notify } from './Toaster';
import { 
  Boxes, 
  Search, 
  Filter, 
  Upload, 
  Download, 
  AlertTriangle, 
  TrendingDown, 
  TrendingUp, 
  ArrowRightLeft, 
  Trash2, 
  PlusCircle, 
  Check, 
  Info, 
  ChevronRight, 
  X, 
  FileSpreadsheet, 
  HelpCircle, 
  RefreshCw, 
  Sparkles,
  Layers,
  Database,
  Building,
  ArrowRight,
  User,
  Wrench,
  Tag,
  ShieldCheck,
  Zap
} from 'lucide-react';
import { 
  OMInventoryItem, 
  OMInventoryMovement, 
  OT, 
  Planta 
} from '../types';
import { 
  loadInventory, 
  saveInventory, 
  loadInventoryMovements, 
  saveInventoryMovements 
} from '../data/db';
import { SYNC_EVENTS } from '../data/serverSync';

interface OMInventoryProps {
  ots: OT[];
  plantas: Planta[];
  userRole: string;
  activeUserName: string;
  onAddAuditLog: (
    action: string,
    origin: string,
    otCode?: string,
    plantaName?: string,
    comment?: string,
    criticality?: 'Baja' | 'Media' | 'Alta' | 'Crítica'
  ) => void;
}

export default function OMInventory({ 
  ots = [], 
  plantas = [], 
  userRole, 
  activeUserName, 
  onAddAuditLog 
}: OMInventoryProps) {
  // Load states from localStorage
  const [inventory, setInventory] = useState<OMInventoryItem[]>([]);
  const [movements, setMovements] = useState<OMInventoryMovement[]>([]);
  
  // Navigation inside Inventory
  const [activeTab, setActiveTab] = useState<'stock' | 'movements' | 'alerts' | 'excel'>('stock');
  
  // Filters
  const [selectedPlanta, setSelectedPlanta] = useState<string>('Todas');
  const [selectedCategoria, setSelectedCategoria] = useState<string>('Todas');
  const [searchTerm, setSearchTerm] = useState<string>('');
  
  // Modals & New Item / Movement states
  const [isNewItemModalOpen, setIsNewItemModalOpen] = useState(false);
  const [isManualMovementModalOpen, setIsManualMovementModalOpen] = useState(false);
  
  // Excel Import Wizard states
  const [excelStep, setExcelStep] = useState<1 | 2 | 3 | 4>(1);
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [excelDragActive, setExcelDragActive] = useState(false);
  const [excelMapping, setExcelMapping] = useState({
    codigo: 'CODIGO_ITEM',
    descripcion: 'DESCRIPCION_ITEM',
    stock: 'STOCK_FISICO',
    planta: 'CENTRO_PLANTA'
  });
  
  // Simulated Excel rows
  const [simulatedExcelRows, setSimulatedExcelRows] = useState<any[]>([]);
  const [comparisonResults, setComparisonResults] = useState<any[]>([]);

  // Forms
  const [newItem, setNewItem] = useState<Partial<OMInventoryItem>>({
    codigo: '',
    descripcion: '',
    plantaId: '',
    bodegaUbicacion: '',
    categoria: 'Inversores',
    unidad: 'Unidad',
    stockActual: 0,
    stockMinimo: 5,
    criticidad: 'Media',
    proveedor: '',
  });

  const [newMovement, setNewMovement] = useState({
    itemCodigo: '',
    tipoMovimiento: 'Ingreso de repuesto' as any,
    cantidad: 1,
    otAsociada: '',
    observacion: '',
    plantaDestinoId: '' // used for transfers
  });

  // Load inventory on mount y cada vez que llegan cambios de otros usuarios desde el servidor (17A)
  useEffect(() => {
    const reload = () => {
      setInventory(loadInventory());
      setMovements(loadInventoryMovements());
    };
    reload();
    window.addEventListener(SYNC_EVENTS.COLLECTIONS_UPDATED, reload);
    return () => window.removeEventListener(SYNC_EVENTS.COLLECTIONS_UPDATED, reload);
  }, []);

  // Sync state back to localStorage
  const updateInventoryState = (newInv: OMInventoryItem[]) => {
    setInventory(newInv);
    saveInventory(newInv);
  };

  const updateMovementsState = (newMovs: OMInventoryMovement[]) => {
    setMovements(newMovs);
    saveInventoryMovements(newMovs);
  };

  // Check and process Corrective OTs to see if we should auto-register mock consumption
  // In a real system, this is a background sync or done on trigger. We will check if there are 
  // corrective OTs with repuestos that do NOT have a corresponding movement yet.
  const handleAutoSyncCorrectives = () => {
    const currentInventory = [...inventory];
    const currentMovements = [...movements];
    let updated = false;

    // Filter corrective OTs that are Cerrada/Finalizada or in execution
    const correctiveOts = ots.filter(ot => 
      ot.tipo === 'Correctiva' && 
      ot.repuestosRequeridos && 
      ot.repuestosRequeridos.length > 0
    );

    correctiveOts.forEach(ot => {
      ot.repuestosRequeridos?.forEach(repName => {
        // Find if we already have a logged movement for this specific OT and repuesto
        const alreadyLogged = currentMovements.some(m => 
          m.otAsociada === ot.codigo && 
          (m.itemDescripcion === repName || m.itemCodigo.includes(ot.plantaId))
        );

        if (!alreadyLogged) {
          // Attempt to find matching item in inventory for this plant
          let invItem = currentInventory.find(item => 
            item.plantaId === ot.plantaId && 
            (item.descripcion.toLowerCase().includes(repName.toLowerCase()) || 
             repName.toLowerCase().includes(item.categoria.toLowerCase()))
          );

          // Fallback: match by description anywhere or just find first available for that plant
          if (!invItem) {
            invItem = currentInventory.find(item => item.plantaId === ot.plantaId);
          }

          if (invItem) {
            const qty = 1; // Default mock quantity
            const stockAnterior = invItem.stockActual;
            const stockFinal = Math.max(0, stockAnterior - qty);

            // Deduct stock
            invItem.stockActual = stockFinal;
            invItem.estado = stockFinal === 0 
              ? 'Sin Stock' 
              : stockFinal <= invItem.stockMinimo 
                ? 'Bajo Mínimo' 
                : 'Disponible';
            invItem.ultimaActualizacion = new Date().toISOString().replace('T', ' ').substring(0, 16);

            // Register movement
            const newMov: OMInventoryMovement = {
              id: `MOV-AUTO-${Math.random().toString(36).substring(2, 9).toUpperCase()}`,
              itemCodigo: invItem.codigo,
              itemDescripcion: invItem.descripcion,
              plantaId: invItem.plantaId,
              plantaNombre: invItem.plantaNombre,
              tipoMovimiento: 'Consumo por OT',
              otAsociada: ot.codigo,
              tecnico: ot.responsable || 'Técnico de Terreno',
              cantidad: qty,
              stockAnterior,
              stockFinal,
              fecha: new Date().toISOString().replace('T', ' ').substring(0, 16),
              observacion: `Consumo automático mock detectado desde la OT Correctiva ${ot.codigo} (Recursos).`
            };

            currentMovements.unshift(newMov);
            updated = true;

            onAddAuditLog(
              'Consumo Automático O&M',
              'Inventario O&M',
              ot.codigo,
              ot.plantaNombre,
              `Se debitó automáticamente 1 unidad de "${invItem.descripcion}" por uso en la OT Correctiva ${ot.codigo}.`,
              'Media'
            );
          }
        }
      });
    });

    if (updated) {
      updateInventoryState(currentInventory);
      updateMovementsState(currentMovements);
      notify('Sincronización con OTs finalizada. Se detectaron y procesaron nuevos consumos de repuestos.');
    } else {
      notify('Inventario al día. No se encontraron nuevos consumos pendientes de registrar.');
    }
  };

  // Helper to get alerts
  const getAlertsList = () => {
    const list: { type: string; title: string; desc: string; severity: 'high' | 'medium' | 'low'; action?: string }[] = [];
    
    inventory.forEach(item => {
      if (item.stockActual === 0) {
        list.push({
          type: 'STOCK_CERO',
          title: `Stock en cero: ${item.codigo}`,
          desc: `El repuesto "${item.descripcion}" de la planta ${item.plantaNombre} no tiene disponibilidad física.`,
          severity: item.criticidad === 'Crítica' || item.criticidad === 'Alta' ? 'high' : 'medium'
        });
      } else if (item.stockActual <= item.stockMinimo) {
        list.push({
          type: 'STOCK_BAJO',
          title: `Stock bajo mínimo: ${item.codigo}`,
          desc: `La cantidad de "${item.descripcion}" (${item.stockActual} ${item.unidad}) es inferior al mínimo definido (${item.stockMinimo}).`,
          severity: 'medium'
        });
      }

      // Criticidad alta sin stock
      if ((item.criticidad === 'Crítica' || item.criticidad === 'Alta') && item.stockActual === 0) {
        list.push({
          type: 'CRITICO_SIN_DISP',
          title: `Repuesto crítico sin disponibilidad: ${item.codigo}`,
          desc: `ALERTA DE SEGURIDAD O&M: Se requiere stock de seguridad de "${item.descripcion}" en planta ${item.plantaNombre}.`,
          severity: 'high'
        });
      }
    });

    // Check last update neglect per plant (>30 days)
    const plantsList = ['Cantillana', 'Parral', 'Alhué', 'Venezia', 'Tricague'];
    plantsList.forEach(pName => {
      const plantItems = inventory.filter(item => item.plantaNombre === pName);
      if (plantItems.length > 0) {
        // Find newest update date
        const dates = plantItems.map(item => new Date(item.ultimaActualizacion).getTime());
        const newest = Math.max(...dates);
        const diffDays = (new Date().getTime() - newest) / (1000 * 3600 * 24);
        if (diffDays > 30) {
          list.push({
            type: 'SIN_ACTUALIZACION_MENSUAL',
            title: `Planta sin actualización mensual: ${pName}`,
            desc: `Los registros de inventario de ${pName} no han recibido ajustes Excel en los últimos ${Math.round(diffDays)} días.`,
            severity: 'high'
          });
        }
      }
    });

    // Consumos sin OT asociada
    movements.forEach(m => {
      if (m.tipoMovimiento === 'Consumo por OT' && !m.otAsociada) {
        list.push({
          type: 'CONSUMO_SIN_OT',
          title: `Consumo sin OT registrada: ${m.id}`,
          desc: `Se registró salida de "${m.itemDescripcion}" en ${m.plantaNombre} por cantidad ${m.cantidad} sin ingresar el código correlativo de OT.`,
          severity: 'medium'
        });
      }
    });

    // Alerta por Diferencias pendientes (en conciliación)
    const hasUnreconciledItems = inventory.some(item => item.estado === 'Requiere Revisión' || item.stockActual <= item.stockMinimo / 2);
    if (hasUnreconciledItems) {
      list.push({
        type: 'DIFERENCIAS_PENDIENTES',
        title: 'Diferencias físicas pendientes de conciliación',
        desc: 'Se detectaron discrepancias entre conteos físicos parciales y el stock teórico. Se requiere ejecutar Conciliación por Carga Excel en la planta Parral.',
        severity: 'medium'
      });
    }

    return list;
  };

  const activeAlerts = getAlertsList();

  // Handle Add New Item
  const handleCreateNewItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItem.codigo || !newItem.descripcion || !newItem.plantaId) {
      notify('Por favor complete los campos obligatorios.');
      return;
    }

    const pl = plantas.find(p => p.id === newItem.plantaId);
    const plName = pl ? pl.name : 'Planta O&M';

    const createdItem: OMInventoryItem = {
      id: newItem.codigo.trim().toUpperCase(),
      codigo: newItem.codigo.trim().toUpperCase(),
      descripcion: newItem.descripcion.trim(),
      plantaId: newItem.plantaId,
      plantaNombre: plName,
      bodegaUbicacion: newItem.bodegaUbicacion || `Bodega Móvil ${plName}`,
      categoria: (newItem.categoria || 'Consumibles eléctricos') as any,
      unidad: newItem.unidad || 'Unidad',
      stockActual: Number(newItem.stockActual) || 0,
      stockMinimo: Number(newItem.stockMinimo) || 5,
      criticidad: (newItem.criticidad || 'Media') as any,
      proveedor: newItem.proveedor || 'Proveedor Autorizado',
      ultimaActualizacion: new Date().toISOString().replace('T', ' ').substring(0, 16),
      estado: Number(newItem.stockActual) === 0 
        ? 'Sin Stock' 
        : (Number(newItem.stockActual) <= (newItem.stockMinimo || 5)) 
          ? 'Bajo Mínimo' 
          : 'Disponible'
    };

    // Check if code already exists
    if (inventory.some(item => item.codigo === createdItem.codigo)) {
      notify(`El código de ítem "${createdItem.codigo}" ya existe en el inventario.`);
      return;
    }

    const updatedInv = [createdItem, ...inventory];
    updateInventoryState(updatedInv);
    setIsNewItemModalOpen(false);

    // Add Audit Log
    onAddAuditLog(
      'Ingreso Catálogo Inventario',
      'Inventario O&M',
      undefined,
      plName,
      `Se agregó el nuevo ítem "${createdItem.descripcion}" (${createdItem.codigo}) al catálogo de repuestos de ${plName}.`,
      'Baja'
    );

    // Reset form
    setNewItem({
      codigo: '',
      descripcion: '',
      plantaId: '',
      bodegaUbicacion: '',
      categoria: 'Inversores',
      unidad: 'Unidad',
      stockActual: 0,
      stockMinimo: 5,
      criticidad: 'Media',
      proveedor: '',
    });
  };

  // Handle Manual Movement Registration
  const handleRegisterManualMovement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMovement.itemCodigo || newMovement.cantidad <= 0) {
      notify('Seleccione un repuesto y defina una cantidad mayor a cero.');
      return;
    }

    const item = inventory.find(i => i.codigo === newMovement.itemCodigo);
    if (!item) return;

    let stockAnterior = item.stockActual;
    let stockFinal = stockAnterior;
    let valid = true;

    if (newMovement.tipoMovimiento === 'Consumo por OT' || newMovement.tipoMovimiento === 'Baja por daño') {
      if (stockAnterior < newMovement.cantidad) {
        notify(`No hay stock suficiente. Stock disponible: ${stockAnterior} ${item.unidad}.`);
        valid = false;
      } else {
        stockFinal = stockAnterior - newMovement.cantidad;
      }
    } else if (newMovement.tipoMovimiento === 'Ingreso de repuesto' || newMovement.tipoMovimiento === 'Ajuste mensual Excel') {
      stockFinal = stockAnterior + newMovement.cantidad;
    } else if (newMovement.tipoMovimiento === 'Traslado entre plantas') {
      if (!newMovement.plantaDestinoId) {
        notify('Debe seleccionar la planta de destino para el traslado.');
        valid = false;
      } else if (stockAnterior < newMovement.cantidad) {
        notify(`No hay stock suficiente para trasladar. Stock disponible: ${stockAnterior} ${item.itemCodigo || item.unidad}.`);
        valid = false;
      } else {
        stockFinal = stockAnterior - newMovement.cantidad;
      }
    }

    if (!valid) return;

    // Apply change to origin item
    const currentInventory = [...inventory];
    const itemIndex = currentInventory.findIndex(i => i.codigo === item.codigo);
    
    currentInventory[itemIndex] = {
      ...item,
      stockActual: stockFinal,
      estado: stockFinal === 0 
        ? 'Sin Stock' 
        : stockFinal <= item.stockMinimo 
          ? 'Bajo Mínimo' 
          : 'Disponible',
      ultimaActualizacion: new Date().toISOString().replace('T', ' ').substring(0, 16)
    };

    // If transfer, increase stock at destination or create item
    let transferNote = '';
    if (newMovement.tipoMovimiento === 'Traslado entre plantas') {
      const destPlant = plantas.find(p => p.id === newMovement.plantaDestinoId);
      const destPlantName = destPlant ? destPlant.name : 'Planta de Destino';
      
      // Look for same item code template at destination
      // Typically, code includes plant, e.g. "INV-CANT-01" to "INV-ALHU-01"
      // We'll search for an item in the destination plant with similar description/category
      let destItemIndex = currentInventory.findIndex(i => 
        i.plantaId === newMovement.plantaDestinoId && 
        i.descripcion.toLowerCase() === item.descripcion.toLowerCase()
      );

      if (destItemIndex !== -1) {
        const destItem = currentInventory[destItemIndex];
        const destStockAnt = destItem.stockActual;
        const destStockFin = destStockAnt + newMovement.cantidad;
        
        currentInventory[destItemIndex] = {
          ...destItem,
          stockActual: destStockFin,
          estado: destStockFin === 0 ? 'Sin Stock' : destStockFin <= destItem.stockMinimo ? 'Bajo Mínimo' : 'Disponible',
          ultimaActualizacion: new Date().toISOString().replace('T', ' ').substring(0, 16)
        };

        // Add destination movement
        const destMov: OMInventoryMovement = {
          id: `MOV-TR-${Math.random().toString(36).substring(2, 9).toUpperCase()}`,
          itemCodigo: destItem.codigo,
          itemDescripcion: destItem.descripcion,
          plantaId: destItem.plantaId,
          plantaNombre: destItem.plantaNombre,
          tipoMovimiento: 'Ingreso de repuesto',
          cantidad: newMovement.cantidad,
          stockAnterior: destStockAnt,
          stockFinal: destStockFin,
          fecha: new Date().toISOString().replace('T', ' ').substring(0, 16),
          observacion: `Recibido por traslado desde Planta ${item.plantaNombre}. Obs: ${newMovement.observacion}`
        };
        movements.unshift(destMov);
      } else {
        // Create new item entry at destination plant
        const newDestItemCode = `${item.codigo.split('-')[0]}-${destPlantName.substring(0, 4).toUpperCase()}-${Math.floor(10 + Math.random() * 90)}`;
        const newDestItem: OMInventoryItem = {
          id: newDestItemCode,
          codigo: newDestItemCode,
          descripcion: item.descripcion,
          plantaId: newMovement.plantaDestinoId,
          plantaNombre: destPlantName,
          bodegaUbicacion: `Bodega Central ${destPlantName}`,
          categoria: item.categoria,
          unidad: item.unidad,
          stockActual: newMovement.cantidad,
          stockMinimo: item.stockMinimo,
          criticidad: item.criticidad,
          proveedor: item.proveedor,
          ultimaActualizacion: new Date().toISOString().replace('T', ' ').substring(0, 16),
          estado: 'Disponible'
        };
        currentInventory.push(newDestItem);
      }
      transferNote = ` Trasladado a planta ${destPlantName}.`;
    }

    const createdMovement: OMInventoryMovement = {
      id: `MOV-M-${Math.random().toString(36).substring(2, 9).toUpperCase()}`,
      itemCodigo: item.codigo,
      itemDescripcion: item.descripcion,
      plantaId: item.plantaId,
      plantaNombre: item.plantaNombre,
      tipoMovimiento: newMovement.tipoMovimiento,
      otAsociada: newMovement.otAsociada || undefined,
      tecnico: activeUserName,
      cantidad: newMovement.cantidad,
      stockAnterior,
      stockFinal,
      fecha: new Date().toISOString().replace('T', ' ').substring(0, 16),
      observacion: `${newMovement.observacion}${transferNote}`.trim() || 'Movimiento registrado manualmente.'
    };

    const updatedMovements = [createdMovement, ...movements];
    
    updateInventoryState(currentInventory);
    updateMovementsState(updatedMovements);
    setIsManualMovementModalOpen(false);

    // Audit Log
    onAddAuditLog(
      'Movimiento Manual Inventario',
      'Inventario O&M',
      newMovement.otAsociada || undefined,
      item.plantaNombre,
      `Se registró un movimiento de tipo "${newMovement.tipoMovimiento}" para el repuesto "${item.descripcion}" (Cant: ${newMovement.cantidad}). Stock anterior: ${stockAnterior} → Final: ${stockFinal}.`,
      'Media'
    );

    // Reset Form
    setNewMovement({
      itemCodigo: '',
      tipoMovimiento: 'Ingreso de repuesto',
      cantidad: 1,
      otAsociada: '',
      observacion: '',
      plantaDestinoId: ''
    });
  };

  // Drag and Drop simulation for Excel
  const handleExcelDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setExcelDragActive(true);
    } else if (e.type === "dragleave") {
      setExcelDragActive(false);
    }
  };

  const handleExcelDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setExcelDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processExcelSimulatedFile(e.dataTransfer.files[0]);
    }
  };

  const handleExcelFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processExcelSimulatedFile(e.target.files[0]);
    }
  };

  // Build simulated Excel contents based on active inventory with some changes
  const processExcelSimulatedFile = (file: File) => {
    setExcelFile(file);
    
    // Generate simulated rows: some matching, some with differences (income/consumption), one completely new item, one low stock
    const rows = [
      // Cantillana match with income (difference)
      { CODIGO_ITEM: 'INV-CANT-01', DESCRIPCION_ITEM: 'Fusible de Inversor Central 250A 1000V', STOCK_FISICO: 10, CENTRO_PLANTA: 'Cantillana', PROVEEDOR: 'Sungevity', MINIMO: 5 },
      // Parral match without movement (no diff)
      { CODIGO_ITEM: 'INV-PARR-01', DESCRIPCION_ITEM: 'Filtro de Aire Inversor Central SG3125', STOCK_FISICO: 12, CENTRO_PLANTA: 'Parral', PROVEEDOR: 'Sungrow', MINIMO: 10 },
      // Alhue match with consumption (diff)
      { CODIGO_ITEM: 'COM-ALHU-01', DESCRIPCION_ITEM: 'Switch Ethernet Industrial 8 Puertos', STOCK_FISICO: 1, CENTRO_PLANTA: 'Alhué', PROVEEDOR: 'Moxa', MINIMO: 3 },
      // Venezia match with low stock (diff/critical check)
      { CODIGO_ITEM: 'CON-VENE-01', DESCRIPCION_ITEM: 'Conectores MC4 Especiales 1500V', STOCK_FISICO: 10, CENTRO_PLANTA: 'Venezia', PROVEEDOR: 'Staubli', MINIMO: 30 },
      // Completely new item in Tricague
      { CODIGO_ITEM: 'FUS-TRIC-99', DESCRIPCION_ITEM: 'Fusible Ultra Rápido NH00 160A', STOCK_FISICO: 8, CENTRO_PLANTA: 'Tricague', PROVEEDOR: 'Siba Fuses', MINIMO: 4 },
      // Requiere revisión (extreme discrepancy)
      { CODIGO_ITEM: 'CNS-TRIC-01', DESCRIPCION_ITEM: 'Cinta Aisladora 3M Super 33+', STOCK_FISICO: 150, CENTRO_PLANTA: 'Tricague', PROVEEDOR: '3M', MINIMO: 10 }
    ];

    setSimulatedExcelRows(rows);
    setExcelStep(2);
  };

  // Compare Excel rows vs current inventory
  const handleCompareExcel = () => {
    const results = simulatedExcelRows.map(row => {
      const match = inventory.find(i => i.codigo === row.CODIGO_ITEM);
      let diffType: 'Sin movimiento' | 'Consumo' | 'Ingreso' | 'Ítem nuevo' | 'Stock bajo' | 'Requiere revisión' = 'Sin movimiento';
      let qtyDiff = 0;
      
      if (!match) {
        diffType = 'Ítem nuevo';
        qtyDiff = row.STOCK_FISICO;
      } else {
        qtyDiff = row.STOCK_FISICO - match.stockActual;
        
        if (row.STOCK_FISICO > 100 && match.stockActual < 50) {
          // Simulated extreme discrepancy
          diffType = 'Requiere revisión';
        } else if (qtyDiff > 0) {
          diffType = 'Ingreso';
        } else if (qtyDiff < 0) {
          diffType = 'Consumo';
        } else if (row.STOCK_FISICO <= row.MINIMO) {
          diffType = 'Stock bajo';
        }
      }

      return {
        ...row,
        itemMatch: match,
        stockAnterior: match ? match.stockActual : 0,
        diferenciaText: diffType,
        qtyDiff
      };
    });

    setComparisonResults(results);
    setExcelStep(3);
  };

  // Apply simulated Excel changes to inventory
  const handleApplyExcelChanges = () => {
    const currentInventory = [...inventory];
    const currentMovements = [...movements];
    let appliedCount = 0;

    comparisonResults.forEach(res => {
      if (res.diferenciaText === 'Sin movimiento') return;

      const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 16);

      if (res.diferenciaText === 'Ítem nuevo') {
        const destPlant = plantas.find(p => p.name === res.CENTRO_PLANTA);
        const newItem: OMInventoryItem = {
          id: res.CODIGO_ITEM,
          codigo: res.CODIGO_ITEM,
          descripcion: res.DESCRIPCION_ITEM,
          plantaId: destPlant ? destPlant.id : 'P10',
          plantaNombre: res.CENTRO_PLANTA,
          bodegaUbicacion: `Bodega Central ${res.CENTRO_PLANTA}`,
          categoria: 'Fusibles',
          unidad: 'Unidad',
          stockActual: res.STOCK_FISICO,
          stockMinimo: res.MINIMO,
          criticidad: 'Alta',
          proveedor: res.PROVEEDOR,
          ultimaActualizacion: nowStr,
          estado: 'Disponible'
        };

        currentInventory.push(newItem);

        // Movement record
        currentMovements.unshift({
          id: `MOV-EX-${Math.random().toString(36).substring(2, 9).toUpperCase()}`,
          itemCodigo: newItem.codigo,
          itemDescripcion: newItem.descripcion,
          plantaId: newItem.plantaId,
          plantaNombre: newItem.plantaNombre,
          tipoMovimiento: 'Ajuste mensual Excel',
          cantidad: res.STOCK_FISICO,
          stockAnterior: 0,
          stockFinal: res.STOCK_FISICO,
          fecha: nowStr,
          observacion: 'Carga inicial e ingreso de ítem nuevo mediante ajuste Excel mensual.'
        });
        appliedCount++;

      } else if (res.itemMatch) {
        const itemIndex = currentInventory.findIndex(i => i.codigo === res.itemMatch.codigo);
        const matchItem = currentInventory[itemIndex];
        const stockAnterior = matchItem.stockActual;
        const stockFinal = res.STOCK_FISICO;

        currentInventory[itemIndex] = {
          ...matchItem,
          stockActual: stockFinal,
          estado: stockFinal === 0 
            ? 'Sin Stock' 
            : stockFinal <= matchItem.stockMinimo 
              ? 'Bajo Mínimo' 
              : 'Disponible',
          ultimaActualizacion: nowStr
        };

        // Determine movement tag
        let movType: any = 'Ajuste mensual Excel';
        let detail = `Ajuste mensual Excel. Conciliación física.`;

        currentMovements.unshift({
          id: `MOV-EX-${Math.random().toString(36).substring(2, 9).toUpperCase()}`,
          itemCodigo: matchItem.codigo,
          itemDescripcion: matchItem.descripcion,
          plantaId: matchItem.plantaId,
          plantaNombre: matchItem.plantaNombre,
          tipoMovimiento: movType,
          cantidad: Math.abs(res.qtyDiff),
          stockAnterior,
          stockFinal,
          fecha: nowStr,
          observacion: `${detail} Diferencia física detectada: ${res.qtyDiff > 0 ? '+' : ''}${res.qtyDiff} u.`
        });
        appliedCount++;
      }
    });

    updateInventoryState(currentInventory);
    updateMovementsState(currentMovements);
    setExcelStep(4);

    onAddAuditLog(
      'Importación Excel Inventario',
      'Inventario O&M',
      undefined,
      'Varias Plantas',
      `Se procesó archivo de conciliación mensual Excel. Se aplicaron ${appliedCount} ajustes de stock en base de datos.`,
      'Alta'
    );
  };

  const handleResetExcelImport = () => {
    setExcelStep(1);
    setExcelFile(null);
    setSimulatedExcelRows([]);
    setComparisonResults([]);
  };

  // Filter Logic
  const filteredInventory = inventory.filter(item => {
    const matchPlanta = selectedPlanta === 'Todas' || item.plantaNombre === selectedPlanta || item.plantaId === selectedPlanta;
    const matchCategoria = selectedCategoria === 'Todas' || item.categoria === selectedCategoria;
    const matchSearch = item.codigo.toLowerCase().includes(searchTerm.toLowerCase()) || 
                        item.descripcion.toLowerCase().includes(searchTerm.toLowerCase()) || 
                        item.proveedor.toLowerCase().includes(searchTerm.toLowerCase());
    return matchPlanta && matchCategoria && matchSearch;
  });

  return (
    <div className="space-y-6">
      
      {/* ENCABEZADO DE SECCIÓN (la página ya tiene título: Órdenes de trabajo) */}
      <div className="flex flex-col items-start justify-between gap-4 lg:flex-row lg:items-end">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-ink">Inventario O&amp;M por planta</h2>
          <p className="mt-1 max-w-3xl text-sm text-ink-muted">
            Repuestos e insumos de cada planta, sus movimientos y alertas de stock. Los consumos de las OTs correctivas descuentan de la planta de la OT.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="ghost"
            icon={<RefreshCw />}
            onClick={handleAutoSyncCorrectives}
            title="Busca consumos de repuestos en OTs correctivas que aún no están en el inventario"
          >
            Revisar consumos de correctivas
          </Button>
          <Button
            icon={<ArrowRightLeft />}
            onClick={() => {
              if (inventory.length > 0) {
                setNewMovement(prev => ({ ...prev, itemCodigo: inventory[0].codigo }));
              }
              setIsManualMovementModalOpen(true);
            }}
          >
            Registrar movimiento
          </Button>
          <Button variant="primary" icon={<PlusCircle />} onClick={() => setIsNewItemModalOpen(true)}>
            Agregar repuesto
          </Button>
        </div>
      </div>

      <Tabs
        ariaLabel="Secciones del inventario"
        idPrefix="inventario"
        value={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'stock', label: 'Stock por planta', icon: <Database /> },
          { id: 'movements', label: 'Movimientos', icon: <ArrowRightLeft />, count: movements.length },
          { id: 'alerts', label: 'Alertas', icon: <AlertTriangle />, count: activeAlerts.length, alerta: true },
          { id: 'excel', label: 'Conciliación mensual (Excel)', icon: <FileSpreadsheet /> },
        ]}
      />

      {/* TAB CONTENT: STOCK POR PLANTA */}
      {activeTab === 'stock' && (
        <div className="space-y-4">
          
          {/* QUICK ALERTS TICKER */}
          {activeAlerts.filter(a => a.severity === 'high').length > 0 && (
            <div className="bg-danger/5 border border-danger/20 p-3 rounded-[var(--radius-control)] flex items-center justify-between gap-3 animate-fade-in">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
                <span className="shrink-0 text-sm font-semibold text-danger">{activeAlerts.filter(a => a.severity === 'high').length} alertas críticas:</span>
                <span className="min-w-0 truncate text-sm text-ink" title={activeAlerts.filter(a => a.severity === 'high').map(a => a.title).join(' · ')}>{activeAlerts.filter(a => a.severity === 'high').map(a => a.title).join(' · ')}</span>
              </div>
              <button 
                onClick={() => setActiveTab('alerts')}
                className="text-xs font-bold text-danger hover:underline shrink-0"
              >
                Ver Alertas
              </button>
            </div>
          )}

          {/* FILTERS BAR */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 bg-surface p-4 rounded-[var(--radius-control)] border border-line">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-ink-muted" />
              <input
                type="text"
                placeholder="Buscar por código, repuesto, proveedor..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-surface-raised border border-line rounded-lg py-2 pl-9 pr-4 text-xs text-ink focus:border-ok/50 outline-none"
              />
            </div>

            <div>
              <label className="text-xs text-ink-muted font-semibold block mb-1">Filtrar Planta</label>
              <select
                value={selectedPlanta}
                onChange={(e) => setSelectedPlanta(e.target.value)}
                className="w-full bg-surface-raised border border-line rounded-lg p-2 text-xs text-ink focus:border-accent outline-none"
              >
                <option value="Todas">Todas las Plantas</option>
                {plantas.map(p => (
                  <option key={p.id} value={p.name}>{p.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs text-ink-muted font-semibold block mb-1">Filtrar Categoría</label>
              <select
                value={selectedCategoria}
                onChange={(e) => setSelectedCategoria(e.target.value)}
                className="w-full bg-surface-raised border border-line rounded-lg p-2 text-xs text-ink focus:border-accent outline-none"
              >
                <option value="Todas">Todas las Categorías</option>
                <option value="Inversores">Inversores</option>
                <option value="CCTV / comunicaciones">CCTV / comunicaciones</option>
                <option value="Protecciones">Protecciones</option>
                <option value="Fusibles">Fusibles</option>
                <option value="Conectores">Conectores</option>
                <option value="Sensores">Sensores</option>
                <option value="Tracker">Tracker</option>
                <option value="Consumibles eléctricos">Consumibles eléctricos</option>
                <option value="Herramientas menores">Herramientas menores</option>
              </select>
            </div>

            <div className="flex items-end">
              <div className="text-right w-full">
                <span className="text-xs text-ink-muted block">Total filtrado</span>
                <span className="text-sm font-semibold text-ink">{filteredInventory.length} ítems</span>
              </div>
            </div>
          </div>

          {/* STOCK GRID */}
          <div className="bg-surface border border-line rounded-[var(--radius-control)] overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-raised border-b border-line text-ink-muted">
                <tr>
                  <th className="p-3 text-xs font-bold">Código / Repuesto</th>
                  <th className="p-3 text-xs font-bold">Planta</th>
                  <th className="p-3 text-xs font-bold">Categoría / Ubicación</th>
                  <th className="p-3 text-xs font-bold text-center">Stock Actual</th>
                  <th className="p-3 text-xs font-bold text-center">Mínimo</th>
                  <th className="p-3 text-xs font-bold text-center">Criticidad</th>
                  <th className="p-3 text-xs font-bold text-right">Actualizado</th>
                  <th className="p-3 text-xs font-bold text-center">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredInventory.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-ink-muted">
                      No se encontraron repuestos catalogados con los filtros seleccionados.
                    </td>
                  </tr>
                ) : (
                  filteredInventory.map(item => {
                    // Styles for states
                    const stateStyles = 
                      item.estado === 'Disponible' 
                        ? 'bg-ok/10 text-ok border-ok/20' 
                        : item.estado === 'Bajo Mínimo' 
                          ? 'bg-warn/10 text-warn border-warn/20' 
                          : 'bg-danger/10 text-danger border-danger/20';

                    const critStyles = 
                      item.criticidad === 'Crítica' 
                        ? 'bg-danger/10 text-danger border border-danger/25 font-bold'
                        : item.criticidad === 'Alta' 
                          ? 'bg-warn/10 text-warn' 
                          : 'bg-surface-raised text-ink-muted';

                    return (
                      <tr key={item.id} className="hover:bg-surface transition-colors">
                        <td className="p-3">
                          <div className="font-bold text-ink text-xs">{item.codigo}</div>
                          <div className="text-xs text-ink-muted max-w-[280px] truncate">{item.descripcion}</div>
                        </td>
                        <td className="p-3">
                          <span className="flex items-center gap-1">
                            <Building className="h-3 w-3 text-ink-muted" />
                            <span className="text-ink font-bold text-xs">{item.plantaNombre}</span>
                          </span>
                        </td>
                        <td className="p-3">
                          <div className="text-ink text-xs">{item.categoria}</div>
                          <div className="text-xs text-ink-muted truncate max-w-[200px]">{item.bodegaUbicacion}</div>
                        </td>
                        <td className="p-3 text-center">
                          <span className={`text-xs font-semibold px-2 py-1 rounded ${
                            item.stockActual === 0 
                              ? 'text-danger bg-danger/5' 
                              : item.stockActual <= item.stockMinimo 
                                ? 'text-warn bg-warn/5' 
                                : 'text-ok'
                          }`}>
                            {item.stockActual} <span className="text-xs font-normal text-ink-muted">{item.unidad}</span>
                          </span>
                        </td>
                        <td className="p-3 text-center text-ink-muted">
                          {item.stockMinimo} {item.unidad}
                        </td>
                        <td className="p-3 text-center">
                          <span className={`text-xs px-2 py-0.5 rounded ${critStyles}`}>
                            {item.criticidad}
                          </span>
                        </td>
                        <td className="p-3 text-right text-xs text-ink-muted">
                          {item.ultimaActualizacion}
                        </td>
                        <td className="p-3 text-center">
                          <span className={`whitespace-nowrap text-xs px-2 py-1 rounded border ${stateStyles}`}>
                            {item.estado}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

        </div>
      )}

      {/* TAB CONTENT: REGISTRO DE MOVIMIENTOS */}
      {activeTab === 'movements' && (
        <div className="space-y-4">
          
          <div className="flex items-center justify-between bg-surface p-4 rounded-[var(--radius-control)] border border-line">
            <div>
              <span className="text-xs text-ink-muted font-semibold block">Trazabilidad de Consumos & Entradas</span>
              <p className="text-xs text-ink">Detalle cronológico de todos los movimientos de repuestos registrados en el sistema de O&M.</p>
            </div>
            <div className="text-right">
              <span className="text-xs text-ink-muted block">Total registrados</span>
              <span className="text-sm font-semibold text-ink">{movements.length} transacciones</span>
            </div>
          </div>

          <div className="bg-surface border border-line rounded-[var(--radius-control)] overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-raised border-b border-line text-ink-muted">
                <tr>
                  <th className="p-3 text-xs font-bold">Fecha / ID Mov</th>
                  <th className="p-3 text-xs font-bold">Repuesto / Item</th>
                  <th className="p-3 text-xs font-bold">Planta</th>
                  <th className="p-3 text-xs font-bold text-center">Tipo Movimiento</th>
                  <th className="p-3 text-xs font-bold text-center">Cantidad</th>
                  <th className="p-3 text-xs font-bold text-center">Stock Traza</th>
                  <th className="p-3 text-xs font-bold">Detalle / OT Asociada</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {movements.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-ink-muted">
                      No se han registrado movimientos de inventario en este período.
                    </td>
                  </tr>
                ) : (
                  movements.map(mov => {
                    // Type styling
                    const typeColors = 
                      mov.tipoMovimiento === 'Consumo por OT' 
                        ? 'text-danger bg-danger/5 border-danger/10' 
                        : mov.tipoMovimiento === 'Ingreso de repuesto'
                          ? 'text-ok bg-ok/5 border-ok/10'
                          : mov.tipoMovimiento === 'Traslado entre plantas'
                            ? 'text-info bg-info/5 border-info/10'
                            : 'text-warn bg-warn/5 border-warn/10';

                    return (
                      <tr key={mov.id} className="hover:bg-surface transition-colors">
                        <td className="p-3">
                          <div className="font-bold text-ink text-xs">{mov.fecha}</div>
                          <div className="text-xs text-ink-muted">{mov.id}</div>
                        </td>
                        <td className="p-3">
                          <div className="font-bold text-ink text-xs">{mov.itemCodigo}</div>
                          <div className="text-xs text-ink-muted truncate max-w-[220px]">{mov.itemDescripcion}</div>
                        </td>
                        <td className="p-3">
                          <span className="text-ink font-bold text-xs">{mov.plantaNombre}</span>
                        </td>
                        <td className="p-3 text-center">
                          <span className={`text-xs px-2 py-1 rounded border ${typeColors}`}>
                            {mov.tipoMovimiento}
                          </span>
                        </td>
                        <td className="p-3 text-center font-bold text-ink">
                          {mov.tipoMovimiento === 'Consumo por OT' || mov.tipoMovimiento === 'Baja por daño' || mov.tipoMovimiento === 'Traslado entre plantas' ? '-' : '+'}{mov.cantidad}
                        </td>
                        <td className="p-3 text-center text-xs text-ink-muted">
                          {mov.stockAnterior} → <span className="text-ink font-bold">{mov.stockFinal}</span>
                        </td>
                        <td className="p-3">
                          {mov.otAsociada ? (
                            <div className="flex items-center gap-1.5 mb-1">
                              <span className="text-xs bg-ok/10 text-ok px-1.5 py-0.5 rounded border border-ok/20 font-bold">
                                OT: {mov.otAsociada}
                              </span>
                              {mov.tecnico && (
                                <span className="text-xs text-ink-muted flex items-center gap-1">
                                  <User className="h-2.5 w-2.5" /> {mov.tecnico}
                                </span>
                              )}
                            </div>
                          ) : (
                            mov.tecnico && (
                              <div className="text-xs text-ink-muted mb-1 flex items-center gap-1">
                                <User className="h-2.5 w-2.5" /> Registró: {mov.tecnico}
                              </div>
                            )
                          )}
                          <div className="text-xs text-ink-muted max-w-[320px] truncate" title={mov.observacion}>
                            {mov.observacion}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

        </div>
      )}

      {/* TAB CONTENT: ALERTAS DEL ECOSISTEMA */}
      {activeTab === 'alerts' && (
        <div className="space-y-4">
          
          <div className="bg-surface p-4 rounded-[var(--radius-control)] border border-line">
            <h3 className="text-xs font-bold text-ink">Tablero de Alertas Tempranas O&M</h3>
            <p className="text-xs text-ink-muted">Detección predictiva de quiebres de stock, abandono de actualización documental y discrepancias físicas.</p>
          </div>

          {activeAlerts.length === 0 ? (
            <div className="p-12 text-center bg-surface border border-line rounded-[var(--radius-control)]">
              <ShieldCheck className="h-10 w-10 text-ok mx-auto mb-3" />
              <h4 className="text-ink font-bold text-sm">Sin alertas de inventario</h4>
              <p className="text-xs text-ink-muted mt-1">No hay stock en cero, bajo el mínimo ni diferencias pendientes en las plantas.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeAlerts.map((alert, index) => {
                const isHigh = alert.severity === 'high';
                const cardBorder = isHigh ? 'border-danger/25 bg-danger/5' : 'border-line bg-surface';
                const badgeStyle = isHigh ? 'bg-danger/20 text-danger border border-danger/30' : 'bg-warn/20 text-warn border border-warn/30';

                return (
                  <div key={index} className={`p-4 rounded-[var(--radius-control)] border flex gap-3.5 transition-all hover:scale-101 ${cardBorder}`}>
                    <div className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${isHigh ? 'bg-danger/10 text-danger' : 'bg-warn/10 text-warn'}`}>
                      <AlertTriangle className="h-4 w-4" />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className={`text-xs font-bold px-2 py-0.5 rounded ${badgeStyle}`}>
                          {isHigh ? 'Crítica' : 'Precaución'}
                        </span>
                        <span className="text-xs text-ink-muted">ID: {alert.type}</span>
                      </div>
                      <h4 className="text-xs font-bold text-ink">{alert.title}</h4>
                      <p className="text-xs text-ink-muted leading-normal">{alert.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

        </div>
      )}

      {/* TAB CONTENT: IMPORTACIÓN EXCEL MOCK */}
      {activeTab === 'excel' && (
        <div className="bg-surface border border-line rounded-[var(--radius-control)] p-6 space-y-6">
          
          {/* HEADER DEL WIZARD */}
          <div className="border-b border-line pb-4 flex justify-between items-center">
            <div>
              <h3 className="text-xs font-semibold text-ink flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-ok" /> Conciliación Mensual por Carga Excel
              </h3>
              <p className="text-xs text-ink-muted">Permite simular la subida mensual del consolidado de bodega O&M para cotejar y actualizar stock físico.</p>
            </div>
            
            {/* STEPS INDICATOR */}
            <div className="flex items-center gap-2 text-xs">
              <span className={`px-2 py-0.5 rounded ${excelStep === 1 ? 'bg-accent-strong text-slate-950 font-bold' : 'bg-surface-raised text-ink-muted'}`}>1. Carga</span>
              <ChevronRight className="h-3 w-3 text-ink-muted" />
              <span className={`px-2 py-0.5 rounded ${excelStep === 2 ? 'bg-accent-strong text-slate-950 font-bold' : 'bg-surface-raised text-ink-muted'}`}>2. Mapeo</span>
              <ChevronRight className="h-3 w-3 text-ink-muted" />
              <span className={`px-2 py-0.5 rounded ${excelStep === 3 ? 'bg-accent-strong text-slate-950 font-bold' : 'bg-surface-raised text-ink-muted'}`}>3. Análisis</span>
              <ChevronRight className="h-3 w-3 text-ink-muted" />
              <span className={`px-2 py-0.5 rounded ${excelStep === 4 ? 'bg-accent-strong text-slate-950 font-bold' : 'bg-surface-raised text-ink-muted'}`}>4. Aplicado</span>
            </div>
          </div>

          {/* STEP 1: CARGA DE ARCHIVO */}
          {excelStep === 1 && (
            <div className="space-y-4">
              <div 
                onDragEnter={handleExcelDrag}
                onDragOver={handleExcelDrag}
                onDragLeave={handleExcelDrag}
                onDrop={handleExcelDrop}
                className={`border-2 border-dashed rounded-[var(--radius-control)] p-10 text-center transition-all ${
                  excelDragActive 
                    ? 'border-emerald-500 bg-ok/5' 
                    : 'border-line hover:border-slate-750 bg-surface-raised'
                }`}
              >
                <div className="h-12 w-12 rounded-full bg-surface border border-line flex items-center justify-center mx-auto mb-4 text-ink-muted">
                  <Upload className="h-6 w-6" />
                </div>
                <h4 className="text-xs font-bold text-ink">Arrastre el consolidado mensual Excel aquí</h4>
                <p className="text-xs text-ink-muted mt-1">Formato soportado: .xlsx, .xls, .csv recopilado por bodegueros en terreno</p>
                
                <div className="mt-5">
                  <label className="px-4 py-2 bg-surface border border-line hover:bg-surface-raised rounded-lg text-xs font-bold text-ink cursor-pointer inline-flex items-center gap-1.5">
                    <FileSpreadsheet className="h-3.5 w-3.5 text-ok" /> Seleccionar Archivo...
                    <input 
                      type="file" 
                      accept=".xlsx,.xls,.csv" 
                      onChange={handleExcelFileSelect} 
                      className="hidden" 
                    />
                  </label>
                </div>
              </div>

              {/* MOCK DOWNLOAD TEMPLATE */}
              <div className="bg-surface-raised p-4 rounded-[var(--radius-control)] border border-line flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 rounded bg-ok/10 text-ok flex items-center justify-center">
                    <Download className="h-4 w-4" />
                  </div>
                  <div>
                    <h5 className="text-xs font-bold text-ink">Plantilla_Inventario_Consolidado_OM.xlsx</h5>
                    <p className="text-xs text-ink-muted">Contiene los campos base requeridos para carga sin errores de mapeo.</p>
                  </div>
                </div>
                <button 
                  onClick={() => {
                    const blob = new Blob(["Simulated template excel"], { type: 'text/plain' });
                    const url = window.URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'Plantilla_Inventario_Consolidado_OM.xlsx';
                    a.click();
                  }}
                  className="px-3 py-1.5 bg-surface hover:bg-surface-raised text-xs text-ink-muted rounded border border-line"
                >
                  Descargar Plantilla
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: MAPEO DE COLUMNAS */}
          {excelStep === 2 && (
            <div className="space-y-4 animate-fade-in">
              <div className="p-4 bg-surface-raised rounded-[var(--radius-control)] border border-line space-y-3">
                <h4 className="text-xs font-bold text-ink flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-ok" /> Inteligencia ORBI: Columnas Detectadas
                </h4>
                <p className="text-xs text-ink-muted">Verifique el emparejamiento automático detectado por el motor de importación.</p>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div>
                    <label className="text-xs text-ink-muted font-semibold">Código de Ítem</label>
                    <select
                      value={excelMapping.codigo}
                      onChange={(e) => setExcelMapping({ ...excelMapping, codigo: e.target.value })}
                      className="w-full bg-surface border border-line rounded p-2 text-xs text-ink focus:border-accent outline-none"
                    >
                      <option value="CODIGO_ITEM">CODIGO_ITEM (detectada)</option>
                      <option value="ID_REPUESTO">ID_REPUESTO</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs text-ink-muted font-semibold">Descripción</label>
                    <select
                      value={excelMapping.descripcion}
                      onChange={(e) => setExcelMapping({ ...excelMapping, descripcion: e.target.value })}
                      className="w-full bg-surface border border-line rounded p-2 text-xs text-ink focus:border-accent outline-none"
                    >
                      <option value="DESCRIPCION_ITEM">DESCRIPCION_ITEM (detectada)</option>
                      <option value="NOMBRE">NOMBRE</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs text-ink-muted font-semibold">Stock Físico</label>
                    <select
                      value={excelMapping.stock}
                      onChange={(e) => setExcelMapping({ ...excelMapping, stock: e.target.value })}
                      className="w-full bg-surface border border-line rounded p-2 text-xs text-ink focus:border-accent outline-none"
                    >
                      <option value="STOCK_FISICO">STOCK_FISICO (detectada)</option>
                      <option value="CANTIDAD">CANTIDAD</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs text-ink-muted font-semibold">Planta Destino</label>
                    <select
                      value={excelMapping.planta}
                      onChange={(e) => setExcelMapping({ ...excelMapping, planta: e.target.value })}
                      className="w-full bg-surface border border-line rounded p-2 text-xs text-ink focus:border-accent outline-none"
                    >
                      <option value="CENTRO_PLANTA">CENTRO_PLANTA (detectada)</option>
                      <option value="BODEGA_PLANTA">BODEGA_PLANTA</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* PREVIEW IN MAPPING STEP */}
              <div className="space-y-2">
                <h5 className="text-xs text-ink-muted font-semibold">Vista Previa Datos (Filas de Ejemplo)</h5>
                <div className="bg-surface-raised p-3 rounded-lg border border-line overflow-x-auto">
                  <table className="w-full text-left text-xs text-ink-muted">
                    <thead>
                      <tr className="border-b border-line font-bold">
                        <th className="pb-1">{excelMapping.codigo}</th>
                        <th className="pb-1">{excelMapping.descripcion}</th>
                        <th className="pb-1">{excelMapping.stock}</th>
                        <th className="pb-1">{excelMapping.planta}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {simulatedExcelRows.slice(0, 3).map((r, i) => (
                        <tr key={i}>
                          <td className="py-1.5 text-ink">{r.CODIGO_ITEM}</td>
                          <td className="py-1.5">{r.DESCRIPCION_ITEM}</td>
                          <td className="py-1.5 text-ok font-bold">{r.STOCK_FISICO}</td>
                          <td className="py-1.5">{r.CENTRO_PLANTA}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="flex justify-between items-center pt-2">
                <button 
                  onClick={handleResetExcelImport}
                  className="px-4 py-2 border border-line text-xs text-ink-muted hover:bg-surface-raised rounded-lg"
                >
                  Cancelar
                </button>
                <button 
                  onClick={handleCompareExcel}
                  className="px-5 py-2 bg-accent-strong hover:bg-accent text-slate-950 font-bold text-xs rounded-lg flex items-center gap-1.5"
                >
                  Procesar & Comparar Stocks <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: COMPARACION Y ANALISIS DE DIFERENCIAS */}
          {excelStep === 3 && (
            <div className="space-y-4 animate-fade-in">
              <div className="p-4 bg-surface-raised rounded-[var(--radius-control)] border border-line">
                <h4 className="text-xs font-bold text-ink flex items-center gap-2">
                  <Info className="h-4 w-4 text-info" /> Resultados del Análisis de Discrepancias
                </h4>
                <p className="text-xs text-ink-muted mt-1">
                  Se cruzaron los datos físicos del archivo contra la base activa. Revise los cambios sugeridos antes de confirmar.
                </p>
              </div>

              {/* TABLE OF COMPARISONS */}
              <div className="bg-surface-raised rounded-[var(--radius-control)] border border-line overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface border-b border-line text-ink-muted">
                    <tr>
                      <th className="p-2.5">Item</th>
                      <th className="p-2.5 text-center">Planta</th>
                      <th className="p-2.5 text-center">Stock Actual</th>
                      <th className="p-2.5 text-center">Físico Excel</th>
                      <th className="p-2.5 text-center">Diferencia</th>
                      <th className="p-2.5 text-center">Diagnóstico</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {comparisonResults.map((res, i) => {
                      // Diagnostico Styling
                      let badge = 'bg-surface text-ink-muted border-line';
                      if (res.diferenciaText === 'Ingreso') badge = 'bg-ok/10 text-ok border-ok/20';
                      if (res.diferenciaText === 'Consumo') badge = 'bg-danger/10 text-danger border-danger/20';
                      if (res.diferenciaText === 'Ítem nuevo') badge = 'bg-info/10 text-info border-info/20';
                      if (res.diferenciaText === 'Stock bajo') badge = 'bg-warn/10 text-warn border-warn/20';
                      if (res.diferenciaText === 'Requiere revisión') badge = 'bg-danger/15 text-danger font-semibold border-danger/30';

                      const diffVal = res.qtyDiff;
                      const formattedDiff = diffVal > 0 ? `+${diffVal}` : diffVal;

                      return (
                        <tr key={i} className="hover:bg-surface">
                          <td className="p-2.5">
                            <div className="font-bold text-ink text-xs">{res.CODIGO_ITEM}</div>
                            <div className="text-xs text-ink-muted">{res.DESCRIPCION_ITEM}</div>
                          </td>
                          <td className="p-2.5 text-center text-ink font-bold">{res.CENTRO_PLANTA}</td>
                          <td className="p-2.5 text-center text-ink-muted">{res.stockAnterior}</td>
                          <td className="p-2.5 text-center font-bold text-ink">{res.STOCK_FISICO}</td>
                          <td className={`p-2.5 text-center font-bold ${diffVal > 0 ? 'text-ok' : diffVal < 0 ? 'text-danger' : 'text-ink-muted'}`}>
                            {formattedDiff}
                          </td>
                          <td className="p-2.5 text-center">
                            <span className={`text-xs px-2 py-0.5 rounded border ${badge}`}>
                              {res.diferenciaText}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-between items-center pt-2">
                <button 
                  onClick={() => setExcelStep(2)}
                  className="px-4 py-2 border border-line text-xs text-ink-muted hover:bg-surface-raised rounded-lg"
                >
                  Volver al Mapeo
                </button>
                <button 
                  onClick={handleApplyExcelChanges}
                  className="px-6 py-2 bg-accent-strong hover:bg-accent text-slate-950 font-semibold text-xs rounded-lg flex items-center gap-1.5 "
                >
                  <Check className="h-4 w-4" /> Conciliar e Inyectar Stocks
                </button>
              </div>
            </div>
          )}

          {/* STEP 4: CARGA EXITOSA */}
          {excelStep === 4 && (
            <div className="p-8 text-center space-y-4 animate-fade-in max-w-md mx-auto">
              <div className="h-12 w-12 rounded-full bg-ok/10 border border-ok/20 flex items-center justify-center text-ok mx-auto">
                <Check className="h-6 w-6" />
              </div>
              <h4 className="text-sm font-semibold text-ink">¡Conciliación Completada Exitosamente!</h4>
              <p className="text-xs text-ink-muted leading-relaxed">
                El consolidado de bodega fue procesado y cruzado de forma segura. El stock físico actual fue inyectado en el sistema y se generaron los asientos contables en el registro de movimientos.
              </p>
              <div className="pt-2">
                <button 
                  onClick={() => {
                    setInventory(loadInventory());
                    setMovements(loadInventoryMovements());
                    setActiveTab('stock');
                    handleResetExcelImport();
                  }}
                  className="px-5 py-2.5 bg-surface border border-line text-xs text-ink hover:bg-surface-raised rounded-lg transition-colors"
                >
                  Volver a Stock de Planta
                </button>
              </div>
            </div>
          )}

        </div>
      )}

      {/* MODAL: REGISTRAR MANUALMENTE UN MOVIMIENTO */}
      {isManualMovementModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-surface border border-line rounded-[var(--radius-card)] w-full max-w-lg p-6 space-y-4 shadow-2xl relative">
            <button 
              onClick={() => setIsManualMovementModalOpen(false)}
              className="absolute top-4 right-4 text-ink-muted hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
            
            <div className="border-b border-line pb-3">
              <h3 className="text-xs font-bold text-ink flex items-center gap-2">
                <ArrowRightLeft className="h-4 w-4 text-info" /> Registrar Movimiento de Stock
              </h3>
              <p className="text-xs text-ink-muted">Afecta la disponibilidad física del repuesto seleccionado en tiempo real.</p>
            </div>

            <form onSubmit={handleRegisterManualMovement} className="space-y-4">
              <div>
                <label className="text-xs text-ink-muted font-semibold block mb-1">Repuesto / Insumo</label>
                <select
                  value={newMovement.itemCodigo}
                  onChange={(e) => setNewMovement({ ...newMovement, itemCodigo: e.target.value })}
                  className="w-full bg-surface-raised border border-line rounded p-2 text-xs text-ink focus:border-accent outline-none"
                >
                  {inventory.map(item => (
                    <option key={item.id} value={item.codigo}>
                      {item.codigo} - {item.descripcion} ({item.plantaNombre}) [Disp: {item.stockActual}]
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-ink-muted font-semibold block mb-1">Tipo de Operación</label>
                  <select
                    value={newMovement.tipoMovimiento}
                    onChange={(e) => setNewMovement({ ...newMovement, tipoMovimiento: e.target.value as any })}
                    className="w-full bg-surface-raised border border-line rounded p-2 text-xs text-ink focus:border-accent outline-none"
                  >
                    <option value="Ingreso de repuesto">Ingreso de repuesto</option>
                    <option value="Consumo por OT">Consumo por OT</option>
                    <option value="Baja por daño">Baja por daño</option>
                    <option value="Traslado entre plantas">Traslado entre plantas</option>
                    <option value="Ajuste mensual Excel">Ajuste mensual Excel</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs text-ink-muted font-semibold block mb-1">Cantidad</label>
                  <input
                    type="number"
                    min="1"
                    value={newMovement.cantidad}
                    onChange={(e) => setNewMovement({ ...newMovement, cantidad: Number(e.target.value) })}
                    className="w-full bg-surface-raised border border-line rounded p-2 text-xs text-ink focus:border-accent outline-none"
                  />
                </div>
              </div>

              {/* DESTINATION PLANT FOR TRANSLATIONS */}
              {newMovement.tipoMovimiento === 'Traslado entre plantas' && (
                <div className="bg-info/5 p-3 rounded-lg border border-info/10 space-y-2 animate-fade-in">
                  <label className="text-xs text-info font-semibold block">Planta Destino del Traslado</label>
                  <select
                    value={newMovement.plantaDestinoId}
                    onChange={(e) => setNewMovement({ ...newMovement, plantaDestinoId: e.target.value })}
                    className="w-full bg-surface-raised border border-info/20 rounded p-2 text-xs text-ink focus:border-indigo-400 outline-none"
                    required
                  >
                    <option value="">-- Seleccionar planta destino --</option>
                    {plantas.map(p => (
                      <option key={p.id} value={p.id}>{p.name} ({p.zona})</option>
                    ))}
                  </select>
                  <p className="text-xs text-ink-muted">Si el repuesto no está catalogado en la planta destino, el sistema creará un ítem automáticamente con el stock trasladado.</p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-ink-muted font-semibold block mb-1">OT Asociada (Opcional)</label>
                  <select
                    value={newMovement.otAsociada}
                    onChange={(e) => setNewMovement({ ...newMovement, otAsociada: e.target.value })}
                    className="w-full bg-surface-raised border border-line rounded p-2 text-xs text-ink focus:border-accent outline-none"
                  >
                    <option value="">-- Sin OT --</option>
                    {ots.map(o => (
                      <option key={o.codigo} value={o.codigo}>
                        {o.codigo} - {o.activo} ({o.plantaNombre})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs text-ink-muted font-semibold block mb-1">Registra</label>
                  <input
                    type="text"
                    disabled
                    value={`${activeUserName} (${userRole})`}
                    className="w-full bg-surface-raised border border-line rounded p-2 text-xs text-ink-muted outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-ink-muted font-semibold block mb-1">Observaciones</label>
                <textarea
                  value={newMovement.observacion}
                  onChange={(e) => setNewMovement({ ...newMovement, observacion: e.target.value })}
                  placeholder="Detalle el motivo técnico de la operación o despacho..."
                  className="w-full bg-surface-raised border border-line rounded p-2 text-xs text-ink focus:border-accent outline-none min-h-[60px]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsManualMovementModalOpen(false)}
                  className="px-4 py-2 border border-line text-xs text-ink-muted hover:bg-surface-raised rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-accent-strong hover:bg-accent text-slate-950 font-bold text-xs rounded-lg flex items-center gap-1"
                >
                  <Check className="h-4 w-4" /> Registrar Transacción
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: AGREGAR NUEVO REPUESTO AL CATALOGO */}
      {isNewItemModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-surface border border-line rounded-[var(--radius-card)] w-full max-w-xl p-6 space-y-4 shadow-2xl relative">
            <button 
              onClick={() => setIsNewItemModalOpen(false)}
              className="absolute top-4 right-4 text-ink-muted hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
            
            <div className="border-b border-line pb-3">
              <h3 className="text-xs font-bold text-ink flex items-center gap-2">
                <PlusCircle className="h-4 w-4 text-ok" /> Ingresar Repuesto Catalogado
              </h3>
              <p className="text-xs text-ink-muted">Crea un nuevo ítem de catálogo asignado a una bodega física por planta.</p>
            </div>

            <form onSubmit={handleCreateNewItem} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-ink-muted font-semibold block mb-1">Código del Item *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. FUS-CANT-05"
                    value={newItem.codigo}
                    onChange={(e) => setNewItem({ ...newItem, codigo: e.target.value })}
                    className="w-full bg-surface-raised border border-line rounded p-2 text-xs text-ink focus:border-accent outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs text-ink-muted font-semibold block mb-1">Categoría *</label>
                  <select
                    value={newItem.categoria}
                    onChange={(e) => setNewItem({ ...newItem, categoria: e.target.value as any })}
                    className="w-full bg-surface-raised border border-line rounded p-2 text-xs text-ink focus:border-accent outline-none"
                  >
                    <option value="Inversores">Inversores</option>
                    <option value="CCTV / comunicaciones">CCTV / comunicaciones</option>
                    <option value="Protecciones">Protecciones</option>
                    <option value="Fusibles">Fusibles</option>
                    <option value="Conectores">Conectores</option>
                    <option value="Sensores">Sensores</option>
                    <option value="Tracker">Tracker</option>
                    <option value="Consumibles eléctricos">Consumibles eléctricos</option>
                    <option value="Herramientas menores">Herramientas menores</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs text-ink-muted font-semibold block mb-1">Descripción del Repuesto *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Fusible DC cilíndrico gPV 1000V 15A"
                  value={newItem.descripcion}
                  onChange={(e) => setNewItem({ ...newItem, descripcion: e.target.value })}
                  className="w-full bg-surface-raised border border-line rounded p-2 text-xs text-ink focus:border-accent outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-ink-muted font-semibold block mb-1">Planta *</label>
                  <select
                    required
                    value={newItem.plantaId}
                    onChange={(e) => setNewItem({ ...newItem, plantaId: e.target.value })}
                    className="w-full bg-surface-raised border border-line rounded p-2 text-xs text-ink focus:border-accent outline-none"
                  >
                    <option value="">-- Seleccionar Planta --</option>
                    {plantas.map(p => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs text-ink-muted font-semibold block mb-1">Ubicación Bodega / Estante</label>
                  <input
                    type="text"
                    placeholder="e.g. Bodega Principal - Estante B2"
                    value={newItem.bodegaUbicacion}
                    onChange={(e) => setNewItem({ ...newItem, bodegaUbicacion: e.target.value })}
                    className="w-full bg-surface-raised border border-line rounded p-2 text-xs text-ink focus:border-accent outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="text-xs text-ink-muted font-semibold block mb-1">Stock Inicial</label>
                  <input
                    type="number"
                    min="0"
                    value={newItem.stockActual}
                    onChange={(e) => setNewItem({ ...newItem, stockActual: Number(e.target.value) })}
                    className="w-full bg-surface-raised border border-line rounded p-2 text-xs text-ink focus:border-accent outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs text-ink-muted font-semibold block mb-1">Stock Mínimo</label>
                  <input
                    type="number"
                    min="1"
                    value={newItem.stockMinimo}
                    onChange={(e) => setNewItem({ ...newItem, stockMinimo: Number(e.target.value) })}
                    className="w-full bg-surface-raised border border-line rounded p-2 text-xs text-ink focus:border-accent outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs text-ink-muted font-semibold block mb-1">Unidad</label>
                  <input
                    type="text"
                    placeholder="e.g. Unidad, Caja, Mt"
                    value={newItem.unidad}
                    onChange={(e) => setNewItem({ ...newItem, unidad: e.target.value })}
                    className="w-full bg-surface-raised border border-line rounded p-2 text-xs text-ink focus:border-accent outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-ink-muted font-semibold block mb-1">Criticidad O&M</label>
                  <select
                    value={newItem.criticidad}
                    onChange={(e) => setNewItem({ ...newItem, criticidad: e.target.value as any })}
                    className="w-full bg-surface-raised border border-line rounded p-2 text-xs text-ink focus:border-accent outline-none"
                  >
                    <option value="Baja">Baja (Consumibles comunes)</option>
                    <option value="Media">Media (Repuestos comunes)</option>
                    <option value="Alta">Alta (Críticos con despacho lento)</option>
                    <option value="Crítica">Crítica (Falla detiene generación)</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs text-ink-muted font-semibold block mb-1">Proveedor Predeterminado</label>
                  <input
                    type="text"
                    placeholder="ABB, Suntech, Staubli..."
                    value={newItem.proveedor}
                    onChange={(e) => setNewItem({ ...newItem, proveedor: e.target.value })}
                    className="w-full bg-surface-raised border border-line rounded p-2 text-xs text-ink focus:border-accent outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsNewItemModalOpen(false)}
                  className="px-4 py-2 border border-line text-xs text-ink-muted hover:bg-surface-raised rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-accent-strong hover:bg-accent text-slate-950 font-bold text-xs rounded-lg flex items-center gap-1"
                >
                  <Check className="h-4 w-4" /> Registrar en Catálogo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
