/** MÓDULO 17B — reglas del correctivo de seguimiento (funciones puras). */
import test from 'node:test';
import assert from 'node:assert/strict';
import type { OT } from '../src/types';
import { buildFollowUpOT, canCreateFollowUpFrom, followUpsOf, newFollowUpCode, validateFollowUpInput } from '../src/domain/seguimiento';

const origen = {
  codigo: '26-29221', plantaId: 'ORBI-PV-010', plantaNombre: 'Cantillana', activo: 'Inversores INV-01 a INV-39', activoId: 'A-1',
  tipo: 'Preventiva', prioridad: 'Media', estado: 'En ejecución', coordinador: 'Rodolfo Garcés', supervisor: 'Mauricio Valdés',
} as unknown as OT;

test('17G: el correctivo copia planta, activo y supervisor; nace "Por asignar" sin técnico', () => {
  const ot = buildFollowUpOT(origen, { descripcion: 'Conector quemado', prioridad: 'Alta', item: 'Conectores' }, 'SEG-1', 'Víctor León', '2026-11-20');
  assert.equal(ot.tipo, 'Correctiva');
  assert.equal(ot.estado, 'Por asignar');
  assert.equal(ot.supervisor, 'Mauricio Valdés');
  assert.equal(ot.plantaId, 'ORBI-PV-010');
  assert.equal(ot.activoId, 'A-1');
  assert.equal(ot.responsable, '');
  assert.equal(ot.otOrigen, '26-29221');
  assert.equal(ot.fechaLimite, '2026-11-23'); // prioridad Alta: 3 días
  assert.match(ot.observaciones, /26-29221: Conectores/);
});

test('no se crea desde OTs cerradas o canceladas', () => {
  assert.equal(canCreateFollowUpFrom({ ...origen, estado: 'Cerrada' }), false);
  assert.equal(canCreateFollowUpFrom({ ...origen, estado: 'Cancelada' } as OT), false);
  assert.equal(canCreateFollowUpFrom({ ...origen, estado: 'Finalizada' }), true);
});

test('validación de datos del hallazgo', () => {
  assert.match(validateFollowUpInput({ descripcion: 'ok', prioridad: 'Media' })!, /5 caracteres/);
  assert.match(validateFollowUpInput({ descripcion: 'Falla real', prioridad: 'Urgente' as never })!, /prioridad/);
  assert.equal(validateFollowUpInput({ descripcion: 'Falla real', prioridad: 'Baja' }), null);
});

test('códigos únicos con formato válido para el servidor', () => {
  const a = newFollowUpCode(1_700_000_000_000, 0.1);
  const b = newFollowUpCode(1_700_000_000_000, 0.9);
  assert.notEqual(a, b);
  assert.match(a, /^[A-Za-z0-9._-]{3,40}$/);
});

test('seguimientos: los registrados por el servidor y los creados en el equipo, sin repetir', () => {
  const local = { codigo: 'SEG-B', otOrigen: '26-29221' } as OT;
  assert.deepEqual(followUpsOf({ ...origen, otsSeguimiento: ['SEG-A', 'SEG-B'] }, [local]), ['SEG-A', 'SEG-B']);
});

// ---------------- 17B punto 2 / 17G: aprobación de gasto extra y cobro ----------------
import { transitionOT } from '../src/domain/otStateMachine';
import { diasEsperando, pendientesDeAprobacion } from '../src/domain/aprobacion';

const porAprobar = {
  ...origen, codigo: 'SEG-X', tipo: 'Correctiva', estado: 'Nueva', responsable: '', requiereAprobacionJefatura: true,
  lifecycleHistory: [{ estadoNuevo: 'Nueva', fecha: '2026-10-01T12:00:00.000Z', usuario: 'Víctor León' }],
} as unknown as OT;

test('17G: aprobar un gasto extra es solo de jefatura; asignada exige técnico; coordinación ya no aprueba', () => {
  const ahora = new Date('2026-11-20T12:00:00Z');
  assert.equal(transitionOT(porAprobar, 'Asignada', { usuario: 'Sup', rol: 'SUPERVISOR_TERRENO', ahora }, { responsable: 'Víctor León' }).ok, false);
  assert.equal(transitionOT(porAprobar, 'Asignada', { usuario: 'Coord', rol: 'COORDINADOR_OM', ahora }, { responsable: 'Víctor León' }).ok, false);
  assert.equal(transitionOT(porAprobar, 'Asignada', { usuario: 'Plan', rol: 'PLANIFICACION', ahora }, { responsable: 'Víctor León' }).ok, false);
  assert.equal(transitionOT(porAprobar, 'Asignada', { usuario: 'Jefe', rol: 'JEFE_OM', ahora }).ok, false);
  const r = transitionOT(porAprobar, 'Asignada', { usuario: 'Jefe', rol: 'JEFE_OM', ahora }, { responsable: 'Víctor León' });
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.ot.aprobadaPor, 'Jefe');
    assert.equal(r.ot.fechaAprobacion, ahora.toISOString());
  }
  // Rechazar (cancelar) sigue las reglas de cancelación, no las de aprobación
  assert.equal(transitionOT(porAprobar, 'Cancelada', { usuario: 'Coord', rol: 'COORDINADOR_OM', ahora }).ok, true);
});

test('días esperando aprobación y orden de la bandeja (más antiguas primero)', () => {
  const ahora = new Date('2026-11-20T12:00:00Z');
  assert.equal(diasEsperando(porAprobar, ahora), 50);
  const reciente = { ...porAprobar, codigo: 'SEG-Y', lifecycleHistory: [{ estadoNuevo: 'Nueva', fecha: '2026-11-18T12:00:00.000Z', usuario: 'x' }] } as unknown as OT;
  const lista = pendientesDeAprobacion([reciente, porAprobar, { ...origen }], ahora);
  assert.deepEqual(lista.map(p => [p.ot.codigo, p.dias]), [['SEG-X', 50], ['SEG-Y', 2]]);
});

// ---------------- 17G: bandeja "Por revisar" (antes cola de cierre) ----------------
import { colaDeRevision, etapaRevision, completarOT, devolverATerreno, puedeRevisar, resumirCola } from '../src/domain/cierre';

const ejecutada = (o: Partial<OT>) => ({
  ...origen, codigo: 'C1', tipo: 'Inspección', estado: 'Por revisar', hhReales: 2, requiereChecklist: false, requiereEvidencia: false,
  lifecycleHistory: [{ estadoNuevo: 'Por revisar', fecha: '2026-11-10T18:00:00Z', usuario: 't' }], ...o,
}) as unknown as OT;

test('17G: bandeja Por revisar: días desde el término, etapa (supervisor o QA) y meta de 3 días; incluye estados antiguos', () => {
  const filas = colaDeRevision([
    ejecutada({}),
    ejecutada({ codigo: 'C2', estado: 'Revisión QA', motivoQA: 'Aislación baja', lifecycleHistory: [{ estadoNuevo: 'Revisión QA', fecha: '2026-11-19T10:00:00Z', usuario: 't' }] } as Partial<OT>),
    ejecutada({ codigo: 'C3', estado: 'Finalizada', lifecycleHistory: [{ estadoNuevo: 'Finalizada', fecha: '2026-11-18T10:00:00Z', usuario: 't' }] } as Partial<OT>),
    origen,
  ], '2026-11-20');
  assert.deepEqual(filas.map(f => [f.ot.codigo, f.dias, f.etapa]), [['C1', 10, 'Supervisor'], ['C3', 2, 'Supervisor'], ['C2', 1, 'QA']]);
  assert.deepEqual(resumirCola(filas), { total: 3, qa: 1, sobreMeta: 1, promedioDias: 4.3 });
  assert.equal(etapaRevision(ejecutada({ estado: 'Pendiente aprobación Jefe O&M' })), 'Supervisor');
  assert.equal(etapaRevision(ejecutada({ estado: 'En progreso' })), null);
  assert.equal(puedeRevisar('Supervisor', 'COORDINADOR_OM'), false);
  assert.equal(puedeRevisar('QA', 'ANALISTA_OM'), true);
});

test('17G: completar en un paso con el supervisor; el técnico no; una correctiva sin falla no se completa', () => {
  const r = completarOT(ejecutada({}), { usuario: 'Sup', rol: 'SUPERVISOR_TERRENO' });
  assert.equal(r.ok && r.ot.estado, 'Completada');
  assert.equal(r.ok && r.ot.completadaPor, 'Sup');
  assert.equal(r.ok && r.ot.approvals?.at(-1)?.rol, 'Supervisor');
  assert.equal(completarOT(ejecutada({}), { usuario: 'Tec', rol: 'TECNICO_OM' }).ok, false);
  assert.equal(completarOT(ejecutada({ tipo: 'Correctiva' }), { usuario: 'Sup', rol: 'SUPERVISOR_TERRENO' }).ok, false);
  // Devolver exige motivo
  assert.equal(devolverATerreno(ejecutada({}), ' ', { usuario: 'Sup', rol: 'SUPERVISOR_TERRENO' }).ok, false);
  const d = devolverATerreno(ejecutada({}), 'Falta foto de la placa', { usuario: 'Sup', rol: 'SUPERVISOR_TERRENO' });
  assert.equal(d.ok && d.ot.estado, 'Devuelta a ejecución');
});
