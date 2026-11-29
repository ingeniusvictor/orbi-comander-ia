/**
 * MÓDULO 17A — Fase 4: prueba de punta a punta del piloto contra el servidor real (API + SQLite).
 *
 * Recorre los dos casos de referencia de Cantillana con usuarios reales:
 *   1. Preventivo: el plan anual de inversores genera la OT → el técnico la ejecuta (llegada, AST,
 *      checklist con valores y fotos por pregunta, HH, evidencia) → "Por revisar" → el supervisor la completa.
 *   2. Correctivo: el supervisor crea la OT sobre el inversor C2 → el técnico la pausa por repuesto,
 *      consume el fusible de potencia desde el inventario de la planta y repara → completar exige la
 *      codificación de falla → se completa.
 *   17G: flujo real (Por asignar, Pausada, Por revisar, Revisión QA, gasto extra, analista y centro de control).
 * Además comprueba que las reglas no se puedan saltar (un técnico no cierra, no toca OTs ajenas, etc.).
 *
 * Ejecutar: npx tsx --test tests/e2e-api.test.ts  (incluido en `npm test`)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import express from 'express';
import type { OT, OMInventoryItem, OMInventoryMovement } from '../src/types';

process.env.ORBI_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'orbi-e2e-'));
test.after(() => fs.rmSync(process.env.ORBI_DATA_DIR!, { recursive: true, force: true }));

const { openDb } = await import('../server/db');
const { createUser, sessionMiddleware } = await import('../server/auth');
const { createApiRouter } = await import('../server/routes');
const repo = await import('../server/repo');
const { runPmGeneration } = await import('../server/pm');

// ---------------- Entorno ----------------

const db = openDb(':memory:');
repo.seedIfEmpty(db, true);
const USERS = {
  tecnico: { username: 'vleon', role: 'TECNICO_OM', displayName: 'Víctor León', password: 'e2e-tecnico-1' },
  supervisor: { username: 'mvaldes', role: 'SUPERVISOR_TERRENO', displayName: 'Mauricio Valdés', password: 'e2e-supervisor-1' },
  coordinador: { username: 'rgarces', role: 'COORDINADOR_OM', displayName: 'Rodolfo Garcés', password: 'e2e-coordinador-1' },
  jefe: { username: 'fsoto', role: 'JEFE_OM', displayName: 'Felipe Soto', password: 'e2e-jefe-12345' },
  // 17G: roles nuevos
  analista: { username: 'analista', role: 'ANALISTA_OM', displayName: 'Andrea Analista', password: 'e2e-analista-1' },
  centro: { username: 'ccontrol', role: 'CENTRO_CONTROL', displayName: 'Carlos Centro', password: 'e2e-centro-123' },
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

type Client = {
  name: string;
  get: <T = any>(p: string) => Promise<T>;
  send: (p: string, method: string, body?: unknown) => Promise<{ status: number; body: any }>;
  ot: (codigo: string) => Promise<OT>;
  patch: (ot: OT, changes: Partial<OT>, transition?: { to: OT['estado']; comentario?: string }) => Promise<{ status: number; body: any }>;
  photo: (codigo: string) => Promise<{ id: string; url: string }>;
};

async function login(u: { username: string; password: string; displayName: string }): Promise<Client> {
  const r = await fetch(`${base}/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-ORBI-Request': '1' },
    body: JSON.stringify({ username: u.username, password: u.password }),
  });
  assert.equal(r.status, 200, `inicio de sesión de ${u.username}`);
  const cookie = r.headers.get('set-cookie')!.split(';')[0];
  const headers = { 'Content-Type': 'application/json', 'X-ORBI-Request': '1', Cookie: cookie };
  const send = async (p: string, method: string, body?: unknown) => {
    const res = await fetch(`${base}${p}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, body: await res.json().catch(() => null) };
  };
  const get = async (p: string) => (await send(p, 'GET')).body;
  const ot = async (codigo: string) => ((await get('/ots')).ots as OT[]).find(o => o.codigo === codigo)!;
  return {
    name: u.displayName,
    get, send, ot,
    patch: (o, changes, transition) => send(`/ots/${encodeURIComponent(o.codigo)}`, 'PATCH', { baseVersion: o._version, changes, transition }),
    photo: async (codigo) => {
      // JPEG mínimo válido (cabecera FFD8FF)
      const res = await fetch(`${base}/ots/${encodeURIComponent(codigo)}/files`, {
        method: 'POST', headers: { ...headers, 'Content-Type': 'image/jpeg' }, body: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70]),
      });
      assert.equal(res.status, 201, 'subida de foto');
      return res.json();
    },
  };
}

const tecnico = await login(USERS.tecnico);
const supervisor = await login(USERS.supervisor);
const coordinador = await login(USERS.coordinador);
const jefe = await login(USERS.jefe);
const analista = await login(USERS.analista);
const centro = await login(USERS.centro);

function ok(r: { status: number; body: any }, paso: string) {
  assert.equal(r.status, 200, `${paso}: ${r.body?.error ?? ''}`);
  return r.body.ot as OT;
}

// ---------------- 1. Preventivo: MP anual de inversores ----------------

test('Preventivo Cantillana: del plan anual a la OT completada', async (t) => {
  let codigo = '';

  await t.test('el plan anual genera la OT 30 días antes de su fecha (una sola vez)', () => {
    const r1 = runPmGeneration(db, '2027-08-31');
    // También vence el plan mensual de inspección; el anual genera la OT del 30-09-2027
    assert.ok(r1.creadas.includes('PM-4736-20270930'), r1.creadas.join(', '));
    assert.deepEqual(runPmGeneration(db, '2027-08-31').creadas, [], 'no duplica');
    codigo = 'PM-4736-20270930';
  });

  await t.test('el técnico ve la OT asignada, con su checklist de plantilla', async () => {
    const ot = await tecnico.ot(codigo);
    assert.equal(ot.estado, 'Programada');
    assert.equal(ot.tipo, 'Preventiva');
    assert.equal(ot.responsable, 'Víctor León');
    assert.equal(ot.checklistExecution?.length, 8);
    assert.ok(ot.checklistExecution?.every(c => c.templateId === 'TPL-INV-A1'));
  });

  await t.test('un técnico no puede completar ni saltarse la ejecución', async () => {
    const ot = await tecnico.ot(codigo);
    for (const to of ['Completada', 'Cerrada', 'Por revisar'] as const) {
      assert.notEqual((await tecnico.patch(ot, {}, { to })).status, 200, to);
    }
  });

  await t.test('llegada a planta (inicia: En progreso) y AST', async () => {
    let ot = ok(await tecnico.patch(await tecnico.ot(codigo), { llegadaConfirmada: true, horaLlegadaSimulada: '08:10' }, { to: 'En progreso', comentario: 'Llegada a Cantillana' }), 'llegada');
    ot = ok(await tecnico.patch(ot, { astFirmado: true, firmaEjecutorSimulada: 'Víctor León' }), 'AST');
    assert.equal(ot.estado, 'En progreso');
  });

  await t.test('no puede terminarse con el checklist incompleto', async () => {
    const r = await tecnico.patch(await tecnico.ot(codigo), { hhReales: 2 }, { to: 'Por revisar' });
    assert.equal(r.status, 422);
    assert.match(r.body.error, /checklist/i);
  });

  await t.test('checklist completo con valores, foto por pregunta, HH de dos tramos y evidencia', async () => {
    const ot = await tecnico.ot(codigo);
    const checklist = [];
    for (const item of ot.checklistExecution!) {
      const it: any = { ...item, completado: true };
      if (it.tipo === 'numero') it.valor = it.unidad === '°C' ? '41' : '850';
      if (it.tipo === 'texto') it.valor = 'Sin observaciones';
      if (it.evidenciaRequerida) {
        const f = await tecnico.photo(codigo);
        it.fotos = [{ fileId: f.id, url: f.url }];
      }
      checklist.push(it);
    }
    const ev = await tecnico.photo(codigo);
    const updated = ok(await tecnico.patch(ot, {
      checklistExecution: checklist,
      laborLines: [
        { id: 'hh-1', tecnico: 'Víctor León', fecha: '2027-09-30', horaInicio: '08:30', horaFin: '13:00', horas: 4.5, actividad: 'Estaciones 1 y 2' },
        { id: 'hh-2', tecnico: 'Víctor León', fecha: '2027-09-30', horaInicio: '14:00', horaFin: '17:30', horas: 3.5, actividad: 'Estación 3' },
      ],
      evidencePack: [{ evidenceId: 'ev-1', otId: codigo, type: 'after', label: 'Después — limpieza INV-01', description: '', simulatedFileName: 'inv01.jpg', uploadedBy: 'Víctor León', uploadedAt: '2027-09-30 17:00', status: 'Cargada', fileId: ev.id, fileUrl: ev.url }],
      diagnosticoFinalTerreno: '39 inversores revisados, filtros limpiados, sin alarmas.',
    }), 'checklist');
    assert.equal(updated.hhReales, 8, 'el servidor suma las HH');
  });

  await t.test('17G: terminada en terreno ("Por revisar") y el supervisor la completa en un paso', async () => {
    let ot = ok(await tecnico.patch(await tecnico.ot(codigo), { propuestaCierreTerreno: true }, { to: 'Por revisar', comentario: 'Trabajo terminado' }), 'terminada');
    assert.equal(ot.avance, 100);

    // El técnico no puede firmar como supervisor ni completar
    const falsa = await tecnico.patch(ot, { approvals: [{ rol: 'Supervisor', nombre: 'x', fecha: 'x' }] });
    assert.equal(falsa.status, 403);
    assert.equal((await tecnico.patch(ot, {}, { to: 'Completada' })).status, 422);
    // Coordinación no completa lo que está en revisión del supervisor
    assert.equal((await coordinador.patch(await coordinador.ot(codigo), {}, { to: 'Completada' })).status, 422);

    ot = ok(await supervisor.patch(await supervisor.ot(codigo), { completadaPor: 'Otro' } as Partial<OT>, { to: 'Completada', comentario: 'Revisado en terreno' }), 'supervisor');
    assert.equal(ot.estado, 'Completada');
    assert.equal(ot.completadaPor, 'Mauricio Valdés', 'lo fija el servidor con el usuario real');
    assert.deepEqual(ot.approvals!.map(a => `${a.rol}:${a.nombre}`), ['Supervisor:Mauricio Valdés']);
    const pasos = ot.lifecycleHistory!.map(h => `${h.estadoNuevo} · ${h.usuario}`);
    assert.deepEqual(pasos.slice(-3), ['En progreso · Víctor León', 'Por revisar · Víctor León', 'Completada · Mauricio Valdés']);
    // El jefe de terreno la ve completada
    assert.equal((await jefe.ot(codigo)).estado, 'Completada');
  });

  await t.test('una OT completada solo la reabre el Jefe de terreno', async () => {
    const ot = await supervisor.ot(codigo);
    assert.notEqual((await supervisor.patch(ot, {}, { to: 'Reabierta' })).status, 200);
  });
});

// ---------------- 2. Correctivo: tarjeta de control del inversor central C2 ----------------

test('Correctivo Cantillana: falla del inversor C2, repuesto y término codificado', async (t) => {
  const codigo = 'OT-E2E-C2-001';

  await t.test('el técnico no puede crear OTs; el supervisor sí', async () => {
    const nueva = {
      codigo, plantaId: 'ORBI-PV-058', plantaNombre: 'Cantillana', activo: 'Inversor Central C2', activoId: 'CANT-C2',
      tipo: 'Correctiva', prioridad: 'Alta', criticidad: 'Alta', responsable: 'Víctor León', supervisor: 'Mauricio Valdés',
      fechaInicio: '2027-10-04', fechaLimite: '2027-10-06', estado: 'Programada', avance: 0, hhEstimadas: 6, hhReales: 0,
      observaciones: 'Inversor C2 fuera de servicio. Alarma de tarjeta de control.', origen: 'Centro de Control',
      impacto: 'Alto', riesgoDisponibilidad: 'Riesgo alto', requiereEvidencia: true, requiereAST: false,
    } as unknown as OT;
    assert.equal((await tecnico.send('/ots', 'POST', { ot: nueva })).status, 403);
    const r = await supervisor.send('/ots', 'POST', { ot: nueva });
    assert.equal(r.status, 201);
    assert.equal(r.body.ot.lifecycleHistory[0].usuario, 'Mauricio Valdés');
    // 17G: con técnico y sin fecha programada nace "Asignada" (sin aprobación previa)
    assert.equal(r.body.ot.estado, 'Asignada');
  });

  await t.test('en terreno se detecta que falta el repuesto: pausa con motivo codificado', async () => {
    let ot = ok(await tecnico.patch(await tecnico.ot(codigo), { llegadaConfirmada: true }, { to: 'En progreso' }), 'llegada');
    assert.notEqual((await tecnico.patch(ot, {}, { to: 'Pausada' })).status, 200, 'sin motivo no se pausa');
    ot = ok(await tecnico.patch(ot, { motivoEsperaCodigo: 'REPUESTO' }, { to: 'Pausada', comentario: 'Tarjeta no está en el vehículo' }), 'pausa');
    assert.equal(ot.motivoEsperaCodigo, 'REPUESTO');
  });

  await t.test('consumo del fusible de potencia del inversor central desde el inventario de Cantillana (doble registro)', async () => {
    const cols = (await tecnico.get('/collections')).collections;
    const inv = cols['orbi_om_db_inventory_v1'] as { data: OMInventoryItem[]; version: number };
    const movs = cols['orbi_om_db_inventory_movements_v1'] as { data: OMInventoryMovement[]; version: number };
    // El caso de referencia admite tarjeta de control o fusible de potencia; la bodega demo de Cantillana tiene el fusible
    const tarjeta = inv.data.find(i => /cantillana/i.test(i.plantaNombre) && /tarjeta|fusible de inversor central/i.test(i.descripcion));
    assert.ok(tarjeta, 'hay repuesto de potencia del inversor central en la bodega de Cantillana');
    const antes = tarjeta!.stockActual;
    assert.ok(antes > 0);
    const nuevoInv = inv.data.map(i => (i.id === tarjeta!.id ? { ...i, stockActual: antes - 1 } : i));
    assert.equal((await tecnico.send('/collections/orbi_om_db_inventory_v1', 'PUT', { baseVersion: inv.version, data: nuevoInv })).status, 200);
    const mov: OMInventoryMovement = {
      id: 'MOV-E2E-1', itemCodigo: tarjeta!.codigo, itemDescripcion: tarjeta!.descripcion, plantaId: tarjeta!.plantaId, plantaNombre: tarjeta!.plantaNombre,
      tipoMovimiento: 'Consumo por OT', otAsociada: codigo, tecnico: 'Víctor León', cantidad: 1, stockAnterior: antes, stockFinal: antes - 1,
      fecha: '2027-10-05 09:00', observacion: 'Reemplazo de fusible de potencia del inversor C2',
    };
    assert.equal((await tecnico.send('/collections/orbi_om_db_inventory_movements_v1', 'PUT', { baseVersion: movs.version, data: [mov, ...movs.data] })).status, 200);
    // Un técnico no puede borrar movimientos existentes
    const movs2 = (await tecnico.get('/collections')).collections['orbi_om_db_inventory_movements_v1'];
    assert.equal((await tecnico.send('/collections/orbi_om_db_inventory_movements_v1', 'PUT', { baseVersion: movs2.version, data: [] })).status, 403);
    // El supervisor ve el stock descontado
    const visto = ((await supervisor.get('/collections')).collections['orbi_om_db_inventory_v1'].data as OMInventoryItem[]).find(i => i.id === tarjeta!.id)!;
    assert.equal(visto.stockActual, antes - 1);
  });

  await t.test('reparación, evidencia y HH; completar exige la codificación de falla', async () => {
    let ot = ok(await tecnico.patch(await tecnico.ot(codigo), { repuestos: ['Fusible de Inversor Central 250A 1000V'] }, { to: 'En progreso', comentario: 'Llegó el repuesto' }), 'reanudar');
    const antes = await tecnico.photo(codigo);
    const despues = await tecnico.photo(codigo);
    ot = ok(await tecnico.patch(ot, {
      evidencePack: [
        { evidenceId: 'c-1', otId: codigo, type: 'before', label: 'Fusible quemado', description: '', simulatedFileName: 'a.jpg', uploadedBy: 'Víctor León', uploadedAt: '2027-10-05 09:10', status: 'Cargada', fileId: antes.id, fileUrl: antes.url },
        { evidenceId: 'c-2', otId: codigo, type: 'after', label: 'Fusible nuevo, inversor operando', description: '', simulatedFileName: 'b.jpg', uploadedBy: 'Víctor León', uploadedAt: '2027-10-05 11:40', status: 'Cargada', fileId: despues.id, fileUrl: despues.url },
      ],
      laborLines: [{ id: 'c-hh', tecnico: 'Víctor León', fecha: '2027-10-05', horaInicio: '09:00', horaFin: '12:00', horas: 3 }],
      diagnosticoFinalTerreno: 'Fusible de potencia 250A quemado. Reemplazado; inversor operando.',
    }, { to: 'Por revisar', comentario: 'Inversor C2 en servicio' }), 'terminada');

    const sinCodigo = await supervisor.patch(await supervisor.ot(codigo), {}, { to: 'Completada' });
    assert.equal(sinCodigo.status, 422);
    assert.match(sinCodigo.body.error, /codificación de falla/);

    ot = ok(await tecnico.patch(await tecnico.ot(codigo), { codigoFalla: { problema: 'INV-OFF', causa: 'FUSIBLE', accion: 'REEMPLAZO' } }), 'codificación');
    ot = ok(await supervisor.patch(await supervisor.ot(codigo), {}, { to: 'Completada', comentario: 'Correctivo completado' }), 'completar');
    assert.equal(ot.estado, 'Completada');
    assert.equal(ot.hhReales, 3);
    assert.deepEqual(ot.codigoFalla, { problema: 'INV-OFF', causa: 'FUSIBLE', accion: 'REEMPLAZO' });
  });

  await t.test('la auditoría registra cada acción con el usuario real', async () => {
    db.prepare(`INSERT INTO audit_log (at, user_id, usuario, rol, accion, modulo, ot_codigo, comentario, criticidad)
                VALUES (?, 0, 'x', 'x', 'marca', 'e2e', ?, '', 'Baja')`).run(new Date().toISOString(), codigo);
    const eventos = (await jefe.get('/audit')).events as { usuarioRol: string; accion: string }[];
    assert.ok(eventos.some(e => e.accion === 'Inicio de sesión' && e.usuarioRol.startsWith('Víctor León')));
    assert.deepEqual((await tecnico.get('/audit')).events, [], 'un técnico no ve la auditoría');
  });
});

test('Aislamiento: el técnico no ve ni modifica OTs de otros', async () => {
  const ajena = (await jefe.get('/ots')).ots.find((o: OT) => !/v[ií]ctor le[oó]n/i.test(`${o.responsable} ${o.tecnicoAsignado ?? ''}`));
  assert.ok(ajena, 'hay OTs de otros técnicos');
  assert.equal(await tecnico.ot(ajena.codigo), undefined);
  assert.equal((await tecnico.patch(ajena, { observaciones: 'x' })).status, 404);
});

// ---------------- 17B: correctivo de seguimiento desde un hallazgo ----------------

test('17B: el técnico crea un correctivo de seguimiento desde un hallazgo y queda vinculado', async () => {
  const { buildFollowUpOT, newFollowUpCode } = await import('../src/domain/seguimiento');
  const origen = (await tecnico.get('/ots')).ots.find((o: OT) => o.codigo === '26-29221') as OT;
  assert.ok(origen, 'OT de origen asignada al técnico');
  const foto = await tecnico.photo(origen.codigo);

  // El cliente intenta cambiar planta y responsable: el servidor los toma de la OT de origen
  const borrador = buildFollowUpOT(origen, {
    descripcion: 'Conector MC4 quemado en string 4 del INV-07; reemplazar', prioridad: 'Alta',
    item: 'Revisión de conectores', fotos: [{ fileId: foto.id, url: foto.url }],
  }, newFollowUpCode(), 'Otro Nombre', '2026-11-20');
  const creada = await tecnico.send('/ots', 'POST', { ot: { ...borrador, plantaId: 'ORBI-PV-999', responsable: 'Víctor León', estado: 'Cerrada' } });
  assert.equal(creada.status, 201, creada.body?.error);
  const seg = creada.body.ot as OT;
  assert.equal(seg.tipo, 'Correctiva');
  // 17G: llega "Por asignar" al supervisor de la planta (sin aprobación previa)
  assert.equal(seg.estado, 'Por asignar');
  assert.ok(seg.supervisor, 'con el supervisor de la planta');
  assert.equal(seg.otOrigen, origen.codigo);
  assert.equal(seg.plantaId, origen.plantaId);
  assert.equal(seg.responsable, '');
  assert.equal(seg.reportadoPor, 'Víctor León');
  assert.equal(seg.hallazgoOrigen?.fotos[0].fileId, foto.id);

  // La OT de origen registra el vínculo (lo escribe el servidor)
  const origenDespues = await tecnico.ot(origen.codigo);
  assert.ok(origenDespues.otsSeguimiento?.includes(seg.codigo));
  assert.ok(origenDespues.historialCambios?.some(h => h.accion === 'Correctivo de seguimiento'));

  // El técnico ve el correctivo que reportó, pero no puede modificarlo
  const visto = await tecnico.ot(seg.codigo);
  assert.ok(visto, 'el técnico ve su reporte');
  assert.equal((await tecnico.patch(visto, { observaciones: 'x' })).status, 403);
  // Y no puede borrar el vínculo desde la OT de origen
  const intento = await tecnico.patch(origenDespues, { otsSeguimiento: [] } as Partial<OT>);
  assert.equal(intento.status, 200);
  assert.ok((await tecnico.ot(origen.codigo)).otsSeguimiento?.includes(seg.codigo));

  // El supervisor lo asigna desde "Por asignar"
  const paraSup = await supervisor.ot(seg.codigo);
  const asignada = ok(await supervisor.patch(paraSup, { responsable: 'Víctor León', tecnicoAsignado: 'Víctor León' }, { to: 'Asignada', comentario: 'Asignada a Víctor' }), 'asignar correctivo');
  assert.equal(asignada.estado, 'Asignada');
});

test('17B: reglas del correctivo de seguimiento', async () => {
  const { buildFollowUpOT, newFollowUpCode } = await import('../src/domain/seguimiento');
  const origen = await tecnico.ot('26-29221');
  // Foto de otra OT: rechazada
  const ajena = (await jefe.get('/ots')).ots.find((o: OT) => o.codigo !== origen.codigo && /v[ií]ctor le[oó]n/i.test(`${o.responsable}`)) as OT;
  const fotoAjena = await tecnico.photo(ajena.codigo);
  const conFotoAjena = buildFollowUpOT(origen, { descripcion: 'Falla en conector', prioridad: 'Media', fotos: [{ fileId: fotoAjena.id, url: fotoAjena.url }] }, newFollowUpCode(), 'x', '2026-11-20');
  assert.equal((await tecnico.send('/ots', 'POST', { ot: conFotoAjena })).status, 400);
  // Descripción vacía: rechazada
  const sinTexto = buildFollowUpOT(origen, { descripcion: 'ok', prioridad: 'Media' }, newFollowUpCode(), 'x', '2026-11-20');
  assert.equal((await tecnico.send('/ots', 'POST', { ot: sinTexto })).status, 400);
  // Desde una OT que no es suya: no la encuentra
  const otraOrigen = (await jefe.get('/ots')).ots.find((o: OT) => !/v[ií]ctor le[oó]n/i.test(`${o.responsable} ${o.tecnicoAsignado ?? ''} ${o.reportadoPor ?? ''}`)) as OT;
  const ajenaSeg = buildFollowUpOT(otraOrigen, { descripcion: 'Falla en conector', prioridad: 'Media' }, newFollowUpCode(), 'x', '2026-11-20');
  assert.equal((await tecnico.send('/ots', 'POST', { ot: ajenaSeg })).status, 404);
  // Origen inexistente
  assert.equal((await tecnico.send('/ots', 'POST', { ot: { ...ajenaSeg, codigo: newFollowUpCode(), otOrigen: 'NO-EXISTE' } })).status, 404);
});

// ---------------- 17G: flujo real de OTs ----------------

/** OT nueva mínima (sin checklist, fotos ni AST) para recorrer el flujo. */
function otNueva(codigo: string, extra: Partial<OT> = {}): OT {
  return {
    codigo, plantaId: 'ORBI-PV-058', plantaNombre: 'Cantillana', activo: 'Cerco perimetral', tipo: 'Inspección', prioridad: 'Media', criticidad: 'Media',
    responsable: 'Víctor León', fechaInicio: '2027-10-01', fechaLimite: '2027-10-10', estado: 'Nueva',
    avance: 0, hhEstimadas: 2, hhReales: 0, observaciones: 'Inspección de cerco', origen: 'Supervisor Terreno', impacto: 'Bajo',
    riesgoDisponibilidad: 'No aplica', requiereEvidencia: false, requiereChecklist: false, requiereAST: false,
    ...extra,
  } as unknown as OT;
}
const horas = (id: string) => ({ laborLines: [{ id, tecnico: 'Víctor León', fecha: '2027-10-02', horaInicio: '08:00', horaFin: '10:00', horas: 2 }] });

test('17G: supervisor crea con técnico → el técnico la ve → En progreso ↔ Pausada → Por revisar → supervisor Completada', async () => {
  const codigo = 'OT-17G-FLUJO-01';
  const creada = await supervisor.send('/ots', 'POST', { ot: otNueva(codigo, { estado: 'Nueva' }) });
  assert.equal(creada.status, 201, creada.body?.error);
  assert.equal(creada.body.ot.estado, 'Asignada', 'nace asignada aunque el cliente pida "Nueva"');

  let ot = await tecnico.ot(codigo);
  assert.ok(ot, 'el técnico ve su OT');
  ot = ok(await tecnico.patch(ot, {}, { to: 'En progreso', comentario: 'Inicio' }), 'en progreso');
  const sinMotivo = await tecnico.patch(ot, {}, { to: 'Pausada' });
  assert.equal(sinMotivo.status, 422, 'pausar sin motivo falla');
  ot = ok(await tecnico.patch(ot, { motivoEsperaCodigo: 'CLIMA' }, { to: 'Pausada', comentario: 'Viento fuerte' }), 'pausada');
  ot = ok(await tecnico.patch(ot, {}, { to: 'En progreso', comentario: 'Reanuda' }), 'reanuda');
  assert.equal(ot.motivoEsperaCodigo, undefined);
  ot = ok(await tecnico.patch(ot, horas('hh-17g-1'), { to: 'Por revisar', comentario: 'Terminado' }), 'por revisar');
  assert.equal((await tecnico.patch(ot, {}, { to: 'Completada' })).status, 422, 'el técnico no completa');

  ot = ok(await supervisor.patch(await supervisor.ot(codigo), {}, { to: 'Completada' }), 'completada');
  assert.equal(ot.completadaPor, 'Mauricio Valdés');
  assert.equal((await jefe.ot(codigo)).estado, 'Completada', 'el jefe de terreno la ve completada');
});

test('17G: camino QA — el técnico termina en Revisión QA con comentario; coordinación devuelve; el analista completa', async () => {
  const codigo = 'OT-17G-QA-01';
  assert.equal((await supervisor.send('/ots', 'POST', { ot: otNueva(codigo) })).status, 201);
  let ot = ok(await tecnico.patch(await tecnico.ot(codigo), horas('hh-qa-1'), { to: 'En progreso' }), 'en progreso');
  assert.equal((await tecnico.patch(ot, {}, { to: 'Revisión QA' })).status, 422, 'sin comentario no pasa a QA');
  ot = ok(await tecnico.patch(ot, { motivoQA: 'texto del cliente' } as Partial<OT>, { to: 'Revisión QA', comentario: 'Poste del cerco con corrosión estructural' }), 'QA');
  assert.equal(ot.motivoQA, 'Poste del cerco con corrosión estructural', 'el motivo viene del comentario de la transición');

  // Centro de control no resuelve QA; coordinación la devuelve con motivo
  assert.equal((await centro.patch(await centro.ot(codigo), {}, { to: 'Completada' })).status, 422);
  assert.equal((await coordinador.patch(await coordinador.ot(codigo), {}, { to: 'Devuelta a ejecución' })).status, 422, 'devolver exige motivo');
  ot = ok(await coordinador.patch(await coordinador.ot(codigo), {}, { to: 'Devuelta a ejecución', comentario: 'Medir espesor del poste' }), 'devuelta');
  assert.equal(ot.motivoDevolucion, 'Medir espesor del poste');

  ot = ok(await tecnico.patch(await tecnico.ot(codigo), {}, { to: 'Revisión QA', comentario: 'Espesor 2 mm; requiere reemplazo' }), 'QA otra vez');
  ot = ok(await analista.patch(await analista.ot(codigo), {}, { to: 'Completada', comentario: 'Se crea correctivo aparte' }), 'analista completa');
  assert.equal(ot.estado, 'Completada');
  assert.equal(ot.approvals!.at(-1)?.rol, 'Revisión QA');
  assert.equal(ot.approvals!.at(-1)?.nombre, 'Andrea Analista');
  assert.equal(ot.lifecycleHistory!.at(-1)?.usuario, 'Andrea Analista');
});

test('17G: gasto extra — nace "Nueva" y solo jefatura la aprueba; cobrable con autor', async () => {
  const codigo = 'OT-17G-GASTO-01';
  const creada = await coordinador.send('/ots', 'POST', { ot: otNueva(codigo, { responsable: '', requiereAprobacionJefatura: true }) });
  assert.equal(creada.status, 201);
  assert.equal(creada.body.ot.estado, 'Nueva');
  let ot = creada.body.ot as OT;
  // Ni coordinación ni supervisión aprueban; el técnico no marca cobrable
  assert.equal((await coordinador.patch(await coordinador.ot(codigo), { responsable: 'Víctor León' }, { to: 'Asignada' })).status, 422);
  assert.equal((await supervisor.patch(await supervisor.ot(codigo), { responsable: 'Víctor León' }, { to: 'Asignada' })).status, 422);
  // Coordinación marca cobrable: el servidor registra quién y cuándo (aunque el cliente intente otro autor)
  ot = ok(await coordinador.patch(await coordinador.ot(codigo),
    { cobrable: true, cobrableReferencia: 'OC 4500123', cobrableDetalle: { por: 'Otro', fecha: '2000-01-01' } } as Partial<OT>), 'cobrable');
  assert.equal(ot.cobrableDetalle?.por, 'Rodolfo Garcés');
  assert.ok(ot.historialCambios?.some(h => h.accion === 'Cobro' && /OC 4500123/.test(h.detalle)));
  // El jefe de terreno aprueba (sin técnico queda "Por asignar")
  ot = ok(await jefe.patch(ot, {}, { to: 'Por asignar', comentario: 'Gasto aprobado' }), 'aprobar');
  assert.equal(ot.aprobadaPor, 'Felipe Soto');
  assert.ok(ot.fechaAprobacion);
});

test('17G: el analista crea sin técnico → "Por asignar" con el supervisor de la planta → el supervisor asigna', async () => {
  const codigo = 'OT-17G-ANALISTA-01';
  const planta = ((await analista.get('/collections')).collections['orbi_om_db_plantas']?.data as { id: string; supervisor?: string }[] | undefined)
    ?.find(p => p.id === 'ORBI-PV-058');
  const creada = await analista.send('/ots', 'POST', { ot: otNueva(codigo, { responsable: '', supervisor: '', tipo: 'Correctiva', origen: 'Analista O&M', observaciones: 'Caída de producción en el inversor 12 (riesgo de multa)' }) });
  assert.equal(creada.status, 201, creada.body?.error);
  assert.equal(creada.body.ot.estado, 'Por asignar');
  if (planta?.supervisor) assert.equal(creada.body.ot.supervisor, planta.supervisor);
  // El analista lee todas las OTs; no asigna ni ejecuta
  assert.ok(((await analista.get('/ots')).ots as OT[]).length > 5);
  assert.equal((await analista.patch(await analista.ot(codigo), { responsable: 'Víctor León' }, { to: 'En progreso' })).status, 422);
  const ot = ok(await supervisor.patch(await supervisor.ot(codigo), { responsable: 'Víctor León', tecnicoAsignado: 'Víctor León', fechaProgramada: '2027-10-08' }, { to: 'Programada', comentario: 'Asignada a Víctor' }), 'asignar');
  assert.equal(ot.estado, 'Programada');
  assert.ok(await tecnico.ot(codigo), 'el técnico la ve al quedar asignada');
});

test('17G: centro de control crea una emergencia asignada al técnico, pero no la completa ni aprueba gastos', async () => {
  const codigo = 'OT-17G-CC-01';
  const creada = await centro.send('/ots', 'POST', { ot: otNueva(codigo, { tipo: 'Emergencia', prioridad: 'Crítica', origen: 'Centro de Control', observaciones: 'Reconectador abierto (sábado 03:10)' }) });
  assert.equal(creada.status, 201, creada.body?.error);
  assert.equal(creada.body.ot.estado, 'Asignada');
  let ot = ok(await tecnico.patch(await tecnico.ot(codigo), {}, { to: 'En progreso' }), 'en progreso');
  ot = ok(await tecnico.patch(ot, { ...horas('hh-cc-1'), diagnosticoFinalTerreno: 'Rayo en línea; se repuso el reconectador', codigoFalla: { problema: 'RED', causa: 'EXTERNA', accion: 'REINICIO' } }, { to: 'Por revisar' }), 'por revisar');
  assert.equal((await centro.patch(await centro.ot(codigo), {}, { to: 'Completada' })).status, 422, 'centro de control no completa');
  assert.equal((await centro.patch(await centro.ot(codigo), {}, { to: 'Por revisar' })).status, 200, 'sin cambio de estado no falla');
  const gasto = await centro.send('/ots', 'POST', { ot: otNueva('OT-17G-CC-02', { requiereAprobacionJefatura: true }) });
  assert.equal(gasto.body.ot.estado, 'Nueva');
  assert.equal((await centro.patch(gasto.body.ot, {}, { to: 'Asignada' })).status, 422, 'centro de control no aprueba');
  // Centro de control no ejecuta: no puede marcar terminada una OT
  const otra = await centro.send('/ots', 'POST', { ot: otNueva('OT-17G-CC-03') });
  const enProg = ok(await tecnico.patch(await tecnico.ot('OT-17G-CC-03'), horas('hh-cc-3'), { to: 'En progreso' }), 'en progreso 2');
  assert.equal(otra.status, 201);
  assert.equal((await centro.patch(await centro.ot(enProg.codigo), {}, { to: 'Por revisar' })).status, 422);
});

test('17G: el técnico no completa, no aprueba ni crea OTs', async () => {
  const codigo = 'OT-17G-TEC-01';
  assert.equal((await tecnico.send('/ots', 'POST', { ot: otNueva('OT-17G-TEC-X') })).status, 403);
  assert.equal((await jefe.send('/ots', 'POST', { ot: otNueva(codigo, { requiereAprobacionJefatura: true }) })).status, 201);
  const ot = await tecnico.ot(codigo);
  assert.equal((await tecnico.patch(ot, {}, { to: 'Asignada' })).status, 422, 'no aprueba gasto extra');
});

test('17E: número de PT desde el servidor (sin portal: numeración local, nunca repetida)', async () => {
  const otCod = (await supervisor.ot('26-29221')).codigo;
  const plantaId = (await supervisor.ot('26-29221')).plantaId;
  const a = await supervisor.send('/ptw/numero', 'POST', { plantaId, otCodigos: [otCod], tecnicos: ['Víctor León'] });
  const b = await supervisor.send('/ptw/numero', 'POST', { plantaId, otCodigos: [otCod] });
  assert.equal(a.status, 200, a.body?.error);
  assert.equal(a.body.fuente, 'local');
  assert.match(a.body.codigo, /^PT-[A-Z0-9]+-\d{4}-\d{3}$/);
  assert.equal(b.body.correlativo, a.body.correlativo + 1);
  assert.equal((await supervisor.send('/ptw/numero', 'POST', { plantaId, otCodigos: [] })).status, 400);
  const audit = await jefe.get('/audit');
  assert.ok(audit.events.some((e: { accion: string; comentario: string }) => e.accion === 'Número de PT' && e.comentario.includes(a.body.codigo)));
});
