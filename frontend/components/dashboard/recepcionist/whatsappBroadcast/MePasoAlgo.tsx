'use client'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { LifeBuoy, Loader2 } from 'lucide-react'
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter
} from '@/components/ui/dialog'
import { notify } from '@/lib/toast'

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL

// Le avisa a Nico por WhatsApp (o por email si WhatsApp no está conectado)
export default function MePasoAlgo({ origen }: { origen: string }) {
    const [open, setOpen] = useState(false)
    const [detalle, setDetalle] = useState('')
    const [enviando, setEnviando] = useState(false)

    const enviar = async () => {
        setEnviando(true)
        try {
            const res = await fetch(`${BACKEND}/api/whatsapp/me-paso-algo`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ detalle, origen })
            })
            const data = await res.json()
            if (!res.ok) {
                notify.error(data.error || 'No se pudo enviar el aviso')
                return
            }
            notify.success(data.via === 'whatsapp'
                ? 'Listo, le avisamos a Nico por WhatsApp'
                : 'WhatsApp no está conectado: le avisamos a Nico por email')
            setOpen(false)
            setDetalle('')
        } catch {
            notify.error('No se pudo enviar el aviso')
        } finally {
            setEnviando(false)
        }
    }

    return (
        <>
            <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-xl font-bold"
                onClick={() => setOpen(true)}
            >
                <LifeBuoy className="mr-2 h-4 w-4" />
                Me pasó algo
            </Button>

            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Avisarle a Nico</DialogTitle>
                        <DialogDescription>
                            Le llega un WhatsApp a Nico. Si querés, contale qué pasó.
                        </DialogDescription>
                    </DialogHeader>
                    <Textarea
                        rows={4}
                        maxLength={1000}
                        value={detalle}
                        onChange={e => setDetalle(e.target.value)}
                        placeholder="Ej: no me deja cargar un pago, la pantalla quedó en blanco…"
                        className="resize-none rounded-xl"
                    />
                    <DialogFooter>
                        <Button variant="outline" className="rounded-xl" onClick={() => setOpen(false)}>
                            Cancelar
                        </Button>
                        <Button
                            disabled={enviando}
                            className="bg-brand-500 hover:bg-brand-600 text-white font-bold rounded-xl"
                            onClick={enviar}
                        >
                            {enviando && <Loader2 className="animate-spin mr-2 h-4 w-4" />}
                            Avisar
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    )
}
