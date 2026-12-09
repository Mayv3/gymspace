import { useEffect, useMemo, useState } from "react"
import axios from "axios"
import { listarProfesores, separarProfesores, tieneProfesor, SIN_PROFESOR } from "@/lib/profesores"
import { FilterBar, FilterSearch, FilterSelect } from "../recepcionist/FilterBar"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Edit, Trash, PlusCircle, CoinsIcon, MoreVertical, X, RotateCcw } from "lucide-react"
import RewindStories from "@/components/rewind/RewindVisor"
import { cargarRewindsDisponibles } from "@/components/rewind/cargarRewind"
import TopDelAnio from "@/components/dashboard/recepcionist/rewind/TopDelAnio"

import { AddMemberDialog } from "@/components/dashboard/recepcionist/members/add-member-dialog"
import { EditMemberDialog } from "@/components/dashboard/recepcionist/members/edit-member-dialog"
import { DeleteMemberDialog } from "@/components/dashboard/recepcionist/members/delete-member-dialog"
import { useAppData, type Alumno } from "@/context/AppDataContext"
import { Member } from "@/models/dashboard"
import { RankingDialog } from "../recepcionist/members/Ranking-dialog"
import { PuntosModal } from "../recepcionist/members/details-member"

interface MembersStatsTabProps {
  members: Member[];
  onMemberAdded: (newMember: Member) => void;
  topAlumnos: {
    top10Clases: any[];
    top10Gimnasio: any[];
  };
}

export function MembersStatsTab({ onMemberAdded, topAlumnos }: MembersStatsTabProps) {
  const { alumnos, setAlumnos } = useAppData()
  const total = alumnos.length;

  const [sexo, setSexo] = useState("")
  const [edadMin, setEdadMin] = useState("")
  const [edadMax, setEdadMax] = useState("")
  const [profe, setProfe] = useState("")
  const [plan, setPlan] = useState("")
  const [nombre, setNombre] = useState("")
  const [dniHistorial, setDniHistorial] = useState<string | null>(null)
  const [nombreHistorial, setNombreHistorial] = useState<string>("")
  // Rewind del año del alumno (solo el administrador tiene acceso).
  const [dniRewind, setDniRewind] = useState<string | null>(null)
  // Solo los alumnos con rewind (al menos una sesión en el año) muestran "Ver Rewind".
  const [conRewind, setConRewind] = useState<Set<string>>(() => new Set())
  useEffect(() => {
    let cancelado = false
    cargarRewindsDisponibles()
      .then(dnis => { if (!cancelado) setConRewind(dnis) })
      .catch(() => {})
    return () => { cancelado = true }
  }, [])

  const [selectedAlumno, setSelectedAlumno] = useState<Alumno | null>(null)
  const [openAdd, setOpenAdd] = useState(false)
  const [openEdit, setOpenEdit] = useState(false)
  const [openDelete, setOpenDelete] = useState(false)
  const [openRanking, setOpenRanking] = useState(false)

  const { planes } = useAppData();

  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 10

  // Profesores individuales (unifica "Almen/Lu", "Almen-lu", etc.)
  const profesores = useMemo(() => listarProfesores(alumnos.map((a) => a.Profesor_asignado)), [alumnos])
  const haySinProfesor = useMemo(() => alumnos.some((a) => separarProfesores(a.Profesor_asignado).length === 0), [alumnos])

  const hayFiltros = Boolean(sexo || edadMin || edadMax || profe || plan || nombre)
  const limpiarFiltros = () => {
    setSexo("")
    setEdadMin("")
    setEdadMax("")
    setProfe("")
    setPlan("")
    setNombre("")
  }

  const filteredAlumnos = useMemo(() => {
    return alumnos.filter((a) => {
      const cumpleSexo = !sexo || a.Sexo === sexo
      const cumpleEdadMin = !edadMin || calcularEdad(a.Fecha_nacimiento) >= parseInt(edadMin)
      const cumpleEdadMax = !edadMax || calcularEdad(a.Fecha_nacimiento) <= parseInt(edadMax)
      const cumpleProfe = !profe || tieneProfesor(a.Profesor_asignado, profe)
      const cumplePlan = !plan || plan === "todos" || a.Plan?.toLowerCase() === plan.toLowerCase()
      const cumpleNombre = !nombre || a.Nombre?.toLowerCase().includes(nombre.toLowerCase())

      return (
        cumpleSexo &&
        cumpleEdadMin &&
        cumpleEdadMax &&
        cumpleProfe &&
        cumplePlan &&
        cumpleNombre
      )
    })
  }, [alumnos, sexo, edadMin, edadMax, profe, plan, nombre])

  const totalPages = Math.ceil(filteredAlumnos.length / itemsPerPage)

  function calcularEdad(fecha: string | null | undefined): number {
    if (!fecha) return 0; 
    const partes = fecha.split("/");
    if (partes.length !== 3) return 0; 

    const [dia, mes, año] = partes;
    const fechaNacimiento = new Date(`${año}-${mes}-${dia}`);

    if (isNaN(fechaNacimiento.getTime())) return 0;

    const hoy = new Date();
    let edad = hoy.getFullYear() - fechaNacimiento.getFullYear();

    const mesActual = hoy.getMonth() + 1;
    const mesNacimiento = parseInt(mes, 10);
    const diaNacimiento = parseInt(dia, 10);

    if (
      mesActual < mesNacimiento ||
      (mesActual === mesNacimiento && hoy.getDate() < diaNacimiento)
    ) {
      edad--;
    }

    return edad;
  }


  const paginatedAlumnos = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage
    return filteredAlumnos.slice(start, start + itemsPerPage)
  }, [filteredAlumnos, currentPage])

  useEffect(() => {
    setCurrentPage(1)
  }, [sexo, edadMin, edadMax, profe, plan, nombre])

  return (
    <div className="space-y-6">
    {/* Los que más vinieron en el año (gimnasio, clases y mixto), para publicar. */}
    <TopDelAnio anio={new Date().getFullYear()} onVerRewind={setDniRewind} />

    <Card className="rounded-2xl border-border/60 shadow-soft overflow-hidden">
      <CardHeader className="bg-brand-50 dark:bg-zinc-900 rounded-t-2xl mb-4 border-b border-border/60">
        <CardTitle className="pb-3 font-bold">Estadísticas de Alumnos</CardTitle>
        <div className="flex flex-wrap justify-between gap-4 mt-4">
          <FilterBar className="mb-0 w-full md:w-auto md:flex-1">
            <FilterSearch value={nombre} onChange={setNombre} placeholder="Buscar alumno" className="min-w-[180px] flex-1" />
            <FilterSelect
              value={profe || "todos"}
              onChange={(v) => setProfe(v === "todos" ? "" : v)}
              placeholder="Profesor"
              className="w-[170px]"
              options={[
                { value: "todos", label: "Todos los profesores" },
                ...(haySinProfesor ? [{ value: SIN_PROFESOR, label: "Sin profesor" }] : []),
                ...profesores.map((p) => ({ value: p, label: p })),
              ]}
            />
            <FilterSelect
              value={sexo || "todos"}
              onChange={(v) => setSexo(v === "todos" ? "" : v)}
              placeholder="Sexo"
              className="w-[140px]"
              options={[
                { value: "todos", label: "Todos" },
                { value: "M", label: "Masculino" },
                { value: "F", label: "Femenino" },
              ]}
            />
            <FilterSelect
              value={plan || "todos"}
              onChange={(v) => setPlan(v === "todos" ? "" : v)}
              placeholder="Plan"
              className="w-[190px]"
              options={[
                { value: "todos", label: "Todos los planes" },
                ...planes.map((p) => ({ value: p["Plan o Producto"], label: p["Plan o Producto"] })),
              ]}
            />
            <div className="flex h-10 items-center gap-3 rounded-xl border border-input bg-card px-3 text-sm">
              <span className="whitespace-nowrap font-bold tabular-nums">
                Edad {edadMin || 0}–{edadMax || 100}
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={edadMin || 0}
                onChange={(e) => setEdadMin(e.target.value)}
                aria-label="Edad mínima"
                className="w-24 accent-brand-500"
              />
              <input
                type="range"
                min={0}
                max={100}
                value={edadMax || 100}
                onChange={(e) => setEdadMax(e.target.value)}
                aria-label="Edad máxima"
                className="w-24 accent-brand-500"
              />
            </div>
            {hayFiltros && (
              <Button
                type="button"
                variant="ghost"
                onClick={limpiarFiltros}
                className="h-10 rounded-xl font-bold text-muted-foreground hover:text-foreground"
              >
                <X className="mr-1.5 h-4 w-4" />
                Limpiar
              </Button>
            )}
          </FilterBar>
          <div className="flex w-full md:w-[320px] md:mx-3 gap-2">
            <Button onClick={() => setOpenRanking(true)} variant="orange" className="w-[50%] justify-center text-center">
              <p>Rankings</p>
            </Button>

            <Button onClick={() => setOpenAdd(true)} variant="orange" className="w-[50%] justify-center">
              <PlusCircle className="w-4 h-4 mr-2" />
              Añadir
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <p className="mb-2 text-sm font-medium text-muted-foreground">
          Total de alumnos: {total} | Filtrados: {filteredAlumnos.length}
        </p>
        <div className="overflow-auto hidden md:block rounded-2xl border border-border/60">
          <Table className="w-full">
            <TableHeader className="bg-muted/50">
              <TableRow className="border-b">
                {[
                  { label: "Nombre", cls: "" },
                  { label: "DNI", cls: "" },
                  { label: "Email", cls: "hidden 2xl:table-cell" },
                  { label: "Teléfono", cls: "hidden xl:table-cell" },
                  { label: "Plan", cls: "" },
                  { label: "C.Pagadas", cls: "hidden lg:table-cell" },
                  { label: "C.Realizadas", cls: "hidden lg:table-cell" },
                  { label: "Inicio", cls: "hidden xl:table-cell" },
                  { label: "Vencimiento", cls: "" },
                  { label: "Profesor", cls: "hidden lg:table-cell" },
                  { label: "Acciones", cls: "" },
                ].map((head, i) => (
                  <TableHead key={i} className={`text-center px-3 text-[11px] uppercase tracking-wider font-bold text-muted-foreground ${head.cls}`}>{head.label}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border/60">
              {paginatedAlumnos.map((a) => (
                <TableRow key={a.DNI} className="hover:bg-muted/40 transition-colors">
                  <TableCell className="text-center px-3">{a.Nombre}</TableCell>
                  <TableCell className="text-center px-3 whitespace-nowrap">{a.DNI}</TableCell>
                  <TableCell className="text-center px-3 hidden 2xl:table-cell">
                    <div className="max-w-[160px] mx-auto whitespace-nowrap overflow-hidden text-ellipsis" title={a.Email}>{a.Email}</div>
                  </TableCell>
                  <TableCell className="text-center px-3 whitespace-nowrap hidden xl:table-cell">{a.Telefono}</TableCell>
                  <TableCell className="text-center px-3">
                    <div className="max-w-[120px] mx-auto whitespace-nowrap overflow-hidden text-ellipsis" title={a.Plan}>{a.Plan}</div>
                  </TableCell>
                  <TableCell className="text-center px-3 hidden lg:table-cell">{a.Clases_pagadas}</TableCell>
                  <TableCell className="text-center px-3 hidden lg:table-cell">{a.Clases_realizadas}</TableCell>
                  <TableCell className="text-center px-3 whitespace-nowrap hidden xl:table-cell">{a.Fecha_inicio}</TableCell>
                  <TableCell className="text-center px-3 whitespace-nowrap">{a.Fecha_vencimiento}</TableCell>
                  <TableCell className="text-center px-3 hidden lg:table-cell">
                    <div className="max-w-[100px] mx-auto whitespace-nowrap overflow-hidden text-ellipsis" title={a.Profesor_asignado}>{a.Profesor_asignado}</div>
                  </TableCell>
                  <TableCell className="text-center">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button size="icon" variant="ghost" className="rounded-full" aria-label="Acciones">
                          <MoreVertical className="w-4 h-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="rounded-xl shadow-floating">
                        <DropdownMenuItem
                          className="cursor-pointer rounded-lg font-medium"
                          onClick={() => { setSelectedAlumno(a); setOpenEdit(true) }}
                        >
                          <Edit className="w-4 h-4 mr-2 text-brand-500" />
                          Editar
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="cursor-pointer rounded-lg font-medium"
                          onClick={() => {
                            setDniHistorial(a.DNI)
                            setNombreHistorial(a.Nombre)
                          }}
                        >
                          <CoinsIcon className="w-4 h-4 mr-2 text-amber-500" />
                          GymCoins
                        </DropdownMenuItem>
                        {conRewind.has(String(a.DNI)) && (
                          <DropdownMenuItem
                            className="cursor-pointer rounded-lg font-medium"
                            onClick={() => setDniRewind(String(a.DNI))}
                          >
                            <RotateCcw className="w-4 h-4 mr-2 text-brand-500" />
                            Ver Rewind
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          className="cursor-pointer rounded-lg font-medium text-red-500 focus:text-red-600 focus:bg-red-50 dark:focus:bg-red-950"
                          onClick={() => { setSelectedAlumno(a); setOpenDelete(true) }}
                        >
                          <Trash className="w-4 h-4 mr-2" />
                          Eliminar
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <div className="flex justify-center items-center gap-4 mt-4">
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage === 1}
              onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
            >
              Anterior
            </Button>
            <span className="text-sm">
              Página {currentPage} de {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
            >
              Siguiente
            </Button>
          </div>
        </div>

        <div className="block md:hidden space-y-4">
          {paginatedAlumnos.map((a) => (
            <Card key={a.DNI} className="shadow-soft rounded-2xl overflow-hidden bg-card border-border/60">
              <div className="bg-card px-4 py-3 flex justify-between items-center border-b border-border/60">
                <h3 className="font-bold text-base text-foreground">{a.Nombre}</h3>
              </div>

              <div className="bg-muted/40 px-4 py-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                <div>
                  <p className="font-bold text-muted-foreground">DNI</p>
                  <p className="font-medium text-foreground">{a.DNI}</p>
                </div>
                <div>
                  <p className="font-bold text-muted-foreground">Plan</p>
                  <p className="font-medium text-foreground">{a.Plan}</p>
                </div>
                <div>
                  <p className="font-bold text-muted-foreground">Profesional</p>
                  <p className="font-medium text-foreground">{a.Profesor_asignado}</p>
                </div>
                <div>
                  <p className="font-bold text-muted-foreground">Vencimiento</p>
                  <p className="font-medium text-foreground">{a.Fecha_vencimiento}</p>
                </div>
              </div>

              <div className="flex justify-center items-center gap-2 px-3 pb-4 pt-3 bg-card">
                <Button
                  size="sm"
                  variant="orange"
                  className="w-1/3 justify-center"
                  onClick={() => { setSelectedAlumno(a); setOpenEdit(true) }}
                >
                  Editar
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  className="w-1/3 justify-center"
                  onClick={() => { setSelectedAlumno(a); setOpenDelete(true) }}
                >
                  Eliminar
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="w-1/3 justify-center rounded-xl bg-amber-100 hover:bg-amber-200 dark:bg-amber-900/40"
                  onClick={() => {
                    setDniHistorial(a.DNI)
                    setNombreHistorial(a.Nombre)
                  }}
                >
                  <CoinsIcon className="h-4 w-4 text-yellow-500" />
                </Button>
                {conRewind.has(String(a.DNI)) && (
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label="Ver Rewind"
                    className="shrink-0 rounded-xl bg-brand-50 hover:bg-brand-100 dark:bg-brand-900/30"
                    onClick={() => setDniRewind(String(a.DNI))}
                  >
                    <RotateCcw className="h-4 w-4 text-brand-500" />
                  </Button>
                )}
              </div>
            </Card>
          ))}

          <div className="flex justify-center items-center gap-4 mt-4">
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage === 1}
              onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
            >
              Anterior
            </Button>
            <span className="text-sm">
              Página {currentPage} de {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
            >
              Siguiente
            </Button>
          </div>
        </div>

      </CardContent>

      {dniHistorial && (
        <PuntosModal
          dni={dniHistorial}
          nombre={nombreHistorial}
          open={!!dniHistorial}
          onClose={() => setDniHistorial(null)}
        />
      )}

      <RewindStories dni={dniRewind ?? ""} anio={new Date().getFullYear()} open={dniRewind !== null} onClose={() => setDniRewind(null)} />

      <AddMemberDialog
        open={openAdd}
        onOpenChange={setOpenAdd}
        onMemberAdded={(newAlumno) => {
          setAlumnos((prev) => [...prev, newAlumno])
        }}
      />

      <RankingDialog
        open={openRanking}
        onOpenChange={setOpenRanking}
        top10Clases={topAlumnos?.top10Clases || []}
        top10Gimnasio={topAlumnos?.top10Gimnasio || []}
      />


      {selectedAlumno && (
        <>
          <EditMemberDialog
            open={openEdit}
            onOpenChange={setOpenEdit}
            member={selectedAlumno}
            onSave={(alumnoEditado: Alumno) => {
              setAlumnos((prev) =>
                prev.map((alumno) =>
                  alumno.DNI === alumnoEditado.DNI ? alumnoEditado : alumno
                )
              )
            }}
          />
          <DeleteMemberDialog
            open={openDelete}
            onOpenChange={setOpenDelete}
            member={selectedAlumno}
            onDelete={() => {
              setAlumnos((prev) => prev.filter((a) => a.DNI !== selectedAlumno?.DNI))
            }}
          />
        </>
      )}
    </Card>
    </div>
  )
}
