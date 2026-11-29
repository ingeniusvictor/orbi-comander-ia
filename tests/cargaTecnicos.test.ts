/** 17L — Carga de técnicos: horas por día y semana, y conflictos con fechas reales. */
import test from 'node:test';
import assert from 'node:assert/strict';
import type { OT } from '../src/types';
import { cargaSemanal, conflictos, diasDeSemana } from '../src/domain/cargaTecnicos';

const ot = (codigo: string, o: Partial<OT>): OT => ({
  codigo, plantaId: 'ORBI-PV-001', plantaNombre: 'Planta', activo: 'Inversor 1', tipo: 'Correctiva', prioridad: 'Media', criticidad: 'Media',
  responsable: '', fechaInicio: '', fechaLimite: '2026-12-31', estado: 'Asignada', avance: 0, hhEstimadas: 4, hhReales: 0,
  observaciones: '', origen: 'Supervisor', impacto: 'Medio', riesgoDisponibilidad: 'No aplica', requiereEvidencia: false, requiereAST: false, ...o,
} as OT);

const LUNES = '2026-11-30';

test('semana: siete días desde el lunes, cruzando de mes', () => {
  assert.deepEqual(diasDeSemana(LUNES), ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
});

test('carga: suma HH estimadas por día, ignora completadas/canceladas y otras semanas, y marca sobrecarga', () => {
  const ots = [
    ot('A', { responsable: 'Ana', fechaProgramada: '2026-11-30', hhEstimadas: 8, horaInicioEstimada: '08:00' }),
    ot('B', { responsable: 'Ana', fechaProgramada: '2026-11-30', hhEstimadas: 6, horaInicioEstimada: '08:00' }),
    ot('C', { responsable: 'Ana', fechaProgramada: '2026-12-01', hhEstimadas: 4, estado: 'Completada' }),
    ot('D', { responsable: 'Ana', fechaProgramada: '2026-12-08', hhEstimadas: 4 }),
    ot('E', { tecnicoAsignado: 'Beto', responsable: 'Beto', fechaInicio: '2026-12-02', hhEstimadas: 0 }),
  ];
  const carga = cargaSemanal(ots, ['Ana', 'Beto', 'Carla'], LUNES);
  const ana = carga.find(c => c.nombre === 'Ana')!;
  assert.deepEqual(ana.horasPorDia, [14, 0, 0, 0, 0, 0, 0]);
  assert.equal(ana.otsSemana, 2);
  assert.equal(ana.estado, 'Sobrecargado');
  const beto = carga.find(c => c.nombre === 'Beto')!;
  assert.equal(beto.sinHoras, 1);
  assert.equal(carga.find(c => c.nombre === 'Carla')!.estado, 'Disponible');

  const lista = conflictos(ots, carga, LUNES, '2026-11-29');
  assert.ok(lista.some(c => c.tipo === 'sobrecarga_dia' && c.persona === 'Ana'));
  assert.ok(lista.some(c => c.tipo === 'misma_hora' && c.ot === 'B'));
});

test('conflictos: crítica sin técnico, vencida sin fecha y permiso sin responsable (no cuenta las completadas)', () => {
  const ots = [
    ot('K1', { prioridad: 'Crítica' }),
    ot('K2', { fechaLimite: '2026-11-01', responsable: 'Ana' }),
    ot('K3', { requierePermisoTrabajo: true }),
    ot('K4', { prioridad: 'Crítica', estado: 'Completada' }),
  ];
  const tipos = conflictos(ots, [], LUNES, '2026-11-29').map(c => `${c.tipo}:${c.ot}`);
  assert.ok(tipos.includes('critica_sin_tecnico:K1'));
  assert.ok(tipos.includes('vencida_sin_fecha:K2'));
  assert.ok(tipos.includes('permiso_sin_responsable:K3'));
  assert.ok(!tipos.some(t => t.endsWith(':K4')));
});
