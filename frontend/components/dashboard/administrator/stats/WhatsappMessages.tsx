"use client"

import React, { useEffect, useMemo, useState } from "react"
import axios from "axios"
import dayjs from "dayjs"
import "dayjs/locale/es"
import { ChevronLeft, ChevronRight, MessageCircle, Search } from "lucide-react"
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
} from "@/components/ui/card"
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
dayjs.locale("es")

interface WhatsappMensaje {
    id: number
    nombre: string
    telefono: string
    plan: string
    vencimiento: string
    mensaje: string
    enviado_at: string
}

const API = `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/dashboard/whatsapp-mensajes`

const MensajeItem = ({
    m,
    onClick,
    formato,
}: {
    m: WhatsappMensaje
    onClick: () => void
    formato: string
}) => (
    <li
        onClick={onClick}
        className="px-2 py-3 rounded-lg hover:bg-muted/40 transition cursor-pointer"
    >
        <div className="flex justify-between items-start gap-2">
            <div className="flex flex-col min-w-0">
                <span className="font-bold text-sm truncate">
                    {m.nombre || m.telefono}
                </span>
                <span className="text-xs text-muted-foreground truncate">
                    {m.plan}
                    {m.vencimiento && ` · Vence: ${m.vencimiento}`}
                </span>
            </div>
            <span className="text-[10px] text-muted-foreground whitespace-nowrap shrink-0">
                {dayjs(m.enviado_at).format(formato)}
            </span>
        </div>
        <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
            {m.mensaje}
        </p>
    </li>
)

export const WhatsappMessages = () => {
    const [data, setData] = useState<WhatsappMensaje[]>([])
    const [loading, setLoading] = useState(true)
    const [selected, setSelected] = useState<WhatsappMensaje | null>(null)

    // Lista completa por día
    const hoy = dayjs().format("YYYY-MM-DD")
    const [verMas, setVerMas] = useState(false)
    const [fecha, setFecha] = useState(hoy)
    const [delDia, setDelDia] = useState<WhatsappMensaje[]>([])
    const [loadingDia, setLoadingDia] = useState(false)
    const [busqueda, setBusqueda] = useState("")

    useEffect(() => {
        setLoading(true)
        axios
            .get(API, { params: { limit: 20 } })
            .then(res => setData(res.data ?? []))
            .catch(err => {
                console.error("Error whatsapp-mensajes:", err)
                setData([])
            })
            .finally(() => setLoading(false))
    }, [])

    useEffect(() => {
        if (!verMas) return
        let cancelado = false
        setLoadingDia(true)
        axios
            .get(API, { params: { fecha } })
            .then(res => !cancelado && setDelDia(res.data ?? []))
            .catch(err => {
                console.error("Error whatsapp-mensajes del día:", err)
                if (!cancelado) setDelDia([])
            })
            .finally(() => !cancelado && setLoadingDia(false))
        return () => {
            cancelado = true
        }
    }, [verMas, fecha])

    const filtrados = useMemo(() => {
        const q = busqueda.trim().toLowerCase()
        if (!q) return delDia
        return delDia.filter(m =>
            [m.nombre, m.telefono, m.plan, m.mensaje].some(v => v?.toLowerCase().includes(q))
        )
    }, [delDia, busqueda])

    const cambiarDia = (dias: number) => {
        const nueva = dayjs(fecha).add(dias, "day").format("YYYY-MM-DD")
        if (nueva > hoy) return
        setFecha(nueva)
    }

    const abrirVerMas = () => {
        setFecha(hoy)
        setBusqueda("")
        setVerMas(true)
    }

    const etiquetaFecha =
        fecha === hoy
            ? "Hoy"
            : fecha === dayjs().subtract(1, "day").format("YYYY-MM-DD")
                ? "Ayer"
                : dayjs(fecha).format("dddd D [de] MMMM")

    return (
        <>
            <Card className="rounded-2xl border-border/60 shadow-soft hover:shadow-floating transition-shadow">
                <CardHeader className="flex flex-col items-center gap-2">
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-500 flex items-center justify-center">
                        <MessageCircle className="w-5 h-5" />
                    </div>
                    <CardTitle className="font-bold">Últimos mensajes de WhatsApp</CardTitle>
                </CardHeader>

                <CardContent>
                    {loading ? (
                        <div className="flex justify-center mt-8">
                            <div className="w-9 h-9 rounded-full border-4 border-emerald-500 border-t-transparent animate-spin" />
                        </div>
                    ) : data.length === 0 ? (
                        <p className="text-sm text-muted-foreground text-center mt-8">
                            No hay mensajes enviados.
                        </p>
                    ) : (
                        <ul data-lenis-prevent className="divide-y max-h-[320px] overflow-y-auto">
                            {data.map(m => (
                                <MensajeItem
                                    key={m.id}
                                    m={m}
                                    onClick={() => setSelected(m)}
                                    formato="DD/MM/YY HH:mm"
                                />
                            ))}
                        </ul>
                    )}

                    {!loading && (
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={abrirVerMas}
                            className="w-full mt-3 text-emerald-600 dark:text-emerald-400 font-semibold"
                        >
                            Ver más
                        </Button>
                    )}
                </CardContent>
            </Card>

            <Dialog open={verMas} onOpenChange={setVerMas}>
                <DialogContent className="max-w-lg max-h-[85vh] flex flex-col rounded-2xl">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 font-bold">
                            <MessageCircle className="text-emerald-500" size={18} />
                            Mensajes de WhatsApp por día
                        </DialogTitle>
                    </DialogHeader>

                    <div className="flex items-center justify-between gap-2">
                        <Button
                            variant="outline"
                            size="icon"
                            onClick={() => cambiarDia(-1)}
                            aria-label="Día anterior"
                        >
                            <ChevronLeft className="w-4 h-4" />
                        </Button>
                        <div className="flex flex-col items-center min-w-0">
                            <span className="font-bold text-sm capitalize">{etiquetaFecha}</span>
                            <input
                                type="date"
                                value={fecha}
                                max={hoy}
                                onChange={e => e.target.value && setFecha(e.target.value)}
                                className="text-xs text-muted-foreground bg-transparent outline-none"
                            />
                        </div>
                        <Button
                            variant="outline"
                            size="icon"
                            onClick={() => cambiarDia(1)}
                            disabled={fecha >= hoy}
                            aria-label="Día siguiente"
                        >
                            <ChevronRight className="w-4 h-4" />
                        </Button>
                    </div>

                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <Input
                            value={busqueda}
                            onChange={e => setBusqueda(e.target.value)}
                            placeholder="Buscar por nombre, teléfono, plan o texto"
                            className="pl-9"
                        />
                    </div>

                    <p className="text-xs text-muted-foreground">
                        {loadingDia
                            ? "Cargando…"
                            : busqueda.trim()
                                ? `${filtrados.length} de ${delDia.length} mensajes`
                                : `${delDia.length} ${delDia.length === 1 ? "mensaje enviado" : "mensajes enviados"}`}
                    </p>

                    <div data-lenis-prevent className="flex-1 min-h-0 overflow-y-auto -mx-2">
                        {loadingDia ? (
                            <div className="flex justify-center py-8">
                                <div className="w-9 h-9 rounded-full border-4 border-emerald-500 border-t-transparent animate-spin" />
                            </div>
                        ) : filtrados.length === 0 ? (
                            <p className="text-sm text-muted-foreground text-center py-8">
                                {delDia.length === 0 ? "No se enviaron mensajes este día." : "Ningún mensaje coincide con la búsqueda."}
                            </p>
                        ) : (
                            <ul className="divide-y">
                                {filtrados.map(m => (
                                    <MensajeItem
                                        key={m.id}
                                        m={m}
                                        onClick={() => setSelected(m)}
                                        formato="HH:mm"
                                    />
                                ))}
                            </ul>
                        )}
                    </div>
                </DialogContent>
            </Dialog>

            <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
                <DialogContent data-lenis-prevent className="max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 font-bold">
                            <MessageCircle className="text-emerald-500" size={18} />
                            {selected?.nombre || selected?.telefono}
                        </DialogTitle>
                    </DialogHeader>
                    {selected && (
                        <div className="space-y-2 text-sm">
                            <div className="flex flex-col gap-1 text-xs text-muted-foreground">
                                <span>Teléfono: {selected.telefono}</span>
                                <span>Plan: {selected.plan}</span>
                                {selected.vencimiento && <span>Vencimiento: {selected.vencimiento}</span>}
                                <span>Enviado: {dayjs(selected.enviado_at).format("DD/MM/YYYY HH:mm")}</span>
                            </div>
                            <div data-lenis-prevent className="border border-border/60 rounded-xl p-3 bg-muted/30 whitespace-pre-wrap text-sm font-medium max-h-[50vh] overflow-y-auto">
                                {selected.mensaje}
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </>
    )
}
