// Imagen del Rewind en versión "La repetición" (1080x1920): placa de estadísticas finales de transmisión.
import { Rewind, formatNumero, primerNombre, fechaMesAnio } from "@/lib/rewind"
import { compartirBlob } from "./compartir"

const W = 1080
const H = 1920
const M = 80
const NARANJA = "#ff6a00"
const FONDO = "#0d0d0f"
const BLOQUE = "#1c1c1f"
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

// Logo en negro sobre naranja (el PNG es naranja con transparencia).
function logoNegro(img: HTMLImageElement, lado: number) {
  const c = document.createElement("canvas")
  c.width = lado; c.height = lado
  const g = c.getContext("2d")!
  g.drawImage(img, 0, 0, lado, lado)
  g.globalCompositeOperation = "source-in"
  g.fillStyle = "#000"
  g.fillRect(0, 0, lado, lado)
  return c
}

export async function generarImagenRewindRepeticion(r: Rewind, familiaCondensada?: string): Promise<Blob> {
  const fam = familiaCondensada ? `${familiaCondensada}, ` : ""
  const cond = (px: number, peso = 800) => `${peso} ${px}px ${fam}"Arial Narrow", sans-serif`
  const texto = (px: number, peso = 600) => `${peso} ${px}px ${QUICKSAND}`
  if (typeof document !== "undefined" && document.fonts) {
    await Promise.allSettled([document.fonts.load(cond(100)), document.fonts.load(cond(60, 700)), document.fonts.load(texto(40)), document.fonts.ready])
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
  const by = 90, bh = 110
  ctx.fillStyle = NARANJA
  ctx.fillRect(M, by, bh, bh)
  if (logo) ctx.drawImage(logoNegro(logo, 200), M + 12, by + 12, bh - 24, bh - 24)
  ctx.fillStyle = BLOQUE
  ctx.fillRect(M + bh, by, W - M * 2 - bh - 250, bh)
  ctx.fillStyle = "#fff"
  ctx.font = cond(58, 700)
  ctx.fillText("GYMSPACE REWIND", M + bh + 28, by + 74)
  ctx.fillStyle = NARANJA
  ctx.fillText(String(r.anio).slice(-2), M + bh + 28 + ctx.measureText("GYMSPACE REWIND ").width, by + 74)
  ctx.fillStyle = "#fff"
  ctx.fillRect(W - M - 250, by, 250, bh)
  ctx.fillStyle = "#000"
  ctx.font = cond(48, 800)
  ctx.textAlign = "center"
  ctx.fillText("REPETICIÓN", W - M - 125, by + 72)
  ctx.textAlign = "left"

  // Rótulo + total
  ctx.fillStyle = "rgba(255,255,255,0.88)"
  ctx.font = cond(62, 700)
  ctx.fillText(`ENTRENAMIENTOS ${r.anio}`, M, 360)
  ctx.fillStyle = "#fff"
  ajustado(ctx, formatNumero(r.totalSesiones), M - 6, 640, W - M * 2, 330, px => cond(px))

  // Tabla de estadísticas
  const filas: [string, string][] = [
    ["Mejor mes", r.mejorMes?.nombre ?? "—"],
    ["Racha más larga", `${r.rachaSemanas} semanas`],
    ["Horario", r.franja?.nombre ?? "—"],
    ["Día favorito", r.diaFavorito?.nombre ?? "—"],
    ["Más que el", `${r.comparacion.percentil}% del gym`],
    ["Gymcoins", formatNumero(r.gymcoins)],
  ]
  let y = 720
  filas.forEach(([t, v], i) => {
    if (i % 2 === 0) { ctx.fillStyle = "rgba(255,255,255,0.05)"; ctx.fillRect(M, y, W - M * 2, 96) }
    ctx.fillStyle = "rgba(255,255,255,0.72)"
    ctx.font = texto(36)
    ctx.fillText(t, M + 28, y + 61)
    ctx.fillStyle = "#fff"
    ctx.font = cond(60, 700)
    ctx.textAlign = "right"
    ctx.fillText(v.toUpperCase(), W - M - 28, y + 69)
    ctx.textAlign = "left"
    y += 96
  })

  // Zócalo con el nombre
  const zy = 1430
  ctx.fillStyle = "#fff"
  ctx.fillRect(M, zy, 14, 130)
  ctx.fillStyle = NARANJA
  ctx.fillRect(M + 14, zy, W - M * 2 - 14, 130)
  ctx.fillStyle = "#000"
  const nombre = (r.nombre.trim() || primerNombre(r.nombre) || "Tu año").toUpperCase()
  ajustado(ctx, nombre, M + 44, zy + 95, W - M * 2 - 80, 92, px => cond(px))
  ctx.fillStyle = BLOQUE
  ctx.fillRect(M + 14, zy + 130, W - M * 2 - 14, 96)
  ctx.fillStyle = "#fff"
  ctx.font = texto(38)
  ctx.fillText(r.miembroDesde ? `Socio de Gymspace desde ${fechaMesAnio(r.miembroDesde)}` : "Socio de Gymspace", M + 44, zy + 192)

  ctx.fillStyle = "rgba(255,255,255,0.5)"
  ctx.font = texto(32)
  ctx.fillText("#GymspaceRewind", M, H - 80)

  return new Promise((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error("No se pudo generar la imagen"))), "image/png"))
}

export async function compartirRewindRepeticion(r: Rewind, familiaCondensada?: string) {
  return compartirBlob(await generarImagenRewindRepeticion(r, familiaCondensada), r.anio)
}
