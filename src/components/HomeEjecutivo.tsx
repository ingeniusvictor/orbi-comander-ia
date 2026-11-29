/**
 * Inicio: página de entrada clara (estructura tipo SoftWrench).
 * Cuatro números que importan para el día (cada uno lleva a su pantalla), el trabajo programado
 * para hoy, las OTs vencidas y los accesos a los módulos. Sin textos de relleno ni datos inventados:
 * todo se calcula con las OTs reales y las reglas del dominio (aprobación, cierre, plazos).
 */
import React, { useMemo } from 'react';
import {
  Inbox,
  ClipboardCheck,
  AlarmClock,
  ChevronRight,
  FileText,
  Calendar,
  BarChart2,
  Wrench,
  Sun,
  ShieldAlert,
  Package,
  Truck,
  Users,
  AlertTriangle,
  Smartphone,
  UserPlus,
  type LucideIcon,
} from 'lucide-react';
import { Planta, OT, HSEFinding, Vehiculo, RecursoPersona, Repuesto, Herramienta, Escalation } from '../types';
import PageHeader from './ui/PageHeader';
import Button from './ui/Button';
import { pendientesDeAprobacion, ALERTA_DIAS_APROBACION } from '../domain/aprobacion';
import { colaDeRevision, META_CIERRE_DIAS } from '../domain/cierre';
import { pendientesDeAsignar } from '../domain/asignacion';
import { plazosDe, diaOperacion } from '../domain/plazos';
import { softwrenchCodeOf } from '../domain/otStateMachine';
import { localIsoDate } from '../domain/cmms';

interface HomeEjecutivoProps {
  plantas: Planta[];
  ots: OT[];
  findings: HSEFinding[];
  /** Vista y filtros opcionales (p. ej. { bandeja: 'aprobar' } para abrir esa pestaña del OT Center). */
  onNavigate: (view: string, filters?: Record<string, unknown>) => void;
  vehiculos?: Vehiculo[];
  recursosPersonas?: RecursoPersona[];
  repuestos?: Repuesto[];
  herramientas?: Herramienta[];
  escalaciones?: Escalation[];
  userRole?: string;
}

const TERMINADA = new Set(['COMPL', 'CLOSED', 'CAN']);

function plural(n: number, uno: string, varios: string) {
  return `${n} ${n === 1 ? uno : varios}`;
}

type Tono = 'neutro' | 'warn' | 'danger' | 'ok';
const TONO_NUMERO: Record<Tono, string> = { neutro: 'text-ink', warn: 'text-warn', danger: 'text-danger', ok: 'text-ok' };

function Indicador({ icon: Icon, titulo, valor, detalle, tono, onClick }: {
  icon: LucideIcon; titulo: string; valor: number; detalle: string; tono: Tono; onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex flex-col rounded-[var(--radius-card)] border border-line bg-surface p-5 text-left transition-colors hover:border-ink-subtle"
    >
      <span className="flex items-center justify-between gap-2 text-sm font-medium text-ink-muted">
        <span className="flex items-center gap-2"><Icon className="h-4 w-4" aria-hidden="true" />{titulo}</span>
        <ChevronRight className="h-4 w-4 text-ink-subtle transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
      </span>
      <span className={`mt-3 font-display text-4xl font-semibold tabular-nums leading-none ${TONO_NUMERO[tono]}`}>{valor}</span>
      <span className="mt-2 text-sm text-ink-muted">{detalle}</span>
    </button>
  );
}

function Panel({ titulo, accion, children }: { titulo: string; accion?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex flex-col rounded-[var(--radius-card)] border border-line bg-surface">
      <div className="flex min-h-14 items-center justify-between gap-3 border-b border-line px-5 py-3">
        <h2 className="text-base font-semibold text-ink">{titulo}</h2>
        {accion}
      </div>
      <div className="flex-1">{children}</div>
    </section>
  );
}

function Vacio({ texto }: { texto: string }) {
  return <p className="px-5 py-8 text-center text-sm text-ink-muted">{texto}</p>;
}

const MODULOS: { id: string; nombre: string; texto: string; icon: LucideIcon; roles?: string[]; ocultoA?: string[] }[] = [
  { id: 'OTs', nombre: 'ORBI OT Center', texto: 'Órdenes de trabajo, asignación y revisión', icon: FileText },
  { id: 'Workspace', nombre: 'ORBI Workspace', texto: 'Programación y despacho', icon: Calendar },
  { id: 'Terreno', nombre: 'Vista Terreno', texto: 'Ejecución en el teléfono', icon: Smartphone },
  { id: 'Maestros', nombre: 'Activos y Preventivos', texto: 'Activos, checklists y planes', icon: Wrench, ocultoA: ['TECNICO_OM', 'INGENIERO_OM', 'LECTURA_CLIENTE'] },
  { id: 'BI', nombre: 'ORBI Insight Center', texto: 'Indicadores e informes', icon: BarChart2 },
  { id: 'Plantas', nombre: 'Matriz de Plantas', texto: 'Plantas, clientes y responsables', icon: Sun },
  { id: 'HSE', nombre: 'HSE y Calidad', texto: 'Hallazgos de seguridad y calidad', icon: ShieldAlert },
  { id: 'Escalaciones', nombre: 'Riesgos y Escalamientos', texto: 'Bloqueos y escalamientos abiertos', icon: AlertTriangle },
  { id: 'Repuestos', nombre: 'Repuestos y Herramientas', texto: 'Stock por planta y movimientos', icon: Package },
  { id: 'Flota', nombre: 'Flota y Logística', texto: 'Vehículos y documentos', icon: Truck },
  { id: 'Organigrama', nombre: 'Organigrama O&M', texto: 'Equipo y responsables', icon: Users },
];

export default function HomeEjecutivo({ plantas, ots, onNavigate, escalaciones = [], userRole = 'JEFE_OM' }: HomeEjecutivoProps) {
  const hoy = localIsoDate();

  const datos = useMemo(() => {
    const aprobar = pendientesDeAprobacion(ots);
    const cierre = colaDeRevision(ots, hoy, escalaciones);
    const asignar = pendientesDeAsignar(ots, plantas);
    // 17G: el jefe de terreno ve todo el flujo de un vistazo
    const cuenta = (codes: string[]) => ots.filter(o => codes.includes(softwrenchCodeOf(o.estado) ?? '')).length;
    const flujo = [
      { nombre: 'Por aprobar', valor: aprobar.length, bandeja: 'aprobar' },
      { nombre: 'Por asignar', valor: asignar.length, bandeja: 'asignar' },
      { nombre: 'Asignadas y programadas', valor: cuenta(['RTBSCH', 'DAPPR']) - asignar.length },
      { nombre: 'En progreso', valor: cuenta(['INPROG']) },
      { nombre: 'Pausadas', valor: cuenta(['HOLD']) },
      { nombre: 'Por revisar', valor: cierre.length - cierre.filter(c => c.etapa === 'QA').length, bandeja: 'cierre' },
      { nombre: 'Revisión QA', valor: cierre.filter(c => c.etapa === 'QA').length, bandeja: 'cierre' },
      { nombre: 'Completadas', valor: cuenta(['CLOSED']) },
    ];
    const plazos = plazosDe(ots, plantas, hoy);
    const vencidas = plazos.filter(f => f.plazo.estado === 'vencida').sort((a, b) => b.plazo.atraso - a.plazo.atraso);
    const porVencer = plazos.filter(f => f.plazo.estado === 'por_vencer').length;
    const hoyLista = ots
      .filter(o => o.fechaInicio && diaOperacion(o.fechaInicio) === hoy && !TERMINADA.has(softwrenchCodeOf(o.estado) ?? ''))
      .sort((a, b) => a.plantaNombre.localeCompare(b.plantaNombre, 'es'));
    return {
      aprobar,
      aprobarAlerta: aprobar.filter(a => a.dias >= ALERTA_DIAS_APROBACION).length,
      cierre,
      cierreQA: cierre.filter(c => c.etapa === 'QA').length,
      cierreAtrasadas: cierre.filter(c => c.dias > META_CIERRE_DIAS).length,
      asignar,
      flujo,
      vencidas,
      porVencer,
      hoyLista,
      sinTecnicoHoy: hoyLista.filter(o => !o.responsable).length,
    };
  }, [ots, plantas, escalaciones, hoy]);

  const fechaLarga = new Date(`${hoy}T12:00:00`).toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' });
  const modulos = MODULOS.filter(m => !m.ocultoA?.includes(userRole));

  return (
    <div>
      <PageHeader
        titulo="Inicio"
        migas={['Inicio', fechaLarga.charAt(0).toUpperCase() + fechaLarga.slice(1)]}
        acciones={
          <>
            <Button variant="primary" icon={<FileText />} onClick={() => onNavigate('OTs')}>Abrir OT Center</Button>
            <Button icon={<Calendar />} onClick={() => onNavigate('Workspace')}>Programación</Button>
          </>
        }
      />

      {/* Los cuatro números del día */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Indicador
          icon={UserPlus}
          titulo="Por asignar"
          valor={datos.asignar.length}
          tono={datos.asignar.length > 0 ? 'warn' : 'neutro'}
          detalle={datos.asignar.length === 0 ? 'Todas las OTs tienen técnico' : `La más antigua espera ${plural(datos.asignar[0].dias, 'día', 'días')}`}
          onClick={() => onNavigate('OTs', { bandeja: 'asignar' })}
        />
        <Indicador
          icon={ClipboardCheck}
          titulo="Por revisar"
          valor={datos.cierre.length}
          tono={datos.cierreAtrasadas > 0 ? 'warn' : 'neutro'}
          detalle={datos.cierre.length === 0 ? 'Nada terminado esperando revisión' : `${datos.cierreQA} en Revisión QA · ${datos.cierreAtrasadas === 0 ? `ninguna con más de ${META_CIERRE_DIAS} días` : `${plural(datos.cierreAtrasadas, 'lleva', 'llevan')} más de ${META_CIERRE_DIAS} días`}`}
          onClick={() => onNavigate('OTs', { bandeja: 'cierre' })}
        />
        <Indicador
          icon={AlarmClock}
          titulo="Vencidas"
          valor={datos.vencidas.length}
          tono={datos.vencidas.length > 0 ? 'danger' : 'ok'}
          detalle={datos.porVencer === 0 ? 'Ninguna vence en los próximos 3 días' : `${plural(datos.porVencer, 'vence', 'vencen')} en los próximos 3 días`}
          onClick={() => onNavigate('OTs', { bandeja: 'plazos' })}
        />
        <Indicador
          icon={Inbox}
          titulo="Por aprobar (gasto extra)"
          valor={datos.aprobar.length}
          tono={datos.aprobarAlerta > 0 ? 'warn' : 'neutro'}
          detalle={datos.aprobar.length === 0 ? 'Ningún gasto extra esperando aprobación' : datos.aprobarAlerta > 0 ? `${plural(datos.aprobarAlerta, 'espera', 'esperan')} ${ALERTA_DIAS_APROBACION} días o más` : `La más antigua espera ${plural(datos.aprobar[0].dias, 'día', 'días')}`}
          onClick={() => onNavigate('OTs', { bandeja: 'aprobar' })}
        />
      </div>

      {/* 17G: flujo completo de OTs (quién tiene qué) */}
      <section aria-label="Flujo de OTs" className="mt-6 rounded-[var(--radius-card)] border border-line bg-surface p-4">
        <h2 className="mb-3 text-sm font-semibold text-ink">Flujo de OTs</h2>
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
          {datos.flujo.map(paso => (
            <li key={paso.nombre}>
              {paso.bandeja ? (
                <button type="button" onClick={() => onNavigate('OTs', { bandeja: paso.bandeja })}
                  className="flex min-h-16 w-full flex-col items-start justify-center rounded-lg border border-line px-3 py-2 text-left hover:bg-surface-raised focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">
                  <span className="text-xs text-ink-muted">{paso.nombre}</span>
                  <span className="font-display text-xl font-semibold text-ink">{paso.valor}</span>
                </button>
              ) : (
                <div className="flex min-h-16 flex-col justify-center rounded-lg border border-line px-3 py-2">
                  <span className="text-xs text-ink-muted">{paso.nombre}</span>
                  <span className="font-display text-xl font-semibold text-ink">{paso.valor}</span>
                </div>
              )}
            </li>
          ))}
        </ol>
        <p className="mt-2 text-xs text-ink-muted">
          Programadas hoy: {datos.hoyLista.length}{datos.sinTecnicoHoy > 0 ? ` (${datos.sinTecnicoHoy} sin técnico)` : ''}.
        </p>
      </section>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-5">
        <div className="xl:col-span-3">
          <Panel
            titulo="Trabajo de hoy"
            accion={datos.hoyLista.length > 0 && <Button size="sm" variant="ghost" onClick={() => onNavigate('Workspace')}>Ver programación</Button>}
          >
            {datos.hoyLista.length === 0 ? <Vacio texto="No hay OTs programadas para hoy." /> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-xs font-semibold text-ink-muted">
                      <th scope="col" className="px-5 py-2.5">OT</th>
                      <th scope="col" className="px-3 py-2.5">Planta</th>
                      <th scope="col" className="px-3 py-2.5">Tipo</th>
                      <th scope="col" className="px-3 py-2.5">Técnico</th>
                      <th scope="col" className="px-5 py-2.5">Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {datos.hoyLista.slice(0, 8).map(o => (
                      <tr key={o.codigo} className="h-10 border-b border-line last:border-0">
                        <td className="whitespace-nowrap px-5 font-mono text-[13px] text-ink">{o.codigo}</td>
                        <td className="max-w-[180px] truncate px-3 text-ink" title={o.plantaNombre}>{o.plantaNombre}</td>
                        <td className="whitespace-nowrap px-3 text-ink-muted">{o.tipo}</td>
                        <td className="max-w-[160px] truncate px-3">{o.responsable ? <span className="text-ink">{o.responsable}</span> : <span className="text-warn">Sin asignar</span>}</td>
                        <td className="whitespace-nowrap px-5 text-ink-muted">{o.estado}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {datos.hoyLista.length > 8 && (
                  <p className="border-t border-line px-5 py-2.5 text-sm text-ink-muted">y {datos.hoyLista.length - 8} más</p>
                )}
              </div>
            )}
          </Panel>
        </div>

        <div className="xl:col-span-2">
          <Panel
            titulo="Más atrasadas"
            accion={datos.vencidas.length > 0 && <Button size="sm" variant="ghost" onClick={() => onNavigate('OTs', { bandeja: 'plazos' })}>Ver plazos</Button>}
          >
            {datos.vencidas.length === 0 ? <Vacio texto="No hay OTs vencidas." /> : (
              <ul>
                {datos.vencidas.slice(0, 6).map(({ ot, plazo }) => (
                  <li key={ot.codigo} className="flex items-center justify-between gap-3 border-b border-line px-5 py-2.5 last:border-0">
                    <span className="min-w-0">
                      <span className="block font-mono text-[13px] text-ink">{ot.codigo}</span>
                      <span className="block truncate text-sm text-ink-muted">{ot.plantaNombre} · {ot.tipo}</span>
                    </span>
                    <span className="shrink-0 rounded-full bg-danger/15 px-2.5 py-0.5 text-xs font-semibold text-danger">
                      {plural(plazo.atraso, 'día', 'días')} de atraso
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>

      {/* Accesos a los módulos */}
      <section className="mt-8">
        <h2 className="mb-3 text-base font-semibold text-ink">Módulos</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {modulos.map(m => {
            const Icon = m.icon;
            return (
              // Enlace (no botón): el menú lateral ya tiene botones con estos nombres
              <a
                key={m.id}
                href={`#${m.id}`}
                onClick={(e) => { e.preventDefault(); onNavigate(m.id); }}
                className="group flex min-h-16 items-center gap-3 rounded-[var(--radius-card)] border border-line bg-surface px-4 py-3 text-left transition-colors hover:border-ink-subtle"
              >
                <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-raised text-ink-muted group-hover:text-accent">
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-ink">{m.nombre}</span>
                  <span className="block truncate text-xs text-ink-muted">{m.texto}</span>
                </span>
              </a>
            );
          })}
        </div>
      </section>
    </div>
  );
}
