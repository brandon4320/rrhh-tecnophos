// ============================================================
// Lectura de la pestaña Recibos de /firmas.
//
// Va con el cliente de SESIÓN, igual que el onboarding: las policies de
// `recibos_sueldo` (migración 23), `recibo_mails` y `firmas_empleado`
// (migración 31) exigen `ve_recibos` y recortan por `empresa_acceso`. Si la
// RLS no deja ver a alguien, no aparece; nadie puede mandarle un aviso a un
// empleado de una empresa que no ve, aunque mande el id a mano.
// ============================================================
import type { SupabaseClient } from '@supabase/supabase-js'
import { traerTodo } from '@/lib/paginar'
import {
  armarAvisos, desdeFirmadosVisibles, TIPO_AVISO,
  type ConRecibos, type FilaMailAviso, type FilaReciboAviso, type FilaTokenAviso,
} from './aviso'

interface Empresa {
  slug: string
  nombre: string
}

interface FilaEmpleado {
  id: string
  activo: boolean | null
  nombre: string
  apellido: string | null
  email: string | null
  cuil: string | null
  empresas: Empresa | Empresa[] | null
}

const empresaDe = (v: FilaEmpleado['empresas']): Empresa | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null))

export async function candidatosAviso(
  supabase: SupabaseClient,
  ahora: Date = new Date()
): Promise<{ data: ConRecibos[]; error: null } | { data: null; error: { message: string } }> {
  const desde = desdeFirmadosVisibles(ahora)

  const [empleados, recibos, mails, firmas, tokens] = await Promise.all([
    traerTodo<FilaEmpleado>((d, h) =>
      supabase
        .from('empleados')
        // SIN filtrar por activo: la liquidación final es justo de quien ya
        // está de baja, y el lector la carga igual (lote-servidor.ts). Los de
        // baja sin recibos no aparecen: `armarAvisos` solo lista a quien
        // tiene alguno.
        .select('id, activo, nombre, apellido, email, cuil, empresas!inner(slug, nombre)')
        .order('apellido', { ascending: true })
        .order('nombre', { ascending: true })
        .order('id', { ascending: true })
        .range(d, h)
    ),
    // Todo lo pendiente (de cualquier mes: un pendiente viejo sigue
    // esperando) y lo firmado de los últimos meses.
    traerTodo<FilaReciboAviso>((d, h) =>
      supabase
        .from('recibos_sueldo')
        .select('empleado_id, tipo, periodo, estado, created_at')
        .or(`estado.eq.pendiente,and(estado.eq.firmado,periodo.gte.${desde})`)
        .order('id', { ascending: true })
        .range(d, h)
    ),
    traerTodo<FilaMailAviso>((d, h) =>
      supabase
        .from('recibo_mails')
        .select('empleado_id, destinatario, estado, error, created_at')
        .eq('tipo', TIPO_AVISO)
        .order('created_at', { ascending: false })
        .order('id', { ascending: true })
        .range(d, h)
    ),
    traerTodo<{ empleado_id: string }>((d, h) =>
      supabase.from('firmas_empleado').select('empleado_id').order('empleado_id').range(d, h)
    ),
    // Solo los links con los que alguien entró: dicen si vio el mail.
    traerTodo<FilaTokenAviso>((d, h) =>
      supabase
        .from('recibo_tokens')
        .select('empleado_id, ultimo_uso_at')
        .not('ultimo_uso_at', 'is', null)
        .order('id', { ascending: true })
        .range(d, h)
    ),
  ])

  if (empleados.error) return { data: null, error: empleados.error }
  if (recibos.error) return { data: null, error: recibos.error }
  if (mails.error) return { data: null, error: mails.error }
  if (firmas.error) return { data: null, error: firmas.error }
  if (tokens.error) return { data: null, error: tokens.error }

  const conFirma = new Set(firmas.data.map((f) => f.empleado_id))
  const filas = empleados.data.map((e) => ({
    id: e.id,
    activo: e.activo !== false,
    nombre: e.nombre,
    apellido: e.apellido,
    email: (e.email ?? '').trim() || null,
    tieneCuil: Boolean((e.cuil ?? '').trim()),
    tieneFirma: conFirma.has(e.id),
    empresa: empresaDe(e.empresas)?.nombre ?? '',
    empresaSlug: empresaDe(e.empresas)?.slug ?? '',
  }))

  return { data: armarAvisos(filas, recibos.data, mails.data, ahora, tokens.data), error: null }
}
