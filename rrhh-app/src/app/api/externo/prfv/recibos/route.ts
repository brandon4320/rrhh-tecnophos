// ============================================================
// GET /api/externo/prfv/recibos
// El sistema de Serviwhite (módulo PRFV) lee la carpeta "Recibos de sueldos"
// del Mensual de Serviwhite, sin los empleados con recibo_oculto_prfv
// (migración 48; el recorte está en modules/recibos/prfv.ts).
//
// Auth: `Authorization: Bearer <token>`, sha256 en integraciones('prfv-recibos').
// DB caída, hash faltante o ninguna marca → 503 (no 401: eso es token equivocado).
// ============================================================
import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { recibosPrfv, tokenValido } from '@/modules/recibos/prfv-servidor'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const admin = createAdminClient()
  try {
    if (!(await tokenValido(admin, req))) return NextResponse.json({ error: 'Token inválido' }, { status: 401 })
  } catch (e) {
    console.error('[externo/prfv] token', e)
    return NextResponse.json({ error: 'No disponible' }, { status: 503 })
  }
  try {
    return NextResponse.json(await recibosPrfv(admin), { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    console.error('[externo/prfv] recibos', e)
    return NextResponse.json({ error: 'No se pudieron leer los recibos' }, { status: 503 })
  }
}
