// GET /.well-known/jwks.json — la clave PÚBLICA del pase de la intranet (migración 44, PASE.md).
// Los otros sistemas la bajan para verificar los pases que firma /api/pase y la guardan 10 min.
// Pública a propósito (va en PUBLIC_PATHS del proxy): una clave pública no es un secreto.
import { NextResponse } from 'next/server'
import { clavePaseDelEntorno, jwksDe } from '@/lib/pase/firmar'

export const dynamic = 'force-dynamic'

export async function GET() {
  const clave = clavePaseDelEntorno()
  if (!clave) {
    return NextResponse.json({ error: 'El pase de la intranet no está configurado.' }, { status: 503, headers: { 'cache-control': 'no-store' } })
  }
  try {
    return NextResponse.json(jwksDe(await clave), {
      headers: { 'cache-control': 'public, max-age=600', 'access-control-allow-origin': '*' },
    })
  } catch (e) {
    console.error('jwks: la clave del pase no se pudo leer', e instanceof Error ? e.message : e)
    return NextResponse.json({ error: 'La clave del pase está mal cargada.' }, { status: 503, headers: { 'cache-control': 'no-store' } })
  }
}
