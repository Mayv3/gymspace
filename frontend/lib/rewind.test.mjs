// Rewind anual: qué tarjetas se muestran y los textos (lib/rewind.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { slidesDe, primerNombre, mesesDesde, textoAntiguedad, rewindHabilitado, fechaMesAnio, fechaDiaMes } from './rewind.ts'

const base = {
  anio: 2026, nombre: 'ana PEREZ', totalSesiones: 40, primeraSesion: '2026-01-10', ultimaSesion: '2026-11-30',
  horasAprox: 40, promedioSemanal: 1, porMes: Array(12).fill(3), mejorMes: { mes: 0, nombre: 'Enero', sesiones: 3 },
  porDiaSemana: Array(7).fill(1), diaFavorito: { dia: 1, nombre: 'Lunes', sesiones: 9 },
  horaFavorita: { hora: 8, sesiones: 10 }, franja: { id: 'madrugador', nombre: 'Madrugador', emoji: '🌅', frase: '', sesiones: 10 },
  porFranja: {}, rachaSemanas: 5, rachaDias: 2,
  comparacion: { percentil: 70, puesto: 10, totalAlumnos: 100, totalSesionesGym: 5000 },
  clases: { total: 0, top: [] }, gymcoins: 0, planes: [], miembroDesde: '2025-01-01',
}

test('saltea las tarjetas sin datos (clases, gymcoins)', () => {
  const s = slidesDe(base)
  assert.equal(s[0], 'intro')
  assert.equal(s.at(-1), 'resumen')
  assert.ok(!s.includes('clases'))
  assert.ok(!s.includes('gymcoins'))
  assert.ok(s.includes('racha'))
})

test('sin sesiones muestra solo intro y mensaje', () => {
  assert.deepEqual(slidesDe({ ...base, totalSesiones: 0 }), ['intro', 'vacio'])
})

test('textos: nombre, fechas y antigüedad', () => {
  assert.equal(primerNombre('ana PEREZ'), 'Ana')
  assert.equal(primerNombre('  '), '')
  assert.equal(fechaMesAnio('2025-07-15'), 'julio de 2025')
  assert.equal(fechaDiaMes('2026-01-02'), '2 de enero')
  const hoy = new Date(2026, 11, 1)
  assert.equal(mesesDesde('2025-07-15', hoy), 16)
  assert.equal(textoAntiguedad('2025-07-15', hoy), '1 año con nosotros')
  assert.equal(textoAntiguedad('2026-09-01', hoy), '3 meses con nosotros')
  assert.equal(textoAntiguedad('2026-11-20', hoy), 'Recién llegaste')
})

test('habilitación por fecha', () => {
  assert.equal(rewindHabilitado(undefined), true)
  assert.equal(rewindHabilitado('2026-12-15', new Date(2026, 11, 1)), false)
  assert.equal(rewindHabilitado('2026-12-15', new Date(2026, 11, 15)), true)
})

test('slidesDe: la tarjeta del top va después de la comparación, solo si hay top', () => {
  const r = {
    anio: 2026, nombre: 'Ana', totalSesiones: 30, rachaSemanas: 0, franja: null, diaFavorito: null,
    comparacion: { totalAlumnos: 50 }, clases: { top: [] }, gymcoins: 0, miembroDesde: null, planes: [],
  }
  assert.ok(!slidesDe(r).includes('top'))
  assert.ok(!slidesDe({ ...r, topAnual: null }).includes('top'))
  const s = slidesDe({ ...r, topAnual: { tipo: 'gimnasio', items: [{ nombre: 'Ana', cantidad: 30, puesto: 1, vos: true }] } })
  assert.equal(s[s.indexOf('comparacion') + 1], 'top')
})
