import { getAlumnosFromSheet, getPlanesFromSheet } from './googleSheets.js'
import dayjs from 'dayjs'
import customParseFormat from 'dayjs/plugin/customParseFormat.js'
import dotenv from 'dotenv'
import fetch from 'node-fetch'
import { makeWASocket, DisconnectReason, makeCacheableSignalKeyStore, fetchLatestBaileysVersion, fetchLatestWaWebVersion, Browsers } from '@whiskeysockets/baileys'
import { Boom } from '@hapi/boom'
import P from 'pino'
import qrcode from 'qrcode-terminal'
import QRCode from 'qrcode'
import { useSupabaseAuthState, crearPrefijoSesionNuevo } from './whatsappSupabaseAuth.js'
import supabase from '../db/supabase.js'

/* =========================================================
    CONFIGURACIÓN GLOBAL
   ========================================================= */


/* ========================================================= */

dayjs.extend(customParseFormat)
dotenv.config()

const MI_NUMERO = '5493513274314@s.whatsapp.net'
const logger = P({ level: 'silent' })

// Números a los que NO se les envía recordatorio por WhatsApp.
// Acepta cualquier formato (con/sin 0, 549, espacios o guiones): se compara solo por dígitos.
const NUMEROS_EXCLUIDOS = [
  '3516818073',
]

// Deja solo los dígitos y quita prefijos 0 / 54 / 9 para comparar de forma uniforme
const normalizarNumero = (tel) =>
  String(tel || '')
    .replace(/[^0-9]/g, '')
    .replace(/^0/, '')
    .replace(/^54/, '')
    .replace(/^9/, '')

const EXCLUIDOS_SET = new Set(NUMEROS_EXCLUIDOS.map(normalizarNumero))

const estaExcluido = (tel) => EXCLUIDOS_SET.has(normalizarNumero(tel))

const _origLog = console.log
console.log = (...args) => {
  if (typeof args[0] === 'string' && args[0].includes('Closing session')) return
  _origLog(...args)
}

let sock = null
let mensajeInicioEnviado = false
let connectedAt = null
let reintentos = 0
let reconexionPendiente = null
let alertaConflictoEnviada = false

// Estado que ve el panel de conexión del frontend
// iniciando: todavía no se llamó a iniciarWhatsapp | conectando | esperando_qr | conectado
// desvinculado: se cerró la sesión desde el celular, hay que vincular de nuevo
let estado = 'iniciando'
let qrActual = null
let qrGeneradoEn = null
let ultimoMotivo = null

export function estadoWhatsapp() {
  return {
    estado,
    qr: estado === 'esperando_qr' ? qrActual : null,
    qrGeneradoEn: estado === 'esperando_qr' ? qrGeneradoEn : null,
    numero: estado === 'conectado' ? (sock?.user?.id?.split(':')[0]?.split('@')[0] ?? null) : null,
    nombre: estado === 'conectado' ? (sock?.user?.name ?? null) : null,
    conectadoDesde: connectedAt ? new Date(connectedAt).toISOString() : null,
    ultimoMotivo
  }
}

// Vincula un celular nuevo. Si la sesión actual sigue sirviendo no hace nada; si fue cerrada,
// arranca una sesión nueva en filas aparte (la vieja queda guardada en Supabase).
export async function vincularWhatsapp() {
  if (estado === 'conectado') return estadoWhatsapp()
  if (estado === 'esperando_qr' && qrActual) return estadoWhatsapp()
  // Ya hay un intento de conexión en curso: no se lo corta
  if (estado === 'conectando' && sock && !reconexionPendiente) return estadoWhatsapp()

  if (estado === 'desvinculado') {
    await crearPrefijoSesionNuevo()
    console.log('🆕 Sesión de WhatsApp nueva para vincular desde el panel')
  }

  if (reconexionPendiente) {
    clearTimeout(reconexionPendiente)
    reconexionPendiente = null
  }
  reintentos = 0
  estado = 'conectando'
  await iniciarWhatsapp()
  return estadoWhatsapp()
}

const NOMBRES_DESCONEXION = Object.fromEntries(
  Object.entries(DisconnectReason).filter(([, v]) => typeof v === 'number').map(([k, v]) => [v, k])
)

// Espera creciente entre reintentos: 3s, 6s, 12s, 24s, 48s, tope 60s
const esperaReintento = () => Math.min(3000 * 2 ** reintentos, 60000)

function programarReconexion(ms) {
  if (reconexionPendiente) return
  reintentos++
  console.log(`🔄 WhatsApp reconectando en ${Math.round(ms / 1000)}s (intento ${reintentos})`)
  reconexionPendiente = setTimeout(() => {
    reconexionPendiente = null
    iniciarWhatsapp().catch(err => {
      console.error('❌ Error reiniciando WhatsApp:', err.message)
      programarReconexion(esperaReintento())
    })
  }, ms)
}

// Cierra el socket anterior para no acumular conexiones ni listeners en cada reintento
function cerrarSocketAnterior() {
  if (!sock) return
  try {
    sock.ev.removeAllListeners()
    sock.end(undefined)
  } catch { }
  sock = null
}

// Versión de WhatsApp Web a anunciar. La de fetchLatestBaileysVersion puede quedar vieja
// y WhatsApp la rechaza con 405 (Connection Failure); se toma la actual de web.whatsapp.com.
let ultimaVersionLogueada = null
async function obtenerVersionWhatsapp() {
  let resultado = await fetchLatestWaWebVersion().catch(() => null)
  let origen = 'web.whatsapp.com'
  if (!resultado?.isLatest) {
    resultado = await fetchLatestBaileysVersion()
    origen = 'baileys (respaldo)'
  }
  const texto = resultado.version.join('.')
  if (texto !== ultimaVersionLogueada) {
    ultimaVersionLogueada = texto
    console.log(`📱 Versión de WhatsApp Web: ${texto} (${origen})`)
  }
  return resultado.version
}

/* ================= INICIAR ================= */

export async function iniciarWhatsapp() {
  const { state, saveCreds } = await useSupabaseAuthState()
  const version = await obtenerVersionWhatsapp()

  cerrarSocketAnterior()

  const socketActual = makeWASocket({
    version,
    browser: Browsers.ubuntu('Chrome'),
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(state.keys, logger)
    },
    logger,
    connectTimeoutMs: 60000,
    retryRequestDelayMs: 2000
  })
  sock = socketActual

  socketActual.ev.on('creds.update', saveCreds)

  socketActual.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    // Eventos de un socket viejo que ya fue reemplazado: se ignoran
    if (socketActual !== sock) return

    if (qr) {
      console.log('📲 Escaneá el QR con tu celular (también está en el panel de Difusión):')
      qrcode.generate(qr, { small: true })
      try {
        qrActual = await QRCode.toDataURL(qr, { margin: 1, width: 320 })
        qrGeneradoEn = new Date().toISOString()
        estado = 'esperando_qr'
      } catch (err) {
        console.error('⚠️ No se pudo generar la imagen del QR:', err.message)
      }
    }

    if (connection === 'connecting' && estado !== 'esperando_qr') estado = 'conectando'

    if (connection === 'open') {
      estado = 'conectado'
      qrActual = null
      ultimoMotivo = null
      connectedAt = Date.now()
      reintentos = 0
      alertaConflictoEnviada = false
      console.log('✅ WhatsApp conectado')
      if (!mensajeInicioEnviado) {
        mensajeInicioEnviado = true
        await new Promise(r => setTimeout(r, 3000))
        await enviarMensajeDeInicio()
      }
    }

    if (connection === 'close') {
      const statusCode = (lastDisconnect?.error instanceof Boom)
        ? lastDisconnect.error.output.statusCode
        : null
      const motivo = NOMBRES_DESCONEXION[statusCode] ?? 'desconocido'
      const detalle = lastDisconnect?.error?.message ?? 'sin detalle'
      const segundosConectado = connectedAt ? Math.round((Date.now() - connectedAt) / 1000) : 0
      connectedAt = null
      ultimoMotivo = motivo
      qrActual = null
      estado = 'conectando'

      console.log(`⚠️ WhatsApp desconectado — código ${statusCode ?? '-'} (${motivo}): ${detalle}${segundosConectado ? ` | estuvo conectado ${segundosConectado}s` : ''}`)

      if (statusCode === DisconnectReason.loggedOut) {
        cerrarSocketAnterior()
        estado = 'desvinculado'
        console.log('🚪 Sesión cerrada — vinculá de nuevo desde el panel de Difusión')
        await alertarDesconexion('Sesión cerrada (logged out). Entrá al panel de Difusión y tocá "Vincular WhatsApp" para escanear el QR de nuevo.')
        return
      }

      if (statusCode === DisconnectReason.connectionReplaced) {
        // Otra conexión con la misma sesión (backend local, o el servidor viejo durante un deploy).
        // Se espera 1 minuto antes de reintentar para no pelearse cada pocos segundos.
        console.log('🚫 Otra conexión está usando esta sesión de WhatsApp (¿backend local corriendo?)')
        if (!alertaConflictoEnviada) {
          alertaConflictoEnviada = true
          await alertarDesconexion('Otra conexión está usando la misma sesión de WhatsApp (connectionReplaced). Revisá que no haya un backend local corriendo.')
        }
        programarReconexion(60000)
        return
      }

      // restartRequired es normal después de escanear el QR: se reconecta enseguida
      programarReconexion(statusCode === DisconnectReason.restartRequired ? 1000 : esperaReintento())
    }
  })
}

/* ================= MENSAJES ================= */

async function enviarMensajeDeInicio() {
  try {
    await sock.sendMessage(MI_NUMERO, { text: `✅ Sesión de WhatsApp abierta correctamente` })
    console.log('📡 Mensaje de inicio enviado')
  } catch (err) {
    console.log('⚠️ No se pudo enviar mensaje de inicio:', err.message)
  }
}

async function enviarMensaje(alumno) {
  const numero = alumno.Telefono.replace(/^0/, '').replace(/[^0-9]/g, '')
  const jid = `549${numero}@s.whatsapp.net`
  const mensaje = `Hola ${alumno.Nombre}, desde Gymspace te informamos que tu plan de ${alumno.Plan} vence el ${alumno.Fecha_vencimiento}. ¡Renoválo para seguir entrenando duro! 💪❤️`

  try {
    await sock.sendMessage(jid, { text: mensaje })

    await supabase.from('whatsapp_mensajes').insert({
      nombre: alumno.Nombre,
      telefono: `549${numero}`,
      plan: alumno.Plan,
      vencimiento: alumno.Fecha_vencimiento,
      mensaje
    })

    console.log(`📤 Enviado a ${alumno.Nombre}`)
  } catch (err) {
    console.error(`❌ Error al enviar a ${alumno.Nombre}:`, err.message)
    await alertarError(`No se pudo enviar mensaje a ${alumno.Nombre} (${alumno.Telefono}): ${err.message}`)
  }
}

/* ================= RECORDATORIOS ================= */

async function procesarRecordatorios(enviar) {
  if (!sock) throw new Error('WhatsApp no está conectado')

  console.log(`\n📅 Buscando alumnos por vencer en 4 días... [${enviar ? 'ENVÍO REAL' : 'SIMULACIÓN'}]\n`)

  const alumnos = await getAlumnosFromSheet()

  const porVencer = alumnos.filter(a => {
    const fecha = String(a.Fecha_vencimiento).trim()
    const vencimiento = dayjs(fecha, 'D/M/YYYY').startOf('day')
    const hoyNormalizado = dayjs().startOf('day')
    const venceEn4Dias = vencimiento.diff(hoyNormalizado, 'day') === 4

    if (venceEn4Dias && estaExcluido(a.Telefono)) {
      console.log(`⛔ Excluido (lista negra): ${a.Nombre} | 📞 ${a.Telefono}`)
      return false
    }

    return venceEn4Dias
  })

  console.log('📋 MENSAJES A PROCESAR')
  console.log('--------------------------------------------')
  if (porVencer.length === 0) {
    console.log('🚫 Nadie cumple la condición hoy')
  } else {
    porVencer.forEach((a, i) => {
      const numero = a.Telefono.replace(/^0/, '').replace(/[^0-9]/g, '')
      console.log(`${i + 1}. ${a.Nombre} | 📞 549${numero} | 📅 ${a.Fecha_vencimiento} | 🧾 ${a.Plan}`)
    })
  }
  console.log('--------------------------------------------')
  console.log(`📊 Total: ${porVencer.length}\n`)

  const lista = porVencer.map(a => ({
    nombre: a.Nombre,
    telefono: `549${a.Telefono.replace(/^0/, '').replace(/[^0-9]/g, '')}`,
    vencimiento: a.Fecha_vencimiento,
    plan: a.Plan
  }))

  if (enviar) {
    for (const alumno of porVencer) {
      await enviarMensaje(alumno)
    }
    await supabase
      .from('whatsapp_session')
      .upsert({ id: 'ultima-ejecucion', data: { fecha: dayjs().format('DD-MM-YYYY') }, updated_at: new Date().toISOString() })
    console.log('🚀 Mensajes enviados')
  } else {
    if (porVencer.length > 0) {
      const resumen = lista.map((a, i) => `${i + 1}. ${a.nombre} — ${a.plan} — vence ${a.vencimiento}`).join('\n')
      await sock.sendMessage(MI_NUMERO, { text: `🧪 Simulación — se enviaría a ${lista.length} alumno(s):\n\n${resumen}` })
    }
    console.log('🧪 Simulación terminada')
  }

  console.log('✅ Proceso finalizado')
  return { status: 'ok', total: porVencer.length, modo: enviar ? 'real' : 'simulacion', lista }
}

export async function simularRecordatorios() {
  return procesarRecordatorios(false)
}

export async function triggerRecordatorios() {
  const hoy = dayjs().format('DD-MM-YYYY')
  const { data: ultimaRow } = await supabase
    .from('whatsapp_session')
    .select('data')
    .eq('id', 'ultima-ejecucion')
    .maybeSingle()

  if (ultimaRow?.data?.fecha === hoy) {
    return { status: 'already_run', message: 'Ya se ejecutó hoy' }
  }

  return procesarRecordatorios(true)
}

/* ================= DIFUSIÓN POR PLAN ================= */

const normPlan = (s = '') =>
  String(s)
    .normalize('NFD').replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

const aplicarPlantilla = (tpl = '', alumno = {}) =>
  tpl.replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, (_, k) => String(alumno[k] ?? '').trim())

const esperar = (ms) => new Promise(r => setTimeout(r, ms))

// Alumnos activos (vencimiento desde el 1° del mes pasado) de los planes elegidos,
// sin excluidos, sin teléfonos inválidos y sin teléfonos repetidos.
export function calcularDestinatariosDifusion(alumnos, planes, { deduplicar = true } = {}) {
  const planesSet = new Set(planes.map(normPlan))
  const corte = dayjs().startOf('month').subtract(1, 'month')
  const vistos = new Set()
  const destinatarios = []

  for (const a of alumnos || []) {
    if (!planesSet.has(normPlan(a.Plan))) continue

    const venc = dayjs(String(a.Fecha_vencimiento).trim(), 'D/M/YYYY')
    if (!venc.isValid() || venc.isBefore(corte, 'day')) continue

    const numero = normalizarNumero(a.Telefono)
    if (numero.length !== 10 || estaExcluido(a.Telefono) || (deduplicar && vistos.has(numero))) continue

    vistos.add(numero)
    destinatarios.push({ alumno: a, jid: `549${numero}@s.whatsapp.net`, telefono: `549${numero}` })
  }

  return destinatarios
}

let difusionEnCurso = false

// sinDeduplicar es solo para pruebas de carga (varios alumnos con el mismo teléfono); la pantalla no lo usa.
export async function difusionWhatsapp({ planes, mensaje, dryRun = false, sinDeduplicar = false }) {
  const [alumnos, planesSheet] = await Promise.all([getAlumnosFromSheet(), getPlanesFromSheet()])
  const destinatarios = calcularDestinatariosDifusion(alumnos, planes, { deduplicar: !sinDeduplicar })

  // {{Precio}}: valor actual del plan en la hoja de planes (solo Gimnasio/Clase, no productos homónimos)
  const precios = new Map()
  for (const p of planesSheet) {
    const precio = Number(p.Precio)
    if ((p.Tipo === 'GIMNASIO' || p.Tipo === 'CLASE') && precio > 0 && !precios.has(normPlan(p['Plan o Producto']))) {
      precios.set(normPlan(p['Plan o Producto']), `$${precio.toLocaleString('es-AR')}`)
    }
  }
  for (const d of destinatarios) {
    d.alumno = { ...d.alumno, Precio: precios.get(normPlan(d.alumno.Plan)) ?? '' }
  }

  if (/\{\{\s*Precio\s*\}\}/.test(mensaje)) {
    const sinPrecio = [...new Set(destinatarios.filter(d => !d.alumno.Precio).map(d => d.alumno.Plan.trim()))]
    if (sinPrecio.length > 0) {
      throw new Error(`Estos planes no tienen precio cargado: ${sinPrecio.join(', ')}`)
    }
  }

  const lista = destinatarios.map(d => ({ nombre: d.alumno.Nombre, plan: d.alumno.Plan }))
  const ejemplo = destinatarios[0] ? aplicarPlantilla(mensaje, destinatarios[0].alumno) : null

  if (dryRun) return { status: 'ok', modo: 'simulacion', total: lista.length, lista, ejemplo }

  if (!sock) throw new Error('WhatsApp no está conectado')
  if (difusionEnCurso) throw new Error('Ya hay una difusión en curso')
  if (destinatarios.length === 0) throw new Error('No hay alumnos activos para esos planes')

  difusionEnCurso = true
  enviarDifusion(destinatarios, mensaje).finally(() => { difusionEnCurso = false })

  return { status: 'ok', modo: 'real', total: lista.length, lista, ejemplo }
}

async function enviarDifusion(destinatarios, mensaje) {
  console.log(`📢 Difusión iniciada: ${destinatarios.length} destinatarios`)
  const fallidos = []

  for (const { alumno, jid, telefono } of destinatarios) {
    const texto = aplicarPlantilla(mensaje, alumno)
    try {
      await sock.sendMessage(jid, { text: texto })
      await supabase.from('whatsapp_mensajes').insert({
        nombre: alumno.Nombre,
        telefono,
        plan: alumno.Plan,
        vencimiento: alumno.Fecha_vencimiento,
        mensaje: texto
      })
      console.log(`📤 Difusión → ${alumno.Nombre}`)
    } catch (err) {
      console.error(`❌ Difusión falló para ${alumno.Nombre}:`, err.message)
      fallidos.push(`${alumno.Nombre} (${alumno.Telefono}): ${err.message}`)
    }
    // Pausa aleatoria de 5 a 10 s entre mensajes para no parecer spam
    await esperar(5000 + Math.random() * 5000)
  }

  console.log(`📢 Difusión finalizada: ${destinatarios.length - fallidos.length} ok, ${fallidos.length} con error`)
  if (fallidos.length > 0) {
    await alertarError(`Difusión: fallaron ${fallidos.length} envío(s):<br>${fallidos.join('<br>')}`)
  }
}

/* ================= AVISO "ME PASÓ ALGO" ================= */

// Botón del panel: le avisa a Nico por WhatsApp. Si WhatsApp no está conectado
// (o falla el envío), el aviso sale por email para que no se pierda.
export async function avisarANico({ detalle = '', origen = '' } = {}) {
  const texto = [
    '🆘 Hola Nico, me pasó algo en Gymspace',
    origen ? `Desde: ${origen}` : null,
    detalle.trim() ? `\n${detalle.trim()}` : null,
    `\n${dayjs().format('DD/MM/YYYY HH:mm')}`
  ].filter(Boolean).join('\n')

  if (sock && estado === 'conectado') {
    try {
      // Si WhatsApp se traba (por ejemplo, leyendo claves de Supabase), no se deja esperando al que avisa
      let tope
      await Promise.race([
        sock.sendMessage(MI_NUMERO, { text: texto }),
        new Promise((_, reject) => { tope = setTimeout(() => reject(new Error('tardó más de 15s')), 15000) })
      ]).finally(() => clearTimeout(tope))
      console.log('🆘 Aviso "me pasó algo" enviado por WhatsApp')
      return { via: 'whatsapp' }
    } catch (err) {
      console.error('⚠️ No se pudo enviar el aviso por WhatsApp:', err.message)
    }
  }

  const escapar = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  await enviarMailAlerta('🆘 Me pasó algo — Gymspace', `<p>${escapar(texto).replace(/\n/g, '<br>')}</p>`)
  console.log('🆘 Aviso "me pasó algo" enviado por email (WhatsApp no disponible)')
  return { via: 'email' }
}

/* ================= ALERTA EMAIL ================= */

export async function simularError() {
  await alertarError('Error de prueba — mensaje simulado para testear las alertas')
}

async function enviarMailAlerta(subject, htmlContent) {
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'api-key': process.env.BREVO_API_KEY
    },
    body: JSON.stringify({
      sender: { email: process.env.FROM_EMAIL, name: 'Gymspace' },
      to: [{ email: 'nicopereyra855@gmail.com' }],
      subject,
      htmlContent
    })
  })

  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`Brevo ${res.status}: ${errText}`)
  }
}

async function alertarError(motivo) {
  try {
    await enviarMailAlerta(
      '❌ Error al enviar mensaje de WhatsApp — Gymspace',
      `<p>Hubo un error al enviar un mensaje de WhatsApp.</p><p><strong>Detalle:</strong> ${motivo}</p>`
    )
    console.log('📧 Alerta de error enviada por email')
  } catch (err) {
    console.log('⚠️ No se pudo enviar alerta de error:', err.message)
  }
}

async function alertarDesconexion(motivo) {
  try {
    await enviarMailAlerta(
      '⚠️ WhatsApp Gymspace desconectado',
      `<p>El servicio de WhatsApp de Gymspace se desconectó.</p><p><strong>Motivo:</strong> ${motivo}</p><p>Revisá el servidor y volvé a escanear el QR si es necesario.</p>`
    )
    console.log('📧 Alerta de desconexión enviada por email')
  } catch (err) {
    console.log('⚠️ No se pudo enviar alerta por email:', err.message)
  }
}
