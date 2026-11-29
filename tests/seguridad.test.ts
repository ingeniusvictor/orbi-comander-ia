/** Correcciones de la revisión de seguridad (datos inventados). */
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import type { OT } from '../src/types';
import { validarEscrituraPtw, canReadCollection } from '../server/collections';
import { applyOTPatch, type StoredOT } from '../server/otSync';
import { STORAGE_KEYS } from '../src/data/storage';

process.env.ORBI_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'orbi-seg-'));
test.after(() => fs.rmSync(process.env.ORBI_DATA_DIR!, { recursive: true, force: true }));

const ptw = (o: Record<string, unknown> = {}) => ({ id: 'PT-1', codigo: 'PT-1', tecnicos: ['Víctor León'], estado: 'Pendiente apertura', ...o });

test('PTW: el técnico no puede firmar como supervisor, aprobar, crear ni borrar permisos', () => {
  const antes = [ptw(), ptw({ id: 'PT-2', codigo: 'PT-2', tecnicos: ['Otro Técnico'] })];
  const tec = (next: unknown[]) => validarEscrituraPtw('TECNICO_OM', 'Víctor León', antes, next);
  assert.match(tec([ptw({ firmaAperturaSupervisor: 'Yo' }), antes[1]])!, /supervisión/);
  assert.match(tec([ptw({ estado: 'Aprobado' }), antes[1]])!, /supervisión/);
  assert.match(tec([antes[0]])!, /crear ni borrar/);
  assert.match(tec([...antes, ptw({ id: 'PT-3', codigo: 'PT-3' })])!, /crear ni borrar/);
  assert.match(tec([antes[0], { ...antes[1], firmaAperturaTecnico: 'Víctor León' }])!, /cuadrilla/);
  assert.match(tec([ptw({ alcance: 'otro' }), antes[1]])!, /su parte/);
  // Lo que sí puede: confirmar y firmar su parte del permiso en que participa
  assert.equal(tec([ptw({ tecnicoConfirmaEPP: true, firmaAperturaTecnico: 'Víctor León', estado: 'Apertura firmada' }), antes[1]]), null);
});

test('PTW: supervisión firma y aprueba; HSE no firma como supervisor', () => {
  const antes = [ptw()];
  assert.equal(validarEscrituraPtw('SUPERVISOR_TERRENO', 'Sup', antes, [ptw({ firmaAperturaSupervisor: 'Sup', estado: 'Aprobado' })]), null);
  assert.match(validarEscrituraPtw('HSE', 'H', antes, [ptw({ firmaCierreSupervisor: 'H' })])!, /supervisión/);
});

test('lectura de colecciones: el técnico no recibe personal, planificación, flota ni planes', () => {
  for (const k of [STORAGE_KEYS.RECURSOS_PERSONAS, STORAGE_KEYS.PLANIFICACION, STORAGE_KEYS.VEHICULOS, 'orbi_cmms_pm_plans_v1']) {
    assert.equal(canReadCollection(k, 'TECNICO_OM'), false, k);
    assert.equal(canReadCollection(k, 'SUPERVISOR_TERRENO'), true, k);
  }
  assert.equal(canReadCollection(STORAGE_KEYS.DB_PTW, 'TECNICO_OM'), true);
  assert.equal(canReadCollection(STORAGE_KEYS.DB_INVENTORY, 'TECNICO_OM'), true);
});

test('bloqueo: el técnico lo puede reportar pero no levantar', () => {
  const tecnico = { displayName: 'Víctor León', role: 'TECNICO_OM' as const };
  const base = (bloqueada: boolean): StoredOT => ({ ot: { codigo: 'OT-1', estado: 'En ejecución', responsable: 'Víctor León', bloqueada } as unknown as OT, version: 2, fieldVersions: {} });
  assert.equal(applyOTPatch(base(false), { baseVersion: 2, changes: { bloqueada: true, motivoBloqueo: 'Sin acceso' } }, tecnico, () => true).ok, true);
  const r = applyOTPatch(base(true), { baseVersion: 2, changes: { bloqueada: false } }, tecnico, () => true);
  assert.equal(r.ok, false);
  const sup = applyOTPatch(base(true), { baseVersion: 2, changes: { bloqueada: false } }, { displayName: 'Sup', role: 'SUPERVISOR_TERRENO' }, () => true);
  assert.equal(sup.ok, true);
});

test('numeración de PT: portal mal configurado no emite números locales (chocarían con la serie oficial)', async () => {
  const { dependenciasDesdeEntorno, emitirNumeroPt } = await import('../server/numeracionPt');
  const original = console.error;
  console.error = () => undefined;
  try {
    const parcial = dependenciasDesdeEntorno({ ORBI_PORTAL_OM_URL: 'https://portal.ejemplo' } as NodeJS.ProcessEnv);
    assert.ok(parcial.errorConfig && !parcial.portal);
    const inseguro = dependenciasDesdeEntorno({ ORBI_PORTAL_OM_URL: 'http://x', ORBI_PORTAL_OM_TENANT: 't', ORBI_PORTAL_OM_CLIENT_ID: 'c', ORBI_PORTAL_OM_CLIENT_SECRET: 's', ORBI_PORTAL_OM_SCOPE: 'x' } as NodeJS.ProcessEnv);
    assert.match(inseguro.errorConfig!, /https/);
    assert.equal(dependenciasDesdeEntorno({} as NodeJS.ProcessEnv).errorConfig, undefined, 'sin variables: numeración local normal');
    const { openDb } = await import('../server/db');
    await assert.rejects(emitirNumeroPt(openDb(':memory:'), { plantaId: 'P', otCodigos: ['X'] }, 'u', parcial), /mal configurada/);
  } finally {
    console.error = original;
  }
});
