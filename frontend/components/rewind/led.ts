// Geometría del reloj LED del box: dígitos de 7 segmentos y letras en matriz de puntos 5x7.
// La usan las historias (SVG) y la imagen para compartir (canvas), así se ven idénticas.

export const LED_ON = "#ff6a00"
export const LED_OFF = "#2a1404"
export const PANEL = "#050505"

// ---------- 7 segmentos ----------
// Celda de dígito de 60x104 unidades; segmentos hexagonales de grosor T.
export const DIG_W = 60
export const DIG_H = 104
const T = 12
const G = 1.6 // separación entre segmentos
const IZQ = 6, DER = 54, ARR = 6, MED = 52, ABA = 98

type P = [number, number][]
const horiz = (y: number): P => {
  const x1 = IZQ + G, x2 = DER - G, h = T / 2
  return [[x1, y], [x1 + h, y - h], [x2 - h, y - h], [x2, y], [x2 - h, y + h], [x1 + h, y + h]]
}
const vert = (x: number, y1: number, y2: number): P => {
  const h = T / 2
  return [[x, y1], [x + h, y1 + h], [x + h, y2 - h], [x, y2], [x - h, y2 - h], [x - h, y1 + h]]
}

export const SEGMENTOS: Record<string, P> = {
  a: horiz(ARR),
  b: vert(DER, ARR + G, MED - G),
  c: vert(DER, MED + G, ABA - G),
  d: horiz(ABA),
  e: vert(IZQ, MED + G, ABA - G),
  f: vert(IZQ, ARR + G, MED - G),
  g: horiz(MED),
}

const MAPA: Record<string, string> = {
  "0": "abcdef", "1": "bc", "2": "abged", "3": "abgcd", "4": "fgbc", "5": "afgcd",
  "6": "afgedc", "7": "abc", "8": "abcdefg", "9": "abcdfg", "-": "g", " ": "",
}

export const segmentosDe = (c: string) => MAPA[c] ?? ""

// Ancho de cada tipo de celda (dígito, punto, dos puntos) y separación.
export const ESPACIO = 16
export const anchoCelda = (c: string) => (c === "." || c === "," ? 18 : c === ":" ? 24 : DIG_W)

export function anchoSegmentos(texto: string) {
  return [...texto].reduce((s, c, i) => s + anchoCelda(c) + (i ? ESPACIO : 0), 0)
}

// Inclinación tipo display de reloj.
export const SESGO = Math.tan((7 * Math.PI) / 180)

// ---------- matriz 5x7 ----------
const F: Record<string, string> = {
  A: "01110100011000111111100011000110001", B: "11110100011000111110100011000111110",
  C: "01110100011000010000100001000101110", D: "11110100011000110001100011000111110",
  E: "11111100001000011110100001000011111", F: "11111100001000011110100001000010000",
  G: "01110100011000010111100011000101111", H: "10001100011000111111100011000110001",
  I: "01110001000010000100001000010001110", J: "00111000100001000010000101001001100",
  K: "10001100101010011000101001001010001", L: "10000100001000010000100001000011111",
  M: "10001110111010110101100011000110001", N: "10001100011100110101100111000110001",
  "Ñ": "01110000001000111001101011001110001", O: "01110100011000110001100011000101110",
  P: "11110100011000111110100001000010000", Q: "01110100011000110001101011001001101",
  R: "11110100011000111110101001001010001", S: "01111100001000001110000010000111110",
  T: "11111001000010000100001000010000100", U: "10001100011000110001100011000101110",
  V: "10001100011000110001100010101000100", W: "10001100011000110101101011010101010",
  X: "10001100010101000100010101000110001", Y: "10001100010101000100001000010000100",
  Z: "11111000010001000100010001000011111",
  "0": "01110100011001110101110011000101110", "1": "00100011000010000100001000010001110",
  "2": "01110100010000100010001000100011111", "3": "11111000100010000010000011000101110",
  "4": "00010001100101010010111110001000010", "5": "11111100001111000001000011000101110",
  "6": "00110010001000011110100011000101110", "7": "11111000010001000100010000100001000",
  "8": "01110100011000101110100011000101110", "9": "01110100011000101111000010001001100",
  " ": "00000000000000000000000000000000000", ".": "00000000000000000000000000110001100",
  "%": "11000110010001000100010001001100011", "#": "01010010101111101010111110101001010",
  "/": "00000000010001000100010001000000000", ":": "00000011000110000000011000110000000",
  "-": "00000000000000011111000000000000000", "!": "00100001000010000100001000000000100",
}

// Mayúsculas sin acentos (la Ñ se conserva).
export function normalizarMatriz(texto: string) {
  return texto
    .toUpperCase()
    .replace(/Ñ/g, "\u0000")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\u0000/g, "Ñ")
}

// Columnas de puntos de un texto: devuelve [col][fila] encendido/apagado.
export function columnasMatriz(texto: string): boolean[][] {
  const cols: boolean[][] = []
  const chars = [...normalizarMatriz(texto)]
  chars.forEach((c, i) => {
    const g = F[c] ?? F[" "]
    for (let x = 0; x < 5; x++) cols.push(Array.from({ length: 7 }, (_, y) => g[y * 5 + x] === "1"))
    if (i < chars.length - 1) cols.push(Array(7).fill(false))
  })
  return cols
}
