// Imagen del Rewind en versión "La repetición" (1080x1920): placa de estadísticas finales de transmisión.
import { Rewind, formatNumero, primerNombre, fechaMesAnio, horaTexto, mesCorto, comparacionCorta, textoTop10, franjaDeHora } from "@/lib/rewind"
import { compartirBlob } from "./compartir"

const W = 1080
const H = 1920
const M = 80
const NARANJA = "#ff6a00"
const FONDO = "#0d0d0f"
const BLOQUE = "#1c1c1f"
const DORADO = "#f2c14e"
const QUICKSAND = `Quicksand, "Segoe UI", system-ui, sans-serif`

function cargarImagen(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}

function ajustado(ctx: CanvasRenderingContext2D, texto: string, x: number, y: number, ancho: number, maxPx: number, fuente: (px: number) => string) {
  let px = maxPx
  ctx.font = fuente(px)
  while (ctx.measureText(texto).width > ancho && px > 20) { px -= 4; ctx.font = fuente(px) }
  ctx.fillText(texto, x, y)
}

// Ícono de Instagram (cuadrado redondeado + lente + flash) dibujado a mano, sin assets externos.
function iconoInstagram(ctx: CanvasRenderingContext2D, x: number, y: number, lado: number, color: string) {
  const r = lado * 0.28
  ctx.save()
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = lado * 0.09
  ctx.beginPath()
  ctx.roundRect(x, y, lado, lado, r)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(x + lado / 2, y + lado / 2, lado * 0.22, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(x + lado * 0.76, y + lado * 0.24, lado * 0.06, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

export const INSTAGRAM = "@gymspace.elclub"
export const DORADO_REWIND = DORADO

// Filas de la tabla final: [título, detalle, valor]. Las usan la imagen y la última historia.
export function filasEstadisticas(r: Rewind): [string, string, string][] {
  const comp = comparacionCorta(r)
  const top10 = r.top10Mensual?.veces ?? 0
  const filas: [string, string, string][] = [
    ["Mes con más asistencia", r.mejorMes ? `${r.mejorMes.sesiones} entrenamientos` : "", r.mejorMes?.nombre ?? "—"],
    [
      "Horario de entrenamiento",
      r.horaFavorita ? franjaDeHora(r.horaFavorita.hora) : "",
      r.horaFavorita ? `${horaTexto(r.horaFavorita.hora)} HS` : (r.franja?.nombre ?? "—"),
    ],
    [
      comp.titulo,
      comp.valor.startsWith("+") && r.comparacion.promedioGym ? `Promedio: ${formatNumero(Math.round(r.comparacion.promedioGym))} entrenamientos` : "",
      comp.valor,
    ],
  ]
  if (top10 > 0) {
    filas.push(["Top 10 del mes", (r.top10Mensual?.meses ?? []).map(m => mesCorto(m.mes)).join(" · "), textoTop10(top10)])
  }
  return filas
}

export async function generarImagenRewindRepeticion(r: Rewind, familiaCondensada?: string): Promise<Blob> {
  const fam = familiaCondensada ? `${familiaCondensada}, ` : ""
  const cond = (px: number, peso = 800) => `${peso} ${px}px ${fam}"Arial Narrow", sans-serif`
  const texto = (px: number, peso = 600) => `${peso} ${px}px ${QUICKSAND}`
  if (typeof document !== "undefined" && document.fonts) {
    await Promise.allSettled([document.fonts.load(cond(100)), document.fonts.load(cond(60, 700)), document.fonts.load(texto(40)), document.fonts.load(texto(40, 700)), document.fonts.ready])
  }
  const logo = await cargarImagen("/Gymspace-logo-png.png").catch(() => null)

  const canvas = document.createElement("canvas")
  canvas.width = W; canvas.height = H
  const ctx = canvas.getContext("2d")!

  ctx.fillStyle = FONDO
  ctx.fillRect(0, 0, W, H)
  const glow = ctx.createRadialGradient(0, H, 0, 0, H, 1100)
  glow.addColorStop(0, "rgba(255,106,0,0.2)")
  glow.addColorStop(1, "rgba(255,106,0,0)")
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = "rgba(255,255,255,0.025)"
  for (let y = 0; y < H; y += 6) ctx.fillRect(0, y, W, 2)

  // Marcador
  // Barra oscura a todo el ancho con "GYMSPACE REWIND 26" centrado.
  const by = 90, bh = 110
  ctx.fillStyle = BLOQUE
  ctx.fillRect(M, by, W - M * 2, bh)
  const anio2 = String(r.anio).slice(-2)
  // Achica el rótulo si la fuente es más ancha (p. ej. si no cargó la condensada).
  let pxRotulo = 64
  ctx.font = cond(pxRotulo, 700)
  while (ctx.measureText(`GYMSPACE REWIND ${anio2}`).width > W - M * 2 - 56 && pxRotulo > 30) ctx.font = cond(pxRotulo -= 2, 700)
  const anchoPrefijo = ctx.measureText("GYMSPACE REWIND ").width
  const xRotulo = (W - (anchoPrefijo + ctx.measureText(anio2).width)) / 2
  ctx.fillStyle = "#fff"
  ctx.fillText("GYMSPACE REWIND", xRotulo, by + bh / 2 + pxRotulo * 0.36)
  ctx.fillStyle = NARANJA
  ctx.fillText(anio2, xRotulo + anchoPrefijo, by + bh / 2 + pxRotulo * 0.36)

  // Zócalo con el nombre
  const zy = by + bh // pegado a la barra de "GYMSPACE REWIND"
  ctx.fillStyle = NARANJA
  ctx.fillRect(M, zy, W - M * 2, 130)
  ctx.fillStyle = "#000"
  const nombre = (r.nombre.trim() || primerNombre(r.nombre) || "Tu año").toUpperCase()
  ctx.textAlign = "center"
  ajustado(ctx, nombre, W / 2, zy + 95, W - M * 2 - 60, 92, px => cond(px))
  ctx.textAlign = "left"
  ctx.fillStyle = BLOQUE
  ctx.fillRect(M, zy + 130, W - M * 2, 86)
  ctx.fillStyle = "#fff"
  ctx.font = texto(36)
  ctx.textAlign = "center"
  ajustado(ctx, r.miembroDesde ? `Socio de Gymspace desde ${fechaMesAnio(r.miembroDesde)}` : "Socio de Gymspace", W / 2, zy + 186, W - M * 2 - 60, 36, px => texto(px))
  ctx.textAlign = "left"

  // Rótulo + total, centrados en el espacio libre entre el subtítulo y la tabla.
  const tablaY = 960
  const libreArriba = zy + 216
  const total = formatNumero(r.totalSesiones)
  ctx.font = cond(62, 700)
  const altoRotulo = ctx.measureText("ENTRENAMIENTOS").actualBoundingBoxAscent
  let pxTotal = 320
  ctx.font = cond(pxTotal)
  while (ctx.measureText(total).width > W - M * 2 && pxTotal > 20) ctx.font = cond(pxTotal -= 4)
  const altoTotal = ctx.measureText(total).actualBoundingBoxAscent
  const separacion = 44
  const arriba = libreArriba + (tablaY - libreArriba - (altoRotulo + separacion + altoTotal)) / 2
  ctx.textAlign = "center"
  ctx.fillStyle = DORADO
  ctx.font = cond(62, 700)
  ctx.fillText("ENTRENAMIENTOS", W / 2, arriba + altoRotulo)
  ctx.fillStyle = "#fff"
  ctx.font = cond(pxTotal)
  ctx.fillText(total, W / 2, arriba + altoRotulo + separacion + altoTotal)
  ctx.textAlign = "left"

  // Tabla de estadísticas
  const filas = filasEstadisticas(r)
  const alto = 124
  let y = tablaY
  filas.forEach(([t, d, v], i) => {
    if (i % 2 === 0) { ctx.fillStyle = "rgba(255,255,255,0.05)"; ctx.fillRect(M, y, W - M * 2, alto) }
    ctx.fillStyle = "#fff"
    ctx.font = cond(64, 700)
    ctx.textAlign = "right"
    ctx.fillText(v.toUpperCase(), W - M - 28, y + (alto + 46) / 2)
    const anchoValor = ctx.measureText(v.toUpperCase()).width
    ctx.textAlign = "left"
    const anchoTexto = W - M * 2 - 56 - anchoValor - 24
    ctx.fillStyle = "rgba(255,255,255,0.85)"
    ajustado(ctx, t, M + 28, d ? y + 54 : y + 74, anchoTexto, 36, px => texto(px, 700))
    if (d) {
      ctx.fillStyle = "rgba(255,255,255,0.55)"
      ajustado(ctx, d, M + 28, y + 98, anchoTexto, 30, px => texto(px))
    }
    y += alto
  })

  // Pie: pesa con el rayo centrada entre la tabla y la franja de Instagram.
  const iy = 1680, ih = 150
  if (logo) {
    const altoPesa = Math.min(200, iy - y - 48)
    const anchoPesa = (logo.width / logo.height) * altoPesa
    ctx.drawImage(logo, (W - anchoPesa) / 2, y + (iy - y - altoPesa) / 2, anchoPesa, altoPesa)
  }
  // Instagram en una franja naranja a todo el ancho.
  ctx.fillStyle = NARANJA
  ctx.fillRect(M, iy, W - M * 2, ih)
  ctx.font = texto(72, 700)
  let pxIg = 72
  const lado = 80, sep = 26
  while (lado + sep + ctx.measureText(INSTAGRAM).width > W - M * 2 - 60 && pxIg > 36) ctx.font = texto(pxIg -= 2, 700)
  const anchoIg = lado + sep + ctx.measureText(INSTAGRAM).width
  const ix = (W - anchoIg) / 2
  iconoInstagram(ctx, ix, iy + (ih - lado) / 2, lado, "#000")
  ctx.fillStyle = "#000"
  ctx.fillText(INSTAGRAM, ix + lado + sep, iy + ih / 2 + pxIg * 0.36)

  return new Promise((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error("No se pudo generar la imagen"))), "image/png"))
}

export async function compartirRewindRepeticion(r: Rewind, familiaCondensada?: string) {
  return compartirBlob(await generarImagenRewindRepeticion(r, familiaCondensada), r.anio)
}
