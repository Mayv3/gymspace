"use client"

// Tarjeta del panel del alumno que abre su Rewind: una placa de transmisión con su dato del año como gancho.
import { useEffect, useState } from "react"
import { motion, useReducedMotion } from "framer-motion"
import { Play, RotateCcw } from "lucide-react"
import axios from "axios"
import RewindStories from "./RewindVisor"
import { condensada } from "./fuentes"
import { Rewind, formatNumero, mesCorto, rewindHabilitado } from "@/lib/rewind"

const FC = condensada.className
const NARANJA = "#ff6a00"
const FONDO = "#0d0d0f"
const BLOQUE = "#1c1c1f"
const EASE = [0.16, 1, 0.3, 1] as const

export default function RewindBanner({ dni }: { dni: string }) {
  const [abierto, setAbierto] = useState(false)
  const [datos, setDatos] = useState<Rewind | null>(null)
  const quieto = useReducedMotion()
  const anio = new Date().getFullYear()
  const habilitado = Boolean(dni) && rewindHabilitado(process.env.NEXT_PUBLIC_REWIND_DESDE)

  // Adelanto del dato principal; si falla, la tarjeta funciona igual sin el número.
  useEffect(() => {
    if (!habilitado) return
    let cancelado = false
    axios
      .get<Rewind>(`${process.env.NEXT_PUBLIC_BACKEND_URL}/api/rewind/${encodeURIComponent(dni)}`, { params: { anio } })
      .then(res => { if (!cancelado) setDatos(res.data) })
      .catch(() => {})
    return () => { cancelado = true }
  }, [dni, anio, habilitado])

  if (!habilitado) return null

  const total = datos?.totalSesiones ?? 0
  const conDatos = Boolean(datos && total > 0)
  const max = Math.max(1, ...(datos?.porMes ?? [1]))

  return (
    <>
      <motion.button
        type="button"
        onClick={() => setAbierto(true)}
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: EASE }}
        whileHover={quieto ? undefined : { y: -3 }}
        whileTap={{ scale: 0.99 }}
        aria-label={conDatos ? `Ver tu Rewind ${anio}: ${total} entrenamientos` : `Ver tu Rewind ${anio}`}
        className="group relative mb-6 block w-full overflow-hidden rounded-2xl text-left shadow-[0_18px_40px_-20px_rgba(255,106,0,0.55)] outline-none ring-offset-2 ring-offset-background transition-shadow hover:shadow-[0_22px_50px_-18px_rgba(255,106,0,0.7)] focus-visible:ring-2 focus-visible:ring-brand-500"
        style={{ background: FONDO }}
      >
        {/* Líneas de barrido y resplandor de estudio */}
        <span
          className="pointer-events-none absolute inset-0"
          style={{ backgroundImage: "repeating-linear-gradient(0deg, rgba(255,255,255,0.025) 0 1px, transparent 1px 3px)" }}
          aria-hidden
        />
        <span
          className="pointer-events-none absolute inset-0"
          style={{ background: "radial-gradient(70% 90% at 100% 100%, rgba(255,106,0,0.22), transparent 70%)" }}
          aria-hidden
        />

        {/* Marcador */}
        <span className="relative flex items-stretch">
          <span className="flex items-center px-2.5 py-2" style={{ background: NARANJA }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/Gymspace-logo-png.png" alt="" className="h-6 w-6 brightness-0" draggable={false} />
          </span>
          <span className={`${FC} flex flex-1 items-center px-3 text-base font-bold uppercase tracking-wide text-white`} style={{ background: BLOQUE }}>
            Rewind&nbsp;<span className="text-brand-400">{String(anio).slice(-2)}</span>
          </span>
          <span className={`${FC} flex items-center gap-1.5 bg-white px-3 text-sm font-extrabold uppercase text-black`}>
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />
            Repetición
          </span>
        </span>

        {/* Dato del año + meses */}
        <span className="relative flex items-end gap-5 px-5 pb-4 pt-5">
          <span className="min-w-0 shrink-0 sm:w-auto">
            {conDatos ? (
              <>
                <span className={`${FC} block text-[clamp(3.5rem,16vw,5rem)] font-extrabold leading-[0.85] tabular-nums text-white`}>
                  {formatNumero(total)}
                </span>
                <span className={`${FC} mt-1 block text-[clamp(1rem,4.6vw,1.25rem)] font-bold uppercase leading-tight text-white/85`}>
                  {total === 1 ? "entrenamiento" : "entrenamientos"} en {anio}
                </span>
              </>
            ) : (
              <span className={`${FC} block text-[clamp(2.2rem,10vw,3rem)] font-extrabold uppercase leading-[0.9] text-white`}>
                Tu {anio}<br />en el gym
              </span>
            )}
          </span>

          {conDatos && datos && (
            <span className="hidden flex-1 items-end justify-center gap-0 self-stretch sm:flex">
              {[
                ["Mejor mes", datos.mejorMes?.nombre ?? "—"],
                ["Racha", `${datos.rachaSemanas} semanas`],
                ["Más que el", `${datos.comparacion.percentil}% del gym`],
              ].map(([t, v]) => (
                <span key={t} className="flex min-w-0 flex-col gap-1 border-l border-white/10 px-5">
                  <span className="text-xs font-semibold text-white/60">{t}</span>
                  <span className={`${FC} truncate text-2xl font-bold uppercase leading-none text-white`}>{v}</span>
                </span>
              ))}
            </span>
          )}

          {conDatos && datos && (
            <span className="ml-auto flex h-16 w-[42%] max-w-[240px] items-end gap-[3px]" aria-hidden>
              {datos.porMes.map((v, i) => {
                const top = i === datos.mejorMes?.mes
                return (
                  <motion.span
                    key={i}
                    initial={quieto ? false : { scaleY: 0 }}
                    animate={{ scaleY: 1 }}
                    transition={{ duration: 0.6, delay: 0.2 + i * 0.03, ease: EASE }}
                    title={`${mesCorto(i)}: ${v}`}
                    className="flex-1 origin-bottom"
                    style={{ height: `${Math.max(4, (v / max) * 100)}%`, background: top ? NARANJA : "rgba(255,255,255,0.22)" }}
                  />
                )
              })}
            </span>
          )}
        </span>

        {/* Zócalo: la acción */}
        <span className="relative flex items-stretch">
          <span className="w-1.5 bg-white" aria-hidden />
          <span
            className={`${FC} flex flex-1 items-center justify-between gap-3 px-4 py-2.5 text-lg font-extrabold uppercase text-black sm:text-xl`}
            style={{ background: NARANJA }}
          >
            Mirá la repetición de tu año
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-black text-brand-500 transition-transform duration-300 group-hover:translate-x-1">
              <Play className="ml-0.5 h-4 w-4 fill-current" aria-hidden />
            </span>
          </span>
        </span>
      </motion.button>

      <RewindStories dni={dni} anio={anio} open={abierto} onClose={() => setAbierto(false)} />
    </>
  )
}
