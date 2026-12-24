'use client'

import clsx from 'clsx'
import {
  Archive, ArchiveRestore, ClipboardCheck, History, PackageMinus, PackagePlus, Pencil, Trash2,
} from 'lucide-react'
import type { EstadoVencimiento, StockItem, StockMovimiento } from '@/types'
import { fmtFechaAR } from '@/lib/fechas-ar'
import { EstadoPill } from '@/components/ui/estado-pill'
import { Hoja, HojaCabecera } from '@/components/ui/hoja'
import {
  ESTADO_STOCK_LABEL, TIPO_MOVIMIENTO_LABEL, compararMovimientosDesc, deltaDe, describirMovimiento, fmtCantidad, fmtMoneda, textoMinimo, type Prenda,
  type StockCalculado, type TipoMovimiento,
} from '@/modules/stock/reglas'
import { btnFila, colorStock } from './estilos'

/** Lo que se puede hacer con un ítem desde la vista. Siempre con el id de un ítem REAL. */
export interface AccionesItem {
  movimiento: (tipo: TipoMovimiento, itemId: string) => void
  editar: (item: StockItem) => void
  archivar: (item: StockItem) => void
  eliminar: (item: StockItem) => void
  eliminarMovimiento: (m: StockMovimiento) => void
}

export interface Datos {
  stock: Map<string, StockCalculado>
  estados: Map<string, EstadoVencimiento>
  movsPorItem: Map<string, StockMovimiento[]>
  ultimoPorItem: Map<string, StockMovimiento>
  canEdit: boolean
  onAbrir: (id: string) => void
  acciones: AccionesItem
}

const SIN_STOCK: StockCalculado = { stock: 0, movimientos: 0, ultimaCompra: null, valorizado: null }
const AVISO_NEGATIVO = 'Dio menos de cero: contá lo que hay'

/**
 * Fondo del cuadradito de un talle: el color es el estado (rojo sin stock, naranja en
 * el mínimo, gris en cero sin mínimo). Un negativo es rojo aunque no tenga mínimo:
 * siempre es un error de carga que hay que contar.
 */
function tonoTalle(estado: EstadoVencimiento | undefined, s: number): string {
  if (s < 0 || estado === 'vencido') return 'border-danger/25 bg-danger-subtle'
  if (estado === 'proximo') return 'border-warning/30 bg-warning-subtle'
  if (estado === 'sin_fecha') return 'border-border bg-muted'
  return 'border-border bg-card'
}

function ultimoTexto(m: StockMovimiento | undefined): string {
  return m ? `${fmtFechaAR(m.fecha)} · ${describirMovimiento(m)}` : 'Sin movimientos'
}

/**
 * Una prenda = una tarjeta con sus talles como cuadraditos (solo los que existen:
 * nada de celdas vacías). Cada cuadradito es UN ítem real con su id; el total de la
 * cabecera es solo un rótulo, nunca se mueve stock sobre él.
 * `visibles` = los talles que pasan el filtro (la tarjeta muestra solo esos).
 */
export function TarjetaPrenda({ prenda, visibles, ...d }: Datos & { prenda: Prenda<StockItem>; visibles: Set<string> }) {
  const todos = prenda.talles
  const stockDe = (it: StockItem) => d.stock.get(it.id)?.stock ?? 0
  const total = todos.reduce((a, t) => a + Math.max(0, stockDe(t.item)), 0)
  const enCero = todos.filter((t) => stockDe(t.item) <= 0).length
  const ultimo = todos
    .map((t) => d.ultimoPorItem.get(t.item.id))
    .filter((m): m is StockMovimiento => !!m)
    .sort(compararMovimientosDesc)[0]
  const archivada = todos.every((t) => t.item.activo === false)
  return (
    <article className={clsx('flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-tarjeta', archivada && 'opacity-60')}>
      <div className="min-w-0">
        <h3 className="truncate text-base font-semibold tracking-tight" title={prenda.base}>{prenda.base}</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {total} en total
          {enCero > 0 && <span className="text-danger"> · {enCero} {enCero === 1 ? 'talle' : 'talles'} sin stock</span>}
        </p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {todos.filter((t) => visibles.has(t.item.id)).map(({ talle, item }) => {
          const s = stockDe(item)
          const estado = d.estados.get(item.id)
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => d.onAbrir(item.id)}
              aria-label={`${item.nombre}: ${fmtCantidad(s, item.unidad)}`}
              title={[item.nombre, fmtCantidad(s, item.unidad), textoMinimo(item.stock_minimo, item.unidad)].filter(Boolean).join(' · ')}
              className={clsx(
                'grid min-w-[46px] justify-items-center gap-px rounded-[10px] border px-1.5 pt-1.5 pb-1 transition-[background-color,border-color,transform] hover:border-border-strong active:scale-[0.96]',
                tonoTalle(estado, s)
              )}
            >
              <small className="text-[11px] leading-tight text-muted-foreground">{talle}</small>
              <b className={clsx('text-base leading-tight font-semibold tabular-nums', s < 0 ? 'text-danger' : colorStock(estado))}>{fmtCantidad(s)}</b>
            </button>
          )
        })}
      </div>
      <p className="mt-auto truncate border-t border-divisor pt-2.5 text-xs text-muted-foreground" title={ultimoTexto(ultimo)}>{ultimoTexto(ultimo)}</p>
    </article>
  )
}

/** Un ítem sin talles (casco, guantes, insumos): tarjeta con el número grande. */
export function TarjetaItem({ item: it, ...d }: Datos & { item: StockItem }) {
  const s = d.stock.get(it.id)?.stock ?? 0
  const estado = d.estados.get(it.id) ?? 'vigente'
  const negativo = s < 0
  const activo = it.activo !== false
  return (
    <article className={clsx('flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-tarjeta', !activo && 'opacity-60')}>
      <div className="flex min-w-0 items-start gap-2">
        <h3 className="min-w-0 flex-1 truncate text-base font-semibold tracking-tight" title={it.notas ?? it.nombre}>{it.nombre}</h3>
        {!activo ? (
          <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">archivado</span>
        ) : negativo ? (
          <EstadoPill estado="vencido" label="Revisar" className="shrink-0" />
        ) : estado !== 'vigente' ? (
          <EstadoPill estado={estado} label={ESTADO_STOCK_LABEL[estado]} className="shrink-0" />
        ) : null}
      </div>
      <div className="flex items-center gap-3">
        <span className={clsx('text-[28px] leading-none font-semibold tracking-[-0.02em] tabular-nums', negativo ? 'text-danger' : colorStock(estado))}>{fmtCantidad(s)}</span>
        {it.unidad && <span className="text-sm text-muted-foreground">{it.unidad}</span>}
        <button
          type="button"
          onClick={() => d.onAbrir(it.id)}
          className="ml-auto inline-flex h-8 items-center rounded-[9px] border border-border-strong bg-card px-3 text-[13px] font-medium transition-[background-color,transform] hover:bg-muted active:scale-[0.97]"
        >
          {negativo && d.canEdit && activo ? 'Contar' : 'Ver'}
        </button>
      </div>
      <p className="mt-auto truncate border-t border-divisor pt-2.5 text-xs text-muted-foreground">
        {negativo ? AVISO_NEGATIVO : ultimoTexto(d.ultimoPorItem.get(it.id))}
      </p>
    </article>
  )
}

/** La hoja lateral de UN ítem: stock, acciones e historial. */
export function HojaItem({ item, onCerrar, ...d }: Datos & { item: StockItem | null; onCerrar: () => void }) {
  return (
    <Hoja abierta={!!item} onCerrar={onCerrar} etiqueta={{ id: 'hoja-item-titulo' }}>
      {item && (
        <>
          <HojaCabecera tituloId="hoja-item-titulo" rotulo={item.categoria ?? undefined} titulo={item.nombre} onCerrar={onCerrar} />
          <div className="flex-1 overflow-y-auto px-5 py-4">
            <FichaItem item={item} {...d} />
          </div>
        </>
      )}
    </Hoja>
  )
}

/** Acciones e historial de UN ítem (se abre al tocar una celda o una fila). */
function FichaItem({ item: it, stock, estados, movsPorItem, canEdit, acciones }: Datos & { item: StockItem }) {
  const s = stock.get(it.id) ?? SIN_STOCK
  const estado = estados.get(it.id)
  const historial = movsPorItem.get(it.id) ?? []
  const min = textoMinimo(it.stock_minimo, it.unidad)
  const activo = it.activo !== false

  const negativo = s.stock < 0
  const accion = 'inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[10px] text-sm font-semibold transition-[background-color,transform] active:scale-[0.97]'

  return (
    <div>
      <div className="mb-4 flex items-baseline gap-2">
        <span className={clsx('text-[34px] leading-none font-semibold tracking-[-0.02em] tabular-nums', negativo ? 'text-danger' : colorStock(estado))}>
          {fmtCantidad(s.stock)}
        </span>
        <span className="text-sm text-muted-foreground">{it.unidad ?? ''}</span>
        {min && <span className="ml-auto text-xs text-muted-foreground">{min}</span>}
      </div>
      {negativo && (
        <p className="mb-4 rounded-[10px] bg-danger-subtle px-3 py-2 text-sm text-danger-text">
          Se entregó más de lo que había cargado. Contá lo que hay y queda corregido.
        </p>
      )}
      {canEdit && (
        <>
          {activo && (
            <div className="mb-2 flex gap-2">
              <button
                type="button"
                onClick={() => acciones.movimiento(negativo ? 'ajuste' : 'consumo', it.id)}
                className={clsx(accion, 'bg-primary text-primary-foreground hover:bg-primary-hover')}
              >
                {negativo ? <ClipboardCheck className="size-4" strokeWidth={1.75} /> : <PackageMinus className="size-4" strokeWidth={1.75} />}
                {negativo ? 'Contar' : 'Entregar'}
              </button>
              <button type="button" onClick={() => acciones.movimiento('compra', it.id)} className={clsx(accion, 'border border-border-strong bg-card hover:bg-muted')}>
                <PackagePlus className="size-4" strokeWidth={1.75} />
                Ingresar
              </button>
              <button
                type="button"
                onClick={() => acciones.movimiento(negativo ? 'consumo' : 'ajuste', it.id)}
                className={clsx(accion, 'border border-border-strong bg-card hover:bg-muted')}
              >
                {negativo ? <PackageMinus className="size-4" strokeWidth={1.75} /> : <ClipboardCheck className="size-4" strokeWidth={1.75} />}
                {negativo ? 'Entregar' : 'Contar'}
              </button>
            </div>
          )}
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => acciones.editar(it)} className={btnFila}>
              <Pencil className="size-3.5" strokeWidth={1.75} />
              Editar ítem
            </button>
            <button type="button" onClick={() => acciones.archivar(it)} className={btnFila}>
              {activo ? <Archive className="size-3.5" strokeWidth={1.75} /> : <ArchiveRestore className="size-3.5" strokeWidth={1.75} />}
              {activo ? 'Archivar' : 'Restaurar'}
            </button>
            <button
              type="button"
              onClick={() => acciones.eliminar(it)}
              className={clsx(btnFila, 'ml-auto border-transparent text-danger/70 hover:bg-danger-subtle hover:text-danger')}
            >
              <Trash2 className="size-3.5" strokeWidth={1.75} />
              Eliminar
            </button>
          </div>
        </>
      )}

      <p className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <History className="size-3.5" strokeWidth={1.75} />
        Historial · {historial.length} {historial.length === 1 ? 'movimiento' : 'movimientos'}
        {s.valorizado != null && ` · valorizado ${fmtMoneda(s.valorizado)}`}
      </p>
      {historial.length === 0 ? (
        <p className="py-2 text-xs text-muted-foreground">Sin movimientos todavía.</p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
          {historial.slice(0, 30).map((m) => {
            const delta = deltaDe(m)
            return (
              <li key={m.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                <span className="w-12 shrink-0 text-xs tabular-nums text-muted-foreground">{fmtFechaAR(m.fecha)}</span>
                <span className="w-16 shrink-0 text-xs text-muted-foreground">{TIPO_MOVIMIENTO_LABEL[m.tipo as TipoMovimiento] ?? m.tipo}</span>
                <span className="w-10 shrink-0 text-right font-medium tabular-nums">
                  {delta > 0 ? '+' : ''}{fmtCantidad(delta)}
                </span>
                <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                  {[
                    m.tipo === 'consumo' ? (m.notas ? `a ${m.notas}` : null) : m.notas,
                    m.proveedor,
                    m.precio_unitario != null ? `${fmtMoneda(m.precio_unitario)}/${it.unidad}` : null,
                    m.precio_unitario != null ? `total ${fmtMoneda(m.precio_unitario * Math.abs(m.cantidad))}` : null,
                    m.comprobante ? `comp. ${m.comprobante}` : null,
                  ].filter(Boolean).join(' · ')}
                </span>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => acciones.eliminarMovimiento(m)}
                    title="Eliminar movimiento"
                    aria-label="Eliminar movimiento"
                    className="text-danger/60 hover:text-danger"
                  >
                    <Trash2 className="size-3.5" strokeWidth={1.75} />
                  </button>
                )}
              </li>
            )
          })}
          {historial.length > 30 && (
            <li className="px-4 py-2 text-center text-xs text-muted-foreground">… y {historial.length - 30} más (en la pestaña Movimientos)</li>
          )}
        </ul>
      )}
    </div>
  )
}
