import { NextResponse } from 'next/server'
import { sesionApi } from '@/lib/auth/session'
import { RRHH_ROLES } from '@/lib/auth/roles'
import { SIN_PERMISO_RECIBOS } from '@/modules/documentos/reglas'
import { casillaMail, huellaClave, largoClave, urlApp, verificarCanal } from '@/lib/mail'

/**
 * Prueba la casilla de mail sin mandarle nada a nadie.
 *
 * Abre la conexión con Gmail, se autentica y corta. No escribe en la base, no
 * genera tokens y no toca a ningún empleado: sirve para saber si lo que está
 * cargado en el servidor funciona ANTES de apretar el botón que le escribe a
 * 94 personas.
 *
 * El permiso es el mismo que el del envío (`perfiles.ve_recibos`): quien manda
 * los mails es quien necesita saber por qué no salen. Devuelve también la
 * casilla y la dirección pública porque son las dos variables que hay que
 * mirar cuando algo falla, y ninguna de las dos es un secreto — la contraseña
 * no sale nunca de acá.
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 30

export async function POST() {
  const s = await sesionApi(RRHH_ROLES, 'No tenés permisos para esto.')
  if ('error' in s) return s.error
  if (!s.sesion.veRecibos) {
    return NextResponse.json({ error: SIN_PERMISO_RECIBOS }, { status: 403 })
  }

  const r = await verificarCanal()
  return NextResponse.json({
    ok: r.ok,
    error: r.ok ? null : r.error,
    casilla: casillaMail(),
    url: urlApp(),
    // El largo, no la clave: ver `largoClave`.
    largoClave: largoClave(),
    // Tampoco la clave: ver `huellaClave`.
    huella: huellaClave(),
  })
}
