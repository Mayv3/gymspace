"use client"

import type React from "react"
import { useState, useEffect, useRef, useMemo } from "react"
import { Button } from "@/components/ui/button"
import { useAppData } from "@/context/AppDataContext"
import { parse, format, addMonths, differenceInCalendarDays } from "date-fns"
import { useUser } from "@/context/UserContext"
import axios from "axios"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { motion } from "framer-motion"
import { AlertCircle, AlertTriangle, CalendarClock, Check, CreditCard, Loader2, Minus, Plus, Search, Split, Wallet, X } from "lucide-react"
import { DatePicker } from "../../date-picker"
import { notify } from '@/lib/toast'
import { FormEnterToTab } from "@/components/FormEnterToTab"
import { cn } from "@/lib/utils"

interface AddPaymentDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onPaymentAdded: () => void
  onMemberUpdated: (dni: string, nuevaFecha: string, plan: string, numeroClases: number) => void
  currentTurno: string
}

// Los valores son los que ya se guardan en la base ("Tarjeta" = Mercado Pago / otro).
type Metodo = "Efectivo" | "Tarjeta"
const METODOS: { value: Metodo; label: string; corto: string }[] = [
  { value: "Efectivo", label: "Efectivo", corto: "Efectivo" },
  { value: "Tarjeta", label: "Mercado Pago / otro", corto: "MP" },
]
const corto = (m: Metodo) => METODOS.find(x => x.value === m)!.corto
const otroMetodo = (m: Metodo): Metodo => (m === "Efectivo" ? "Tarjeta" : "Efectivo")

interface Item {
  key: number
  planId: string
  nombre: string
  tipo: string
  precio: string // precio unitario, editable (descuentos)
  cantidad: number
  metodo: Metodo
  numeroClases: number
  deudaId?: string // ítem que cobra una deuda existente (se marca Pagada al registrar)
  motivo?: string  // motivo de esa deuda, para reconocerla en la lista
  division?: string // plan pagado con dos métodos: lo que va por el otro método
}

interface DeudaPendiente {
  ID: string
  Monto: number
  Motivo: string
  Fecha: string
}

// Chip de método (Efectivo / MP) de un ítem; se toca para cambiarlo.
const MetodoChip = ({ metodo, onClick, label }: { metodo: Metodo; onClick: () => void; label: string }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    title="Cambiar método de pago"
    className={cn(
      "rounded-full border px-2.5 py-0.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500",
      metodo === "Efectivo"
        ? "border-emerald-600/30 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-400/30 dark:bg-emerald-950 dark:text-emerald-300 dark:hover:bg-emerald-900"
        : "border-sky-600/30 bg-sky-50 text-sky-800 hover:bg-sky-100 dark:border-sky-400/30 dark:bg-sky-950 dark:text-sky-300 dark:hover:bg-sky-900"
    )}
  >
    {corto(metodo)}
  </button>
)

// Tipo del pago de una deuda: suma en Gimnasio o en Clases en los totales del turno.
type TipoDeuda = "DEUDA GIMNASIO" | "DEUDA CLASES"
const tipoDeudaSugerido = (motivo: string): TipoDeuda =>
  /clase/i.test(motivo) ? "DEUDA CLASES" : "DEUDA GIMNASIO"

const esPlan = (tipo: string) => ["GIMNASIO", "CLASE"].includes((tipo || "").toUpperCase())
const pesos = (n: number) => `$${n.toLocaleString("es-AR", { maximumFractionDigits: 2 })}`
const subtotal = (i: Item) => (Number(i.precio) || 0) * i.cantidad
const normalizar = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()

// Accesos rápidos de Registrar pago: lo que más se cobra, a un toque. Van por ID del catálogo
// (Planes); si alguno se borra del catálogo, su botón simplemente no aparece.
const ACCESOS_RAPIDOS: { id: string; label: string }[] = [
  { id: "42", label: "PERSONALIZADO" },    // pase libre de sala
  { id: "75", label: "PERSONALIZADO x2" }, // 2 veces x semana PERSONALIZADO
  { id: "76", label: "PERSONALIZADO x3" }, // 3 veces x semana PERSONALIZADO
  { id: "56", label: "Funcional x2" },
  { id: "52", label: "Funcional x3" },
  { id: "86", label: "Monster" },         // producto
  { id: "85", label: "Gatorade" },        // producto
  { id: "104", label: "Powerlifting" },
]

// Tope de sugerencias; la lista scrollea si no entran todas.
const MAX_SUGERENCIAS = 30

// Busca por palabras sueltas en cualquier orden ("3 personalizado") y ordena primero los
// nombres que empiezan con lo escrito, después los que lo contienen tal cual, después el resto.
function buscar<T>(lista: T[], query: string, texto: (x: T) => string, nombre: (x: T) => string): T[] {
  const q = normalizar(query.trim())
  if (!q) return []
  const palabras = q.split(/\s+/)
  return lista
    .map((x, orden) => ({ x, orden, t: normalizar(texto(x)), n: normalizar(nombre(x)) }))
    .filter(({ t }) => palabras.every(p => t.includes(p)))
    .map(r => ({ ...r, puntaje: r.n.startsWith(q) ? 0 : r.n.includes(q) ? 1 : 2 }))
    .sort((a, b) => a.puntaje - b.puntaje || a.orden - b.orden)
    .slice(0, MAX_SUGERENCIAS)
    .map(r => r.x)
}

// Si lo escrito es un monto ("54.000", "$54000", "54000"), devuelve el número; si no, null.
// Un número chico sin "$" ni punto ("3") se toma como texto: puede ser "3 veces x semana".
function montoBuscado(query: string): number | null {
  const s = query.trim()
  if (!/^\$?\s*\d[\d.,]*$/.test(s)) return null
  const n = Number(s.replace(/[$\s]/g, "").replace(/\./g, "").replace(",", "."))
  if (!Number.isFinite(n) || n <= 0) return null
  if (!s.includes("$") && !s.includes(".") && n < 1000) return null
  return n
}

// Precios cercanos: hasta ±20% del monto, del más parecido al menos. Si ninguno entra en ese
// margen, igual muestra los más próximos para no dejar la lista vacía.
function buscarPorMonto<T>(lista: T[], monto: number, precio: (x: T) => number): T[] {
  const conDistancia = lista
    .map((x, orden) => ({ x, orden, d: Math.abs(precio(x) - monto) }))
    .sort((a, b) => a.d - b.d || a.orden - b.orden)
  const cerca = conDistancia.filter(r => r.d <= monto * 0.2)
  return (cerca.length ? cerca : conDistancia.slice(0, 6)).slice(0, MAX_SUGERENCIAS).map(r => r.x)
}

// Lista de sugerencias que flota sobre el formulario, anclada al input que envuelve.
// No ocupa lugar en el formulario, así que abrirla o cerrarla no mueve ni agranda nada.
// Se monta dentro del modal (`contenedor`) para que la rueda del mouse pueda scrollearla.
function Sugerencias({ abierto, onCerrar, lista, contenedor, children }: {
  abierto: boolean
  onCerrar: () => void
  lista: React.ReactNode
  contenedor: HTMLElement | null
  children: React.ReactNode
}) {
  const anclaRef = useRef<HTMLDivElement>(null)
  return (
    <Popover open={abierto} onOpenChange={(o) => { if (!o) onCerrar() }}>
      <PopoverAnchor asChild>
        <div ref={anclaRef} className="relative">{children}</div>
      </PopoverAnchor>
      <PopoverContent
        container={contenedor}
        align="start"
        sideOffset={6}
        // El foco se queda en el input: se sigue escribiendo mientras la lista está abierta.
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onInteractOutside={(e) => {
          if (anclaRef.current?.contains(e.target as Node)) e.preventDefault()
        }}
        className="w-[var(--radix-popover-trigger-width)] rounded-xl border-border bg-card p-0 shadow-lg"
      >
        <div className="max-h-72 overflow-y-auto overscroll-contain p-1" data-lenis-prevent>
          {lista}
        </div>
      </PopoverContent>
    </Popover>
  )
}

interface SocioInfo {
  vencimiento: string // dd/MM/yyyy, como viene de alumnos
  deudas: "cargando" | "ok" | "error"
  debe: number   // el socio le debe al gimnasio
  aFavor: number // el gimnasio le debe al socio
  pendientes: DeudaPendiente[] // deudas del socio con el gimnasio, sin pagar
}

const Chip = ({ tono, icono: Icono, children }: {
  tono: "neutro" | "ok" | "alerta" | "aviso"
  icono?: React.ElementType
  children: React.ReactNode
}) => (
  <span className={cn(
    "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold",
    tono === "neutro" && "bg-background text-muted-foreground",
    tono === "ok" && "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
    tono === "alerta" && "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300",
    tono === "aviso" && "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300",
  )}>
    {Icono && <Icono className={cn("h-3 w-3", Icono === Loader2 && "animate-spin")} aria-hidden />}
    {children}
  </span>
)

// Resumen del socio elegido: quién es, cuándo vence y si tiene deudas o saldo a favor.
function FichaSocio({ nombre, dni, info, onCobrar, enPago }: {
  nombre: string
  dni: string
  info: SocioInfo
  onCobrar: () => void
  enPago: boolean // todas sus deudas ya están agregadas como ítems
}) {
  const venc = info.vencimiento ? parse(info.vencimiento, "dd/MM/yyyy", new Date()) : null
  const dias = venc && !isNaN(venc.getTime()) ? differenceInCalendarDays(venc, new Date()) : null

  const vencimiento =
    dias === null ? <span className="text-muted-foreground">Sin vencimiento cargado</span>
    : dias < 0 ? <span className="font-semibold text-rose-700 dark:text-rose-400">Venció el {info.vencimiento} · hace {-dias} {-dias === 1 ? "día" : "días"}</span>
    : dias === 0 ? <span className="font-semibold text-amber-700 dark:text-amber-400">Vence hoy</span>
    : <span className="text-muted-foreground">Vence el <span className="font-semibold text-foreground">{info.vencimiento}</span> · en {dias} {dias === 1 ? "día" : "días"}</span>

  return (
    <div className="rounded-xl bg-muted/60 px-3 py-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <p className="min-w-0 truncate text-sm font-bold">{nombre}</p>
        <p className="shrink-0 text-xs text-muted-foreground tabular-nums">DNI {dni}</p>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
        <span className="inline-flex items-center gap-1.5">
          <CalendarClock className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
          {vencimiento}
        </span>
        <span className="inline-flex flex-wrap gap-1.5" aria-live="polite">
          {info.deudas === "cargando" && <Chip tono="neutro" icono={Loader2}>Verificando deudas…</Chip>}
          {info.deudas === "error" && <Chip tono="aviso" icono={AlertTriangle}>No se pudieron verificar las deudas</Chip>}
          {info.deudas === "ok" && info.debe > 0 && (
            enPago ? (
              <Chip tono="neutro" icono={Check}>Deuda de {pesos(info.debe)} en este pago</Chip>
            ) : (
              <button
                type="button"
                onClick={onCobrar}
                title={info.pendientes.map(d => `${pesos(d.Monto)} · ${d.Motivo}`).join("\n")}
                className="group inline-flex items-center gap-1 rounded-full bg-rose-100 py-0.5 pl-2 pr-0.5 text-xs font-bold text-rose-800 transition-colors hover:bg-rose-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:bg-rose-950 dark:text-rose-300 dark:hover:bg-rose-900"
              >
                <AlertCircle className="h-3 w-3" aria-hidden />
                Debe {pesos(info.debe)}
                <span className="ml-0.5 rounded-full bg-rose-700 px-1.5 py-px text-[11px] text-white group-hover:bg-rose-800 dark:bg-rose-500 dark:text-rose-950">
                  Cobrar
                </span>
              </button>
            )
          )}
          {info.deudas === "ok" && info.aFavor > 0 && <Chip tono="ok" icono={Wallet}>A favor {pesos(info.aFavor)}</Chip>}
          {info.deudas === "ok" && info.debe === 0 && info.aFavor === 0 && <Chip tono="ok" icono={Check}>Sin deudas</Chip>}
        </span>
      </div>
    </div>
  )
}

const parseLocalYMD = (str: string): Date => {
  const [y, m, d] = str.split("-")
  return new Date(Number(y), Number(m) - 1, Number(d))
}

export function AddPaymentDialog({ open, onOpenChange, onPaymentAdded, onMemberUpdated, currentTurno, }: AddPaymentDialogProps) {

  const [dniError, setDniError] = useState("")
  const [socioInfo, setSocioInfo] = useState<SocioInfo | null>(null)
  const socioPedido = useRef("")
  const { planes, alumnos } = useAppData()
  const { user } = useUser()
  const [formData, setFormData] = useState({
    dni: "",
    name: "",
    paymentDate: format(new Date(), "yyyy-MM-dd"),
    expirationDate: "",
    responsable: user?.nombre,
    turno: ""
  })
  const [items, setItems] = useState<Item[]>([])
  const [metodoDefecto, setMetodoDefecto] = useState<Metodo>("Efectivo")
  const [query, setQuery] = useState("")
  const [activo, setActivo] = useState(0)
  const [itemsError, setItemsError] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [socioQuery, setSocioQuery] = useState("")
  const [socioActivo, setSocioActivo] = useState(0)
  const [socioAbierto, setSocioAbierto] = useState(false)
  const [itemsAbierto, setItemsAbierto] = useState(false)
  const [dejaDeuda, setDejaDeuda] = useState(false)
  const [saldo, setSaldo] = useState("")
  const [motivoSaldo, setMotivoSaldo] = useState("")
  const [motivoEditado, setMotivoEditado] = useState(false)
  const keySeq = useRef(0)
  const searchRef = useRef<HTMLInputElement>(null)
  const [modalEl, setModalEl] = useState<HTMLDivElement | null>(null)

  const plan = items.find(i => esPlan(i.tipo))
  const total = items.reduce((acc, i) => acc + subtotal(i), 0)

  // "Queda debiendo": el saldo se descuenta del plan, o si no hay, del ítem más caro.
  // Las deudas que se están cobrando no pueden dejar saldo.
  const itemSaldo = plan ?? items
    .filter(i => !i.deudaId)
    .reduce<Item | undefined>((max, i) => (!max || Number(i.precio) > Number(max.precio) ? i : max), undefined)
  const saldoNum = dejaDeuda ? Number(saldo) || 0 : 0
  const saldoValido = !!itemSaldo && saldoNum > 0 && saldoNum < (Number(itemSaldo.precio) || 0)
  const saldoAplicado = dejaDeuda && saldoValido ? saldoNum : 0
  const abona = total - saldoAplicado

  // Lo que paga cada ítem, ya sin el saldo que queda debiendo.
  const pagaItem = (i: Item) => subtotal(i) - (i === itemSaldo ? saldoAplicado : 0)
  const parteDividida = (i: Item) => (i.division !== undefined ? Number(i.division) || 0 : 0)
  // Un plan dividido aporta una parte a su método y el resto al otro.
  const divisionValida = (i: Item) => {
    const parte = parteDividida(i)
    return parte > 0 && parte < pagaItem(i)
  }

  const porMetodo = METODOS
    .map(m => ({
      ...m,
      monto: items.reduce((acc, i) => {
        const parte = divisionValida(i) ? parteDividida(i) : 0
        if (i.metodo === m.value) return acc + pagaItem(i) - parte
        if (otroMetodo(i.metodo) === m.value) return acc + parte
        return acc
      }, 0),
    }))
    .filter(m => m.monto > 0)
  const mixto = porMetodo.length > 1

  const motivoPorDefecto = itemSaldo ? `Saldo ${itemSaldo.nombre}` : ""
  useEffect(() => {
    if (!motivoEditado) setMotivoSaldo(motivoPorDefecto)
  }, [motivoPorDefecto, motivoEditado])

  // Deudas del socio que todavía no están en el pago.
  const deudasSinCobrar = (socioInfo?.pendientes ?? []).filter(d => !items.some(i => i.deudaId === d.ID))

  const cobrarDeudas = () => {
    if (!deudasSinCobrar.length) return
    setItems(prev => [
      ...prev,
      ...deudasSinCobrar.map(d => {
        const tipo = tipoDeudaSugerido(d.Motivo)
        return {
          key: ++keySeq.current,
          planId: `deuda-${d.ID}`,
          nombre: nombreDeuda(tipo),
          tipo,
          precio: String(d.Monto),
          cantidad: 1,
          metodo: metodoDefecto,
          numeroClases: 0,
          deudaId: d.ID,
          motivo: d.Motivo,
        }
      }),
    ])
    setItemsError("")
  }

  // Nombre del ítem de pago de deuda tal como está en el catálogo ("PAGO DE DEUDA GIMNASIO").
  function nombreDeuda(tipo: TipoDeuda) {
    return planes.find(p => p.Tipo === tipo)?.["Plan o Producto"] ?? `PAGO DE ${tipo}`
  }

  const cambiarTipoDeuda = (item: Item) => {
    const tipo: TipoDeuda = item.tipo === "DEUDA GIMNASIO" ? "DEUDA CLASES" : "DEUDA GIMNASIO"
    actualizarItem(item.key, { tipo, nombre: nombreDeuda(tipo) })
  }

  // Al cambiar de socio, las deudas del anterior salen del pago.
  const quitarDeudasDelPago = () => setItems(prev => prev.filter(i => !i.deudaId))

  const montoQuery = montoBuscado(query)
  const resultados = useMemo(
    () => montoQuery !== null
      ? buscarPorMonto(planes, montoQuery, p => Number(p.Precio) || 0)
      : buscar(planes, query, p => `${p["Plan o Producto"]} ${p.Tipo}`, p => p["Plan o Producto"]),
    [query, planes, montoQuery]
  )

  useEffect(() => { setActivo(0) }, [query])
  // Con las flechas, el resultado marcado queda siempre a la vista dentro de la lista.
  useEffect(() => {
    document.getElementById(`resultado-${resultados[activo]?.ID}`)?.scrollIntoView({ block: "nearest" })
  }, [activo, resultados])

  const handleChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
  }

  const agregarItem = (planID: string) => {
    const p = planes.find(x => x.ID === planID)
    if (!p) return
    setItemsError("")

    if (esPlan(p.Tipo) && plan) {
      setItemsError(`Ya hay un plan en este pago (${plan.nombre}). Quitalo para cargar otro.`)
      return
    }

    const existente = items.find(i => i.planId === p.ID)
    if (existente) {
      // Mismo producto otra vez: suma cantidad en vez de duplicar la fila.
      if (!esPlan(p.Tipo)) {
        setItems(prev => prev.map(i => i.key === existente.key ? { ...i, cantidad: Math.min(i.cantidad + 1, 50) } : i))
      }
    } else {
      setItems(prev => [...prev, {
        key: ++keySeq.current,
        planId: p.ID,
        nombre: p["Plan o Producto"],
        tipo: p.Tipo,
        precio: String(p.Precio ?? ""),
        cantidad: 1,
        metodo: metodoDefecto,
        numeroClases: parseInt(String(p.numero_Clases ?? "0")) || 0,
      }])
    }
    setQuery("")
    searchRef.current?.focus()
  }

  const actualizarItem = (key: number, cambios: Partial<Item>) =>
    setItems(prev => prev.map(i => i.key === key ? { ...i, ...cambios } : i))

  const quitarItem = (key: number) => {
    setItems(prev => prev.filter(i => i.key !== key))
    setItemsError("")
  }

  // Escape lo maneja el popover (cierra la lista sin cerrar el modal).
  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const hay = itemsAbierto && resultados.length > 0
    if (e.key === "ArrowDown" && hay) {
      e.preventDefault()
      setActivo(a => (a + 1) % resultados.length)
    } else if (e.key === "ArrowUp" && hay) {
      e.preventDefault()
      setActivo(a => (a - 1 + resultados.length) % resultados.length)
    } else if (e.key === "Enter" && hay) {
      // Enter agrega el resultado marcado; sin búsqueda, sigue al próximo campo (FormEnterToTab).
      e.preventDefault()
      e.stopPropagation()
      agregarItem(resultados[activo].ID)
    }
  }

  // Socio: se busca por DNI o por nombre.
  const socioResultados = useMemo(() => {
    const q = socioQuery.trim()
    if (!q || (formData.dni && q === formData.dni)) return []
    if (/^\d+$/.test(q)) {
      return alumnos.filter(a => String(a.DNI ?? "").startsWith(q)).slice(0, MAX_SUGERENCIAS)
    }
    return buscar(alumnos, q, a => String(a.Nombre ?? ""), a => String(a.Nombre ?? ""))
  }, [socioQuery, alumnos, formData.dni])

  useEffect(() => { setSocioActivo(0) }, [socioQuery])
  useEffect(() => {
    document.getElementById(`socio-${socioResultados[socioActivo]?.DNI}`)?.scrollIntoView({ block: "nearest" })
  }, [socioActivo, socioResultados])

  const elegirSocio = (dni: string) => {
    setSocioQuery(dni)
    cargarSocio(dni)
    searchRef.current?.focus()
  }

  const handleSocioKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const hay = socioAbierto && socioResultados.length > 0
    if (e.key === "ArrowDown" && hay) {
      e.preventDefault()
      setSocioActivo(a => (a + 1) % socioResultados.length)
    } else if (e.key === "ArrowUp" && hay) {
      e.preventDefault()
      setSocioActivo(a => (a - 1 + socioResultados.length) % socioResultados.length)
    } else if (e.key === "Enter" && hay) {
      e.preventDefault()
      e.stopPropagation()
      elegirSocio(String(socioResultados[socioActivo].DNI))
    }
  }

  // Al salir del campo con un DNI escrito a mano, se busca como antes.
  const handleSocioBlur = () => {
    setSocioAbierto(false)
    const q = socioQuery.trim()
    if (/^\d+$/.test(q) && q !== formData.dni) cargarSocio(q)
  }

  const cargarSocio = async (dni: string) => {
    const alumno = alumnos.find(a => a.DNI === dni)

    if (socioPedido.current !== dni) quitarDeudasDelPago()
    socioPedido.current = dni

    if (alumno) {
      setFormData(prev => ({ ...prev, dni, name: alumno.Nombre }))
      setDniError("")
      setSocioInfo({ vencimiento: alumno.Fecha_vencimiento || "", deudas: "cargando", debe: 0, aFavor: 0, pendientes: [] })

      try {
        const { data } = await axios.get(`${process.env.NEXT_PUBLIC_BACKEND_URL}/api/deudas/alumno/${dni}`)
        if (socioPedido.current !== dni) return // ya eligieron a otro socio

        const sumar = (tipo: string) => data.detalle
          .filter((d: any) => d.Tipo === tipo && d.Estado === "No pagado")
          .reduce((acc: number, d: any) => acc + Number(d.Monto || 0), 0)

        const pendientes: DeudaPendiente[] = data.detalle
          .filter((d: any) => d.Tipo === "El alumno le debe al gimnasio" && d.Estado === "No pagado" && Number(d.Monto) > 0)
          .map((d: any) => ({ ID: String(d.ID), Monto: Number(d.Monto), Motivo: d.Motivo || "", Fecha: d.Fecha || "" }))

        setSocioInfo(prev => prev && {
          ...prev,
          deudas: "ok",
          debe: sumar("El alumno le debe al gimnasio"),
          aFavor: sumar("El gimnasio le debe al alumno"),
          pendientes,
        })
      } catch (error) {
        console.error("Error al consultar deuda del alumno:", error)
        if (socioPedido.current !== dni) return
        setSocioInfo(prev => prev && { ...prev, deudas: "error" })
      }
    } else if (dni.length >= 6) {
      setFormData(prev => ({ ...prev, dni, name: "" }))
      setSocioInfo(null)
      setDniError("No se encontró un socio con ese DNI")
    } else {
      setFormData(prev => ({ ...prev, dni, name: "" }))
      setSocioInfo(null)
      setDniError("")
    }
  }

  const handleDateChange = (field: "paymentDate" | "expirationDate", date: Date | undefined) => {
    if (!date) return
    const formattedDate = format(date, "yyyy-MM-dd")
    setFormData((prev) => ({ ...prev, [field]: formattedDate }))
  }

  const resetForm = () => {
    setFormData({
      dni: "",
      name: "",
      paymentDate: format(new Date(), "yyyy-MM-dd"),
      expirationDate: "",
      responsable: user?.nombre || "",
      turno: ""
    })
    setItems([])
    setSocioQuery("")
    setQuery("")
    setItemsError("")
    setMetodoDefecto("Efectivo")
    setDniError("")
    setSocioInfo(null)
    socioPedido.current = ""
    setDejaDeuda(false)
    setSaldo("")
    setMotivoSaldo("")
    setMotivoEditado(false)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!formData.dni || !formData.name) {
      notify.error("Ingresá el DNI de un socio registrado.")
      return
    }
    if (items.length === 0) {
      setItemsError("Agregá al menos un plan o producto.")
      searchRef.current?.focus()
      return
    }
    if (items.some(i => !(Number(i.precio) > 0))) {
      setItemsError("Cada ítem necesita un precio mayor a $0.")
      return
    }
    const malDividido = items.find(i => i.division !== undefined && !divisionValida(i))
    if (malDividido) {
      setItemsError(`Revisá cómo se divide ${malDividido.nombre}: la parte con ${corto(otroMetodo(malDividido.metodo))} tiene que ser mayor a $0 y menor a ${pesos(pagaItem(malDividido))}.`)
      return
    }
    // Si quitaron todos los ítems a los que se les puede dejar saldo, "Queda debiendo" no aplica.
    const conSaldo = dejaDeuda && !!itemSaldo
    if (conSaldo && itemSaldo) {
      if (!saldoValido) {
        setItemsError(`Lo que queda debiendo tiene que ser mayor a $0 y menor a ${pesos(Number(itemSaldo.precio) || 0)} (${itemSaldo.nombre}).`)
        return
      }
      if (!motivoSaldo.trim()) {
        setItemsError("Escribí el motivo de la deuda.")
        return
      }
    }
    if (!formData.paymentDate || !formData.expirationDate || !formData.responsable || !formData.turno) {
      notify.error("Por favor completa todos los campos antes de enviar.");
      return;
    }

    // Snapshot antes de resetear el form (UI optimista).
    const dni = formData.dni
    const planSnapshot = plan
    const expirationDateFormatted = format(parse(formData.expirationDate, "yyyy-MM-dd", new Date()), "dd/MM/yyyy")

    // Los productos y servicios guardan el vencimiento por defecto (pago + 1 mes), como siempre.
    // Solo el plan lleva la fecha elegida en el campo Vencimiento.
    const vencimientoPorDefecto = format(addMonths(parseLocalYMD(formData.paymentDate), 1), "yyyy-MM-dd")

    const payload = {
      "Socio DNI": dni,
      "Nombre": formData.name,
      "Fecha de Pago": formData.paymentDate,
      "Fecha de Vencimiento": vencimientoPorDefecto,
      "Responsable": user?.nombre,
      "Turno": formData.turno,
      items: items.map(i => ({
        "Ultimo_Plan": i.nombre,
        "Tipo": i.tipo,
        "Monto": String(Number(i.precio)),
        "Método de Pago": i.metodo,
        "Cantidad": i.cantidad,
        "Clases_pagadas": i.numeroClases,
        ...(esPlan(i.tipo) ? { "Fecha de Vencimiento": formData.expirationDate } : {}),
        ...(i.deudaId ? { "DeudaID": i.deudaId } : {}),
        ...(i.division !== undefined
          ? { "Division": { Monto: parteDividida(i), "Método de Pago": otroMetodo(i.metodo) } }
          : {}),
      })),
      // Pago parcial: el backend descuenta el saldo de ese ítem y crea la deuda.
      "Deuda": conSaldo && itemSaldo
        ? { Monto: saldoNum, Motivo: motivoSaldo.trim(), Item: items.indexOf(itemSaldo) }
        : null,
    }

    const resumen = [
      items.length > 1 ? `¡Pago de ${items.length} ítems cargado!` : "¡Pago cargado con éxito!",
      conSaldo ? `Queda debiendo ${pesos(saldoNum)}.` : "",
      items.some(i => i.deudaId) ? "Deuda cobrada." : "",
    ].filter(Boolean).join(" ")

    // UI optimista: cerrar y confirmar al instante; el write va en background.
    if (planSnapshot) {
      onMemberUpdated(dni, expirationDateFormatted, planSnapshot.nombre, planSnapshot.numeroClases)
    }
    notify.success(resumen)
    resetForm()
    onOpenChange(false)

    // Write en background. Si falla, avisamos (se guarda todo o nada).
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_URL}/api/pagos/lote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        notify.error(body?.message
          ? `No se registró el pago: ${body.message}`
          : "¡Error al registrar el pago! No se guardó ningún ítem: revisá e intentá de nuevo.")
        return
      }

      // El pago se guardó pero falló algo de las deudas: hay que corregirlo a mano.
      for (const aviso of body?.avisos ?? []) notify.error(aviso)

      onPaymentAdded()
    } catch (error) {
      notify.error("¡Error al registrar el pago! No se guardó ningún ítem: revisá e intentá de nuevo.")
      console.error("Error al enviar el pago:", error)
    }
  }

  useEffect(() => {
    if (user?.nombre) {
      setFormData((prev) => ({ ...prev, responsable: user.nombre }))
    }
  }, [user])

  useEffect(() => {
    if (open) {
      setFormData(prev => ({
        ...prev,
        turno: currentTurno,
        expirationDate: prev.expirationDate || format(addMonths(new Date(), 1), "yyyy-MM-dd"),
      }))
    }
  }, [open])

  useEffect(() => {
    if (!formData.paymentDate) return
    const nuevaExp = format(
      addMonths(parseLocalYMD(formData.paymentDate), 1),
      "yyyy-MM-dd"
    )
    setFormData(prev => ({ ...prev, expirationDate: nuevaExp }))
  }, [formData.paymentDate])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* Alto fijo: lo que se agrega (ítems, avisos, vencimiento) se desplaza adentro y
          las listas de sugerencias flotan encima, así el modal nunca cambia de tamaño. */}
      <DialogContent
        ref={setModalEl}
        aria-describedby={undefined}
        // overflow-visible: las listas de sugerencias se montan acá adentro y pueden asomar
        // por fuera del borde del modal. El scroll lo hace el cuerpo del formulario.
        className="flex h-[min(780px,90dvh)] w-[95vw] max-w-[560px] flex-col gap-0 overflow-visible rounded-2xl p-0 md:pb-0"
      >
        <DialogHeader className="px-6 pt-6 pb-2">
          <DialogTitle className="flex items-center font-bold">
            <CreditCard className="mr-2 h-5 w-5 text-brand-500" />
            Registrar Nuevo Pago
          </DialogTitle>
        </DialogHeader>
        <FormEnterToTab onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto px-6" data-lenis-prevent>
          <div className="grid gap-5 py-4">
            <div className="space-y-2">
              <Label htmlFor="dni">Socio</Label>
              <Sugerencias
                contenedor={modalEl}
                abierto={socioAbierto && socioResultados.length > 0}
                onCerrar={() => setSocioAbierto(false)}
                lista={
                  <ul id="resultados-socios" role="listbox">
                    {socioResultados.map((a, idx) => (
                      <li
                        key={a.DNI}
                        id={`socio-${a.DNI}`}
                        role="option"
                        aria-selected={idx === socioActivo}
                        onMouseDown={(e) => { e.preventDefault(); elegirSocio(String(a.DNI)) }}
                        onMouseEnter={() => setSocioActivo(idx)}
                        className={cn(
                          "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2",
                          idx === socioActivo && "bg-muted"
                        )}
                      >
                        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{a.Nombre}</span>
                        <span className="text-sm text-muted-foreground tabular-nums">{a.DNI}</span>
                      </li>
                    ))}
                  </ul>
                }
              >
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="dni"
                  role="combobox"
                  aria-expanded={socioAbierto && socioResultados.length > 0}
                  aria-controls="resultados-socios"
                  aria-activedescendant={socioResultados.length ? `socio-${socioResultados[socioActivo]?.DNI}` : undefined}
                  autoComplete="off"
                  placeholder="DNI o nombre del socio"
                  value={socioQuery}
                  onFocus={() => setSocioAbierto(true)}
                  onChange={(e) => {
                    const v = e.target.value
                    setSocioQuery(v)
                    setSocioAbierto(true)
                    // Si cambia lo escrito, el socio elegido deja de valer hasta elegir otro.
                    if (formData.dni && v.trim() !== formData.dni) {
                      setFormData(prev => ({ ...prev, dni: "", name: "" }))
                      setDniError("")
                      setSocioInfo(null)
                      socioPedido.current = ""
                      quitarDeudasDelPago()
                    }
                  }}
                  onKeyDown={handleSocioKeyDown}
                  onBlur={handleSocioBlur}
                  className="pl-8"
                  required
                />
              </Sugerencias>

              {formData.name && socioInfo && (
                <FichaSocio
                  nombre={formData.name}
                  dni={formData.dni}
                  info={socioInfo}
                  onCobrar={cobrarDeudas}
                  enPago={socioInfo.pendientes.length > 0 && deudasSinCobrar.length === 0}
                />
              )}
              {dniError && <p role="alert" className="text-sm font-medium text-rose-600 dark:text-rose-400">{dniError}</p>}
            </div>

            <div className="space-y-2">
              <span id="metodo-defecto" className="text-sm font-medium leading-none">Método de pago</span>
              <div role="group" aria-labelledby="metodo-defecto" className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
                {METODOS.map(m => (
                  <button
                    key={m.value}
                    type="button"
                    aria-pressed={metodoDefecto === m.value}
                    onClick={() => setMetodoDefecto(m.value)}
                    className={cn(
                      "rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500",
                      metodoDefecto === m.value
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="buscar-item">Ítems</Label>

              {items.length > 0 && (
                <ul className="divide-y divide-border rounded-xl border border-border">
                  {items.map(item => {
                    const plural = item.cantidad > 1
                    return (
                      <li key={item.key} className="px-3 py-2.5">
                        <div className="flex items-start gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold">{item.nombre}</p>
                            {item.deudaId ? (
                              <p className="flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground">
                                <button
                                  type="button"
                                  onClick={() => cambiarTipoDeuda(item)}
                                  title="Cambiar entre deuda de gimnasio y de clases"
                                  className="shrink-0 rounded font-bold uppercase tracking-wider underline decoration-dotted underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                                >
                                  {item.tipo}
                                </button>
                                {item.motivo && <span className="truncate">· {item.motivo}</span>}
                              </p>
                            ) : (
                              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                                {item.tipo}{esPlan(item.tipo) && item.numeroClases ? ` · ${item.numeroClases} clases` : ""}
                              </p>
                            )}
                          </div>
                          <span className="pt-0.5 text-sm font-bold tabular-nums">{pesos(subtotal(item))}</span>
                          <button
                            type="button"
                            onClick={() => quitarItem(item.key)}
                            aria-label={`Quitar ${item.nombre}`}
                            className="-mr-1 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <MetodoChip
                            metodo={item.metodo}
                            onClick={() => actualizarItem(item.key, { metodo: otroMetodo(item.metodo) })}
                            label={`Método de ${item.nombre}: ${corto(item.metodo)}. Tocar para cambiar`}
                          />

                          {item.division !== undefined ? (
                            <span className="text-xs font-semibold tabular-nums text-muted-foreground">
                              {divisionValida(item) ? pesos(pagaItem(item) - parteDividida(item)) : "—"}
                            </span>
                          ) : esPlan(item.tipo) && !item.deudaId && (
                            <button
                              type="button"
                              onClick={() => {
                                actualizarItem(item.key, { division: String(Math.round(pagaItem(item) / 2)) })
                                setTimeout(() => document.getElementById(`division-${item.key}`)?.focus(), 0)
                              }}
                              title="Pagar una parte con efectivo y otra con Mercado Pago"
                              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                            >
                              <Split className="h-3 w-3" aria-hidden />
                              Dividir
                            </button>
                          )}

                          {!esPlan(item.tipo) && (
                            <div className="flex items-center rounded-lg border border-border">
                              <button
                                type="button"
                                onClick={() => actualizarItem(item.key, { cantidad: Math.max(1, item.cantidad - 1) })}
                                disabled={item.cantidad <= 1}
                                aria-label={`Restar un ${item.nombre}`}
                                className="p-1.5 text-muted-foreground hover:text-foreground disabled:opacity-40"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="min-w-[1.5rem] text-center text-sm font-semibold tabular-nums" aria-live="polite">{item.cantidad}</span>
                              <button
                                type="button"
                                onClick={() => actualizarItem(item.key, { cantidad: Math.min(50, item.cantidad + 1) })}
                                aria-label={`Sumar un ${item.nombre}`}
                                className="p-1.5 text-muted-foreground hover:text-foreground"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}

                          <div className="ml-auto flex items-center gap-1.5">
                            {plural && <span className="text-xs text-muted-foreground">c/u</span>}
                            <div className="relative w-28">
                              <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">$</span>
                              <Input
                                type="number"
                                min="0"
                                inputMode="decimal"
                                aria-label={`Precio de ${item.nombre}${plural ? " por unidad" : ""}`}
                                value={item.precio}
                                onChange={(e) => actualizarItem(item.key, { precio: e.target.value })}
                                // El monto de una deuda que se cobra es el de la deuda: no se edita.
                                readOnly={!!item.deudaId}
                                title={item.deudaId ? "Es el monto de la deuda" : undefined}
                                className={cn("h-8 pl-6 text-right tabular-nums", item.deudaId && "bg-muted text-muted-foreground")}
                              />
                            </div>
                          </div>
                        </div>

                        {item.division !== undefined && (
                          <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-dashed border-border pt-2">
                            <MetodoChip
                              metodo={otroMetodo(item.metodo)}
                              // Tocar cualquiera de los dos chips intercambia los métodos de las dos partes.
                              onClick={() => actualizarItem(item.key, { metodo: otroMetodo(item.metodo) })}
                              label={`Segunda parte de ${item.nombre}: ${corto(otroMetodo(item.metodo))}. Tocar para intercambiar`}
                            />
                            <div className="ml-auto flex items-center gap-1.5">
                              <div className="relative w-28">
                                <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">$</span>
                                <Input
                                  id={`division-${item.key}`}
                                  type="number"
                                  min="0"
                                  inputMode="decimal"
                                  aria-label={`Parte de ${item.nombre} con ${corto(otroMetodo(item.metodo))}`}
                                  aria-invalid={item.division !== "" && !divisionValida(item)}
                                  value={item.division}
                                  onChange={(e) => actualizarItem(item.key, { division: e.target.value })}
                                  className="h-8 pl-6 text-right tabular-nums"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => actualizarItem(item.key, { division: undefined })}
                                aria-label="Quitar división: todo con un solo método"
                                title="Pagar todo con un solo método"
                                className="-mr-1 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>
                            {item.division !== "" && !divisionValida(item) && (
                              <p className="w-full text-xs font-medium text-rose-600 dark:text-rose-400">
                                Tiene que ser mayor a $0 y menor a {pesos(pagaItem(item))}.
                              </p>
                            )}
                          </div>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}

              <Sugerencias
                contenedor={modalEl}
                abierto={itemsAbierto && query.trim() !== ""}
                onCerrar={() => setItemsAbierto(false)}
                lista={
                  <ul id="resultados-items" role="listbox">
                    {montoQuery !== null && resultados.length > 0 && (
                      <li role="presentation" className="px-3 pb-1 pt-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        Precios cercanos a {pesos(montoQuery)}
                      </li>
                    )}
                    {resultados.length === 0 && (
                      <li className="px-3 py-2 text-sm text-muted-foreground">Sin resultados para “{query.trim()}”</li>
                    )}
                    {resultados.map((p, idx) => (
                      <li
                        key={p.ID}
                        id={`resultado-${p.ID}`}
                        role="option"
                        aria-selected={idx === activo}
                        onMouseDown={(e) => { e.preventDefault(); agregarItem(p.ID) }}
                        onMouseEnter={() => setActivo(idx)}
                        className={cn(
                          "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2",
                          idx === activo && "bg-muted"
                        )}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold">{p["Plan o Producto"]}</p>
                          <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                            {p.Tipo}{esPlan(p.Tipo) && p.numero_Clases ? ` · ${p.numero_Clases} clases` : ""}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <span className="block text-sm font-semibold tabular-nums">{pesos(Number(p.Precio) || 0)}</span>
                          {montoQuery !== null && (() => {
                            const dif = (Number(p.Precio) || 0) - montoQuery
                            return (
                              <span className={cn(
                                "block text-[11px] font-semibold tabular-nums",
                                dif === 0 ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground"
                              )}>
                                {dif === 0 ? "Exacto" : `${dif > 0 ? "+" : "−"}${pesos(Math.abs(dif))}`}
                              </span>
                            )
                          })()}
                        </div>
                      </li>
                    ))}
                  </ul>
                }
              >
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="buscar-item"
                  ref={searchRef}
                  role="combobox"
                  aria-expanded={itemsAbierto && query.trim() !== ""}
                  aria-controls="resultados-items"
                  aria-activedescendant={resultados.length ? `resultado-${resultados[activo]?.ID}` : undefined}
                  autoComplete="off"
                  placeholder={items.length ? "Agregar otro plan, producto o monto…" : "Buscar plan, producto o monto…"}
                  value={query}
                  onFocus={() => setItemsAbierto(true)}
                  onBlur={() => setItemsAbierto(false)}
                  onChange={(e) => { setQuery(e.target.value); setItemsAbierto(true) }}
                  onKeyDown={handleSearchKeyDown}
                  className="pl-8"
                />
              </Sugerencias>

              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Accesos rápidos">
                {ACCESOS_RAPIDOS.map(acceso => {
                  const p = planes.find(x => String(x.ID) === acceso.id)
                  if (!p) return null
                  const enPago = items.some(i => i.planId === p.ID)
                  // Un plan bloquea a los otros planes; los productos se pueden sumar de a uno.
                  const bloqueado = esPlan(p.Tipo) && !!plan && !enPago
                  return (
                    <button
                      key={acceso.id}
                      type="button"
                      onClick={() => agregarItem(p.ID)}
                      disabled={bloqueado || (enPago && esPlan(p.Tipo))}
                      title={`${p["Plan o Producto"]} · ${pesos(Number(p.Precio) || 0)}`}
                      aria-pressed={enPago}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:cursor-not-allowed",
                        enPago
                          ? "border-brand-500/40 bg-brand-500/10 text-brand-700 dark:text-brand-300"
                          : "border-border bg-card text-foreground hover:border-brand-500/40 hover:bg-brand-500/5 disabled:opacity-40 disabled:hover:border-border disabled:hover:bg-card"
                      )}
                    >
                      {enPago ? <Check className="h-3 w-3" aria-hidden /> : <Plus className="h-3 w-3 text-muted-foreground" aria-hidden />}
                      {acceso.label}
                    </button>
                  )
                })}
              </div>

              {itemsError && <p role="alert" className="text-sm font-medium text-rose-600 dark:text-rose-400">{itemsError}</p>}
            </div>

            {itemSaldo && (
              <div className="space-y-3">
                <label className="flex w-fit cursor-pointer items-center gap-2 text-sm font-medium">
                  <Checkbox
                    checked={dejaDeuda}
                    onCheckedChange={(v) => { setDejaDeuda(v === true); setItemsError("") }}
                  />
                  Queda debiendo
                </label>

                {dejaDeuda && (
                  <div className="grid grid-cols-[8.5rem_1fr] gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="saldo" className="text-xs text-muted-foreground">Monto</Label>
                      <div className="relative">
                        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">$</span>
                        <Input
                          id="saldo"
                          type="number"
                          min="0"
                          inputMode="decimal"
                          placeholder="0"
                          value={saldo}
                          onChange={(e) => { setSaldo(e.target.value); setItemsError("") }}
                          aria-invalid={saldo !== "" && !saldoValido}
                          className="pl-6 text-right tabular-nums"
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="motivo-saldo" className="text-xs text-muted-foreground">Motivo</Label>
                      <Input
                        id="motivo-saldo"
                        value={motivoSaldo}
                        onChange={(e) => { setMotivoSaldo(e.target.value); setMotivoEditado(true) }}
                      />
                    </div>
                    <p className={cn(
                      "col-span-2 -mt-1 text-xs",
                      saldo !== "" && !saldoValido ? "font-medium text-rose-600 dark:text-rose-400" : "text-muted-foreground"
                    )}>
                      {saldo !== "" && !saldoValido
                        ? `Tiene que ser menor a ${pesos(Number(itemSaldo.precio) || 0)}, el precio de ${itemSaldo.nombre}.`
                        : `Se descuenta de ${itemSaldo.nombre} y se crea la deuda en Deudas.`}
                    </p>
                  </div>
                )}
              </div>
            )}

            {plan && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="paymentDate">Fecha de Pago</Label>
                  <DatePicker
                    disabled
                    date={
                      formData.paymentDate
                        ? parseLocalYMD(formData.paymentDate)
                        : new Date()
                    }
                    setDate={(date) => handleDateChange("paymentDate", date)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="expirationDate">Vencimiento <span className="font-normal text-muted-foreground">({plan.nombre})</span></Label>
                  <DatePicker
                    date={
                      formData.expirationDate
                        ? parseLocalYMD(formData.expirationDate)
                        : addMonths(new Date(), 1)
                    }
                    setDate={(date) => handleDateChange("expirationDate", date)}
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="turno">Turno</Label>
                <Input id="turno" value={formData.turno} disabled />
              </div>
              <div className="space-y-2">
                <Label htmlFor="responsable">Responsable</Label>
                <Input
                  id="responsable"
                  placeholder="Nombre del recepcionista"
                  value={user?.nombre}
                  disabled
                />
              </div>
            </div>
          </div>
          </div>

          <div className="space-y-4 border-t border-border px-6 pt-4 pb-6">
          <div>
            {mixto && (
              <p className="mb-1 text-right text-sm text-muted-foreground tabular-nums">
                {porMetodo.map(m => `${m.corto} ${pesos(m.monto)}`).join(" · ")}
              </p>
            )}
            {saldoAplicado > 0 && (
              <p className="mb-1 text-right text-sm text-muted-foreground tabular-nums">
                Total {pesos(total)} · <span className="font-semibold text-rose-700 dark:text-rose-400">Queda debiendo {pesos(saldoAplicado)}</span>
              </p>
            )}
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
                {saldoAplicado > 0 ? "Abona" : "Total"}
              </span>
              <span className="text-2xl font-bold tabular-nums">{pesos(abona)}</span>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" className="bg-card border border-border rounded-xl font-bold hover:bg-muted" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
              <Button variant="orange" disabled={isSubmitting} type="submit" className="bg-brand-500 hover:bg-brand-600 text-white font-bold rounded-xl shadow-brand-btn btn-press">
                {isSubmitting ? "Registrando pago..." : 'Registrar pago'}
              </Button>
            </motion.div>
          </DialogFooter>
          </div>
        </FormEnterToTab>
      </DialogContent>
    </Dialog>
  )
}
