import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireSesion } from '@/lib/auth/session'
import { leer, mensajeError } from '@/lib/errores'
import { traerTodo } from '@/lib/paginar'
import { adb } from '@/modules/agroquimicos/db'
import type { AgroDeposito, AgroMovimiento, AgroProducto, AgroTrabajo } from '@/modules/agroquimicos/reglas'
import AgroquimicosClient from './AgroquimicosClient'

export const dynamic = 'force-dynamic'

type FilaMovimiento = Omit<AgroMovimiento, 'lineas' | 'adjuntos'> & {
  lineas: { producto_id: string; empresa_id: string; cantidad: number | string }[] | null
  adj: { id: string }[] | null
}

/**
 * Recursos → Agroquímicos: stock de agroquímicos de Tecnophos (migración 49).
 * Una sola pantalla para los depósitos de la persona (perfiles.agro_empresas): no depende de
 * las empresas tildadas arriba. La RLS exige lo mismo; escribir, solo las funciones agro_*.
 */
export default async function AgroquimicosPage() {
  const sesion = await requireSesion()
  if (!sesion.agroEmpresas.length) redirect('/')

  const supabase = await createClient()
  const db = adb(supabase)
  const [depRes, prodRes, trabRes, movsRes] = await Promise.all([
    db.from('agro_depositos').select('empresa_id, compra, orden').order('orden'),
    db.from('agro_productos').select('id, nombre, presentacion, unidad, envase, rubro, activo').order('nombre'),
    traerTodo<AgroTrabajo>((desde, hasta) =>
      db
        .from('agro_trabajos')
        .select('id, empresa_id, lugar, cliente, aplicador, fecha, notas, cerrado_at, cerrado_por, fecha_cierre, anulado_at, anulado_por, motivo_anulacion, orden, created_by')
        .order('orden')
        .range(desde, hasta)
    ),
    traerTodo<FilaMovimiento>((desde, hasta) =>
      db
        .from('agro_movimientos')
        .select(
          'id, tipo, empresa_id, destino_id, fecha, contraparte, comprobante, notas, con_devolucion, referencia_id, trabajo_id, anulado_at, motivo_anulacion, orden, created_by, anulado_por, lineas:agro_lineas(producto_id, empresa_id, cantidad), adj:agro_adjuntos(id)'
        )
        .order('fecha')
        .order('orden')
        .range(desde, hasta)
    ),
  ])

  // Nunca tragarse un error de Supabase (AGENTS.md §10): un libro vacío por un error de
  // lectura no puede parecer un stock en cero.
  const error = depRes.error ?? prodRes.error ?? trabRes.error ?? movsRes.error
  if (error) {
    return (
      <div className="px-4 pt-2 pb-8 md:px-7 md:pt-5 md:pb-8">
        <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.02em]">Agroquímicos</h1>
        <div className="mt-4 rounded-2xl border border-danger/30 bg-danger-subtle px-5 py-4 text-sm text-danger-text">
          {mensajeError(error, 'cargar el stock de agroquímicos')}
        </div>
      </div>
    )
  }

  const movimientos: AgroMovimiento[] = (movsRes.data ?? []).map(({ adj, lineas, ...m }) => ({
    ...m,
    adjuntos: adj?.length ?? 0,
    lineas: (lineas ?? []).map((l) => ({ producto_id: l.producto_id, empresa_id: l.empresa_id, cantidad: Number(l.cantidad) })),
  }))

  // Nombres que la RLS no deja leer a todos, con el cliente admin (mismo criterio que Stock,
  // migración 24): "Cargó" / "Anuló" (`perfiles` solo muestra la fila propia) y las sedes (quien
  // está acotado a una empresa no ve las otras, y necesita saber a cuál le envía).
  const filasDep = (depRes.data ?? []) as Pick<AgroDeposito, 'empresa_id' | 'compra' | 'orden'>[]
  const trabajos = trabRes.data ?? []
  const ids = [
    ...new Set(
      [...movimientos.flatMap((m) => [m.created_by, m.anulado_por]), ...trabajos.flatMap((t) => [t.created_by, t.cerrado_por, t.anulado_por])].filter(
        (x): x is string => !!x
      )
    ),
  ]
  const admin = createAdminClient()
  const [empRes, perfRes] = await Promise.all([
    admin.from('empresas').select('id, nombre, slug').in('id', filasDep.map((d) => d.empresa_id)),
    ids.length ? admin.from('perfiles').select('id, nombre').in('id', ids) : null,
  ])
  const empresas = new Map(leer(empRes).map((e) => [e.id, e]))
  const depositos: AgroDeposito[] = filasDep.map((d) => ({
    ...d,
    nombre: empresas.get(d.empresa_id)?.nombre ?? 'Depósito',
    slug: empresas.get(d.empresa_id)?.slug ?? '',
  }))
  const autores: Record<string, string> = Object.fromEntries((perfRes?.data ?? []).map((p) => [p.id, p.nombre ?? '']))

  return (
    <AgroquimicosClient
      depositos={depositos}
      mios={sesion.agroEmpresas}
      productos={(prodRes.data ?? []) as AgroProducto[]}
      movimientos={movimientos}
      trabajos={trabajos}
      autores={autores}
    />
  )
}
