/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import {
  Layers,
  Users,
  Sun,
  FileText,
  Smartphone,
  ShieldAlert,
  Calendar,
  Settings,
  Menu,
  X,
  RefreshCw,
  LogOut,
  ChevronDown,
  Award,
  BarChart2,
  Truck,
  Wrench,
  AlertTriangle,
  ClipboardList,
  Brain,
  Plug,
  Briefcase,
  Home,
  Package,
  Presentation,
  ListChecks,
  Cloud,
  CloudOff,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';

import {
  OrganigramaNode,
  Planta,
  OT,
  HSEFinding,
  PlanPreventivo,
  RoleType,
  Vehiculo,
  RecursoPersona,
  Repuesto,
  Herramienta,
  AuditLogEvent,
  Escalation,
  PTW
} from './types';

import {
  loadOrganigrama,
  saveOrganigrama,
  loadPlantas,
  savePlantas,
  loadOTs,
  saveOTs,
  loadHSECalidad,
  saveHSECalidad,
  loadPlanificacion,
  savePlanificacion,
  getActiveRole,
  saveActiveRole,
  getActiveUserName,
  ROLES_CONFIG,
  resetAllDatabases,
  loadVehiculos,
  saveVehiculos,
  loadRecursosPersonas,
  saveRecursosPersonas,
  loadRepuestos,
  saveRepuestos,
  loadHerramientas,
  saveHerramientas,
  loadAuditLog,
  saveAuditLog,
  loadEscalaciones,
  saveEscalaciones,
  loadPtws,
  savePtws
} from './data/db';
import { STORAGE_ERROR_EVENT } from './data/storage';
import ErrorBoundary from './components/ErrorBoundary';
import LoginScreen from './components/LoginScreen';
import Button from './components/ui/Button';
import PageHeader from './components/ui/PageHeader';
import ThemeToggle from './components/ui/ThemeToggle';
import {
  getSession, logout, bootstrapCollections, pollCollections, fetchOTs, fetchAudit, postAudit, initOutbox, processOutbox,
  queueOTChanges, hasPendingOT, setServerOTListener, clearLocalMirrorAndReload, ApiError, SYNC_EVENTS, type SessionInfo,
  initCollectionSync, cacheSession, cachedSession, cacheOTs, cachedOTs, isNetworkError, setPhotosResolvedListener, refreshQueuedPhotoCount,
  resetLocalDataIfUserChanged, clearOTCache,
} from './data/serverSync';
import { warmPreviews, replacePlaceholders } from './data/photoQueue';
import { actualizarEquipo } from './data/equipoStore';
import { esPersonalTerreno } from './data/rolesConfig';
import { confirmar } from './components/Dialogo';

// 17A UX P2: cada módulo se descarga cuando se abre (el técnico ya no baja los 22 módulos al entrar)
const HomeEjecutivo = lazy(() => import('./components/HomeEjecutivo'));
const Organigrama = lazy(() => import('./components/Organigrama'));
const Zonas = lazy(() => import('./components/Zonas'));
const MatrizPlantas = lazy(() => import('./components/MatrizPlantas'));
const OTManager = lazy(() => import('./components/OTManager'));
const ConexionIA = lazy(() => import('./components/ConexionIA'));
const VistaTerreno = lazy(() => import('./components/VistaTerreno'));
const HSECalidad = lazy(() => import('./components/HSECalidad'));
const Workspace = lazy(() => import('./components/Workspace'));
const InsightCenter = lazy(() => import('./components/InsightCenter'));
const OrbiFleetStandaloneShell = lazy(() => import('./features/fleet/app/OrbiFleetStandaloneShell'));
const PeopleResource = lazy(() => import('./components/PeopleResource'));
const RepuestosHerramientas = lazy(() => import('./components/RepuestosHerramientas'));
const EscalationCenter = lazy(() => import('./components/EscalationCenter'));
const AuditLog = lazy(() => import('./components/AuditLog'));
const FotonPrime = lazy(() => import('./components/FotonPrime'));
const PTWCenter = lazy(() => import('./components/PTWCenter'));
const DemoReadiness = lazy(() => import('./components/DemoReadiness'));
const ExecutiveDemoHub = lazy(() => import('./components/ExecutiveDemoHub'));
const CmmsMaestros = lazy(() => import('./components/CmmsMaestros'));

/**
 * Descarga anticipada en segundo plano (cuando el teléfono está libre): así los módulos quedan
 * guardados por el service worker y se pueden abrir después sin señal.
 */
function prefetchModules(role: string) {
  const loaders: (() => Promise<unknown>)[] = esPersonalTerreno(role)
    ? [() => import('./components/VistaTerreno')]
    : [
        () => import('./components/VistaTerreno'), () => import('./components/OTManager'), () => import('./components/Workspace'),
        () => import('./components/CmmsMaestros'), () => import('./components/HomeEjecutivo'), () => import('./components/InsightCenter'),
        () => import('./components/PTWCenter'), () => import('./components/HSECalidad'), () => import('./components/EscalationCenter'),
      ];
  const run = () => loaders.forEach(load => { load().catch(() => { /* sin señal: se intentará al abrirlo */ }); });
  const idle = (window as unknown as { requestIdleCallback?: (cb: () => void) => void }).requestIdleCallback;
  if (idle) idle(run); else setTimeout(run, 2000);
}

function CargandoModulo({ texto = 'Cargando…' }: { texto?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-24 text-sm text-ink-muted">
      <span className="h-4 w-4 rounded-full border-2 border-line border-t-accent animate-spin" aria-hidden="true" />
      {texto}
    </div>
  );
}

/** Marca de la cabecera y del cajón del teléfono. */
function Marca() {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-strong font-display text-sm font-bold text-slate-950">O</span>
      <span className="truncate font-display text-[15px] font-semibold tracking-tight text-ink">
        ORBI <span className="font-medium text-ink-muted">O&amp;M Work Center</span>
      </span>
    </div>
  );
}

const CLAVE_MENU_PLEGADO = 'orbi_menu_plegado';

export default function App() {
  // Bases de datos reactivas
  const [organigrama, setOrganigrama] = useState<OrganigramaNode[]>([]);
  const [plantas, setPlantas] = useState<Planta[]>([]);
  const [ots, setOts] = useState<OT[]>([]);
  const [findings, setFindings] = useState<HSEFinding[]>([]);
  const [planificacion, setPlanificacion] = useState<PlanPreventivo[]>([]);

  // Nuevas bases de datos reactivas del parche v0.1.1C
  const [vehiculos, setVehiculos] = useState<Vehiculo[]>([]);
  const [recursosPersonas, setRecursosPersonas] = useState<RecursoPersona[]>([]);
  const [repuestos, setRepuestos] = useState<Repuesto[]>([]);
  const [herramientas, setHerramientas] = useState<Herramienta[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEvent[]>([]);
  const [escalaciones, setEscalaciones] = useState<Escalation[]>([]);
  const [ptws, setPtws] = useState<PTW[]>([]);

  // Estado de sesión y simulación de roles
  const [userRole, setUserRole] = useState<string>('JEFE_OM');
  const [userName, setUserName] = useState<string>('');
  const [isRoleDropdownOpen, setIsRoleDropdownOpen] = useState<boolean>(false);

  // Navegación y filtros profundos entre componentes
  const [activeView, setActiveView] = useState<string>('Home');
  const [passedFilters, setPassedFilters] = useState<any>(null);

  // Menú lateral: cajón en teléfono, plegable a íconos en PC (se recuerda en este equipo)
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const [menuPlegado, setMenuPlegado] = useState<boolean>(() => {
    try { return localStorage.getItem(CLAVE_MENU_PLEGADO) === '1'; } catch { return false; }
  });
  const cambiarMenuPlegado = (v: boolean) => {
    setMenuPlegado(v);
    try { localStorage.setItem(CLAVE_MENU_PLEGADO, v ? '1' : '0'); } catch { /* sin almacenamiento */ }
  };
  // El menú del usuario se cierra al hacer clic fuera o con Escape
  const menuUsuarioRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isRoleDropdownOpen) return;
    const onDown = (e: MouseEvent) => { if (!menuUsuarioRef.current?.contains(e.target as Node)) setIsRoleDropdownOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setIsRoleDropdownOpen(false); };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); window.removeEventListener('keydown', onKey); };
  }, [isRoleDropdownOpen]);
  useEffect(() => {
    if (!isSidebarOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setIsSidebarOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isSidebarOpen]);

  // Hora del sistema (Estática de la telemetría O&M o dinámica)

  // 17A: fallas de almacenamiento visibles para el usuario
  const [storageError, setStorageError] = useState<string | null>(null);
  useEffect(() => {
    const onStorageError = (e: Event) => setStorageError((e as CustomEvent<string>).detail);
    window.addEventListener(STORAGE_ERROR_EVENT, onStorageError);
    return () => window.removeEventListener(STORAGE_ERROR_EVENT, onStorageError);
  }, []);

  // 17A Fase 1: sesión real y datos compartidos desde el servidor
  const [authState, setAuthState] = useState<'loading' | 'login' | 'change-password' | 'offline' | 'ready'>('loading');
  const [pendingSync, setPendingSync] = useState<number>(0);
  const otsRef = useRef<OT[]>([]);
  useEffect(() => { otsRef.current = ots; }, [ots]);

  const loadLocalCollections = () => {
    setOrganigrama(loadOrganigrama());
    setPlantas(loadPlantas());
    setFindings(loadHSECalidad());
    setPlanificacion(loadPlanificacion());
    setVehiculos(loadVehiculos());
    setRecursosPersonas(loadRecursosPersonas());
    setRepuestos(loadRepuestos());
    setHerramientas(loadHerramientas());
    setEscalaciones(loadEscalaciones());
    setPtws(loadPtws());
  };

  // 17A Fase 3: trabajar sin señal con la copia guardada en el equipo
  const [isOffline, setIsOffline] = useState<boolean>(typeof navigator !== 'undefined' && navigator.onLine === false);

  const startOffline = (): boolean => {
    const info = cachedSession();
    if (!info || info.mustChangePassword) return false;
    setUserRole(info.user.role);
    setUserName(info.user.displayName);
    initOutbox();
    initCollectionSync();
    loadLocalCollections();
    setOts(cachedOTs());
    // Misma vista de inicio que con señal (el técnico va directo a Vista Terreno)
    const suggested = ROLES_CONFIG[info.user.role]?.suggestedView;
    if (suggested) setActiveView(suggested);
    void warmPreviews().then(refreshQueuedPhotoCount);
    setIsOffline(true);
    setAuthState('ready');
    return true;
  };

  const startSession = async (session?: SessionInfo) => {
    try {
      const info = session ?? await getSession();
      if (info.mustChangePassword) {
        setAuthState('change-password');
        return;
      }
      const descartados = await resetLocalDataIfUserChanged(info.user.id);
      if (descartados > 0) {
        setStorageError(`Se descartaron ${descartados} cambio(s) sin enviar de otro usuario que usó este equipo.`);
      }
      cacheSession(info);
      setUserRole(info.user.role);
      setUserName(info.user.displayName);
      initOutbox();
      void warmPreviews().then(refreshQueuedPhotoCount);
      await Promise.all([bootstrapCollections(), actualizarEquipo()]);
      loadLocalCollections();
      const serverOts = await fetchOTs();
      // Las OTs con cambios aún sin enviar conservan la versión local
      setOts(prev => {
        const serverCodes = new Set(serverOts.map(o => o.codigo));
        const merged = serverOts.map(o => (hasPendingOT(o.codigo) ? prev.find(p => p.codigo === o.codigo) ?? o : o));
        return [...merged, ...prev.filter(p => !serverCodes.has(p.codigo) && hasPendingOT(p.codigo))];
      });
      setAuditLogs(await fetchAudit());
      const suggested = ROLES_CONFIG[info.user.role]?.suggestedView;
      if (suggested) setActiveView(suggested);
      setIsOffline(false);
      setAuthState('ready');
      void processOutbox();
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.body?.code === 'MUST_CHANGE_PASSWORD')) {
        setAuthState(error.status === 401 ? 'login' : 'change-password');
      } else if (!startOffline()) {
        setAuthState('offline');
      }
    }
  };

  // Copia de trabajo de las OTs en el equipo, para poder abrir la app sin señal.
  // 17A UX P2: se guarda 800 ms después del último cambio (antes, en cada cambio, bloqueando el teléfono)
  // y de inmediato si la app pasa a segundo plano o se cierra.
  const otsParaCache = useRef<OT[]>([]);
  useEffect(() => {
    if (authState !== 'ready') return;
    otsParaCache.current = ots;
    const t = setTimeout(() => cacheOTs(ots), 800);
    return () => clearTimeout(t);
  }, [ots, authState]);
  useEffect(() => {
    if (authState !== 'ready') return;
    const flush = () => cacheOTs(otsParaCache.current);
    const onHidden = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onHidden);
    prefetchModules(userRole);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onHidden);
    };
  }, [authState]);

  useEffect(() => {
    const goOffline = () => setIsOffline(true);
    window.addEventListener('offline', goOffline);
    return () => window.removeEventListener('offline', goOffline);
  }, []);

  useEffect(() => {
    // Al subir fotos tomadas sin señal, las OTs pasan a apuntar a la foto definitiva
    setPhotosResolvedListener((resolved) => {
      setOts(prev => prev.map(o => {
        const json = JSON.stringify(o);
        return [...resolved.keys()].some(k => json.includes(k)) ? JSON.parse(replacePlaceholders(json, resolved)) : o;
      }));
    });
    setServerOTListener((serverOt) => {
      setOts(prev => (prev.some(o => o.codigo === serverOt.codigo)
        ? prev.map(o => (o.codigo === serverOt.codigo ? serverOt : o))
        : [...prev, serverOt]));
    });
    const onAuth = () => setAuthState('login');
    const onPending = (e: Event) => setPendingSync(Number((e as CustomEvent<number>).detail) || 0);
    const onCollections = () => loadLocalCollections();
    window.addEventListener(SYNC_EVENTS.AUTH_REQUIRED, onAuth);
    window.addEventListener(SYNC_EVENTS.PENDING_CHANGED, onPending);
    window.addEventListener(SYNC_EVENTS.COLLECTIONS_UPDATED, onCollections);
    void startSession();

    // Hora de sistema formateada
    return () => {
      window.removeEventListener(SYNC_EVENTS.AUTH_REQUIRED, onAuth);
      window.removeEventListener(SYNC_EVENTS.PENDING_CHANGED, onPending);
      window.removeEventListener(SYNC_EVENTS.COLLECTIONS_UPDATED, onCollections);
    };
  }, []);

  // Traer cambios de otros usuarios cada 20 s, al volver a la pestaña y al recuperar señal
  useEffect(() => {
    if (authState !== 'ready') return;
    const refresh = async () => {
      try {
        // Si la sesión se abrió sin señal, al volver la conexión se completa la carga desde el servidor
        if (isOffline) {
          await getSession();
          await pollCollections();
        }
        // (un 401 aquí lleva a iniciar sesión; ver catch)
        await processOutbox();
        const serverOts = await fetchOTs();
        setIsOffline(false);
        setOts(prev => {
          const byCode = new Map<string, OT>(prev.map(o => [o.codigo, o]));
          const serverCodes = new Set(serverOts.map(o => o.codigo));
          const merged = serverOts.map(o => {
            const local = byCode.get(o.codigo);
            if (local && hasPendingOT(o.codigo)) return local;
            // misma versión o la local es más nueva (respuesta llegó antes que esta lectura): se conserva
            if (local && typeof local._version === 'number' && typeof o._version === 'number' && local._version >= o._version) return local;
            return o;
          });
          // OTs creadas en este equipo que aún no llegan al servidor
          const localOnly = prev.filter(p => !serverCodes.has(p.codigo) && hasPendingOT(p.codigo));
          const next = [...merged, ...localOnly];
          // Si nada cambió, se conserva la misma lista (evita re-dibujar y re-guardar cada 20 s)
          return next.length === prev.length && next.every((o, i) => o === prev[i]) ? prev : next;
        });
        await pollCollections();
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          // La sesión expiró mientras no había señal: se pide entrar de nuevo; la cola se conserva
          setAuthState('login');
        } else if (isNetworkError(error)) {
          setIsOffline(true);
        }
      }
    };
    const timer = setInterval(refresh, 20_000);
    const onVisible = () => { if (document.visibilityState === 'visible') void refresh(); };
    window.addEventListener('online', refresh);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', refresh);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [authState, isOffline]);

  const handleLogout = async () => {
    if (pendingSync > 0 && !(await confirmar({
      titulo: `Tienes ${pendingSync} cambio(s) sin enviar`,
      mensaje: 'Si cierras sesión ahora, quedan guardados en este equipo y se envían cuando vuelvas a entrar aquí. En otro equipo no los verás.',
      accion: 'Cerrar sesión igual',
      peligro: true,
    }))) return;
    try { await logout(); } catch { /* igual se cierra localmente */ }
    cacheSession(null);
    clearOTCache();
    window.location.reload();
  };

  // Helper para registro inmutable en Registro de Auditoría
  const addAuditLogEvent = (
    accion: string,
    modulo: string,
    otCode?: string,
    plantaName?: string,
    comentario?: string,
    criticidad: 'Baja' | 'Media' | 'Alta' | 'Crítica' = 'Baja'
  ) => {
    const newEvent: AuditLogEvent = {
      id: `EV-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      fechaHora: new Date().toISOString().replace('T', ' ').substring(0, 16),
      usuarioRol: `${userName} (${ROLES_CONFIG[userRole]?.title || userRole})`,
      accion,
      moduloOrigen: modulo,
      otVinculada: otCode,
      plantaVinculada: plantaName,
      comentario: comentario || '',
      criticidad
    };
    // 17A: actualización funcional; el servidor registra el usuario real de la sesión
    setAuditLogs(prev => [newEvent, ...prev]);
    postAudit({ accion, modulo, otCodigo: otCode, planta: plantaName, comentario, criticidad });
  };

  // 2. Sincronización automática de bases de datos reactivas con localStorage
  const handleUpdateOrganigrama = (updated: OrganigramaNode[]) => {
    setOrganigrama(updated);
    saveOrganigrama(updated);
  };

  const handleUpdatePlantas = (updated: Planta[]) => {
    setPlantas(updated);
    savePlantas(updated);
  };

  const handleUpdateOts = (updated: OT[]) => {
    // 17A: se envían al servidor solo los campos cambiados de cada OT modificada
    queueOTChanges(otsRef.current, updated);
    otsRef.current = updated;
    setOts(updated);
  };

  const handleUpdateFindings = (updated: HSEFinding[]) => {
    setFindings(updated);
    saveHSECalidad(updated);
  };

  const handleUpdatePlanificacion = (updated: PlanPreventivo[]) => {
    setPlanificacion(updated);
    savePlanificacion(updated);
  };

  const handleUpdateVehiculos = (updated: Vehiculo[]) => {
    setVehiculos(updated);
    saveVehiculos(updated);
  };

  const handleUpdateRecursosPersonas = (updated: RecursoPersona[]) => {
    setRecursosPersonas(updated);
    saveRecursosPersonas(updated);
  };

  const handleUpdateRepuestos = (updated: Repuesto[]) => {
    setRepuestos(updated);
    saveRepuestos(updated);
  };

  const handleUpdateHerramientas = (updated: Herramienta[]) => {
    setHerramientas(updated);
    saveHerramientas(updated);
  };

  const handleUpdateEscalaciones = (updated: Escalation[]) => {
    setEscalaciones(updated);
    saveEscalaciones(updated);
  };

  const handleUpdatePtws = (updated: PTW[]) => {
    setPtws(updated);
    savePtws(updated);
  };

  // Rutas profundas (Deep Linking) con filtros
  const handleNavigateWithFilters = (view: string, filters?: any) => {
    setActiveView(view);
    setPassedFilters(filters || null);
    setIsSidebarOpen(false);
  };

  // Menú lateral agrupado como SoftWrench: primero el trabajo diario, luego seguimiento, recursos y el resto.
  // (Las pruebas de pantalla usan los nombres de estos botones; mantenerlos.)
  const menuSections = [
    {
      title: 'Trabajo',
      items: [
        { id: 'Home', label: 'Inicio', icon: Home },
        { id: 'OTs', label: 'ORBI OT Center', icon: FileText },
        { id: 'Workspace', label: 'ORBI Workspace', icon: Calendar },
        { id: 'Terreno', label: 'Vista Terreno', icon: Smartphone },
        { id: 'Maestros', label: 'Activos y Preventivos', icon: Wrench },
      ]
    },
    {
      title: 'Seguimiento',
      items: [
        { id: 'BI', label: 'ORBI Insight Center', icon: BarChart2 },
        { id: 'Escalaciones', label: 'Riesgos y Escalamientos', icon: AlertTriangle },
        { id: 'HSE', label: 'HSE y Calidad', icon: ShieldAlert },
        { id: 'AuditLog', label: 'Registro de Auditoría', icon: ClipboardList },
      ]
    },
    {
      title: 'Recursos',
      items: [
        { id: 'Plantas', label: 'Matriz de Plantas', icon: Sun },
        { id: 'Zonas', label: 'Zonas Operacionales', icon: Layers },
        { id: 'Organigrama', label: 'Organigrama O&M', icon: Users },
        { id: 'People', label: 'Personas y Carga de Trabajo', icon: Briefcase },
        { id: 'Flota', label: 'Flota y Logística', icon: Truck },
        { id: 'Repuestos', label: 'Repuestos y Herramientas', icon: Package },
      ]
    },
    {
      title: 'Más',
      items: [
        { id: 'FotonPrime', label: 'FOTON PRIME O&M IA', icon: Brain },
        { id: 'ConexionIA', label: 'Conexión IA', icon: Plug },
        { id: 'Gobernanza', label: 'Gobernanza ORBI', icon: Award },
        { id: 'DemoHub', label: 'Presentación Ejecutiva', icon: Presentation },
        { id: 'DemoReadiness', label: 'Preparación de Demo', icon: ListChecks },
        { id: 'Configuracion', label: 'Configuración', icon: Settings },
      ]
    }
  ];

  const itemVisible = (id: string) => {
    // 17A Fase 2: los maestros de mantenimiento no se muestran a técnicos ni clientes
    if (id === 'Maestros') return !['TECNICO_OM', 'INGENIERO_OM', 'LECTURA_CLIENTE'].includes(userRole);
    // 17G: analista O&M y centro de control no ejecutan en terreno (crean y siguen OTs desde OT Center)
    if (id === 'Terreno') return !['ANALISTA_OM', 'CENTRO_CONTROL', 'LECTURA_CLIENTE'].includes(userRole);
    if (id === 'DemoReadiness' || id === 'DemoHub') {
      return ['SUPER_ADMIN_ORBI', 'JEFE_OM', 'SUPERVISOR_TERRENO', 'COORDINADOR_OM'].includes(userRole);
    }
    return true;
  };

  if (authState === 'loading') {
    return <div className="min-h-screen bg-page flex items-center justify-center"><CargandoModulo texto="Conectando con el servidor…" /></div>;
  }
  if (authState === 'login' || authState === 'change-password') {
    return <LoginScreen mode={authState} onDone={(session) => { setAuthState('loading'); void startSession(session); }} />;
  }
  if (authState === 'offline') {
    return (
      <div className="min-h-screen bg-page flex flex-col items-center justify-center gap-4 text-ink text-sm p-6 text-center">
        <p className="max-w-sm">No se pudo conectar con el servidor de ORBI. Revisa la señal e intenta de nuevo.</p>
        <Button variant="primary" onClick={() => { setAuthState('loading'); void startSession(); }}>Reintentar</Button>
      </div>
    );
  }

  const esTerreno = activeView === 'Terreno';
  const rolTitulo = ROLES_CONFIG[userRole]?.title || userRole;
  const iniciales = userName.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]?.toUpperCase()).join('');

  const renderMenu = (plegado: boolean) => (
    <nav aria-label="Módulos" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pt-4 pb-8 [scrollbar-gutter:stable]">
      {menuSections.map((section, si) => {
        const items = section.items.filter(i => itemVisible(i.id));
        if (!items.length) return null;
        return (
          <div key={section.title} className={si > 0 ? 'mt-5' : ''}>
            {plegado
              ? (si > 0 && <div className="mx-2 mb-3 border-t border-line" aria-hidden="true" />)
              : <div className="px-3 pb-1.5 text-xs font-semibold uppercase tracking-wide text-ink-subtle">{section.title}</div>}
            <ul className="space-y-0.5">
              {items.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      title={plegado ? item.label : undefined}
                      onClick={() => {
                        setActiveView(item.id);
                        setPassedFilters(null);
                        setIsSidebarOpen(false);
                      }}
                      aria-current={isActive ? 'page' : undefined}
                      className={`relative flex w-full items-center gap-3 rounded-[var(--radius-control)] text-sm transition-colors ${
                        plegado ? 'h-10 justify-center' : 'min-h-10 px-3 py-2 text-left'
                      } ${
                        isActive
                          ? 'bg-accent/10 font-semibold text-accent'
                          : 'font-medium text-ink-muted hover:bg-line/60 hover:text-ink'
                      }`}
                    >
                      {isActive && <span aria-hidden="true" className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-accent" />}
                      <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                      <span className={plegado ? 'sr-only' : 'truncate'}>{item.label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-page text-ink flex flex-col font-sans antialiased">

      {/* CABECERA: marca, estado de sincronización, tema y usuario */}
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between gap-3 border-b border-line bg-surface px-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setIsSidebarOpen(true)}
            aria-label="Abrir menú"
            className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] text-ink-muted hover:bg-surface-raised hover:text-ink lg:hidden"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => cambiarMenuPlegado(!menuPlegado)}
            aria-label={menuPlegado ? 'Expandir menú' : 'Plegar menú'}
            title={menuPlegado ? 'Expandir menú' : 'Plegar menú'}
            className="hidden h-10 w-10 items-center justify-center rounded-[var(--radius-control)] text-ink-muted hover:bg-surface-raised hover:text-ink lg:inline-flex"
          >
            {menuPlegado ? <PanelLeftOpen className="h-5 w-5" aria-hidden="true" /> : <PanelLeftClose className="h-5 w-5" aria-hidden="true" />}
          </button>
          <Marca />
        </div>

        <div className="flex items-center gap-1 sm:gap-2">
          {/* Estado de sincronización */}
          {pendingSync > 0 ? (
            <span role="status" title="Cambios guardados en este equipo que aún no llegan al servidor" className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-warn/15 px-2.5 py-1 text-xs font-semibold text-warn">
              <CloudOff className="h-3.5 w-3.5" aria-hidden="true" />
              {pendingSync} sin sincronizar
            </span>
          ) : isOffline ? (
            <span role="status" className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-warn/15 px-2.5 py-1 text-xs font-semibold text-warn">
              <CloudOff className="h-3.5 w-3.5" aria-hidden="true" /> Sin conexión
            </span>
          ) : (
            <span role="status" className="hidden items-center gap-1.5 px-2 text-xs text-ink-muted sm:inline-flex">
              <Cloud className="h-3.5 w-3.5 text-ok" aria-hidden="true" /> Sincronizado
            </span>
          )}

          <ThemeToggle />

          {/* Usuario */}
          <div className="relative" ref={menuUsuarioRef}>
            <button
              type="button"
              onClick={() => setIsRoleDropdownOpen(!isRoleDropdownOpen)}
              aria-expanded={isRoleDropdownOpen}
              aria-haspopup="menu"
              aria-label={`Usuario: ${userName}`}
              className="flex h-10 items-center gap-2 rounded-[var(--radius-control)] px-1.5 text-left hover:bg-surface-raised sm:pr-2.5"
              id="role-selector-button"
            >
              <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent/15 text-xs font-semibold text-accent">{iniciales || '·'}</span>
              <span className="hidden leading-tight md:block">
                <span className="block max-w-[180px] truncate text-sm font-semibold text-ink">{userName}</span>
                <span className="block max-w-[180px] truncate text-xs text-ink-muted">{rolTitulo}</span>
              </span>
              <ChevronDown className="hidden h-4 w-4 text-ink-muted sm:block" aria-hidden="true" />
            </button>

            {isRoleDropdownOpen && (
              <div role="menu" className="absolute right-0 z-50 mt-2 w-72 rounded-[var(--radius-card)] border border-line bg-surface py-2 shadow-xl shadow-black/10">
                <div className="border-b border-line px-4 pb-3 pt-1">
                  <p className="text-sm font-semibold text-ink">{userName}</p>
                  <p className="mt-0.5 text-xs text-ink-muted">{rolTitulo}</p>
                  <p className="mt-2 text-xs text-ink-muted">
                    {pendingSync > 0 ? `${pendingSync} cambio(s) por enviar al servidor` : isOffline ? 'Sin conexión con el servidor' : 'Todo enviado al servidor'}
                  </p>
                </div>
                <div className="px-2 pt-2">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    className="flex min-h-10 w-full items-center gap-2 rounded-[var(--radius-control)] px-3 text-sm font-medium text-ink hover:bg-surface-raised"
                  >
                    <LogOut className="h-4 w-4 text-ink-muted" aria-hidden="true" /> Cerrar sesión
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>
      {isOffline && authState === 'ready' && (
        <div role="status" className="border-b border-warn/30 bg-warn/15 px-4 py-2 text-sm font-medium text-ink">
          Sin señal: trabajando con la copia guardada en este equipo. {pendingSync > 0 ? `${pendingSync} cambio(s) se enviarán` : 'Los cambios se enviarán'} al volver la conexión.
        </div>
      )}
      {storageError && (
        <div role="alert" className="flex items-center justify-between gap-3 border-b border-danger/30 bg-danger/15 px-4 py-2 text-sm font-medium text-ink">
          <span className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 shrink-0 text-danger" aria-hidden="true" />{storageError}</span>
          <button type="button" onClick={() => setStorageError(null)} className="shrink-0 font-semibold underline">Cerrar</button>
        </div>
      )}

      <div className="relative flex flex-1">

        {/* MENÚ LATERAL FIJO (PC): plegable a solo íconos */}
        <div className={`hidden shrink-0 border-r border-line bg-surface-raised lg:block ${menuPlegado ? 'w-16' : 'w-64'}`}>
          <aside aria-label="Menú principal" className="sticky top-14 flex h-[calc(100dvh-3.5rem)] flex-col overflow-hidden">
            {renderMenu(menuPlegado)}
          </aside>
        </div>

        {/* MENÚ EN TELÉFONO: cajón sólido sobre una capa oscura */}
        {isSidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div className="absolute inset-0 bg-black/50" onClick={() => setIsSidebarOpen(false)} aria-hidden="true" />
            <aside
              aria-label="Menú principal"
              className="absolute inset-y-0 left-0 flex w-[min(20rem,85vw)] flex-col bg-surface shadow-2xl shadow-black/40"
            >
              <div className="flex h-14 items-center justify-between border-b border-line px-3">
                <Marca />
                <button
                  type="button"
                  onClick={() => setIsSidebarOpen(false)}
                  aria-label="Cerrar menú"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] text-ink-muted hover:bg-surface-raised hover:text-ink"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              {renderMenu(false)}
            </aside>
          </div>
        )}

        {/* CONTENIDO */}
        <main className={`min-w-0 flex-1 ${esTerreno ? 'p-0 sm:p-6' : 'px-4 py-5 sm:p-6'}`}>
          <div className="mx-auto w-full max-w-[1600px]">
          <ErrorBoundary modulo={activeView} resetKey={activeView}>
          <Suspense fallback={<CargandoModulo />}>
          {activeView === 'Home' && (
            <HomeEjecutivo
              plantas={plantas}
              ots={ots}
              findings={findings}
              onNavigate={handleNavigateWithFilters}
              vehiculos={vehiculos}
              recursosPersonas={recursosPersonas}
              repuestos={repuestos}
              herramientas={herramientas}
              escalaciones={escalaciones}
              userRole={userRole}
            />
          )}

          {activeView === 'Organigrama' && (
            <Organigrama
              organigrama={organigrama}
              onUpdate={handleUpdateOrganigrama}
              userRole={userRole}
            />
          )}

          {activeView === 'Zonas' && (
            <Zonas
              plantas={plantas}
              ots={ots}
              organigrama={organigrama}
              onNavigate={handleNavigateWithFilters}
            />
          )}

          {activeView === 'Plantas' && (
            <MatrizPlantas
              plantas={plantas}
              organigrama={organigrama}
              onUpdate={handleUpdatePlantas}
              userRole={userRole}
              initialFilters={passedFilters}
            />
          )}

          {activeView === 'OTs' && (
            <OTManager
              ots={ots}
              plantas={plantas}
              organigrama={organigrama}
              onUpdate={handleUpdateOts}
              userRole={userRole}
              initialFilters={passedFilters}
              onAddAuditLog={addAuditLogEvent}
              escalaciones={escalaciones}
              onUpdateEscalaciones={handleUpdateEscalaciones}
              vehiculos={vehiculos}
              onUpdateVehiculos={handleUpdateVehiculos}
              recursosPersonas={recursosPersonas}
              onUpdateRecursosPersonas={handleUpdateRecursosPersonas}
              repuestos={repuestos}
              onUpdateRepuestos={handleUpdateRepuestos}
              herramientas={herramientas}
              onUpdateHerramientas={handleUpdateHerramientas}
              planificacion={planificacion}
              onUpdatePlanificacion={handleUpdatePlanificacion}
              activeUserName={userName}
              ptws={ptws}
              onUpdatePtws={handleUpdatePtws}
            />
          )}

          {activeView === 'Terreno' && (
            <VistaTerreno
              ots={ots}
              plantas={plantas}
              onUpdateOts={handleUpdateOts}
              activeUserName={userName}
              userRole={userRole}
              onAddAuditLog={addAuditLogEvent}
              escalaciones={escalaciones}
              onUpdateEscalaciones={handleUpdateEscalaciones}
              repuestos={repuestos}
              onUpdateRepuestos={handleUpdateRepuestos}
              herramientas={herramientas}
              onUpdateHerramientas={handleUpdateHerramientas}
            />
          )}

          {activeView === 'HSE' && (
            <HSECalidad
              findings={findings}
              plantas={plantas}
              organigrama={organigrama}
              onUpdate={handleUpdateFindings}
              userRole={userRole}
            />
          )}

          {activeView === 'Maestros' && (
            <CmmsMaestros plantas={plantas} userRole={userRole} />
          )}

          {activeView === 'Workspace' && (
            <Workspace
              planificacion={planificacion}
              plantas={plantas}
              ots={ots}
              onUpdate={handleUpdatePlanificacion}
              onUpdateOts={handleUpdateOts}
              userRole={userRole}
              vehiculos={vehiculos}
              recursos={recursosPersonas}
              repuestos={repuestos}
              herramientas={herramientas}
              escalas={escalaciones}
              onAddAuditLog={addAuditLogEvent}
              username={userName}
              onNavigate={setActiveView}
            />
          )}

          {activeView === 'BI' && (
            <InsightCenter
              plantas={plantas}
              ots={ots}
              findings={findings}
              planificacion={planificacion}
              vehiculos={vehiculos}
              recursosPersonas={recursosPersonas}
              repuestos={repuestos}
              herramientas={herramientas}
              escalaciones={escalaciones}
              onNavigate={handleNavigateWithFilters}
              initialFilters={passedFilters}
            />
          )}

          {activeView === 'Gobernanza' && (
            <div>
              <PageHeader titulo="Gobernanza ORBI" migas={['Inicio', 'Gobernanza ORBI']} />
              <p className="mb-6 max-w-3xl text-sm text-ink-muted">Sistemas del ecosistema ORBI y cómo se relacionan con este centro de trabajo.</p>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {[
                  { nombre: 'ORBI O&M Work Center', estado: 'En uso', activo: true, texto: 'Este sistema. Órdenes de trabajo, planificación, terreno, permisos de trabajo, cierre e indicadores para jefatura, coordinación, supervisión y técnicos.' },
                  { nombre: 'ORBI Live Control Center', estado: 'En diseño', activo: false, texto: 'Operación en tiempo real: monitoreo de subestaciones, alarmas SCADA, curvas de potencia e incidentes con el Coordinador Eléctrico Nacional.' },
                  { nombre: 'ORBI Corporate Assistant', estado: 'Sistema aparte', activo: false, texto: 'Gestión administrativa corporativa: recursos humanos, finanzas, contabilidad y comunicaciones internas.' },
                ].map(s => (
                  <section key={s.nombre} className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="text-base font-semibold text-ink">{s.nombre}</h2>
                      <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.activo ? 'bg-ok/15 text-ok' : 'bg-surface-raised text-ink-muted'}`}>{s.estado}</span>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-ink-muted">{s.texto}</p>
                  </section>
                ))}
              </div>
            </div>
          )}

          {activeView === 'Flota' && (
            <OrbiFleetStandaloneShell userRole={userRole} />
          )}

          {activeView === 'Repuestos' && (
            <RepuestosHerramientas
              repuestos={repuestos}
              herramientas={herramientas}
              ots={ots}
              plantas={plantas}
              onUpdateRepuestos={handleUpdateRepuestos}
              onUpdateHerramientas={handleUpdateHerramientas}
              userRole={userRole}
              activeUserName={userName}
              onAddAuditLog={addAuditLogEvent}
              onUpdateOts={handleUpdateOts}
              escalaciones={escalaciones}
              onUpdateEscalaciones={handleUpdateEscalaciones}
            />
          )}

          {activeView === 'People' && (
            <PeopleResource
              personas={recursosPersonas}
              onUpdate={handleUpdateRecursosPersonas}
              userRole={userRole}
              ots={ots}
              onUpdateOts={handleUpdateOts}
              onAddAuditLog={addAuditLogEvent}
              escalaciones={escalaciones}
              onUpdateEscalaciones={handleUpdateEscalaciones}
            />
          )}

          {activeView === 'Escalaciones' && (
            <EscalationCenter
              escalaciones={escalaciones}
              ots={ots}
              plantas={plantas}
              onUpdate={handleUpdateEscalaciones}
              userRole={userRole}
              activeUserName={userName}
              onAddAuditLog={addAuditLogEvent}
              onUpdateOts={handleUpdateOts}
            />
          )}

          {activeView === 'AuditLog' && (
            <AuditLog
              logs={auditLogs}
            />
          )}

          {activeView === 'ConexionIA' && <ConexionIA userRole={userRole} />}

          {activeView === 'FotonPrime' && (
            <FotonPrime
              ots={ots}
              plantas={plantas}
              personas={recursosPersonas}
              vehiculos={vehiculos}
              repuestos={repuestos}
              herramientas={herramientas}
            />
          )}

          {activeView === 'DemoHub' && (
            <ExecutiveDemoHub
              onNavigate={handleNavigateWithFilters}
              userRole={userRole}
              activeUserName={userName}
              onAddAuditLog={addAuditLogEvent}
            />
          )}

          {activeView === 'DemoReadiness' && (
            <DemoReadiness
              ots={ots}
              plantas={plantas}
              userRole={userRole}
              activeUserName={userName}
              onUpdateOts={handleUpdateOts}
              onAddAuditLog={addAuditLogEvent}
              onNavigate={handleNavigateWithFilters}
            />
          )}

          {activeView === 'Configuracion' && (
            <div>
              <PageHeader titulo="Configuración" migas={['Inicio', 'Configuración']} />
              <section className="max-w-xl rounded-[var(--radius-card)] border border-line bg-surface p-6">
                <h2 className="text-base font-semibold text-ink">Copia local de los datos</h2>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                  Este equipo guarda una copia de los datos para trabajar sin señal. Si ves datos inconsistentes, puedes borrar la copia y volver a descargarla desde el servidor. Los datos del servidor no se modifican.
                </p>
                <div className="mt-4">
                {['SUPER_ADMIN_ORBI', 'JEFE_OM'].includes(userRole) ? (
                  <Button
                    variant="danger"
                    icon={<RefreshCw />}
                    onClick={async () => {
                      if (!(await confirmar({
                        titulo: '¿Recargar los datos desde el servidor?',
                        mensaje: 'Se borra la copia de este navegador y se vuelve a descargar todo. Los datos del servidor no se modifican.',
                        accion: 'Recargar',
                      }))) return;
                      clearLocalMirrorAndReload();
                    }}
                  >
                    Recargar datos desde el servidor
                  </Button>
                ) : (
                  <p className="text-sm text-warn">Solo Super Admin o Jefe O&amp;M pueden recargar la copia local.</p>
                )}
                </div>
              </section>
            </div>
          )}
          </Suspense>
          </ErrorBoundary>
          </div>
        </main>
      </div>
    </div>
  );
}
