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
const appendDeudaToSheet = mock.fn(async (d) => ({ ID: '900', ...d }));
const updateDeudaByID = mock.fn(async () => true);
const getDeudasByIDs = mock.fn(async () => []);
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
    appendDeudaToSheet,
    updateDeudaByID,
    getDeudasByIDs,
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
  for (const fn of [appendPagosLoteToSheet, getAlumnoByDNI, updateAlumnoByDNI, appendRegistroPuntoToSheet, appendDeudaToSheet, updateDeudaByID, getDeudasByIDs]) {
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

// ---- Deudas ----

test('queda debiendo: guarda lo que pagó y crea la deuda por el saldo', async () => {
  const res = await enviar({
    ...base,
    items: [pase, barrita],
    Deuda: { Monto: 10000, Motivo: 'Saldo Pase libre', Item: 0 },
  });
  assert.equal(res.statusCode, 201);

  const [filas] = appendPagosLoteToSheet.mock.calls[0].arguments;
  assert.deepEqual(filas.map((f) => [f.Ultimo_Plan, f.Monto]), [['Pase libre', '30000'], ['Barrita', '2000']]);
  assert.ok(filas.every((f) => !('Deuda' in f)));

  const [deuda] = appendDeudaToSheet.mock.calls[0].arguments;
  assert.equal(deuda.Monto, 10000);
  assert.equal(deuda.Tipo, 'El alumno le debe al gimnasio');
  assert.equal(deuda.Estado, 'No pagado');
  assert.equal(deuda.Motivo, 'Saldo Pase libre');
  assert.equal(res.body.deudaCreada, '900');
});

test('queda debiendo: rechaza un saldo igual o mayor al precio del ítem', async () => {
  const res = await enviar({ ...base, items: [pase], Deuda: { Monto: 40000, Motivo: 'Saldo', Item: 0 } });
  assert.equal(res.statusCode, 400);
  assert.equal(appendPagosLoteToSheet.mock.callCount(), 0);
  assert.equal(appendDeudaToSheet.mock.callCount(), 0);
});

const deudaItem = { Ultimo_Plan: 'PAGO DE DEUDA GIMNASIO', Tipo: 'DEUDA GIMNASIO', Monto: '15000', 'Método de Pago': 'Efectivo', DeudaID: '77', Cantidad: 1 };

test('cobrar deuda: guarda el pago y marca la deuda como pagada', async () => {
  getDeudasByIDs.mock.mockImplementationOnce(async () => [
    { ID: '77', DNI: '38123456', Tipo: 'El alumno le debe al gimnasio', Monto: '15000', Estado: 'No pagado' },
  ]);
  const res = await enviar({ ...base, items: [deudaItem] });
  assert.equal(res.statusCode, 201);
  assert.deepEqual(updateDeudaByID.mock.calls[0].arguments, ['77', { Estado: 'Pagado' }]);
  const [filas] = appendPagosLoteToSheet.mock.calls[0].arguments;
  assert.equal(filas[0].Tipo, 'DEUDA GIMNASIO');
  assert.ok(!('DeudaID' in filas[0]));
});

test('cobrar deuda: si ya estaba pagada o es de otro socio, no guarda nada', async () => {
  getDeudasByIDs.mock.mockImplementationOnce(async () => [
    { ID: '77', DNI: '38123456', Tipo: 'El alumno le debe al gimnasio', Monto: '15000', Estado: 'Pagado' },
  ]);
  assert.equal((await enviar({ ...base, items: [deudaItem] })).statusCode, 400);

  getDeudasByIDs.mock.mockImplementationOnce(async () => [
    { ID: '77', DNI: '99999999', Tipo: 'El alumno le debe al gimnasio', Monto: '15000', Estado: 'No pagado' },
  ]);
  assert.equal((await enviar({ ...base, items: [deudaItem] })).statusCode, 400);

  assert.equal(appendPagosLoteToSheet.mock.callCount(), 0);
  assert.equal(updateDeudaByID.mock.callCount(), 0);
});

test('si falla marcar la deuda, el pago queda guardado y vuelve un aviso', async () => {
  getDeudasByIDs.mock.mockImplementationOnce(async () => [
    { ID: '77', DNI: '38123456', Tipo: 'El alumno le debe al gimnasio', Monto: '15000', Estado: 'No pagado' },
  ]);
  updateDeudaByID.mock.mockImplementationOnce(async () => { throw new Error('timeout'); });
  const res = await enviar({ ...base, items: [deudaItem] });
  assert.equal(res.statusCode, 201);
  assert.equal(res.body.avisos.length, 1);
});

// ---- Plan pagado con dos métodos ----

const personalizado = { Ultimo_Plan: 'Pase libre', Tipo: 'GIMNASIO', Monto: '58000', 'Método de Pago': 'Efectivo', Clases_pagadas: 50, Cantidad: 1 };

test('dividir: guarda dos filas del plan, una por método, y suma coins una sola vez', async () => {
  const res = await enviar({
    ...base,
    items: [{ ...personalizado, Division: { Monto: 29000, 'Método de Pago': 'Tarjeta' } }],
  });
  assert.equal(res.statusCode, 201);

  const [filas] = appendPagosLoteToSheet.mock.calls[0].arguments;
  assert.deepEqual(
    filas.map((f) => [f.Ultimo_Plan, f.Tipo, f.Monto, f['Método de Pago']]),
    [
      ['Pase libre', 'GIMNASIO', '29000', 'Efectivo'],
      ['Pase libre', 'GIMNASIO', '29000', 'Tarjeta'],
    ]
  );

  const [, patch] = updateAlumnoByDNI.mock.calls[0].arguments;
  assert.equal(patch.gymcoins, 80); // 50 + 30 del plan, no 50 + 60
  assert.equal(patch.Plan, 'Pase libre');
  assert.equal(appendRegistroPuntoToSheet.mock.callCount(), 1);
});

test('dividir y quedar debiendo a la vez: el resto sale de la primera fila', async () => {
  await enviar({
    ...base,
    items: [{ ...personalizado, Division: { Monto: 20000, 'Método de Pago': 'Tarjeta' } }],
    Deuda: { Monto: 8000, Motivo: 'Saldo', Item: 0 },
  });
  const [filas] = appendPagosLoteToSheet.mock.calls[0].arguments;
  assert.deepEqual(filas.map((f) => [f.Monto, f['Método de Pago']]), [['30000', 'Efectivo'], ['20000', 'Tarjeta']]);
});

test('dividir: rechaza el mismo método, un producto o una parte igual al precio', async () => {
  const casos = [
    [{ ...personalizado, Division: { Monto: 29000, 'Método de Pago': 'Efectivo' } }],
    [{ ...barrita, Division: { Monto: 1000, 'Método de Pago': 'Tarjeta' } }],
    [{ ...personalizado, Division: { Monto: 58000, 'Método de Pago': 'Tarjeta' } }],
  ];
  for (const items of casos) {
    assert.equal((await enviar({ ...base, items })).statusCode, 400);
  }
  assert.equal(appendPagosLoteToSheet.mock.callCount(), 0);
});
