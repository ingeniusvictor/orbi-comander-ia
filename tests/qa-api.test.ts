/**
 * QA funcional contra la API real (SQLite en memoria): concurrencia, vínculos entre OTs y fotos.
 * Datos inventados. Ejecutar: npx tsx --test tests/qa-api.test.ts  (incluido en `npm test`)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import express from 'express';
import type { OT } from '../src/types';

process.env.ORBI_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'orbi-qa-'));
test.after(() => fs.rmSync(process.env.ORBI_DATA_DIR!, { recursive: true, force: true }));

const { openDb } = await import('../server/db');
const { createUser, sessionMiddleware } = await import('../server/auth');
const { createApiRouter } = await import('../server/routes');
const { buildFollowUpOT, newFollowUpCode } = await import('../src/domain/seguimiento');

const db = openDb(':memory:');
const USERS = {
  tecnico: { username: 'tecuno', role: 'TECNICO_OM', displayName: 'Técnico Uno', password: 'qa-tecnico-uno-1' },
  tecnico2: { username: 'tecdos', role: 'TECNICO_OM', displayName: 'Técnico Dos', password: 'qa-tecnico-dos-1' },
  supervisor: { username: 'super', role: 'SUPERVISOR_TERRENO', displayName: 'Supervisora QA', password: 'qa-supervisor-1' },
  coordinador: { username: 'coord', role: 'COORDINADOR_OM', displayName: 'Coordinador QA', password: 'qa-coordinador-1' },
} as const;
for (const u of Object.values(USERS)) createUser(db, u);
db.exec('UPDATE users SET must_change_password = 0');

const app = express();
app.use(express.json());
app.use(sessionMiddleware(db));
app.use('/api', createApiRouter(db));
const server = app.listen(0);
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
test.after(() => server.close());

async function login(u: { username: string; password: string }) {
  const r = await fetch(`${base}/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-ORBI-Request': '1' },
    body: JSON.stringify({ username: u.username, password: u.password }),
  });
  assert.equal(r.status, 200);
  const headers = { 'Content-Type': 'application/json', 'X-ORBI-Request': '1', Cookie: r.headers.get('set-cookie')!.split(';')[0] };
  const send = async (p: string, method: string, body?: unknown) => {
    const res = await fetch(`${base}${p}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, body: await res.json().catch(() => null) };
  };
  return {
    send,
    ot: async (codigo: string) => ((await send('/ots', 'GET')).body.ots as OT[]).find(o => o.codigo === codigo)!,
    raw: (p: string) => fetch(`${base}${p}`, { headers }),
    photo: async (codigo: string) => {
      const res = await fetch(`${base}/ots/${encodeURIComponent(codigo)}/files`, {
        method: 'POST', headers: { ...headers, 'Content-Type': 'image/jpeg' }, body: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70]),
      });
      assert.equal(res.status, 201);
      return res.json() as Promise<{ id: string; url: string }>;
    },
  };
}

const tecnico = await login(USERS.tecnico);
const tecnico2 = await login(USERS.tecnico2);
const supervisor = await login(USERS.supervisor);
const coordinador = await login(USERS.coordinador);

const nuevaOT = (codigo: string, o: Partial<OT> = {}) => ({
  codigo, plantaId: 'ORBI-PV-900', plantaNombre: 'Planta QA', activo: 'Inversor QA', tipo: 'Preventiva', prioridad: 'Media', criticidad: 'Media',
  responsable: 'Técnico Uno', fechaInicio: '2026-11-20', fechaLimite: '2026-11-30', estado: 'Programada', avance: 0, hhEstimadas: 2, hhReales: 0,
  observaciones: '', origen: 'Supervisor', impacto: 'Bajo', riesgoDisponibilidad: 'No aplica', requiereEvidencia: false, requiereAST: false, ...o,
} as unknown as OT);

test('PT: veinte pedidos simultáneos reciben números distintos y correlativos', async () => {
  assert.equal((await supervisor.send('/ots', 'POST', { ot: nuevaOT('OT-QA-PT') })).status, 201);
  const rs = await Promise.all(Array.from({ length: 20 }, () => supervisor.send('/ptw/numero', 'POST', { plantaId: 'ORBI-PV-900', otCodigos: ['OT-QA-PT'] })));
  assert.ok(rs.every(r => r.status === 200), JSON.stringify(rs.find(r => r.status !== 200)));
  const nums = rs.map(r => r.body.correlativo).sort((a, b) => a - b);
  assert.equal(new Set(nums).size, 20);
  assert.deepEqual(nums, Array.from({ length: 20 }, (_, i) => i + 1));
});

test('OT: dos personas cambian campos distintos a la vez y no se pierde ninguno', async () => {
  assert.equal((await supervisor.send('/ots', 'POST', { ot: nuevaOT('OT-QA-SIM') })).status, 201);
  const v = (await supervisor.ot('OT-QA-SIM'))._version;
  const [a, b] = await Promise.all([
    tecnico.send('/ots/OT-QA-SIM', 'PATCH', { baseVersion: v, changes: { observaciones: 'del técnico' } }),
    coordinador.send('/ots/OT-QA-SIM', 'PATCH', { baseVersion: v, changes: { hhEstimadas: 6 } }),
  ]);
  assert.equal(a.status, 200);
  assert.equal(b.status, 200);
  const final = await coordinador.ot('OT-QA-SIM');
  assert.equal(final.observaciones, 'del técnico');
  assert.equal(final.hhEstimadas, 6);
});

test('seguimiento: el mismo código enviado dos veces a la vez crea una sola OT (sin error interno)', async () => {
  assert.equal((await supervisor.send('/ots', 'POST', { ot: nuevaOT('OT-QA-ORIG', { estado: 'Programada' }) })).status, 201);
  const origen = await tecnico.ot('OT-QA-ORIG');
  const seg = buildFollowUpOT(origen, { descripcion: 'Conector MC4 dañado en string 2', prioridad: 'Alta' }, newFollowUpCode(), 'x', '2026-11-20');
  const rs = await Promise.all([tecnico.send('/ots', 'POST', { ot: seg }), tecnico.send('/ots', 'POST', { ot: seg })]);
  assert.deepEqual(rs.map(r => r.status).sort(), [201, 409]);
  assert.equal((await tecnico.ot('OT-QA-ORIG')).otsSeguimiento?.filter(c => c === seg.codigo).length, 1);
});

test('seguimiento: el técnico que repara el correctivo ve las fotos del hallazgo', async () => {
  const origen = await tecnico.ot('OT-QA-ORIG');
  const foto = await tecnico.photo('OT-QA-ORIG');
  const seg = buildFollowUpOT(origen, { descripcion: 'Fusible de string quemado', prioridad: 'Media', fotos: [{ fileId: foto.id, url: foto.url }] }, newFollowUpCode(), 'x', '2026-11-20');
  const creada = await tecnico.send('/ots', 'POST', { ot: seg });
  assert.equal(creada.status, 201, creada.body?.error);
  // Coordinación lo aprueba y se lo asigna a otro técnico
  const r = await coordinador.send(`/ots/${seg.codigo}`, 'PATCH', { baseVersion: creada.body.ot._version, changes: { responsable: 'Técnico Dos', tecnicoAsignado: 'Técnico Dos' }, transition: { to: 'Asignada' } });
  assert.equal(r.status, 200, r.body?.error);
  assert.ok(await tecnico2.ot(seg.codigo), 'el técnico asignado ve el correctivo');
  assert.equal((await tecnico2.raw(`/files/${foto.id}`)).status, 200, 'y la foto de la falla que debe reparar');
  // Pero no otras fotos de la OT de origen
  const otra = await tecnico.photo('OT-QA-ORIG');
  assert.equal((await tecnico2.raw(`/files/${otra.id}`)).status, 404);
});

test('seguimiento: no se crea desde una OT cancelada', async () => {
  assert.equal((await supervisor.send('/ots', 'POST', { ot: nuevaOT('OT-QA-CAN') })).status, 201);
  const ot = await coordinador.ot('OT-QA-CAN');
  assert.equal((await coordinador.send('/ots/OT-QA-CAN', 'PATCH', { baseVersion: ot._version, changes: {}, transition: { to: 'Cancelada', comentario: 'duplicada' } })).status, 200);
  const seg = buildFollowUpOT(await coordinador.ot('OT-QA-CAN'), { descripcion: 'Hallazgo en OT cancelada', prioridad: 'Media' }, newFollowUpCode(), 'x', '2026-11-20');
  assert.equal((await coordinador.send('/ots', 'POST', { ot: seg })).status, 422);
});
