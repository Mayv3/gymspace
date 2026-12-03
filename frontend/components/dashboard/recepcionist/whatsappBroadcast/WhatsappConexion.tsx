'use client'
import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Loader2, QrCode, Smartphone } from 'lucide-react'
import { notify } from '@/lib/toast'
import MePasoAlgo from './MePasoAlgo'

type Estado = 'iniciando' | 'conectando' | 'esperando_qr' | 'conectado' | 'desvinculado' | 'deshabilitado'

type EstadoWhatsapp = {
    estado: Estado
    qr?: string | null
    numero?: string | null
    nombre?: string | null
    conectadoDesde?: string | null
    ultimoMotivo?: string | null
}

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL

const ETIQUETAS: Record<Estado, { texto: string; color: string }> = {
    conectado: { texto: 'Conectado', color: 'bg-emerald-500' },
    esperando_qr: { texto: 'Esperando que escanees el QR', color: 'bg-amber-500' },
    conectando: { texto: 'Conectando…', color: 'bg-amber-500' },
    iniciando: { texto: 'Iniciando…', color: 'bg-amber-500' },
    desvinculado: { texto: 'Desvinculado', color: 'bg-red-500' },
    deshabilitado: { texto: 'Deshabilitado en este servidor', color: 'bg-muted-foreground' },
}

export default function WhatsappConexion({ origen }: { origen: string }) {
    const [info, setInfo] = useState<EstadoWhatsapp | null>(null)
    const [error, setError] = useState(false)
    const [vinculando, setVinculando] = useState(false)

    const cargar = useCallback(async () => {
        try {
            const res = await fetch(`${BACKEND}/api/whatsapp/estado`, { cache: 'no-store' })
            if (!res.ok) throw new Error()
            setInfo(await res.json())
            setError(false)
        } catch {
            setError(true)
        }
    }, [])

    // Mientras se espera el QR se consulta seguido (el QR cambia cada ~20s); conectado, cada tanto
    const estado = info?.estado
    useEffect(() => {
        cargar()
        const ms = estado === 'conectado' || estado === 'deshabilitado' ? 30000 : 3000
        const id = setInterval(cargar, ms)
        return () => clearInterval(id)
    }, [cargar, estado])

    const vincular = async () => {
        setVinculando(true)
        try {
            const res = await fetch(`${BACKEND}/api/whatsapp/vincular`, { method: 'POST' })
            const data = await res.json()
            if (!res.ok) {
                notify.error(data.error || 'No se pudo iniciar la vinculación')
                return
            }
            setInfo(data)
        } catch {
            notify.error('No se pudo iniciar la vinculación')
        } finally {
            setVinculando(false)
        }
    }

    const etiqueta = info ? ETIQUETAS[info.estado] : null

    return (
        <Card className="bg-card shadow-soft border border-border/60 rounded-2xl">
            <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
                <CardTitle className="flex items-center gap-2 text-lg font-bold">
                    <span className="w-10 h-10 rounded-xl bg-brand-50 text-brand-500 flex items-center justify-center dark:bg-brand-900/30">
                        <Smartphone className="h-5 w-5" />
                    </span>
                    Conexión de WhatsApp
                </CardTitle>
                <MePasoAlgo origen={origen} />
            </CardHeader>

            <CardContent className="p-6 space-y-4">
                {error && !info && (
                    <p className="text-sm text-muted-foreground">No se pudo consultar el estado del servidor.</p>
                )}

                {!info && !error && (
                    <p className="text-sm text-muted-foreground flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" /> Consultando estado…
                    </p>
                )}

                {info && etiqueta && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                        <span className="flex items-center gap-2 font-bold">
                            <span className={`h-2.5 w-2.5 rounded-full ${etiqueta.color}`} />
                            {etiqueta.texto}
                        </span>
                        {info.estado === 'conectado' && info.numero && (
                            <span className="text-muted-foreground">
                                +{info.numero}{info.nombre ? ` · ${info.nombre}` : ''}
                            </span>
                        )}
                        {info.estado === 'conectado' && info.conectadoDesde && (
                            <span className="text-muted-foreground">
                                desde {new Date(info.conectadoDesde).toLocaleString('es-AR')}
                            </span>
                        )}
                        {info.estado !== 'conectado' && info.ultimoMotivo && (
                            <span className="text-muted-foreground">Último corte: {info.ultimoMotivo}</span>
                        )}
                    </div>
                )}

                {info?.estado === 'esperando_qr' && info.qr && (
                    <div className="flex flex-col sm:flex-row gap-6 items-start">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                            src={info.qr}
                            alt="Código QR para vincular WhatsApp"
                            className="w-64 h-64 rounded-xl border border-border/60 bg-white p-2"
                        />
                        <ol className="text-sm text-muted-foreground list-decimal pl-4 space-y-1.5">
                            <li>Abrí WhatsApp en el celular del gimnasio.</li>
                            <li>Tocá <strong>Dispositivos vinculados</strong> → <strong>Vincular un dispositivo</strong>.</li>
                            <li>Escaneá este código. Se renueva solo cada unos segundos.</li>
                        </ol>
                    </div>
                )}

                {info?.estado === 'desvinculado' && (
                    <div className="space-y-3">
                        <p className="text-sm text-muted-foreground">
                            La sesión se cerró desde el celular. Vinculá de nuevo para que se envíen los recordatorios y las difusiones.
                        </p>
                        <Button
                            disabled={vinculando}
                            onClick={vincular}
                            className="bg-brand-500 hover:bg-brand-600 text-white font-bold rounded-xl shadow-brand-btn btn-press"
                        >
                            {vinculando ? <Loader2 className="animate-spin mr-2 h-4 w-4" /> : <QrCode className="mr-2 h-4 w-4" />}
                            Vincular WhatsApp
                        </Button>
                    </div>
                )}
            </CardContent>
        </Card>
    )
}
