// GET /api/pase?sistema=crm — el pase de la intranet (migración 44, Desktop/CLAUDE/intranet/PASE.md).
// Con la sesión de Gestión: busca la cuenta activa de esa persona en ese sistema (intranet_cuentas),
// deja el pase en el registro (intranet_pases → historial) y la manda al otro sistema con un JWT de un
// solo uso que dura 60 s: 303 a `{URL del sistema}/auth/pase?t=<token>`.
// Sin sesión, el proxy la manda al login y vuelve acá. Sin cuenta en ese sistema: 403.
// Todo con el cliente de la sesión: la RLS decide qué cuentas ve y qué pase puede registrar.
import { NextResponse, type NextRequest } from 'next/server'
import { getSesion } from '@/lib/auth/session'
import { createClient } from '@/lib/supabase/server'
import { clavePaseDelEntorno, esSistemaPase, firmarPase } from '@/lib/pase/firmar'
import { INTRANET_URL, URL_PASE } from '@/config/sistemas'

export const dynamic = 'force-dynamic'

// intranet_cuentas / intranet_pases no están en types/database.ts (como pest_* y arcor_*): se castea
// el cliente de la sesión, así la RLS sigue siendo la de la persona.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const idb = (cliente: unknown) => cliente as any

const SIN_CACHE = { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' }

const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!)

/** Pantalla mínima de aviso (es una navegación, no un fetch): el motivo y la vuelta al inicio. */
function aviso(status: number, titulo: string, detalle: string) {
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(titulo)}</title><style>body{margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:24px 16px;background:#f5f4fa;color:#17161f;font:15px/1.5 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}main{max-width:400px;width:100%;background:#fff;border:1px solid #eceaf3;border-radius:20px;padding:28px 24px;text-align:center}h1{font-size:20px;font-weight:600;margin:0 0 4px}p{margin:0;color:#6a677c;font-size:14px}a{display:inline-flex;align-items:center;justify-content:center;min-height:40px;margin-top:20px;padding:0 16px;border-radius:10px;background:#4f46e5;color:#fff;font-weight:600;text-decoration:none}</style></head><body><main><h1>${esc(titulo)}</h1><p>${esc(detalle)}</p><a href="/">Volver al inicio</a></main></body></html>`
  return new NextResponse(html, { status, headers: { ...SIN_CACHE, 'content-type': 'text/html; charset=utf-8' } })
}

export async function GET(request: NextRequest) {
  const sistema = request.nextUrl.searchParams.get('sistema')
  if (!esSistemaPase(sistema)) return aviso(400, 'Ese sistema no existe', 'Revisá el link: el sistema que pediste no está en la intranet.')

  const sesion = await getSesion()
  if (!sesion) return aviso(401, 'Tenés que iniciar sesión', 'Entrá a la intranet y volvé a abrir el sistema.')

  const supabase = await createClient()
  const { data: cuenta, error: errCuenta } = await idb(supabase)
    .from('intranet_cuentas')
    .select('cuenta')
    .eq('perfil_id', sesion.userId)
    .eq('sistema', sistema)
    .eq('activo', true)
    .maybeSingle()
  if (errCuenta) {
    console.error('pase: no se pudo leer la cuenta', errCuenta.message)
    return aviso(503, 'No pudimos abrir el sistema', 'Probá de nuevo en un rato.')
  }
  if (!cuenta) return aviso(403, 'No tenés acceso a este sistema', 'Si lo necesitás, pedíselo a Brandon.')

  const clave = clavePaseDelEntorno()
  if (!clave) return aviso(503, 'El pase todavía no está activo', 'Entrá al sistema con tu usuario y contraseña de siempre.')

  const jti = crypto.randomUUID()
  // Primero el registro: un pase que no queda anotado no sale.
  const { error: errRegistro } = await idb(supabase).from('intranet_pases').insert({ perfil_id: sesion.userId, sistema, cuenta: cuenta.cuenta, jti })
  if (errRegistro) {
    console.error('pase: no se pudo registrar', errRegistro.message)
    return aviso(503, 'No pudimos abrir el sistema', 'Probá de nuevo en un rato.')
  }

  const emisor = (process.env.INTRANET_PASE_EMISOR || INTRANET_URL).replace(/\/+$/, '')
  let token: string
  try {
    token = await firmarPase(await clave, { emisor, sistema, perfilId: sesion.userId, cuenta: cuenta.cuenta, nombre: sesion.nombre, vuelta: `${emisor}/`, jti })
  } catch (e) {
    console.error('pase: no se pudo firmar', e instanceof Error ? e.message : e)
    return aviso(503, 'El pase todavía no está activo', 'Entrá al sistema con tu usuario y contraseña de siempre.')
  }

  const destino = new URL('/auth/pase', URL_PASE[sistema])
  destino.searchParams.set('t', token)
  return NextResponse.redirect(destino, { status: 303, headers: SIN_CACHE })
}
