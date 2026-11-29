/**
 * Operaciones de OT compartidas por la API de la app (routes.ts) y el servidor MCP (mcp.ts).
 * Un solo camino para crear y modificar: las mismas reglas de rol, de estado (transitionOT) y de conflicto
 * valen para una persona en la pantalla y para una IA conectada en su nombre.
 */
import type { Db } from './db';
import { inTransaction } from './db';
import type { SessionUser } from './auth';
import { applyOTPatch, prepareNewOT, prepareFollowUpOT, linkFollowUp, canReadOT, canWriteOT, type OTPatchRequest } from './otSync';
import * as repo from './repo';
import { todayInOperationZone } from './pm';
import { STORAGE_KEYS } from '../src/data/storage';
import type { OT, Escalation } from '../src/types';
import { siguienteCodigo } from '../src/domain/codigos';
import { esPersonalTerreno } from '../src/data/rolesConfig';

export type Resultado = { status: number; body: { error?: string; ot?: OT; conflicts?: string[] } };

export function withVersion(s: { ot: OT; version: number }): OT {
  return { ...s.ot, _version: s.version };
}

/** Supervisor de la planta (catastro compartido), para las OTs que nacen "Por asignar". */
export function supervisorDePlanta(db: Db, plantaId?: string): string | undefined {
  if (!plantaId) return undefined;
  const plantas = (repo.getCollection(db, STORAGE_KEYS.PLANTAS)?.data as { id?: string; supervisor?: string }[] | undefined) ?? [];
  const s = plantas.find(p => p && p.id === plantaId)?.supervisor;
  return typeof s === 'string' && s.trim() ? s.trim() : undefined;
}

export function crearOT(db: Db, actor: SessionUser, input: OT | undefined): Resultado {
  // 17B: correctivo de seguimiento desde un hallazgo (se crea y se vincula a su origen en una sola operación)
  if (input && typeof input.otOrigen === 'string') {
    const origin = repo.getOT(db, input.otOrigen);
    const prep = prepareFollowUpOT(input, origin?.ot ?? null, actor, fileId => {
      const f = repo.getFile(db, fileId);
      return Boolean(f && f.ot_codigo === input.otOrigen);
    }, todayInOperationZone(), undefined, supervisorDePlanta(db, origin?.ot.plantaId));
    if (prep.ok === false) return { status: prep.status, body: { error: prep.error } };
    if (repo.getOT(db, prep.ot.codigo)) return { status: 409, body: { error: `Ya existe una OT con código ${prep.ot.codigo}.` } };
    const created = inTransaction(db, () => {
      const nueva = repo.insertOT(db, prep.ot, actor.displayName);
      const actual = repo.getOT(db, input.otOrigen!)!;
      if (!repo.saveOT(db, linkFollowUp(actual, prep.ot.codigo, actor), actual.version, actor.displayName)) {
        throw new Error('No se pudo vincular el correctivo a su OT de origen.');
      }
      return nueva;
    });
    return { status: 201, body: { ot: withVersion(created) } };
  }
  const prepared = prepareNewOT(input as OT, actor, undefined, supervisorDePlanta(db, input?.plantaId));
  if (prepared.ok === false) return { status: prepared.status, body: { error: prepared.error } };
  if (repo.getOT(db, prepared.ot.codigo)) return { status: 409, body: { error: `Ya existe una OT con código ${prepared.ot.codigo}.` } };
  const stored = repo.insertOT(db, prepared.ot, actor.displayName);
  return { status: 201, body: { ot: withVersion(stored) } };
}

export function modificarOT(db: Db, actor: SessionUser, codigo: string, body: OTPatchRequest): Resultado {
  if (!body || typeof body !== 'object' || typeof body.changes !== 'object') return { status: 400, body: { error: 'Formato de cambio inválido.' } };
  // Reintento ante escrituras simultáneas sobre la misma OT
  for (let attempt = 0; attempt < 3; attempt++) {
    const stored = repo.getOT(db, codigo);
    if (!stored || !canReadOT(stored.ot, actor)) return { status: 404, body: { error: 'OT no encontrada.' } };
    if (esPersonalTerreno(actor.role) && !canWriteOT(stored.ot, actor)) {
      return { status: 403, body: { error: 'Solo puedes modificar las OTs asignadas a ti.', ot: withVersion(stored) } };
    }
    const escalaciones = (repo.getCollection(db, STORAGE_KEYS.DB_ESCALAMIENTOS)?.data as Escalation[] | undefined) ?? [];
    const result = applyOTPatch(stored, body, actor, fileId => {
      const f = repo.getFile(db, fileId);
      return Boolean(f && f.ot_codigo === stored.ot.codigo);
    }, { escalaciones });
    if (result.ok === false) return { status: result.status, body: { error: result.error, ot: withVersion(stored) } };
    if (result.stored.version === stored.version || repo.saveOT(db, result.stored, stored.version, actor.displayName)) {
      return { status: 200, body: { ot: withVersion(result.stored), conflicts: result.conflicts } };
    }
  }
  return { status: 409, body: { error: 'La OT se está modificando en otro equipo. Intenta de nuevo.' } };
}

/** Código siguiente del tipo OT-AAAA-NNN (el año de Chile). */
export function siguienteCodigoOT(db: Db, hoy = todayInOperationZone()): string {
  return siguienteCodigo((db.prepare('SELECT codigo FROM ots').all() as { codigo: string }[]).map(r => r.codigo), hoy);
}
