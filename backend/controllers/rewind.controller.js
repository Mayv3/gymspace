// GET /api/rewind/:dni?anio=2026 — resumen del año del alumno. Solo lectura.
import supabase from '../db/supabase.js';
import { calcularRewind } from '../services/rewind.service.js';

const PAGINA = 1000;
const CACHE_MS = 10 * 60 * 1000;
const PARALELO = 8;

// Trae todas las filas paginando (PostgREST corta en 1000 por request).
async function traerTodo(construir) {
  const filas = [];
  for (let desde = 0; ; desde += PAGINA) {
    const { data, error } = await construir().range(desde, desde + PAGINA - 1);
    if (error) throw error;
    filas.push(...data);
    if (data.length < PAGINA) return filas;
  }
}

// Sesiones del año de todos los alumnos (dni → días con asistencia). Son ~20k filas,
// así que se cachea unos minutos para no recalcularlo con cada alumno que abre su rewind.
const cacheRanking = new Map();
export async function sesionesPorAlumno(anio) {
  const cache = cacheRanking.get(anio);
  if (cache && Date.now() - cache.en < CACHE_MS) return cache.datos;

  // Son ~20k filas: se cuenta primero y se piden las páginas en paralelo (de a PARALELO por vez).
  const consulta = () => supabase
    .from('asistencias')
    .select('dni,fecha')
    .gte('fecha', `${anio}-01-01`)
    .lte('fecha', `${anio}-12-31`)
    .order('id', { ascending: true });
  const { count, error: errCount } = await supabase
    .from('asistencias')
    .select('id', { count: 'exact', head: true })
    .gte('fecha', `${anio}-01-01`)
    .lte('fecha', `${anio}-12-31`);
  if (errCount) throw errCount;
  const paginas = Math.ceil((count ?? 0) / PAGINA);
  const filas = [];
  for (let i = 0; i < paginas; i += PARALELO) {
    const lote = await Promise.all(
      Array.from({ length: Math.min(PARALELO, paginas - i) }, (_, k) => {
        const desde = (i + k) * PAGINA;
        return consulta().range(desde, desde + PAGINA - 1);
      }),
    );
    for (const { data, error } of lote) {
      if (error) throw error;
      filas.push(...data);
    }
  }

  const dias = {};
  for (const { dni, fecha } of filas) {
    if (!dni || !fecha) continue;
    (dias[dni] ??= new Set()).add(String(fecha).slice(0, 10));
  }
  const datos = Object.fromEntries(Object.entries(dias).map(([d, s]) => [d, s.size]));
  cacheRanking.set(anio, { en: Date.now(), datos });
  return datos;
}

export const getRewind = async (req, res) => {
  const dni = String(req.params.dni || '').trim();
  const anio = Number(req.query.anio) || new Date().getFullYear();
  if (!dni) return res.status(400).json({ message: 'DNI es requerido' });
  if (anio < 2020 || anio > 2100) return res.status(400).json({ message: 'Año inválido' });

  const desde = `${anio}-01-01`;
  const hasta = `${anio}-12-31`;

  try {
    const { data: alumno, error: errAlumno } = await supabase
      .from('alumnos')
      .select('dni,nombre,created_at')
      .eq('dni', dni)
      .is('deleted_at', null)
      .maybeSingle();
    if (errAlumno) throw errAlumno;
    if (!alumno) return res.status(404).json({ message: 'Alumno no encontrado' });

    const [asistencias, primera, ranking, inscripcionesRaw, clases, puntos, pagos] = await Promise.all([
      traerTodo(() => supabase.from('asistencias').select('fecha,hora')
        .eq('dni', dni).gte('fecha', desde).lte('fecha', hasta).order('fecha', { ascending: true })),
      supabase.from('asistencias').select('fecha').eq('dni', dni)
        .order('fecha', { ascending: true }).limit(1),
      sesionesPorAlumno(anio),
      traerTodo(() => supabase.from('clases_inscripciones').select('clase_id,fecha_clase')
        .eq('alumno_dni', dni).gte('fecha_clase', desde).lte('fecha_clase', hasta).order('id', { ascending: true })),
      supabase.from('clases').select('id,nombre_clase'),
      traerTodo(() => supabase.from('registro_puntos').select('puntos')
        .eq('dni', dni).gte('fecha', desde).lte('fecha', hasta).order('id', { ascending: true })),
      traerTodo(() => supabase.from('pagos').select('fecha_de_pago,tipo,ultimo_plan')
        .eq('socio_dni', dni).gte('fecha_de_pago', desde).lte('fecha_de_pago', hasta).order('id', { ascending: true })),
    ]);
    if (primera.error) throw primera.error;
    if (clases.error) throw clases.error;

    const nombreClase = new Map((clases.data ?? []).map(c => [c.id, c.nombre_clase]));
    const inscripciones = inscripcionesRaw.map(i => ({ nombre: nombreClase.get(i.clase_id) ?? null }));

    return res.json(calcularRewind({
      anio,
      dni,
      alumno,
      asistencias,
      primeraAsistencia: primera.data?.[0]?.fecha ?? null,
      sesionesPorAlumno: ranking,
      inscripciones,
      puntos,
      pagos,
    }));
  } catch (err) {
    console.error('Error al calcular rewind:', err);
    return res.status(500).json({ message: 'Error al calcular el rewind' });
  }
};
