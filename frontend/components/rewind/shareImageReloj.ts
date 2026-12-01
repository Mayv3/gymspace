// Imagen del Rewind en versión "Reloj del box" (1080x1920): el tablero LED con los datos del año.
import { Rewind, formatNumero, primerNombre } from "@/lib/rewind"
import { LED_ON, LED_OFF, PANEL, DIG_H, SEGMENTOS, segmentosDe, anchoCelda, anchoSegmentos, ESPACIO, SESGO, columnasMatriz } from "./led"
import { compartirBlob } from "./compartir"

const W = 1080
const H = 1920
const M = 80
const QUICKSAND = `Quicksand, "Segoe UI", system-ui, sans-serif`
const fuente = (peso: number, px: number) => `${peso} ${px}px ${QUICKSAND}`

function cargarImagen(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}

function brillo(ctx: CanvasRenderingContext2D, px: number) {
  ctx.shadowColor = "rgba(255,106,0,0.55)"
  ctx.shadowBlur = px
}
function sinBrillo(ctx: CanvasRenderingContext2D) {
  ctx.shadowColor = "transparent"
  ctx.shadowBlur = 0
}

// Dígitos de 7 segmentos con altura `alto`, alineados a la izquierda en (x, y) = esquina superior.
function dibujar7(ctx: CanvasRenderingContext2D, texto: string, x: number, y: number, alto: number) {
  const k = alto / DIG_H
  ctx.save()
  ctx.translate(x + DIG_H * SESGO * k, y)
  ctx.transform(1, 0, -SESGO, 1, 0, 0)
  ctx.scale(k, k)
  let cx = 0
  for (const c of texto) {
    if (c === "." || c === ",") {
      brillo(ctx, 18)
      ctx.fillStyle = LED_ON
      ctx.beginPath(); ctx.arc(cx + 9, 98, 6.5, 0, Math.PI * 2); ctx.fill()
    } else if (c === ":") {
      brillo(ctx, 18)
      ctx.fillStyle = LED_ON
      for (const cy of [34, 72]) { ctx.beginPath(); ctx.arc(cx + 12, cy, 6.5, 0, Math.PI * 2); ctx.fill() }
    } else {
      const on = segmentosDe(c)
      for (const [s, pts] of Object.entries(SEGMENTOS)) {
        const lit = on.includes(s)
        lit ? brillo(ctx, 18) : sinBrillo(ctx)
        ctx.fillStyle = lit ? LED_ON : LED_OFF
        ctx.beginPath()
        pts.forEach(([px, py], i) => (i ? ctx.lineTo(cx + px, py) : ctx.moveTo(cx + px, py)))
        ctx.closePath()
        ctx.fill()
      }
    }
    cx += anchoCelda(c) + ESPACIO
  }
  sinBrillo(ctx)
  ctx.restore()
  return (anchoSegmentos(texto) + DIG_H * SESGO) * k
}

// Texto en matriz de puntos; devuelve el ancho dibujado.
function dibujarMatriz(ctx: CanvasRenderingContext2D, texto: string, x: number, y: number, alto: number, color = LED_ON) {
  const cols = columnasMatriz(texto)
  const p = alto / 7
  cols.forEach((col, cx) => col.forEach((on, cy) => {
    on ? brillo(ctx, p * 1.2) : sinBrillo(ctx)
    ctx.fillStyle = on ? color : LED_OFF
    ctx.beginPath()
    ctx.arc(x + cx * p + p / 2, y + cy * p + p / 2, p * 0.38, 0, Math.PI * 2)
    ctx.fill()
  }))
  sinBrillo(ctx)
  return cols.length * p
}

// Altura que hace entrar un texto de 7 segmentos o matriz en un ancho dado.
const alto7 = (texto: string, ancho: number, max: number) => Math.min(max, (ancho * DIG_H) / (anchoSegmentos(texto) + DIG_H * SESGO))
const altoMatriz = (texto: string, ancho: number, max: number) => Math.min(max, (ancho * 7) / columnasMatriz(texto).length)

function panel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.save()
  ctx.fillStyle = PANEL
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, 28)
  ctx.fill()
  ctx.clip()
  ctx.fillStyle = "rgba(255,255,255,0.05)"
  for (let py = y + 6; py < y + h; py += 12) for (let px = x + 6; px < x + w; px += 12) ctx.fillRect(px, py, 2, 2)
  ctx.restore()
  ctx.strokeStyle = "rgba(255,255,255,0.08)"
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, 28)
  ctx.stroke()
}

export async function generarImagenRewindReloj(r: Rewind): Promise<Blob> {
  if (typeof document !== "undefined" && document.fonts) {
    await Promise.allSettled([document.fonts.load(fuente(700, 40)), document.fonts.ready])
  }
  const logo = await cargarImagen("/Gymspace-logo-png.png").catch(() => null)

  const canvas = document.createElement("canvas")
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext("2d")!
  ctx.fillStyle = "#0a0a0a"
  ctx.fillRect(0, 0, W, H)

  // Cabecera
  if (logo) ctx.drawImage(logo, M, 80, 96, 96)
  ctx.fillStyle = "#ffffff"
  ctx.font = fuente(700, 44)
  ctx.fillText("GYMSPACE", M + 120, 128)
  ctx.font = fuente(700, 34)
  ctx.fillStyle = "rgba(255,255,255,0.65)"
  ctx.fillText(`REWIND ${r.anio}`, M + 120, 172)

  // Panel principal: nombre y total
  const px = M, pw = W - M * 2
  panel(ctx, px, 240, pw, 620)
  const nombre = primerNombre(r.nombre) || "TU AÑO"
  const hN = altoMatriz(nombre, pw - 120, 110)
  dibujarMatriz(ctx, nombre, px + 60, 300, hN)
  const total = String(r.totalSesiones)
  const hT = alto7(total, pw - 120, 360)
  dibujar7(ctx, total, px + (pw - (anchoSegmentos(total) + DIG_H * SESGO) * (hT / DIG_H)) / 2, 300 + hN + 50, hT)

  ctx.fillStyle = "#ffffff"
  ctx.font = fuente(700, 58)
  ctx.fillText(`${r.totalSesiones === 1 ? "entrenamiento" : "entrenamientos"} en ${r.anio}`, M, 950)

  // Lecturas: 2 columnas x 3 filas de mini paneles
  const celdas: { t: string; v: string; led: boolean }[] = [
    { t: "MEJOR MES", v: (r.mejorMes?.nombre ?? "-").slice(0, 3), led: false },
    { t: "RACHA (SEMANAS)", v: String(r.rachaSemanas), led: true },
    { t: "TU HORA", v: `${String(r.horaFavorita?.hora ?? 0).padStart(2, "0")}:00`, led: true },
    { t: "TU DÍA", v: (r.diaFavorito?.nombre ?? "-").slice(0, 3), led: false },
    { t: "MÁS QUE EL % DEL GYM", v: String(r.comparacion.percentil), led: true },
    { t: "GYMCOINS", v: String(r.gymcoins), led: true },
  ]
  const gap = 28, cw = (pw - gap) / 2, ch = 230
  celdas.forEach((c, i) => {
    const x = px + (i % 2) * (cw + gap)
    const y = 1010 + Math.floor(i / 2) * (ch + gap)
    panel(ctx, x, y, cw, ch)
    ctx.fillStyle = "rgba(255,255,255,0.62)"
    ctx.font = fuente(700, 28)
    ctx.fillText(c.t, x + 32, y + 52)
    if (c.led) dibujar7(ctx, c.v, x + 32, y + 82, alto7(c.v, cw - 64, 118))
    else dibujarMatriz(ctx, c.v, x + 32, y + 92, altoMatriz(c.v, cw - 64, 100))
  })

  ctx.fillStyle = "rgba(255,255,255,0.5)"
  ctx.font = fuente(600, 32)
  ctx.fillText(`#GymspaceRewind · ${formatNumero(r.comparacion.totalSesionesGym)} entrenamientos en el gym este año`, M, H - 76)

  return new Promise((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error("No se pudo generar la imagen"))), "image/png"))
}

export async function compartirRewindReloj(r: Rewind) {
  return compartirBlob(await generarImagenRewindReloj(r), r.anio)
}
