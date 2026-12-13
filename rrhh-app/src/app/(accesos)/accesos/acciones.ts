'use server'

// Planilla de accesos (/accesos): leer y guardar. Cada acción vuelve a mirar el permiso
// (`ve_accesos`, puedeVerAccesos) y usa el cliente de la sesión, así que la RLS de la
// migración 43 decide igual aunque alguien llame la acción a mano.
//
// Guardado con versión: se actualiza "si la fila sigue en la versión que leí". Si Agus y
// Brandon tocan a la misma persona a la vez, el segundo recibe `conflicto` con lo último
// guardado (la pantalla lo carga y avisa) en vez de pisar lo del otro sin saberlo.
import { getSesion } from '@/lib/auth/session'
import { createClient } from '@/lib/supabase/server'
import { puedeVerAccesos } from '@/modules/accesos/acceso'
import { normalizarMarcado, slugDe, limpiarLogin, limpiarNombre, marcadoVacio, type Marcado } from '@/modules/accesos/reglas'
import { adb, aPersona, COLUMNAS_PERSONA, type PersonaAccesos } from '@/modules/accesos/db'

export type ResultadoGuardar =
  | { ok: true; persona: PersonaAccesos }
  | { conflicto: PersonaAccesos }
  | { error: string }

const SIN_PERMISO = 'No tenés permiso para la planilla de accesos.'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- tabla fuera de database.ts (ver modules/accesos/db.ts)
async function cliente(): Promise<{ error: string } | { db: any }> {
  const sesion = await getSesion()
  if (!sesion) return { error: 'Tu sesión venció. Volvé a entrar.' }
  if (!puedeVerAccesos(sesion)) return { error: SIN_PERMISO }
  return { db: adb(await createClient()) }
}

/** Personas activas, en orden. Para recargar al volver a la pestaña. */
export async function leerPersonas(): Promise<{ personas: PersonaAccesos[] } | { error: string }> {
  const c = await cliente()
  if ('error' in c) return { error: c.error }
  const { data, error } = await c.db.from('accesos_personas').select(COLUMNAS_PERSONA).eq('activo', true).order('orden').order('nombre')
  if (error) return { error: 'No se pudo leer la planilla.' }
  return { personas: (data ?? []).map(aPersona) }
}

interface Cambios {
  marcado?: Marcado
  nombre?: string
  login?: string
  usuarios_hoy?: string
  activo?: boolean
}

/** Guarda cambios de UNA persona si sigue en `version`. */
export async function guardarPersona(id: string, version: number, cambios: Cambios): Promise<ResultadoGuardar> {
  const c = await cliente()
  if ('error' in c) return { error: c.error }
  if (typeof id !== 'string' || !Number.isInteger(version)) return { error: 'Datos inválidos.' }

  const fila: Record<string, unknown> = {}
  if (cambios.marcado !== undefined) fila.marcado = normalizarMarcado(cambios.marcado)
  if (cambios.nombre !== undefined) {
    const nombre = limpiarNombre(String(cambios.nombre))
    if (!nombre) return { error: 'El nombre no puede quedar vacío.' }
    fila.nombre = nombre
  }
  if (cambios.login !== undefined) fila.login = limpiarLogin(String(cambios.login))
  if (cambios.usuarios_hoy !== undefined) fila.usuarios_hoy = String(cambios.usuarios_hoy).trim().slice(0, 500)
  if (cambios.activo !== undefined) fila.activo = cambios.activo === true
  if (Object.keys(fila).length === 0) return { error: 'No hay nada para guardar.' }

  const { data, error } = await c.db
    .from('accesos_personas')
    .update(fila)
    .eq('id', id)
    .eq('version', version)
    .select(COLUMNAS_PERSONA)
    .maybeSingle()
  if (error) return { error: 'No se pudo guardar. Probá de nuevo.' }
  if (data) return { ok: true, persona: aPersona(data) }

  // Nada actualizado: o alguien la cambió antes (otra versión) o no existe / no se ve.
  const fresca = await c.db.from('accesos_personas').select(COLUMNAS_PERSONA).eq('id', id).maybeSingle()
  if (fresca.data) return { conflicto: aPersona(fresca.data) }
  return { error: 'Esa persona ya no está en la planilla.' }
}

/** Suma una persona al final de la lista, como "A medida" y sin nada marcado. */
export async function agregarPersona(nombre: string, login: string): Promise<{ ok: true; persona: PersonaAccesos } | { error: string }> {
  const c = await cliente()
  if ('error' in c) return { error: c.error }
  const limpio = limpiarNombre(String(nombre ?? ''))
  if (!limpio) return { error: 'Escribí el nombre.' }

  // Los slugs de todas (también las quitadas: el slug es único en la tabla).
  const { data: todas, error: e1 } = await c.db.from('accesos_personas').select('slug, orden')
  if (e1) return { error: 'No se pudo leer la planilla.' }
  const filas = (todas ?? []) as { slug: string; orden: number }[]
  const orden = filas.reduce((max, f) => Math.max(max, f.orden ?? 0), 0) + 10

  const { data, error } = await c.db
    .from('accesos_personas')
    .insert({ slug: slugDe(limpio, filas.map((f) => f.slug)), nombre: limpio, login: limpiarLogin(String(login ?? '')), orden, marcado: marcadoVacio() })
    .select(COLUMNAS_PERSONA)
    .single()
  if (error || !data) return { error: error?.code === '23505' ? 'Justo se agregó otra persona igual. Probá de nuevo.' : 'No se pudo agregar.' }
  return { ok: true, persona: aPersona(data) }
}
