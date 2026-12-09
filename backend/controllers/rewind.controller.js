// Rewind anual de los alumnos.
//
// El rewind de TODOS los alumnos se calcula de una sola vez con unas pocas consultas masivas
// (asistencias, inscripciones, puntos y pagos del año) y se guarda en la tabla `rewinds`, una fila
// por alumno. Cada pedido lee solo su fila (y queda en memoria), en vez de ~7 consultas por alumno.
import supabase from '../db/supabase.js';
import { calcularRewind, calcularTop, topParaAlumno } from '../services/rewind.service.js';

const PAGINA = 1000;
const PARALELO = 8;

// Trae todas las filas de una consulta: cuenta primero y pide las páginas en paralelo (de a PARALELO),
// porque PostgREST corta en 1000 filas por request.
async function traerTodo(tabla, select, filtrar = q => q, orden = 'id') {
  const { count, error: errCount } = await filtrar(
    supabase.from(tabla).select('*', { count: 'exact', head: true }),
  );
  if (errCount) throw errCount;
  const paginas = Math.ceil((count ?? 0) / PAGINA);
  const filas = [];
  for (let i = 0; i < paginas; i += PARALELO) {
    const lote = await Promise.all(
      Array.from({ length: Math.min(PARALELO, paginas - i) }, (_, k) => {
        const desde = (i + k) * PAGINA;
        return filtrar(supabase.from(tabla).select(select))
          .order(orden, { ascending: true })
          .range(desde, desde + PAGINA - 1);
      }),
    );
    for (const { data, error } of lote) {
      if (error) throw error;
      filas.push(...data);
    }
  }
  return filas;
}

const agrupar = (filas, clave) => {
  const m = new Map();
  for (const f of filas) {
    const k = f[clave] == null ? '' : String(f[clave]).trim();
    if (!k) continue;
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(f);
  }
  return m;
};

// Calcula el rewind de todos los alumnos del año. Devuelve Map dni → rewind.
export async function calcularTodos(anio, hoy = new Date()) {
  const desde = `${anio}-01-01`;
  const hasta = `${anio}-12-31`;
  const delAnio = (col) => q => q.gte(col, desde).lte(col, hasta);

  const [alumnos, asistencias, anteriores, inscripciones, clases, puntos, pagos] = await Promise.all([
    traerTodo('alumnos', 'dni,nombre,created_at', q => q.is('deleted_at', null)),
    traerTodo('asistencias', 'dni,fecha,hora', delAnio('fecha')),
    // Solo para "miembro desde": la primera asistencia histórica de cada uno (antes del año).
    traerTodo('asistencias', 'dni,fecha', q => q.lt('fecha', desde)),
    traerTodo('clases_inscripciones', 'alumno_dni,clase_id', delAnio('fecha_clase')),
    supabase.from('clases').select('id,nombre_clase'),
    traerTodo('registro_puntos', 'dni,puntos', delAnio('fecha')),
    traerTodo('pagos', 'socio_dni,fecha_de_pago,tipo,ultimo_plan', delAnio('fecha_de_pago')),
  ]);
  if (clases.error) throw clases.error;

  const asistenciasPorDni = agrupar(asistencias, 'dni');
  const inscripcionesPorDni = agrupar(inscripciones, 'alumno_dni');
  const puntosPorDni = agrupar(puntos, 'dni');
  const pagosPorDni = agrupar(pagos, 'socio_dni');
  const nombreClase = new Map((clases.data ?? []).map(c => [c.id, c.nombre_clase]));

  // Primera asistencia histórica: la más vieja antes del año, si no la primera del año.
  const primera = new Map();
  for (const { dni, fecha } of [...anteriores, ...asistencias]) {
    if (!dni || !fecha) continue;
    const d = String(dni).trim();
    const f = String(fecha).slice(0, 10);
    if (!primera.has(d) || f < primera.get(d)) primera.set(d, f);
  }

  // Ranking del gym: días con asistencia de cada alumno, en el año y por mes.
  const sesionesTotal = {};
  const sesionesPorMes = {};
  for (const [d, filas] of asistenciasPorDni) {
    const dias = new Set(filas.filter(f => f.fecha).map(f => String(f.fecha).slice(0, 10)));
    sesionesTotal[d] = dias.size;
    const meses = Array(12).fill(0);
    for (const f of dias) meses[Number(f.slice(5, 7)) - 1]++;
    sesionesPorMes[d] = meses;
  }

  const rewinds = new Map();
  for (const alumno of alumnos) {
    const dni = String(alumno.dni ?? '').trim();
    if (!dni) continue;
    rewinds.set(dni, calcularRewind({
      anio,
      dni,
      alumno,
      hoy,
      asistencias: asistenciasPorDni.get(dni) ?? [],
      primeraAsistencia: primera.get(dni) ?? null,
      sesionesPorAlumno: sesionesTotal,
      sesionesPorMesPorAlumno: sesionesPorMes,
      inscripciones: (inscripcionesPorDni.get(dni) ?? []).map(i => ({ nombre: nombreClase.get(i.clase_id) ?? null })),
      puntos: puntosPorDni.get(dni) ?? [],
      pagos: pagosPorDni.get(dni) ?? [],
    }));
  }
  return rewinds;
}

// ── Guardado en la base ───────────────────────────────────────────────────────────────────────
// Cada rewind se guarda en la tabla `rewinds` (db/rewinds.sql), una fila por alumno y año.
// Un pedido lee solo su fila, y encima hay una cache en memoria para no ir a la base cada vez.

const TABLA = 'rewinds';
const LOTE = 500;
const MEMORIA_MS = 30 * 60 * 1000; // cuánto vive cada rewind en memoria antes de releerlo de la base
const VIGENCIA_MS = 12 * 60 * 60 * 1000; // pasado esto se recalcula el año entero en segundo plano

const memoria = new Map(); // `${anio}|${dni}` → { datos, calculadoEn, en }
const generando = new Map(); // anio → promesa (una sola generación por año a la vez)
const anioGenerado = new Set(); // años que ya tienen filas en la tabla
const disponibles = new Map(); // anio → { dnis, en }: quiénes tienen rewind (al menos una sesión en el año)
const tops = new Map(); // `${anio}|${n}` → { top, en }
const clave = (anio, dni) => `${anio}|${dni}`;

// Calcula el rewind de todos y lo guarda (upsert por anio+dni: reemplaza solo el rewind anterior
// del mismo alumno y año). Si ya hay una generación en curso para ese año, devuelve esa.
export function generarRewinds(anio, calcular = calcularTodos) {
  if (generando.has(anio)) return generando.get(anio);
  const promesa = (async () => {
    const rewinds = await calcular(anio);
    const calculadoEn = new Date().toISOString();
    const filas = [...rewinds].map(([dni, datos]) => ({ anio, dni, datos, calculado_en: calculadoEn }));
    for (let i = 0; i < filas.length; i += LOTE) {
      const { error } = await supabase.from(TABLA).upsert(filas.slice(i, i + LOTE), { onConflict: 'anio,dni' });
      if (error) throw error;
    }
    const ahora = Date.now();
    for (const f of filas) memoria.set(clave(anio, f.dni), { datos: f.datos, calculadoEn: Date.parse(calculadoEn), en: ahora });
    disponibles.set(anio, { dnis: filas.filter(f => f.datos?.totalSesiones > 0).map(f => f.dni), en: ahora });
    for (const k of tops.keys()) if (k.startsWith(`${anio}|`)) tops.delete(k); // el top cambió
    anioGenerado.add(anio);
    console.log(`Rewind ${anio}: ${filas.length} alumnos guardados`);
    return filas.length;
  })().finally(() => generando.delete(anio));
  generando.set(anio, promesa);
  return promesa;
}

// Si el rewind guardado quedó viejo, se recalcula todo el año en segundo plano (el pedido actual
// se responde con lo que ya hay). Un año que ya terminó no cambia más una vez calculado después del cierre.
function revisarVigencia(anio, calculadoEn) {
  if (!calculadoEn || generando.has(anio)) return;
  const cerrado = calculadoEn > Date.UTC(anio + 1, 0, 2);
  if (cerrado || Date.now() - calculadoEn < VIGENCIA_MS) return;
  generarRewinds(anio).catch(err => console.error(`Error al regenerar rewind ${anio}:`, err));
}

async function hayFilasDelAnio(anio) {
  if (anioGenerado.has(anio)) return true;
  const { data, error } = await supabase.from(TABLA).select('dni').eq('anio', anio).limit(1);
  if (error) throw error;
  if (data?.length) anioGenerado.add(anio);
  return Boolean(data?.length);
}

// Rewind de un alumno: memoria → fila de la base → (si el año nunca se generó) generar y devolver.
// Devuelve null si el alumno no tiene rewind.
export async function obtenerRewind(dni, anio) {
  const k = clave(anio, dni);
  const m = memoria.get(k);
  if (m && Date.now() - m.en < MEMORIA_MS) {
    revisarVigencia(anio, m.calculadoEn);
    return m.datos;
  }

  const { data, error } = await supabase.from(TABLA).select('datos,calculado_en')
    .eq('anio', anio).eq('dni', dni).maybeSingle();
  if (error) throw error;
  if (data) {
    anioGenerado.add(anio);
    const calculadoEn = Date.parse(data.calculado_en);
    memoria.set(k, { datos: data.datos, calculadoEn, en: Date.now() });
    revisarVigencia(anio, calculadoEn);
    return data.datos;
  }

  if (!(await hayFilasDelAnio(anio))) {
    await generarRewinds(anio);
    return memoria.get(k)?.datos ?? null;
  }
  // No existe (DNI desconocido o alumno nuevo desde la última generación): también se recuerda,
  // para que pedirlo de nuevo no vaya a la base.
  memoria.set(k, { datos: null, calculadoEn: null, en: Date.now() });
  return null;
}

// DNIs de los alumnos que tienen rewind en el año (al menos una sesión). Una consulta liviana
// (solo la columna dni) y en memoria, para que la lista de alumnos muestre "Ver Rewind" solo a esos.
export async function dnisConRewind(anio) {
  const c = disponibles.get(anio);
  if (c && Date.now() - c.en < MEMORIA_MS) return c.dnis;
  if (!(await hayFilasDelAnio(anio))) {
    await generarRewinds(anio);
    return disponibles.get(anio).dnis;
  }
  const filas = await traerTodo(TABLA, 'dni', q => q.eq('anio', anio).gt('datos->totalSesiones', 0), 'dni');
  const dnis = filas.map(f => f.dni);
  disponibles.set(anio, { dnis, en: Date.now() });
  return dnis;
}

// Top de asistencias del año (gimnasio, clases y mixto) armado desde la tabla `rewinds`, así no
// recalcula nada: lee las filas ya guardadas. Queda en memoria y se descarta al regenerar el año.
export async function obtenerTop(anio, n = 10) {
  const k = clave(anio, n);
  const c = tops.get(k);
  if (c && Date.now() - c.en < MEMORIA_MS) return c.top;
  if (!(await hayFilasDelAnio(anio))) await generarRewinds(anio);
  const filas = await traerTodo(TABLA, 'dni,datos', q => q.eq('anio', anio), 'dni');
  const top = { anio, n, ...calcularTop(Object.fromEntries(filas.map(f => [f.dni, f.datos])), n) };
  tops.set(k, { top, en: Date.now() });
  return top;
}

export const limpiarCacheRewind = () => { memoria.clear(); disponibles.clear(); tops.clear(); generando.clear(); anioGenerado.clear(); };

const anioDe = (req) => Number(req.query.anio) || new Date().getFullYear();
const anioValido = (anio) => anio >= 2020 && anio <= 2100;

// GET /api/rewind/:dni?anio=2026
export const getRewind = async (req, res) => {
  const dni = String(req.params.dni || '').trim();
  const anio = anioDe(req);
  if (!dni) return res.status(400).json({ message: 'DNI es requerido' });
  if (!anioValido(anio)) return res.status(400).json({ message: 'Año inválido' });

  try {
    const rewind = await obtenerRewind(dni, anio);
    if (!rewind) return res.status(404).json({ message: 'Alumno no encontrado' });
    // Top 10 del año (nombre y apellido, sin DNIs): si falla, el rewind sale igual sin esa tarjeta.
    let topAnual = null;
    try { topAnual = topParaAlumno(await obtenerTop(anio, 10), dni, rewind); } catch (err) { console.error('Error al armar el top del rewind:', err); }
    // El navegador lo reutiliza un rato (banner + historias piden lo mismo).
    res.set('Cache-Control', 'private, max-age=600');
    return res.json({ ...rewind, topAnual });
  } catch (err) {
    console.error('Error al obtener rewind:', err);
    return res.status(500).json({ message: 'Error al calcular el rewind' });
  }
};

// GET /api/rewind?anio=2026 — todos los rewinds guardados del año ({ dni: rewind }).
export const getRewinds = async (req, res) => {
  const anio = anioDe(req);
  if (!anioValido(anio)) return res.status(400).json({ message: 'Año inválido' });
  try {
    if (!(await hayFilasDelAnio(anio))) await generarRewinds(anio);
    const filas = await traerTodo(TABLA, 'dni,datos', q => q.eq('anio', anio), 'dni');
    res.set('Cache-Control', 'private, max-age=600');
    return res.json(Object.fromEntries(filas.map(f => [f.dni, f.datos])));
  } catch (err) {
    console.error('Error al obtener rewinds:', err);
    return res.status(500).json({ message: 'Error al obtener los rewinds' });
  }
};

// GET /api/rewind/disponibles?anio=2026 — { anio, dnis }: alumnos que tienen rewind.
export const getRewindsDisponibles = async (req, res) => {
  const anio = anioDe(req);
  if (!anioValido(anio)) return res.status(400).json({ message: 'Año inválido' });
  try {
    const dnis = await dnisConRewind(anio);
    res.set('Cache-Control', 'private, max-age=600');
    return res.json({ anio, dnis });
  } catch (err) {
    console.error('Error al obtener rewinds disponibles:', err);
    return res.status(500).json({ message: 'Error al obtener los rewinds' });
  }
};

// POST /api/rewind/generar?anio=2026 — recalcula y guarda el rewind de todos los alumnos del año.
export const postGenerarRewinds = async (req, res) => {
  const anio = anioDe(req);
  if (!anioValido(anio)) return res.status(400).json({ message: 'Año inválido' });
  try {
    const alumnos = await generarRewinds(anio);
    return res.json({ anio, alumnos });
  } catch (err) {
    console.error('Error al generar rewinds:', err);
    return res.status(500).json({ message: 'Error al generar los rewinds' });
  }
};

// GET /api/rewind/top?anio=2026&n=10 — quiénes más vinieron en el año:
// { anio, n, gimnasio, clases, mixto }, cada item { dni, nombre, cantidad, puesto } (mixto suma `origen`).
export const getRewindTop = async (req, res) => {
  const anio = anioDe(req);
  if (!anioValido(anio)) return res.status(400).json({ message: 'Año inválido' });
  const n = Math.min(50, Math.max(1, Math.trunc(Number(req.query.n)) || 10));
  try {
    const top = await obtenerTop(anio, n);
    res.set('Cache-Control', 'private, max-age=600');
    return res.json(top);
  } catch (err) {
    console.error('Error al obtener el top del rewind:', err);
    return res.status(500).json({ message: 'Error al obtener el top' });
  }
};
