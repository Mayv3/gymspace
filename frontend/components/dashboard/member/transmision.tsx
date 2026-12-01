"use client"

// Piezas del panel del alumno con estética de transmisión deportiva (misma familia que la tarjeta del Rewind):
// placa con líneas de barrido, marcador arriba, cifras condensadas, barras planas y filas de tabla.
// Los colores salen de las variables --tv-* (app/globals.css), que cambian con el tema claro/oscuro.
import { motion, useReducedMotion } from "framer-motion"
import type { LucideIcon } from "lucide-react"
import { condensada } from "@/components/rewind/fuentes"

export const FC = condensada.className
export const NARANJA = "#ff6a00"
export const ROJO = "#ef4444"
export const EASE = [0.16, 1, 0.3, 1] as const

// Colores por tema (variables CSS).
export const TV = {
  fondo: "var(--tv-fondo)",
  bloque: "var(--tv-bloque)",
  tinta: "var(--tv-tinta)",
  tenue: "var(--tv-tenue)",
  fila: "var(--tv-fila)",
  linea: "var(--tv-linea)",
  pista: "var(--tv-pista)",
}

export type Tono = "normal" | "alerta" | "naranja"

export function Chip({ children, tono = "normal" }: { children: React.ReactNode; tono?: Tono }) {
  const estilo =
    tono === "alerta" ? { background: ROJO, color: "#fff" }
      : tono === "naranja" ? { background: NARANJA, color: "#000" }
        : { background: TV.tinta, color: TV.fondo }
  return (
    <span className={`${FC} inline-flex items-center rounded-[5px] px-2 py-0.5 text-xs font-extrabold uppercase tracking-wide`} style={estilo}>
      {children}
    </span>
  )
}

// Placa: contenedor con marcador arriba (ícono sobre bloque de color + título) y cuerpo.
export function Placa({
  titulo, icono: Icono, extra, tono = "naranja", children, className = "", delay = 0, cuerpo = "px-5 py-5",
}: {
  titulo: React.ReactNode
  icono: LucideIcon
  extra?: React.ReactNode
  tono?: "naranja" | "alerta"
  children: React.ReactNode
  className?: string
  delay?: number
  cuerpo?: string
}) {
  const quieto = useReducedMotion()
  return (
    <motion.section
      initial={quieto ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay, ease: EASE }}
      className={`relative flex flex-col overflow-hidden rounded-2xl ${className}`}
      style={{ background: TV.fondo, color: TV.tinta, boxShadow: "var(--tv-sombra)" }}
    >
      <span
        className="pointer-events-none absolute inset-0"
        style={{ backgroundImage: "repeating-linear-gradient(0deg, var(--tv-barrido) 0 1px, transparent 1px 3px)" }}
        aria-hidden
      />
      <header className="relative flex items-stretch" style={{ background: TV.bloque }}>
        <span className="flex items-center px-2.5 py-2" style={{ background: tono === "alerta" ? ROJO : NARANJA }}>
          <Icono className={`h-5 w-5 ${tono === "alerta" ? "text-white" : "text-black"}`} strokeWidth={2.5} aria-hidden />
        </span>
        <h2 className={`${FC} flex min-w-0 flex-1 items-center truncate px-3 text-base font-bold uppercase tracking-wide`}>
          {titulo}
        </h2>
        {extra && <span className="flex items-center pr-3">{extra}</span>}
      </header>
      <div className={`relative flex-1 ${cuerpo}`}>{children}</div>
    </motion.section>
  )
}

// Barra plana de progreso (sin bordes redondeados, como en las gráficas de la tele).
export function Barra({ valor, color = NARANJA, alto = "h-2" }: { valor: number; color?: string; alto?: string }) {
  const quieto = useReducedMotion()
  const pct = Math.max(0, Math.min(100, valor))
  return (
    <div className={`${alto} w-full`} style={{ background: TV.pista }} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <motion.div
        initial={quieto ? false : { scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ duration: 0.8, delay: 0.2, ease: EASE }}
        className="h-full origin-left"
        style={{ width: `${pct}%`, background: color }}
      />
    </div>
  )
}

// Cifra grande condensada (por defecto en el color de tinta del tema).
export function Cifra({ children, color = TV.tinta, className = "" }: { children: React.ReactNode; color?: string; className?: string }) {
  return (
    <p className={`${FC} text-[clamp(2.6rem,11vw,3.4rem)] font-extrabold uppercase leading-[0.9] tabular-nums ${className}`} style={{ color }}>
      {children}
    </p>
  )
}
