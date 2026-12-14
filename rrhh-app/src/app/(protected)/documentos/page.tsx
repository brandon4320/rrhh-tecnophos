import { createClient } from '@/lib/supabase/server'
import { getSesion } from '@/lib/auth/session'
import { tieneRol, LEGAJO_ESCRITURA } from '@/lib/auth/roles'
import { DOC_COLUMNAS, anioMesAR, empleadosConReciboPorPeriodo, raizCarpeta } from '@/modules/documentos/reglas'
import { traerTodo } from '@/lib/paginar'
import { contarPorEmpresa, elegirConDatos, empresaElegida } from '@/lib/empresas-vistas'
import { ElegirEmpresa } from '@/components/layout/ElegirEmpresa'
import { pathsBloqueados } from '@/modules/recibos/reservados'
import DocumentosClient from './DocumentosClient'

export const dynamic = 'force-dynamic'

/**
 * Documentación mensual por empresa (?empresa=slug&anio=2026), igual que /stock.
 * Se carga el año completo (paginado) y así el cambio de mes es instantáneo.
 * La RLS de documentos_mensuales limita a las empresas que el usuario ve.
 */
export default async function DocumentosPage({
  searchParams,
}: {
  searchParams: Promise<{ empresa?: string; anio?: string }>
}) {
  const { empresa, anio: anioParam } = await searchParams
  const supabase = await createClient()
  const [{ data: empresas }, sesion] = await Promise.all([
    supabase.from('empresas').select('id, nombre, slug').order('nombre'),
    getSesion(),
  ])
  const canEdit = tieneRol(sesion?.rol ?? null, LEGAJO_ESCRITURA)
  // Con varias empresas a la vista (`?empresa=a,b` o ninguna) cuentan las que tienen documentación
  // mensual cargada (de cualquier año): una → directo; varias → se elige entre esas; ninguna → se dice.
  const { elegida, opciones } = empresaElegida(empresa, empresas ?? [])
  let sel = elegida
  if (!sel) {
    const cantidades = await contarPorEmpresa(opciones, (id) =>
      supabase.from('documentos_mensuales').select('id', { count: 'exact', head: true }).eq('empresa_id', id)
    )
    const eleccion = elegirConDatos(opciones, cantidades)
    if (eleccion.tipo !== 'directa') {
      return (
        <ElegirEmpresa
          titulo="Documentación mensual"
          eleccion={eleccion}
          href={(slug) => `/documentos?empresa=${slug}`}
          unidad={['documento', 'documentos']}
          vacio={{ titulo: 'Sin documentación mensual en las empresas que mirás', empezar: canEdit ? 'Cargar la primera en' : undefined }}
        />
      )
    }
    sel = eleccion.empresa
  }
  const empresaSel = sel

  // Año en hora Argentina (Vercel corre en UTC: el 31/12 a la noche ya sería el año siguiente).
  const anioActual = anioMesAR().anio
  const anioNum = Number(anioParam)
  const anio = Number.isInteger(anioNum) && anioNum >= 2000 && anioNum <= anioActual + 1 ? anioNum : anioActual
  const desde = `${anio}-01-01`
  const hasta = `${anio}-12-01`

  // Tres consultas en paralelo. La de recibos filtra por la empresa a través del
  // empleado (join interno) y solo cuenta empleados ACTIVOS, el mismo universo que
  // el denominador: así "X de Y empleados" nunca supera Y.
  // Los documentos del año se paginan: PostgREST corta en 1000 filas sin avisar y
  // tecnophos-bb ya tenía 661 en nueve meses (el mes de diciembre "desaparecía").
  // Solo las columnas que usa la pantalla (DOC_COLUMNAS) y orden estable con id.
  const [docsRes, empRes, recRes] = await Promise.all([
    traerTodo((d, h) =>
      supabase
        .from('documentos_mensuales')
        .select(DOC_COLUMNAS)
        .eq('empresa_id', empresaSel.id)
        .gte('periodo', desde)
        .lte('periodo', hasta)
        .order('carpeta')
        .order('created_at', { ascending: false })
        .order('id')
        .range(d, h)
    ),
    supabase.from('empleados').select('id', { count: 'exact', head: true }).eq('empresa_id', empresaSel.id).eq('activo', true),
    // Un recibo mensual por empleado activo y mes: con ~90 empleados el año pasa de
    // 1000 filas, así que también se pagina (si no, los últimos meses "no tenían" recibos).
    traerTodo((d, h) =>
      supabase
        .from('recibos_sueldo')
        .select('periodo, empleado_id, empleados!inner(empresa_id, activo)')
        .eq('empleados.empresa_id', empresaSel.id)
        .eq('empleados.activo', true)
        .eq('tipo', 'mensual')
        // Corrido un mes: la carpeta de enero muestra los recibos de diciembre
        // del año anterior, y la de diciembre los de noviembre (mesLiquidadoDe).
        .gte('periodo', `${anio - 1}-12-01`)
        .lte('periodo', `${anio}-11-01`)
        .order('periodo')
        .order('id')
        .range(d, h)
    ),
  ])

  // Nunca tragarse un error de Supabase (AGENTS.md §10): si la tabla no existe
  // (migración 17 sin aplicar) o falla la consulta, se dice, no se muestra "Sin cargar".
  // Los recibos de la carpeta "Recibos de sueldos" se listan para todo RRHH, pero solo los
  // abre quien tiene permiso (migraciones 45-47): la pantalla marca con candado los que
  // esta persona no puede abrir. El que decide es /api/archivo.
  // Solo se pregunta por la carpeta de recibos (las copias siempre caen ahí): una
  // consulta en vez de una por cada 200 documentos del año. Si la base no contesta, se
  // marcan todas las de esa carpeta (ante la duda, candado) y el resto de la pantalla sigue.
  let reservados: string[] = []
  // Misma regla que la base (app_paths_bloqueados): raíz que empieza con "recibo".
  const deRecibos = (docsRes.data ?? []).filter((d) => raizCarpeta(d.carpeta).toLowerCase().startsWith('recibo'))
  if (!sesion?.veRecibos && deRecibos.length > 0) {
    try {
      const bloqueados = await pathsBloqueados(supabase, false, deRecibos.map((d) => d.path))
      reservados = deRecibos.filter((d) => bloqueados.has(d.path)).map((d) => d.id)
    } catch (e) {
      console.error('[documentos] reservados:', e)
      reservados = deRecibos.map((d) => d.id)
    }
  }
  const errorCarga = docsRes.error ?? empRes.error ?? recRes.error
  if (errorCarga) {
    return (
      <div className="px-4 pt-2 pb-8 md:px-7 md:pt-5 md:pb-8">
        <h1 className="text-2xl leading-tight font-medium tracking-[-0.025em]">Documentación mensual</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">{empresaSel.nombre}</p>
        <div className="mt-6 rounded-2xl border border-danger/30 bg-danger-subtle px-5 py-4 text-sm text-danger">
          No se pudo cargar la documentación. Detalle técnico: {errorCarga.message}
        </div>
      </div>
    )
  }

  return (
    <DocumentosClient
      key={`${empresaSel.id}-${anio}`}
      empresa={empresaSel}
      paramEmpresa={empresa ?? ''}
      anio={anio}
      documentos={docsRes.data ?? []}
      recibosPorPeriodo={Object.fromEntries(empleadosConReciboPorPeriodo(recRes.data ?? []))}
      empleadosActivos={empRes.count ?? 0}
      canEdit={canEdit}
      reservados={reservados}
    />
  )
}
