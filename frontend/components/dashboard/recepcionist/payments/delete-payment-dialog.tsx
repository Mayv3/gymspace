"use client"
import React, { use, useEffect, useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Trash } from "lucide-react"
import { notify } from "@/lib/toast"

interface DeletePaymentDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  payment: any
  onDelete: (deletedPaymentId: string) => void
}

export function DeletePaymentDialog({ open, onOpenChange, payment, onDelete }: DeletePaymentDialogProps) {
  const [isSubmitting, setIsSubmitting] = useState<null | "uno" | "todos">(null)

  // Fila agrupada en la lista ("x2", "x3"): trae los IDs de todas sus unidades.
  const ids: string[] = payment?._ids?.length ? payment._ids : payment ? [payment.ID] : []
  const agrupado = ids.length > 1

  const borrar = async (id: string) => {
    const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_URL}/api/pagos/${id}`, {
      method: "DELETE",
    })
    if (!res.ok) throw new Error("Error al eliminar el pago")
  }

  const handleDelete = async (cuales: "uno" | "todos") => {
    setIsSubmitting(cuales)
    const aBorrar = cuales === "todos" ? ids : [ids[0]]
    let borrados = 0
    try {
      // De a uno: cada borrado descuenta coins del socio leyendo su saldo, en paralelo se pisarían.
      for (const id of aBorrar) {
        await borrar(id)
        borrados++
      }
      onDelete(aBorrar[0])
      onOpenChange(false)
      notify.info(aBorrar.length > 1 ? `¡Se eliminaron ${aBorrar.length} pagos!` : "¡Pago eliminado con éxito!")
    } catch (error) {
      console.error("Error deleting payment:", error)
      if (borrados > 0) {
        onDelete(aBorrar[0])
        onOpenChange(false)
        notify.error(`Se eliminaron ${borrados} de ${aBorrar.length}. Reintentá para borrar el resto.`)
      } else {
        notify.error("No se pudo eliminar el pago. Intentá de nuevo.")
      }
    }
    setIsSubmitting(null)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] max-w-[500px] rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center font-bold">
            <Trash className="mr-2 h-5 w-5 text-destructive" />
            Eliminar Pago
          </DialogTitle>
          <DialogDescription className="text-muted-foreground font-medium">
            {agrupado ? (
              <><strong>{payment?.Nombre}</strong> tiene <strong>{ids.length} {payment.Ultimo_Plan}</strong> en este pago. ¿Eliminás uno solo o todos? Esta acción no se puede deshacer.</>
            ) : (
              <>¿Estás seguro de eliminar el pago registrado para <strong>{payment?.Nombre}</strong>? Esta acción no se puede deshacer.</>
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" className="bg-card border border-border rounded-xl font-bold hover:bg-muted" disabled={!!isSubmitting} onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          {agrupado ? (
            <>
              <Button variant="outline" className="rounded-xl border-destructive/40 font-bold text-destructive hover:bg-destructive/10 hover:text-destructive" disabled={!!isSubmitting} onClick={() => handleDelete("uno")}>
                {isSubmitting === "uno" ? "Eliminando..." : "Eliminar 1"}
              </Button>
              <Button variant="destructive" className="font-bold rounded-xl" disabled={!!isSubmitting} onClick={() => handleDelete("todos")}>
                {isSubmitting === "todos" ? "Eliminando..." : `Eliminar todos (${ids.length})`}
              </Button>
            </>
          ) : (
            <Button variant="destructive" className="font-bold rounded-xl" disabled={!!isSubmitting} onClick={() => handleDelete("uno")}>
              {isSubmitting ? "Eliminando..." : "Eliminar pago"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
