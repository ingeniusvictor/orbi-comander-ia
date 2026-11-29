/**
 * 17I — Tokens personales para conectar asistentes de IA (Claude, ChatGPT, Gemini…) por MCP.
 *
 * Cada token pertenece a un usuario y actúa con su rol: la IA nunca tiene más permisos que la persona.
 * Alcance "lectura" o "escritura"; vence (1 a 365 días) y se puede revocar. Solo se guarda el hash:
 * el token se muestra una vez, al crearlo.
 */
import crypto from 'node:crypto';
import type { Db } from './db';
import { hashToken, isValidRole, type SessionUser } from './auth';

export type Alcance = 'lectura' | 'escritura';
export const PREFIJO_TOKEN = 'orbi_';
export const MAX_TOKENS_ACTIVOS = 10;

export interface TokenInfo {
  id: number;
  nombre: string;
  alcance: Alcance;
  creadoEn: string;
  expiraEn: string;
  ultimoUso: string | null;
  revocadoEn: string | null;
}

export interface UsuarioToken extends SessionUser {
  alcance: Alcance;
  tokenId: number;
  tokenNombre: string;
}

export function crearToken(db: Db, user: SessionUser, input: { nombre?: unknown; alcance?: unknown; dias?: unknown }): { ok: true; token: string; info: TokenInfo } | { ok: false; error: string } {
  const nombre = typeof input.nombre === 'string' ? input.nombre.trim().slice(0, 60) : '';
  if (!nombre) return { ok: false, error: 'Ponle un nombre al token (por ejemplo, "Claude de mi notebook").' };
  const alcance = input.alcance === 'escritura' ? 'escritura' : input.alcance === 'lectura' ? 'lectura' : null;
  if (!alcance) return { ok: false, error: 'El alcance debe ser "lectura" o "escritura".' };
  if (alcance === 'escritura' && user.role === 'LECTURA_CLIENTE') return { ok: false, error: 'Tu rol solo permite tokens de lectura.' };
  const dias = input.dias === undefined ? 90 : Number(input.dias);
  if (!Number.isInteger(dias) || dias < 1 || dias > 365) return { ok: false, error: 'La vigencia debe ser de 1 a 365 días.' };
  const activos = Number((db.prepare('SELECT COUNT(*) AS n FROM api_tokens WHERE user_id = ? AND revocado_en IS NULL AND expira_en > ?')
    .get(user.id, new Date().toISOString()) as { n: number }).n);
  if (activos >= MAX_TOKENS_ACTIVOS) return { ok: false, error: `Tienes ${MAX_TOKENS_ACTIVOS} tokens activos. Revoca alguno antes de crear otro.` };

  const token = PREFIJO_TOKEN + crypto.randomBytes(32).toString('base64url');
  const ahora = new Date();
  const expira = new Date(ahora.getTime() + dias * 24 * 60 * 60 * 1000);
  const r = db.prepare('INSERT INTO api_tokens (user_id, nombre, token_hash, alcance, creado_en, expira_en) VALUES (?, ?, ?, ?, ?, ?)')
    .run(user.id, nombre, hashToken(token), alcance, ahora.toISOString(), expira.toISOString());
  return { ok: true, token, info: { id: Number(r.lastInsertRowid), nombre, alcance, creadoEn: ahora.toISOString(), expiraEn: expira.toISOString(), ultimoUso: null, revocadoEn: null } };
}

export function listarTokens(db: Db, userId: number): TokenInfo[] {
  const rows = db.prepare('SELECT id, nombre, alcance, creado_en, expira_en, ultimo_uso, revocado_en FROM api_tokens WHERE user_id = ? ORDER BY id DESC')
    .all(userId) as { id: number; nombre: string; alcance: Alcance; creado_en: string; expira_en: string; ultimo_uso: string | null; revocado_en: string | null }[];
  return rows.map(r => ({ id: Number(r.id), nombre: r.nombre, alcance: r.alcance, creadoEn: r.creado_en, expiraEn: r.expira_en, ultimoUso: r.ultimo_uso, revocadoEn: r.revocado_en }));
}

/** Revoca un token propio. Devuelve false si no existe o es de otra persona. */
export function revocarToken(db: Db, userId: number, id: number): boolean {
  const r = db.prepare('UPDATE api_tokens SET revocado_en = ? WHERE id = ? AND user_id = ? AND revocado_en IS NULL').run(new Date().toISOString(), id, userId);
  return Number(r.changes) === 1;
}

/** Usuario dueño de un token válido (vigente, no revocado, usuario activo y con contraseña definitiva). */
export function usuarioDeToken(db: Db, token: string): UsuarioToken | null {
  if (!token.startsWith(PREFIJO_TOKEN) || token.length > 200) return null;
  const row = db.prepare(`
    SELECT t.id AS token_id, t.nombre, t.alcance, t.expira_en, t.revocado_en, u.id, u.username, u.display_name, u.role, u.active, u.must_change_password
    FROM api_tokens t JOIN users u ON u.id = t.user_id WHERE t.token_hash = ?
  `).get(hashToken(token)) as {
    token_id: number; nombre: string; alcance: Alcance; expira_en: string; revocado_en: string | null;
    id: number; username: string; display_name: string; role: string; active: number; must_change_password: number;
  } | undefined;
  if (!row || row.revocado_en || row.expira_en <= new Date().toISOString() || !row.active || row.must_change_password || !isValidRole(row.role)) return null;
  db.prepare('UPDATE api_tokens SET ultimo_uso = ? WHERE id = ?').run(new Date().toISOString(), row.token_id);
  return { id: Number(row.id), username: row.username, displayName: row.display_name, role: row.role, alcance: row.alcance, tokenId: Number(row.token_id), tokenNombre: row.nombre };
}
