import Link from 'next/link'
import { CaretRight } from '@phosphor-icons/react/dist/ssr'
import { IconoEmpresa } from '@/components/ui/empresa'
import { Vacio } from '@/components/ui/datos'
import type { EleccionConDatos } from '@/lib/empresas-vistas'

type Empresa = { id: string; nombre: string; slug: string }

/**
 * Paso "elegí la empresa" de las pantallas que trabajan con UNA (Habilitaciones, Mensual,
 * Armar carpeta, Maquinaria, Stock, Pestcontrol) cuando en el menú se miran varias. Solo aparece
 * si hay algo que elegir (`elegirConDatos` de lib/empresas-vistas.ts): una tarjeta por empresa
 * que TIENE algo cargado en esa pantalla, con cuánto. Si ninguna tiene nada, la pantalla lo
 * dice y (si se puede cargar) ofrece en cuál empezar.
 */
export function ElegirEmpresa({
  titulo,
  eleccion,
  href,
  unidad,
  vacio,
}: {
  titulo: string
  eleccion: Exclude<EleccionConDatos<Empresa>, { tipo: 'directa' }>
  href: (slug: string) => string
  /** Cómo se cuenta lo de cada tarjeta: ['máquina', 'máquinas'] → "3 máquinas". */
  unidad: readonly [string, string]
  /** `empezar`: título de la lista para cargar lo primero; sin él (o sin permiso) no se ofrece. */
  vacio: { titulo: string; empezar?: string }
}) {
  return (
    <div className="px-4 pt-2 pb-8 md:px-7 md:pt-5 md:pb-8">
      <h1 className="text-2xl leading-tight font-medium tracking-[-0.025em]">{titulo}</h1>
      {eleccion.tipo === 'elegir' ? (
        <Tarjetas
          empresas={eleccion.opciones.map((e) => ({
            ...e,
            detalle: `${e.cantidad.toLocaleString('es-AR')} ${e.cantidad === 1 ? unidad[0] : unidad[1]}`,
          }))}
          href={href}
        />
      ) : (
        <>
          <div className="mt-6 rounded-2xl border border-border bg-card shadow-tarjeta">
            <Vacio titulo={vacio.titulo} className="py-10" />
          </div>
          {vacio.empezar && eleccion.opciones.length > 0 && (
            <>
              <h2 className="mt-8 text-base font-semibold tracking-tight">{vacio.empezar}</h2>
              <Tarjetas empresas={eleccion.opciones} href={href} className="mt-3" />
            </>
          )}
        </>
      )}
    </div>
  )
}

function Tarjetas({
  empresas,
  href,
  className = 'mt-6',
}: {
  empresas: (Empresa & { detalle?: string })[]
  href: (slug: string) => string
  className?: string
}) {
  return (
    <div className={`${className} grid gap-3 sm:grid-cols-2 lg:grid-cols-3`}>
      {empresas.map((e) => (
        <Link
          key={e.id}
          href={href(e.slug)}
          className="flex min-h-14 items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 text-sm font-medium shadow-tarjeta transition-colors hover:bg-muted"
        >
          <IconoEmpresa slug={e.slug} nombre={e.nombre} tamano={28} />
          <span className="min-w-0 flex-1">
            <span className="block truncate">{e.nombre}</span>
            {e.detalle && <span className="block truncate text-xs font-normal text-muted-foreground tabular-nums">{e.detalle}</span>}
          </span>
          <CaretRight size={14} className="shrink-0 text-muted-foreground" aria-hidden />
        </Link>
      ))}
    </div>
  )
}
