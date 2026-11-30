"use client"

import { useEffect, useRef, useState, type ElementType } from "react"
import { TabsContent } from "@/components/ui/tabs"
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card"
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select"
import { Label } from "@/components/ui/label"
import { PlusCircle, Edit, Trash, MoreHorizontal, ArrowDownLeft, ArrowUpRight, CheckCircle2, Loader2 } from "lucide-react"
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { ConfirmDialog } from "@/components/ConfirmDialog"
import { FormEnterToTab } from "@/components/FormEnterToTab"
import { useAppData } from "@/context/AppDataContext"
import { useUser } from "@/context/UserContext"
import axios from "axios"
import { notify } from "@/lib/toast"
import { motion } from "framer-motion"
import dayjs from "dayjs"
import { DatePicker } from "../../date-picker"
import { FilterBar, FilterDate, FilterSearch } from "../FilterBar"

interface DeudaForm {
    DNI: string
    Nombre: string
    Tipo: string
    Monto: string
    Motivo: string
    Estado: string
    Responsable: string
}

type EstadoFiltro = "todas" | "pendientes" | "pagadas"

const esDeudaDelAlumno = (d: any) => d.Tipo === "El alumno le debe al gimnasio"
const sumarMontos = (arr: any[]) => arr.reduce((acc, d) => acc + Number(d.Monto || 0), 0)
const formatMonto = (n: number | string) => `$${Number(n || 0).toLocaleString("es-AR")}`

const TONOS = {
    rose: "bg-rose-50 border-rose-100 text-rose-700 dark:bg-rose-950/40 dark:border-rose-900 dark:text-rose-400",
    sky: "bg-sky-50 border-sky-100 text-sky-700 dark:bg-sky-950/40 dark:border-sky-900 dark:text-sky-400",
    emerald: "bg-emerald-50 border-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:border-emerald-900 dark:text-emerald-400",
}

function ResumenTile({ label, value, detail, tone, icon: Icon }: {
    label: string
    value: string
    detail: string
    tone: keyof typeof TONOS
    icon: ElementType
}) {
    return (
        <div className="rounded-2xl border border-border/60 bg-card p-4">
            <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{label}</p>
                <span className={`flex h-7 w-7 items-center justify-center rounded-full border ${TONOS[tone]}`}>
                    <Icon className="h-4 w-4" />
                </span>
            </div>
            <p className="mt-2 text-2xl font-bold tabular-nums">{value}</p>
            <p className="text-xs font-medium text-muted-foreground">{detail}</p>
        </div>
    )
}

function DireccionMonto({ deuda }: { deuda: any }) {
    const delAlumno = esDeudaDelAlumno(deuda)
    const Icon = delAlumno ? ArrowDownLeft : ArrowUpRight
    return (
        <span
            className="inline-flex items-center gap-1.5 font-bold tabular-nums"
            title={delAlumno ? "El alumno le debe al gimnasio" : "El gimnasio le debe al alumno"}
        >
            <Icon className={`h-4 w-4 ${delAlumno ? "text-rose-500" : "text-sky-500"}`} />
            {formatMonto(deuda.Monto)}
        </span>
    )
}

export default function DebtsSection() {
    const { user } = useUser()
    const [deudas, setDeudas] = useState<any[]>([])
    const [showCreateDialog, setShowCreateDialog] = useState(false)
    const [createForm, setCreateForm] = useState<DeudaForm>({
        DNI: "",
        Nombre: "",
        Tipo: "",
        Monto: "",
        Motivo: "",
        Estado: "No pagado",
        Responsable: user?.nombre || "",
    })
    const [showEditDialog, setShowEditDialog] = useState(false)
    const [editingDeuda, setEditingDeuda] = useState<any | null>(null)
    const [editForm, setEditForm] = useState<DeudaForm>({ ...createForm })
    const [showDeleteDialog, setShowDeleteDialog] = useState(false)
    const [selectedDeuda, setSelectedDeuda] = useState<any | null>(null)
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [selectedDate, setSelectedDate] = useState<Date | null>(new Date())
    const [filteredDeudas, setFilteredDeudas] = useState<any[]>([])
    const [searchTerm, setSearchTerm] = useState("")

    const [estadoFiltro, setEstadoFiltro] = useState<EstadoFiltro>("todas")
    const [payingId, setPayingId] = useState<string | null>(null)

    const dataFiltrada = searchTerm ? filteredDeudas : deudas;

    // Resumen del mes: separa lo que le deben al gimnasio de lo que el gimnasio debe
    const pendientes = deudas.filter(d => d.Estado !== "Pagado")
    const nosDeben = pendientes.filter(esDeudaDelAlumno)
    const debemos = pendientes.filter(d => !esDeudaDelAlumno(d))
    const saldadas = deudas.length - pendientes.length

    const visibles = dataFiltrada.filter(d =>
        estadoFiltro === "todas" ? true
            : estadoFiltro === "pagadas" ? d.Estado === "Pagado"
                : d.Estado !== "Pagado"
    )

    const [currentPage, setCurrentPage] = useState(1)
    const itemsPerPage = 10
    const totalPages = Math.max(1, Math.ceil(visibles.length / itemsPerPage))

    // Si la página actual quedó vacía (p. ej. al cobrar la última pendiente), mostrar la última válida
    const page = Math.min(currentPage, totalPages)

    const paginatedDeudas = visibles.slice(
        (page - 1) * itemsPerPage,
        page * itemsPerPage
    );

    const openEdit = (deuda: any) => {
        setEditingDeuda(deuda)
        setEditForm({
            DNI: deuda.DNI,
            Nombre: deuda.Nombre,
            Tipo: deuda.Tipo,
            Monto: deuda.Monto,
            Motivo: deuda.Motivo,
            Estado: deuda.Estado,
            Responsable: deuda.Responsable,
        })
        setShowEditDialog(true)
    }

    const openDelete = (deuda: any) => {
        setSelectedDeuda(deuda)
        setShowDeleteDialog(true)
    }

    const handleMarcarPagado = async (deuda: any) => {
        setPayingId(deuda.ID)
        try {
            await axios.put(
                `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/deudas/${deuda.ID}`,
                { Estado: "Pagado" }
            )
            const marcar = (prev: any[]) =>
                prev.map((d) => (d.ID === deuda.ID ? { ...d, Estado: "Pagado" } : d))
            setDeudas(marcar)
            setFilteredDeudas(marcar)
            notify.success(`Deuda de ${deuda.Nombre} marcada como pagada`)
        } catch {
            notify.error("Error al marcar la deuda como pagada")
        } finally {
            setPayingId(null)
        }
    }

    const fetchDeudas = async () => {
        try {
            const mes = selectedDate ? dayjs(selectedDate).month() + 1 : new Date().getMonth() + 1
            const anio = selectedDate ? dayjs(selectedDate).year() : new Date().getFullYear()

            console.log(mes, anio)
            const { data } = await axios.get(
                `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/deudas/mes?mes=${mes}&anio=${anio}`
            )
            setDeudas(data);
            setFilteredDeudas(data);
        } catch (error) {
            console.error("Error al cargar deudas:", error)
        }
    }

    const handleConfirmCreate = async () => {
        const { DNI, Nombre, Tipo, Monto, Motivo } = createForm
        if (!DNI || !Nombre || !Tipo || !Monto || !Motivo) {
            notify.error("Todos los campos son obligatorios")
            return
        }
        setIsSubmitting(true)
        try {
            const { data } = await axios.post(
                `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/deudas`,
                {
                    dni: createForm.DNI,
                    nombre: createForm.Nombre,
                    tipo: createForm.Tipo,
                    monto: createForm.Monto,
                    motivo: createForm.Motivo,
                    estado: createForm.Estado,
                    responsable: user?.nombre || ""
                }
            )
            setDeudas((prev) => [...prev, data])
            setShowCreateDialog(false)
            setCreateForm({ DNI: "", Nombre: "", Tipo: "", Monto: "", Motivo: "", Estado: "No pagado", Responsable: user?.nombre || "" })
            notify.success("Deuda creada correctamente")
        } catch {
            notify.error("Error al crear deuda")
        }
        setIsSubmitting(false)
    }

    const handleConfirmEdit = async () => {
        if (!editingDeuda) return
        setIsSubmitting(true)
        try {
            const { data } = await axios.put(
                `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/deudas/${editingDeuda.ID}`,
                editForm
            )

            // Actualizar tanto deudas como filteredDeudas
            const updatedDeuda = { ...editingDeuda, ...editForm }
            setDeudas((prev) =>
                prev.map((d) => (d.ID === editingDeuda.ID ? updatedDeuda : d))
            )
            setFilteredDeudas((prev) =>
                prev.map((d) => (d.ID === editingDeuda.ID ? updatedDeuda : d))
            )

            setShowEditDialog(false)
            setEditingDeuda(null)
            notify.success("Deuda actualizada")
        } catch {
            notify.error("Error al editar deuda")
        }
        setIsSubmitting(false)
    }

    const handleConfirmDelete = async () => {
        if (!selectedDeuda) return
        setIsSubmitting(true)
        try {
            await axios.delete(
                `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/deudas/${selectedDeuda.ID}`
            )
            setDeudas((prev) => prev.filter((d) => d.ID !== selectedDeuda.ID))
            setFilteredDeudas((prev) => prev.filter((d) => d.ID !== selectedDeuda.ID))
            setShowDeleteDialog(false)
            setSelectedDeuda(null)
            notify.info("Deuda eliminada")
        } catch {
            notify.error("Error al eliminar deuda")
        }
        setIsSubmitting(false)
    }

    const handleSearch = async (term: string) => {
        setSearchTerm(term)
        if (!term.trim()) {
            setFilteredDeudas(deudas)
            setCurrentPage(1)
            return
        }

        try {
            const { data } = await axios.get(
                `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/deudas/search?term=${encodeURIComponent(term)}`
            )
            setFilteredDeudas(data)
            setCurrentPage(1)
        } catch (error) {
            console.error("Error al buscar deudas:", error)
            notify.error("Error al buscar deudas")
        }
    }

    useEffect(() => {
        setCurrentPage(1)
        fetchDeudas()
    }, [selectedDate])

    const filtros: { value: EstadoFiltro; label: string }[] = [
        { value: "todas", label: "Todas" },
        { value: "pendientes", label: "Pendientes" },
        { value: "pagadas", label: "Pagadas" },
    ]

    const renderEstado = (deuda: any) =>
        deuda.Estado === "Pagado" ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-100 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Pagado
            </span>
        ) : (
            <Button
                size="sm"
                variant="outline"
                disabled={payingId === deuda.ID}
                onClick={() => handleMarcarPagado(deuda)}
                className="h-8 rounded-xl border-brand-200 font-bold text-brand-700 hover:bg-brand-50 hover:text-brand-800 dark:border-brand-900 dark:text-brand-300 dark:hover:bg-brand-900/20"
            >
                {payingId === deuda.ID
                    ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    : esDeudaDelAlumno(deuda) ? "Cobrar" : "Pagar"}
            </Button>
        )

    const renderAcciones = (deuda: any) => (
        <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Acciones para ${deuda.Nombre}`}>
                    <MoreHorizontal className="h-4 w-4" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => openEdit(deuda)}>
                    <Edit className="mr-2 h-4 w-4" /> Editar
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => openDelete(deuda)} className="text-destructive focus:text-destructive">
                    <Trash className="mr-2 h-4 w-4" /> Eliminar
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    )

    const paginacion = visibles.length > itemsPerPage && (
        <div className="flex items-center justify-center gap-2 py-4">
            <Button variant="outline" size="sm" onClick={() => setCurrentPage(Math.max(page - 1, 1))} disabled={page === 1}>
                Anterior
            </Button>
            <span className="px-2 text-sm tabular-nums text-muted-foreground">
                {page} / {totalPages}
            </span>
            <Button variant="outline" size="sm" onClick={() => setCurrentPage(Math.min(page + 1, totalPages))} disabled={page >= totalPages}>
                Siguiente
            </Button>
        </div>
    )

    const vacio = (
        <p className="py-10 text-center text-sm text-muted-foreground">
            {deudas.length ? "No hay deudas que coincidan con el filtro" : "No hay deudas registradas en este mes"}
        </p>
    )

    return (
        <>
            <Card className="bg-card rounded-2xl border border-border/60 shadow-soft">
                <CardHeader className="bg-brand-50/60 dark:bg-card rounded-t-2xl border-b border-border/60 mb-4">
                    <div className="flex justify-between items-center">
                        <div>
                            <CardTitle className="font-bold">Deudas</CardTitle>
                            <CardDescription className="hidden md:block text-xs text-muted-foreground font-medium">Gestión de deudas registradas</CardDescription>
                        </div>
                        <Button variant="orange" className="bg-brand-500 hover:bg-brand-600 text-white font-bold rounded-xl shadow-brand-btn btn-press" onClick={() => setShowCreateDialog(true)}>
                            <PlusCircle className="mr-2 h-4 w-4" /> Agregar deuda
                        </Button>
                    </div>
                </CardHeader>
                <CardContent>
                    <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <ResumenTile
                            label="Nos deben"
                            value={formatMonto(sumarMontos(nosDeben))}
                            detail={`${nosDeben.length} pendiente${nosDeben.length === 1 ? "" : "s"}`}
                            tone="rose"
                            icon={ArrowDownLeft}
                        />
                        <ResumenTile
                            label="Debemos"
                            value={formatMonto(sumarMontos(debemos))}
                            detail={`${debemos.length} pendiente${debemos.length === 1 ? "" : "s"}`}
                            tone="sky"
                            icon={ArrowUpRight}
                        />
                        <ResumenTile
                            label="Saldadas"
                            value={String(saldadas)}
                            detail="en el mes"
                            tone="emerald"
                            icon={CheckCircle2}
                        />
                    </div>

                    <FilterBar>
                        <FilterSearch value={searchTerm} onChange={handleSearch} placeholder="Nombre o DNI..." />
                        <FilterDate>
                            <DatePicker date={selectedDate ?? undefined} setDate={setSelectedDate} />
                        </FilterDate>
                        <div role="group" aria-label="Filtrar por estado" className="flex h-10 items-center rounded-xl border border-border/60 bg-card p-1">
                            {filtros.map((f) => (
                                <button
                                    key={f.value}
                                    type="button"
                                    aria-pressed={estadoFiltro === f.value}
                                    onClick={() => { setEstadoFiltro(f.value); setCurrentPage(1) }}
                                    className={`h-full rounded-lg px-3 text-sm font-medium transition-colors ${estadoFiltro === f.value
                                        ? "bg-brand-500 text-white"
                                        : "text-muted-foreground hover:text-foreground"}`}
                                >
                                    {f.label}
                                </button>
                            ))}
                        </div>
                    </FilterBar>

                    {/* Escritorio */}
                    <div className="hidden md:block overflow-auto border border-border/60 rounded-xl">
                        <Table className="w-full">
                            <TableHeader className="bg-muted/50">
                                <TableRow>
                                    <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Alumno</TableHead>
                                    <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Motivo</TableHead>
                                    <TableHead className="text-right text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Monto</TableHead>
                                    <TableHead className="text-center text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Estado</TableHead>
                                    <TableHead className="w-12"><span className="sr-only">Acciones</span></TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {paginatedDeudas.length ? (
                                    paginatedDeudas.map((deuda, i) => (
                                        <motion.tr
                                            key={deuda.ID ?? i}
                                            initial={{ opacity: 0, y: 10 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            transition={{ delay: i * 0.03 }}
                                            className="border-b border-border/60 hover:bg-muted/40 transition-colors"
                                        >
                                            <TableCell>
                                                <p className="font-semibold">{deuda.Nombre}</p>
                                                <p className="text-xs text-muted-foreground tabular-nums">
                                                    {deuda.DNI} · {deuda.Fecha}{deuda.Responsable ? ` · por ${deuda.Responsable}` : ""}
                                                </p>
                                            </TableCell>
                                            <TableCell className="max-w-[280px] truncate text-muted-foreground" title={deuda.Motivo}>
                                                {deuda.Motivo}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <DireccionMonto deuda={deuda} />
                                            </TableCell>
                                            <TableCell className="text-center">{renderEstado(deuda)}</TableCell>
                                            <TableCell className="text-right">{renderAcciones(deuda)}</TableCell>
                                        </motion.tr>
                                    ))
                                ) : (
                                    <TableRow>
                                        <TableCell colSpan={5}>{vacio}</TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                        {paginacion}
                    </div>

                    {/* Celular */}
                    <div className="block md:hidden">
                        {paginatedDeudas.length ? (
                            <div className="divide-y divide-border/60 rounded-xl border border-border/60">
                                {paginatedDeudas.map((deuda, idx) => (
                                    <div key={deuda.ID ?? idx} className="space-y-2 p-3">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <p className="truncate font-semibold">{deuda.Nombre}</p>
                                                <p className="truncate text-xs text-muted-foreground">{deuda.Motivo}</p>
                                            </div>
                                            <DireccionMonto deuda={deuda} />
                                        </div>
                                        <div className="flex items-center justify-between gap-2">
                                            <p className="truncate text-xs text-muted-foreground tabular-nums">
                                                {deuda.DNI} · {deuda.Fecha}{deuda.Responsable ? ` · ${deuda.Responsable}` : ""}
                                            </p>
                                            <div className="flex shrink-0 items-center gap-1">
                                                {renderEstado(deuda)}
                                                {renderAcciones(deuda)}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : vacio}
                        {paginacion}
                    </div>
                </CardContent>
            </Card>

            {/* Crear deuda */}
            <ConfirmDialog
                open={showCreateDialog}
                onOpenChange={setShowCreateDialog}
                title="Agregar Deuda"
                description="Completa los datos de la deuda"
                confirmText="Crear"
                cancelText="Cancelar"
                loading={isSubmitting}
                onConfirm={handleConfirmCreate}
            >
                <FormEnterToTab>
                    <div className="space-y-4 text-sm">
                        {Object.entries(createForm).map(([key, value]) => (
                            <div key={key} className="flex flex-col">
                                <Label>{key}</Label>

                                {/* Select para Tipo y Estado */}
                                {key === "Tipo" || key === "Estado" ? (
                                    <Select
                                        value={value}
                                        onValueChange={(v) =>
                                            setCreateForm((p) => ({ ...p, [key]: v }))
                                        }
                                    >
                                        <SelectTrigger>
                                            <SelectValue placeholder={`Seleccionar ${key.toLowerCase()}...`} />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {key === "Tipo" ? (
                                                <>
                                                    <SelectItem value="El alumno le debe al gimnasio">
                                                        El alumno le debe al gimnasio
                                                    </SelectItem>
                                                    <SelectItem value="El gimnasio le debe al alumno">
                                                        El gimnasio le debe al alumno
                                                    </SelectItem>
                                                </>
                                            ) : (
                                                <>
                                                    <SelectItem value="No pagado">No pagado</SelectItem>
                                                    <SelectItem value="Pagado">Pagado</SelectItem>
                                                </>
                                            )}
                                        </SelectContent>
                                    </Select>

                                ) : key === "Responsable" ? (
                                    <Input value={user?.nombre || ""} disabled />
                                ) : (
                                    <Input
                                        type={key === "Monto" || key === "DNI" ? "number" : "text"}
                                        inputMode={key === "Monto" || key === "DNI" ? "numeric" : undefined}
                                        value={value}
                                        onChange={(e) =>
                                            setCreateForm((p) => ({ ...p, [key]: e.target.value }))
                                        }
                                    />
                                )}
                            </div>
                        ))}
                    </div>
                </FormEnterToTab>
            </ConfirmDialog>

            {/* Editar deuda */}
            <ConfirmDialog
                open={showEditDialog}
                onOpenChange={setShowEditDialog}
                title="Editar Deuda"
                description="Modifica los datos de la deuda"
                confirmText="Guardar cambios"
                cancelText="Cancelar"
                loading={isSubmitting}
                onConfirm={handleConfirmEdit}
            >
                <FormEnterToTab>
                    <div className="space-y-4 text-sm">
                        {Object.entries(editForm).map(([key, value]) => (
                            <div key={key} className="flex flex-col">
                                <Label>{key}</Label>
                                {key === "Tipo" || key === "Estado" ? (
                                    <Select
                                        value={value}
                                        onValueChange={(v) =>
                                            setEditForm((p) => ({ ...p, [key]: v }))
                                        }
                                    >
                                        <SelectTrigger>
                                            <SelectValue placeholder="Seleccionar..." />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {key === "Tipo" ? (
                                                <>
                                                    <SelectItem value="El alumno le debe al gimnasio">
                                                        El alumno le debe al gimnasio
                                                    </SelectItem>
                                                    <SelectItem value="El gimnasio le debe al alumno">
                                                        El gimnasio le debe al alumno
                                                    </SelectItem>
                                                </>
                                            ) : (
                                                <>
                                                    <SelectItem value="No pagado">No pagado</SelectItem>
                                                    <SelectItem value="Pagado">Pagado</SelectItem>
                                                </>
                                            )}
                                        </SelectContent>
                                    </Select>
                                ) : key === "Responsable" ? (
                                    <Input value={user?.nombre} disabled />
                                ) : (
                                    <Input
                                        type={key === "Monto" || key === "DNI" ? "number" : "text"}
                                        value={value}
                                        onChange={(e) =>
                                            setEditForm((p) => ({ ...p, [key]: e.target.value }))
                                        }
                                    />
                                )}
                            </div>
                        ))}
                    </div>
                </FormEnterToTab>
            </ConfirmDialog>

            {/* Eliminar deuda */}
            <ConfirmDialog
                open={showDeleteDialog}
                onOpenChange={setShowDeleteDialog}
                title="¿Eliminar Deuda?"
                description="Esta acción no se puede deshacer"
                confirmText="Eliminar"
                cancelText="Cancelar"
                destructive
                loading={isSubmitting}
                onConfirm={handleConfirmDelete}
            >
                {selectedDeuda && (
                    <div className="text-sm p-4 bg-muted/50 rounded-md space-y-2">
                        <div><strong>Nombre:</strong> {selectedDeuda.Nombre}</div>
                        <div><strong>Motivo:</strong> {selectedDeuda.Motivo}</div>
                        <div><strong>Monto:</strong> ${selectedDeuda.Monto}</div>
                    </div>
                )}
            </ConfirmDialog>
        </>
    )
}
