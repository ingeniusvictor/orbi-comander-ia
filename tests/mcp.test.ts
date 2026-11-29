/**
 * 17I — Servidor MCP: un cliente MCP real (SDK oficial) opera ORBI con tokens personales.
 * Flujo: el analista crea una OT sin técnico → queda "Por asignar" con el supervisor de la planta →
 * el supervisor la asigna → el técnico la ve, registra horas y trabajo y la termina → el supervisor
 * la completa. Además: permisos por rol y alcance, tokens revocados y auditoría "vía IA".
 * Datos inventados.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

process.env.ORBI_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'orbi-mcp-'));
const { openDb } = await import('../server/db');
const { createUser } = await import('../server/auth');
const { seedIfEmpty, listAudit, getCollection } = await import('../server/repo');
const { crearToken, revocarToken } = await import('../server/apiTokens');
const { montarMcp } = await import('../server/mcp');
const { STORAGE_KEYS } = await import('../src/data/storage');

const db = openDb();
seedIfEmpty(db, false);
const supPlanta = (getCollection(db, STORAGE_KEYS.PLANTAS)!.data as { id: string; supervisor?: string }[]).find(p => p.id === 'ORBI-PV-058')!.supervisor!;
const usuarios = {
  analista: { id: createUser(db, { username: 'mcp.analista', role: 'ANALISTA_OM', displayName: 'Ana Analista', password: 'mcp-analista-1' }), username: 'mcp.analista', displayName: 'Ana Analista', role: 'ANALISTA_OM' as const },
  supervisor: { id: createUser(db, { username: 'mcp.sup', role: 'SUPERVISOR_TERRENO', displayName: supPlanta, password: 'mcp-supervisor-1' }), username: 'mcp.sup', displayName: supPlanta, role: 'SUPERVISOR_TERRENO' as const },
  tecnico: { id: createUser(db, { username: 'mcp.tec', role: 'TECNICO_OM', displayName: 'Tomás Técnico', password: 'mcp-tecnico-12' }), username: 'mcp.tec', displayName: 'Tomás Técnico', role: 'TECNICO_OM' as const },
};
db.exec('UPDATE users SET must_change_password = 0');
const token = (u: (typeof usuarios)[keyof typeof usuarios], alcance: 'lectura' | 'escritura', nombre = 'Claude') => {
  const r = crearToken(db, u, { nombre, alcance, dias: 30 });
  assert.ok(r.ok);
  return r as { ok: true; token: string; info: { id: number } };
};

const app = express();
montarMcp(app, db);
const http = app.listen(0);
const url = new URL(`http://localhost:${(http.address() as AddressInfo).port}/mcp`);
test.after(() => {
  http.close();
  db.close();
  try { fs.rmSync(process.env.ORBI_DATA_DIR!, { recursive: true, force: true }); } catch { /* base aún abierta en Windows */ }
});

async function conectar(tok: string): Promise<Client> {
  const client = new Client({ name: 'prueba-orbi', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(url, { requestInit: { headers: { Authorization: `Bearer ${tok}` } } }));
  return client;
}
async function llamar(c: Client, name: string, args: Record<string, unknown> = {}) {
  const r = await c.callTool({ name, arguments: args }) as { content: { text: string }[]; isError?: boolean };
  const text = r.content[0]?.text ?? '';
  return { error: Boolean(r.isError), text, data: r.isError ? null : JSON.parse(text) };
}

test('sin token o con token inválido: 401', async () => {
  for (const auth of [undefined, 'Bearer nada', 'Bearer orbi_inventado']) {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...(auth ? { Authorization: auth } : {}) }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) });
    assert.equal(res.status, 401);
  }
});

test('token de lectura: solo herramientas de consulta', async () => {
  const c = await conectar(token(usuarios.supervisor, 'lectura').token);
  const nombres = (await c.listTools()).tools.map(t => t.name).sort();
  assert.deepEqual(nombres, ['buscar_ots', 'listar_equipo', 'listar_plantas', 'quien_soy', 'resumen_bandejas', 'ver_ot']);
  const yo = await llamar(c, 'quien_soy');
  assert.equal(yo.data.alcanceDelToken, 'lectura');
  assert.equal(yo.data.rol, 'SUPERVISOR_TERRENO');
  await c.close();
});

test('flujo completo por MCP: analista crea → supervisor asigna → técnico ejecuta → supervisor completa', async () => {
  const analista = await conectar(token(usuarios.analista, 'escritura').token);
  const supervisor = await conectar(token(usuarios.supervisor, 'escritura').token);
  const tecnico = await conectar(token(usuarios.tecnico, 'escritura', 'ChatGPT').token);

  // El técnico no crea OTs ni ve la lista del equipo
  const herrTec = (await tecnico.listTools()).tools.map(t => t.name);
  assert.ok(!herrTec.includes('crear_ot') && !herrTec.includes('listar_equipo'));

  const creada = await llamar(analista, 'crear_ot', {
    plantaId: 'ORBI-PV-058', activo: 'Inversor 2.14', tipo: 'Correctiva', prioridad: 'Alta',
    descripcion: 'Caída de producción del 18 % frente a sus vecinos durante 5 días.',
  });
  assert.equal(creada.error, false, creada.text);
  const codigo = creada.data.ot.codigo as string;
  assert.match(codigo, /^OT-\d{4}-\d{3}$/);
  assert.equal(creada.data.ot.estado, 'Por asignar');
  assert.equal(creada.data.ot.supervisor, supPlanta, 'llega al supervisor de la planta');

  // El técnico aún no la ve (no está asignada a él)
  assert.equal((await llamar(tecnico, 'ver_ot', { codigo })).error, true);
  // El analista no asigna (no es su rol): el servidor lo rechaza con su motivo
  const asignaAnalista = await llamar(analista, 'asignar_ot', { codigo, responsable: 'Tomás Técnico' });
  assert.equal(asignaAnalista.error, true);

  const bandejas = await llamar(supervisor, 'resumen_bandejas');
  assert.equal(bandejas.data.por_asignar.total, 1);
  const asignada = await llamar(supervisor, 'asignar_ot', { codigo, responsable: 'Tomás Técnico' });
  assert.equal(asignada.error, false, asignada.text);
  assert.equal(asignada.data.ot.estado, 'Asignada');

  const mias = await llamar(tecnico, 'buscar_ots', { asignadasAMi: true });
  assert.deepEqual(mias.data.ots.map((o: { codigo: string }) => o.codigo), [codigo]);
  assert.equal((await llamar(tecnico, 'cambiar_estado_ot', { codigo, estado: 'En progreso' })).data.ot.estado, 'En progreso');
  // Pausar exige motivo; con motivo sí
  assert.equal((await llamar(tecnico, 'cambiar_estado_ot', { codigo, estado: 'Pausada' })).error, true);
  assert.equal((await llamar(tecnico, 'cambiar_estado_ot', { codigo, estado: 'Pausada', motivoPausa: 'REPUESTO' })).data.ot.estado, 'Pausada');
  assert.equal((await llamar(tecnico, 'cambiar_estado_ot', { codigo, estado: 'En progreso' })).data.ot.estado, 'En progreso');
  // Sin horas no puede terminar
  const sinHoras = await llamar(tecnico, 'cambiar_estado_ot', { codigo, estado: 'Por revisar' });
  assert.equal(sinHoras.error, true);
  assert.match(sinHoras.text, /horas/i);
  // El técnico no registra horas de otra persona
  assert.equal((await llamar(tecnico, 'registrar_horas', { codigo, fecha: '2026-11-29', horaInicio: '08:00', horaFin: '10:00', tecnico: 'Otro' })).error, true);
  assert.equal((await llamar(tecnico, 'registrar_horas', { codigo, fecha: '2026-11-29', horaInicio: '08:00', horaFin: '10:30', actividad: 'Cambio de fusible' })).error, false);
  assert.equal((await llamar(tecnico, 'registrar_trabajo', { codigo, diagnostico: 'Fusible DC quemado en el string 3.', accionRealizada: 'Reemplazo de fusible y prueba OK.', problema: 'STR-OFF', causa: 'FUSIBLE', accion: 'REEMPLAZO' })).error, false);
  assert.equal((await llamar(tecnico, 'comentar_ot', { codigo, comentario: 'Quedan 2 fusibles de repuesto en bodega.' })).error, false);
  const terminada = await llamar(tecnico, 'cambiar_estado_ot', { codigo, estado: 'Por revisar' });
  assert.equal(terminada.error, false, terminada.text);
  assert.equal(terminada.data.ot.estado, 'Por revisar');
  // El técnico no completa su propia OT
  assert.equal((await llamar(tecnico, 'cambiar_estado_ot', { codigo, estado: 'Completada' })).error, true);

  const completada = await llamar(supervisor, 'cambiar_estado_ot', { codigo, estado: 'Completada', comentario: 'Revisado por la IA del supervisor' });
  assert.equal(completada.error, false, completada.text);
  assert.equal(completada.data.ot.estado, 'Completada');

  const det = await llamar(supervisor, 'ver_ot', { codigo });
  assert.equal(det.data.hhRegistradas, 2.5);
  assert.equal(det.data.codificacionFalla.causa, 'FUSIBLE');
  assert.equal(det.data.comentarios.length, 1);
  assert.equal(det.data.completadaPor, supPlanta);

  // Auditoría: cada escritura queda marcada con el token
  const audit = listAudit(db).filter(e => e.otVinculada === codigo).map(e => e.accion);
  assert.ok(audit.some(a => a === 'Crear OT vía IA (Claude)'));
  assert.ok(audit.some(a => a === 'Registrar HH vía IA (ChatGPT)'));
  assert.ok(audit.some(a => a === 'Cambiar estado a Completada vía IA (Claude)'));
  await Promise.all([analista.close(), supervisor.close(), tecnico.close()]);
});

test('gasto extra: la OT creada por IA queda "Nueva" (Por aprobar)', async () => {
  const c = await conectar(token(usuarios.supervisor, 'escritura').token);
  const r = await llamar(c, 'crear_ot', { plantaId: 'ORBI-PV-058', activo: 'Transformador T2', tipo: 'Correctiva', prioridad: 'Media', descripcion: 'Cambio de aceite con empresa externa.', responsable: 'Tomás Técnico', gastoExtra: true });
  assert.equal(r.data.ot.estado, 'Nueva');
  assert.equal(r.data.ot.supervisor, supPlanta, 'la OT con técnico queda a cargo del supervisor que la crea');
  await c.close();
});

test('token revocado o vencido deja de funcionar al instante', async () => {
  const t = token(usuarios.supervisor, 'escritura');
  const c = await conectar(t.token);
  assert.equal((await llamar(c, 'quien_soy')).error, false);
  assert.ok(revocarToken(db, usuarios.supervisor.id, t.info.id));
  await assert.rejects(c.listTools());
  const t2 = token(usuarios.supervisor, 'lectura');
  db.prepare('UPDATE api_tokens SET expira_en = ? WHERE id = ?').run('2000-01-01T00:00:00.000Z', t2.info.id);
  await assert.rejects(conectar(t2.token));
});

test('creación de tokens: validaciones', () => {
  const sup = usuarios.supervisor;
  assert.equal(crearToken(db, sup, { nombre: '', alcance: 'lectura' }).ok, false);
  assert.equal(crearToken(db, sup, { nombre: 'x', alcance: 'admin' }).ok, false);
  assert.equal(crearToken(db, sup, { nombre: 'x', alcance: 'lectura', dias: 400 }).ok, false);
  assert.equal(crearToken(db, { ...sup, role: 'LECTURA_CLIENTE' }, { nombre: 'x', alcance: 'escritura' }).ok, false);
  const row = db.prepare('SELECT token_hash FROM api_tokens LIMIT 1').get() as { token_hash: string };
  assert.ok(!row.token_hash.startsWith('orbi_'), 'se guarda el hash, no el token');
});

test('código de OT: año de hoy y el mayor número + 1 (sin repetir aunque haya huecos u otros años)', async () => {
  const { siguienteCodigo } = await import('../src/domain/codigos');
  assert.equal(siguienteCodigo([], '2027-01-03'), 'OT-2027-001');
  assert.equal(siguienteCodigo(['OT-2026-001', 'OT-2026-007', 'PM-4790-20261128', 'OT-2027-002'], '2026-12-31'), 'OT-2026-008');
  assert.equal(siguienteCodigo(['OT-2026-150'], '2027-01-01'), 'OT-2027-001');
});
