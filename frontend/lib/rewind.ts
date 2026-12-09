// Rewind anual del alumno: tipos de la respuesta de GET /api/rewind/:dni y textos de cada tarjeta.

export type Rewind = {
  anio: number
  nombre: string
  totalSesiones: number
  primeraSesion: string | null
  ultimaSesion: string | null
  horasAprox: number
  promedioSemanal: number
  porMes: number[]
  mejorMes: { mes: number; nombre: string; sesiones: number } | null
  porDiaSemana: number[]
  diaFavorito: { dia: number; nombre: string; sesiones: number } | null
  horaFavorita: { hora: number; sesiones: number } | null
  franja: { id: string; nombre: string; emoji: string; frase: string; sesiones: number } | null
  porFranja: Record<string, number>
  rachaSemanas: number
  rachaDias: number
  comparacion: {
    percentil: number; puesto: number; totalAlumnos: number; totalSesionesGym: number
    promedioGym?: number
    vsPromedio?: number | null // % más (o menos) que el promedio del resto
  }
  top10Mensual?: { veces: number; meses: { mes: number; nombre: string; puesto: number }[] }
  clases: { total: number; top: { nombre: string; veces: number }[] }
  gymcoins: number
  planes: string[]
  miembroDesde: string | null
  // Top 10 del año de su actividad principal (nombre y apellido, sin DNIs). Lo agrega GET /api/rewind/:dni.
  topAnual?: { tipo: 'gimnasio' | 'clases'; items: { nombre: string; cantidad: number; puesto: number; vos: boolean }[] } | null
}

export type SlideId =
  | 'intro' | 'sesiones' | 'meses' | 'racha' | 'horario' | 'dia'
  | 'comparacion' | 'top' | 'clases' | 'gymcoins' | 'trayectoria' | 'resumen' | 'vacio'

// Qué tarjetas mostrar según los datos: las que no tienen nada que contar se saltean.
export function slidesDe(r: Rewind): SlideId[] {
  if (r.totalSesiones === 0) return ['intro', 'vacio']
  const s: SlideId[] = ['intro', 'sesiones', 'meses']
  if (r.rachaSemanas >= 2) s.push('racha')
  if (r.franja) s.push('horario')
  if (r.diaFavorito) s.push('dia')
  if (r.comparacion.totalAlumnos > 1) s.push('comparacion')
  if (r.topAnual?.items.length) s.push('top')
  if (r.clases.top.length > 0) s.push('clases')
  if (r.gymcoins > 0) s.push('gymcoins')
  if (r.miembroDesde || r.planes.length > 0) s.push('trayectoria')
  s.push('resumen')
  return s
}

export const primerNombre = (nombre: string) => {
  const n = (nombre || '').trim().split(/\s+/)[0] || ''
  return n ? n[0].toUpperCase() + n.slice(1).toLowerCase() : ''
}

export const formatNumero = (n: number) => n.toLocaleString('es-AR')

const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
export const mesCorto = (i: number) => MESES_CORTOS[i] ?? ''

// '2025-07-15' → 'julio de 2025'
export function fechaMesAnio(fecha: string | null) {
  if (!fecha) return ''
  const [y, m] = fecha.split('-').map(Number)
  const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
  return `${meses[m - 1]} de ${y}`
}

// '2026-01-12' → '12 de enero'
export function fechaDiaMes(fecha: string | null) {
  if (!fecha) return ''
  const [, m, d] = fecha.split('-').map(Number)
  const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
  return `${d} de ${meses[m - 1]}`
}

// Meses (redondeados hacia abajo) entre la fecha de alta y hoy.
export function mesesDesde(fecha: string | null, hoy = new Date()) {
  if (!fecha) return 0
  const [y, m, d] = fecha.split('-').map(Number)
  let meses = (hoy.getFullYear() - y) * 12 + (hoy.getMonth() + 1 - m)
  if (hoy.getDate() < d) meses--
  return Math.max(0, meses)
}

export function textoAntiguedad(fecha: string | null, hoy = new Date()) {
  const meses = mesesDesde(fecha, hoy)
  if (meses < 1) return 'Recién llegaste'
  if (meses < 12) return `${meses} ${meses === 1 ? 'mes' : 'meses'} con nosotros`
  const anios = Math.floor(meses / 12)
  return `${anios} ${anios === 1 ? 'año' : 'años'} con nosotros`
}

// Frase para la tarjeta de comparación según el percentil.
export function fraseComparacion(percentil: number) {
  if (percentil >= 95) return 'Sos de los que más vinieron en todo el gym'
  if (percentil >= 80) return 'Estás en la elite de Gymspace'
  if (percentil >= 50) return 'Más constante que la mayoría'
  if (percentil >= 25) return 'Cada sesión cuenta, y vos las sumaste'
  return 'El 2027 es tuyo para romperla'
}

export function fraseSesiones(total: number) {
  if (total >= 150) return 'Una máquina. Literal.'
  if (total >= 100) return 'Tres cifras de puro esfuerzo'
  if (total >= 50) return 'Le pusiste ganas todo el año'
  if (total >= 20) return 'Cada vez que viniste, sumaste'
  return 'Todo gran camino empieza así'
}

export const horaTexto = (h: number) => `${String(h).padStart(2, '0')}:00`

// Franja horaria de una hora de entrada (mismos cortes que el backend).
export function franjaDeHora(h: number) {
  if (h < 10) return 'Madrugador'
  if (h < 14) return 'Mediodía'
  if (h < 19) return 'De la tarde'
  return 'Nocturno'
}

// Frase de comparación con el resto para la imagen final: contra el promedio si lo supera,
// si no, el percentil (que siempre suena a logro).
export function comparacionCorta(r: Rewind): { titulo: string; valor: string } {
  const vs = r.comparacion.vsPromedio
  if (vs != null && vs > 0) return { titulo: 'Vs. el promedio del gym', valor: `+${formatNumero(vs)}%` }
  return { titulo: 'Entrenaste más que el', valor: `${r.comparacion.percentil}% del gym` }
}

// '5 veces' / '1 vez' en el top 10 del mes.
export const textoTop10 = (veces: number) => `${veces} ${veces === 1 ? 'vez' : 'veces'}`

// Visible para los alumnos desde NEXT_PUBLIC_REWIND_DESDE (YYYY-MM-DD). Sin la variable, siempre visible.
export function rewindHabilitado(desde: string | undefined, hoy = new Date()) {
  if (!desde) return true
  const [y, m, d] = desde.split('-').map(Number)
  if (!y || !m || !d) return true
  return hoy >= new Date(y, m - 1, d)
}

// Top del año (GET /api/rewind/top): quiénes más vinieron al gimnasio y a clases.
export type ItemTop = { dni: string; nombre: string; cantidad: number; puesto: number; origen?: 'gimnasio' | 'clases' }
export type RewindTop = { anio: number; n: number; gimnasio: ItemTop[]; clases: ItemTop[]; mixto: ItemTop[] }

// 'ana PEREZ' → 'Ana Perez'
export const nombrePropio = (nombre: string) =>
  (nombre || '').trim().toLowerCase().split(/\s+/).filter(Boolean).map(p => p[0].toUpperCase() + p.slice(1)).join(' ')
