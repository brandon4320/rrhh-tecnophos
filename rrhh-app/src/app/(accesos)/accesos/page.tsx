import { redirect } from 'next/navigation'
import { getSesion } from '@/lib/auth/session'
import { createClient } from '@/lib/supabase/server'
import { leer } from '@/lib/errores'
import { destinoAccesos } from '@/modules/accesos/acceso'
import { adb, aPersona, COLUMNAS_PERSONA } from '@/modules/accesos/db'
import AccesosClient from './AccesosClient'

export const dynamic = 'force-dynamic'

/**
 * Planilla de accesos de la intranet: Brandon y Agus anotan a qué sistemas y funciones va a
 * entrar cada persona. Es una planilla: NO cambia el permiso real de nadie en ningún sistema.
 * Permiso: perfiles.ve_accesos (RLS de la migración 43). El guard de acá espeja la policy.
 */
export default async function AccesosPage() {
  const sesion = await getSesion()
  const destino = destinoAccesos(sesion)
  if (destino === 'login') redirect('/login?next=/accesos')
  if (destino === 'inicio') redirect('/dashboard')
  if (destino === 'hub') redirect('/')
  if (destino === 'sin-permiso') {
    return (
      <div className="px-4 pt-2 pb-28 md:px-7 md:pt-5">
        <h1 className="text-2xl leading-tight font-medium tracking-[-0.025em]">Accesos</h1>
        <div className="mt-4 rounded-2xl border border-border bg-card px-5 py-8 text-center text-sm text-muted-foreground shadow-tarjeta">
          Tu usuario todavía no tiene permiso para la planilla. Pedíselo a Brandon.
        </div>
      </div>
    )
  }

  const supabase = adb(await createClient())
  const filas = leer<Record<string, unknown>[]>(
    await supabase.from('accesos_personas').select(COLUMNAS_PERSONA).eq('activo', true).order('orden').order('nombre')
  )
  return <AccesosClient inicial={(filas ?? []).map(aPersona)} />
}
