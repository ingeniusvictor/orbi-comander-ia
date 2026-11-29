/**
 * Usuarios activos de la plataforma (nombre y rol) para las listas de asignación.
 * El organigrama es referencial; quien tiene cuenta debe poder recibir OTs aunque no figure en él.
 * Se guarda una copia en el equipo para trabajar sin señal.
 */
import { api } from './serverSync';

export interface MiembroEquipo { nombre: string; rol: string }

const CLAVE = 'orbi_equipo_cache';

export function equipoGuardado(): MiembroEquipo[] {
  try {
    const raw = localStorage.getItem(CLAVE);
    const data = raw ? JSON.parse(raw) : [];
    return Array.isArray(data) ? data.filter(m => m && typeof m.nombre === 'string' && typeof m.rol === 'string') : [];
  } catch {
    return [];
  }
}

/** Nombres del equipo con alguno de los roles indicados. */
export function nombresDelEquipo(roles: string[]): string[] {
  return equipoGuardado().filter(m => roles.includes(m.rol)).map(m => m.nombre);
}

export async function actualizarEquipo(): Promise<void> {
  try {
    const r = await api<{ equipo: MiembroEquipo[] }>('/equipo');
    localStorage.setItem(CLAVE, JSON.stringify(r.equipo ?? []));
  } catch {
    // Sin acceso (técnico) o sin señal: se mantiene la copia anterior
  }
}


/**
 * Personas para una lista de asignación: primero los usuarios de la plataforma con esos roles
 * (pueden recibir y ejecutar OTs) y después el resto del organigrama, sin repetir nombres.
 */
export function personasAsignables<T extends { id: string; name: string; role: string; zona?: string }>(organigrama: T[], roles: string[]): { id: string; name: string; role: string; zona?: string }[] {
  const usuarios = equipoGuardado().filter(m => roles.includes(m.rol)).map(m => ({ id: `usr-${m.nombre}`, name: m.nombre, role: m.rol }));
  const vistos = new Set(usuarios.map(u => u.name));
  return [...usuarios, ...organigrama.filter(n => roles.includes(String(n.role)) && !vistos.has(n.name))];
}
