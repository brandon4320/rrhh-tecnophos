import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { leer } from '@/lib/errores'
import { empresaElegida } from '@/lib/empresas-vistas'
import { ElegirEmpresa } from '@/components/layout/ElegirEmpresa'

export const dynamic = 'force-dynamic'

/**
 * Documentación → Habilitaciones con varias empresas a la vista (`?empresa=a,b` o ninguna).
 * Las habilitaciones son de cada empresa y viven en `/empresa/<slug>?vista=documentacion`:
 * esta pantalla solo pide elegir una entre las que se miran. Con una sola, va directo.
 */
export default async function HabilitacionesPage({ searchParams }: { searchParams: Promise<{ empresa?: string }> }) {
  const { empresa } = await searchParams
  const supabase = await createClient()
  const lista = leer(await supabase.from('empresas').select('id, nombre, slug').order('nombre')) ?? []
  const { elegida, opciones } = empresaElegida(empresa, lista)
  if (elegida) redirect(`/empresa/${elegida.slug}?vista=documentacion`)
  return <ElegirEmpresa titulo="Habilitaciones" empresas={opciones} href={(slug) => `/empresa/${slug}?vista=documentacion`} />
}
