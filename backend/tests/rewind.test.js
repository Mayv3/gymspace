// Rewind anual: cálculos puros de services/rewind.service.js (sin base de datos).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularRewind, calcularRachaSemanas, calcularRachaDias } from '../services/rewind.service.js';

const base = {
  anio: 2026,
  dni: '111',
  alumno: { nombre: 'Ana ', created_at: '2025-03-10T12:00:00Z' },
  asistencias: [],
  primeraAsistencia: '2025-01-05',
  sesionesPorAlumno: {},
  inscripciones: [],
  puntos: [],
  pagos: [],
};

test('cuenta una sola sesión por día y calcula mes, día y franja favoritos', () => {
  const r = calcularRewind({
    ...base,
    asistencias: [
      { fecha: '2026-03-02', hora: '08:10:00' }, // lunes
      { fecha: '2026-03-02', hora: '19:00:00' }, // repetida el mismo día: no suma
      { fecha: '2026-03-09', hora: '08:30:00' }, // lunes
      { fecha: '2026-05-06', hora: '20:00:00' }, // miércoles
    ],
    sesionesPorAlumno: { 111: 3 },
  });
  assert.equal(r.nombre, 'Ana');
  assert.equal(r.totalSesiones, 3);
  assert.equal(r.mejorMes.nombre, 'Marzo');
  assert.equal(r.mejorMes.sesiones, 2);
  assert.equal(r.diaFavorito.nombre, 'Lunes');
  assert.equal(r.franja.id, 'madrugador');
  assert.equal(r.horaFavorita.hora, 8);
  assert.equal(r.primeraSesion, '2026-03-02');
  assert.equal(r.miembroDesde, '2025-01-05');
});

test('compara con el resto de los alumnos sin contarse a sí mismo', () => {
  const r = calcularRewind({
    ...base,
    asistencias: [{ fecha: '2026-01-05' }, { fecha: '2026-01-06' }, { fecha: '2026-01-07' }],
    sesionesPorAlumno: { 111: 3, 222: 1, 333: 2, 444: 10, 555: 0 },
  });
  assert.equal(r.comparacion.totalAlumnos, 4); // el de 0 sesiones no cuenta
  assert.equal(r.comparacion.puesto, 2);
  assert.equal(r.comparacion.percentil, 67); // superó a 2 de 3
  assert.equal(r.comparacion.totalSesionesGym, 16);
});

test('rachas de semanas y días consecutivos', () => {
  // Semanas: 5-11 ene, 12-18 ene, 19-25 ene seguidas; después salto a febrero.
  assert.equal(calcularRachaSemanas(['2026-01-05', '2026-01-18', '2026-01-19', '2026-02-16']), 3);
  // Domingo 11 y lunes 12 son semanas distintas pero consecutivas.
  assert.equal(calcularRachaSemanas(['2026-01-11', '2026-01-12']), 2);
  assert.equal(calcularRachaDias(['2026-01-05', '2026-01-06', '2026-01-07', '2026-01-09']), 3);
  assert.equal(calcularRachaSemanas([]), 0);
});

test('clases favoritas, gymcoins ganados y evolución de planes', () => {
  const r = calcularRewind({
    ...base,
    inscripciones: [{ nombre: 'Funcional' }, { nombre: 'Cross' }, { nombre: 'Funcional' }, { nombre: null }],
    puntos: [{ puntos: 25 }, { puntos: 100 }, { puntos: -50 }],
    pagos: [
      { fecha_de_pago: '2026-04-01', tipo: 'GIMNASIO', ultimo_plan: '3 veces x semana' },
      { fecha_de_pago: '2026-01-01', tipo: 'GIMNASIO', ultimo_plan: '2 veces x semana' },
      { fecha_de_pago: '2026-02-01', tipo: 'GIMNASIO', ultimo_plan: '2 veces x semana' },
      { fecha_de_pago: '2026-03-01', tipo: 'PRODUCTO', ultimo_plan: 'Crop top' },
    ],
  });
  assert.deepEqual(r.clases.top[0], { nombre: 'Funcional', veces: 2 });
  assert.equal(r.clases.total, 4);
  assert.equal(r.gymcoins, 125); // los canjes (negativos) no restan
  assert.deepEqual(r.planes, ['2 veces x semana', '3 veces x semana']);
});

test('sin asistencias en el año devuelve ceros sin romper', () => {
  const r = calcularRewind(base);
  assert.equal(r.totalSesiones, 0);
  assert.equal(r.mejorMes, null);
  assert.equal(r.franja, null);
  assert.equal(r.promedioSemanal, 0);
});

test('diferencia contra el promedio del resto y meses en el top 10', () => {
  // 111 entrena 4 días en enero y 1 en febrero (5 en el año).
  const asistencias = ['2026-01-05', '2026-01-06', '2026-01-07', '2026-01-08', '2026-02-02'].map(fecha => ({ fecha }));
  // Once alumnos más: en enero todos tienen 2 (111 queda 1°); en febrero diez tienen 3 (111 queda 11°).
  const sesionesPorAlumno = { 111: 5 };
  const sesionesPorMesPorAlumno = { 111: [4, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
  for (let i = 0; i < 11; i++) {
    const feb = i < 10 ? 3 : 0;
    sesionesPorAlumno[200 + i] = 2 + feb;
    sesionesPorMesPorAlumno[200 + i] = [2, feb, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  }
  const r = calcularRewind({ ...base, asistencias, sesionesPorAlumno, sesionesPorMesPorAlumno, hoy: new Date(2027, 0, 2) });
  // Promedio del resto: (10*5 + 2) / 11 = 4.727… → 5 es un 6% más.
  assert.equal(r.comparacion.promedioGym, 4.7);
  assert.equal(r.comparacion.vsPromedio, 6);
  assert.equal(r.top10Mensual.veces, 1);
  assert.deepEqual(r.top10Mensual.meses, [{ mes: 0, nombre: 'Enero', puesto: 1 }]);
});

test('sin ranking mensual no inventa meses en el top 10', () => {
  const r = calcularRewind({ ...base, asistencias: [{ fecha: '2026-01-05' }], sesionesPorAlumno: { 111: 1 }, hoy: new Date(2026, 5, 1) });
  assert.equal(r.top10Mensual.veces, 1); // solo él entrenó: queda 1°
  assert.equal(r.comparacion.vsPromedio, null); // no hay resto con quien comparar
});

test('el mes en curso no cuenta para el top 10', () => {
  const asistencias = [{ fecha: '2026-11-03' }, { fecha: '2026-12-01' }];
  const r = calcularRewind({ ...base, asistencias, sesionesPorAlumno: { 111: 2 }, hoy: new Date(2026, 11, 2) });
  assert.deepEqual(r.top10Mensual.meses.map(m => m.nombre), ['Noviembre']);
});
