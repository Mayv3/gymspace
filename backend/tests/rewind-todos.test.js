// Rewind de todos los alumnos de una vez (calcularTodos) y su cache (rewindsDelAnio).
// Supabase va simulado con tablas en memoria: no se lee la base real.
import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const tablas = {
  alumnos: [
    { id: 'a1', dni: '111', nombre: 'ana perez', created_at: '2025-03-10T00:00:00Z', deleted_at: null },
    { id: 'a2', dni: '222', nombre: 'beto', created_at: '2026-01-02T00:00:00Z', deleted_at: null },
    { id: 'a3', dni: '333', nombre: 'borrado', created_at: '2026-01-02T00:00:00Z', deleted_at: '2026-05-01' },
  ],
  asistencias: [
    { id: 1, dni: '111', fecha: '2024-11-20', hora: '08:00' }, // antes del año: cuenta para "miembro desde"
    { id: 2, dni: '111', fecha: '2026-01-05', hora: '08:10' },
    { id: 3, dni: '111', fecha: '2026-01-05', hora: '18:00' }, // mismo día: una sola sesión
    { id: 4, dni: '111', fecha: '2026-01-06', hora: '08:00' },
    { id: 5, dni: '222', fecha: '2026-02-01', hora: '20:00' },
  ],
  clases_inscripciones: [{ id: 1, alumno_dni: '222', clase_id: 7, fecha_clase: '2026-02-01' }],
  clases: [{ id: 7, nombre_clase: 'Funcional' }],
  registro_puntos: [{ id: 1, dni: '111', puntos: 30, fecha: '2026-01-05' }, { id: 2, dni: '111', puntos: -10, fecha: '2026-01-06' }],
  rewinds: [],
  pagos: [{ id: 1, socio_dni: '111', fecha_de_pago: '2026-01-01', tipo: 'GIMNASIO', ultimo_plan: 'Libre' }],
};

let consultas = 0;
let escrituras = 0;
// Query builder mínimo con lo que usa el controller: select (con count/head), filtros, order, range,
// limit, maybeSingle y upsert.
function desde(tabla) {
  const filtros = [];
  let head = false, conteo = false, rango = null, limite = null, unico = false, upsert = null;
  const q = {
    select(_cols, opts) { head = Boolean(opts?.head); conteo = opts?.count === 'exact'; return q; },
    eq(c, v) { filtros.push(f => f[c] === v); return q; },
    gte(c, v) { filtros.push(f => f[c] >= v); return q; },
    lte(c, v) { filtros.push(f => f[c] <= v); return q; },
    gt(c, v) { const [col, campo] = c.split('->'); filtros.push(f => (campo ? f[col]?.[campo] : f[col]) > v); return q; },
    lt(c, v) { filtros.push(f => f[c] < v); return q; },
    is(c, v) { filtros.push(f => f[c] === v); return q; },
    order() { return q; },
    range(a, b) { rango = [a, b]; return q; },
    limit(n) { limite = n; return q; },
    maybeSingle() { unico = true; return q; },
    upsert(filas) { upsert = filas; return q; },
    then(ok, mal) {
      consultas++;
      if (upsert) {
        escrituras++;
        for (const f of upsert) {
          const i = tablas[tabla].findIndex(x => x.anio === f.anio && x.dni === f.dni);
          if (i >= 0) tablas[tabla][i] = f; else tablas[tabla].push(f);
        }
        return Promise.resolve({ data: null, error: null }).then(ok, mal);
      }
      let filas = tablas[tabla].filter(f => filtros.every(fn => fn(f)));
      if (rango) filas = filas.slice(rango[0], rango[1] + 1);
      if (limite != null) filas = filas.slice(0, limite);
      const total = tablas[tabla].filter(f => filtros.every(fn => fn(f))).length;
      const data = head ? null : unico ? (filas[0] ?? null) : filas;
      return Promise.resolve({ data, error: null, count: conteo ? total : null }).then(ok, mal);
    },
  };
  return q;
}
mock.module('../db/supabase.js', { defaultExport: { from: desde } });

const { calcularTodos, generarRewinds, obtenerRewind, dnisConRewind, limpiarCacheRewind, getRewind, getRewindTop } = await import('../controllers/rewind.controller.js');

beforeEach(() => { consultas = 0; escrituras = 0; tablas.rewinds = []; limpiarCacheRewind(); });

test('calcula el rewind de todos los alumnos activos con consultas masivas', async () => {
  const r = await calcularTodos(2026, new Date(2027, 0, 2));
  assert.deepEqual([...r.keys()].sort(), ['111', '222']); // el borrado no entra
  const ana = r.get('111');
  assert.equal(ana.totalSesiones, 2);
  assert.equal(ana.miembroDesde, '2024-11-20');
  assert.equal(ana.gymcoins, 30);
  assert.deepEqual(ana.planes, ['Libre']);
  assert.equal(ana.comparacion.totalAlumnos, 2);
  assert.equal(ana.comparacion.puesto, 1);
  const beto = r.get('222');
  assert.deepEqual(beto.clases.top, [{ nombre: 'Funcional', veces: 1 }]);
  assert.equal(beto.comparacion.puesto, 2);
  // La cantidad de consultas no depende de cuántos alumnos haya.
  assert.ok(consultas <= 13, `hizo ${consultas} consultas`);
});

test('generar guarda una fila por alumno en la tabla rewinds', async () => {
  const n = await generarRewinds(2026);
  assert.equal(n, 2);
  assert.deepEqual(tablas.rewinds.map(f => f.dni).sort(), ['111', '222']);
  assert.equal(tablas.rewinds.find(f => f.dni === '111').datos.nombre, 'ana perez');
  // Regenerar reemplaza las filas, no las duplica.
  await generarRewinds(2026);
  assert.equal(tablas.rewinds.length, 2);
});

test('muchos pedidos juntos comparten una sola generación', async () => {
  const calcular = mock.fn(async () => new Map([['111', { totalSesiones: 1 }]]));
  await Promise.all([generarRewinds(2026, calcular), generarRewinds(2026, calcular), generarRewinds(2026, calcular)]);
  assert.equal(calcular.mock.callCount(), 1);
});

test('si el año nunca se generó, el primer pedido lo genera y lo guarda', async () => {
  const r = await obtenerRewind('111', 2026);
  assert.equal(r.nombre, 'ana perez');
  assert.equal(tablas.rewinds.length, 2);
});

test('lee el rewind guardado de la base y después sale de memoria', async () => {
  tablas.rewinds.push({ anio: 2026, dni: '111', datos: { nombre: 'guardado' }, calculado_en: new Date().toISOString() });
  assert.equal((await obtenerRewind('111', 2026)).nombre, 'guardado');
  assert.equal(escrituras, 0); // no recalculó: ya estaba en la base
  const antes = consultas;
  assert.equal((await obtenerRewind('111', 2026)).nombre, 'guardado');
  assert.equal(consultas, antes); // el segundo pedido no fue a la base
});

test('un rewind guardado viejo se sirve igual y se recalcula en segundo plano', async () => {
  const viejo = new Date(Date.now() - 13 * 60 * 60 * 1000).toISOString();
  tablas.rewinds.push({ anio: 2026, dni: '111', datos: { nombre: 'viejo' }, calculado_en: viejo });
  assert.equal((await obtenerRewind('111', 2026)).nombre, 'viejo');
  await new Promise(r => setTimeout(r, 20)); // que termine la generación en segundo plano
  assert.equal(tablas.rewinds.find(f => f.dni === '111').datos.nombre, 'ana perez');
});

test('GET /api/rewind/:dni: 200 desde la base y 404 (recordado) para un dni desconocido', async () => {
  await generarRewinds(2026);
  limpiarCacheRewind();
  escrituras = 0;
  const res = () => ({
    statusCode: 200, body: undefined, headers: {},
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
    set(k, v) { this.headers[k] = v; return this; },
  });
  const r1 = res();
  await getRewind({ params: { dni: '111' }, query: { anio: '2026' } }, r1);
  assert.equal(r1.statusCode, 200);
  assert.equal(r1.body.nombre, 'ana perez');
  assert.deepEqual(r1.body.topAnual.items.map(i => [i.nombre, i.vos]), [['Ana Perez', true], ['Beto', false]]);
  const r2 = res();
  await getRewind({ params: { dni: '999' }, query: { anio: '2026' } }, r2);
  assert.equal(r2.statusCode, 404);
  assert.equal(escrituras, 0); // no regeneró por un dni desconocido
  const antes = consultas;
  await getRewind({ params: { dni: '999' }, query: { anio: '2026' } }, res());
  assert.equal(consultas, antes);
});

test('disponibles: solo los alumnos con al menos una sesión en el año, desde la base', async () => {
  tablas.rewinds.push(
    { anio: 2026, dni: '111', datos: { totalSesiones: 3 }, calculado_en: new Date().toISOString() },
    { anio: 2026, dni: '222', datos: { totalSesiones: 0 }, calculado_en: new Date().toISOString() },
    { anio: 2025, dni: '333', datos: { totalSesiones: 9 }, calculado_en: new Date().toISOString() },
  );
  assert.deepEqual(await dnisConRewind(2026), ['111']);
  const antes = consultas;
  await dnisConRewind(2026);
  assert.equal(consultas, antes); // en memoria
});

test('disponibles: al generar el año queda armada la lista sin otra consulta', async () => {
  tablas.alumnos.push({ id: 'a4', dni: '444', nombre: 'sin sesiones', created_at: '2026-01-02T00:00:00Z', deleted_at: null });
  try {
    assert.deepEqual((await dnisConRewind(2026)).sort(), ['111', '222']); // 444 tiene fila pero no sesiones
    assert.ok(tablas.rewinds.some(f => f.dni === '444'));
  } finally {
    tablas.alumnos.pop();
  }
});

test('GET /api/rewind/top: arma el top desde la tabla rewinds y valida n', async () => {
  const res = () => ({
    statusCode: 200, body: undefined, headers: {},
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
    set(k, v) { this.headers[k] = v; return this; },
  });
  const r = res();
  await getRewindTop({ query: { anio: '2026' } }, r); // el año nunca se generó: lo genera primero
  assert.equal(r.statusCode, 200);
  assert.equal(r.body.n, 10);
  assert.deepEqual(r.body.gimnasio.map(i => [i.dni, i.cantidad, i.puesto]), [['111', 2, 1], ['222', 1, 2]]);
  assert.deepEqual(r.body.clases.map(i => [i.dni, i.cantidad]), [['222', 1]]);
  assert.ok(!r.body.gimnasio.some(i => i.dni === '333')); // borrado: no aparece
  const antes = consultas;
  await getRewindTop({ query: { anio: '2026' } }, res());
  assert.equal(consultas, antes); // segunda vez, de memoria
  const r2 = res();
  await getRewindTop({ query: { anio: '2026', n: '1' } }, r2);
  assert.deepEqual(r2.body.gimnasio.map(i => i.dni), ['111']);
  const r3 = res();
  await getRewindTop({ query: { anio: '1999' } }, r3);
  assert.equal(r3.statusCode, 400);
});
