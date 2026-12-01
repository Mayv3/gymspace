// Genera el afiche del Rewind (1080x1920, formato historia) con canvas, sin dependencias.
// Mismo mundo que las historias: pared negra, rayado del puño, franja naranja, display cursivo.
import { Rewind, formatNumero, primerNombre } from "@/lib/rewind"

const W = 1080
const H = 1920
const NARANJA = "#ff6a00"
const PARED = "#0b0b0c"
const M = 90 // margen lateral
const SESGO = Math.tan((8 * Math.PI) / 180)

const QUICKSAND = `Quicksand, "Segoe UI", system-ui, sans-serif`

function cargarImagen(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}

// Escribe un texto ajustando el tamaño para que entre en el ancho dado.
function textoAjustado(ctx: CanvasRenderingContext2D, texto: string, x: number, y: number, ancho: number, maxPx: number, fuente: (px: number) => string) {
  let px = maxPx
  ctx.font = fuente(px)
  while (ctx.measureText(texto).width > ancho && px > 20) {
    px -= 4
    ctx.font = fuente(px)
  }
  ctx.fillText(texto, x, y)
  return px
}

// Franja de afiche: paralelogramo a todo el ancho con texto cursivo.
function franja(ctx: CanvasRenderingContext2D, y: number, alto: number, texto: string, display: (px: number) => string) {
  const d = alto * SESGO
  ctx.fillStyle = NARANJA
  ctx.beginPath()
  ctx.moveTo(d, y)
  ctx.lineTo(W, y)
  ctx.lineTo(W - d, y + alto)
  ctx.lineTo(0, y + alto)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = PARED
  textoAjustado(ctx, texto.toUpperCase(), M, y + alto * 0.7, W - M * 2, alto * 0.56, display)
}

export async function generarImagenRewind(r: Rewind, familiaDisplay?: string): Promise<Blob> {
  const fam = familiaDisplay ? `${familiaDisplay}, ` : ""
  const display = (px: number) => `italic 700 ${px}px ${fam}"Segoe UI", system-ui, sans-serif`
  const texto = (peso: number, px: number) => `${peso} ${px}px ${QUICKSAND}`

  if (typeof document !== "undefined" && document.fonts) {
    await Promise.allSettled([document.fonts.load(display(100)), document.fonts.load(texto(600, 40)), document.fonts.ready])
  }
  const [puno, wordmark] = await Promise.all([
    cargarImagen("/rewind/puno.png").catch(() => null),
    cargarImagen("/gymspace-titulo.png").catch(() => null),
  ])

  const canvas = document.createElement("canvas")
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext("2d")!

  // Pared
  ctx.fillStyle = PARED
  ctx.fillRect(0, 0, W, H)

  // Rayado del puño en el tercio superior, desvaneciéndose
  ctx.save()
  const hRayado = H * 0.5
  const desvanecer = ctx.createLinearGradient(0, 0, 0, hRayado)
  desvanecer.addColorStop(0, "rgba(255,106,0,0.22)")
  desvanecer.addColorStop(1, "rgba(255,106,0,0)")
  ctx.strokeStyle = desvanecer
  ctx.lineWidth = 3
  for (let x = -hRayado; x < W + hRayado; x += 16) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x + hRayado * 0.7, hRayado)
    ctx.stroke()
  }
  ctx.restore()

  // Wordmark
  if (wordmark) {
    const h = 46
    ctx.drawImage(wordmark, M, 90, (wordmark.width / wordmark.height) * h, h)
  }
  ctx.font = texto(700, 34)
  ctx.fillStyle = "rgba(255,255,255,0.7)"
  ctx.textAlign = "right"
  ctx.fillText(`REWIND ${r.anio}`, W - M, 126)
  ctx.textAlign = "left"

  // Puño con rayo
  if (puno) {
    const ancho = W * 0.92
    const alto = (puno.height / puno.width) * ancho
    ctx.drawImage(puno, (W - ancho) / 2 + 20, 190, ancho, alto)
  }

  // Nombre
  const nombre = primerNombre(r.nombre).toUpperCase() || "CAMPEÓN"
  ctx.fillStyle = "#ffffff"
  ctx.font = display(64)
  ctx.fillText("EL AÑO DE", M, 760)
  ctx.fillStyle = NARANJA
  textoAjustado(ctx, nombre, M - 6, 920, W - M * 2, 190, display)

  // Número principal + franja
  ctx.fillStyle = "#ffffff"
  textoAjustado(ctx, formatNumero(r.totalSesiones), M - 10, 1200, W - M * 2, 300, display)
  franja(ctx, 1240, 96, `${r.totalSesiones === 1 ? "Entrenamiento" : "Entrenamientos"} en ${r.anio}`, display)

  // Ficha de la pelea
  const filas: [string, string][] = [
    ["Mejor mes", r.mejorMes?.nombre ?? "—"],
    ["Racha", `${r.rachaSemanas} ${r.rachaSemanas === 1 ? "semana" : "semanas"}`],
    ["Horario", r.franja?.nombre ?? "—"],
    ["Día favorito", r.diaFavorito?.nombre ?? "—"],
    ["Top del gym", `${r.comparacion.percentil}%`],
  ]
  let y = 1400
  for (const [t, v] of filas) {
    ctx.strokeStyle = "rgba(255,255,255,0.18)"
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(M, y)
    ctx.lineTo(W - M, y)
    ctx.stroke()
    ctx.font = texto(700, 34)
    ctx.fillStyle = "rgba(255,255,255,0.72)"
    ctx.fillText(t.toUpperCase(), M, y + 62)
    ctx.textAlign = "right"
    ctx.font = display(54)
    ctx.fillStyle = "#ffffff"
    ctx.fillText(v, W - M, y + 66)
    ctx.textAlign = "left"
    y += 92
  }

  ctx.font = texto(600, 32)
  ctx.fillStyle = "rgba(255,255,255,0.55)"
  ctx.fillText("#GymspaceRewind", M, H - 70)

  return new Promise((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error("No se pudo generar la imagen"))), "image/png"))
}

// En el celular abre el menú de compartir (Instagram, WhatsApp…); si no se puede, descarga el PNG.
export async function compartirRewind(r: Rewind, familiaDisplay?: string) {
  const blob = await generarImagenRewind(r, familiaDisplay)
  const nombreArchivo = `gymspace-rewind-${r.anio}.png`
  const archivo = new File([blob], nombreArchivo, { type: "image/png" })
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (nav.share && nav.canShare?.({ files: [archivo] })) {
    try {
      await nav.share({ files: [archivo], title: `Mi ${r.anio} en Gymspace` })
      return "compartido" as const
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return "cancelado" as const
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = nombreArchivo
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  return "descargado" as const
}
