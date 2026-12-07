"use client"


import { DashboardHeader } from "@/components/dashboard/dashboard-header"
import { motion, AnimatePresence } from "framer-motion"
import { useEffect, useRef, useState } from "react"
import axios from "axios"
import customParseFormat from "dayjs/plugin/customParseFormat"
import { useUser } from "@/context/UserContext";
import dayjs from "dayjs"
import { useRouter } from "next/navigation"
import isSameOrBefore from "dayjs/plugin/isSameOrBefore"
import {
  CircularProgress,
  Box,
  Typography,
  Chip,
  Paper,
  Modal,
  Fade,
} from '@mui/material'
import { createTheme, ThemeProvider } from '@mui/material/styles'
import {
  CalendarMonth,
  CheckCircle as MuiCheckCircle,
  Cancel,
} from '@mui/icons-material'

import { Trophy, CalendarDays, Dumbbell, Coins, Receipt, ChevronDown, ChevronRight, Loader2 } from "lucide-react"
import { Placa, Chip as ChipTV, Barra, Cifra, FC, NARANJA, ROJO, EASE, TV } from "@/components/dashboard/member/transmision"
import { primerNombre } from "@/lib/rewind"
import RewindBanner from "@/components/rewind/RewindBanner"
import { TopAlumnosCoins } from "@/models/Rankings"
import { Member, Clase, Pago } from "@/models/Members"
import utc from "dayjs/plugin/utc"
import timezone from "dayjs/plugin/timezone"

const createAppTheme = (isDark: boolean) => createTheme({
  palette: {
    mode: isDark ? 'dark' : 'light',
    primary: {
      main: '#ff6a00',
      light: '#ff7033',
      dark: '#f04b00',
    },
    success: {
      main: '#16a34a',
    },
    error: {
      main: '#dc2626',
    },
    warning: {
      main: '#eab308',
    },
    background: {
      default: isDark ? '#18181b' : '#f9fafb',
      paper: isDark ? '#27272a' : '#ffffff',
    },
    text: {
      primary: isDark ? '#fafafa' : '#18181b',
      secondary: isDark ? '#a1a1aa' : '#71717a',
    },
  },
  typography: {
    fontFamily: 'inherit',
  },
  components: {
    MuiCard: {
      styleOverrides: {
        root: {
          borderRadius: 16,
          backgroundColor: isDark ? '#27272a' : '#ffffff',
          boxShadow: '0 10px 40px -10px rgba(0, 0, 0, 0.08)',
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundColor: isDark ? '#27272a' : '#ffffff',
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: {
          fontWeight: 600,
        },
      },
    },
  },
})

dayjs.extend(utc)
dayjs.extend(timezone)
dayjs.extend(isSameOrBefore)
dayjs.extend(customParseFormat)


export default function MemberDashboard() {
  const [user, setUser] = useState<Member | null>(null);
  const [clases, setClases] = useState<Clase[]>([]);
  const [loadingClases, setLoadingClases] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [feedbackType, setFeedbackType] = useState<"success" | "error">("success");
  const [showFeedback, setShowFeedback] = useState(false);
  const [loadingClaseId, setLoadingClaseId] = useState<string | null>(null);
  const [topAlumnosCoins, setTopAlumnosCoins] = useState<TopAlumnosCoins>({ top10Clases: [], top10Gimnasio: [] });
  const [rankingAlumno, setRankingAlumno] = useState<number | null>(null);
  const hasFetched = useRef(false)
  const [roleChecked, setRoleChecked] = useState(false)
  const [isDarkMode, setIsDarkMode] = useState(() =>
    typeof document !== "undefined" &&
    document.documentElement.classList.contains("dark")
  )
  const [mounted, setMounted] = useState(false)

  const { user: contextUser, loading } = useUser()
  const router = useRouter();

  const [showBanner, setShowBanner] = useState(false);

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    const checkDarkMode = () => {
      setIsDarkMode(document.documentElement.classList.contains('dark'))
    }

    checkDarkMode()

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.attributeName === 'class') {
          checkDarkMode()
          break
        }
      }
    })

    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })

    return () => observer.disconnect()
  }, [])

  // Crear tema dinámico basado en dark mode
  const theme = createAppTheme(isDarkMode)

  useEffect(() => {
    if (!loading && !contextUser) {
      router.push("/login")
    }
  }, [loading, contextUser, router])

  useEffect(() => {
    if (!loading && contextUser) {
      if (contextUser.rol !== 'Miembro') {
        router.replace("/")
      }
    }
  }, [loading, contextUser, router])

  useEffect(() => {
    if (!contextUser || hasFetched.current) return
    hasFetched.current = true
    fetchUser();
    fetchClases();
    fetchTopAlumnos();
    fetchRankingAlumno();
  }, [contextUser])

  useEffect(() => {
    if (!loading && contextUser) {
      if (contextUser.rol === 'Miembro') {
        setRoleChecked(true)
      }
    }
  }, [loading, contextUser])

  useEffect(() => {
    const ARG_TZ = "America/Argentina/Buenos_Aires";
    const now = dayjs().tz(ARG_TZ);
    const mañana = now.add(1, "day").startOf("day");
    const ms = mañana.diff(now);

    const totalSeconds = Math.floor(ms / 1000);
    const totalMinutes = Math.floor(totalSeconds / 60);
    const remainingSeconds = totalSeconds % 60;

    console.log(`Faltan ${totalMinutes} minutos y ${remainingSeconds} segundos hasta medianoche.`);
    const timer = setTimeout(() => {
      fetchClases();
    }, ms);

    return () => clearTimeout(timer);
  }, []);


  const fetchUser = async () => {
    if (!contextUser) return;

    try {
      const res = await axios.get(`${process.env.NEXT_PUBLIC_BACKEND_URL}/api/alumnos/${contextUser.dni}`)
      const raw = res.data
      const member: Member = {
        Nombre: raw.Nombre,
        Plan: raw.Plan,
        Fecha_vencimiento: raw.Fecha_vencimiento,
        Clases_restantes: parseInt(raw.Clases_pagadas) - parseInt(raw.Clases_realizadas),
        Clases_pagadas: parseInt(raw.Clases_pagadas),
        Precio: parseInt(raw.Precio),
        Tipo_de_plan: raw.Tipo_de_plan,
        Pagos: raw.Pagos || [],
        GymCoins: raw.GymCoins
      }
      setUser(member)
    } catch (err) {
      console.error("Error fetching user:", err)
    }
  }

  const fetchRankingAlumno = async () => {
    try {
      if (!contextUser) return;
      const res = await axios.get(`${process.env.NEXT_PUBLIC_BACKEND_URL}/api/alumnos/posicion/${contextUser.dni}`);
      const { data } = res;
      const { posicion } = data
      setRankingAlumno(posicion);
    } catch (error) {
      console.error("Error al traer ranking:", error);
      setRankingAlumno(0);
    }
  };

  const fetchClases = async () => {
    try {
      setLoadingClases(true)
      const res = await axios.get<Clase[]>(`${process.env.NEXT_PUBLIC_BACKEND_URL}/api/clases-el-club`)
      setClases(res.data)
    } catch (err) {
      console.error("Error al cargar clases:", err)
    } finally {
      setLoadingClases(false)
    }
  }

  const fetchTopAlumnos = async () => {
    try {
      const res = await axios.get(`${process.env.NEXT_PUBLIC_BACKEND_URL}/api/alumnos/topAlumnosCoins`)
      setTopAlumnosCoins(res.data)
    } catch (err) {
      console.error("Error fetching user:", err)
    }
  }

  const handleSubscribe = async (claseID: string, desuscribir = false) => {
    try {
      setLoadingClaseId(claseID);

      if (!contextUser) return;
      const payload: any = { dni: contextUser.dni }
      if (desuscribir) payload.desuscribir = true

      const { data } = await axios.put(
        `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/clases-el-club/${claseID}`,
        payload
      )

      setClases(prev =>
        prev.map(c => {
          if (c.ID !== claseID) return c
          const arr = c.Inscriptos
            ? c.Inscriptos.split(",").map(d => d.trim())
            : []
          const newArr = desuscribir
            ? arr.filter(d => d !== contextUser!.dni)
            : [...arr, contextUser.dni]
          return { ...c, Inscriptos: newArr.join(",") }
        })
      )

      setFeedbackMessage(data.message)
      setFeedbackType("success")
      setShowFeedback(true)
    } catch (err: any) {
      setFeedbackMessage(err.response?.data?.message || "Error en la operación")
      setFeedbackType("error")
      setShowFeedback(true)
    } finally {
      setLoadingClaseId(null)
    }
  }

  if (loading || (!contextUser && !user)) {
    return (
      <ThemeProvider theme={theme}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
          <CircularProgress sx={{ color: 'primary.main' }} />
        </Box>
      </ThemeProvider>
    )
  }


  if (!user) {
    return (
      <ThemeProvider theme={theme}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
          <CircularProgress sx={{ color: 'primary.main' }} />
        </Box>
      </ThemeProvider>
    )
  }

  if (!roleChecked) {
    return (
      <ThemeProvider theme={theme}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
          <CircularProgress sx={{ color: 'primary.main' }} />
        </Box>
      </ThemeProvider>
    )
  }

  const rawFecha = user.Fecha_vencimiento
  const fechaVencimiento = dayjs(rawFecha, ["D/M/YYYY", "DD/MM/YYYY"])
  const today = dayjs().startOf("day")

  const fechaValida = fechaVencimiento.isValid()
  const vencido = !fechaValida || fechaVencimiento.isBefore(today, "day")
  const daysLeft = vencido ? 0 : fechaVencimiento.diff(today, "day")

  const agotado = user.Clases_restantes <= 0
  const planInhabilitado = vencido

  const progressPercentage = fechaValida
    ? Math.min(100, Math.max(0, (daysLeft / 30) * 100))
    : 0

  const ARG_TZ = "America/Argentina/Buenos_Aires";
  const now = dayjs().tz(ARG_TZ);

  const todosLosDias = ["Lunes", "Martes", "Miercoles", "Jueves", "Viernes", "Sabado"];

  const hoy = now.locale("es").day();
  const indiceHoy = hoy === 0 ? 6 : hoy - 1;

  const upcomingClases = clases.filter((clase) => {
    const fechaRaw = clase.ProximaFecha?.trim() || "";
    const [horaStr, minutoStr] = clase.Hora.split(":");
    const fechaClase = dayjs(fechaRaw, ["D/M/YYYY", "DD/MM/YYYY"])
      .hour(parseInt(horaStr, 10))
      .minute(parseInt(minutoStr, 10))
      .tz(ARG_TZ);
    return fechaClase.isAfter(now);
  });

  const diasOrden = [
    ...todosLosDias.slice(indiceHoy),
    ...todosLosDias.slice(0, indiceHoy),
  ];

  const clasesAgrupadas = diasOrden.map((dia) => {
    const clasesDelDia = upcomingClases
      .filter((clase) => clase.Dia.toLowerCase() === dia.toLowerCase())
      .sort((a, b) => {
        const [horaA, minutoA] = a.Hora.split(":").map(Number);
        const [horaB, minutoB] = b.Hora.split(":").map(Number);
        return horaA - horaB || minutoA - minutoB;
      });

    return {
      dia,
      clases: clasesDelDia,
    };
  });


  const diaHoy = diasOrden[0];

  return (
    <ThemeProvider theme={theme}>
      <div className="flex min-h-screen flex-col bg-background">

        {/* Modal de Banner */}
        <Modal
          open={showBanner}
          onClose={() => setShowBanner(false)}
          closeAfterTransition
          sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
          <Fade in={showBanner}>
            <Paper
              elevation={24}
              sx={{
                p: 4,
                maxWidth: 400,
                width: '90%',
                borderRadius: 4,
                textAlign: 'center',
                outline: 'none',
              }}
            >
              <Typography variant="h5" fontWeight={700} mb={2}>
                ¡Gran Inauguración!
              </Typography>
              <Chip
                label="VIERNES 20 — 17:00 HS"
                sx={{
                  bgcolor: 'rgba(255, 106, 0, 0.1)',
                  color: 'primary.main',
                  fontWeight: 600,
                  mb: 2,
                }}
              />
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', mb: 2 }}>
                <CalendarMonth sx={{ color: 'error.main', mr: 1 }} />
                <Typography variant="body2" color="text.secondary">
                  Humahuaca 41
                </Typography>
              </Box>
              <Typography variant="body1" color="text.secondary" mb={3}>
                Mañana celebramos la apertura de nuestra nueva sede.
                ¡Te esperamos con amigos para compartir merienda y disfrutar de cosas ricas!
              </Typography>
              <button
                onClick={() => setShowBanner(false)}
                className="px-6 py-2 bg-brand-500 hover:bg-brand-600 text-white rounded-xl font-bold shadow-brand-btn btn-press transition-colors"
              >
                ¡Nos vemos allí!
              </button>
            </Paper>
          </Fade>
        </Modal>

        {/* Modal de Feedback */}
        <Modal
          open={showFeedback}
          onClose={() => setShowFeedback(false)}
          closeAfterTransition
          sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
          <Fade in={showFeedback}>
            <Paper
              elevation={24}
              sx={{
                p: 4,
                maxWidth: 350,
                width: '90%',
                borderRadius: 4,
                textAlign: 'center',
                outline: 'none',
              }}
            >
              <Box
                sx={{
                  width: 80,
                  height: 80,
                  borderRadius: '50%',
                  bgcolor: feedbackType === "success" ? 'rgba(22, 163, 74, 0.1)' : 'rgba(220, 38, 38, 0.1)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  mx: 'auto',
                  mb: 2,
                }}
              >
                {feedbackType === "success" ? (
                  <MuiCheckCircle sx={{ fontSize: 50, color: 'success.main' }} />
                ) : (
                  <Cancel sx={{ fontSize: 50, color: 'error.main' }} />
                )}
              </Box>
              <Typography
                variant="body1"
                fontWeight={500}
                color={feedbackType === "success" ? "success.main" : "error.main"}
                mb={3}
              >
                {feedbackMessage}
              </Typography>
              <button
                onClick={() => setShowFeedback(false)}
                className="w-full py-2 bg-brand-500 hover:bg-brand-600 text-white rounded-xl font-bold shadow-brand-btn btn-press transition-colors"
              >
                Cerrar
              </button>
            </Paper>
          </Fade>
        </Modal>

        <DashboardHeader role="Miembro" />

        <Box sx={{ flex: 1, p: { xs: 2, md: 4 } }}>
          {/* Bienvenida */}
          <motion.header
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: EASE }}
            className="mb-6 flex items-center gap-4"
          >
            <span
              className={`${FC} flex h-14 w-14 shrink-0 items-center justify-center rounded-xl text-3xl font-extrabold text-black sm:h-16 sm:w-16 sm:text-4xl`}
              style={{ background: NARANJA }}
              aria-hidden
            >
              {user.Nombre?.trim().charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <h1 className={`${FC} truncate text-[clamp(2rem,8vw,3rem)] font-extrabold uppercase leading-[0.95]`} style={{ color: TV.tinta }}>
                Hola, {primerNombre(user.Nombre ?? "")}
              </h1>
              <p className="mt-1 truncate text-[15px] font-semibold" style={{ color: TV.tenue }}>
                {user.Plan} · {planInhabilitado ? "plan vencido" : `vence en ${daysLeft} ${daysLeft === 1 ? "día" : "días"}`}
              </p>
            </div>
            <p className={`${FC} hidden shrink-0 text-right text-xl font-bold uppercase leading-tight sm:block`} style={{ color: TV.tenue }}>
              {new Date().toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" })}
            </p>
          </motion.header>

          {/* Rewind del año: solo aparece si el alumno entrenó al menos una vez en el año */}
          <RewindBanner dni={String(contextUser?.dni ?? "")} />

          {/* Estadísticas */}
          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Placa titulo="Plan actual" icono={Trophy} delay={0.05}>
              <Cifra className="break-words">{user.Plan}</Cifra>
              <p className="mt-3 text-sm font-semibold text-[color:var(--tv-tenue)]">
                Valor <span className={`${FC} ml-1 text-2xl font-bold text-[color:var(--tv-tinta)]`}>${Number(user.Precio || 0).toLocaleString("es-AR")}</span>
              </p>
            </Placa>

            <Placa
              titulo="Estado de membresía"
              icono={CalendarDays}
              tono={planInhabilitado ? "alerta" : "naranja"}
              extra={<ChipTV tono={planInhabilitado ? "alerta" : "normal"}>{vencido ? "Vencido" : planInhabilitado ? "Inhabilitado" : "Activo"}</ChipTV>}
              delay={0.1}
            >
              <Cifra color={planInhabilitado ? ROJO : TV.tinta}>{planInhabilitado ? "Inhabilitado" : `${daysLeft} ${daysLeft === 1 ? "día" : "días"}`}</Cifra>
              <p className="mb-3 mt-2 text-sm font-semibold text-[color:var(--tv-tenue)]">Vence el {user.Fecha_vencimiento}</p>
              <Barra valor={progressPercentage} color={planInhabilitado ? ROJO : NARANJA} />
            </Placa>

            <Placa
              titulo="Clases restantes"
              icono={Dumbbell}
              tono={agotado || planInhabilitado ? "alerta" : "naranja"}
              extra={<ChipTV tono={agotado || planInhabilitado ? "alerta" : "normal"}>{agotado ? "Agotado" : planInhabilitado ? "Inhabilitado" : "Disponible"}</ChipTV>}
              delay={0.15}
            >
              <Cifra color={agotado || planInhabilitado ? ROJO : TV.tinta}>{planInhabilitado ? "Sin acceso" : user.Clases_restantes}</Cifra>
              <p className="mb-3 mt-2 text-sm font-semibold text-[color:var(--tv-tenue)]">De {user.Clases_pagadas} clases por mes</p>
              <Barra valor={user.Clases_pagadas > 0 ? (user.Clases_restantes / user.Clases_pagadas) * 100 : 0} color={agotado ? ROJO : NARANJA} />
            </Placa>

            <Placa titulo="Gymspace Coins" icono={Coins} delay={0.2}>
              <div className="flex items-end gap-4">
                <div>
                  <p className="mb-1 text-xs font-semibold text-[color:var(--tv-tenue)]">Puesto</p>
                  <Cifra color={NARANJA}>#{rankingAlumno ?? "-"}</Cifra>
                </div>
                <div className="border-l border-[color:var(--tv-linea)] pl-4">
                  <p className="mb-1 text-xs font-semibold text-[color:var(--tv-tenue)]">Coins</p>
                  <Cifra>{planInhabilitado ? "0" : (user.GymCoins ?? 0)}</Cifra>
                </div>
              </div>
              <p className="mt-3 text-sm leading-snug text-[color:var(--tv-tenue)]">¡Participá del sorteo mensual! Sumá puntos asistiendo y mejorando tu plan.</p>
            </Placa>
          </div>

          {/* Ranking GYMSPACE Coins */}
          <Placa
            titulo="Ranking Gymspace Coins"
            icono={Trophy}
            extra={<ChipTV>Top 10 {user.Tipo_de_plan === "GIMNASIO" ? "gimnasio" : "club"}</ChipTV>}
            className="mb-6"
            cuerpo="px-0 py-0"
            delay={0.25}
          >
            <div className={`${FC} flex gap-3 border-b border-[color:var(--tv-linea)] px-5 py-2 text-xs font-bold uppercase tracking-wider text-[color:var(--tv-tenue)]`}>
              <span className="w-8">Pos</span><span className="flex-1">Alumno</span><span>Coins</span>
            </div>
            <ol>
              {(user.Tipo_de_plan === "GIMNASIO" ? topAlumnosCoins.top10Gimnasio || [] : topAlumnosCoins.top10Clases || []).map((alumno: any, index: number) => {
                const esUsuarioActual = alumno.DNI === contextUser?.dni
                return (
                  <motion.li
                    key={alumno.DNI}
                    initial={{ opacity: 0, x: -16 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.4, delay: 0.3 + index * 0.04, ease: EASE }}
                    className="flex items-center gap-3 px-5 py-2.5"
                    style={{ background: esUsuarioActual ? NARANJA : index % 2 ? "transparent" : "var(--tv-fila)" }}
                    aria-current={esUsuarioActual ? "true" : undefined}
                  >
                    <span className={`${FC} w-8 text-2xl font-extrabold tabular-nums ${esUsuarioActual ? "text-black" : index < 3 ? "text-brand-600 dark:text-brand-400" : "text-[color:var(--tv-tenue)]"}`}>{index + 1}</span>
                    <span className={`min-w-0 flex-1 truncate font-semibold ${esUsuarioActual ? "text-black" : "text-[color:var(--tv-tinta)]"}`}>
                      {alumno.Nombre}{esUsuarioActual && <span className={`${FC} ml-2 text-sm font-extrabold uppercase`}>· Vos</span>}
                    </span>
                    <span className={`${FC} text-2xl font-bold tabular-nums ${esUsuarioActual ? "text-black" : "text-[color:var(--tv-tinta)]"}`}>{alumno.GymCoins}</span>
                  </motion.li>
                )
              })}
            </ol>
          </Placa>

          {/* Historial de pagos */}
          <Placa
            titulo="Historial de pagos"
            icono={Receipt}
            extra={user.Pagos.length > 0 ? <ChipTV>{user.Pagos.length} {user.Pagos.length === 1 ? "pago" : "pagos"}</ChipTV> : undefined}
            className="mb-6"
            cuerpo="px-0 py-0"
            delay={0.3}
          >
            {user.Pagos.length === 0 ? (
              <p className="px-5 py-8 text-center font-semibold text-[color:var(--tv-tenue)]">No hay pagos registrados aún.</p>
            ) : (
              <>
                <div className="max-h-[380px] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {[...user.Pagos]
                    .sort((a, b) => dayjs(b.Fecha_de_Pago, "D/M/YYYY").unix() - dayjs(a.Fecha_de_Pago, "D/M/YYYY").unix())
                    .map((pago, index) => (
                      <motion.div
                        key={index}
                        initial={{ opacity: 0, x: -16 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.35, delay: 0.35 + Math.min(index, 8) * 0.04, ease: EASE }}
                        className="flex items-center gap-4 border-b border-[color:var(--tv-linea)] px-5 py-3"
                        style={{ background: index % 2 ? "transparent" : "var(--tv-fila)" }}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`${FC} truncate text-lg font-bold uppercase leading-tight text-[color:var(--tv-tinta)]`}>{pago.Tipo}</span>
                            <ChipTV tono={pago.Fecha_de_Vencimiento ? "normal" : "naranja"}>{pago.Fecha_de_Vencimiento ? "Completado" : "Pendiente"}</ChipTV>
                          </div>
                          <p className="mt-0.5 truncate text-sm text-[color:var(--tv-tenue)]">
                            {pago.Fecha_de_Pago} · {pago.Metodo_de_Pago}{pago.Responsable ? ` · ${pago.Responsable}` : ""}
                          </p>
                        </div>
                        <span className={`${FC} shrink-0 text-2xl font-bold tabular-nums text-[color:var(--tv-tinta)]`}>
                          ${Number(pago.Monto || 0).toLocaleString("es-AR")}
                        </span>
                      </motion.div>
                    ))}
                </div>
                {user.Pagos.length > 3 && (
                  <p className="flex items-center justify-center gap-1.5 border-t border-[color:var(--tv-linea)] py-2 text-xs font-semibold text-[color:var(--tv-tenue)]">
                    <ChevronDown className="h-4 w-4 motion-safe:animate-pulse" aria-hidden /> Deslizá para ver más
                  </p>
                )}
              </>
            )}
          </Placa>

          {/* Inscripción a clases */}
          {user.Tipo_de_plan === "CLASE" && (
            <Placa titulo="Inscripción a clases" icono={CalendarDays} className="mb-6" cuerpo="px-0 pb-5 pt-0" delay={0.35}>
              {loadingClases ? (
                <div className="flex justify-center py-10">
                  <Loader2 className="h-8 w-8 animate-spin text-brand-500" aria-label="Cargando clases" />
                </div>
              ) : (
                clasesAgrupadas.map(({ dia, clases }) => (
                  <div key={dia} className="pt-5">
                    <div className="mb-3 flex items-stretch px-5">
                      <span className="w-1 rounded-l-md bg-[color:var(--tv-tinta)]" aria-hidden />
                      <h3 className={`${FC} rounded-r-md px-3 py-1 text-xl font-extrabold uppercase text-black`} style={{ background: NARANJA }}>
                        {dia}{dia === diaHoy && <span className="ml-2 text-sm">· Hoy</span>}
                      </h3>
                    </div>

                    {clases.length === 0 ? (
                      <p className="mx-5 rounded-lg px-4 py-5 text-center text-sm font-semibold text-[color:var(--tv-tenue)]" style={{ background: "var(--tv-fila)" }}>
                        {dia === diaHoy ? "Ya pasaron todas las clases del día." : "Sin clases programadas."}
                      </p>
                    ) : (
                      <>
                        <div className="flex snap-x gap-3 overflow-x-auto px-5 pb-3 [scrollbar-color:#3f3f46_transparent] [scrollbar-width:thin]">
                          {clases.map((clase) => {
                            const inscritos = clase.Inscriptos
                              ? clase.Inscriptos.split(",").map(d => d.trim()).filter(Boolean)
                              : []
                            const estaInscripto = inscritos.includes(contextUser!.dni)

                            const ARG_TZ = "America/Argentina/Buenos_Aires"
                            const now = dayjs().tz(ARG_TZ)

                            const fechaClase = clase.ProximaFecha?.trim() || ""
                            const [horaStr, minutoStr] = clase.Hora.split(":")
                            const claseDate = dayjs(fechaClase, ["D/M/YYYY", "DD/MM/YYYY"])
                              .hour(parseInt(horaStr, 10))
                              .minute(parseInt(minutoStr, 10))
                              .tz(ARG_TZ)

                            const minutosParaClase = claseDate.diff(now, "minute")
                            const minutosDesdeClase = now.diff(claseDate, "minute")

                            let estado = ""
                            let puedeActuar = false

                            if (minutosDesdeClase >= 0) {
                              estado = "Clase finalizada"
                            } else if (!estaInscripto && inscritos.length >= Number(clase["Cupo maximo"])) {
                              estado = "Cupo completo"
                            } else if (!estaInscripto && minutosParaClase < 30) {
                              estado = "Inscripción cerrada"
                            } else if (estaInscripto && minutosDesdeClase > 60) {
                              estado = "Desuscripción cerrada"
                            } else {
                              estado = estaInscripto ? "Desuscribirse" : "Inscribirse"
                              puedeActuar = true
                            }

                            const cupoPercentage = (inscritos.length / Number(clase["Cupo maximo"])) * 100
                            const cargando = loadingClaseId === clase.ID

                            return (
                              <article
                                key={clase.ID}
                                className="flex w-[272px] shrink-0 snap-start flex-col overflow-hidden rounded-xl sm:w-[290px]"
                                style={{ background: TV.bloque, boxShadow: estaInscripto ? `inset 0 0 0 2px ${NARANJA}` : "inset 0 0 0 1px var(--tv-linea)" }}
                              >
                                <div className="flex items-start justify-between gap-2 px-4 pb-2 pt-3" style={estaInscripto ? { background: NARANJA } : undefined}>
                                  <h4 className={`${FC} text-xl font-bold uppercase leading-tight ${estaInscripto ? "text-black" : "text-[color:var(--tv-tinta)]"}`}>
                                    {clase["Nombre de clase"]}
                                  </h4>
                                  {estaInscripto && <span className={`${FC} shrink-0 rounded-[5px] bg-black px-2 py-0.5 text-xs font-extrabold uppercase text-brand-500`}>Inscripto</span>}
                                </div>
                                <div className="flex flex-1 flex-col gap-3 px-4 pb-4 pt-3">
                                  <div>
                                    <span className={`${FC} block text-4xl font-extrabold leading-none tabular-nums text-[color:var(--tv-tinta)]`}>
                                      {clase.Hora}<span className="ml-1 text-lg text-[color:var(--tv-tenue)]">hs</span>
                                    </span>
                                    <span className="mt-1 block text-sm font-semibold text-[color:var(--tv-tenue)]">{clase.Dia} {clase.ProximaFecha}</span>
                                  </div>
                                  <div>
                                    <div className="mb-1.5 flex justify-between text-sm">
                                      <span className="font-semibold text-[color:var(--tv-tenue)]">Cupos ocupados</span>
                                      <span className={`${FC} text-lg font-bold tabular-nums text-[color:var(--tv-tinta)]`}>{inscritos.length}/{clase["Cupo maximo"]}</span>
                                    </div>
                                    <Barra valor={cupoPercentage} color={cupoPercentage >= 100 ? ROJO : cupoPercentage >= 80 ? "#f59e0b" : NARANJA} />
                                  </div>
                                  <button
                                    onClick={() => puedeActuar && handleSubscribe(clase.ID, estado === "Desuscribirse")}
                                    disabled={!puedeActuar || cargando}
                                    className={`${FC} mt-auto flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-lg font-extrabold uppercase tracking-wide transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white active:scale-[0.98] ${puedeActuar
                                      ? estado === "Desuscribirse"
                                        ? "bg-red-500 text-white hover:bg-red-600"
                                        : "bg-brand-500 text-black hover:brightness-110"
                                      : "cursor-not-allowed bg-[color:var(--tv-fila)] text-[color:var(--tv-tenue)]"
                                      }`}
                                  >
                                    {cargando ? (
                                      <>
                                        <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
                                        {estado === "Desuscribirse" ? "Desuscribiendo..." : "Inscribiendo..."}
                                      </>
                                    ) : (
                                      estado
                                    )}
                                  </button>
                                </div>
                              </article>
                            )
                          })}
                        </div>
                        {clases.length > 1 && (
                          <p className="flex items-center justify-center gap-1 text-sm font-semibold text-[color:var(--tv-tenue)]">
                            Deslizá para ver más horarios <ChevronRight className="h-4 w-4 animate-pulse" aria-hidden />
                          </p>
                        )}
                      </>
                    )}
                  </div>
                ))
              )}
            </Placa>
          )}
        </Box>
      </div>
    </ThemeProvider>
  )
}