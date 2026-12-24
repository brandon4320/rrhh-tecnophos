'use client'

import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Hoja, HojaCabecera } from '@/components/ui/hoja'
import {
  TIPOS, fmtCantidad, fmtFecha, nombreProducto, ordenarRecientes, stockDe, sumaEn, vigentes,
  type AgroDeposito, type AgroMovimiento, type AgroProducto,
} from '@/modules/agroquimicos/reglas'
import { labelCls } from '../stock/estilos'
import { corto } from './AgroquimicosClient'

interface Props {
  producto: AgroProducto | null
  depositos: AgroDeposito[]
  stock: Record<string, Record<string, number>>
  enTrab: Record<string, Record<string, number>>
  camino: Record<string, Record<string, number>>
  movimientos: AgroMovimiento[]
  nombreDep: Map<string, string>
  onCerrar: () => void
  onContar: (p: AgroProducto) => void
  onLlevar: (p: AgroProducto) => void
  onVer: (m: AgroMovimiento) => void
}

/** Ficha de un producto: cuánto hay en cada sede, cuánto está afuera y sus últimos movimientos. */
export default function ProductoHoja({ producto: p, depositos, stock, enTrab, camino, movimientos, nombreDep, onCerrar, onContar, onLlevar, onVer }: Props) {
  return (
    <Hoja abierta={!!p} onCerrar={onCerrar} etiqueta={{ id: 'hoja-agro-prod' }} ancho={500}>
      {p && (
        <>
          <HojaCabecera tituloId="hoja-agro-prod" rotulo={p.rubro ?? 'Producto'} titulo={nombreProducto(p)} onCerrar={onCerrar} />
          <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 md:px-5">
            <ul className="divide-y divide-divisor rounded-xl border border-border">
              {depositos.map((d) => {
                const hay = stockDe(stock, p.id, d.empresa_id)
                const tr = sumaEn(enTrab, p.id, [d.empresa_id])
                const ca = sumaEn(camino, p.id, [d.empresa_id])
                return (
                  <li key={d.empresa_id} className="flex items-center gap-3 px-3 py-2.5">
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-foreground">{corto(d.nombre)}</span>
                      {(tr > 0 || ca > 0) && (
                        <span className="block text-xs text-muted-foreground">
                          {[tr > 0 && `${fmtCantidad(tr, p)} en trabajos`, ca > 0 && `${fmtCantidad(ca, p)} en camino`].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </span>
                    <span className={cn('text-base font-semibold tabular-nums', hay < 0 ? 'text-danger' : hay === 0 ? 'text-muted-foreground' : 'text-foreground')}>
                      {fmtCantidad(hay, p)}
                    </span>
                  </li>
                )
              })}
            </ul>

            <div>
              <p className={labelCls}>Últimos movimientos</p>
              <Recientes producto={p} movimientos={movimientos} nombreDep={nombreDep} onVer={onVer} />
            </div>
          </div>
          <div className="flex gap-2 border-t border-divisor px-4 py-3 max-sm:pb-[calc(12px+env(safe-area-inset-bottom))] sm:justify-end md:px-5">
            <Button variant="outline" onClick={() => onContar(p)} className="max-sm:h-12 max-sm:flex-1">Contar</Button>
            {p.activo && (
              <Button onClick={() => onLlevar(p)} className="max-sm:h-12 max-sm:flex-[2]">Llevar a un trabajo</Button>
            )}
          </div>
        </>
      )}
    </Hoja>
  )
}

function Recientes({ producto: p, movimientos, nombreDep, onVer }: { producto: AgroProducto; movimientos: AgroMovimiento[]; nombreDep: Map<string, string>; onVer: (m: AgroMovimiento) => void }) {
  const filas = ordenarRecientes(vigentes(movimientos).filter((m) => m.lineas.some((l) => l.producto_id === p.id))).slice(0, 8)
  if (!filas.length) return <p className="text-sm text-muted-foreground">Todavía no se movió.</p>
  return (
    <ul className="divide-y divide-divisor rounded-xl border border-border">
      {filas.map((m) => {
        const n = m.lineas.filter((l) => l.producto_id === p.id).reduce((a, l) => a + l.cantidad, 0)
        return (
          <li key={m.id}>
            <button type="button" onClick={() => onVer(m)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-hover">
              <span className="w-[72px] shrink-0 text-xs text-muted-foreground tabular-nums">{fmtFecha(m.fecha)}</span>
              <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                {TIPOS[m.tipo].corto}
                <span className="text-muted-foreground"> · {m.contraparte ?? nombreDep.get(m.empresa_id)}</span>
              </span>
              <span className={cn('shrink-0 text-sm tabular-nums', n < 0 ? 'text-texto-2' : 'text-success-text')}>
                {n > 0 ? '+' : n < 0 ? '−' : ''}
                {fmtCantidad(Math.abs(n), p)}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
