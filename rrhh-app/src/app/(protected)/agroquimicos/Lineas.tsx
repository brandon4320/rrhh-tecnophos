'use client'

import { useRef } from 'react'
import { Minus, Plus, Trash } from '@phosphor-icons/react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { aTexto, nombreProducto, parseCantidad, redondear, unidadDe, type AgroProducto } from '@/modules/agroquimicos/reglas'
import { inputCls, labelCls } from '../stock/estilos'

export type Linea = { key: number; producto_id: string; cantidad: string }

/** Campo de cantidad con − y + a los costados (toques de 44 en el celular) y la unidad adentro. */
export function Cantidad({
  valor, onCambio, producto, etiqueta, max, paso = 1, autoFocus,
}: {
  valor: string
  onCambio: (v: string) => void
  producto: Pick<AgroProducto, 'unidad' | 'envase'> | null
  etiqueta: string
  max?: number
  paso?: number
  autoFocus?: boolean
}) {
  const n = parseCantidad(valor)
  const fijar = (x: number) => onCambio(aTexto(redondear(Math.max(0, max === undefined ? x : Math.min(max, x)))) || '0')
  return (
    <div className="flex items-stretch gap-1">
      <Button type="button" variant="outline" size="icon" aria-label={`Restar a ${etiqueta}`} disabled={n <= 0} onClick={() => fijar(n - paso)} className="max-sm:size-12">
        <Minus />
      </Button>
      <div className="relative min-w-0 flex-1">
        <input
          inputMode="decimal"
          aria-label={etiqueta}
          value={valor}
          autoFocus={autoFocus}
          onChange={(e) => onCambio(e.target.value.replace(/[^\d.,]/g, ''))}
          onFocus={(e) => e.target.select()}
          className={cn(inputCls, 'pr-16 text-right tabular-nums')}
        />
        {producto && (
          <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">{unidadDe(producto, n)}</span>
        )}
      </div>
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label={`Sumar a ${etiqueta}`}
        disabled={max !== undefined && n >= max}
        onClick={() => fijar(n + paso)}
        className="max-sm:size-12"
      >
        <Plus />
      </Button>
    </div>
  )
}

/**
 * Productos de un movimiento: cada línea es un producto y su cantidad, apilados en el celular
 * (nada se desliza de costado). `ayuda` dice debajo del producto cuánto hay o cuánto queda.
 */
export function Lineas({
  productos, lineas, onCambio, rotulo, ayuda,
}: {
  productos: AgroProducto[]
  lineas: Linea[]
  onCambio: (ls: Linea[]) => void
  rotulo: string
  ayuda?: (p: AgroProducto, cantidad: number) => { texto: string; mal?: boolean } | null
}) {
  const sig = useRef(Math.max(0, ...lineas.map((l) => l.key)) + 1)
  const porId = new Map(productos.map((p) => [p.id, p]))
  const cambiar = (key: number, cambio: Partial<Linea>) => onCambio(lineas.map((l) => (l.key === key ? { ...l, ...cambio } : l)))
  const usados = new Set(lineas.map((l) => l.producto_id).filter(Boolean))

  return (
    <div>
      <p className={labelCls}>Productos</p>
      <ul className="divide-y divide-divisor rounded-xl border border-border">
        {lineas.map((l, i) => {
          const p = porId.get(l.producto_id) ?? null
          const a = p ? ayuda?.(p, parseCantidad(l.cantidad)) : null
          return (
            <li key={l.key} className="grid gap-2 p-3 sm:grid-cols-[minmax(0,1fr)_13rem] sm:items-start">
              <div className="flex min-w-0 items-start gap-1">
                <div className="min-w-0 flex-1">
                  <select
                    aria-label={`Producto ${i + 1}`}
                    className={inputCls}
                    value={l.producto_id}
                    onChange={(e) => cambiar(l.key, { producto_id: e.target.value })}
                  >
                    <option value="">Elegí un producto</option>
                    {productos.map((x) => (
                      <option key={x.id} value={x.id} disabled={x.id !== l.producto_id && usados.has(x.id)}>
                        {nombreProducto(x)}
                      </option>
                    ))}
                  </select>
                  {a && <p className={cn('mt-1 text-xs', a.mal ? 'font-medium text-danger-text' : 'text-muted-foreground')}>{a.texto}</p>}
                </div>
                {lineas.length > 1 && (
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label="Quitar producto"
                    onClick={() => onCambio(lineas.filter((x) => x.key !== l.key))}
                    className="max-sm:size-12 sm:hidden"
                  >
                    <Trash />
                  </Button>
                )}
              </div>
              <div className="flex items-start gap-1">
                <div className="min-w-0 flex-1">
                  <Cantidad valor={l.cantidad} onCambio={(v) => cambiar(l.key, { cantidad: v })} producto={p} etiqueta={`${rotulo} de ${p?.nombre ?? `producto ${i + 1}`}`} />
                </div>
                {lineas.length > 1 && (
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label="Quitar producto"
                    onClick={() => onCambio(lineas.filter((x) => x.key !== l.key))}
                    className="max-sm:hidden"
                  >
                    <Trash />
                  </Button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      {lineas.length < productos.length && (
        <Button type="button" size="sm" variant="ghost" className="mt-1" onClick={() => onCambio([...lineas, { key: sig.current++, producto_id: '', cantidad: '' }])}>
          <Plus /> Agregar producto
        </Button>
      )}
    </div>
  )
}

/** Valida las líneas: sin repetidos y al menos una con cantidad. Devuelve el error o las líneas listas. */
export function lineasListas(lineas: Linea[], permitirCero = false): string | { producto_id: string; cantidad: number }[] {
  const elegidas = lineas.filter((l) => l.producto_id)
  if (new Set(elegidas.map((l) => l.producto_id)).size !== elegidas.length) return 'Hay un producto cargado dos veces.'
  const con = elegidas.filter((l) => (permitirCero ? l.cantidad.trim() !== '' : parseCantidad(l.cantidad) > 0))
  if (!con.length) return permitirCero ? 'Cargá lo contado de al menos un producto.' : 'Cargá la cantidad de al menos un producto.'
  return con.map((l) => ({ producto_id: l.producto_id, cantidad: parseCantidad(l.cantidad) }))
}

/** Lo escrito antes, para que el navegador lo ofrezca al tipear. */
export function Sugerencias({ id, valores }: { id: string; valores?: string[] }) {
  if (!valores?.length) return null
  return (
    <datalist id={id}>
      {valores.map((v) => <option key={v} value={v} />)}
    </datalist>
  )
}
