/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  MapPin,
  User,
  Zap,
  Clock,
  Hammer,
  AlertOctagon,
  ShieldAlert,
  ArrowRight,
  CloudSun,
} from 'lucide-react';
import { Planta, OT, OrganigramaNode } from '../types';
import { esActiva, esTerminadaEnTerreno } from '../domain/otStateMachine';
import { localIsoDate } from '../domain/cmms';
import PageHeader from './ui/PageHeader';
import Button from './ui/Button';
import { Badge } from './ui/StatusBadge';

interface ZonasProps {
  plantas: Planta[];
  ots: OT[];
  organigrama: OrganigramaNode[];
  onNavigate: (view: string, filter?: any) => void;
}

export default function Zonas({
  plantas,
  ots,
  organigrama,
  onNavigate,
}: ZonasProps) {

  const zonas = [
    {
      id: 'Norte',
      nombre: 'Zona Norte',
      region: 'Región de Tarapacá, Antofagasta y Atacama',
      supervisorId: '5', // Alejandro Rojas
      clima: 'Despoblado de nubes, radiación máxima. Polvo constante.'
    },
    {
      id: 'Centro',
      nombre: 'Zona Centro',
      region: 'Región de Coquimbo, Metropolitana y O\'Higgins',
      supervisorId: '6', // Mauricio Valdés
      clima: 'Nubosidad matinal parcial, radiación moderada.'
    },
    {
      id: 'Sur',
      nombre: 'Zona Sur',
      region: 'Región del Maule, Ñuble y Biobío',
      supervisorId: '7', // Francisco Jara
      clima: 'Nublado con lloviznas intermitentes. Limpieza natural activa.'
    }
  ];

  // Calcular métricas para cada zona en tiempo real
  const getZoneMetrics = (zonaId: 'Norte' | 'Centro' | 'Sur') => {
    const plantasZona = plantas.filter((p) => p.zona === zonaId);
    const totalMwp = plantasZona.reduce((acc, p) => acc + p.mwp, 0);

    // Nombres de plantas en esta zona
    const nombresPlantas = plantasZona.map((p) => p.id);

    // OTs de plantas en esta zona
    const otsZona = ots.filter((o) => nombresPlantas.includes(o.plantaId));
    const hoy = localIsoDate();

    const otsAbiertas = otsZona.filter((o) => esActiva(o.estado) && !esTerminadaEnTerreno(o.estado)).length;
    const hhConsumidas = otsZona.reduce((acc, o) => acc + o.hhReales, 0);
    const preventivosAtrasados = otsZona.filter(
      // 17G: preventivas sin ejecutar con la fecha límite ya pasada (antes solo contaba las "Nueva")
      (o) => o.tipo === 'Preventiva' && esActiva(o.estado) && !esTerminadaEnTerreno(o.estado) && !!o.fechaLimite && o.fechaLimite < hoy
    ).length;

    const correctivosCriticos = otsZona.filter(
      (o) => o.tipo === 'Correctiva' && o.prioridad === 'Crítica' && esActiva(o.estado)
    ).length;

    // Supervisor de la zona
    const supervisor = organigrama.find((node) => node.role === 'SUPERVISOR_TERRENO' && node.zona === zonaId);

    // Alertas específicas por zona
    const alertas: string[] = [];
    if (correctivosCriticos > 0) {
      alertas.push(`${correctivosCriticos} Correctivo(s) Crítico(s) en curso.`);
    }
    if (preventivosAtrasados > 0) {
      alertas.push(`${preventivosAtrasados} Mantenimiento Preventivo atrasado.`);
    }

    // Alerta de disponibilidad de planta
    const plantasDetenidas = plantasZona.filter((p) => p.estado === 'Fuera de Servicio' || p.estado === 'Limitada');
    if (plantasDetenidas.length > 0) {
      plantasDetenidas.forEach((p) => {
        alertas.push(`Planta "${p.name}" reporta estado: ${p.estado}.`);
      });
    }

    const sinAlertas = alertas.length === 0;
    if (sinAlertas) {
      alertas.push('Operación estable sin desvíos reportados.');
    }

    return {
      plantas: plantasZona,
      mwp: totalMwp.toFixed(1),
      otsAbiertas,
      hhConsumidas,
      preventivosAtrasados,
      correctivosCriticos,
      supervisor: supervisor ? supervisor.name : 'No Asignado',
      supervisorEmail: supervisor ? supervisor.email : '',
      alertas,
      sinAlertas,
    };
  };

  return (
    <div className="space-y-6">
      <PageHeader titulo="Zonas Operacionales" migas={['Inicio', 'Zonas Operacionales']}>
        <p className="text-sm text-ink-muted">
          Distribución de plantas, personal y eventos de mantenimiento en las 3 zonas.
        </p>
      </PageHeader>

      {/* Grid de 3 Zonas Principales */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {zonas.map((zona) => {
          const metrics = getZoneMetrics(zona.id as any);

          return (
            <section
              key={zona.id}
              aria-label={zona.nombre}
              className="bg-surface rounded-[var(--radius-card)] border border-line p-5 flex flex-col justify-between"
            >
              <div>
                {/* Cabecera de la Zona */}
                <div className="flex justify-between items-start gap-3 mb-1">
                  <h2 className="text-lg font-semibold text-ink">{zona.nombre}</h2>
                  <MapPin className="h-5 w-5 text-ink-muted shrink-0" aria-hidden="true" />
                </div>

                <p className="text-sm text-ink-muted mb-4">{zona.region}</p>

                {/* Supervisor de la Zona */}
                <div className="bg-surface-raised rounded-[var(--radius-control)] p-3 border border-line mb-4 flex items-center gap-3">
                  <div className="h-9 w-9 rounded-full bg-surface flex items-center justify-center border border-line shrink-0">
                    <User className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-ink-muted">Supervisor responsable</div>
                    <div className="text-sm font-semibold text-ink">{metrics.supervisor}</div>
                    {metrics.supervisorEmail && (
                      <div className="text-xs text-ink-muted truncate">{metrics.supervisorEmail}</div>
                    )}
                  </div>
                </div>

                {/* KPIs de la Zona */}
                <dl className="grid grid-cols-2 gap-3 mb-4">
                  <div className="bg-surface-raised p-3 rounded-[var(--radius-control)] border border-line">
                    <dt className="text-xs font-medium text-ink-muted flex items-center gap-1.5">
                      <Zap className="h-3.5 w-3.5" aria-hidden="true" /> Potencia
                    </dt>
                    <dd className="text-base font-semibold text-ink mt-1 tabular-nums">{metrics.mwp} MWp</dd>
                    <dd className="text-xs text-ink-muted">{metrics.plantas.length} plantas</dd>
                  </div>

                  <div className="bg-surface-raised p-3 rounded-[var(--radius-control)] border border-line">
                    <dt className="text-xs font-medium text-ink-muted flex items-center gap-1.5">
                      <Hammer className="h-3.5 w-3.5" aria-hidden="true" /> OTs en curso
                    </dt>
                    <dd className="text-base font-semibold text-ink mt-1 tabular-nums">{metrics.otsAbiertas} abiertas</dd>
                    <dd className="text-xs text-ink-muted tabular-nums">{metrics.hhConsumidas} HH registradas</dd>
                  </div>

                  <div className="bg-surface-raised p-3 rounded-[var(--radius-control)] border border-line">
                    <dt className="text-xs font-medium text-ink-muted flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" /> Preventivos atrasados
                    </dt>
                    <dd className={`text-base font-semibold mt-1 tabular-nums ${metrics.preventivosAtrasados > 0 ? 'text-warn' : 'text-ink'}`}>
                      {metrics.preventivosAtrasados}
                    </dd>
                  </div>

                  <div className="bg-surface-raised p-3 rounded-[var(--radius-control)] border border-line">
                    <dt className="text-xs font-medium text-ink-muted flex items-center gap-1.5">
                      <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" /> Correctivos críticos
                    </dt>
                    <dd className={`text-base font-semibold mt-1 tabular-nums ${metrics.correctivosCriticos > 0 ? 'text-danger' : 'text-ink'}`}>
                      {metrics.correctivosCriticos}
                    </dd>
                  </div>
                </dl>

                {/* Alertas de la zona */}
                <div className="pt-4 border-t border-line">
                  <h3 className="text-xs font-medium text-ink-muted mb-2 flex items-center gap-1.5">
                    <AlertOctagon className={`h-3.5 w-3.5 ${metrics.sinAlertas ? '' : 'text-danger'}`} aria-hidden="true" />
                    Alertas de la zona
                  </h3>
                  <ul className="space-y-1.5 max-h-28 overflow-y-auto text-sm">
                    {metrics.alertas.map((alerta, idx) => (
                      <li key={idx} className={`flex items-start gap-2 ${metrics.sinAlertas ? 'text-ink-muted' : 'text-ink'}`}>
                        <span
                          aria-hidden="true"
                          className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${metrics.sinAlertas ? 'bg-ok' : 'bg-warn'}`}
                        />
                        <span>{alerta}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Acciones */}
              <div className="mt-5 grid grid-cols-2 gap-2">
                <Button size="sm" onClick={() => onNavigate('Plantas', { zona: zona.id })}>
                  Ver plantas <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
                <Button size="sm" onClick={() => onNavigate('OTs', { zona: zona.id })}>
                  Ver OTs <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>
            </section>
          );
        })}
      </div>

      {/* Condiciones climáticas */}
      <section aria-labelledby="zonas-clima" className="bg-surface border border-line rounded-[var(--radius-card)] p-5">
        <h2 id="zonas-clima" className="text-base font-semibold text-ink mb-4 flex items-center gap-2">
          <CloudSun className="h-4 w-4 text-ink-muted" aria-hidden="true" /> Condiciones climáticas de cada zona
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {zonas.map((z) => (
            <div key={z.id} className="bg-surface-raised border border-line rounded-[var(--radius-control)] p-3">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-ink">{z.nombre}</h3>
                <Badge tono="neutral">Referencial</Badge>
              </div>
              <p className="text-sm text-ink-muted mt-1">{z.clima}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
