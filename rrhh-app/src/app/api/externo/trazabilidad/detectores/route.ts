// ============================================================
// GET /api/externo/trazabilidad/detectores?marca=tecnophos|adc
// El Portal de Trazabilidad lee los detectores de gas (Dräger) activos con su
// última calibración: nombre, nº de serie, sede, vencimiento e id del certificado.
// Nada más del legajo (el recorte está en modules/integracion-trazabilidad/reglas.ts).
//
// Auth: `Authorization: Bearer <token>`, sha256 en integraciones('trazabilidad').
// Si la DB falla o falta el hash responde 503 (no 401: eso es token equivocado).
// ============================================================
import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { leerMarca } from '@/modules/integracion-trazabilidad/reglas'
import { detectores, tokenValido } from '@/modules/integracion-trazabilidad/servidor'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const admin = createAdminClient()
  try {
    if (!(await tokenValido(admin, req))) return NextResponse.json({ error: 'Token inválido' }, { status: 401 })
  } catch (e) {
    console.error('[externo/trazabilidad] token', e)
    return NextResponse.json({ error: 'No disponible' }, { status: 503 })
  }
  const marca = leerMarca(new URL(req.url).searchParams.get('marca'))
  if (marca === 'invalida') return NextResponse.json({ error: 'marca: tecnophos o adc' }, { status: 400 })
  try {
    return NextResponse.json(await detectores(admin, marca), { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    console.error('[externo/trazabilidad] detectores', e)
    return NextResponse.json({ error: 'No se pudieron leer los detectores' }, { status: 503 })
  }
}
