"use client"

// Rewind anual en formato historias: cada tarjeta es un afiche de velada con el alumno como protagonista.
// Avanza sola o tocando los costados; mantener apretado pausa.
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { Chakra_Petch } from "next/font/google"
import { X, Share2, Loader2, ChevronLeft, ChevronRight, Sunrise, Sun, Sunset, Moon } from "lucide-react"
import axios from "axios"
import {
  Rewind, SlideId, slidesDe, primerNombre, formatNumero, mesCorto, fechaMesAnio, fechaDiaMes,
  textoAntiguedad, fraseComparacion, fraseSesiones,
} from "@/lib/rewind"
import { compartirRewind } from "./shareImage"

const display = Chakra_Petch({ subsets: ["latin"], weight: ["600", "700"], style: ["italic", "normal"], display: "swap" })

const FD = display.className

const DURACION_MS = 7000
const NARANJA = "#ff6a00"
const PARED = "#0b0b0c"

// Afiches con la pared naranja (texto negro) para cortar el ritmo de los negros.
const NARANJAS: SlideId[] = ["sesiones", "comparacion"]

const ICONO_FRANJA = { madrugador: Sunrise, mediodia: Sun, tarde: Sunset, nocturno: Moon } as const

// Rayado diagonal del puño de Gymspace.
const rayado = (color: string, paso = 7) =>
  `repeating-linear-gradient(145deg, ${color} 0 1.5px, transparent 1.5px ${paso}px)`

// Tamaño (en cqw) para que un texto en display cursivo ocupe el ancho sin desbordar.
const ajustar = (texto: string, max: number, anchoGlifo = 0.6) =>
  `${Math.min(max, 90 / (anchoGlifo * Math.max(1, texto.length)))}cqw`

function useContador(valor: number, duracion = 1.2, activo = true) {
  const [n, setN] = useState(activo ? 0 : valor)
  useEffect(() => {
    if (!activo) { setN(valor); return }
    let raf = 0
    const inicio = performance.now()
    const paso = (t: number) => {
      const p = Math.min(1, (t - inicio) / (duracion * 1000))
      setN(p >= 1 ? valor : Math.round(valor * (1 - Math.pow(2, -10 * p))))
      if (p < 1) raf = requestAnimationFrame(paso)
    }
    raf = requestAnimationFrame(paso)
    return () => cancelAnimationFrame(raf)
  }, [valor, duracion, activo])
  return n
}

// El número del afiche: cae con impacto y cuenta hasta su valor.
function Golpe({ valor, sufijo = "", tinta, max = 60 }: { valor: number; sufijo?: string; tinta: string; max?: number }) {
  const quieto = useReducedMotion()
  const n = useContador(valor, 1.1, !quieto)
  const final = formatNumero(valor) + sufijo
  return (
    <motion.p
      initial={quieto ? false : { scale: 1.35, opacity: 0, x: 0 }}
      animate={quieto ? undefined : { scale: [1.35, 0.95, 1], opacity: 1, x: [0, 0, -7, 6, -3, 0] }}
      transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1], times: [0, 0.5, 1], x: { duration: 0.45, delay: 0.32 } }}
      className={`${FD} origin-left font-bold italic leading-[0.82] tracking-[-0.03em] tabular-nums`}
      style={{ fontSize: ajustar(final, max), color: tinta }}
    >
      {formatNumero(n)}{sufijo}
    </motion.p>
  )
}

// Palabra protagonista (mes, día, franja): display cursivo a sangre.
function Titular({ texto, tinta, max = 30 }: { texto: string; tinta: string; max?: number }) {
  return (
    <motion.p
      initial={{ opacity: 0, x: -30 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.6, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
      className={`${FD} font-bold uppercase italic leading-[0.85] tracking-[-0.02em]`}
      style={{ fontSize: ajustar(texto, max, 0.64), color: tinta }}
    >
      {texto}
    </motion.p>
  )
}

// Franja de afiche a todo el ancho de la tarjeta.
function Franja({ children, fondo, tinta, delay = 0.35 }: { children: React.ReactNode; fondo: string; tinta: string; delay?: number }) {
  return (
    <motion.div
      initial={{ clipPath: "inset(0 100% 0 0)" }}
      animate={{ clipPath: "inset(0 0% 0 0)" }}
      transition={{ duration: 0.55, delay, ease: [0.16, 1, 0.3, 1] }}
      className="-mx-7 -skew-x-[8deg] px-7 py-2.5"
      style={{ background: fondo }}
    >
      <p className={`${FD} skew-x-[8deg] text-[clamp(1.05rem,5.6cqw,1.6rem)] font-bold uppercase italic leading-tight tracking-wide`} style={{ color: tinta }}>
        {children}
      </p>
    </motion.div>
  )
}

function Frase({ children, tinta, delay = 0.6 }: { children: React.ReactNode; tinta: string; delay?: number }) {
  return (
    <motion.p
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay, ease: [0.16, 1, 0.3, 1] }}
      className="max-w-[30ch] text-lg font-semibold leading-snug"
      style={{ color: tinta }}
    >
      {children}
    </motion.p>
  )
}

// "Tale of the tape": las filas de estadísticas de un afiche de pelea.
function Ficha({ filas, tinta, linea, delay = 0.8 }: { filas: [string, string][]; tinta: string; linea: string; delay?: number }) {
  return (
    <motion.dl
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5, delay }}
      className="w-full"
    >
      {filas.map(([t, v], i) => (
        <motion.div
          key={t}
          initial={{ opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.45, delay: delay + i * 0.08, ease: [0.16, 1, 0.3, 1] }}
          className="flex items-baseline justify-between gap-4 border-t py-2"
          style={{ borderColor: linea }}
        >
          <dt className="text-sm font-semibold uppercase tracking-wider" style={{ color: tinta, opacity: 0.75 }}>{t}</dt>
          <dd className={`${FD} truncate text-right text-xl font-bold italic tabular-nums`} style={{ color: tinta }}>{v}</dd>
        </motion.div>
      ))}
    </motion.dl>
  )
}

function Barras({ valores, etiquetas, destacado, tinta }: { valores: number[]; etiquetas: string[]; destacado: number; tinta: string }) {
  const max = Math.max(1, ...valores)
  return (
    <div className="flex h-36 w-full items-end gap-[3px]" role="img" aria-label={etiquetas.map((e, i) => `${e}: ${valores[i]}`).join(", ")}>
      {valores.map((v, i) => {
        const top = i === destacado
        return (
          <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
            <span className={`text-[10px] font-bold tabular-nums ${top ? "" : "opacity-50"}`} style={{ color: top ? NARANJA : tinta }}>{v || ""}</span>
            <motion.div
              initial={{ height: 0 }}
              animate={{ height: `${(v / max) * 100}%` }}
              transition={{ duration: 0.9, delay: 0.45 + i * 0.04, ease: [0.16, 1, 0.3, 1] }}
              className="w-full -skew-x-[8deg]"
              style={{ minHeight: v ? 3 : 0, background: top ? NARANJA : rayado("rgba(255,255,255,0.45)", 4) }}
            />
            <span className={`text-[10px] font-bold uppercase ${top ? "" : "opacity-50"}`} style={{ color: top ? NARANJA : tinta }}>{etiquetas[i]}</span>
          </div>
        )
      })}
    </div>
  )
}

function Afiche({ id, r, onCompartir, compartiendo }: { id: SlideId; r: Rewind; onCompartir: () => void; compartiendo: boolean }) {
  const naranja = NARANJAS.includes(id)
  const tinta = naranja ? PARED : "#ffffff"
  const tenue = naranja ? "rgba(11,11,12,0.78)" : "rgba(255,255,255,0.78)"
  const linea = naranja ? "rgba(11,11,12,0.3)" : "rgba(255,255,255,0.18)"
  const franjaFondo = naranja ? PARED : NARANJA
  const franjaTinta = naranja ? NARANJA : PARED
  const nombre = primerNombre(r.nombre)

  switch (id) {
    case "intro":
      return (
        <div className="flex h-full flex-col">
          <motion.img
            src="/rewind/puno.png"
            alt=""
            initial={{ opacity: 0, y: -30, rotate: -4 }}
            animate={{ opacity: 1, y: 0, rotate: 0 }}
            transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
            className="-mx-4 mt-2 w-[calc(100%+2rem)] max-w-none select-none"
            draggable={false}
          />
          <div className="mt-auto flex flex-col gap-3">
            <motion.p
              initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.5, delay: 0.25 }}
              className={`${FD} text-[clamp(1.5rem,8cqw,2.4rem)] font-bold uppercase italic leading-none text-white`}
            >
              El año de
            </motion.p>
            <Titular texto={nombre || "un campeón"} tinta={NARANJA} max={34} />
            <div className="mt-3">
              <Franja fondo={NARANJA} tinta={PARED} delay={0.55}>Velada {r.anio} · Gymspace</Franja>
            </div>
            <Frase tinta={tenue} delay={0.9}>Tocá para ver tu cartelera.</Frase>
          </div>
        </div>
      )

    case "vacio":
      return (
        <div className="flex h-full flex-col justify-end gap-4">
          <Titular texto={`Velada ${r.anio + 1}`} tinta={NARANJA} max={26} />
          <Franja fondo={NARANJA} tinta={PARED}>Tu cartelera está por armarse</Franja>
          <Frase tinta={tenue}>
            Este año no hay entrenamientos registrados. Marcá tu asistencia cada vez que vengas y el próximo Rewind es tuyo.
          </Frase>
        </div>
      )

    case "sesiones":
      return (
        <div className="flex h-full flex-col justify-end gap-4">
          <Golpe valor={r.totalSesiones} tinta={tinta} />
          <Franja fondo={franjaFondo} tinta={franjaTinta}>
            {r.totalSesiones === 1 ? "Entrenamiento" : "Entrenamientos"} en {r.anio}
          </Franja>
          <Frase tinta={tinta}>{fraseSesiones(r.totalSesiones)}</Frase>
          <Ficha
            tinta={tinta}
            linea={linea}
            filas={[
              ["Horas en el gym", `~${formatNumero(r.horasAprox)}`],
              ["Por semana", String(r.promedioSemanal).replace(".", ",")],
              ...(r.primeraSesion ? [["Primer round", fechaDiaMes(r.primeraSesion)] as [string, string]] : []),
            ]}
          />
        </div>
      )

    case "meses":
      return (
        <div className="flex h-full flex-col justify-end gap-4">
          <Titular texto={r.mejorMes?.nombre ?? ""} tinta={tinta} />
          <Franja fondo={franjaFondo} tinta={franjaTinta}>Tu mes más fuerte · {r.mejorMes?.sesiones} veces</Franja>
          <div className="mt-6">
            <Barras valores={r.porMes} etiquetas={r.porMes.map((_, i) => mesCorto(i))} destacado={r.mejorMes?.mes ?? -1} tinta={tinta} />
          </div>
        </div>
      )

    case "racha":
      return (
        <div className="flex h-full flex-col justify-end gap-4">
          <Golpe valor={r.rachaSemanas} tinta={NARANJA} />
          <Franja fondo={franjaFondo} tinta={franjaTinta}>Semanas seguidas</Franja>
          <Frase tinta={tinta}>Tu racha más larga, sin aflojar ni una semana.</Frase>
          {r.rachaDias >= 3 && (
            <Ficha tinta={tinta} linea={linea} filas={[["Días seguidos", String(r.rachaDias)]]} />
          )}
        </div>
      )

    case "horario": {
      const Icono = r.franja ? ICONO_FRANJA[r.franja.id as keyof typeof ICONO_FRANJA] ?? Moon : Moon
      return (
        <div className="flex h-full flex-col justify-end gap-4">
          <motion.div
            initial={{ opacity: 0, rotate: -20, scale: 0.8 }}
            animate={{ opacity: 1, rotate: 0, scale: 1 }}
            transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          >
            <Icono className="h-20 w-20 text-brand-500" strokeWidth={1.5} aria-hidden />
          </motion.div>
          <Titular texto={r.franja?.nombre ?? ""} tinta={tinta} />
          <Franja fondo={franjaFondo} tinta={franjaTinta}>Ese sos vos</Franja>
          <Frase tinta={tenue}>{r.franja?.frase}.</Frase>
          {r.horaFavorita && (
            <Ficha
              tinta={tinta}
              linea={linea}
              filas={[
                ["Tu hora", `${String(r.horaFavorita.hora).padStart(2, "0")} hs`],
                ["Veces a esa hora", String(r.horaFavorita.sesiones)],
              ]}
            />
          )}
        </div>
      )
    }

    case "dia": {
      const orden = [1, 2, 3, 4, 5, 6, 0]
      const plural = r.diaFavorito?.nombre === "Sábado" || r.diaFavorito?.nombre === "Domingo"
      return (
        <div className="flex h-full flex-col justify-end gap-4">
          <motion.p
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }}
            className={`${FD} text-[clamp(1.5rem,8cqw,2.4rem)] font-bold uppercase italic leading-none text-white`}
          >
            Los
          </motion.p>
          <Titular texto={`${r.diaFavorito?.nombre ?? ""}${plural ? "s" : ""}`} tinta={NARANJA} />
          <Franja fondo={franjaFondo} tinta={franjaTinta}>Son tuyos · {r.diaFavorito?.sesiones} veces</Franja>
          <div className="mt-6">
            <Barras
              valores={orden.map(i => r.porDiaSemana[i])}
              etiquetas={["lun", "mar", "mié", "jue", "vie", "sáb", "dom"]}
              destacado={orden.indexOf(r.diaFavorito?.dia ?? -1)}
              tinta={tinta}
            />
          </div>
        </div>
      )
    }

    case "comparacion":
      return (
        <div className="flex h-full flex-col justify-end gap-4">
          <Frase tinta={tinta} delay={0}>Entrenaste más que el</Frase>
          <Golpe valor={r.comparacion.percentil} sufijo="%" tinta={tinta} />
          <Franja fondo={franjaFondo} tinta={franjaTinta}>Del gym</Franja>
          <Frase tinta={tinta}>{fraseComparacion(r.comparacion.percentil)}.</Frase>
          <Ficha
            tinta={tinta}
            linea={linea}
            filas={[
              ["Tu puesto", `#${r.comparacion.puesto} de ${formatNumero(r.comparacion.totalAlumnos)}`],
              ["Entrenamientos del gym", formatNumero(r.comparacion.totalSesionesGym)],
            ]}
          />
        </div>
      )

    case "clases":
      return (
        <div className="flex h-full flex-col justify-end gap-4">
          <Golpe valor={r.clases.total} tinta={tinta} max={50} />
          <Franja fondo={franjaFondo} tinta={franjaTinta}>Clases en El Club</Franja>
          <motion.ol initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }} className="mt-2 w-full">
            {r.clases.top.map((c, i) => (
              <motion.li
                key={c.nombre}
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.45, delay: 0.7 + i * 0.12, ease: [0.16, 1, 0.3, 1] }}
                className="flex items-baseline gap-3 border-t py-2.5"
                style={{ borderColor: linea }}
              >
                <span className={`${FD} font-bold italic tabular-nums ${i === 0 ? "text-3xl text-brand-500" : "text-xl text-white/60"}`}>{i + 1}</span>
                <span className={`${FD} min-w-0 flex-1 truncate font-bold uppercase italic ${i === 0 ? "text-2xl text-white" : "text-lg text-white/85"}`}>{c.nombre}</span>
                <span className="text-sm font-semibold tabular-nums text-white/70">{c.veces}</span>
              </motion.li>
            ))}
          </motion.ol>
          <p className="sr-only">Tus clases más elegidas.</p>
        </div>
      )

    case "gymcoins":
      return (
        <div className="flex h-full flex-col justify-end gap-4">
          <Golpe valor={r.gymcoins} tinta={NARANJA} />
          <Franja fondo={franjaFondo} tinta={franjaTinta}>Gymcoins ganadas</Franja>
          <Frase tinta={tenue}>Cada vez que viniste y cada plan que renovaste, sumaste.</Frase>
        </div>
      )

    case "trayectoria":
      return (
        <div className="flex h-full flex-col justify-end gap-4">
          {r.miembroDesde && (
            <>
              <motion.p
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }}
                className={`${FD} text-[clamp(1.5rem,8cqw,2.4rem)] font-bold uppercase italic leading-none text-white`}
              >
                En el ring desde
              </motion.p>
              <Titular texto={fechaMesAnio(r.miembroDesde).replace(" de ", " ")} tinta={NARANJA} max={22} />
              <Franja fondo={franjaFondo} tinta={franjaTinta}>{textoAntiguedad(r.miembroDesde)}</Franja>
            </>
          )}
          {r.planes.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.7 }}
              className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-2"
            >
              {r.planes.map((p, i) => (
                <span key={i} className="flex items-center gap-2">
                  {i > 0 && <ChevronRight className="h-4 w-4 text-white/50" aria-hidden />}
                  <span
                    className={`${FD} -skew-x-[8deg] px-3 py-1 text-sm font-bold uppercase italic ${i === r.planes.length - 1 ? "text-black" : "text-white"}`}
                    style={{ background: i === r.planes.length - 1 ? NARANJA : "rgba(255,255,255,0.12)" }}
                  >
                    <span className="inline-block skew-x-[8deg]">{p}</span>
                  </span>
                </span>
              ))}
            </motion.div>
          )}
          {r.planes.length > 1 && <Frase tinta={tenue} delay={0.9}>Fuiste por más.</Frase>}
        </div>
      )

    case "resumen":
      return (
        <div className="flex h-full flex-col justify-end gap-3">
          <motion.img
            src="/rewind/puno.png" alt="" draggable={false}
            initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}
            className="-ml-2 w-[62%] select-none"
          />
          <Titular texto={nombre || "Campeón"} tinta={NARANJA} max={28} />
          <Franja fondo={NARANJA} tinta={PARED} delay={0.3}>Velada {r.anio} · Gymspace</Franja>
          <Ficha
            tinta="#ffffff"
            linea="rgba(255,255,255,0.18)"
            delay={0.5}
            filas={[
              ["Entrenamientos", formatNumero(r.totalSesiones)],
              ["Mejor mes", r.mejorMes?.nombre ?? "—"],
              ["Racha", `${r.rachaSemanas} semanas`],
              ["Horario", r.franja?.nombre ?? "—"],
              ["Top del gym", `${r.comparacion.percentil}%`],
            ]}
          />
          <motion.button
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 1 }}
            onPointerDown={e => e.stopPropagation()}
            onPointerUp={e => e.stopPropagation()}
            onClick={onCompartir}
            disabled={compartiendo}
            className={`${FD} relative z-10 mt-2 flex -skew-x-[8deg] items-center justify-center gap-2 py-4 text-lg font-bold uppercase italic tracking-wide text-black transition hover:brightness-110 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white disabled:opacity-70`}
            style={{ background: NARANJA }}
          >
            <span className="flex skew-x-[8deg] items-center gap-2">
              {compartiendo ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Share2 className="h-5 w-5" aria-hidden />}
              Compartir mi afiche
            </span>
          </motion.button>
        </div>
      )
  }
}

type Props = {
  dni: string
  anio?: number
  open: boolean
  onClose: () => void
}

export default function RewindStories({ dni, anio, open, onClose }: Props) {
  const [datos, setDatos] = useState<Rewind | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [indice, setIndice] = useState(0)
  const [pausado, setPausado] = useState(false)
  const [compartiendo, setCompartiendo] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [progreso, setProgreso] = useState(0)
  const apretado = useRef<number | null>(null)
  const pausadoRef = useRef(false)
  const quieto = useReducedMotion()
  useEffect(() => { pausadoRef.current = pausado }, [pausado])

  useEffect(() => {
    if (!open || !dni) return
    let cancelado = false
    setDatos(null)
    setError(null)
    setIndice(0)
    axios
      .get<Rewind>(`${process.env.NEXT_PUBLIC_BACKEND_URL}/api/rewind/${encodeURIComponent(dni)}`, { params: anio ? { anio } : {} })
      .then(res => { if (!cancelado) setDatos(res.data) })
      .catch(err => {
        if (cancelado) return
        setError(err?.response?.status === 404 ? "No encontramos a este alumno." : "No pudimos cargar el Rewind. Probá de nuevo en un rato.")
      })
    return () => { cancelado = true }
  }, [open, dni, anio])

  const slides = useMemo(() => (datos ? slidesDe(datos) : []), [datos])
  const ultimo = indice >= slides.length - 1

  const siguiente = useCallback(() => {
    setIndice(i => Math.min(i + 1, Math.max(0, slides.length - 1)))
  }, [slides.length])
  const anterior = useCallback(() => setIndice(i => Math.max(0, i - 1)), [])

  // Progreso de la barra y avance automático (el afiche final queda fijo).
  useEffect(() => {
    setProgreso(0)
    if (!datos || ultimo) return
    let raf = 0
    let acumulado = 0
    let previo = performance.now()
    const paso = (t: number) => {
      if (!pausadoRef.current) acumulado += t - previo
      previo = t
      const p = Math.min(1, acumulado / DURACION_MS)
      setProgreso(p)
      if (p >= 1) siguiente()
      else raf = requestAnimationFrame(paso)
    }
    raf = requestAnimationFrame(paso)
    return () => cancelAnimationFrame(raf)
  }, [indice, datos, ultimo, siguiente])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
      else if (e.key === "ArrowRight") siguiente()
      else if (e.key === "ArrowLeft") anterior()
    }
    window.addEventListener("keydown", onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      window.removeEventListener("keydown", onKey)
      document.body.style.overflow = overflow
    }
  }, [open, onClose, siguiente, anterior])

  const onCompartir = async () => {
    if (!datos) return
    setCompartiendo(true)
    try {
      const r = await compartirRewind(datos, display.style.fontFamily)
      if (r === "descargado") setAviso("Afiche descargado. Subilo a tus historias.")
    } catch {
      setAviso("No se pudo generar la imagen. Probá de nuevo.")
    } finally {
      setCompartiendo(false)
      setTimeout(() => setAviso(null), 3500)
    }
  }

  // Tap: tercio izquierdo vuelve, el resto avanza. Mantener apretado pausa.
  const onPointerDown = () => {
    apretado.current = performance.now()
    setPausado(true)
  }
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const fueToque = apretado.current !== null && performance.now() - apretado.current < 250
    apretado.current = null
    setPausado(false)
    if (!fueToque) return
    const rect = e.currentTarget.getBoundingClientRect()
    if (e.clientX - rect.left < rect.width / 3) anterior()
    else siguiente()
  }

  if (!open || typeof document === "undefined") return null

  const id = slides[indice]
  const naranja = id ? NARANJAS.includes(id) : false

  return createPortal(
    <div
      className={`fixed inset-0 z-[1400] flex items-center justify-center bg-black/95 selection:bg-brand-500 selection:text-black`}
      role="dialog"
      aria-modal="true"
      aria-label="Tu Rewind del año"
    >
      <div
        className="relative h-[100dvh] w-full overflow-hidden [container-type:inline-size] sm:h-[min(92dvh,860px)] sm:max-w-[430px] sm:rounded-[28px] sm:shadow-[0_30px_80px_-20px_rgba(255,106,0,0.35)]"
        style={{ background: PARED }}
      >
        {/* Pared del afiche: entra con un corte diagonal en el ángulo del rayo */}
        <AnimatePresence initial={false}>
          <motion.div
            key={`pared-${id ?? "carga"}`}
            className="absolute inset-0"
            initial={quieto ? { opacity: 0 } : { clipPath: "polygon(0 0, 0 0, -40% 100%, -40% 100%)" }}
            animate={quieto ? { opacity: 1 } : { clipPath: "polygon(0 0, 140% 0, 100% 100%, -40% 100%)" }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            style={{ background: naranja ? NARANJA : PARED }}
          >
            {/* Rayado del puño en la parte superior, desvaneciéndose hacia el texto */}
            <div
              className="absolute inset-x-0 top-0 h-[58%]"
              style={{
                backgroundImage: rayado(naranja ? "rgba(11,11,12,0.16)" : "rgba(255,106,0,0.2)"),
                maskImage: "linear-gradient(to bottom, black 20%, transparent 100%)",
                WebkitMaskImage: "linear-gradient(to bottom, black 20%, transparent 100%)",
              }}
            />
          </motion.div>
        </AnimatePresence>

        {/* Progreso: un segmento por afiche */}
        {slides.length > 0 && (
          <div className="absolute inset-x-4 top-3 z-20 flex gap-1" aria-hidden>
            {slides.map((_, i) => (
              <div key={i} className="h-[3px] flex-1 -skew-x-[20deg] overflow-hidden" style={{ background: naranja ? "rgba(11,11,12,0.25)" : "rgba(255,255,255,0.22)" }}>
                <div
                  className="h-full"
                  style={{
                    background: naranja ? PARED : "#ffffff",
                    width: i < indice ? "100%" : i === indice ? `${(ultimo ? 1 : progreso) * 100}%` : "0%",
                  }}
                />
              </div>
            ))}
          </div>
        )}

        <div className="absolute inset-x-4 top-6 z-20 flex items-center justify-between">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/gymspace-titulo.png"
            alt="Gymspace"
            className="h-4 w-auto select-none"
            style={naranja ? { filter: "brightness(0)" } : undefined}
            draggable={false}
          />
          <button
            onClick={onClose}
            aria-label="Cerrar"
            className={`-mr-2 rounded-full p-2 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${naranja ? "text-black hover:bg-black/10 focus-visible:outline-black" : "text-white hover:bg-white/10 focus-visible:outline-white"}`}
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        {/* Flechas en escritorio */}
        {datos && indice > 0 && (
          <button onClick={anterior} aria-label="Afiche anterior" className="absolute -left-14 top-1/2 z-20 hidden -translate-y-1/2 rounded-full bg-white/10 p-2.5 text-white transition hover:bg-white/20 sm:block">
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}
        {datos && !ultimo && (
          <button onClick={siguiente} aria-label="Afiche siguiente" className="absolute -right-14 top-1/2 z-20 hidden -translate-y-1/2 rounded-full bg-white/10 p-2.5 text-white transition hover:bg-white/20 sm:block">
            <ChevronRight className="h-5 w-5" />
          </button>
        )}

        <div
          className="absolute inset-0 z-10 select-none px-7 pb-9 pt-16 font-quicksand"
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerLeave={() => { apretado.current = null; setPausado(false) }}
        >
          {!datos && !error && (
            <div className="flex h-full flex-col items-start justify-end gap-4 text-white">
              <Loader2 className="h-8 w-8 animate-spin text-brand-500" aria-hidden />
              <p className={`${FD} text-3xl font-bold uppercase italic`}>Armando tu cartelera…</p>
            </div>
          )}
          {error && (
            <div className="flex h-full flex-col items-start justify-end gap-5 text-white">
              <p className="text-xl font-semibold">{error}</p>
              <button
                onClick={onClose}
                onPointerUp={e => e.stopPropagation()}
                className={`${FD} -skew-x-[8deg] px-6 py-3 font-bold uppercase italic text-black`}
                style={{ background: NARANJA }}
              >
                <span className="inline-block skew-x-[8deg]">Cerrar</span>
              </button>
            </div>
          )}
          {datos && id && (
            <AnimatePresence mode="wait">
              <motion.div
                key={id}
                className="h-full"
                initial={{ opacity: 1 }}
                exit={{ opacity: 0, transition: { duration: 0.15 } }}
              >
                <Afiche id={id} r={datos} onCompartir={onCompartir} compartiendo={compartiendo} />
              </motion.div>
            </AnimatePresence>
          )}
        </div>

        <AnimatePresence>
          {aviso && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              role="status"
              className="absolute inset-x-6 bottom-6 z-30 bg-white px-4 py-3 text-center text-sm font-bold text-black shadow-[0_10px_30px_-10px_rgba(0,0,0,0.6)]"
            >
              {aviso}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>,
    document.body,
  )
}
