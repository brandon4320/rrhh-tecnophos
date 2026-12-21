// ============================================================
// GET /api/externo/prfv/archivo?id=<uuid>
// Devuelve { url, nombre }: URL firmada de R2 por 5 minutos para un recibo que
// ENTRA en el recorte de /api/externo/prfv/recibos (se recalcula entero: un id
// de otra carpeta, otra empresa o de un empleado marcado responde 404).
// Mismo token que /recibos.
// ============================================================
import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getSignedDownloadUrl } from '@/lib/r2/operations'
import { archivoPrfv, tokenValido } from '@/modules/recibos/prfv-servidor'

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f-]{36}$/i

export async function GET(req: Request) {
  const admin = createAdminClient()
  try {
    if (!(await tokenValido(admin, req))) return NextResponse.json({ error: 'Token inválido' }, { status: 401 })
  } catch (e) {
    console.error('[externo/prfv] token', e)
    return NextResponse.json({ error: 'No disponible' }, { status: 503 })
  }
  const q = new URL(req.url).searchParams
  const id = q.get('id') ?? ''
  if (!UUID.test(id)) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })
  try {
    const archivo = await archivoPrfv(admin, id)
    if (!archivo) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })
    const url = await getSignedDownloadUrl(archivo.path, 300, archivo.nombre)
    return NextResponse.json({ url, nombre: archivo.nombre }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    console.error('[externo/prfv] archivo', e)
    return NextResponse.json({ error: 'No disponible' }, { status: 503 })
  }
}
