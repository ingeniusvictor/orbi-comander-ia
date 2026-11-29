/**
 * MÓDULO 17C — importación desde SoftWrench. Usa una extracción INVENTADA (sin datos reales).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { construirImportacion, nombreDesdeCorreo, ids, type SwSnapshot } from '../src/domain/softwrenchImport';
import { colaDeCierre } from '../src/domain/cierre';

process.env.ORBI_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'orbi-import-'));
test.after(() => fs.rmSync(process.env.ORBI_DATA_DIR!, { recursive: true, force: true }));

const snap: SwSnapshot = {
  fuente: 'SoftWrench',
  extraidoEl: '2026-11-20',
  planta: { nombre: 'Planta Demo', plantaId: 'ORBI-PV-999' },
  equipos: [
    { tag: 'GI-101', tipo: 'Inversor', grupo: 'Inversores GI-1xx' },
    { tag: 'GI-201', tipo: 'Inversor', grupo: 'Inversores GI-2xx' },
  ],
  plantillas: [
    { codigo: 'DEMO_INV_M1', proposito: 'Revisión externa', preguntas: [{ texto: '¿Envolvente sin daños?' }, { texto: '¿Qué etiqueta falta?', tipo: 'texto' }] },
    { codigo: 'DEMO_GEN_M1' },
  ],
  planes: [
    { pmnum: '9001', descripcion: 'MP Mensual de Inversores -', periodicidad: 'mensual', proximaFecha: '2026-12-30T00:00:00', plantillas: ['DEMO_INV_M1', 'DEMO_INV_M1'] },
    { pmnum: '9002', descripcion: 'MP Quinquenal -', periodicidad: 'quinquenal', proximaFecha: null, plantillas: ['DEMO_GEN_M1'] },
  ],
  ots: [
    { wonum: '26-900001', description: 'MP Mensual de Inversores - Noviembre', status: 'DAPPR', worktype: 'PM', schedstart: '2026-11-25T08:00:00', schedfinish: '2026-11-25T17:45:00', pmnum: '9001', owner: 'ANA.PEREZ@ejemplo.cl', fechaObjetivoContrato: '2026-11-30' },
    { wonum: '26-900002', description: 'Inversor - ventilador ruidoso - GI-201', status: 'WAPPR', worktype: 'CM', reportdate: '2026-11-10T10:00:00', cobrable: true },
    { wonum: '26-900003', description: 'MP Mensual de Inversores - Octubre', status: 'RSALOR', worktype: 'PM', pmnum: '9001', schedstart: '2026-10-05T08:00:00', fechaTerreno: '2026-10-07T08:00:00', statusdate: '2026-10-30T11:00:00', tecnicosConHoras: ['R.SOTO@ejemplo.cl'], horasTotales: 9.5, fechaObjetivoContrato: '2026-10-30' },
    { wonum: '26-900004', description: 'Cerrada hace tiempo', status: 'COMPL', worktype: 'PM' },
  ],
};
const vacio = { assetIds: new Set<string>(), templateIds: new Set<string>(), planIds: new Set<string>(), otCodigos: new Set<string>() };

test('nombres desde el correo de SoftWrench', () => {
  assert.equal(nombreDesdeCorreo('ESTEBAN.CARRASCO@empresa.cl'), 'Esteban Carrasco');
  assert.equal(nombreDesdeCorreo('R.CISTERNA@empresa.cl'), 'R. Cisterna');
  assert.equal(nombreDesdeCorreo(null), '');
});

test('maestros: equipos en jerarquía, plantillas con preguntas reales y planes inactivos', () => {
  const r = construirImportacion(snap, vacio, new Date('2026-11-20T12:00:00Z'));
  assert.equal(r.assets.find(a => a.codigo === 'GI-101')?.parentId, ids.grupo('ORBI-PV-999', 'Inversores GI-1xx'));
  const inv = r.templates.find(t => t.codigo === 'DEMO_INV_M1')!;
  assert.deepEqual(inv.items.map(i => i.tipo), ['ok_nok', 'texto']);
  assert.match(r.templates.find(t => t.codigo === 'DEMO_GEN_M1')!.items[0].texto, /aún no se han cargado/);
  assert.equal(r.plans.length, 1);
  assert.equal(r.plans[0].activo, false, 'SoftWrench sigue generando las OTs');
  assert.deepEqual(r.plans[0].plantillaIds, [ids.plantilla('DEMO_INV_M1')]);
  assert.match(r.resumen.planes.omitidos[0], /quinquenal/);
});

test('OTs: estados, cerradas fuera, equipo detectado en la descripción y cobrable', () => {
  const r = construirImportacion(snap, vacio, new Date('2026-11-20T12:00:00Z'));
  assert.deepEqual(r.ots.map(o => [o.codigo, o.estado]), [['26-900001', 'Programada'], ['26-900002', 'Nueva'], ['26-900003', 'Por revisar']]);
  assert.equal(r.resumen.ots.omitidasCerradas, 1);
  const prog = r.ots[0];
  assert.equal(prog.tipo, 'Preventiva');
  assert.equal(prog.coordinador, 'Ana Perez');
  assert.equal(prog.fechaObjetivo, '2026-11-30');
  assert.equal(prog.fechaObjetivoLimite, '2026-12-07', 'mensual: 7 días de margen');
  assert.equal(prog.checklistExecution?.length, 2, 'checklist del plan con sus preguntas');
  const cm = r.ots[1];
  assert.equal(cm.activoId, ids.activo('ORBI-PV-999', 'GI-201'));
  assert.equal(cm.cobrable, true);
  assert.equal(cm.softwrench?.wonum, '26-900002');
});

test('ejecutada sin cerrar: entra a la cola de cierre con los días desde la ejecución en terreno', () => {
  const r = construirImportacion(snap, vacio, new Date('2026-11-20T12:00:00Z'));
  const fila = colaDeCierre(r.ots, '2026-11-20').find(f => f.ot.codigo === '26-900003')!;
  assert.equal(fila.ejecutada, '2026-10-07');
  assert.equal(fila.dias, 44);
  assert.equal(fila.etapa, 'Supervisor');
  assert.equal(fila.ot.responsable, 'R. Soto');
  assert.equal(fila.ot.hhReales, 9.5);
});

test('importar dos veces no duplica nada y lo existente no se pisa', async () => {
  const { openDb } = await import('../server/db');
  const { importarSnapshot } = await import('../server/importSoftwrench');
  const repo = await import('../server/repo');
  const db = openDb(':memory:');
  const sim = importarSnapshot(db, snap, { aplicar: false });
  assert.equal(sim.ots.length, 3);
  assert.equal(repo.listOTs(db).length, 0, 'la simulación no escribe');
  importarSnapshot(db, snap, { aplicar: true });
  assert.equal(repo.listOTs(db).length, 3);
  const otra = importarSnapshot(db, snap, { aplicar: true });
  assert.deepEqual([otra.ots.length, otra.assets.length, otra.templates.length, otra.plans.length], [0, 0, 0, 0]);
  assert.equal(otra.resumen.ots.existentes, 3);
  assert.equal(repo.listOTs(db).length, 3);
});

// ---------------- Actualización (segunda extracción) ----------------
import { actualizarDesdeSw } from '../src/domain/softwrenchImport';
import type { OT } from '../src/types';

test('actualizar: avanza estados, cierra, completa técnico/HH y carga las preguntas en checklists sin empezar', async () => {
  const { openDb } = await import('../server/db');
  const { importarSnapshot } = await import('../server/importSoftwrench');
  const repo = await import('../server/repo');
  const db = openDb(':memory:');
  const primera: SwSnapshot = structuredClone(snap);
  primera.planes.push({ pmnum: '9003', descripcion: 'MP Mensual General -', periodicidad: 'mensual', proximaFecha: '2026-12-30', plantillas: ['DEMO_GEN_M1'] });
  primera.ots.push({ wonum: '26-900005', description: 'MP Mensual General - Noviembre', status: 'DAPPR', worktype: 'PM', pmnum: '9003', schedstart: '2026-11-26T08:00:00' });
  importarSnapshot(db, primera, { aplicar: true, ahora: new Date('2026-11-20T12:00:00Z') });
  const v1 = repo.getOT(db, '26-900001')!.version;

  const segunda: SwSnapshot = structuredClone(primera);
  const ot = (w: string) => segunda.ots.find(o => o.wonum === w)!;
  Object.assign(ot('26-900001'), { status: 'RSALOR', fechaTerreno: '2026-11-25T08:00:00', statusdate: '2026-11-26T10:00:00', tecnicosConHoras: ['ANA.PEREZ@ejemplo.cl'], horasTotales: 6 });
  Object.assign(ot('26-900002'), { status: 'COMPL', statusdate: '2026-11-27T10:00:00' });
  Object.assign(ot('26-900005'), { schedstart: '2026-11-28T08:00:00' });
  segunda.plantillas.find(p => p.codigo === 'DEMO_GEN_M1')!.preguntas = [{ texto: '¿Cerco sin daños?' }, { texto: '¿Caminos despejados?' }];

  const r = importarSnapshot(db, segunda, { aplicar: true, ahora: new Date('2026-11-28T12:00:00Z') });
  assert.equal(r.resumen.ots.nuevas, 0);
  assert.equal(r.resumen.plantillas.actualizadas, 1);

  const a = repo.getOT(db, '26-900001')!;
  assert.equal(a.ot.estado, 'Por revisar');
  assert.equal(a.ot.responsable, 'Ana Perez');
  assert.equal(a.ot.hhReales, 6);
  assert.equal(a.version, v1 + 1, 'nueva versión para que los teléfonos la reciban');
  assert.ok(a.ot.lifecycleHistory!.some(h => h.estadoNuevo === 'Por revisar' && h.fecha.startsWith('2026-11-25')));
  assert.equal(a.fieldVersions.estado, a.version);

  const cerrada = repo.getOT(db, '26-900002')!.ot;
  assert.equal(cerrada.estado, 'Completada');
  assert.equal(cerrada.fechaCierre, '2026-11-27');

  const gen = repo.getOT(db, '26-900005')!.ot;
  assert.equal(gen.fechaInicio, '2026-11-28', 'reprogramada en SoftWrench');
  assert.deepEqual(gen.checklistExecution!.map(c => c.item), ['[DEMO_GEN_M1] ¿Cerco sin daños?', '[DEMO_GEN_M1] ¿Caminos despejados?']);
  const tpl = (repo.getCollection(db, 'orbi_cmms_checklist_templates_v1')!.data as { codigo: string; version: number }[]).find(t => t.codigo === 'DEMO_GEN_M1')!;
  assert.equal(tpl.version, 2);

  // Tercera extracción igual a la segunda: nada que actualizar
  const otra = importarSnapshot(db, segunda, { aplicar: true, ahora: new Date('2026-11-29T12:00:00Z') });
  assert.deepEqual([otra.resumen.ots.actualizadas, otra.resumen.plantillas.actualizadas], [0, 0]);
});

test('actualizar: nunca retrocede lo avanzado en ORBI, no pisa un checklist empezado ni toca OTs creadas en ORBI', () => {
  const base = { codigo: '26-1', estado: 'En ejecución', responsable: 'Técnico ORBI', hhReales: 3, softwrench: { wonum: '26-1', estado: 'DAPPR', importadoEl: 'x' },
    checklistExecution: [{ item: 'x', completado: true }], lifecycleHistory: [] } as unknown as OT;
  const w = { wonum: '26-1', description: 'd', status: 'DAPPR', worktype: 'PM', schedstart: '2026-12-01T08:00:00', tecnicosConHoras: ['OTRO.TEC@x.cl'], horasTotales: 1 };
  const tpl = { id: 'sw-tpl-X', codigo: 'X', nombre: 'X', version: 2, activo: true, items: [{ id: 'i', texto: 'q', tipo: 'ok_nok' as const }] };
  const r = actualizarDesdeSw(base, w, [tpl], [tpl], '2026-11-28T00:00:00Z');
  assert.ok(r === null || r.ot.estado === 'En ejecución');
  if (r) {
    assert.equal(r.ot.responsable, 'Técnico ORBI');
    assert.equal(r.ot.fechaInicio, undefined, 'no se reprograma una OT ya empezada');
    assert.equal(r.ot.checklistExecution![0].completado, true);
  }
  assert.equal(actualizarDesdeSw({ ...base, softwrench: undefined } as OT, w, [], [], 'x'), null);
});

test('actualizar: una OT reabierta o devuelta en ORBI no se vuelve a cerrar si SoftWrench no cambió (datos inventados)', () => {
  const w = { wonum: '26-2', description: 'd', status: 'COMPL', worktype: 'PM', statusdate: '2026-11-20T10:00:00' };
  const reabierta = { codigo: '26-2', estado: 'Reabierta', responsable: 'T', softwrench: { wonum: '26-2', estado: 'COMPL', importadoEl: 'x' }, lifecycleHistory: [] } as unknown as OT;
  const r = actualizarDesdeSw(reabierta, w, [], [], '2026-11-28T00:00:00Z');
  assert.ok(r === null || r.ot.estado === 'Reabierta', 'la reapertura hecha en ORBI se respeta');
  const devuelta = { ...reabierta, estado: 'Devuelta a ejecución', softwrench: { wonum: '26-2', estado: 'FDCOMP', importadoEl: 'x' } } as unknown as OT;
  const r2 = actualizarDesdeSw(devuelta, { ...w, status: 'FDCOMP' }, [], [], '2026-11-28T00:00:00Z');
  assert.ok(r2 === null || r2.ot.estado === 'Devuelta a ejecución');
  // Si SoftWrench sí avanzó desde la última extracción, se aplica
  const r3 = actualizarDesdeSw({ ...devuelta, softwrench: { wonum: '26-2', estado: 'FDCOMP', importadoEl: 'x' } } as OT, w, [], [], '2026-11-28T00:00:00Z');
  assert.equal(r3?.ot.estado, 'Completada');
});

test('actualizar: no deshace una reprogramación hecha en ORBI si la fecha en SoftWrench no cambió (datos inventados)', () => {
  const w = { wonum: '26-3', description: 'd', status: 'DAPPR', worktype: 'PM', schedstart: '2026-12-01T08:00:00' };
  const ot = { codigo: '26-3', estado: 'Programada', responsable: 'T', fechaInicio: '2026-12-05', lifecycleHistory: [],
    softwrench: { wonum: '26-3', estado: 'DAPPR', importadoEl: 'x', programada: '2026-12-01' } } as unknown as OT;
  const r = actualizarDesdeSw(ot, w, [], [], '2026-11-28T00:00:00Z');
  assert.ok(r === null || r.ot.fechaInicio === '2026-12-05', 'se conserva la fecha de ORBI');
  // SoftWrench la reprogramó de verdad: se aplica
  const r2 = actualizarDesdeSw(ot, { ...w, schedstart: '2026-12-10T08:00:00' }, [], [], '2026-11-28T00:00:00Z');
  assert.equal(r2?.ot.fechaInicio, '2026-12-10');
});

test('17G: estados de SoftWrench → flujo real (FDCOMP Por revisar, RQARVW Revisión QA, INPROG En progreso, HOLD Pausada, RTBSCH sin técnico Por asignar)', async () => {
  const { estadoImportado } = await import('../src/domain/softwrenchImport');
  assert.equal(estadoImportado('FDCOMP', 'Ana Perez'), 'Por revisar');
  assert.equal(estadoImportado('RQARVW', 'Ana Perez'), 'Revisión QA');
  assert.equal(estadoImportado('INPROG', 'Ana Perez'), 'En progreso');
  assert.equal(estadoImportado('HOLD', 'Ana Perez'), 'Pausada');
  assert.equal(estadoImportado('RTBSCH', ''), 'Por asignar');
  assert.equal(estadoImportado('RTBSCH', 'Ana Perez'), 'Asignada');
  assert.equal(estadoImportado('DAPPR', ''), 'Programada');
  assert.equal(estadoImportado('COMPL', 'Ana Perez'), null, 'las completadas no se importan como OTs nuevas');
});
