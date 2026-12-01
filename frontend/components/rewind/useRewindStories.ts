"use client"

// Lógica común de las historias del Rewind: carga de datos, avance automático, gestos y teclado.
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import axios from "axios"
import { Rewind, slidesDe } from "@/lib/rewind"

export const DURACION_MS = 7000

export function useRewindStories({ dni, anio, open, onClose }: { dni: string; anio?: number; open: boolean; onClose: () => void }) {
  const [datos, setDatos] = useState<Rewind | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [indice, setIndice] = useState(0)
  const [progreso, setProgreso] = useState(0)
  const pausadoRef = useRef(false)
  const apretado = useRef<number | null>(null)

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

  const siguiente = useCallback(() => setIndice(i => Math.min(i + 1, Math.max(0, slides.length - 1))), [slides.length])
  const anterior = useCallback(() => setIndice(i => Math.max(0, i - 1)), [])

  // Barra de progreso y avance automático (la última tarjeta queda fija).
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

  // Tap: tercio izquierdo vuelve, el resto avanza. Mantener apretado pausa.
  const gestos = {
    onPointerDown: () => {
      apretado.current = performance.now()
      pausadoRef.current = true
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      const fueToque = apretado.current !== null && performance.now() - apretado.current < 250
      apretado.current = null
      pausadoRef.current = false
      if (!fueToque) return
      const rect = e.currentTarget.getBoundingClientRect()
      if (e.clientX - rect.left < rect.width / 3) anterior()
      else siguiente()
    },
    onPointerLeave: () => {
      apretado.current = null
      pausadoRef.current = false
    },
  }

  return { datos, error, slides, indice, ultimo, progreso, siguiente, anterior, gestos }
}
