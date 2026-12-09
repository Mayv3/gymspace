"use client"

// Recepción/admin: buscar un alumno y mostrarle su Rewind del año (en el mostrador o para mandarle la imagen).
import { useMemo, useState } from "react"
import { Search, Sparkles, Play } from "lucide-react"
import { useAppData } from "@/context/AppDataContext"
import RewindStories from "@/components/rewind/RewindVisor"
import TopDelAnio from "./TopDelAnio"

const normalizar = (s: string) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim()

export default function RewindSection() {
  const { alumnos } = useAppData()
  const [busqueda, setBusqueda] = useState("")
  const [dniAbierto, setDniAbierto] = useState<string | null>(null)
  const anio = new Date().getFullYear()

  const resultados = useMemo(() => {
    const q = normalizar(busqueda)
    if (q.length < 2) return []
    return alumnos
      .filter(a => normalizar(a.Nombre).includes(q) || String(a.DNI).includes(q))
      .slice(0, 12)
  }, [alumnos, busqueda])

  const esDni = /^\d{6,9}$/.test(busqueda.trim())

  return (
    <div className="space-y-6">
      <div
        className="relative overflow-hidden rounded-2xl p-6 text-white"
        style={{ background: "radial-gradient(120% 140% at 100% 0%, #ff6a00 0%, #c83400 40%, #1a0b02 100%)" }}
      >
        <span className="pointer-events-none absolute -right-4 -top-8 text-[7rem] font-extrabold leading-none text-white/10">{anio}</span>
        <div className="relative flex items-center gap-3">
          <Sparkles className="h-7 w-7" />
          <h2 className="text-2xl font-extrabold">Rewind {anio}</h2>
        </div>
        <p className="relative mt-1 max-w-xl text-sm text-white/85">
          Buscá un alumno para ver su año en Gymspace. Desde la última tarjeta se descarga la imagen para mandársela.
        </p>
      </div>

      <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-700 dark:bg-zinc-900">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-zinc-400" />
          <input
            value={busqueda}
            onChange={e => setBusqueda(e.target.value)}
            onKeyDown={e => {
              if (e.key !== "Enter") return
              if (resultados.length === 1) setDniAbierto(String(resultados[0].DNI))
              else if (esDni) setDniAbierto(busqueda.trim())
            }}
            placeholder="Nombre o DNI del alumno"
            className="w-full rounded-xl border border-zinc-200 bg-zinc-50 py-3 pl-10 pr-4 text-base outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
          />
        </div>

        {busqueda.trim().length >= 2 && (
          <ul className="mt-3 divide-y divide-zinc-100 dark:divide-zinc-800">
            {resultados.map(a => (
              <li key={a.DNI}>
                <button
                  onClick={() => setDniAbierto(String(a.DNI))}
                  className="flex w-full items-center gap-3 rounded-lg px-2 py-3 text-left transition hover:bg-brand-50 dark:hover:bg-zinc-800"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 font-bold text-brand-700">
                    {a.Nombre?.trim().charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-zinc-900 dark:text-zinc-100">{a.Nombre}</span>
                    <span className="block text-xs text-zinc-500">DNI {a.DNI} · {a.Plan}</span>
                  </span>
                  <span className="flex items-center gap-1 text-sm font-bold text-brand-600">
                    <Play className="h-4 w-4 fill-current" /> Ver
                  </span>
                </button>
              </li>
            ))}
            {resultados.length === 0 && (
              <li className="px-2 py-3 text-sm text-zinc-500">
                {esDni ? (
                  <button onClick={() => setDniAbierto(busqueda.trim())} className="font-semibold text-brand-600">
                    Ver Rewind del DNI {busqueda.trim()}
                  </button>
                ) : (
                  "No hay alumnos con ese nombre."
                )}
              </li>
            )}
          </ul>
        )}
      </div>

      <TopDelAnio anio={anio} onVerRewind={setDniAbierto} />

      <RewindStories dni={dniAbierto ?? ""} anio={anio} open={dniAbierto !== null} onClose={() => setDniAbierto(null)} />
    </div>
  )
}
