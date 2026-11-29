/**
 * QA funcional del piloto: reglas que se podían saltar o datos que se perdían.
 * Cada prueba reproduce una falla encontrada forzando el software (funciones puras, sin red).
 * Ejecutar: npx tsx --test tests/qa-reglas.test.ts  (incluido en `npm test`)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import type { OT } from '../src/types';
import { applyOTPatch, prepareNewOT, type StoredOT } from '../server/otSync';
import { transitionOT, closureBlockers } from '../src/domain/otStateMachine';
import { plazoDe, fechaEjecucion } from '../src/domain/plazos';
import { colaDeRevision as colaDeCierre } from '../src/domain/cierre';
import { reintentoTrasRechazo } from '../src/data/outboxRules';

function makeOT(overrides: Partial<OT> = {}): OT {
  return {
    codigo: 'OT-QA1', plantaId: 'ORBI-PV-001', plantaNombre: 'Planta', activo: 'Inversor 1', tipo: 'Preventiva',
    prioridad: 'Media', criticidad: 'Media', responsable: 'Víctor León', fechaInicio: '2026-11-19', fechaLimite: '2026-11-30',
    estado: 'En ejecución', avance: 50, hhEstimadas: 4, hhReales: 2, observaciones: '', origen: 'Supervisor',
    impacto: 'Medio', riesgoDisponibilidad: 'No aplica', requiereEvidencia: false, requiereAST: false,
    ...overrides,
  } as OT;
}

const tecnico = { displayName: 'Víctor León', role: 'TECNICO_OM' as const };
const supervisor = { displayName: 'Mauricio Valdés', role: 'SUPERVISOR_TERRENO' as const };
const noFiles = () => false;
const stored = (ot: OT): StoredOT => ({ ot, version: 1, fieldVersions: {} });

// ---------- Crear OT: campos que solo escribe el servidor ----------

test('crear OT: el cliente no puede fijar aprobación, cobro, validación HSE ni vínculos', () => {
  const r = prepareNewOT(makeOT({
    codigo: 'OT-QA-N1', estado: 'Programada', requiereValidacionHSE: true,
    validacionHSE: 'Aprobado', validacionCalidad: 'Aprobado', cobrable: true, cobrableReferencia: 'OC-1',
    aprobadaPor: 'Jefe Falso', fechaAprobacion: '2026-01-01', cobrableDetalle: { por: 'x', fecha: 'y' },
    otsSeguimiento: ['SEG-1'], reportadoPor: 'Víctor León', otOrigen: ['OT-X'] as unknown as string,
    softwrench: { numero: '123', estado: 'COMPL' }, alarmasOrigen: [{ id: 'a' }],
  } as unknown as Partial<OT>), supervisor);
  if (r.ok === false) throw new Error(r.error);
  const ot = r.ot as unknown as Record<string, unknown>;
  for (const k of ['aprobadaPor', 'fechaAprobacion', 'cobrableDetalle', 'otsSeguimiento', 'reportadoPor', 'otOrigen', 'softwrench', 'alarmasOrigen']) {
    assert.equal(ot[k], undefined, `${k} no debe venir del cliente`);
  }
  assert.notEqual(ot.validacionHSE, 'Aprobado', 'un supervisor no aprueba HSE al crear');
  assert.notEqual(ot.validacionCalidad, 'Aprobado', 'un supervisor no aprueba Calidad al crear');
  assert.notEqual(ot.cobrable, true, 'un supervisor no marca cobrable al crear');
});

// ---------- Checklist: el técnico no puede quitar ni redefinir preguntas de plantilla ----------

const plantilla = [
  { item: '[TPL] Foto frontal', completado: false, evidenciaRequerida: true, templateId: 'TPL-1', itemId: 'i1' },
  { item: '[TPL] Temperatura', completado: false, evidenciaRequerida: false, templateId: 'TPL-1', itemId: 'i2', tipo: 'numero', min: 0, max: 60 },
] as unknown as OT['checklistExecution'];

test('checklist: el técnico no puede borrar preguntas de plantilla para marcar la OT ejecutada', () => {
  const s0 = stored(makeOT({ checklistExecution: plantilla }));
  const r = applyOTPatch(s0, { baseVersion: 1, changes: { checklistExecution: [] }, transition: { to: 'Finalizada' } }, tecnico, noFiles);
  assert.equal(r.ok, false, 'vaciar el checklist no debe permitir ejecutar');
});

test('checklist: el técnico no puede quitar "requiere foto" a una pregunta de plantilla', () => {
  const s0 = stored(makeOT({ checklistExecution: plantilla }));
  const trucado = plantilla!.map(c => ({ ...c, completado: true, evidenciaRequerida: false }));
  const r = applyOTPatch(s0, { baseVersion: 1, changes: { checklistExecution: trucado }, transition: { to: 'Finalizada' } }, tecnico, noFiles);
  assert.equal(r.ok, false, 'no se puede saltar la foto obligatoria cambiando la definición');
});

test('checklist: el técnico sí puede responder (completar, valor, observación, hallazgo)', () => {
  const s0 = stored(makeOT({ checklistExecution: plantilla }));
  const respondido = plantilla!.map(c => ({ ...c, completado: true, observacion: 'ok', hallazgo: false, valor: '41', fotos: c.evidenciaRequerida ? [{ fileId: 'f1', url: '/api/files/f1' }] : [] }));
  const r = applyOTPatch(s0, { baseVersion: 1, changes: { checklistExecution: respondido }, transition: { to: 'Finalizada' } }, tecnico, id => id === 'f1');
  assert.equal(r.ok, true, r.ok === false ? r.error : '');
});

// ---------- Firmas de cierre: nadie avanza una etapa que no le corresponde ----------

test('17G revisión: el técnico no puede completar ni saltarse al supervisor moviendo la OT a un estado antiguo', () => {
  const porRevisar = makeOT({ estado: 'Por revisar' });
  for (const to of ['Completada', 'Cerrada', 'Pendiente aprobación Jefe O&M', 'En revisión Coordinador'] as const) {
    assert.equal(transitionOT(porRevisar, to, { usuario: 'Víctor León', rol: 'TECNICO_OM' }).ok, false, `técnico → ${to}`);
  }
  // Sí puede terminar su trabajo (Por revisar) o pedir revisión QA con comentario
  assert.equal(transitionOT(makeOT(), 'Por revisar', { usuario: 'Víctor León', rol: 'TECNICO_OM' }).ok, true);
  assert.equal(transitionOT(makeOT(), 'Revisión QA', { usuario: 'Víctor León', rol: 'TECNICO_OM', comentario: 'Falla mayor en el tracker' }).ok, true);
});

test('17G revisión: coordinación no completa una OT "Por revisar" (eso es del supervisor), pero sí una en Revisión QA', () => {
  const coord = { usuario: 'Rodolfo Garcés', rol: 'COORDINADOR_OM' as const };
  for (const to of ['Completada', 'Cerrada', 'En revisión Coordinador'] as const) {
    assert.equal(transitionOT(makeOT({ estado: 'Por revisar' }), to, coord).ok, false, `coordinador → ${to}`);
  }
  assert.equal(transitionOT(makeOT({ estado: 'Revisión QA', motivoQA: 'x' }), 'Completada', coord).ok, true);
  assert.equal(transitionOT(makeOT({ estado: 'En revisión Supervisor' }), 'Completada', { usuario: 'Mauricio Valdés', rol: 'SUPERVISOR_TERRENO' }).ok, true);
});

// ---------- Reabrir: la OT vuelve a pasar por revisión ----------

test('reabrir: una OT reabierta vuelve a terreno y al completarla de nuevo queda quién la completó', () => {
  const completada = makeOT({ estado: 'Completada', completadaPor: 'Mauricio Valdés', criticidad: 'Crítica' });
  const jefe = { usuario: 'Felipe Soto', rol: 'JEFE_OM' as const };
  const reab = transitionOT(completada, 'Reabierta', jefe);
  if (reab.ok === false) throw new Error(reab.error);
  assert.equal(transitionOT(reab.ot, 'Completada', jefe).ok, false, 'reabierta no se completa sin volver a terminar en terreno');
  const term = transitionOT(reab.ot, 'Por revisar', { usuario: 'Víctor León', rol: 'TECNICO_OM' });
  if (term.ok === false) throw new Error(term.error);
  const otra = transitionOT(term.ot, 'Completada', { usuario: 'Otro Supervisor', rol: 'SUPERVISOR_TERRENO' });
  assert.equal(otra.ok && otra.ot.completadaPor, 'Otro Supervisor');
});

// ---------- Pausa: cada pausa lleva su propio motivo ----------

test('pausa: al reanudar se limpia el código, la siguiente pausa exige motivo nuevo', () => {
  const enEspera = transitionOT(makeOT(), 'Pausada', { usuario: 's', rol: 'SUPERVISOR_TERRENO' }, { motivoEsperaCodigo: 'CLIMA' });
  if (enEspera.ok === false) throw new Error(enEspera.error);
  assert.match(enEspera.ot.lifecycleHistory!.at(-1)!.comentario!, /CLIMA/, 'el motivo queda en el historial');
  const retoma = transitionOT(enEspera.ot, 'En progreso', { usuario: 's', rol: 'SUPERVISOR_TERRENO' });
  if (retoma.ok === false) throw new Error(retoma.error);
  assert.equal(retoma.ot.motivoEsperaCodigo, undefined);
  assert.equal(transitionOT(retoma.ot, 'Pausada', { usuario: 's', rol: 'SUPERVISOR_TERRENO' }).ok, false);
  // Los estados de espera antiguos siguen funcionando con datos existentes
  assert.equal(transitionOT(retoma.ot, 'Bloqueada', { usuario: 's', rol: 'SUPERVISOR_TERRENO' }, { motivoEsperaCodigo: 'OTRO' }).ok, true);
});

// ---------- Plazos: la fecha de ejecución es la de Chile, no la UTC ----------

test('plazos: una OT ejecutada a las 22:30 de Chile el día límite se cumplió a tiempo', () => {
  // 2026-11-20 22:30 en Chile (UTC-3) = 2026-11-21T01:30Z
  const ot = makeOT({
    estado: 'Finalizada', fechaLimite: '2026-11-20',
    lifecycleHistory: [{ estadoNuevo: 'Finalizada', fecha: '2026-11-21T01:30:00.000Z', usuario: 't' }],
  } as Partial<OT>);
  assert.equal(fechaEjecucion(ot), '2026-11-20');
  assert.equal(plazoDe(ot, '2026-11-25').estado, 'cumplida');
  assert.equal(colaDeCierre([ot], '2026-11-23')[0].dias, 3);
});

// ---------- Cola sin señal: un rechazo del cambio de estado no borra lo trabajado ----------

test('cola sin señal: si el servidor rechaza solo el cambio de estado, los datos se reenvían sin la transición', () => {
  const op = {
    kind: 'patch' as const, codigo: 'OT-QA1', baseVersion: 5,
    changes: { diagnosticoFinalTerreno: 'Reemplazo de fusible', checklistExecution: [{ item: 'A', completado: true }], avance: 100 } as Partial<OT>,
    transition: { to: 'Lista para revisión' as const },
  };
  const retry = reintentoTrasRechazo(op, 422);
  assert.ok(retry, 'debe reintentar sin la transición');
  assert.equal(retry!.transition, undefined);
  assert.equal((retry!.changes as Partial<OT>).diagnosticoFinalTerreno, 'Reemplazo de fusible');
  assert.equal((retry!.changes as Partial<OT>).avance, undefined, 'el avance 100 de la ejecución rechazada no se guarda');
  // Sin datos que salvar, o rechazo por permisos: no hay reintento
  assert.equal(reintentoTrasRechazo({ ...op, changes: { avance: 100 } }, 422), null);
  assert.equal(reintentoTrasRechazo(op, 403), null);
  assert.equal(reintentoTrasRechazo({ ...op, transition: undefined }, 422), null);
});

// ---------- Inventario: el servidor también impide stock negativo y cambios fuera de la planta ----------

test('inventario: nadie deja stock negativo; el técnico solo cambia stock de plantas de sus OTs', async () => {
  const { validarEscrituraInventario } = await import('../server/collections');
  const item = (o: Record<string, unknown> = {}) => ({ id: 'I1', codigo: 'I1', descripcion: 'Fusible', plantaId: 'P1', plantaNombre: 'Cantillana', stockActual: 5, stockMinimo: 1, estado: 'Disponible', ...o });
  const otra = item({ id: 'I2', codigo: 'I2', plantaId: 'P2', plantaNombre: 'Parral' });
  const prev = [item(), otra];
  const mias = new Set(['P1']);
  // Consumo válido en su planta
  assert.equal(validarEscrituraInventario('TECNICO_OM', prev, [item({ stockActual: 3 }), otra], mias), null);
  // Stock negativo: rechazado para cualquier rol
  assert.ok(validarEscrituraInventario('TECNICO_OM', prev, [item({ stockActual: -1 }), otra], mias));
  assert.ok(validarEscrituraInventario('JEFE_OM', prev, [item({ stockActual: -1 }), otra], mias));
  assert.ok(validarEscrituraInventario('JEFE_OM', prev, [item({ stockActual: 'mucho' }), otra], mias));
  // El técnico no toca otra planta, no borra ni agrega ítems, ni cambia la descripción o el mínimo
  assert.ok(validarEscrituraInventario('TECNICO_OM', prev, [item(), { ...otra, stockActual: 0 }], mias));
  assert.ok(validarEscrituraInventario('TECNICO_OM', prev, [item()], mias));
  assert.ok(validarEscrituraInventario('TECNICO_OM', prev, [...prev, item({ id: 'I3', codigo: 'I3' })], mias));
  assert.ok(validarEscrituraInventario('TECNICO_OM', prev, [item({ stockMinimo: 0 }), otra], mias));
  // Supervisión sí administra el catálogo
  assert.equal(validarEscrituraInventario('SUPERVISOR_TERRENO', prev, [item()], mias), null);
});

test('transición: un comentario que no es texto no rompe el servidor', () => {
  const s0 = stored(makeOT());
  const r = applyOTPatch(s0, { baseVersion: 1, changes: { motivoEsperaCodigo: 'CLIMA' }, transition: { to: 'Pausada', comentario: 12345 as unknown as string } }, supervisor, noFiles);
  if (r.ok === false) throw new Error(r.error);
  assert.equal(typeof r.stored.ot.lifecycleHistory!.at(-1)!.comentario, 'string');
});

test('Por revisar: la fecha de término es el día de Chile aunque se complete de noche', async () => {
  const { completarOT } = await import('../src/domain/cierre');
  const ot = makeOT({ estado: 'Por revisar' });
  const r = completarOT(ot, { usuario: 'Mauricio Valdés', rol: 'SUPERVISOR_TERRENO', ahora: new Date('2026-11-21T01:30:00Z') });
  if (r.ok === false) throw new Error(r.error);
  assert.equal(r.ot.fechaCierre, '2026-11-20');
});

test('cola sin señal: un choque momentáneo (409 al modificar) se reintenta, no se descarta', async () => {
  const { esRechazoTransitorio } = await import('../src/data/outboxRules');
  assert.equal(esRechazoTransitorio({ kind: 'patch' }, 409), true);
  assert.equal(esRechazoTransitorio({ kind: 'create' }, 409), false, 'código repetido al crear: definitivo');
  assert.equal(esRechazoTransitorio({ kind: 'patch' }, 422), false);
});

test('aprobación: solo jefatura devuelve una OT a "Por aprobar" (ni el técnico ni coordinación)', () => {
  for (const estado of ['Programada', 'Asignada'] as const) {
    assert.equal(transitionOT(makeOT({ estado }), 'Nueva', { usuario: 'Víctor León', rol: 'TECNICO_OM' }).ok, false);
    assert.equal(transitionOT(makeOT({ estado }), 'Nueva', { usuario: 'Rodolfo Garcés', rol: 'COORDINADOR_OM' }).ok, false);
  }
  assert.equal(transitionOT(makeOT({ estado: 'Programada' }), 'Nueva', { usuario: 'Felipe Soto', rol: 'JEFE_OM' }).ok, true);
});

test('17G: completar desde la bandeja "Por revisar" (camino del cliente) acepta la firma "Revisión QA" del analista', async () => {
  const { completarOT } = await import('../src/domain/cierre');
  const enQA = makeOT({ codigo: 'OT-QA-BANDEJA', tipo: 'Preventiva', estado: 'Revisión QA', motivoQA: 'Revisar aislamiento', avance: 100 } as Partial<OT>);
  const s0: StoredOT = { ot: enQA, version: 3, fieldVersions: {} };
  for (const [rol, nombre, esperado] of [['ANALISTA_OM', 'Analista', true], ['COORDINADOR_OM', 'Coord', true], ['CENTRO_CONTROL', 'CC', false]] as const) {
    const r = completarOT(enQA, { usuario: nombre, rol });
    if (!r.ok) { assert.equal(esperado, false, `${rol}: ${(r as { error: string }).error}`); continue; }
    // El cliente envía los campos cambiados y la transición (igual que queueOTChanges)
    const changes: Record<string, unknown> = {};
    for (const k of Object.keys(r.ot) as (keyof OT)[]) {
      if (k === 'estado' || k === 'lifecycleHistory') continue;
      if (JSON.stringify(r.ot[k]) !== JSON.stringify(enQA[k])) changes[k] = r.ot[k];
    }
    const res = applyOTPatch(s0, { baseVersion: 3, changes, transition: { to: 'Completada' } }, { displayName: nombre, role: rol }, () => true);
    assert.equal(res.ok, esperado, `${rol}: ${res.ok ? 'aceptado' : (res as { error: string }).error}`);
  }
});

// ---------- Personal de terreno: técnico e ingeniero tienen los mismos permisos ----------
test('ingeniero de O&M: igual que el técnico, solo ve y modifica sus OTs y no firma de supervisor', async () => {
  const { canReadOT, canWriteOT } = await import('../server/otSync');
  const { canWriteCollection, canReadCollection, validarEscrituraPtw, violatesAppendOnly } = await import('../server/collections');
  const { STORAGE_KEYS } = await import('../src/data/storage');
  const ingeniero = { displayName: 'Ana Ingeniera', role: 'INGENIERO_OM' as const };
  const suya = makeOT({ responsable: 'Ana Ingeniera' });
  const ajena = makeOT({ codigo: 'OT-QA2', responsable: 'Otro Técnico' });

  assert.equal(canReadOT(suya, ingeniero), true);
  assert.equal(canWriteOT(suya, ingeniero), true);
  assert.equal(canReadOT(ajena, ingeniero), false);
  assert.equal(canWriteOT(ajena, ingeniero), false);
  const r = applyOTPatch(stored(ajena), { baseVersion: 1, changes: { observaciones: 'x' } }, ingeniero, noFiles);
  assert.equal(r.ok, false);
  // Mismos campos que el técnico: no cambia el responsable ni registra aprobaciones
  const campo = applyOTPatch(stored(suya), { baseVersion: 1, changes: { responsable: 'Otro' } }, ingeniero, noFiles);
  assert.equal(campo.ok, false);
  const aprob = applyOTPatch(stored(suya), { baseVersion: 1, changes: { approvals: [{ rol: 'Supervisor' } as never] } }, ingeniero, noFiles);
  assert.equal(aprob.ok, false);

  // Colecciones: no administra planificación, flota ni repuestos; no lee datos del personal
  for (const k of [STORAGE_KEYS.PLANIFICACION, STORAGE_KEYS.VEHICULOS, STORAGE_KEYS.DB_REPUESTOS, STORAGE_KEYS.RECURSOS_PERSONAS]) {
    assert.equal(canWriteCollection(k, 'INGENIERO_OM'), false, k);
  }
  assert.equal(canReadCollection(STORAGE_KEYS.RECURSOS_PERSONAS, 'INGENIERO_OM'), false);
  // Hallazgos HSE: técnico e ingeniero los reportan, pero no cierran los existentes
  for (const rol of ['TECNICO_OM', 'INGENIERO_OM'] as const) {
    assert.equal(canWriteCollection(STORAGE_KEYS.HSE_CALIDAD, rol), true);
    assert.equal(violatesAppendOnly(STORAGE_KEYS.HSE_CALIDAD, rol, [{ id: 'h1', estado: 'Abierto' }], [{ id: 'h1', estado: 'Cerrado' }]), true);
    assert.equal(violatesAppendOnly(STORAGE_KEYS.HSE_CALIDAD, rol, [{ id: 'h1', estado: 'Abierto' }], [{ id: 'h1', estado: 'Abierto' }, { id: 'h2' }]), false);
  }
  // PTW: no firma como supervisor ni crea permisos
  assert.match(String(validarEscrituraPtw('INGENIERO_OM', 'Ana Ingeniera', [], [{ id: 'p1', estado: 'Borrador' }])), /no puede crear/);
});
