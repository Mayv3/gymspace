import { initAuthCreds, BufferJSON } from '@whiskeysockets/baileys'
import supabase from '../db/supabase.js'

const TABLE = 'whatsapp_session'
const LOTE_LECTURA = 50

async function read(id) {
  const { data } = await supabase
    .from(TABLE)
    .select('data')
    .eq('id', id)
    .maybeSingle()

  if (!data?.data?.value) return null
  try {
    return JSON.parse(data.data.value, BufferJSON.reviver)
  } catch {
    return null
  }
}

async function write(id, value) {
  const serialized = JSON.stringify(value, BufferJSON.replacer)
  await supabase
    .from(TABLE)
    .upsert({ id, data: { value: serialized }, updated_at: new Date().toISOString() })
}

async function migrateKeysBlob() {
  const { data } = await supabase
    .from(TABLE)
    .select('data')
    .eq('id', 'keys')
    .maybeSingle()

  if (!data?.data?.value) return

  let blob
  try {
    blob = JSON.parse(data.data.value, BufferJSON.reviver)
  } catch {
    return
  }

  const toUpsert = []
  for (const [type, typeData] of Object.entries(blob)) {
    if (!typeData || typeof typeData !== 'object') continue
    for (const [id, val] of Object.entries(typeData)) {
      if (val == null) continue
      toUpsert.push({
        id: `keys:${type}:${id}`,
        data: { value: JSON.stringify(val, BufferJSON.replacer) },
        updated_at: new Date().toISOString()
      })
    }
  }

  if (toUpsert.length) await supabase.from(TABLE).upsert(toUpsert)
  await supabase.from(TABLE).delete().eq('id', 'keys')
}

// Cada vinculación nueva usa su propio prefijo de filas, así la sesión anterior queda guardada
// tal cual (no se borra nada). La sesión original usa el prefijo vacío.
const FILA_SESION_ACTIVA = 'sesion-activa'

export async function obtenerPrefijoSesion() {
  const { data } = await supabase
    .from(TABLE)
    .select('data')
    .eq('id', FILA_SESION_ACTIVA)
    .maybeSingle()
  return data?.data?.prefijo ?? ''
}

export async function crearPrefijoSesionNuevo() {
  const prefijo = `s${Date.now()}:`
  const { error } = await supabase
    .from(TABLE)
    .upsert({ id: FILA_SESION_ACTIVA, data: { prefijo }, updated_at: new Date().toISOString() })
  if (error) throw new Error(`No se pudo crear la sesión nueva: ${error.message}`)
  return prefijo
}

export async function useSupabaseAuthState() {
  const prefijo = await obtenerPrefijoSesion()
  if (prefijo === '') await migrateKeysBlob()

  const creds = (await read(`${prefijo}creds`)) ?? initAuthCreds()

  return {
    state: {
      creds,
      keys: {
        get: async (type, ids) => {
          const rowIds = ids.map(id => `${prefijo}keys:${type}:${id}`)

          // De a tandas para que la URL del GET no quede gigante
          const filas = []
          for (let i = 0; i < rowIds.length; i += LOTE_LECTURA) {
            const { data, error } = await supabase
              .from(TABLE)
              .select('id, data')
              .in('id', rowIds.slice(i, i + LOTE_LECTURA))
            // Si falla no se devuelve "vacío": Baileys creería que no hay sesión y pisaría las claves buenas
            if (error) throw new Error(`No se pudieron leer las claves de WhatsApp (${type}): ${error.message}`)
            filas.push(...(data ?? []))
          }

          const result = {}
          for (const row of filas) {
            const keyId = row.id.slice(`${prefijo}keys:${type}:`.length)
            try {
              result[keyId] = JSON.parse(row.data.value, BufferJSON.reviver)
            } catch {
              // skip malformed
            }
          }
          return result
        },
        set: async (data) => {
          const toUpsert = []
          const toDelete = []

          for (const [type, typeData] of Object.entries(data)) {
            for (const [id, val] of Object.entries(typeData)) {
              const rowId = `${prefijo}keys:${type}:${id}`
              if (val != null) {
                toUpsert.push({
                  id: rowId,
                  data: { value: JSON.stringify(val, BufferJSON.replacer) },
                  updated_at: new Date().toISOString()
                })
              } else {
                toDelete.push(rowId)
              }
            }
          }

          const ops = []
          if (toUpsert.length) ops.push(supabase.from(TABLE).upsert(toUpsert))
          if (toDelete.length) ops.push(supabase.from(TABLE).delete().in('id', toDelete))
          const resultados = await Promise.all(ops)
          const fallo = resultados.find(r => r.error)
          if (fallo) throw new Error(`No se pudieron guardar las claves de WhatsApp: ${fallo.error.message}`)
        }
      }
    },
    saveCreds: () => write(`${prefijo}creds`, creds)
  }
}
