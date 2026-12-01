"use client"

// Rewind anual, versión "Reloj del box": cada dato corre en un reloj LED de pared y frena en su valor.
import { useEffect, useState } from "react"
import { createPortal } from "react-dom"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { X, Share2, Loader2, ChevronLeft, ChevronRight } from "lucide-react"
import {
  Rewind, SlideId, primerNombre, formatNumero, mesCorto, fechaDiaMes,
  textoAntiguedad, fraseComparacion, fraseSesiones,
} from "@/lib/rewind"
import {
  LED_ON, LED_OFF, PANEL, DIG_H, SEGMENTOS, segmentosDe, anchoCelda, anchoSegmentos, ESPACIO, SESGO, columnasMatriz,
} from "./led"
import { useRewindStories } from "./useRewindStories"
import { compartirRewindReloj } from "./shareImageReloj"

const RUEDA_MS = 900
const EASE = [0.16, 1, 0.3, 1] as const
const MESES_LARGOS = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"]

// Los dígitos ruedan como cronómetro y se clavan en el valor final.
function useRodillo(final: string, activo: boolean) {
  const [txt, setTxt] = useState(activo ? final.replace(/\d/g, "0") : final)
  useEffect(() => {
    if (!activo) { setTxt(final); return }
    const inicio = performance.now()
    const id = setInterval(() => {
      if (performance.now() - inicio >= RUEDA_MS) {
        setTxt(final)
        clearInterval(id)
      } else {
        setTxt(final.replace(/\d/g, () => String(Math.floor(Math.random() * 10))))
      }
    }, 55)
    return () => clearInterval(id)
  }, [final, activo])
  return txt
}

// Display de 7 segmentos. `alto` en cqw; se achica si no entra en `anchoMax` cqw.
function Display7({ texto, alto, anchoMax = 86, rodar = true, color = LED_ON }: { texto: string; alto: number; anchoMax?: number; rodar?: boolean; color?: string }) {
  const quieto = useReducedMotion()
  const mostrado = useRodillo(texto, rodar && !quieto)
  const offset = DIG_H * SESGO
  const w = anchoSegmentos(texto) + offset
  const h = Math.min(alto, (anchoMax * DIG_H) / w)
  let x = 0
  return (
    <svg
      role="img"
      aria-label={texto}
      viewBox={`0 0 ${w} ${DIG_H}`}
      style={{ height: `${h}cqw`, width: `${(h * w) / DIG_H}cqw`, filter: `drop-shadow(0 0 ${h / 6}px rgba(255,106,0,0.45))` }}
    >
      <g transform={`translate(${offset} 0) skewX(-7)`}>
        {[...mostrado].map((c, i) => {
          const cx = x
          x += anchoCelda(c) + ESPACIO
          if (c === "." || c === ",") return <circle key={i} cx={cx + 9} cy={98} r={6.5} fill={color} />
          if (c === ":") {
            return (
              <g key={i} className="animate-[parpadeo_1s_steps(1)_infinite]">
                <circle cx={cx + 12} cy={34} r={6.5} fill={color} />
                <circle cx={cx + 12} cy={72} r={6.5} fill={color} />
              </g>
            )
          }
          const on = segmentosDe(c)
          return (
            <g key={i} transform={`translate(${cx} 0)`}>
              {Object.entries(SEGMENTOS).map(([s, pts]) => (
                <polygon key={s} points={pts.map(p => p.join(",")).join(" ")} fill={on.includes(s) ? color : LED_OFF} />
              ))}
            </g>
          )
        })}
      </g>
    </svg>
  )
}

// Texto en matriz de puntos 5x7: se enciende columna a columna.
function Matriz({ texto, alto, anchoMax = 86, delay = 0.1, color = LED_ON }: { texto: string; alto: number; anchoMax?: number; delay?: number; color?: string }) {
  const quieto = useReducedMotion()
  const cols = columnasMatriz(texto)
  const P = 10
  const w = cols.length * P
  const H = 7 * P
  const h = Math.min(alto, (anchoMax * H) / w)
  return (
    <motion.svg
      role="img"
      aria-label={texto}
      viewBox={`0 0 ${w} ${H}`}
      initial={quieto ? false : { clipPath: "inset(0 100% 0 0)" }}
      animate={{ clipPath: "inset(0 0% 0 0)" }}
      transition={{ duration: Math.min(1.1, 0.05 * cols.length), delay, ease: "linear" }}
      style={{ height: `${h}cqw`, width: `${(h * w) / H}cqw`, filter: `drop-shadow(0 0 ${h / 8}px rgba(255,106,0,0.4))` }}
    >
      {cols.map((col, x) =>
        col.map((on, y) => (
          <circle key={`${x}-${y}`} cx={x * P + P / 2} cy={y * P + P / 2} r={P * 0.38} fill={on ? color : LED_OFF} />
        )),
      )}
    </motion.svg>
  )
}

// Gráfico de columnas de LEDs (10 puntos por columna).
function ColumnasLED({ valores, etiquetas, destacado }: { valores: number[]; etiquetas: string[]; destacado: number }) {
  const max = Math.max(1, ...valores)
  const N = 10
  return (
    <div className="flex w-full items-end gap-[3%]" role="img" aria-label={etiquetas.map((e, i) => `${e}: ${valores[i]}`).join(", ")}>
      {valores.map((v, i) => {
        const encendidos = v ? Math.max(1, Math.round((v / max) * N)) : 0
        const top = i === destacado
        return (
          <div key={i} className="flex flex-1 flex-col items-center gap-1.5">
            <div className="flex w-full flex-col-reverse items-center gap-[3px]">
              {Array.from({ length: N }, (_, k) => (
                <motion.span
                  key={k}
                  initial={{ backgroundColor: LED_OFF }}
                  animate={{ backgroundColor: k < encendidos ? (top ? LED_ON : "rgba(255,106,0,0.42)") : LED_OFF }}
                  transition={{ duration: 0.12, delay: 0.3 + k * 0.06 + i * 0.015 }}
                  className="block aspect-square w-full max-w-[12px] rounded-full"
                  style={top && k < encendidos ? { boxShadow: "0 0 6px rgba(255,106,0,0.7)" } : undefined}
                />
              ))}
            </div>
            <span className={`text-[10px] font-bold uppercase ${top ? "text-brand-400" : "text-white/45"}`}>{etiquetas[i]}</span>
          </div>
        )
      })}
    </div>
  )
}

// Bisel del reloj con rejilla de puntos; destella cuando el número se clava.
function Panel({ modo, children, destello = true }: { modo: string; children: React.ReactNode; destello?: boolean }) {
  const quieto = useReducedMotion()
  return (
    <div
      className="relative w-full overflow-hidden rounded-2xl border border-white/[0.07] px-[6cqw] pb-[6cqw] pt-[4cqw] shadow-[inset_0_2px_0_rgba(255,255,255,0.04),0_18px_40px_-18px_rgba(0,0,0,0.9)]"
      style={{
        background: PANEL,
        backgroundImage: "radial-gradient(circle, rgba(255,255,255,0.055) 1px, transparent 1.3px)",
        backgroundSize: "7px 7px",
      }}
    >
      <div className="mb-[3cqw] flex justify-end">
        <Matriz texto={modo} alto={3.2} delay={0} color="rgba(255,106,0,0.75)" />
      </div>
      <div className="flex flex-col items-center gap-[3cqw]">{children}</div>
      {destello && !quieto && (
        <motion.div
          className="pointer-events-none absolute inset-0"
          style={{ background: "radial-gradient(70% 60% at 50% 55%, rgba(255,106,0,0.32), transparent 70%)" }}
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 1, 0] }}
          transition={{ duration: 0.55, delay: RUEDA_MS / 1000, times: [0, 0.2, 1] }}
        />
      )}
    </div>
  )
}

// Lecturas secundarias del reloj, separadas por filetes.
function Lecturas({ items, delay = 1.1 }: { items: { t: string; v: string; led?: boolean }[]; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay, ease: EASE }}
      className="grid w-full divide-x divide-white/10 border-y border-white/10"
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
    >
      {items.map(it => (
        <div key={it.t} className="flex min-w-0 flex-col gap-1.5 px-3 py-3 first:pl-0">
          <span className="truncate text-[11px] font-bold uppercase tracking-wider text-white/60">{it.t}</span>
          {it.led
            ? <Display7 texto={it.v} alto={7} anchoMax={24} rodar={false} />
            : <span className="truncate text-lg font-bold text-white">{it.v}</span>}
        </div>
      ))}
    </motion.div>
  )
}

function Unidad({ children, delay = 1 }: { children: React.ReactNode; delay?: number }) {
  return (
    <motion.p
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay, ease: EASE }}
      className="text-[clamp(1.5rem,7.5cqw,2.1rem)] font-bold leading-tight text-white"
    >
      {children}
    </motion.p>
  )
}

function Frase({ children, delay = 1.15 }: { children: React.ReactNode; delay?: number }) {
  return (
    <motion.p
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5, delay }}
      className="max-w-[32ch] text-base font-medium leading-snug text-white/75"
    >
      {children}
    </motion.p>
  )
}

const pad2 = (n: number) => String(n).padStart(2, "0")

function Serie({ id, r, onCompartir, compartiendo }: { id: SlideId; r: Rewind; onCompartir: () => void; compartiendo: boolean }) {
  const nombre = primerNombre(r.nombre)

  switch (id) {
    case "intro":
      return (
        <>
          <Panel modo="REWIND">
            <Display7 texto={String(r.anio)} alto={30} />
            {nombre && <Matriz texto={nombre} alto={9} delay={RUEDA_MS / 1000 + 0.1} />}
          </Panel>
          <Unidad>{nombre ? `${nombre}, este` : "Este"} es tu año en el reloj del gym.</Unidad>
          <Frase>Cada dato es una serie. Tocá para arrancar.</Frase>
        </>
      )

    case "vacio":
      return (
        <>
          <Panel modo="PAUSA" destello={false}>
            <Display7 texto="000" alto={30} rodar={false} color={LED_OFF} />
          </Panel>
          <Unidad delay={0.3}>Este año el reloj no corrió.</Unidad>
          <Frase delay={0.5}>Marcá tu asistencia cada vez que vengas y el próximo Rewind va a estar lleno de series.</Frase>
        </>
      )

    case "sesiones":
      return (
        <>
          <Panel modo="TOTAL">
            <Display7 texto={String(r.totalSesiones)} alto={34} />
          </Panel>
          <Unidad>{r.totalSesiones === 1 ? "entrenamiento" : "entrenamientos"} en {r.anio}</Unidad>
          <Frase>{fraseSesiones(r.totalSesiones)}</Frase>
          <Lecturas
            items={[
              { t: "Horas aprox.", v: String(r.horasAprox), led: true },
              { t: "Por semana", v: String(r.promedioSemanal).replace(",", "."), led: true },
              ...(r.primeraSesion ? [{ t: "Primer día", v: fechaDiaMes(r.primeraSesion) }] : []),
            ]}
          />
        </>
      )

    case "meses":
      return (
        <>
          <Panel modo="MES">
            <Matriz texto={r.mejorMes?.nombre ?? ""} alto={13} delay={0.15} />
            <ColumnasLED valores={r.porMes} etiquetas={r.porMes.map((_, i) => mesCorto(i))} destacado={r.mejorMes?.mes ?? -1} />
          </Panel>
          <Unidad delay={0.9}>tu mes más fuerte</Unidad>
          <Frase delay={1}>Viniste {r.mejorMes?.sesiones} veces en {r.mejorMes?.nombre?.toLowerCase()}.</Frase>
        </>
      )

    case "racha":
      return (
        <>
          <Panel modo="RACHA">
            <Display7 texto={String(r.rachaSemanas)} alto={38} />
          </Panel>
          <Unidad>semanas seguidas</Unidad>
          <Frase>Tu racha más larga, sin aflojar ni una semana.</Frase>
          {r.rachaDias >= 3 && <Lecturas items={[{ t: "Días seguidos", v: String(r.rachaDias), led: true }]} />}
        </>
      )

    case "horario":
      return (
        <>
          <Panel modo="HORA">
            <Display7 texto={`${pad2(r.horaFavorita?.hora ?? 0)}:00`} alto={28} />
            <Matriz texto={r.franja?.nombre ?? ""} alto={8} delay={RUEDA_MS / 1000 + 0.1} />
          </Panel>
          <Unidad>tu hora en el gym</Unidad>
          <Frase>{r.franja?.frase}.</Frase>
          {r.horaFavorita && <Lecturas items={[{ t: "Veces a esa hora", v: String(r.horaFavorita.sesiones), led: true }]} />}
        </>
      )

    case "dia": {
      const orden = [1, 2, 3, 4, 5, 6, 0]
      const plural = r.diaFavorito?.nombre === "Sábado" || r.diaFavorito?.nombre === "Domingo"
      return (
        <>
          <Panel modo="DIA">
            <Matriz texto={r.diaFavorito?.nombre ?? ""} alto={13} delay={0.15} />
            <ColumnasLED
              valores={orden.map(i => r.porDiaSemana[i])}
              etiquetas={["lun", "mar", "mié", "jue", "vie", "sáb", "dom"]}
              destacado={orden.indexOf(r.diaFavorito?.dia ?? -1)}
            />
          </Panel>
          <Unidad delay={0.9}>los {(r.diaFavorito?.nombre ?? "").toLowerCase()}{plural ? "s" : ""} son tuyos</Unidad>
          <Frase delay={1}>Viniste {r.diaFavorito?.sesiones} veces ese día de la semana.</Frase>
        </>
      )
    }

    case "comparacion":
      return (
        <>
          <Panel modo="TOP">
            <div className="flex items-start gap-[2cqw]">
              <Display7 texto={String(r.comparacion.percentil)} alto={34} anchoMax={60} />
              <Matriz texto="%" alto={12} delay={RUEDA_MS / 1000} />
            </div>
          </Panel>
          <Unidad>entrenaste más que el {r.comparacion.percentil}% del gym</Unidad>
          <Frase>{fraseComparacion(r.comparacion.percentil)}.</Frase>
          <Lecturas
            items={[
              { t: "Tu puesto", v: `#${r.comparacion.puesto} de ${formatNumero(r.comparacion.totalAlumnos)}` },
              { t: "Total del gym", v: formatNumero(r.comparacion.totalSesionesGym) },
            ]}
          />
        </>
      )

    case "clases":
      return (
        <>
          <Panel modo="CLASES">
            <Display7 texto={String(r.clases.total)} alto={34} />
          </Panel>
          <Unidad>clases en El Club</Unidad>
          <motion.ol
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.1 }}
            className="w-full border-t border-white/10"
          >
            {r.clases.top.map((c, i) => (
              <motion.li
                key={c.nombre}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.4, delay: 1.15 + i * 0.1, ease: EASE }}
                className="flex items-center gap-3 border-b border-white/10 py-2.5"
              >
                <Display7 texto={String(i + 1)} alto={6} rodar={false} color={i === 0 ? LED_ON : "rgba(255,106,0,0.5)"} />
                <span className={`min-w-0 flex-1 truncate font-bold ${i === 0 ? "text-lg text-white" : "text-base text-white/80"}`}>{c.nombre}</span>
                <span className="text-sm font-semibold tabular-nums text-white/60">{c.veces}</span>
              </motion.li>
            ))}
          </motion.ol>
        </>
      )

    case "gymcoins":
      return (
        <>
          <Panel modo="COINS">
            <Display7 texto={String(r.gymcoins)} alto={30} />
          </Panel>
          <Unidad>gymcoins ganadas</Unidad>
          <Frase>Cada vez que viniste y cada plan que renovaste, sumaste.</Frase>
        </>
      )

    case "trayectoria": {
      const [y, m] = (r.miembroDesde ?? "").split("-").map(Number)
      return (
        <>
          {r.miembroDesde && (
            <Panel modo="DESDE">
              <Matriz texto={MESES_LARGOS[m - 1] ?? ""} alto={10} delay={0.1} />
              <Display7 texto={String(y)} alto={26} />
            </Panel>
          )}
          <Unidad>{textoAntiguedad(r.miembroDesde)}</Unidad>
          {r.planes.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 1.15, ease: EASE }}
              className="flex w-full flex-wrap items-center gap-2"
            >
              <span className="w-full text-[11px] font-bold uppercase tracking-wider text-white/60">
                {r.planes.length > 1 ? "Tus planes este año" : "Tu plan este año"}
              </span>
              {r.planes.map((p, i) => (
                <span key={i} className="flex items-center gap-2">
                  {i > 0 && <ChevronRight className="h-4 w-4 text-white/40" aria-hidden />}
                  <span
                    className={`rounded-md px-2.5 py-1 text-sm font-bold ${i === r.planes.length - 1 ? "text-black" : "border border-white/15 text-white"}`}
                    style={i === r.planes.length - 1 ? { background: LED_ON } : undefined}
                  >
                    {p}
                  </span>
                </span>
              ))}
            </motion.div>
          )}
        </>
      )
    }

    case "resumen":
      return (
        <>
          <Panel modo="FINAL">
            {nombre && <Matriz texto={nombre} alto={9} delay={0.1} />}
            <Display7 texto={String(r.totalSesiones)} alto={26} />
            <span className="-mt-[1cqw] text-sm font-bold uppercase tracking-wider text-white/70">entrenamientos en {r.anio}</span>
          </Panel>
          <Lecturas
            delay={0.9}
            items={[
              { t: "Racha", v: `${r.rachaSemanas} sem.` },
              { t: "Hora", v: `${pad2(r.horaFavorita?.hora ?? 0)} hs` },
              { t: "Top", v: `${r.comparacion.percentil}%` },
            ]}
          />
          <Lecturas
            delay={1}
            items={[
              { t: "Mejor mes", v: r.mejorMes?.nombre ?? "—" },
              { t: "Día", v: r.diaFavorito?.nombre ?? "—" },
            ]}
          />
          <motion.button
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 1.2, ease: EASE }}
            onPointerDown={e => e.stopPropagation()}
            onPointerUp={e => e.stopPropagation()}
            onClick={onCompartir}
            disabled={compartiendo}
            className="mt-1 flex w-full items-center justify-center gap-2 rounded-xl py-4 text-lg font-bold text-black shadow-[0_10px_30px_-10px_rgba(255,106,0,0.7)] transition hover:brightness-110 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white disabled:opacity-70"
            style={{ background: LED_ON }}
          >
            {compartiendo ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Share2 className="h-5 w-5" aria-hidden />}
            Compartir mi tablero
          </motion.button>
        </>
      )
  }
}

type Props = { dni: string; anio?: number; open: boolean; onClose: () => void }

export default function RewindReloj({ dni, anio, open, onClose }: Props) {
  const { datos, error, slides, indice, ultimo, progreso, siguiente, anterior, gestos } = useRewindStories({ dni, anio, open, onClose })
  const [compartiendo, setCompartiendo] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)

  const onCompartir = async () => {
    if (!datos) return
    setCompartiendo(true)
    try {
      const r = await compartirRewindReloj(datos)
      if (r === "descargado") setAviso("Tablero descargado. Subilo a tus historias.")
    } catch {
      setAviso("No se pudo generar la imagen. Probá de nuevo.")
    } finally {
      setCompartiendo(false)
      setTimeout(() => setAviso(null), 3500)
    }
  }

  if (!open || typeof document === "undefined") return null
  const id = slides[indice]

  return createPortal(
    <div
      className="fixed inset-0 z-[1400] flex items-center justify-center bg-black/95 font-quicksand selection:bg-brand-500 selection:text-black"
      role="dialog"
      aria-modal="true"
      aria-label="Tu Rewind del año"
    >
      <style>{`@keyframes parpadeo { 50% { opacity: .15 } }`}</style>
      <div
        className="relative flex h-[100dvh] w-full flex-col overflow-hidden [container-type:inline-size] sm:h-[min(92dvh,860px)] sm:max-w-[430px] sm:rounded-[28px] sm:border sm:border-white/10"
        style={{ background: "#0a0a0a" }}
      >
        {/* Cabecera: logo, serie actual y cerrar */}
        <div className="relative z-20 flex items-center gap-3 px-5 pt-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/Gymspace-logo-png.png" alt="Gymspace" className="h-8 w-8 select-none" draggable={false} />
          <span className="text-sm font-bold uppercase tracking-wider text-white/80 tabular-nums">
            {slides.length > 0 ? `Serie ${pad2(indice + 1)}/${pad2(slides.length)}` : "Rewind"}
          </span>
          <button
            onClick={onClose}
            aria-label="Cerrar"
            className="ml-auto -mr-2 rounded-full p-2 text-white transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        {/* Progreso: un tramo de LEDs por serie */}
        {slides.length > 0 && (
          <div className="relative z-20 mt-3 flex gap-1.5 px-5" aria-hidden>
            {slides.map((_, i) => (
              <div key={i} className="h-1 flex-1 overflow-hidden rounded-full" style={{ background: LED_OFF }}>
                <div
                  className="h-full rounded-full"
                  style={{
                    background: LED_ON,
                    boxShadow: i === indice ? "0 0 6px rgba(255,106,0,0.8)" : undefined,
                    width: i < indice ? "100%" : i === indice ? `${(ultimo ? 1 : progreso) * 100}%` : "0%",
                  }}
                />
              </div>
            ))}
          </div>
        )}

        {/* Flechas en escritorio */}
        {datos && indice > 0 && (
          <button onClick={anterior} aria-label="Serie anterior" className="absolute -left-14 top-1/2 z-20 hidden -translate-y-1/2 rounded-full bg-white/10 p-2.5 text-white transition hover:bg-white/20 sm:block">
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}
        {datos && !ultimo && (
          <button onClick={siguiente} aria-label="Serie siguiente" className="absolute -right-14 top-1/2 z-20 hidden -translate-y-1/2 rounded-full bg-white/10 p-2.5 text-white transition hover:bg-white/20 sm:block">
            <ChevronRight className="h-5 w-5" />
          </button>
        )}

        <div className="relative z-10 min-h-0 flex-1 select-none px-5 pb-8 pt-5" {...gestos}>
          {!datos && !error && (
            <div className="flex h-full flex-col justify-center gap-6">
              <Panel modo="CARGA" destello={false}>
                <Display7 texto="--:--" alto={24} rodar={false} />
              </Panel>
              <p className="flex items-center gap-2 text-lg font-semibold text-white/80">
                <Loader2 className="h-5 w-5 animate-spin text-brand-500" aria-hidden /> Poniendo el reloj en cero…
              </p>
            </div>
          )}
          {error && (
            <div className="flex h-full flex-col justify-center gap-5 text-white">
              <Panel modo="ERROR" destello={false}>
                <Display7 texto="--" alto={24} rodar={false} />
              </Panel>
              <p className="text-lg font-semibold">{error}</p>
              <button
                onClick={onClose}
                onPointerUp={e => e.stopPropagation()}
                className="self-start rounded-xl px-6 py-3 font-bold text-black"
                style={{ background: LED_ON }}
              >
                Cerrar
              </button>
            </div>
          )}
          {datos && id && (
            <AnimatePresence mode="wait">
              <motion.div
                key={id}
                className="flex h-full flex-col justify-center gap-5"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
              >
                <Serie id={id} r={datos} onCompartir={onCompartir} compartiendo={compartiendo} />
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
              className="absolute inset-x-6 bottom-6 z-30 rounded-xl bg-white px-4 py-3 text-center text-sm font-bold text-black shadow-[0_10px_30px_-10px_rgba(0,0,0,0.6)]"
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
