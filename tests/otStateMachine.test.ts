/**
 * MÓDULO 17A — Pruebas de la máquina de estados única de OTs.
 * Ejecutar: npx tsx --test tests/otStateMachine.test.ts  (incluido en `npm test`)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import type { OT } from '../src/types';
import {
  transitionOT,
  isTransitionAllowed,
  nextEstados,
  softwrenchCodeOf,
  ALL_ESTADOS,
} from '../src/domain/otStateMachine';

const AHORA = new Date('2026-11-19T12:00:00Z');
const supervisor = { usuario: 'Supervisor Prueba', rol: 'SUPERVISOR_TERRENO' as const, ahora: AHORA };
const tecnico = { usuario: 'Técnico Prueba', rol: 'TECNICO_OM' as const, ahora: AHORA };

function baseOT(overrides: Partial<OT> = {}): OT {
  return {
    codigo: 'OT-TEST-1',
    plantaId: 'ORBI-PV-001',
    plantaNombre: 'Planta Prueba',
    activo: 'Inversor 1',
    tipo: 'Correctiva',
    prioridad: 'Media',
    criticidad: 'Media',
    responsable: 'Técnico Prueba',
    fechaInicio: '2026-11-19',
    fechaLimite: '2026-11-30',
    estado: 'En ejecución',
    avance: 50,
    hhEstimadas: 4,
    hhReales: 3,
    observaciones: '',
    origen: 'Supervisor',
    impacto: 'Medio',
    riesgoDisponibilidad: 'No aplica',
    requiereEvidencia: true,
    evidencePack: [{ evidenceId: 'e1' } as any],
    requiereAST: true,
    astFirmado: true,
    checklistExecution: [{ item: 'A', completado: true, noAplica: false } as any],
    codigoFalla: { problema: 'INV-OFF', causa: 'TARJETA', accion: 'REEMPLAZO' },
    ...overrides,
  } as OT;
}

test('todos los estados ORBI tienen código SoftWrench', () => {
  for (const estado of ALL_ESTADOS) {
    assert.ok(softwrenchCodeOf(estado), `sin código: ${estado}`);
  }
});

test('flujo feliz: programada → en ejecución → finalizada → cerrada, con historial', () => {
  let ot = baseOT({ estado: 'Programada' });
  for (const [to, ctx] of [
    ['En ejecución', tecnico],
    ['Finalizada', tecnico],
    ['Cerrada', supervisor],
  ] as const) {
    const r = transitionOT(ot, to, ctx);
    assert.equal(r.ok, true, r.ok === false ? r.error : '');
    if (r.ok) ot = r.ot;
  }
  assert.equal(ot.estado, 'Cerrada');
  assert.equal(ot.avance, 100);
  assert.equal(ot.lifecycleHistory?.length, 3);
  assert.deepEqual(ot.lifecycleHistory?.map(h => h.estadoNuevo), ['En ejecución', 'Finalizada', 'Cerrada']);
  assert.equal(ot.lifecycleHistory?.[2].usuario, 'Supervisor Prueba');
  assert.equal(ot.lifecycleHistory?.[2].fecha, AHORA.toISOString());
});

test('no se puede saltar de Nueva a Cerrada', () => {
  const r = transitionOT(baseOT({ estado: 'Nueva' }), 'Cerrada', supervisor);
  assert.equal(r.ok, false);
});

test('no se puede marcar ejecutada sin HH, evidencia, checklist o AST', () => {
  const casos: Partial<OT>[] = [
    { hhReales: 0 },
    { evidencePack: [], evidencias: [], evidencia: null },
    { checklistExecution: [{ item: 'A', completado: false, noAplica: false } as any] },
    { astFirmado: false },
    { bloqueada: true },
  ];
  for (const c of casos) {
    const r = transitionOT(baseOT(c), 'Finalizada', tecnico);
    assert.equal(r.ok, false, `debió bloquear: ${JSON.stringify(c)}`);
  }
});

test('el patch se valida antes de la transición (HH cargadas en el mismo paso)', () => {
  const r = transitionOT(baseOT({ hhReales: 0 }), 'Finalizada', tecnico, { hhReales: 2 });
  assert.equal(r.ok, true);
});

test('un técnico no puede cerrar una OT', () => {
  const r = transitionOT(baseOT({ estado: 'Finalizada' }), 'Cerrada', tecnico);
  assert.equal(r.ok, false);
});

test('17G: una OT crítica la completa el supervisor sin aprobación del Jefe de terreno, y queda registrado quién', () => {
  const critica = baseOT({ estado: 'Por revisar', criticidad: 'Crítica' });
  const r = transitionOT(critica, 'Completada', supervisor);
  assert.equal(r.ok, true, r.ok === false ? r.error : '');
  if (r.ok) {
    assert.equal(r.ot.completadaPor, 'Supervisor Prueba');
    assert.equal(r.ot.approvals?.at(-1)?.rol, 'Supervisor');
    assert.equal(r.ot.fechaCierre, '2026-11-19');
  }
});

test('escalamiento crítico abierto bloquea el cierre', () => {
  const r = transitionOT(baseOT({ estado: 'Finalizada' }), 'Cerrada', {
    ...supervisor,
    escalaciones: [{ otVinculada: 'OT-TEST-1', criticidad: 'Crítica', estado: 'En revisión' }],
  });
  assert.equal(r.ok, false);
});

test('una OT cerrada solo puede reabrirse, y solo por Jefe O&M o Admin', () => {
  const cerrada = baseOT({ estado: 'Cerrada' });
  assert.deepEqual(nextEstados('Cerrada'), ['Reabierta']);
  assert.equal(transitionOT(cerrada, 'Reabierta', supervisor).ok, false);
  assert.equal(transitionOT(cerrada, 'Reabierta', { ...supervisor, rol: 'JEFE_OM' }).ok, true);
});

test('Reabierta y Devuelta no se ofrecen desde una OT en ejecución', () => {
  const opciones = nextEstados('En ejecución');
  assert.ok(!opciones.includes('Reabierta'));
  assert.ok(!opciones.includes('Devuelta a ejecución'));
  assert.ok(!opciones.includes('Cerrada'));
});

test('una OT cancelada no admite transiciones', () => {
  assert.deepEqual(nextEstados('Cancelada'), []);
});

test('devolución desde revisión a ejecución está permitida', () => {
  assert.equal(isTransitionAllowed('En revisión Coordinador', 'Devuelta a ejecución'), true);
  assert.equal(isTransitionAllowed('Finalizada', 'Devuelta a ejecución'), true);
});

test('estado desconocido es rechazado', () => {
  const r = transitionOT(baseOT(), 'Ejecutada' as any, supervisor);
  assert.equal(r.ok, false);
});

test('"En revisión" (post-ejecución) permite validar, devolver y cerrar', () => {
  assert.equal(softwrenchCodeOf('En revisión'), 'RSALOR');
  assert.equal(isTransitionAllowed('En revisión', 'En revisión Coordinador'), true);
  assert.equal(isTransitionAllowed('En revisión', 'Devuelta a ejecución'), true);
  assert.equal(transitionOT(baseOT({ estado: 'En revisión' }), 'Cerrada', supervisor).ok, true);
});

test('pasar de ejecución a revisión exige las mismas reglas que marcar ejecutada', () => {
  assert.equal(transitionOT(baseOT({ hhReales: 0 }), 'En revisión', tecnico).ok, false);
  assert.equal(transitionOT(baseOT(), 'En revisión', tecnico).ok, true);
});

test('checklist no requerido no bloquea la ejecución', () => {
  const ot = baseOT({ requiereChecklist: false, checklistExecution: [{ item: 'A', completado: false, noAplica: false } as any] });
  assert.equal(transitionOT(ot, 'Finalizada', tecnico).ok, true);
});

test('Fase 2: pasar a espera exige motivo codificado (salvo estados que lo implican)', () => {
  assert.equal(transitionOT(baseOT(), 'Bloqueada', tecnico).ok, false);
  const r = transitionOT(baseOT(), 'Bloqueada', tecnico, { motivoEsperaCodigo: 'CLIMA' });
  assert.equal(r.ok, true);
  const rep = transitionOT(baseOT(), 'En espera de repuesto', tecnico);
  assert.equal(rep.ok && rep.ot.motivoEsperaCodigo, 'REPUESTO');
});

test('Fase 2: una correctiva no se cierra sin codificación de falla; una preventiva sí', () => {
  const sinCodigo = baseOT({ estado: 'Finalizada', codigoFalla: undefined });
  assert.equal(transitionOT(sinCodigo, 'Cerrada', supervisor).ok, false);
  assert.equal(transitionOT({ ...sinCodigo, tipo: 'Preventiva' } as OT, 'Cerrada', supervisor).ok, true);
});

test('Fase 3: pregunta de plantilla con foto obligatoria no permite marcar ejecutada sin foto', () => {
  const item = { item: 'Filtros', completado: true, noAplica: false, evidenciaRequerida: true, templateId: 'TPL-1' };
  assert.equal(transitionOT(baseOT({ checklistExecution: [item] }), 'Finalizada', tecnico).ok, false);
  const conFoto = { ...item, fotos: [{ fileId: 'f1', url: '/api/files/f1' }] };
  assert.equal(transitionOT(baseOT({ checklistExecution: [conFoto] }), 'Finalizada', tecnico).ok, true);
  // Ítems antiguos sin plantilla no se ven afectados
  const legado = { item: 'Antiguo', completado: true, noAplica: false, evidenciaRequerida: true };
  assert.equal(transitionOT(baseOT({ checklistExecution: [legado] }), 'Finalizada', tecnico).ok, true);
});

// ---------------- 17G: flujo real de la operación ----------------
import { estadoInicial, ESTADOS_FLUJO, esCompletada, esPorRevisar } from '../src/domain/otStateMachine';

const ctx = (rol: any, usuario = 'Usuario Prueba') => ({ usuario, rol, ahora: AHORA });

test('17G: estado inicial según técnico, fecha y gasto extra', () => {
  assert.equal(estadoInicial({ responsable: '', fechaProgramada: undefined }), 'Por asignar');
  assert.equal(estadoInicial({ responsable: 'Víctor León', fechaProgramada: undefined }), 'Asignada');
  assert.equal(estadoInicial({ responsable: 'Víctor León', fechaProgramada: '2026-11-20' }), 'Programada');
  assert.equal(estadoInicial({ responsable: 'Víctor León', fechaProgramada: '2026-11-20', requiereAprobacionJefatura: true }), 'Nueva');
});

test('17G: ciclo del técnico: Asignada → En progreso ↔ Pausada (con motivo) → Por revisar → supervisor Completada', () => {
  let ot = baseOT({ estado: 'Asignada' });
  const paso = (to: any, c: any, patch: Partial<OT> = {}) => {
    const r = transitionOT(ot, to, c, patch);
    assert.equal(r.ok, true, r.ok === false ? `${to}: ${r.error}` : '');
    if (r.ok) ot = r.ot;
  };
  paso('En progreso', tecnico);
  assert.equal(transitionOT(ot, 'Pausada', tecnico).ok, false, 'pausar sin motivo debe fallar');
  paso('Pausada', tecnico, { motivoEsperaCodigo: 'REPUESTO' });
  paso('En progreso', tecnico);
  assert.equal(ot.motivoEsperaCodigo, undefined);
  paso('Por revisar', tecnico);
  assert.equal(transitionOT(ot, 'Completada', tecnico).ok, false, 'el técnico no completa');
  paso('Completada', supervisor);
  assert.ok(esCompletada(ot.estado));
});

test('17G: Revisión QA exige comentario; la resuelven supervisión, coordinación o analista (no el centro de control)', () => {
  const enProgreso = baseOT({ estado: 'En progreso' });
  assert.equal(transitionOT(enProgreso, 'Revisión QA', tecnico).ok, false);
  const r = transitionOT(enProgreso, 'Revisión QA', { ...tecnico, comentario: 'Inversor con aislación baja en string 4' });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.ot.motivoQA, 'Inversor con aislación baja en string 4');
  for (const rol of ['SUPERVISOR_TERRENO', 'COORDINADOR_OM', 'ANALISTA_OM', 'JEFE_OM'] as const) {
    const c = transitionOT(r.ot, 'Completada', ctx(rol, 'Revisor'));
    assert.equal(c.ok, true, `${rol} debió poder completar`);
    if (c.ok) assert.equal(c.ot.approvals?.at(-1)?.rol, 'Revisión QA');
  }
  for (const rol of ['CENTRO_CONTROL', 'TECNICO_OM', 'PLANIFICACION'] as const) {
    assert.equal(transitionOT(r.ot, 'Completada', ctx(rol)).ok, false, `${rol} no debe completar`);
  }
  // Devolver desde QA: con motivo
  assert.equal(transitionOT(r.ot, 'Devuelta a ejecución', ctx('COORDINADOR_OM')).ok, false);
  const dev = transitionOT(r.ot, 'Devuelta a ejecución', { ...ctx('COORDINADOR_OM'), comentario: 'Falta medir aislación' });
  assert.equal(dev.ok && dev.ot.motivoDevolucion, 'Falta medir aislación');
});

test('17G: desde "Por revisar" solo supervisión o jefatura completan o pasan a QA; coordinación y analista no', () => {
  const porRevisar = baseOT({ estado: 'Por revisar' });
  for (const rol of ['COORDINADOR_OM', 'ANALISTA_OM', 'CENTRO_CONTROL'] as const) {
    assert.equal(transitionOT(porRevisar, 'Completada', ctx(rol)).ok, false, rol);
  }
  assert.equal(transitionOT(porRevisar, 'Revisión QA', { ...supervisor, comentario: 'Requiere análisis de curva I-V' }).ok, true);
  assert.equal(transitionOT(porRevisar, 'En progreso', supervisor).ok, false, 'lo terminado vuelve a terreno solo devuelto');
});

test('17G: aprobar gasto extra (salir de Nueva) es solo de jefatura', () => {
  const nueva = baseOT({ estado: 'Nueva', responsable: '' });
  for (const rol of ['COORDINADOR_OM', 'PLANIFICACION', 'SUPERVISOR_TERRENO', 'ANALISTA_OM'] as const) {
    assert.equal(transitionOT(nueva, 'Por asignar', ctx(rol)).ok, false, rol);
  }
  const r = transitionOT(nueva, 'Por asignar', ctx('JEFE_OM', 'Jefe Terreno'));
  assert.equal(r.ok && r.ot.aprobadaPor, 'Jefe Terreno');
  assert.equal(transitionOT(nueva, 'Asignada', ctx('GERENCIA')).ok, false, 'Asignada exige técnico');
});

test('17G: centro de control y analista no marcan una OT como terminada', () => {
  for (const rol of ['CENTRO_CONTROL', 'ANALISTA_OM'] as const) {
    assert.equal(transitionOT(baseOT({ estado: 'En progreso' }), 'Por revisar', ctx(rol)).ok, false, rol);
  }
});

test('17G: "Asignada" y "En progreso" exigen técnico responsable', () => {
  const sinTecnico = baseOT({ estado: 'Por asignar', responsable: '' });
  assert.equal(transitionOT(sinTecnico, 'En progreso', supervisor).ok, false);
  assert.equal(transitionOT(sinTecnico, 'Asignada', supervisor).ok, false);
  assert.equal(transitionOT(sinTecnico, 'Asignada', supervisor, { responsable: 'Víctor León' }).ok, true);
});

test('17G: los selectores ofrecen solo estados del flujo vigente; los heredados siguen siendo válidos', () => {
  for (const e of ['Finalizada', 'En ejecución', 'Cerrada', 'En revisión Coordinador'] as const) {
    for (const to of nextEstados(e)) assert.ok(ESTADOS_FLUJO.includes(to), `${e} → ${to}`);
  }
  assert.ok(esCompletada('Cerrada'));
  assert.ok(esPorRevisar('Pendiente aprobación Jefe O&M'));
  assert.equal(softwrenchCodeOf('Revisión QA'), 'RQARVW');
  // Una OT antigua "En revisión Coordinador" la completa el supervisor
  assert.equal(transitionOT(baseOT({ estado: 'En revisión Coordinador' }), 'Completada', supervisor).ok, true);
});
