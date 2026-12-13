import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getSesion } from '@/lib/auth/session'
import { tieneRol, LEGAJO_ESCRITURA } from '@/lib/auth/roles'
import { mensajeError } from '@/lib/errores'
import { contarPorEmpresa, elegirConDatos, empresaElegida } from '@/lib/empresas-vistas'
import { ElegirEmpresa } from '@/components/layout/ElegirEmpresa'
import StockClient from './StockClient'
import type { StockMovimiento } from '@/types'

export const dynamic = 'force-dynamic'

/**
 * Stock por empresa (?empresa=slug, igual que /empleados). Sin slug o con uno
 * inválido, se ofrece elegir. La RLS de stock_* ya limita a las empresas que
 * el usuario ve, así que la lista de empresas es la misma que la del sidebar.
 */
export default async function StockPage({
  searchParams,
}: {
  searchParams: Promise<{ empresa?: string; tab?: string }>
}) {
  const { empresa, tab } = await searchParams
  const supabase = await createClient()
  const [{ data: empresas }, sesion] = await Promise.all([
    supabase.from('empresas').select('id, nombre, slug').order('nombre'),
    getSesion(),
  ])
  const canEdit = tieneRol(sesion?.rol ?? null, LEGAJO_ESCRITURA)
  // Con varias empresas a la vista (`?empresa=a,b` o ninguna) cuentan las que tienen ítems:
  // una → directo; varias → se elige entre esas; ninguna → se dice.
  const { elegida, opciones } = empresaElegida(empresa, empresas ?? [])
  let sel = elegida
  if (!sel) {
    const cantidades = await contarPorEmpresa(opciones, (id) =>
      supabase.from('stock_items').select('id', { count: 'exact', head: true }).eq('empresa_id', id).not('activo', 'is', false)
    )
    const eleccion = elegirConDatos(opciones, cantidades)
    if (eleccion.tipo !== 'directa') {
      return (
        <ElegirEmpresa
          titulo="Stock"
          eleccion={eleccion}
          href={(slug) => `/stock?empresa=${slug}`}
          unidad={['ítem', 'ítems']}
          vacio={{ titulo: 'Sin stock en las empresas que mirás', empezar: canEdit ? 'Cargar el primer ítem en' : undefined }}
        />
      )
    }
    sel = eleccion.empresa
  }
  const empresaSel = sel

  // El libro de movimientos se trae entero (el stock es su suma). PostgREST corta
  // en 1000 filas por request: se pagina para que un ítem viejo no "pierda" su
  // stock inicial cuando el libro crezca. Cuando esto pese, el camino es una vista
  // `stock_actual` en la DB + historial por ítem bajo demanda (AGENTS.md §11).
  const PAGINA = 1000
  async function todosLosMovimientos() {
    const out: StockMovimiento[] = []
    for (let desde = 0; ; desde += PAGINA) {
      const { data, error } = await supabase
        .from('stock_movimientos')
        .select('*')
        .eq('empresa_id', empresaSel.id)
        .order('fecha', { ascending: false })
        .order('created_at', { ascending: false })
        .range(desde, desde + PAGINA - 1)
      if (error) return { data: null, error }
      out.push(...(data ?? []))
      if (!data || data.length < PAGINA) return { data: out, error: null }
    }
  }

  const [itemsRes, movsRes, empRes] = await Promise.all([
    supabase.from('stock_items').select('*').eq('empresa_id', empresaSel.id).order('nombre'),
    todosLosMovimientos(),
    supabase.from('empleados').select('id, nombre, apellido').eq('empresa_id', empresaSel.id).eq('activo', true).order('apellido'),
  ])

  // Nunca tragarse un error de Supabase (AGENTS.md §10): un inventario "vacío" por
  // un error de lectura no puede parecer un inventario vacío de verdad.
  const errorCarga = itemsRes.error ?? movsRes.error
  if (errorCarga) {
    return (
      <div className="px-4 pt-2 pb-8 md:px-7 md:pt-5 md:pb-8">
        <h1 className="text-2xl leading-tight font-medium tracking-[-0.025em]">Stock</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">{empresaSel.nombre}</p>
        <div className="mt-6 rounded-2xl border border-danger/30 bg-danger-subtle px-5 py-4 text-sm text-danger">
          {mensajeError(errorCarga, 'cargar el stock')}
        </div>
      </div>
    )
  }

  // "Cargó": nombres de quienes registraron movimientos. `perfiles` solo deja leer la
  // fila propia, así que se resuelve en el server con el cliente admin y SOLO para los
  // ids que aparecen en este libro (nombre y nada más).
  const idsAutores = [...new Set((movsRes.data ?? []).map((m) => m.created_by).filter((x): x is string => !!x))]
  const autores: Record<string, string> = {}
  if (idsAutores.length > 0) {
    const { data: perfiles } = await createAdminClient().from('perfiles').select('id, nombre').in('id', idsAutores)
    for (const p of perfiles ?? []) if (p.nombre) autores[p.id] = p.nombre
  }
  if (sesion?.userId && sesion.nombre) autores[sesion.userId] = sesion.nombre

  return (
    <StockClient
      // Remonta al cambiar de empresa por ?empresa= (el estado local no se mezcla entre empresas).
      key={empresaSel.id}
      empresa={empresaSel}
      items={itemsRes.data ?? []}
      movimientos={movsRes.data ?? []}
      canEdit={canEdit}
      pestanaInicial={tab === 'movimientos' ? 'movimientos' : 'inventario'}
      empleados={empRes.data ?? []}
      autores={autores}
    />
  )
}
