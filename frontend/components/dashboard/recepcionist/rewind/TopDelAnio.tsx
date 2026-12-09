"use client"

// Recepción/admin: los que más vinieron en el año, para publicar (por ejemplo en Instagram).
// Tres vistas: gimnasio, clases de El Club y un top mixto (mitad y mitad, sin repetir personas).
import { useEffect, useState } from "react"
import { Trophy, Dumbbell, Users, Shuffle, Copy, Check, Play } from "lucide-react"
import { cargarRewindTop } from "@/components/rewind/cargarRewind"
import { formatNumero, nombrePropio, type ItemTop, type RewindTop } from "@/lib/rewind"

type Vista = "gimnasio" | "clases" | "mixto"

const VISTAS: { id: Vista; label: string; icon: typeof Dumbbell; unidad: (n: number) => string; ayuda: string }[] = [
  { id: "gimnasio", label: "Gimnasio", icon: Dumbbell, unidad: n => (n === 1 ? "día" : "días"), ayuda: "Días con asistencia al gimnasio en el año." },
  { id: "clases", label: "Clases", icon: Users, unidad: n => (n === 1 ? "clase" : "clases"), ayuda: "Inscripciones a clases de El Club en el año." },
  { id: "mixto", label: "Mixto", icon: Shuffle, unidad: () => "", ayuda: "Mitad del gimnasio y mitad de clases, sin repetir personas." },
]

const MEDALLAS = ["🥇", "🥈", "🥉"]

const unidadDe = (vista: Vista, item: ItemTop) => {
  const v = VISTAS.find(x => x.id === (vista === "mixto" ? item.origen ?? "gimnasio" : vista))!
  return v.unidad(item.cantidad)
}

function textoParaCopiar(vista: Vista, anio: number, items: ItemTop[]) {
  const titulo = { gimnasio: "del gimnasio", clases: "de clases", mixto: "" }[vista]
  const lineas = items.map((it, i) => {
    const puesto = vista === "mixto" ? i + 1 : it.puesto
    const medalla = MEDALLAS[puesto - 1] ?? `${puesto}.`
    return `${medalla} ${nombrePropio(it.nombre)} · ${formatNumero(it.cantidad)} ${unidadDe(vista, it)}`
  })
  return [`Top ${items.length} ${titulo} ${anio} 🏆`.replace(/\s+/g, " "), "", ...lineas].join("\n")
}

export default function TopDelAnio({ anio, onVerRewind }: { anio: number; onVerRewind: (dni: string) => void }) {
  const [top, setTop] = useState<RewindTop | null>(null)
  const [error, setError] = useState(false)
  const [vista, setVista] = useState<Vista>("gimnasio")
  const [copiado, setCopiado] = useState(false)

  useEffect(() => {
    let vivo = true
    setError(false)
    cargarRewindTop(anio).then(t => vivo && setTop(t)).catch(() => vivo && setError(true))
    return () => { vivo = false }
  }, [anio])

  const items = top?.[vista] ?? []
  const actual = VISTAS.find(v => v.id === vista)!

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(textoParaCopiar(vista, anio, items))
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2000)
    } catch { /* sin permiso de portapapeles: no hace nada */ }
  }

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-700 dark:bg-zinc-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Trophy className="h-5 w-5 text-brand-600" />
          <h3 className="text-lg font-extrabold text-zinc-900 dark:text-zinc-100">Top 10 del {anio}</h3>
        </div>
        <button
          onClick={copiar}
          disabled={items.length === 0}
          className="flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          {copiado ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
          {copiado ? "Copiado" : "Copiar lista"}
        </button>
      </div>

      <div className="mt-3 flex gap-1 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-800" role="tablist">
        {VISTAS.map(v => (
          <button
            key={v.id}
            role="tab"
            aria-selected={vista === v.id}
            onClick={() => setVista(v.id)}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold transition ${
              vista === v.id
                ? "bg-white text-brand-700 shadow-sm dark:bg-zinc-900 dark:text-brand-400"
                : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
            }`}
          >
            <v.icon className="h-4 w-4" /> {v.label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-zinc-500">{actual.ayuda}</p>

      {error && <p className="mt-4 text-sm text-red-600">No se pudo cargar el top. Probá de nuevo en un rato.</p>}
      {!error && !top && (
        <ul className="mt-3 space-y-2">
          {Array.from({ length: 5 }, (_, i) => <li key={i} className="h-11 animate-pulse rounded-lg bg-zinc-100 dark:bg-zinc-800" />)}
        </ul>
      )}
      {top && items.length === 0 && <p className="mt-4 text-sm text-zinc-500">Todavía no hay datos para este ranking.</p>}

      {items.length > 0 && (
        <ol className="mt-3 divide-y divide-zinc-100 dark:divide-zinc-800">
          {items.map((it, i) => {
            const puesto = vista === "mixto" ? i + 1 : it.puesto
            return (
              <li key={`${it.origen ?? vista}-${it.dni}`}>
                <button
                  onClick={() => onVerRewind(it.dni)}
                  title="Ver su Rewind"
                  className="group flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left transition hover:bg-brand-50 dark:hover:bg-zinc-800"
                >
                  <span className="w-7 shrink-0 text-center text-lg font-extrabold tabular-nums text-zinc-400">
                    {MEDALLAS[puesto - 1] ?? puesto}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-zinc-900 dark:text-zinc-100">{nombrePropio(it.nombre) || `DNI ${it.dni}`}</span>
                    {vista === "mixto" && (
                      <span className="block text-xs text-zinc-500">{it.origen === "clases" ? "Clases" : "Gimnasio"}</span>
                    )}
                  </span>
                  <span className="shrink-0 text-sm font-bold tabular-nums text-brand-600">
                    {formatNumero(it.cantidad)} <span className="font-medium text-zinc-500">{unidadDe(vista, it)}</span>
                  </span>
                  <Play className="h-4 w-4 shrink-0 fill-current text-brand-600 opacity-0 transition group-hover:opacity-100" />
                </button>
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}
