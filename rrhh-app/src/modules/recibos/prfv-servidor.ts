// ============================================================
// Recibos de Serviwhite para el sistema de Serviwhite (PRFV): lectura con la
// service role, SOLO después de validar el token. Lo usan las rutas
// /api/externo/prfv/* (máquina a máquina). El recorte está en ./prfv.ts.
// Migración 48.
// ============================================================
import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { tokenDeIntegracionValido } from '@/lib/integraciones'
import { traerTodo } from '@/lib/paginar'
import { CLAVE_FIRMADO } from './mensual'
import { recortePrfv, type DocMensualPrfv, type EmpleadoPrfv, type RecortePrfv } from './prfv'

type Admin = ReturnType<typeof createAdminClient>

const SLUG = 'serviwhite'

export function tokenValido(admin: Admin, req: Request): Promise<boolean> {
  return tokenDeIntegracionValido(admin, req, 'prfv-recibos')
}

interface FilaEmpleado { id: string; nombre: string | null; apellido: string | null; empresa_id: string | null; recibo_oculto_prfv: boolean }

export async function recibosPrfv(admin: Admin): Promise<RecortePrfv & { generado: string }> {
  const { data: empresa, error: eEmp } = await admin.from('empresas').select('id').eq('slug', SLUG).maybeSingle()
  if (eEmp) throw new Error(`empresas: ${eEmp.message}`)
  if (!empresa) throw new Error('No está la empresa serviwhite')

  const cols = 'id, nombre, apellido, empresa_id, recibo_oculto_prfv'
  const [deSw, marcados, docs] = await Promise.all([
    traerTodo<FilaEmpleado>((d, h) => admin.from('empleados').select(cols).eq('empresa_id', empresa.id).order('id').range(d, h)),
    traerTodo<FilaEmpleado>((d, h) => admin.from('empleados').select(cols).eq('recibo_oculto_prfv', true).order('id').range(d, h)),
    traerTodo<DocMensualPrfv>((d, h) =>
      admin
        .from('documentos_mensuales')
        .select('id, carpeta, periodo, nombre_archivo, clave_externa, mime_type, size_bytes, created_at')
        .eq('empresa_id', empresa.id)
        .ilike('carpeta', 'recibo%')
        .order('id')
        .range(d, h)
    ),
  ])
  if (deSw.error) throw new Error(`empleados: ${deSw.error.message}`)
  if (marcados.error) throw new Error(`empleados marcados: ${marcados.error.message}`)
  if (docs.error) throw new Error(`documentos_mensuales: ${docs.error.message}`)
  // Sin ninguna marca, la integración no responde: perder las marcas no puede destapar nada.
  if (marcados.data.length === 0) throw new Error('No hay empleados con recibo_oculto_prfv')

  const porId = new Map<string, EmpleadoPrfv>()
  for (const e of [...deSw.data, ...marcados.data]) {
    porId.set(e.id, { id: e.id, nombre: e.nombre, apellido: e.apellido, oculto: e.recibo_oculto_prfv === true })
  }
  const deServiwhite = new Set(deSw.data.map((e) => e.id))

  // Empleado de cada copia automática (de a tandas: el filtro `in` va en la URL).
  const reciboIds = docs.data
    .map((d) => d.clave_externa)
    .filter((c): c is string => !!c?.startsWith(CLAVE_FIRMADO))
    .map((c) => c.slice(CLAVE_FIRMADO.length))
    .filter((id) => /^[0-9a-f-]{36}$/i.test(id))
  const empleadoDeRecibo = new Map<string, string>()
  for (let i = 0; i < reciboIds.length; i += 100) {
    const { data, error } = await admin.from('recibos_sueldo').select('id, empleado_id').in('id', reciboIds.slice(i, i + 100))
    if (error) throw new Error(`recibos_sueldo: ${error.message}`)
    for (const r of data ?? []) empleadoDeRecibo.set(r.id, r.empleado_id)
  }

  return { generado: new Date().toISOString(), ...recortePrfv(docs.data, [...porId.values()], deServiwhite, empleadoDeRecibo) }
}

/** Path y nombre de un archivo que ENTRA en el recorte; null si no (mismo cálculo que la lista). */
export async function archivoPrfv(admin: Admin, id: string): Promise<{ path: string; nombre: string } | null> {
  const { recibos } = await recibosPrfv(admin)
  if (!recibos.some((r) => r.id === id)) return null
  const { data, error } = await admin.from('documentos_mensuales').select('path, nombre_archivo').eq('id', id).maybeSingle()
  if (error) throw new Error(`documentos_mensuales: ${error.message}`)
  return data?.path ? { path: data.path, nombre: data.nombre_archivo } : null
}
