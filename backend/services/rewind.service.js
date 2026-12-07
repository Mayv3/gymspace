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
