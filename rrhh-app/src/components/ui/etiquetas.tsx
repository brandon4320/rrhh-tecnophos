import { cn } from '@/lib/utils'

/**
 * El texto de un botón que cambia (Guardar → Guardando…, Copiar → Copiado): todas las
 * etiquetas posibles se apilan en la misma celda y solo se ve la actual, así el botón mide
 * siempre lo de la más larga y nada a su lado se corre cuando cambia.
 */
export function Etiquetas({ actual, todas, className }: { actual: string; todas: (string | false | null | undefined)[]; className?: string }) {
  const otras = [...new Set(todas.filter((t): t is string => !!t && t !== actual))]
  return (
    <span className={cn('inline-grid justify-items-center', className)}>
      <span className="[grid-area:1/1]">{actual}</span>
      {otras.map((t) => (
        <span key={t} className="invisible [grid-area:1/1]" aria-hidden>
          {t}
        </span>
      ))}
    </span>
  )
}
