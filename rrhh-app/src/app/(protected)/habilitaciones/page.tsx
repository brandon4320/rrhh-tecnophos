import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getSesion } from '@/lib/auth/session'
import { tieneRol, LEGAJO_ESCRITURA } from '@/lib/auth/roles'
import { leer } from '@/lib/errores'
import { contarPorEmpresa, elegirConDatos, empresaElegida } from '@/lib/empresas-vistas'
import { ElegirEmpresa } from '@/components/layout/ElegirEmpresa'

export const dynamic = 'force-dynamic'

/**
 * Documentación → Habilitaciones con varias empresas a la vista (`?empresa=a,b` o ninguna).
 * Las habilitaciones son de cada empresa y viven en `/empresa/<slug>?vista=documentacion`:
 * esta pantalla solo elige y redirige. Cuentan las que tienen documentos de empresa cargados
 * (habilitaciones y programas de seguridad, los `certificados` con `empresa_id`): una → directo;
 * varias → se elige entre esas; ninguna → se dice. Con una sola a la vista, va directo.
 */
export default async function HabilitacionesPage({ searchParams }: { searchParams: Promise<{ empresa?: string }> }) {
  const { empresa } = await searchParams
  const supabase = await createClient()
  const [lista, sesion] = await Promise.all([
    supabase.from('empresas').select('id, nombre, slug').order('nombre').then(leer),
    getSesion(),
  ])
  const { elegida, opciones } = empresaElegida(empresa, lista ?? [])
  if (elegida) redirect(`/empresa/${elegida.slug}?vista=documentacion`)
  const cantidades = await contarPorEmpresa(opciones, (id) =>
    supabase.from('certificados').select('id', { count: 'exact', head: true }).eq('empresa_id', id)
  )
  const eleccion = elegirConDatos(opciones, cantidades)
  if (eleccion.tipo === 'directa') redirect(`/empresa/${eleccion.empresa.slug}?vista=documentacion`)
  // Mismo permiso que el botón de cargar de la vista Documentación (admin o usuario).
  const canEdit = tieneRol(sesion?.rol ?? null, LEGAJO_ESCRITURA)
  return (
    <ElegirEmpresa
      titulo="Habilitaciones"
      eleccion={eleccion}
      href={(slug) => `/empresa/${slug}?vista=documentacion`}
      unidad={['documento', 'documentos']}
      vacio={{ titulo: 'Sin habilitaciones en las empresas que mirás', empezar: canEdit ? 'Cargar la primera en' : undefined }}
    />
  )
}
