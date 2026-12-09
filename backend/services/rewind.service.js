// Rewind anual del alumno: cálculos puros sobre los datos del año (sin acceso a la base),
// para poder testearlos sin Supabase. El controller junta los datos y llama a calcularRewind.

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

// Franjas según la hora de entrada (hora local del gimnasio, como se guarda en asistencias.hora).
export const FRANJAS = [
  { id: 'madrugador', nombre: 'Madrugador', emoji: '🌅', desde: 0, hasta: 10, frase: 'Arrancás el día antes que nadie' },
  { id: 'mediodia', nombre: 'Mediodía', emoji: '☀️', desde: 10, hasta: 14, frase: 'Le hacés un lugar al gym en el medio del día' },
  { id: 'tarde', nombre: 'De la tarde', emoji: '🌇', desde: 14, hasta: 19, frase: 'Cerrás la jornada entrenando' },
  { id: 'nocturno', nombre: 'Nocturno', emoji: '🌙', desde: 19, hasta: 24, frase: 'Cuando todos descansan, vos entrenás' },
];

const franjaDeHora = (h) => FRANJAS.find(f => h >= f.desde && h < f.hasta) ?? FRANJAS[0];

// 'YYYY-MM-DD' → días desde epoch (UTC), sin depender de la zona horaria del servidor.
const diaNumero = (fecha) => {
  const [y, m, d] = fecha.slice(0, 10).split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
};
// Día de la semana (0 = domingo) y número de semana con lunes como inicio.
const diaSemana = (n) => (n + 4) % 7; // 1970-01-01 fue jueves
const semanaNumero = (n) => Math.floor((n + 3) / 7); // semanas que empiezan en lunes

const maxEntry = (obj) => {
  let mejor = null;
  for (const [k, v] of Object.entries(obj)) if (!mejor || v > mejor[1]) mejor = [k, v];
  return mejor;
};

export function calcularRachaSemanas(fechas) {
  const semanas = [...new Set(fechas.map(f => semanaNumero(diaNumero(f))))].sort((a, b) => a - b);
  let mejor = 0, actual = 0, prev = null;
  for (const s of semanas) {
    actual = prev !== null && s === prev + 1 ? actual + 1 : 1;
    mejor = Math.max(mejor, actual);
    prev = s;
  }
  return mejor;
}

export function calcularRachaDias(fechas) {
  const dias = [...new Set(fechas.map(diaNumero))].sort((a, b) => a - b);
  let mejor = 0, actual = 0, prev = null;
  for (const d of dias) {
    actual = prev !== null && d === prev + 1 ? actual + 1 : 1;
    mejor = Math.max(mejor, actual);
    prev = d;
  }
  return mejor;
}

/**
 * @param {object} p
 * @param {number} p.anio
 * @param {{nombre:string, created_at?:string}} p.alumno
 * @param {{fecha:string, hora?:string}[]} p.asistencias   asistencias del alumno en el año
 * @param {string|null} p.primeraAsistencia               fecha de la primera asistencia histórica
 * @param {Record<string, number>} p.sesionesPorAlumno     sesiones del año de todos los alumnos (dni → cantidad)
 * @param {Record<string, number[]>} [p.sesionesPorMesPorAlumno] sesiones de cada mes de todos los alumnos (dni → [12])
 * @param {Date} [p.hoy]                                  para saber qué meses ya terminaron
 * @param {{nombre:string}[]} p.inscripciones             clases a las que se anotó en el año (ya con nombre)
 * @param {{puntos:number}[]} p.puntos                    movimientos de gymcoins del año
 * @param {{fecha_de_pago:string, tipo?:string, ultimo_plan?:string}[]} p.pagos
 * @param {string} p.dni
 */
export function calcularRewind({ anio, dni, alumno, asistencias, primeraAsistencia, sesionesPorAlumno, sesionesPorMesPorAlumno = {}, hoy = new Date(), inscripciones, puntos, pagos }) {
  // Una sola sesión por día: si el kiosco registró dos veces el mismo día cuenta una.
  const porDia = new Map();
  for (const a of asistencias) {
    if (!a.fecha) continue;
    const f = a.fecha.slice(0, 10);
    if (!porDia.has(f)) porDia.set(f, a.hora ?? null);
  }
  const fechas = [...porDia.keys()].sort();
  const total = fechas.length;

  const porMes = Array(12).fill(0);
  const porDiaSemana = Array(7).fill(0);
  const porHora = {};
  const porFranja = Object.fromEntries(FRANJAS.map(f => [f.id, 0]));
  for (const f of fechas) {
    porMes[Number(f.slice(5, 7)) - 1]++;
    porDiaSemana[diaSemana(diaNumero(f))]++;
    const hora = porDia.get(f);
    if (hora) {
      const h = Number(hora.slice(0, 2));
      if (!Number.isNaN(h)) {
        porHora[h] = (porHora[h] || 0) + 1;
        porFranja[franjaDeHora(h).id]++;
      }
    }
  }

  const mesIdx = porMes.indexOf(Math.max(...porMes));
  const diaIdx = porDiaSemana.indexOf(Math.max(...porDiaSemana));
  const horaTop = maxEntry(porHora);
  const franjaTop = maxEntry(porFranja);
  const franja = franjaTop && franjaTop[1] > 0 ? FRANJAS.find(f => f.id === franjaTop[0]) : null;

  // Comparación con el resto: alumnos con al menos una sesión en el año.
  const otros = Object.entries(sesionesPorAlumno).filter(([, n]) => n > 0);
  const totalAlumnos = otros.length;
  const superados = otros.filter(([d, n]) => String(d) !== String(dni) && n < total).length;
  const puesto = otros.filter(([d, n]) => String(d) !== String(dni) && n > total).length + 1;
  const percentil = totalAlumnos > 1 ? Math.round((superados / (totalAlumnos - 1)) * 100) : 100;
  const totalGym = otros.reduce((s, [, n]) => s + n, 0);
  // Promedio del resto (sin contarse a sí mismo) y cuánto más (o menos) entrenó, en %.
  const resto = otros.filter(([d]) => String(d) !== String(dni));
  const promedioResto = resto.length ? resto.reduce((s, [, n]) => s + n, 0) / resto.length : 0;
  const vsPromedio = promedioResto > 0 ? Math.round((total / promedioResto - 1) * 100) : null;

  // Meses en los que quedó en el top 10 de alumnos por asistencias (empates comparten puesto).
  // El mes en curso no cuenta hasta que termine: con pocos días el ranking no dice nada.
  const mesesCerrados = anio < hoy.getFullYear() ? 12 : anio > hoy.getFullYear() ? 0 : hoy.getMonth();
  const mesesTop10 = [];
  for (let m = 0; m < mesesCerrados; m++) {
    const propias = porMes[m];
    if (!propias) continue;
    let arriba = 0;
    for (const [d, meses] of Object.entries(sesionesPorMesPorAlumno)) {
      if (String(d) !== String(dni) && (meses?.[m] ?? 0) > propias) arriba++;
    }
    if (arriba < 10) mesesTop10.push({ mes: m, nombre: MESES[m], puesto: arriba + 1 });
  }

  // Clases (El Club): ranking por nombre de clase. Las inscripciones a clases que ya no existen
  // (sin nombre) suman al total pero no entran al ranking.
  const clasesConteo = {};
  for (const i of inscripciones) {
    if (!i.nombre) continue;
    clasesConteo[i.nombre] = (clasesConteo[i.nombre] || 0) + 1;
  }
  const clases = Object.entries(clasesConteo)
    .map(([nombre, veces]) => ({ nombre, veces }))
    .sort((a, b) => b.veces - a.veces);

  const gymcoins = puntos.reduce((s, p) => s + (Number(p.puntos) > 0 ? Number(p.puntos) : 0), 0);

  // Planes del año en orden, sin repetir consecutivos (solo planes de gimnasio/clases, no productos).
  const planes = [];
  for (const p of [...pagos].sort((a, b) => String(a.fecha_de_pago).localeCompare(String(b.fecha_de_pago)))) {
    const tipo = String(p.tipo || '').toUpperCase();
    if (tipo !== 'GIMNASIO' && tipo !== 'CLASE') continue;
    const plan = String(p.ultimo_plan || '').trim();
    if (plan && planes[planes.length - 1]?.toLowerCase() !== plan.toLowerCase()) planes.push(plan);
  }

  // Miembro desde: lo más antiguo entre el alta y la primera asistencia registrada.
  const candidatos = [alumno?.created_at, primeraAsistencia].filter(Boolean).map(f => String(f).slice(0, 10)).sort();
  const miembroDesde = candidatos[0] ?? null;

  // Promedio semanal desde la primera sesión del año hasta la última.
  const semanasActivas = total
    ? semanaNumero(diaNumero(fechas[total - 1])) - semanaNumero(diaNumero(fechas[0])) + 1
    : 0;

  return {
    anio,
    nombre: alumno?.nombre?.trim() ?? '',
    totalSesiones: total,
    primeraSesion: fechas[0] ?? null,
    ultimaSesion: fechas[total - 1] ?? null,
    horasAprox: total, // ~1 h por sesión
    promedioSemanal: semanasActivas ? Math.round((total / semanasActivas) * 10) / 10 : 0,
    porMes,
    mejorMes: total ? { mes: mesIdx, nombre: MESES[mesIdx], sesiones: porMes[mesIdx] } : null,
    porDiaSemana,
    diaFavorito: total ? { dia: diaIdx, nombre: DIAS[diaIdx], sesiones: porDiaSemana[diaIdx] } : null,
    horaFavorita: horaTop ? { hora: Number(horaTop[0]), sesiones: horaTop[1] } : null,
    franja: franja ? { ...franja, sesiones: porFranja[franja.id] } : null,
    porFranja,
    rachaSemanas: calcularRachaSemanas(fechas),
    rachaDias: calcularRachaDias(fechas),
    comparacion: {
      percentil, puesto, totalAlumnos, totalSesionesGym: totalGym,
      promedioGym: Math.round(promedioResto * 10) / 10,
      vsPromedio,
    },
    top10Mensual: { veces: mesesTop10.length, meses: mesesTop10 },
    clases: { total: inscripciones.length, top: clases.slice(0, 3) },
    gymcoins,
    planes,
    miembroDesde,
  };
}

// ── Top del año ───────────────────────────────────────────────────────────────────────────────
// Ranking de alumnos por una cantidad (sesiones de gimnasio o clases). Ranking de competencia:
// los empates comparten puesto y el siguiente salta (1, 2, 2, 4). Entran todos los que quedan
// dentro de los primeros `n` puestos, así que con empates en el corte la lista puede tener más de `n`.
function rankear(items, n) {
  const ordenados = items
    .filter(i => i.cantidad > 0)
    .sort((a, b) => b.cantidad - a.cantidad || a.nombre.localeCompare(b.nombre, 'es'));
  const top = [];
  for (let i = 0; i < ordenados.length; i++) {
    const puesto = i > 0 && ordenados[i].cantidad === ordenados[i - 1].cantidad ? top[i - 1].puesto : i + 1;
    if (puesto > n) break;
    top.push({ ...ordenados[i], puesto });
  }
  return top;
}

// Top mixto: mitad de cada ranking, alternando (gym, clases, gym, ...). Si alguien ya entró por
// un lado, se toma el siguiente de esa lista. Si una lista se queda sin gente, completa la otra.
function mezclar(gimnasio, clases, n) {
  const elegidos = [];
  const usados = new Set();
  const listas = [gimnasio.map(i => ({ ...i, origen: 'gimnasio' })), clases.map(i => ({ ...i, origen: 'clases' }))];
  const pos = [0, 0];
  const cuota = [Math.ceil(n / 2), Math.floor(n / 2)];
  const tomar = (k) => {
    while (pos[k] < listas[k].length) {
      const item = listas[k][pos[k]++];
      if (!usados.has(item.dni)) { usados.add(item.dni); elegidos.push(item); return true; }
    }
    return false;
  };
  const agotada = [false, false];
  for (let turno = 0; elegidos.length < n && !(agotada[0] && agotada[1]); turno++) {
    const k = turno % 2;
    if (agotada[k] || cuota[k] === 0) continue;
    if (tomar(k)) cuota[k]--;
    else { agotada[k] = true; cuota[1 - k] += cuota[k]; cuota[k] = 0; } // le pasa sus lugares a la otra
    if (cuota[0] === 0 && cuota[1] === 0) break;
  }
  return elegidos;
}

/**
 * Top de asistencias del año a partir de los rewinds ya calculados.
 * @param {Record<string, any>} rewinds  dni → rewind (como los guarda la tabla `rewinds`)
 * @param {number} n                     cuántos puestos (10 por defecto)
 * @returns {{ gimnasio: object[], clases: object[], mixto: object[] }}
 *   gimnasio: días con asistencia al gym; clases: inscripciones a clases de El Club;
 *   mixto: mitad y mitad, sin repetir personas.
 */
export function calcularTop(rewinds, n = 10) {
  const filas = Object.entries(rewinds ?? {})
    .filter(([, r]) => r)
    .map(([dni, r]) => ({ dni: String(dni), nombre: String(r.nombre ?? '').trim(), sesiones: r.totalSesiones ?? 0, clases: r.clases?.total ?? 0 }));
  const gimnasio = rankear(filas.map(f => ({ dni: f.dni, nombre: f.nombre, cantidad: f.sesiones })), n);
  const clases = rankear(filas.map(f => ({ dni: f.dni, nombre: f.nombre, cantidad: f.clases })), n);
  return { gimnasio, clases, mixto: mezclar(gimnasio, clases, n) };
}

// 'juan carlos PEREZ' → 'Juan Carlos Perez': el nombre completo, con mayúscula inicial en cada palabra.
// El top que ven los alumnos lleva nombre y apellido, pero nunca los DNIs de los demás.
export function nombreTop(nombre) {
  return String(nombre ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean)
    .map(p => p[0].toUpperCase() + p.slice(1)).join(' ');
}

/**
 * Top del año para mostrarle a un alumno en su Rewind: el ranking de su actividad principal
 * (clases si fue más a clases que al gimnasio), con nombre y apellido y sin DNIs. `vos` marca su fila.
 * @returns {{ tipo: 'gimnasio'|'clases', items: {nombre:string, cantidad:number, puesto:number, vos:boolean}[] } | null}
 */
export function topParaAlumno(top, dni, rewind) {
  if (!top || !rewind) return null;
  const tipo = (rewind.clases?.total ?? 0) > (rewind.totalSesiones ?? 0) ? 'clases' : 'gimnasio';
  const lista = top[tipo] ?? [];
  if (!lista.length) return null;
  return {
    tipo,
    items: lista.map(i => ({ nombre: nombreTop(i.nombre), cantidad: i.cantidad, puesto: i.puesto, vos: String(i.dni) === String(dni) })),
  };
}
