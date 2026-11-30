// POST /api/pagos/lote (addPagosLote en controllers/pagos.controller.js).
// Supabase y los servicios van simulados: no se guarda ningún pago real.
import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { crearRes } from './helpers.js';

const appendPagosLoteToSheet = mock.fn(async (filas) => filas.map((f, i) => ({ id: 100 + i, ...f })));
const getAlumnoByDNI = mock.fn(async () => ({
  DNI: '38123456',
  GymCoins: '50',
  Fecha_inicio: '01/01/2026',
  Fecha_vencimiento: '01/01/2020', // vencido: sin bonus de pago anticipado
}));
const updateAlumnoByDNI = mock.fn(async () => {});
const appendRegistroPuntoToSheet = mock.fn(async () => {});
const getPlanesFromSheet = mock.fn(async () => [
  { 'Plan o Producto': 'Pase libre', Coins: '30' },
  { 'Plan o Producto': 'Powerade', Coins: '5' },
  { 'Plan o Producto': 'Barrita', Coins: '0' },
]);

mock.module(new URL('../db/supabase.js', import.meta.url).href, { exports: { default: {} } });
mock.module(new URL('../services/googleSheets.js', import.meta.url).href, {
  exports: {
    getPagosFromSheet: async () => [],
    appendPagoToSheet: async () => {},
    appendPagosLoteToSheet,
    updatePagoByID: async () => {},
    deletePagoByID: async () => {},
    getAlumnosFromSheet: async () => [],
    getAlumnoByDNI,
    getPlanesFromSheet,
    updateAlumnoByDNI,
    appendRegistroPuntoToSheet,
  },
});
const { addPagosLote } = await import('../controllers/pagos.controller.js');

const enviar = async (body) => {
  const res = crearRes();
  await addPagosLote({ body }, res);
  return res;
};

const base = {
  'Socio DNI': '38123456',
  Nombre: 'Juan Pérez',
  'Fecha de Pago': '2026-11-30',
  'Fecha de Vencimiento': '2026-12-30',
  Responsable: 'Recepción',
  Turno: 'Tarde',
};

const pase = { Ultimo_Plan: 'Pase libre', Tipo: 'GIMNASIO', Monto: '40000', 'Método de Pago': 'Tarjeta', Clases_pagadas: 0, Cantidad: 1 };
const powerade = { Ultimo_Plan: 'Powerade', Tipo: 'PRODUCTO', Monto: '8000', 'Método de Pago': 'Efectivo', Cantidad: 2 };
const barrita = { Ultimo_Plan: 'Barrita', Tipo: 'PRODUCTO', Monto: '2000', 'Método de Pago': 'Efectivo', Cantidad: 1 };

beforeEach(() => {
  for (const fn of [appendPagosLoteToSheet, getAlumnoByDNI, updateAlumnoByDNI, appendRegistroPuntoToSheet]) {
    fn.mock.resetCalls();
  }
});

test('guarda una fila por unidad, cada una con su método, en un solo insert', async () => {
  const res = await enviar({ ...base, items: [pase, powerade, barrita] });
  assert.equal(res.statusCode, 201);
  assert.equal(appendPagosLoteToSheet.mock.callCount(), 1);

  const [filas, operacionId] = appendPagosLoteToSheet.mock.calls[0].arguments;
  assert.equal(typeof operacionId, 'string');
  assert.deepEqual(
    filas.map((f) => [f.Ultimo_Plan, f.Monto, f['Método de Pago']]),
    [
      ['Pase libre', '40000', 'Tarjeta'],
      ['Powerade', '8000', 'Efectivo'],
      ['Powerade', '8000', 'Efectivo'],
      ['Barrita', '2000', 'Efectivo'],
    ]
  );
});

test('suma todos los coins en un único update del alumno y actualiza el plan', async () => {
  await enviar({ ...base, items: [pase, powerade, barrita] });
  assert.equal(updateAlumnoByDNI.mock.callCount(), 1);
  const [dni, patch] = updateAlumnoByDNI.mock.calls[0].arguments;
  assert.equal(dni, '38123456');
  // 50 actuales + 30 (pase) + 5 + 5 (dos Powerade) + 0 (barrita)
  assert.equal(patch.gymcoins, 90);
  assert.equal(patch.Plan, 'Pase libre');
  assert.equal(patch.Fecha_vencimiento, '2026-12-30');
  assert.equal(patch.Clases_realizadas, 0);
});

test('el vencimiento elegido para el plan no se copia a los productos', async () => {
  const paseAdelantado = { ...pase, 'Fecha de Vencimiento': '2027-01-12' };
  await enviar({ ...base, items: [paseAdelantado, barrita] });

  const [filas] = appendPagosLoteToSheet.mock.calls[0].arguments;
  assert.deepEqual(
    filas.map((f) => [f.Ultimo_Plan, f['Fecha de Pago'], f['Fecha de Vencimiento']]),
    [
      ['Pase libre', '2026-11-30', '2027-01-12'],
      ['Barrita', '2026-11-30', '2026-12-30'],
    ]
  );
  const [, patch] = updateAlumnoByDNI.mock.calls[0].arguments;
  assert.equal(patch.Fecha_vencimiento, '2027-01-12');
});

test('sin plan no toca plan ni vencimiento del alumno', async () => {
  await enviar({ ...base, items: [barrita, powerade] });
  const [, patch] = updateAlumnoByDNI.mock.calls[0].arguments;
  assert.deepEqual(Object.keys(patch), ['gymcoins']);
});

test('registra puntos por fila con su PagoID', async () => {
  await enviar({ ...base, items: [pase, powerade] });
  const ids = appendRegistroPuntoToSheet.mock.calls.map((c) => c.arguments[0].PagoID);
  assert.deepEqual(ids, ['100', '101', '102']);
});

test('rechaza dos planes en el mismo pago sin guardar nada', async () => {
  const res = await enviar({ ...base, items: [pase, { ...pase, Ultimo_Plan: 'Funcional' }] });
  assert.equal(res.statusCode, 400);
  assert.equal(appendPagosLoteToSheet.mock.callCount(), 0);
});

test('rechaza un pago sin ítems o con un ítem sin método', async () => {
  assert.equal((await enviar({ ...base, items: [] })).statusCode, 400);
  assert.equal((await enviar({ ...base, items: [{ ...barrita, 'Método de Pago': '' }] })).statusCode, 400);
  assert.equal(appendPagosLoteToSheet.mock.callCount(), 0);
});
