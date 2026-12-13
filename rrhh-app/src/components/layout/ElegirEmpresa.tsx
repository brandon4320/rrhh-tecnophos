import Link from 'next/link'
import { CaretRight } from '@phosphor-icons/react/dist/ssr'
import { IconoEmpresa } from '@/components/ui/empresa'

/**
 * Paso "elegí la empresa" de las pantallas que trabajan con UNA (Habilitaciones, Mensual,
 * Armar carpeta, Palas, Stock, Pestcontrol) cuando en el menú se miran varias: una tarjeta por
 * empresa a la vista, un click y se abre esa pantalla de esa empresa. La lista sale de
 * `empresaElegida` (lib/empresas-vistas.ts).
 */
export function ElegirEmpresa({
  titulo,
  empresas,
  href,
}: {
  titulo: string
  empresas: { id: string; nombre: string; slug: string }[]
  href: (slug: string) => string
}) {
  return (
    <div className="px-4 pt-2 pb-8 md:px-7 md:pt-5 md:pb-8">
      <h1 className="text-2xl leading-tight font-medium tracking-[-0.025em]">{titulo}</h1>
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {empresas.map((e) => (
          <Link
            key={e.id}
            href={href(e.slug)}
            className="flex min-h-14 items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 text-sm font-medium shadow-tarjeta transition-colors hover:bg-muted"
          >
            <IconoEmpresa slug={e.slug} nombre={e.nombre} tamano={28} />
            <span className="min-w-0 flex-1 truncate">{e.nombre}</span>
            <CaretRight size={14} className="shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        ))}
      </div>
    </div>
  )
}
