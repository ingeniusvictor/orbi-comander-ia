/**
 * Sincronización sin señal: varias ediciones de la misma OT hechas sin conexión deben guardarse todas.
 * Antes, desde la segunda, el servidor las tomaba como conflicto con "otro usuario" y las descartaba.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import type { OT } from '../src/types';
import { applyOTPatch, type StoredOT } from '../server/otSync';
import { rebasarSiguientes } from '../src/data/outboxRules';

const tecnico = { displayName: 'Víctor León', role: 'TECNICO_OM' as const };
const base: StoredOT = {
  ot: { codigo: 'OT-1', estado: 'En ejecución', responsable: 'Víctor León', diagnosticoFinalTerreno: '', observaciones: '' } as unknown as OT,
  version: 5,
  fieldVersions: {},
};

test('dos ediciones sin señal de la misma OT: con la base actualizada, el servidor guarda las dos', () => {
  // Sin señal: la 1.ª cambia el diagnóstico; la 2.ª (calculada contra la misma versión 5) trae el diagnóstico y las observaciones
  const cola = [
    { kind: 'patch', codigo: 'OT-1', baseVersion: 5, changes: { diagnosticoFinalTerreno: 'Ventilador trabado' } },
    { kind: 'patch', codigo: 'OT-1', baseVersion: 5, changes: { diagnosticoFinalTerreno: 'Ventilador trabado y sucio', observaciones: 'Se limpió' } },
  ];
  const r1 = applyOTPatch(base, cola[0] as never, tecnico, () => true);
  assert.equal(r1.ok, true);
  if (!r1.ok) return;

  // Sin la corrección: la 2.ª llega con base 5 y el diagnóstico (cambiado en la versión 6) se descarta
  const sinCorregir = applyOTPatch(r1.stored, cola[1] as never, tecnico, () => true);
  assert.ok(sinCorregir.ok && sinCorregir.conflicts.includes('diagnosticoFinalTerreno'), 'reproduce la falla original');

  // Con la corrección: tras guardar la 1.ª, la 2.ª pasa a basarse en la versión nueva
  rebasarSiguientes(cola, 'OT-1', r1.stored.version);
  assert.equal(cola[1].baseVersion, r1.stored.version);
  const r2 = applyOTPatch(r1.stored, cola[1] as never, tecnico, () => true);
  assert.ok(r2.ok);
  if (!r2.ok) return;
  assert.deepEqual(r2.conflicts, []);
  assert.equal(r2.stored.ot.diagnosticoFinalTerreno, 'Ventilador trabado y sucio');
  assert.equal(r2.stored.ot.observaciones, 'Se limpió');
});

test('el rebase solo toca los cambios pendientes de esa misma OT', () => {
  const cola = [
    { kind: 'patch', codigo: 'OT-1', baseVersion: 5 },
    { kind: 'patch', codigo: 'OT-2', baseVersion: 3 },
    { kind: 'create', codigo: 'OT-1' } as { kind: string; codigo: string; baseVersion?: number },
    { kind: 'patch', codigo: 'OT-1', baseVersion: 5 },
  ];
  rebasarSiguientes(cola, 'OT-1', 9);
  assert.deepEqual(cola.map(o => o.baseVersion), [5, 3, undefined, 9]);
  rebasarSiguientes(cola, 'OT-1', undefined);
  assert.equal(cola[3].baseVersion, 9, 'sin versión no cambia nada');
});
