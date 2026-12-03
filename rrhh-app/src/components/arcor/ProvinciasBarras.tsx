import Link from 'next/link'
import type { ResumenMes } from '@/modules/arcor/queries'
import { tituloLugar } from '@/modules/arcor/reglas'

/**
 * Contenedores por provincia del mes: el número grande es el total (mismo criterio que
 * la pestaña del Sheets y el Excel a ARCOR); abajo, cuántos ya están cargados en ARCOR
 * y qué falta. Barra proporcional al máximo del mes (acento único).
 */
export function ProvinciasBarras({ resumen, mesHref }: { resumen: ResumenMes; mesHref: string }) {
  const max = Math.max(1, ...resumen.porLugar.map((l) => l.total))
  return (
    <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {resumen.porLugar.map((l) => (
        <li key={l.lugar}>
          <div className="flex items-baseline justify-between gap-3">
            <Link
              href={`${mesHref}&lugar=${encodeURIComponent(l.lugar)}`}
              className="text-sm font-medium text-foreground hover:underline"
            >
              {tituloLugar(l.lugar)}
            </Link>
            <p className="text-lg leading-none font-semibold tabular-nums">{l.total}</p>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.round((l.total / max) * 100)}%` }} />
          </div>
          <p className="mt-1 text-xs text-muted-foreground tabular-nums">
            {l.total === 0 ? (
              'sin contenedores'
            ) : (
              <>
                {l.cargados} cargados
                {l.pendientes > 0 && <span className="text-warning"> · {l.pendientes} pendiente{l.pendientes > 1 ? 's' : ''} ARCOR</span>}
                {l.revisar > 0 && <span className="text-danger"> · {l.revisar} revisar foto</span>}
              </>
            )}
          </p>
        </li>
      ))}
    </ul>
  )
}
