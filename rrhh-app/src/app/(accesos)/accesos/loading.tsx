import { Skeleton } from '@/components/ui/skeleton'

// Mismo esqueleto que la pantalla (lista de personas + ficha) para que no salte al llegar.
export default function Loading() {
  return (
    <div className="px-4 pt-2 pb-28 md:px-7 md:pt-5">
      <Skeleton className="h-7 w-32" />
      <div className="mt-4 grid items-start gap-3 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="rounded-2xl border border-border bg-card p-3 shadow-tarjeta">
          <Skeleton className="h-10 w-full rounded-[10px]" />
          <div className="mt-3 space-y-2">
            {[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-11 w-full rounded-[10px]" />)}
          </div>
        </div>
        <div className="space-y-3">
          <div className="rounded-2xl border border-border bg-card p-5 shadow-tarjeta"><Skeleton className="h-32 w-full" /></div>
          <div className="rounded-2xl border border-border bg-card p-5 shadow-tarjeta"><Skeleton className="h-48 w-full" /></div>
        </div>
      </div>
    </div>
  )
}
