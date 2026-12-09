"use client"

// Rewind anual, versión "La repetición": el año pasa como una transmisión deportiva,
// con marcador fijo arriba, gráficos de estadística y zócalos que entran de costado.
import { useEffect, useState } from "react"
import { createPortal } from "react-dom"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { X, Share2, Loader2, ChevronLeft, ChevronRight, RotateCcw, Sunrise, Sun, Sunset, Moon } from "lucide-react"
import {
  Rewind, SlideId, primerNombre, formatNumero, mesCorto, fechaMesAnio, fechaDiaMes,
  textoAntiguedad, fraseComparacion, fraseSesiones,
} from "@/lib/rewind"
import { useRewindStories } from "./useRewindStories"
import { compartirRewindRepeticion, filasEstadisticas, INSTAGRAM, DORADO_REWIND } from "./shareImageRepeticion"
import { condensada } from "./fuentes"

// Ícono de Instagram igual al de la imagen para compartir.
function IconoInstagram() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
      <rect x="2" y="2" width="20" height="20" rx="6" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="18" cy="6" r="1.3" fill="currentColor" stroke="none" />
    </svg>
  )
}

const FC = condensada.className

const NARANJA = "#ff6a00"
const FONDO = "#0d0d0f"
const BLOQUE = "#1c1c1f"
const EASE = [0.16, 1, 0.3, 1] as const
const CORTINA_S = 0.6
// El gráfico nuevo se monta cuando la cortina tapa la pantalla (ver exit); ENTRA es el retardo base desde ahí.
const TAPA = CORTINA_S * 0.5
const ENTRA = 0.1

const ICONO_FRANJA = { madrugador: Sunrise, mediodia: Sun, tarde: Sunset, nocturno: Moon } as const
const NOMBRE_FRANJA: Record<string, string> = { madrugador: "Madrugador", mediodia: "Mediodía", tarde: "Tarde", nocturno: "Nocturno" }

function useContador(valor: number, delay: number) {
  const quieto = useReducedMotion()
  const [n, setN] = useState(quieto ? valor : 0)
  useEffect(() => {
    if (quieto) { setN(valor); return }
    let raf = 0
    const t0 = performance.now() + delay * 1000
    const paso = (t: number) => {
      const p = Math.max(0, Math.min(1, (t - t0) / 1100))
      setN(p >= 1 ? valor : Math.round(valor * (1 - Math.pow(2, -10 * p))))
      if (p < 1) raf = requestAnimationFrame(paso)
    }
    raf = requestAnimationFrame(paso)
    return () => cancelAnimationFrame(raf)
  }, [valor, delay, quieto])
  return n
}

// Número grande de gráfica deportiva, ajustado al ancho.
function Cifra({ valor, sufijo = "", prefijo = "", max = 46, color = "#fff", delay = ENTRA + 0.1 }: { valor: number; sufijo?: string; prefijo?: string; max?: number; color?: string; delay?: number }) {
  const n = useContador(valor, delay)
  const final = `${prefijo}${formatNumero(valor)}${sufijo}`
  const size = Math.min(max, 88 / (0.5 * Math.max(1, final.length)))
  return (
    <motion.p
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay, ease: EASE }}
      className={`${FC} font-extrabold leading-[0.85] tabular-nums tracking-[-0.01em]`}
      style={{ fontSize: `${size}cqw`, color }}
    >
      {prefijo}{formatNumero(n)}{sufijo}
    </motion.p>
  )
}

// Rótulo de gráfico (título de la placa de estadística).
function Rotulo({ children, delay = ENTRA }: { children: React.ReactNode; delay?: number }) {
  return (
    <motion.p
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.4, delay, ease: EASE }}
      className={`${FC} text-[clamp(1.3rem,6.5cqw,1.9rem)] font-bold uppercase leading-none tracking-wide text-white/90`}
    >
      {children}
    </motion.p>
  )
}

// Tabla de estadísticas de transmisión: etiqueta a la izquierda, valor a la derecha.
function Tabla({ filas, delay = ENTRA + 0.45 }: { filas: [string, string][]; delay?: number }) {
  return (
    <div className="w-full">
      {filas.map(([t, v], i) => (
        <motion.div
          key={t}
          initial={{ opacity: 0, x: -24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.45, delay: delay + i * 0.07, ease: EASE }}
          className="flex items-center justify-between gap-4 px-3 py-2"
          style={{ background: i % 2 ? "transparent" : "rgba(255,255,255,0.045)" }}
        >
          <span className="text-sm font-semibold text-white/70">{t}</span>
          <span className={`${FC} text-2xl font-bold tabular-nums text-white`}>{v}</span>
        </motion.div>
      ))}
    </div>
  )
}

// Barras verticales de gráfica deportiva.
function Barras({ valores, etiquetas, destacado }: { valores: number[]; etiquetas: string[]; destacado: number }) {
  const max = Math.max(1, ...valores)
  return (
    <div className="flex h-44 w-full items-end gap-[2%]" role="img" aria-label={etiquetas.map((e, i) => `${e}: ${valores[i]}`).join(", ")}>
      {valores.map((v, i) => {
        const top = i === destacado
        return (
          <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
            <motion.span
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: ENTRA + 0.6 + i * 0.03 }}
              className={`${FC} text-sm font-bold tabular-nums ${top ? "text-brand-400" : "text-white/55"}`}
            >
              {v || ""}
            </motion.span>
            <motion.div
              initial={{ scaleY: 0 }}
              animate={{ scaleY: 1 }}
              transition={{ duration: 0.7, delay: ENTRA + 0.15 + i * 0.035, ease: EASE }}
              className="w-full origin-bottom"
              style={{ height: `${(v / max) * 100}%`, minHeight: v ? 3 : 0, background: top ? NARANJA : "rgba(255,255,255,0.2)" }}
            />
            <span className={`${FC} text-xs font-bold uppercase ${top ? "text-brand-400" : "text-white/50"}`}>{etiquetas[i]}</span>
          </div>
        )
      })}
    </div>
  )
}

// Barras horizontales de "posesión" (reparto por franja horaria).
function Reparto({ items, destacado }: { items: { id: string; nombre: string; valor: number }[]; destacado?: string }) {
  const total = Math.max(1, items.reduce((s, i) => s + i.valor, 0))
  return (
    <div className="flex w-full flex-col gap-2">
      {items.map((it, i) => {
        const top = it.id === destacado
        const pct = Math.round((it.valor / total) * 100)
        return (
          <div key={it.id} className="flex items-center gap-3">
            <span className={`${FC} w-[28%] shrink-0 text-base font-bold uppercase ${top ? "text-white" : "text-white/60"}`}>{it.nombre}</span>
            <div className="h-5 flex-1" style={{ background: "rgba(255,255,255,0.06)" }}>
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.7, delay: ENTRA + 0.3 + i * 0.08, ease: EASE }}
                className="h-full origin-left"
                style={{ width: `${pct}%`, background: top ? NARANJA : "rgba(255,255,255,0.28)" }}
              />
            </div>
            <span className={`${FC} w-10 text-right text-lg font-bold tabular-nums ${top ? "text-brand-400" : "text-white/60"}`}>{pct}%</span>
          </div>
        )
      })}
    </div>
  )
}

// Cara a cara: vos contra el promedio del gym.
function CaraACara({ vos, promedio, nombre }: { vos: number; promedio: number; nombre: string }) {
  const max = Math.max(vos, promedio, 1)
  const filas = [
    { t: nombre || "Vos", v: vos, top: true },
    { t: "Promedio del gym", v: promedio, top: false },
  ]
  return (
    <div className="flex w-full flex-col gap-3">
      {filas.map((f, i) => (
        <div key={f.t}>
          <div className="mb-1 flex items-baseline justify-between">
            <span className={`${FC} text-lg font-bold uppercase ${f.top ? "text-white" : "text-white/60"}`}>{f.t}</span>
            <span className={`${FC} text-2xl font-extrabold tabular-nums ${f.top ? "text-brand-400" : "text-white/60"}`}>{formatNumero(f.v)}</span>
          </div>
          <div className="h-3" style={{ background: "rgba(255,255,255,0.06)" }}>
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.8, delay: ENTRA + 0.5 + i * 0.12, ease: EASE }}
              className="h-full origin-left"
              style={{ width: `${(f.v / max) * 100}%`, background: f.top ? NARANJA : "rgba(255,255,255,0.3)" }}
            />
          </div>
        </div>
      ))}
    </div>
  )
}

type Zocalo = { titulo: string; bajada?: string }

// Zócalo: barra naranja que entra de costado y tira oscura con la bajada.
function ZocaloTV({ z }: { z: Zocalo }) {
  const quieto = useReducedMotion()
  return (
    <div className="w-full" aria-live="polite">
      <motion.div
        initial={quieto ? false : { clipPath: "inset(0 100% 0 0)" }}
        animate={{ clipPath: "inset(0 0% 0 0)" }}
        transition={{ duration: 0.5, delay: ENTRA + 0.55, ease: EASE }}
        className="flex items-stretch"
      >
        <span className="w-1.5 shrink-0 bg-white" aria-hidden />
        <p
          className={`${FC} min-w-0 flex-1 px-3 py-1.5 text-[clamp(1.35rem,7cqw,2rem)] font-extrabold uppercase leading-tight text-black`}
          style={{ background: NARANJA }}
        >
          {z.titulo}
        </p>
      </motion.div>
      {z.bajada && (
        <motion.p
          initial={quieto ? false : { clipPath: "inset(0 100% 0 0)" }}
          animate={{ clipPath: "inset(0 0% 0 0)" }}
          transition={{ duration: 0.5, delay: ENTRA + 0.72, ease: EASE }}
          className="ml-1.5 px-3 py-2 text-[15px] font-semibold leading-snug text-white"
          style={{ background: BLOQUE }}
        >
          {z.bajada}
        </motion.p>
      )}
    </div>
  )
}

function contenido(id: SlideId, r: Rewind, onCompartir: () => void, compartiendo: boolean): { grafico: React.ReactNode; zocalo?: Zocalo } {
  const nombre = primerNombre(r.nombre)
  const nombreCompleto = r.nombre.trim().toUpperCase()
  const promedio = r.comparacion.totalAlumnos ? Math.round(r.comparacion.totalSesionesGym / r.comparacion.totalAlumnos) : 0

  switch (id) {
    case "intro":
      return {
        grafico: (
          <div className="flex flex-col gap-2">
            <motion.p
              initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: ENTRA + 0.1, ease: EASE }}
              className={`${FC} text-[30cqw] font-extrabold uppercase leading-[0.8] text-white`}
            >
              Rewind
            </motion.p>
            <motion.p
              initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: ENTRA + 0.2, ease: EASE }}
              className={`${FC} text-[30cqw] font-extrabold leading-[0.8] tabular-nums text-brand-500`}
            >
              {r.anio}
            </motion.p>
            <motion.p
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: ENTRA + 0.45 }}
              className="mt-3 text-lg font-semibold text-white/80"
            >
              La repetición de tu año en el gym. Tocá para seguir.
            </motion.p>
          </div>
        ),
        zocalo: { titulo: nombreCompleto || "Tu año", bajada: r.miembroDesde ? `Socio de Gymspace desde ${fechaMesAnio(r.miembroDesde)}` : "Socio de Gymspace" },
      }

    case "vacio":
      return {
        grafico: (
          <div className="flex flex-col gap-3">
            <Rotulo>Sin repetición este año</Rotulo>
            <Cifra valor={0} max={40} color="rgba(255,255,255,0.3)" />
          </div>
        ),
        zocalo: { titulo: `Te esperamos en ${r.anio + 1}`, bajada: "Marcá tu asistencia cada vez que vengas y el próximo Rewind va a estar lleno." },
      }

    case "sesiones":
      return {
        grafico: (
          <div className="flex flex-col gap-4">
            <Rotulo>Entrenamientos {r.anio}</Rotulo>
            <Cifra valor={r.totalSesiones} />
            <Tabla filas={[
              ["Horas en el gym (aprox.)", formatNumero(r.horasAprox)],
              ["Veces por semana", String(r.promedioSemanal).replace(".", ",")],
              ...(r.primeraSesion ? [["Primer entrenamiento", fechaDiaMes(r.primeraSesion)] as [string, string]] : []),
            ]} />
          </div>
        ),
        zocalo: { titulo: `${formatNumero(r.totalSesiones)} veces en el gym`, bajada: fraseSesiones(r.totalSesiones) },
      }

    case "meses":
      return {
        grafico: (
          <div className="flex flex-col gap-5">
            <Rotulo>Entrenamientos por mes</Rotulo>
            <Barras valores={r.porMes} etiquetas={r.porMes.map((_, i) => mesCorto(i))} destacado={r.mejorMes?.mes ?? -1} />
          </div>
        ),
        zocalo: { titulo: `${r.mejorMes?.nombre}, tu mejor mes`, bajada: `${r.mejorMes?.sesiones} entrenamientos en un solo mes.` },
      }

    case "racha":
      return {
        grafico: (
          <div className="flex flex-col gap-4">
            <Rotulo>Racha más larga</Rotulo>
            <div className="flex items-end gap-3">
              <Cifra valor={r.rachaSemanas} max={52} color={NARANJA} />
              <motion.span
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: ENTRA + 0.5 }}
                className={`${FC} pb-[2cqw] text-[clamp(1.6rem,9cqw,2.6rem)] font-extrabold uppercase leading-[0.9] text-white`}
              >
                semanas<br />seguidas
              </motion.span>
            </div>
            {r.rachaDias >= 3 && <Tabla filas={[["Días seguidos", String(r.rachaDias)]]} />}
          </div>
        ),
        zocalo: { titulo: "Racha de campeonato", bajada: "Tu racha más larga, sin aflojar ni una semana." },
      }

    case "horario": {
      const Icono = r.franja ? ICONO_FRANJA[r.franja.id as keyof typeof ICONO_FRANJA] ?? Moon : Moon
      return {
        grafico: (
          <div className="flex flex-col gap-4">
            <Rotulo>Hora de llegada</Rotulo>
            <div className="flex items-center gap-4">
              <motion.span initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6, delay: ENTRA + 0.1, ease: EASE }}>
                <Icono className="h-14 w-14 text-brand-500" strokeWidth={2} aria-hidden />
              </motion.span>
              <motion.p
                initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: ENTRA + 0.15, ease: EASE }}
                className={`${FC} text-[25cqw] font-extrabold leading-[0.85] tabular-nums text-white`}
              >
                {String(r.horaFavorita?.hora ?? 0).padStart(2, "0")}<span className="text-brand-500">:</span>00
              </motion.p>
            </div>
            <Reparto
              destacado={r.franja?.id}
              items={Object.entries(r.porFranja).map(([id, valor]) => ({ id, nombre: NOMBRE_FRANJA[id] ?? id, valor }))}
            />
          </div>
        ),
        zocalo: { titulo: r.franja?.nombre ?? "Tu horario", bajada: `${r.franja?.frase}.` },
      }
    }

    case "dia": {
      const orden = [1, 2, 3, 4, 5, 6, 0]
      const plural = r.diaFavorito?.nombre === "Sábado" || r.diaFavorito?.nombre === "Domingo"
      return {
        grafico: (
          <div className="flex flex-col gap-5">
            <Rotulo>Entrenamientos por día</Rotulo>
            <Barras
              valores={orden.map(i => r.porDiaSemana[i])}
              etiquetas={["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"]}
              destacado={orden.indexOf(r.diaFavorito?.dia ?? -1)}
            />
          </div>
        ),
        zocalo: { titulo: `Los ${(r.diaFavorito?.nombre ?? "").toLowerCase()}${plural ? "s" : ""} son tuyos`, bajada: `${r.diaFavorito?.sesiones} entrenamientos ese día de la semana.` },
      }
    }

    case "comparacion":
      return {
        grafico: (
          <div className="flex flex-col gap-5">
            <Rotulo>Cara a cara</Rotulo>
            <CaraACara vos={r.totalSesiones} promedio={promedio} nombre={nombre} />
            <Tabla
              delay={ENTRA + 0.8}
              filas={[
                ["Tu puesto", `${r.comparacion.puesto} de ${formatNumero(r.comparacion.totalAlumnos)}`],
                ["Entrenamientos del gym", formatNumero(r.comparacion.totalSesionesGym)],
              ]}
            />
          </div>
        ),
        zocalo: { titulo: `Más que el ${r.comparacion.percentil}% del gym`, bajada: `${fraseComparacion(r.comparacion.percentil)}.` },
      }

    case "top": {
      const t = r.topAnual!
      const esClases = t.tipo === "clases"
      const unidad = esClases ? "Clases" : "Días"
      const estoy = t.items.some(i => i.vos)
      // Si no entró al top, su fila va abajo, separada (en gimnasio con su puesto real).
      const miCantidad = esClases ? r.clases.total : r.totalSesiones
      return {
        grafico: (
          <div className="flex flex-col gap-3">
            <Rotulo>{esClases ? "Top 10 de El Club" : "Top 10 del gym"}</Rotulo>
            <div className="w-full">
              <div className={`${FC} flex gap-3 border-b border-white/15 px-3 pb-1 text-xs font-bold uppercase tracking-wider text-white/50`}>
                <span className="w-6">Pos</span><span className="flex-1">Alumno</span><span>{unidad}</span>
              </div>
              {t.items.map((it, i) => (
                <motion.div
                  key={`${it.puesto}-${i}`}
                  initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.4, delay: ENTRA + 0.3 + i * 0.07, ease: EASE }}
                  className="flex items-center gap-3 px-3 py-1.5"
                  style={{ background: it.vos ? NARANJA : i % 2 ? "transparent" : "rgba(255,255,255,0.045)" }}
                >
                  <span className={`${FC} w-6 text-xl font-extrabold tabular-nums ${it.vos ? "text-black" : it.puesto <= 3 ? "text-brand-400" : "text-white/60"}`}>{it.puesto}</span>
                  <span className={`${FC} min-w-0 flex-1 truncate text-lg font-bold uppercase ${it.vos ? "text-black" : "text-white"}`}>
                    {it.vos ? `${it.nombre || nombre} (vos)` : it.nombre || "Alumno"}
                  </span>
                  <span className={`${FC} text-xl font-bold tabular-nums ${it.vos ? "text-black" : "text-white"}`}>{formatNumero(it.cantidad)}</span>
                </motion.div>
              ))}
              {!estoy && (
                <motion.div
                  initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.4, delay: ENTRA + 0.3 + t.items.length * 0.07, ease: EASE }}
                  className="mt-2 flex items-center gap-3 border-t border-dashed border-white/25 px-3 pt-2.5"
                >
                  <span className={`${FC} w-6 text-xl font-extrabold tabular-nums text-brand-400`}>{esClases ? "·" : r.comparacion.puesto}</span>
                  <span className={`${FC} min-w-0 flex-1 truncate text-lg font-bold uppercase text-brand-400`}>Vos</span>
                  <span className={`${FC} text-xl font-bold tabular-nums text-brand-400`}>{formatNumero(miCantidad)}</span>
                </motion.div>
              )}
            </div>
          </div>
        ),
        zocalo: estoy
          ? { titulo: "Estás en el top 10", bajada: esClases ? "De los que más fueron a El Club en todo el año." : "De los que más vinieron al gym en todo el año." }
          : { titulo: "Los que más vinieron", bajada: `El ${r.anio + 1} te espera en esta tabla.` },
      }
    }

    case "clases":
      return {
        grafico: (
          <div className="flex flex-col gap-4">
            <Rotulo>Tabla de El Club</Rotulo>
            <div className="w-full">
              <div className={`${FC} flex gap-3 border-b border-white/15 px-3 pb-1 text-xs font-bold uppercase tracking-wider text-white/50`}>
                <span className="w-6">Pos</span><span className="flex-1">Clase</span><span>Veces</span>
              </div>
              {r.clases.top.map((c, i) => (
                <motion.div
                  key={c.nombre}
                  initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.45, delay: ENTRA + 0.3 + i * 0.1, ease: EASE }}
                  className="flex items-center gap-3 px-3 py-2.5"
                  style={{ background: i === 0 ? NARANJA : i % 2 ? "transparent" : "rgba(255,255,255,0.045)" }}
                >
                  <span className={`${FC} w-6 text-2xl font-extrabold ${i === 0 ? "text-black" : "text-white/60"}`}>{i + 1}</span>
                  <span className={`${FC} min-w-0 flex-1 truncate text-xl font-bold uppercase ${i === 0 ? "text-black" : "text-white"}`}>{c.nombre}</span>
                  <span className={`${FC} text-2xl font-bold tabular-nums ${i === 0 ? "text-black" : "text-white"}`}>{c.veces}</span>
                </motion.div>
              ))}
            </div>
          </div>
        ),
        zocalo: { titulo: `${formatNumero(r.clases.total)} clases en El Club`, bajada: "Te anotaste y fuiste. Así se arma una temporada." },
      }

    case "gymcoins":
      return {
        grafico: (
          <div className="flex flex-col gap-4">
            <Rotulo>Gymcoins del año</Rotulo>
            <Cifra valor={r.gymcoins} color={NARANJA} />
          </div>
        ),
        zocalo: { titulo: `${formatNumero(r.gymcoins)} gymcoins`, bajada: "Cada vez que viniste y cada plan que renovaste, sumaste." },
      }

    case "trayectoria":
      return {
        grafico: (
          <div className="flex flex-col gap-5">
            <Rotulo>Tu trayectoria</Rotulo>
            {r.miembroDesde && (
              <div className="w-full">
                <div className="flex justify-between">
                  <span className={`${FC} text-2xl font-bold uppercase text-white`}>{fechaMesAnio(r.miembroDesde).replace(" de ", " ")}</span>
                  <span className={`${FC} text-2xl font-bold uppercase text-brand-400`}>Hoy</span>
                </div>
                <div className="relative mt-2 h-2" style={{ background: "rgba(255,255,255,0.08)" }}>
                  <motion.div
                    initial={{ scaleX: 0 }} animate={{ scaleX: 1 }}
                    transition={{ duration: 0.9, delay: ENTRA + 0.3, ease: EASE }}
                    className="absolute inset-0 origin-left" style={{ background: NARANJA }}
                  />
                </div>
              </div>
            )}
            {r.planes.length > 0 && (
              <motion.div
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: ENTRA + 0.7 }}
                className="flex flex-wrap items-center gap-2"
              >
                <span className="w-full text-sm font-semibold text-white/65">{r.planes.length > 1 ? "Tus planes este año" : "Tu plan este año"}</span>
                {r.planes.map((p, i) => (
                  <span key={i} className="flex items-center gap-2">
                    {i > 0 && <ChevronRight className="h-4 w-4 text-white/40" aria-hidden />}
                    <span
                      className={`${FC} px-2.5 py-1 text-lg font-bold uppercase ${i === r.planes.length - 1 ? "text-black" : "text-white"}`}
                      style={{ background: i === r.planes.length - 1 ? NARANJA : "rgba(255,255,255,0.1)" }}
                    >
                      {p}
                    </span>
                  </span>
                ))}
              </motion.div>
            )}
          </div>
        ),
        zocalo: { titulo: textoAntiguedad(r.miembroDesde), bajada: r.planes.length > 1 ? "Y este año fuiste por más." : "Gracias por elegirnos." },
      }

    case "resumen":
      // Misma composición que la imagen para compartir (shareImageRepeticion.ts), más el botón.
      return {
        grafico: (
          <div className="flex flex-col items-stretch gap-3 text-center">
            <motion.div
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: ENTRA, ease: EASE }}
            >
              <p className={`${FC} py-1.5 text-[6.5cqw] font-bold uppercase leading-tight tracking-wide text-white`} style={{ background: BLOQUE }}>
                Gymspace Rewind <span className="text-brand-400">{String(r.anio).slice(-2)}</span>
              </p>
              <p className={`${FC} truncate px-3 py-1 text-[8.5cqw] font-extrabold uppercase leading-tight text-black`} style={{ background: NARANJA }}>
                {nombreCompleto || nombre || "Tu año"}
              </p>
              <p className="px-3 py-2 text-sm font-semibold text-white" style={{ background: BLOQUE }}>
                {r.miembroDesde ? `Socio de Gymspace desde ${fechaMesAnio(r.miembroDesde)}` : "Socio de Gymspace"}
              </p>
            </motion.div>
            <div>
              <motion.p
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: ENTRA + 0.15 }}
                className={`${FC} text-[6cqw] font-bold uppercase leading-none tracking-wide`}
                style={{ color: DORADO_REWIND }}
              >
                Entrenamientos
              </motion.p>
              <Cifra valor={r.totalSesiones} max={24} delay={ENTRA + 0.2} />
            </div>
            <div className="w-full text-left">
              {filasEstadisticas(r).map(([t, d, v], i) => (
                <motion.div
                  key={t}
                  initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.45, delay: ENTRA + 0.35 + i * 0.07, ease: EASE }}
                  className="flex items-center justify-between gap-3 px-3 py-1.5"
                  style={{ background: i % 2 ? "transparent" : "rgba(255,255,255,0.05)" }}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-bold text-white/85">{t}</span>
                    {d && <span className="block truncate text-xs font-semibold text-white/55">{d}</span>}
                  </span>
                  <span className={`${FC} shrink-0 text-2xl font-bold uppercase tabular-nums text-white`}>{v}</span>
                </motion.div>
              ))}
            </div>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: ENTRA + 0.7 }}
              className="flex flex-col items-center gap-3"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/Gymspace-logo-png.png" alt="" className="h-[11cqw] w-auto select-none" draggable={false} />
              <p className="flex w-full items-center justify-center gap-2 py-2 text-lg font-bold text-black" style={{ background: NARANJA }}>
                <IconoInstagram />
                {INSTAGRAM}
              </p>
            </motion.div>
            <motion.button
              initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: ENTRA + 0.8, ease: EASE }}
              onPointerDown={e => e.stopPropagation()}
              onPointerUp={e => e.stopPropagation()}
              onClick={onCompartir}
              disabled={compartiendo}
              className={`${FC} flex w-full items-center justify-center gap-2 bg-white py-3 text-2xl font-extrabold uppercase text-black transition hover:bg-white/90 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white disabled:opacity-70`}
            >
              {compartiendo ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Share2 className="h-5 w-5" aria-hidden />}
              Compartir
            </motion.button>
          </div>
        ),
      }
  }
}

type Props = { dni: string; anio?: number; open: boolean; onClose: () => void }

export default function RewindRepeticion({ dni, anio, open, onClose }: Props) {
  const { datos, error, slides, indice, ultimo, progreso, siguiente, anterior, gestos } = useRewindStories({ dni, anio, open, onClose })
  const [compartiendo, setCompartiendo] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const quieto = useReducedMotion()

  const onCompartir = async () => {
    if (!datos) return
    setCompartiendo(true)
    try {
      const r = await compartirRewindRepeticion(datos, condensada.style.fontFamily)
      if (r === "descargado") setAviso("Imagen descargada. Subila a tus historias.")
    } catch {
      setAviso("No se pudo generar la imagen. Probá de nuevo.")
    } finally {
      setCompartiendo(false)
      setTimeout(() => setAviso(null), 3500)
    }
  }

  if (!open || typeof document === "undefined") return null
  const id = slides[indice]
  const c = datos && id ? contenido(id, datos, onCompartir, compartiendo) : null

  return createPortal(
    <div
      className="fixed inset-0 z-[1400] flex items-center justify-center bg-black/95 font-quicksand selection:bg-brand-500 selection:text-black"
      role="dialog"
      aria-modal="true"
      aria-label="Tu Rewind del año"
    >
      <div
        className="relative flex h-[100dvh] w-full flex-col overflow-hidden [container-type:inline-size] sm:h-[min(92dvh,860px)] sm:max-w-[430px] sm:rounded-[20px] sm:border sm:border-white/10"
        style={{ background: FONDO }}
      >
        {/* Líneas de barrido */}
        <div
          className="pointer-events-none absolute inset-0 z-0"
          style={{ backgroundImage: "repeating-linear-gradient(0deg, rgba(255,255,255,0.022) 0 1px, transparent 1px 3px)" }}
          aria-hidden
        />
        <div
          className="pointer-events-none absolute inset-0 z-0"
          style={{ background: "radial-gradient(90% 55% at 0% 100%, rgba(255,106,0,0.14), transparent 70%)" }}
          aria-hidden
        />

        {/* Marcador fijo */}
        <div className="relative z-30 flex items-center gap-2 px-4 pt-4">
          <div className="flex min-w-0 flex-1 items-stretch overflow-hidden shadow-[0_8px_20px_-10px_rgba(0,0,0,0.8)]">
            <span className="flex items-center px-2" style={{ background: NARANJA }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/Gymspace-logo-png.png" alt="Gymspace" className="h-7 w-7 select-none brightness-0" draggable={false} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col justify-center gap-1 px-2.5 py-1.5" style={{ background: BLOQUE }}>
              <span className={`${FC} flex items-baseline justify-between gap-2 text-[15px] font-bold uppercase leading-none tracking-wide text-white`}>
                <span className="truncate">Rewind <span className="text-brand-400">{String(datos?.anio ?? anio ?? "").slice(-2)}</span></span>
                {slides.length > 0 && <span className="tabular-nums text-white/60">{indice + 1}/{slides.length}</span>}
              </span>
              <span className="flex gap-[3px]" aria-hidden>
                {(slides.length ? slides : [0]).map((_, i) => (
                  <span key={i} className="h-[3px] flex-1 overflow-hidden bg-white/15">
                    <span
                      className="block h-full"
                      style={{ background: NARANJA, width: i < indice ? "100%" : i === indice ? `${(ultimo ? 1 : progreso) * 100}%` : "0%" }}
                    />
                  </span>
                ))}
              </span>
            </span>
            <span className={`${FC} flex items-center gap-1 bg-white px-2 text-[13px] font-extrabold uppercase text-black`}>
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />
              <span className="hidden min-[360px]:inline">Repetición</span>
            </span>
          </div>
          <button
            onClick={onClose}
            aria-label="Cerrar"
            className="-mr-1 rounded-full p-2 text-white transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        {/* Flechas en escritorio */}
        {datos && indice > 0 && (
          <button onClick={anterior} aria-label="Anterior" className="absolute -left-14 top-1/2 z-30 hidden -translate-y-1/2 rounded-full bg-white/10 p-2.5 text-white transition hover:bg-white/20 sm:block">
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}
        {datos && !ultimo && (
          <button onClick={siguiente} aria-label="Siguiente" className="absolute -right-14 top-1/2 z-30 hidden -translate-y-1/2 rounded-full bg-white/10 p-2.5 text-white transition hover:bg-white/20 sm:block">
            <ChevronRight className="h-5 w-5" />
          </button>
        )}

        <div className="relative z-10 flex min-h-0 flex-1 select-none flex-col px-5 pb-7 pt-6" {...gestos}>
          {!datos && !error && (
            <div className="flex flex-1 flex-col justify-center gap-3">
              <Loader2 className="h-8 w-8 animate-spin text-brand-500" aria-hidden />
              <p className={`${FC} text-4xl font-extrabold uppercase text-white`}>Preparando la repetición…</p>
            </div>
          )}
          {error && (
            <div className="flex flex-1 flex-col justify-center gap-5">
              <p className={`${FC} text-4xl font-extrabold uppercase text-white`}>Se cortó la señal</p>
              <p className="text-lg font-semibold text-white/80">{error}</p>
              <button
                onClick={onClose}
                onPointerUp={e => e.stopPropagation()}
                className={`${FC} self-start px-6 py-2.5 text-xl font-extrabold uppercase text-black`}
                style={{ background: NARANJA }}
              >
                Cerrar
              </button>
            </div>
          )}
          {c && (
            <AnimatePresence mode="wait">
              <motion.div
                key={id}
                className="flex min-h-0 flex-1 flex-col"
                initial={{ opacity: 1 }}
                exit={{ opacity: 0, transition: { duration: 0.01, delay: quieto ? 0 : TAPA } }}
              >
                <div className="flex flex-1 flex-col justify-center">{c.grafico}</div>
                {c.zocalo && <ZocaloTV z={c.zocalo} />}
              </motion.div>
            </AnimatePresence>
          )}
        </div>

        {/* Cortina de transmisión entre gráficos */}
        {!quieto && datos && (
          <AnimatePresence>
            <motion.div
              key={`cortina-${indice}`}
              className="pointer-events-none absolute inset-y-0 z-20 flex w-[160%] items-center justify-center"
              initial={{ x: "-130%", skewX: -14 }}
              animate={{ x: "130%", skewX: -14 }}
              transition={{ duration: CORTINA_S, ease: [0.65, 0, 0.35, 1] }}
              style={{ left: "-30%", background: NARANJA }}
              aria-hidden
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/Gymspace-logo-png.png" alt="" className="h-24 w-24 brightness-0" style={{ transform: "skewX(14deg)" }} />
            </motion.div>
          </AnimatePresence>
        )}

        <AnimatePresence>
          {aviso && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              role="status"
              className="absolute inset-x-6 bottom-6 z-40 bg-white px-4 py-3 text-center text-sm font-bold text-black shadow-[0_10px_30px_-10px_rgba(0,0,0,0.6)]"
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
