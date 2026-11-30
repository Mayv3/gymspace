"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import { PlusCircle, Trash, Dumbbell, GraduationCap, ShoppingBag, Wrench } from "lucide-react"
import { motion } from "framer-motion"
import { PaymentsFilters } from "@/hooks/usePayments"
import { PaymentFilters } from "./PaymentFilters"
import { useAppData } from "@/context/AppDataContext"

interface ShiftPaymentsTabProps {
  currentShiftPayments: any[]

  selectedDay?: number
  setSelectedDay: (n?: number) => void
  selectedMonth?: number
  setSelectedMonth: (n?: any) => void
  selectedYear?: number
  setSelectedYear: (n?: any) => void
  selectedShift: string
  setSelectedShift: (shift: string) => void
  setShowAddPayment: (show: boolean) => void
  setSelectedPaymentToDelete: (payment: any) => void
  setShowDeletePaymentDialog: (show: boolean) => void
  onMemberUpdated: (dni: string, nuevaFecha: string, nuevoPlan: string, clasesPagadas: number) => void
  refreshPayments: (filters: PaymentsFilters) => void
  cashOpen: boolean
}

export function ShiftPaymentsTab({
  currentShiftPayments,
  selectedDay,
  setSelectedDay,
  selectedMonth,
  setSelectedMonth,
  selectedYear,
  setSelectedYear,
  selectedShift,
  setSelectedShift,
  setShowAddPayment,
  setSelectedPaymentToDelete,
  setShowDeletePaymentDialog,
  refreshPayments,
  cashOpen,
}: ShiftPaymentsTabProps) {
  const [resumenPorTipo, setResumenPorTipo] = useState<{ [tipo: string]: { [metodo: string]: number } }>({})
  const [totalesPorMetodo, setTotalesPorMetodo] = useState({ efectivo: 0, tarjeta: 0 })
  const [searchTerm, setSearchTerm] = useState("")
  const [tipoFiltro, setTipoFiltro] = useState<string>("todos")
  const { planes } = useAppData()
  const norm = (s?: string) => (s || "").trim().toLowerCase()
  const [itemFiltro, setItemFiltro] = useState<string>("todos")
  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 10

  useEffect(() => {
    const totales: Record<string, Record<string, number>> = {}
    let totalEfectivo = 0
    let totalTarjeta = 0

    currentShiftPayments.forEach((pago: any) => {
      const tipo = pago.Tipo || "Sin tipo"
      const metodo = pago.Metodo_de_Pago || "Sin método"
      const monto = parseFloat(pago.Monto || "0")

      if (!totales[tipo]) totales[tipo] = {}
      totales[tipo][metodo] = (totales[tipo][metodo] || 0) + monto

      if (metodo.toLowerCase() === "efectivo") totalEfectivo += monto
      else if (metodo.toLowerCase() === "tarjeta") totalTarjeta += monto
    })

    setResumenPorTipo(totales)
    setTotalesPorMetodo({ efectivo: totalEfectivo, tarjeta: totalTarjeta })
  }, [currentShiftPayments])

  const filteredPayments = currentShiftPayments.filter(p => {
    const nombreMatch = p.Nombre?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.Ultimo_Plan?.toLowerCase().includes(searchTerm.toLowerCase())
    const tipoMatch = tipoFiltro === "todos" || (p.Tipo || "").toUpperCase() === tipoFiltro
    const itemMatch = itemFiltro === "todos" || norm(p.Ultimo_Plan) === norm(itemFiltro)
    return nombreMatch && tipoMatch && itemMatch
  })

  // Productos y servicios: todo el catálogo de Planes, más los nombres que aparecen
  // en los pagos cargados (por si alguno ya no está en el catálogo).
  const esItem = (tipo?: string) => ["PRODUCTO", "SERVICIO"].includes((tipo || "").toUpperCase())
  const coincideTipo = (tipo?: string) => tipoFiltro === "todos" || (tipo || "").toUpperCase() === tipoFiltro
  const itemsPorClave = new Map<string, string>()
  for (const plan of planes) {
    if (esItem(plan.Tipo) && coincideTipo(plan.Tipo) && plan["Plan o Producto"]) {
      itemsPorClave.set(norm(plan["Plan o Producto"]), plan["Plan o Producto"].trim())
    }
  }
  for (const pago of currentShiftPayments) {
    if (esItem(pago.Tipo) && coincideTipo(pago.Tipo) && pago.Ultimo_Plan && !itemsPorClave.has(norm(pago.Ultimo_Plan))) {
      itemsPorClave.set(norm(pago.Ultimo_Plan), pago.Ultimo_Plan.trim())
    }
  }
  const itemsDisponibles = Array.from(itemsPorClave.values()).sort((a, b) => a.localeCompare(b))

  const resumenItem = itemFiltro === "todos" ? null : filteredPayments.reduce(
    (acc, p) => ({ cantidad: acc.cantidad + 1, total: acc.total + parseFloat(p.Monto || "0") }),
    { cantidad: 0, total: 0 }
  )

  // Cada unidad vendida es su propia fila en la base (2 Powerade = 2 pagos). Para la lista se
  // juntan las filas idénticas de un mismo socio y momento en una sola, con "x2", "x3"…
  // Los planes de gimnasio/clase no se agrupan. Solo cambia cómo se muestra: los totales de
  // abajo siguen sumando fila por fila.
  const agruparIguales = (pagos: any[]) => {
    const grupos: any[] = []
    const porClave = new Map<string, any>()
    for (const p of pagos) {
      const tipo = (p.Tipo || "").toUpperCase()
      if (tipo === "GIMNASIO" || tipo === "CLASE") {
        grupos.push({ ...p, _cantidad: 1, _total: parseFloat(p.Monto || "0"), _ids: [p.ID] })
        continue
      }
      const clave = [
        p["Socio DNI"], p.Nombre, p.Ultimo_Plan, tipo, p.Monto, p.Metodo_de_Pago,
        p.Fecha_de_Pago, p.Hora, p.Turno, p.Responsable,
      ].join("|")
      const grupo = porClave.get(clave)
      if (grupo) {
        grupo._cantidad += 1
        grupo._total += parseFloat(p.Monto || "0")
        grupo._ids.push(p.ID)
      } else {
        const nuevo = { ...p, _cantidad: 1, _total: parseFloat(p.Monto || "0"), _ids: [p.ID] }
        porClave.set(clave, nuevo)
        grupos.push(nuevo)
      }
    }
    return grupos
  }
  const groupedPayments = agruparIguales(filteredPayments)

  const startIndex = (currentPage - 1) * itemsPerPage
  const endIndex = startIndex + itemsPerPage
  const paginatedPayments = groupedPayments.slice(startIndex, endIndex)

  const Cantidad = ({ n }: { n: number }) =>
    n > 1 ? (
      <span className="ml-1.5 inline-flex items-center rounded-full bg-brand-500/10 px-1.5 py-0.5 text-[11px] font-bold leading-none text-brand-600 dark:text-brand-400 tabular-nums">
        x{n}
      </span>
    ) : null

  const montoFila = (p: any) => (p._cantidad > 1 ? p._total.toLocaleString("es-AR") : p.Monto)

  useEffect(() => {
    setCurrentPage(1)
  }, [searchTerm, tipoFiltro, itemFiltro])

  useEffect(() => {
    setItemFiltro("todos")
  }, [tipoFiltro])

  const resumenAgrupado: Record<
    string,
    { metodos: Record<string, number>; deuda: number }
  > = {}

  for (const [tipo, metodos] of Object.entries(resumenPorTipo)) {
    let clave = tipo
    let esDeuda = false

    if (tipo.toLowerCase().includes("deuda gimnasio")) {
      clave = "GIMNASIO"
      esDeuda = true
    } else if (tipo.toLowerCase().includes("deuda clases")) {
      clave = "CLASE"
      esDeuda = true
    }

    if (!resumenAgrupado[clave]) {
      resumenAgrupado[clave] = { metodos: {}, deuda: 0 }
    }

    for (const [metodo, monto] of Object.entries(metodos)) {
      resumenAgrupado[clave].metodos[metodo] =
        (resumenAgrupado[clave].metodos[metodo] || 0) + monto

      if (esDeuda) {
        resumenAgrupado[clave].deuda += monto
      }
    }
  }

  return (
    <>
      <Card className="bg-card rounded-2xl border border-border/60 shadow-soft">
        <CardHeader className="border-b border-border/60 rounded-t-2xl mb-4">
          <div className="flex justify-between">
            <div>
              <CardTitle className="font-bold">Pagos</CardTitle>
              <CardDescription className="hidden md:block text-xs text-muted-foreground font-medium">Visualiza y gestiona los pagos del turno actual.</CardDescription>
            </div>
            <Button variant="orange" onClick={() => setShowAddPayment(true)} className="bg-brand-500 hover:bg-brand-600 text-white font-bold rounded-xl shadow-brand-btn btn-press">
              <PlusCircle className="mr-2 h-4 w-4" />
              Añadir Pago
            </Button>
          </div>

        </CardHeader>
        <CardContent>
          {/* FILTROS */}
          {!cashOpen && (
              <PaymentFilters
                searchTerm={searchTerm}
                setSearchTerm={setSearchTerm}
                tipoFiltro={tipoFiltro}
                setTipoFiltro={setTipoFiltro}
                itemFiltro={itemFiltro}
                setItemFiltro={setItemFiltro}
                itemsDisponibles={itemsDisponibles}
                selectedDay={selectedDay}
                setSelectedDay={setSelectedDay}
                selectedMonth={selectedMonth}
                setSelectedMonth={setSelectedMonth}
                selectedYear={selectedYear}
                setSelectedYear={setSelectedYear}
                selectedShift={selectedShift}
                setSelectedShift={setSelectedShift}
                onFiltrar={() =>
                  refreshPayments({
                    dia: selectedDay,
                    mes: selectedMonth,
                    anio: selectedYear,
                    turno: selectedShift,
                  })
                }
              />
          )}

          {resumenItem && (
            <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-1 rounded-2xl border border-brand-500/30 bg-brand-500/5 px-4 py-3 text-sm">
              <span className="font-bold">{itemFiltro}</span>
              <span className="text-muted-foreground font-medium">
                Vendidos: <span className="font-bold text-foreground">{resumenItem.cantidad}</span>
              </span>
              <span className="text-muted-foreground font-medium">
                Ingreso: <span className="font-bold text-emerald-600 dark:text-emerald-400">${resumenItem.total.toLocaleString("es-AR")}</span>
              </span>
            </div>
          )}

          <div className="hidden md:block rounded-2xl border border-border/60 overflow-auto max-w-[calc(100vw-2rem)] mb-6">
            <div>
              <Table className="w-full">
                <TableHeader className="bg-muted/50">
                  <TableRow className="border-b">
                    {[
                      { label: "Miembro", cls: "" },
                      { label: "Hora", cls: "hidden lg:table-cell" },
                      { label: "Monto", cls: "" },
                      { label: "Método", cls: "" },
                      { label: "Fecha de pago", cls: "" },
                      { label: "Fecha de venc.", cls: "hidden xl:table-cell" },
                      { label: "Tipo", cls: "" },
                      { label: "Turno", cls: "hidden lg:table-cell" },
                      { label: "Plan Pagado", cls: "hidden xl:table-cell" },
                      { label: "Registrado Por", cls: "hidden 2xl:table-cell" },
                      { label: "Acciones", cls: "" },
                    ].map((head, i) => (
                      <TableHead key={i} className={`text-center px-3 text-[11px] uppercase tracking-wider font-bold text-muted-foreground ${head.cls}`}>{head.label}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>

                <TableBody className="divide-y divide-border/60">
                  {paginatedPayments.length > 0 ? (
                    paginatedPayments.map((payment, idx) => (
                      <motion.tr
                        key={idx}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.2, delay: idx * 0.05 }}
                        className="hover:bg-muted/40 transition-colors"
                      >
                        <TableCell className="text-center px-3 font-medium">{payment.Nombre}</TableCell>
                        <TableCell className="text-center px-3 whitespace-nowrap hidden lg:table-cell">{payment.Hora || "—"}</TableCell>
                        <TableCell className="text-center px-3 whitespace-nowrap text-emerald-600 dark:text-emerald-400 font-bold" title={payment._cantidad > 1 ? `${payment._cantidad} × $${payment.Monto}` : undefined}>
                          ${montoFila(payment)}
                          <Cantidad n={payment._cantidad} />
                        </TableCell>
                        <TableCell className="text-center px-3">{payment.Metodo_de_Pago}</TableCell>
                        <TableCell className="text-center px-3 whitespace-nowrap">{payment.Fecha_de_Pago}</TableCell>
                        <TableCell className="text-center px-3 whitespace-nowrap hidden xl:table-cell">{payment.Fecha_de_Vencimiento}</TableCell>
                        <TableCell className="text-center px-3">{payment.Tipo}</TableCell>
                        <TableCell className="text-center px-3 hidden lg:table-cell">{payment.Turno}</TableCell>
                        <TableCell className="text-center px-3 hidden xl:table-cell">
                          <div className="max-w-[120px] mx-auto whitespace-nowrap overflow-hidden text-ellipsis" title={payment.Ultimo_Plan || undefined}>{payment.Ultimo_Plan || "—"}{payment._cantidad > 1 && ` x${payment._cantidad}`}</div>
                        </TableCell>
                        <TableCell className="text-center px-3 hidden 2xl:table-cell">{payment.Responsable}</TableCell>
                        <TableCell className="text-center">
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => {
                              setSelectedPaymentToDelete(payment)
                              setShowDeletePaymentDialog(true)
                            }}
                          >
                            <Trash className="h-4 w-4 text-destructive" />
                          </Button>
                        </TableCell>
                      </motion.tr>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={11} className="text-center py-4 text-muted-foreground">
                        No hay pagos registrados para este turno
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </div>

          <div className="block md:hidden space-y-4 mb-6">
            {paginatedPayments.map((p, idx) => (
              <Card key={idx} className="bg-card shadow-soft rounded-2xl border border-border/60 overflow-hidden">
                {/* Header */}
                <CardHeader className="bg-muted/40 px-4 py-3 flex border-b border-border/60">
                  <div className="flex items-end justify-between">
                    <CardTitle className="text-base font-bold">{p.Nombre}</CardTitle>
                    <p className="text-sm text-muted-foreground font-medium">{p.Hora || "—"} hs</p>
                  </div>

                </CardHeader>

                {/* Content: grid dos columnas */}
                <CardContent className="px-4 py-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  <div>
                    <p className="font-bold text-foreground">Monto</p>
                    <p className="text-emerald-600 dark:text-emerald-400 font-bold">${montoFila(p)}<Cantidad n={p._cantidad} /></p>
                  </div>
                  <div>
                    <p className="font-bold text-foreground">Método</p>
                    <p className="text-muted-foreground font-medium">{p.Metodo_de_Pago}</p>
                  </div>
                  <div>
                    <p className="font-bold text-foreground">Fecha Pago</p>
                    <p className="text-muted-foreground font-medium">{p.Fecha_de_Pago}</p>
                  </div>
                  <div>
                    <p className="font-bold text-foreground">Vencimiento</p>
                    <p className="text-muted-foreground font-medium">{p.Fecha_de_Vencimiento}</p>
                  </div>
                  <div>
                    <p className="font-bold text-foreground">Tipo</p>
                    <p className="text-muted-foreground font-medium">{p.Tipo}</p>
                  </div>
                  <div>
                    <p className="font-bold text-foreground">Turno</p>
                    <p className="text-muted-foreground font-medium">{p.Turno}</p>
                  </div>
                  <div>
                    <p className="font-bold text-foreground">Plan Pagado</p>
                    <p className="text-muted-foreground font-medium">{p.Ultimo_Plan || "—"}{p._cantidad > 1 && ` x${p._cantidad}`}</p>
                  </div>
                  <div>
                    <p className="font-bold text-foreground">Registrado Por</p>
                    <p className="text-muted-foreground font-medium">{p.Responsable}</p>
                  </div>
                </CardContent>

                <CardFooter className="px-4 py-3 space-y-2">
                  <Button
                    size="sm"
                    variant="destructive"
                    className="w-full justify-center font-bold rounded-xl"
                    onClick={() => {
                      setSelectedPaymentToDelete(p)
                      setShowDeletePaymentDialog(true)
                    }}
                  >
                    Eliminar
                  </Button>
                </CardFooter>
              </Card>
            ))}

          </div>

          {groupedPayments.length > itemsPerPage && (
            <div className="flex justify-center gap-2 my-4">
              <Button
                variant="outline"
                className="bg-card border border-border rounded-xl font-bold hover:bg-muted"
                onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                disabled={currentPage === 1}
              >
                Anterior
              </Button>
              <span className="flex items-center px-2 text-sm font-medium">
                Página {currentPage} de {Math.ceil(groupedPayments.length / itemsPerPage)}
              </span>
              <Button
                variant="outline"
                className="bg-card border border-border rounded-xl font-bold hover:bg-muted"
                onClick={() =>
                  setCurrentPage((prev) =>
                    prev < Math.ceil(groupedPayments.length / itemsPerPage) ? prev + 1 : prev
                  )
                }
                disabled={currentPage >= Math.ceil(groupedPayments.length / itemsPerPage)}
              >
                Siguiente
              </Button>
            </div>
          )}

          <div className="bg-card rounded-2xl shadow-soft border border-border/60 p-6 space-y-6">
            <div className="border-b border-border/60 pb-4">
              <h2 className="text-2xl font-bold text-foreground flex items-center gap-2">
                Totales del turno {selectedShift !== 'todos' && ` ${selectedShift}`}
              </h2>
              <div className="mt-2 text-xs text-muted-foreground font-medium flex items-center gap-2">
                <span className="inline-flex items-center gap-1">
                  <span className="font-bold">{selectedDay}/{selectedMonth}/{selectedYear}</span>
                </span>
                {selectedShift !== 'todos' && (
                  <>
                    <span className="text-brand-500">•</span>
                    <span className="inline-flex items-center gap-1">
                      Turno: <span className="font-bold capitalize">{selectedShift}</span>
                    </span>
                  </>
                )}
              </div>
            </div>
            
            {Object.keys(resumenPorTipo).length > 0 ? (
              <div className="flex flex-nowrap gap-6 overflow-x-auto pb-2">
                {Object.entries(resumenAgrupado).map(([tipo, { metodos, deuda }]) => {
                  const totalPorTipo = Object.values(metodos).reduce((sum, val) => sum + val, 0)
                  return (
                    <div
                      key={tipo}
                      className="flex-1 min-w-[180px] shrink-0 min-h-[220px] bg-card rounded-2xl p-4 lg:p-5 border border-border/60 shadow-soft flex flex-col justify-between overflow-hidden"
                    >
                      <div className="min-h-0 flex-1 flex flex-col">
                        <div className="mb-3">
                          <h4 className="font-bold text-sm lg:text-lg text-foreground truncate" title={tipo}>
                            {tipo}
                          </h4>
                          {deuda > 0 && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-100 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-900 px-2 py-0.5 rounded-full mt-1">
                              Incluye ${deuda.toLocaleString("es-AR")} de deuda
                            </span>
                          )}
                        </div>
                        <ul className="space-y-1.5 overflow-y-auto custom-scrollbar min-h-0">
                          {Object.entries(metodos).map(([metodo, total]) => (
                            <li key={metodo} className="flex justify-between items-center gap-2 bg-muted/40 px-2.5 py-1.5 rounded-lg">
                              <span className="text-xs lg:text-sm text-muted-foreground font-medium truncate">{metodo}</span>
                              <span className="text-xs lg:text-sm font-bold text-brand-600 dark:text-brand-400 whitespace-nowrap">
                                ${total.toLocaleString("es-AR")}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="flex justify-between items-center gap-2 border-t border-border/60 pt-3 mt-3">
                        <span className="text-xs lg:text-sm font-bold text-foreground truncate">Total {tipo}</span>
                        <span className="text-base lg:text-xl font-bold text-brand-600 dark:text-brand-400 whitespace-nowrap">
                          ${totalPorTipo.toLocaleString("es-AR")}
                        </span>
                      </div>
                    </div>
                  )
                })}
                
                <div className="flex-1 min-w-[180px] shrink-0 min-h-[220px] bg-gradient-to-br from-brand-500 to-brand-600 dark:from-brand-600 dark:to-brand-700 rounded-2xl p-4 lg:p-5 border border-brand-400 shadow-brand-btn flex flex-col justify-between text-white overflow-hidden">
                  <div className="min-h-0 flex-1 flex flex-col">
                    <h4 className="font-bold text-sm lg:text-lg mb-3">
                      Métodos de Pago
                    </h4>
                    <div className="space-y-1.5">
                      <div className="flex justify-between items-center gap-2 bg-white/20 backdrop-blur-sm px-2.5 py-1.5 rounded-lg">
                        <span className="text-xs lg:text-sm font-medium">Tarjeta</span>
                        <span className="text-xs lg:text-sm font-bold whitespace-nowrap">
                          ${totalesPorMetodo.tarjeta.toLocaleString("es-AR")}
                        </span>
                      </div>
                      <div className="flex justify-between items-center gap-2 bg-white/20 backdrop-blur-sm px-2.5 py-1.5 rounded-lg">
                        <span className="text-xs lg:text-sm font-medium">Efectivo</span>
                        <span className="text-xs lg:text-sm font-bold whitespace-nowrap">
                          ${totalesPorMetodo.efectivo.toLocaleString("es-AR")}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex justify-between items-center gap-2 border-t-2 border-white/30 pt-3 mt-3">
                    <span className="text-xs lg:text-sm font-bold">Total General</span>
                    <span className="text-base lg:text-xl font-bold whitespace-nowrap">
                      ${currentShiftPayments
                        .reduce((sum, p) => sum + parseFloat(p.Monto || "0"), 0)
                        .toLocaleString("es-AR")}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-12">
                <p className="text-muted-foreground text-lg">No hay datos para mostrar en este turno</p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </>
  )
}
