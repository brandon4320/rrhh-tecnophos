import { createClient } from '@/lib/supabase/server'
import { getSesion } from '@/lib/auth/session'
import { tieneRol, LEGAJO_ESCRITURA } from '@/lib/auth/roles'
import { CATEGORIAS_MAQUINARIA, ordenarMaquinas } from '@/modules/maquinaria/reglas'
import { contarPorEmpresa, elegirConDatos, empresaElegida } from '@/lib/empresas-vistas'
import { ElegirEmpresa } from '@/components/layout/ElegirEmpresa'
import EquiposClient from '../empresa/[slug]/EquiposClient'

export const dynamic = 'force-dynamic'

const CERT_DOC =
  'id, tipo_id, tipo_nombre_custom, fecha_vencimiento, notas, alerta_dias, created_at, tipo:tipos_certificado(nombre), archivos(id, nombre, path)'

/**
 * Recursos → Maquinaria: palas cargadoras, barredoras, autoelevadores y otras. Una máquina es
 * un `equipos` cuya `categoria` es una de CATEGORIAS_MAQUINARIA (ver migraciones 26 y 51 y
 * modules/maquinaria/reglas.ts), así que la pantalla reusa `EquiposClient`: de ahí salen gratis
 * los certificados con vencimiento, los adjuntos en R2 y la RLS.
 *
 * La ruta sigue siendo /palas (y el parámetro `pala`) para no romper los links ya enviados.
 *
 * Funciona para cualquier empresa. Con varias a la vista cuentan solo las que tienen máquinas:
 * una → directo; varias → se elige (`ElegirEmpresa`).
 */
export default async function MaquinariaPage({ searchParams }: { searchParams: Promise<{ empresa?: string; pala?: string }> }) {
  const { empresa, pala } = await searchParams
  const supabase = await createClient()

  const [{ data: empresas }, sesion] = await Promise.all([
    supabase.from('empresas').select('id, nombre, slug').order('nombre'),
    getSesion(),
  ])
  const canEdit = tieneRol(sesion?.rol ?? null, LEGAJO_ESCRITURA)
  const { elegida, opciones } = empresaElegida(empresa, empresas ?? [])
  let sel = elegida
  if (!sel) {
    const cantidades = await contarPorEmpresa(opciones, (id) =>
      supabase.from('equipos').select('id', { count: 'exact', head: true }).eq('empresa_id', id).in('categoria', CATEGORIAS_MAQUINARIA).eq('activo', true)
    )
    const eleccion = elegirConDatos(opciones, cantidades)
    if (eleccion.tipo !== 'directa') {
      return (
        <ElegirEmpresa
          titulo="Maquinaria"
          eleccion={eleccion}
          href={(slug) => `/palas?empresa=${slug}`}
          unidad={['máquina', 'máquinas']}
          vacio={{ titulo: 'Sin máquinas en las empresas que mirás', empezar: canEdit ? 'Cargar la primera en' : undefined }}
        />
      )
    }
    sel = eleccion.empresa
  }
  const empresaSel = sel

  const [{ data: maquinas, error }, { data: tiposEquipo }] = await Promise.all([
    supabase
      .from('equipos')
      .select(`*, certificados(${CERT_DOC})`)
      .eq('empresa_id', empresaSel.id)
      .in('categoria', CATEGORIAS_MAQUINARIA)
      .eq('activo', true)
      .order('nombre'),
    supabase.from('tipos_certificado').select('*').eq('aplica_equipo', true).order('orden'),
  ])

  // Una lectura que falla NO puede verse igual que "todavía no hay ninguna":
  // sin esto, un error de permisos diría "sin máquinas cargadas" y nadie se entera.
  if (error) {
    return (
      <div className="px-4 pt-2 pb-8 md:px-7 md:pt-5 md:pb-8">
        <h1 className="text-2xl leading-tight font-medium tracking-[-0.025em]">Maquinaria</h1>
        <div className="mt-6 rounded-2xl border border-danger/30 bg-danger-subtle px-5 py-4 text-sm text-danger">
          No se pudieron cargar las máquinas. Detalle técnico: {error.message}
        </div>
      </div>
    )
  }

  return (
    <div className="px-4 pt-2 pb-8 md:px-7 md:pt-5 md:pb-8">
      <div className="mb-6">
        <h1 className="text-2xl leading-tight font-medium tracking-[-0.025em]">Maquinaria</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {empresaSel.nombre} · {maquinas?.length ?? 0}{' '}
          {(maquinas?.length ?? 0) === 1 ? 'máquina' : 'máquinas'}
        </p>
      </div>

      <EquiposClient
        // La empresa va en la key: la lista vive en el estado y, sin esto, al cambiar de empresa
        // en el menú quedaban a la vista las máquinas de la anterior.
        key={`${empresaSel.id}-${pala ?? ''}`}
        equipos={ordenarMaquinas(maquinas ?? [])}
        secciones={[]}
        tiposCertificado={tiposEquipo ?? []}
        canEdit={canEdit}
        empresaSlug={empresaSel.slug}
        empresaId={empresaSel.id}
        abiertoInicial={pala ?? null}
        maquinaria
      />
    </div>
  )
}
