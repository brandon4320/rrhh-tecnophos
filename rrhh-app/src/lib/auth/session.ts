// ============================================================
// Sesión del lado del servidor. Punto único para obtener el usuario
// actual + su perfil/rol, y para exigir auth/rol/módulo en páginas y actions.
// ============================================================
import { cache } from 'react'
import { redirect } from 'next/navigation'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { SUPABASE_JWKS } from '@/lib/supabase/jwks'
import { type Rol, tieneRol } from './roles'
import { puedeAccederModulo, type ModuloKey } from '@/config/modules'

export interface Sesion {
  userId: string
  email: string | null
  nombre: string | null
  rol: Rol
  empresaAcceso: string | null
  /**
   * Abre TODOS los recibos de sueldo, también los RESERVADOS (perfiles.ve_recibos:
   * Brandon y Mariano; migraciones 45-47). La lista y la pantalla Firmas son de todo RRHH.
   */
  veRecibos: boolean
  /**
   * Empresas cuyos recibos NO reservados abre esta persona (perfiles.recibos_empresas,
   * migración 47; vacío = ninguna). Solo espeja la regla en la UI: quien decide es
   * app_paths_bloqueados() en el server.
   */
  recibosEmpresas: string[]
  /** Puede ver Pestcontrol (perfiles.ve_pestcontrol; la RLS de la migración 37 lo exige). */
  vePestcontrol: boolean
  /** Puede usar la planilla de accesos (perfiles.ve_accesos; la RLS de la migración 43 lo exige). */
  veAccesos: boolean
  /**
   * Depósitos de agroquímicos (empresa_id de las sedes de Tecnophos) que esta persona ve y
   * opera (perfiles.agro_empresas, migración 49; vacío = ninguno). Espeja la RLS en la UI.
   */
  agroEmpresas: string[]
}

/** Sesión actual (o null). Cacheada por request para no repetir queries. */
export const getSesion = cache(async (): Promise<Sesion | null> => {
  const supabase = await createClient()
  // getClaims() verifica la FIRMA del JWT. Con la clave pública fija
  // (lib/supabase/jwks.ts) la verificación es local, sin round-trip a Auth.
  // Nunca confía en la cookie sin verificar.
  const { data } = await supabase.auth.getClaims(undefined, { jwks: SUPABASE_JWKS })
  const claims = data?.claims
  if (!claims) return null

  const { data: perfil } = await supabase
    .from('perfiles')
    // `*` y no la lista de columnas: si un permiso nuevo (ve_pestcontrol) llega a producción
    // antes que su migración, una columna inexistente dejaría a TODOS sin sesión.
    .select('*')
    .eq('id', claims.sub)
    .single()

  // Sin perfil no hay rol confiable: tratarlo como no autenticado (antes caía
  // en rol 'usuario' por defecto, que es un rol RRHH con escritura).
  if (!perfil) return null

  return {
    userId: claims.sub,
    email: (claims.email as string | undefined) ?? null,
    nombre: perfil.nombre ?? null,
    rol: perfil.rol as Rol,
    empresaAcceso: perfil.empresa_acceso ?? null,
    veRecibos: perfil.ve_recibos === true,
    recibosEmpresas: Array.isArray((perfil as { recibos_empresas?: unknown }).recibos_empresas)
      ? ((perfil as { recibos_empresas: string[] }).recibos_empresas)
      : [],
    vePestcontrol: (perfil as { ve_pestcontrol?: boolean }).ve_pestcontrol === true,
    veAccesos: (perfil as { ve_accesos?: boolean }).ve_accesos === true,
    agroEmpresas: Array.isArray(perfil.agro_empresas)
      ? (perfil.agro_empresas as string[])
      : [],
  }
})

/** Exige sesión; si no hay, redirige a /login. */
export async function requireSesion(): Promise<Sesion> {
  const s = await getSesion()
  if (!s) redirect('/login')
  return s
}

/** Exige uno de los roles dados; si no, manda al inicio. */
export async function requireRol(permitidos: readonly Rol[]): Promise<Sesion> {
  const s = await requireSesion()
  if (!tieneRol(s.rol, permitidos)) redirect('/')
  return s
}

/** Exige acceso a un módulo; si no, manda al inicio. */
export async function requireModulo(modulo: ModuloKey): Promise<Sesion> {
  const s = await requireSesion()
  if (!puedeAccederModulo(s.rol, modulo)) redirect('/')
  return s
}

/**
 * Variante para route handlers (JSON): en vez de redirigir devuelve la
 * respuesta de error lista para retornar. Uso:
 *   const s = await sesionApi(LEGAJO_ESCRITURA, 'No tenés permisos…')
 *   if ('error' in s) return s.error
 *   const { supabase, sesion } = s
 * El `supabase` es el cliente de sesión: la RLS sigue decidiendo.
 */
export async function sesionApi(
  permitidos: readonly Rol[],
  mensajeSinPermiso = 'No tenés permisos para esta acción.'
): Promise<{ error: NextResponse } | { supabase: Awaited<ReturnType<typeof createClient>>; sesion: Sesion }> {
  const sesion = await getSesion()
  if (!sesion) return { error: NextResponse.json({ error: 'No autorizado' }, { status: 401 }) }
  if (!tieneRol(sesion.rol, permitidos)) {
    return { error: NextResponse.json({ error: mensajeSinPermiso }, { status: 403 }) }
  }
  return { supabase: await createClient(), sesion }
}
