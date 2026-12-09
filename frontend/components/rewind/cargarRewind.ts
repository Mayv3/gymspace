// Un solo pedido por alumno y año: el banner y las historias comparten la misma respuesta
// en vez de pedirla cada uno. Si falla, se borra para que el próximo intento vuelva a pedir.
import axios from "axios"
import type { Rewind, RewindTop } from "@/lib/rewind"

const pedidos = new Map<string, Promise<Rewind>>()

// El backend deja el rewind en la cache del navegador 10 minutos. Si cambia lo que devuelve
// (por ejemplo, se suma el top del año), se sube este número y el navegador lo vuelve a pedir.
const VERSION = 2

export function cargarRewind(dni: string, anio = new Date().getFullYear()): Promise<Rewind> {
  const clave = `${dni}|${anio}`
  let p = pedidos.get(clave)
  if (!p) {
    p = axios
      .get<Rewind>(`${process.env.NEXT_PUBLIC_BACKEND_URL}/api/rewind/${encodeURIComponent(dni)}`, { params: { anio, v: VERSION } })
      .then(res => res.data)
    p.catch(() => pedidos.delete(clave))
    pedidos.set(clave, p)
  }
  return p
}

// DNIs de los alumnos que tienen rewind en el año (al menos una sesión). Un solo pedido compartido.
const disponibles = new Map<number, Promise<Set<string>>>()

export function cargarRewindsDisponibles(anio = new Date().getFullYear()): Promise<Set<string>> {
  let p = disponibles.get(anio)
  if (!p) {
    p = axios
      .get<{ anio: number; dnis: string[] }>(`${process.env.NEXT_PUBLIC_BACKEND_URL}/api/rewind/disponibles`, { params: { anio } })
      .then(res => new Set(res.data.dnis.map(String)))
    p.catch(() => disponibles.delete(anio))
    disponibles.set(anio, p)
  }
  return p
}

// Top del año (gimnasio, clases y mixto). Un pedido compartido por año.
const tops = new Map<number, Promise<RewindTop>>()

export function cargarRewindTop(anio = new Date().getFullYear()): Promise<RewindTop> {
  let p = tops.get(anio)
  if (!p) {
    p = axios
      .get<RewindTop>(`${process.env.NEXT_PUBLIC_BACKEND_URL}/api/rewind/top`, { params: { anio } })
      .then(res => res.data)
    p.catch(() => tops.delete(anio))
    tops.set(anio, p)
  }
  return p
}
