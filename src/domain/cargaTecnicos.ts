/**
 * 17L — Carga de técnicos: horas estimadas por persona y día de una semana, y conflictos de programación.
 * Reemplaza el planificador antiguo (fecha fija, cuadrillas y sugerencias simuladas).
 * Solo cuenta OTs activas (no completadas ni canceladas) con fecha programada o de inicio.
 */
import type { OT } from '../types';
import { esFinal } from './otStateMachine';

export const LIMITE_HH_DIA = 12;
export const LIMITE_HH_SEMANA = 45;
/** Sobre estas horas se marca "Alta carga" (antes de llegar al límite). */
const ALTA_DIA = 9;
const ALTA_SEMANA = 36;

export type EstadoCarga = 'Disponible' | 'Normal' | 'Alta carga' | 'Sobrecargado';

export interface CargaPersona {
  nombre: string;
  /** Horas estimadas por día de la semana (lunes a domingo). */
  horasPorDia: number[];
  otsPorDia: OT[][];
  horasSemana: number;
  otsSemana: number;
  estado: EstadoCarga;
  /** OTs de la semana sin horas estimadas (no suman carga). */
  sinHoras: number;
}

export type TipoConflicto = 'sobrecarga_dia' | 'sobrecarga_semana' | 'misma_hora' | 'critica_sin_tecnico' | 'vencida_sin_fecha' | 'permiso_sin_responsable';

export interface Conflicto {
  id: string;
  tipo: TipoConflicto;
  gravedad: 'alta' | 'media';
  mensaje: string;
  persona?: string;
  ot?: string;
}

const norm = (s?: string) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
export const fechaDeOT = (o: OT) => (o.fechaProgramada || o.fechaInicio || '').slice(0, 10);
export const personaDeOT = (o: OT) => o.tecnicoAsignado || o.responsable || '';
const horasDe = (o: OT) => (Number.isFinite(o.hhEstimadas) && o.hhEstimadas > 0 ? o.hhEstimadas : 0);

function sumarDiasIso(iso: string, n: number): string {
  const [a, m, d] = iso.split('-').map(Number);
  const f = new Date(a, m - 1, d + n);
  return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
}

export function diasDeSemana(lunes: string): string[] {
  return Array.from({ length: 7 }, (_, i) => sumarDiasIso(lunes, i));
}

function estadoDe(horasPorDia: number[], horasSemana: number): EstadoCarga {
  const maxDia = Math.max(0, ...horasPorDia);
  if (maxDia > LIMITE_HH_DIA || horasSemana > LIMITE_HH_SEMANA) return 'Sobrecargado';
  if (maxDia > ALTA_DIA || horasSemana > ALTA_SEMANA) return 'Alta carga';
  if (horasSemana > 0) return 'Normal';
  return 'Disponible';
}

/**
 * Carga por persona en la semana que parte el lunes indicado.
 * Incluye a las personas listadas (aunque no tengan OTs) y a quien tenga OTs asignadas esa semana.
 */
export function cargaSemanal(ots: OT[], personas: string[], lunes: string): CargaPersona[] {
  const dias = diasDeSemana(lunes);
  const activas = ots.filter(o => !esFinal(o.estado) && dias.includes(fechaDeOT(o)) && personaDeOT(o));
  const nombres = new Map<string, string>();
  for (const p of personas) if (p.trim()) nombres.set(norm(p), p.trim());
  for (const o of activas) if (!nombres.has(norm(personaDeOT(o)))) nombres.set(norm(personaDeOT(o)), personaDeOT(o).trim());

  return [...nombres.entries()].map(([clave, nombre]) => {
    const suyas = activas.filter(o => norm(personaDeOT(o)) === clave);
    const otsPorDia = dias.map(d => suyas.filter(o => fechaDeOT(o) === d)
      .sort((a, b) => (a.horaInicioEstimada || '').localeCompare(b.horaInicioEstimada || '')));
    const horasPorDia = otsPorDia.map(l => l.reduce((s, o) => s + horasDe(o), 0));
    const horasSemana = horasPorDia.reduce((s, h) => s + h, 0);
    return {
      nombre,
      horasPorDia,
      otsPorDia,
      horasSemana,
      otsSemana: suyas.length,
      estado: estadoDe(horasPorDia, horasSemana),
      sinHoras: suyas.filter(o => horasDe(o) === 0).length,
    };
  }).sort((a, b) => b.horasSemana - a.horasSemana || a.nombre.localeCompare(b.nombre, 'es'));
}

const fechaCorta = (iso: string) => iso.split('-').reverse().slice(0, 2).join('/');

/** Conflictos de la semana (personas) y de las OTs activas en general (criticas sin técnico, vencidas sin fecha…). */
export function conflictos(ots: OT[], carga: CargaPersona[], lunes: string, hoy: string): Conflicto[] {
  const dias = diasDeSemana(lunes);
  const lista: Conflicto[] = [];
  for (const p of carga) {
    p.horasPorDia.forEach((h, i) => {
      if (h > LIMITE_HH_DIA) {
        lista.push({ id: `dia-${p.nombre}-${dias[i]}`, tipo: 'sobrecarga_dia', gravedad: 'alta', persona: p.nombre,
          mensaje: `${p.nombre} tiene ${h} h estimadas el ${fechaCorta(dias[i])} (máximo ${LIMITE_HH_DIA} h).` });
      }
      const vistas = new Map<string, string>();
      for (const o of p.otsPorDia[i]) {
        const hora = o.horaInicioEstimada;
        if (!hora) continue;
        const otra = vistas.get(hora);
        if (otra) {
          lista.push({ id: `hora-${o.codigo}`, tipo: 'misma_hora', gravedad: 'media', persona: p.nombre, ot: o.codigo,
            mensaje: `${p.nombre} tiene ${otra} y ${o.codigo} a las ${hora} del ${fechaCorta(dias[i])}.` });
        } else vistas.set(hora, o.codigo);
      }
    });
    if (p.horasSemana > LIMITE_HH_SEMANA) {
      lista.push({ id: `semana-${p.nombre}`, tipo: 'sobrecarga_semana', gravedad: 'alta', persona: p.nombre,
        mensaje: `${p.nombre} suma ${p.horasSemana} h estimadas en la semana (máximo ${LIMITE_HH_SEMANA} h).` });
    }
  }
  for (const o of ots) {
    if (esFinal(o.estado)) continue;
    const critica = o.prioridad === 'Crítica' || o.criticidad === 'Crítica';
    if (critica && !personaDeOT(o)) {
      lista.push({ id: `critica-${o.codigo}`, tipo: 'critica_sin_tecnico', gravedad: 'alta', ot: o.codigo,
        mensaje: `${o.codigo} (${o.plantaNombre}) es crítica y no tiene técnico.` });
    }
    if (o.fechaLimite && o.fechaLimite < hoy && !o.fechaProgramada) {
      lista.push({ id: `vencida-${o.codigo}`, tipo: 'vencida_sin_fecha', gravedad: 'media', ot: o.codigo,
        mensaje: `${o.codigo} venció el ${fechaCorta(o.fechaLimite)} y no tiene fecha programada.` });
    }
    if (o.requierePermisoTrabajo && !personaDeOT(o)) {
      lista.push({ id: `permiso-${o.codigo}`, tipo: 'permiso_sin_responsable', gravedad: 'media', ot: o.codigo,
        mensaje: `${o.codigo} requiere permiso de trabajo y no tiene técnico responsable.` });
    }
  }
  return lista.sort((a, b) => (a.gravedad === b.gravedad ? 0 : a.gravedad === 'alta' ? -1 : 1));
}
