'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Flask, MagnifyingGlass, Paperclip, Plus, Truck, WarningCircle, Wrench } from '@phosphor-icons/react'
import { cn } from '@/lib/utils'
import { coincide } from '@/lib/texto'
import { Button } from '@/components/ui/button'
import { SegmentedLocal } from '@/components/ui/segmented-local'
import {
  ESTADOS, TIPOS, afuera, calcularStock, cierresPorReferencia, estadoMovimiento, fmtCantidad, fmtFecha, fmtNumero,
  ordenarRecientes, pendientes, stockDe, textoBuscable, unidadDe,
  type AgroDeposito, type AgroMovimiento, type AgroProducto, type EstadoMovimiento, type TipoMovimiento,
} from '@/modules/agroquimicos/reglas'
import { inputCls } from '../stock/estilos'
import MovimientoHoja from './MovimientoHoja'
import CerrarHoja from './CerrarHoja'
import DetalleHoja from './DetalleHoja'
import ProductosHoja from './ProductosHoja'

const PAGINA = 80

interface Props {
  depositos: AgroDeposito[]
  /** Depósitos que esta persona opera (perfiles.agro_empresas). */
  mios: string[]
  productos: AgroProducto[]
  movimientos: AgroMovimiento[]
  autores: Record<string, string>
}

export default function AgroquimicosClient({ depositos, mios, productos, movimientos, autores }: Props) {
  const router = useRouter()
  const [cargando, setCargando] = useState(false)
  const [cerrando, setCerrando] = useState<AgroMovimiento | null>(null)
  const [viendo, setViendo] = useState<AgroMovimiento | null>(null)
  const [catalogo, setCatalogo] = useState(false)

  const propios = useMemo(() => depositos.filter((d) => mios.includes(d.empresa_id)), [depositos, mios])
  const nombreDep = useMemo(() => new Map(depositos.map((d) => [d.empresa_id, corto(d.nombre)])), [depositos])
  const porId = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos])
  const stock = useMemo(() => calcularStock(movimientos), [movimientos])
  const cierres = useMemo(() => cierresPorReferencia(movimientos), [movimientos])
  const fuera = useMemo(() => afuera(movimientos), [movimientos])

  // Lo que espera una acción de ESTA persona: envíos que llegan a uno de sus depósitos y
  // salidas con devolución de sus depósitos.
  const espera = useMemo(() => {
    const p = pendientes(movimientos)
    return {
      recibir: p.envios.filter((m) => m.destino_id && mios.includes(m.destino_id)),
      enCamino: p.envios.filter((m) => mios.includes(m.empresa_id) && !(m.destino_id && mios.includes(m.destino_id))),
      devolver: p.salidas.filter((m) => mios.includes(m.empresa_id)),
    }
  }, [movimientos, mios])

  const listo = () => router.refresh()

  return (
    <div className="px-4 pt-2 pb-8 md:px-7 md:pt-5 md:pb-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.02em]">Agroquímicos</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">{propios.map((d) => corto(d.nombre)).join(' · ')}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setCatalogo(true)}>
            <Flask /> Productos
          </Button>
          <Button onClick={() => setCargando(true)}>
            <Plus weight="bold" /> Cargar movimiento
          </Button>
        </div>
      </div>

      {(espera.recibir.length > 0 || espera.devolver.length > 0 || espera.enCamino.length > 0) && (
        <section aria-label="Pendientes" className="mt-5 grid gap-3 lg:grid-cols-2">
          {espera.recibir.length > 0 && (
            <Pendientes
              titulo="Para recibir"
              icono={<Truck size={18} />}
              filas={espera.recibir}
              texto={(m) => `${nombreDep.get(m.empresa_id)} → ${nombreDep.get(m.destino_id!)}`}
              accion="Recibir"
              onAccion={setCerrando}
              onVer={setViendo}
              porId={porId}
            />
          )}
          {espera.devolver.length > 0 && (
            <Pendientes
              titulo="En trabajos, con devolución"
              icono={<Wrench size={18} />}
              filas={espera.devolver}
              texto={(m) => `${nombreDep.get(m.empresa_id)}${m.contraparte ? ` · ${m.contraparte}` : ''}`}
              accion="Cargar devolución"
              onAccion={setCerrando}
              onVer={setViendo}
              porId={porId}
            />
          )}
          {espera.enCamino.length > 0 && (
            <Pendientes
              titulo="Enviados, sin recibir"
              icono={<ArrowRight size={18} />}
              filas={espera.enCamino}
              texto={(m) => `${nombreDep.get(m.empresa_id)} → ${nombreDep.get(m.destino_id!)}`}
              onVer={setViendo}
              porId={porId}
            />
          )}
        </section>
      )}

      <SegmentedLocal
        className="mt-6"
        inicial="stock"
        tabs={[
          {
            key: 'stock',
            label: 'Stock',
            content: <TablaStock depositos={propios} productos={productos} stock={stock} fuera={fuera} />,
          },
          {
            key: 'movimientos',
            label: 'Movimientos',
            content: (
              <Libro
                movimientos={movimientos}
                depositos={depositos}
                mios={mios}
                nombreDep={nombreDep}
                porId={porId}
                cierres={cierres}
                autores={autores}
                onVer={setViendo}
              />
            ),
          },
        ]}
      />

      {cargando && (
        <MovimientoHoja
          depositos={depositos}
          mios={mios}
          productos={productos.filter((p) => p.activo)}
          stock={stock}
          onCerrar={() => setCargando(false)}
          onGuardado={() => {
            setCargando(false)
            listo()
          }}
        />
      )}
      {cerrando && (
        <CerrarHoja
          movimiento={cerrando}
          nombreDep={nombreDep}
          porId={porId}
          onCerrar={() => setCerrando(null)}
          onGuardado={() => {
            setCerrando(null)
            listo()
          }}
        />
      )}
      <DetalleHoja
        movimiento={viendo}
        cierre={viendo ? cierres.get(viendo.id) ?? null : null}
        referencia={viendo?.referencia_id ? movimientos.find((m) => m.id === viendo.referencia_id) ?? null : null}
        estado={viendo ? estadoMovimiento(viendo, cierres) : null}
        mios={mios}
        nombreDep={nombreDep}
        porId={porId}
        autores={autores}
        onCerrar={() => setViendo(null)}
        onCambio={listo}
        onCerrarPendiente={(m) => {
          setViendo(null)
          setCerrando(m)
        }}
        onVer={setViendo}
      />
      <ProductosHoja abierta={catalogo} productos={productos} onCerrar={() => setCatalogo(false)} onCambio={listo} />
    </div>
  )
}

/** "Tecnophos Bahía Blanca" → "Bahía Blanca" (las tres son de Tecnophos). */
export function corto(nombre: string): string {
  return nombre.replace(/^tecnophos\s+/i, '')
}

/** Resumen de las líneas de un movimiento: "Quickphos · 4 tarros, Kurafos 50 · 2 bidones". */
export function resumenLineas(m: AgroMovimiento, porId: Map<string, AgroProducto>, max = 3): string {
  const partes = m.lineas.map((l) => {
    const p = porId.get(l.producto_id)
    return p ? `${p.nombre} · ${fmtCantidad(Math.abs(l.cantidad), p)}` : `${fmtNumero(Math.abs(l.cantidad))}`
  })
  if (!partes.length) return 'Sin cantidades'
  return partes.length > max ? `${partes.slice(0, max).join(', ')} y ${partes.length - max} más` : partes.join(', ')
}

function Pendientes({
  titulo, icono, filas, texto, accion, onAccion, onVer, porId,
}: {
  titulo: string
  icono: React.ReactNode
  filas: AgroMovimiento[]
  texto: (m: AgroMovimiento) => string
  accion?: string
  onAccion?: (m: AgroMovimiento) => void
  onVer: (m: AgroMovimiento) => void
  porId: Map<string, AgroProducto>
}) {
  return (
    <div className="rounded-2xl border border-border bg-card px-5 py-4 shadow-tarjeta">
      <h2 className="flex items-center gap-2 text-base font-semibold tracking-tight">
        <span className="text-muted-foreground">{icono}</span>
        {titulo}
        <span className="text-sm font-normal text-muted-foreground tabular-nums">{filas.length}</span>
      </h2>
      <ul className="mt-2 divide-y divide-divisor">
        {filas.map((m) => (
          <li key={m.id} className="flex items-center gap-3 py-2">
            <button type="button" onClick={() => onVer(m)} className="min-w-0 flex-1 text-left">
              <p className="truncate text-sm font-medium text-foreground">{texto(m)}</p>
              <p className="truncate text-xs text-muted-foreground">
                {fmtFecha(m.fecha)} · {resumenLineas(m, porId, 2)}
              </p>
            </button>
            {accion && onAccion && (
              <Button size="sm" variant="outline" onClick={() => onAccion(m)}>
                {accion}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

function Cifra({ n, p, fuerte }: { n: number; p: AgroProducto; fuerte?: boolean }) {
  if (n === 0) return <span className="text-muted-foreground">0</span>
  if (n < 0) {
    return (
      <span className="inline-flex items-center gap-1 font-medium text-danger" title="Stock negativo: falta cargar una compra o un conteo">
        <WarningCircle size={14} weight="fill" aria-hidden />
        {fmtNumero(n)}
        <span className="sr-only">(negativo)</span>
      </span>
    )
  }
  return (
    <span className={cn('text-foreground', fuerte && 'font-semibold')}>
      {fmtNumero(n)} <span className="text-xs font-normal text-muted-foreground">{unidadDe(p, n)}</span>
    </span>
  )
}

function TablaStock({
  depositos, productos, stock, fuera,
}: {
  depositos: AgroDeposito[]
  productos: AgroProducto[]
  stock: Record<string, Record<string, number>>
  fuera: { transito: Record<string, number>; trabajo: Record<string, number> }
}) {
  const [q, setQ] = useState('')
  const [rubro, setRubro] = useState<string | null>(null)
  const rubros = useMemo(() => [...new Set(productos.map((p) => p.rubro).filter((r): r is string => !!r))].sort(), [productos])
  const hayTransito = Object.keys(fuera.transito).length > 0
  const hayTrabajo = Object.keys(fuera.trabajo).length > 0

  // Un producto archivado sigue a la vista mientras tenga stock, algo afuera o un negativo.
  const filas = productos.filter((p) => {
    const algo = depositos.some((d) => stockDe(stock, p.id, d.empresa_id) !== 0) || fuera.transito[p.id] || fuera.trabajo[p.id]
    if (!p.activo && !algo) return false
    if (rubro && p.rubro !== rubro) return false
    return !q.trim() || coincide(q, p.nombre, p.presentacion, p.rubro)
  })

  return (
    <div className="mt-4 rounded-2xl border border-border bg-card shadow-tarjeta">
      <div className="flex flex-wrap items-center gap-2 border-b border-divisor px-4 py-3">
        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <MagnifyingGlass size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar producto" aria-label="Buscar producto" className={cn(inputCls, 'pl-9')} />
        </div>
        {rubros.length > 1 && (
          <div className="flex flex-wrap gap-1" role="group" aria-label="Rubro">
            {[null, ...rubros].map((r) => (
              <button
                key={r ?? 'todos'}
                type="button"
                aria-pressed={rubro === r}
                onClick={() => setRubro(r)}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                  rubro === r ? 'border-transparent bg-accent text-accent-foreground' : 'border-border text-texto-2 hover:bg-muted'
                )}
              >
                {r ?? 'Todos'}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
              <th className="px-4 py-2.5 font-medium">Producto</th>
              {depositos.map((d) => (
                <th key={d.empresa_id} className="px-3 py-2.5 text-right font-medium">{corto(d.nombre)}</th>
              ))}
              {hayTransito && <th className="px-3 py-2.5 text-right font-medium">En tránsito</th>}
              {hayTrabajo && <th className="px-3 py-2.5 text-right font-medium">En trabajos</th>}
              {depositos.length > 1 && <th className="px-4 py-2.5 text-right font-medium">Total</th>}
            </tr>
          </thead>
          <tbody>
            {filas.length === 0 ? (
              <tr>
                <td colSpan={depositos.length + 4} className="px-4 py-8 text-center text-muted-foreground">
                  {productos.length ? 'Ningún producto coincide.' : 'Todavía no hay productos: cargalos desde Productos.'}
                </td>
              </tr>
            ) : (
              filas.map((p) => {
                const total = depositos.reduce((a, d) => a + stockDe(stock, p.id, d.empresa_id), 0)
                return (
                  <tr key={p.id} className="border-b border-divisor last:border-0 hover:bg-hover">
                    <td className="px-4 py-2.5">
                      <p className={cn('font-medium text-foreground', !p.activo && 'text-muted-foreground')}>
                        {p.nombre}
                        {!p.activo && <span className="ml-2 text-xs font-normal">archivado</span>}
                      </p>
                      {p.presentacion && <p className="text-xs text-muted-foreground">{p.presentacion}</p>}
                    </td>
                    {depositos.map((d) => (
                      <td key={d.empresa_id} className="px-3 py-2.5 text-right tabular-nums">
                        <Cifra n={stockDe(stock, p.id, d.empresa_id)} p={p} />
                      </td>
                    ))}
                    {hayTransito && (
                      <td className="px-3 py-2.5 text-right text-texto-2 tabular-nums">{fuera.transito[p.id] ? fmtNumero(fuera.transito[p.id]) : '—'}</td>
                    )}
                    {hayTrabajo && (
                      <td className="px-3 py-2.5 text-right text-texto-2 tabular-nums">{fuera.trabajo[p.id] ? fmtNumero(fuera.trabajo[p.id]) : '—'}</td>
                    )}
                    {depositos.length > 1 && (
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        <Cifra n={Math.round(total * 1000) / 1000} p={p} fuerte />
                      </td>
                    )}
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

const TONO_ESTADO: Record<Exclude<EstadoMovimiento, null>, string> = {
  anulado: 'bg-muted text-muted-foreground',
  en_transito: 'bg-warning-subtle text-warning-text',
  en_trabajo: 'bg-warning-subtle text-warning-text',
  recibido: 'bg-success-subtle text-success-text',
  cerrada: 'bg-success-subtle text-success-text',
}

function Libro({
  movimientos, depositos, mios, nombreDep, porId, cierres, autores, onVer,
}: {
  movimientos: AgroMovimiento[]
  depositos: AgroDeposito[]
  mios: string[]
  nombreDep: Map<string, string>
  porId: Map<string, AgroProducto>
  cierres: Map<string, AgroMovimiento>
  autores: Record<string, string>
  onVer: (m: AgroMovimiento) => void
}) {
  const [q, setQ] = useState('')
  const [dep, setDep] = useState<string>('todos')
  const [tipo, setTipo] = useState<TipoMovimiento | 'todos'>('todos')
  const [cuantos, setCuantos] = useState(PAGINA)

  const filas = useMemo(
    () =>
      ordenarRecientes(movimientos)
        .filter((m) => dep === 'todos' || m.empresa_id === dep || m.destino_id === dep)
        .filter((m) => tipo === 'todos' || m.tipo === tipo)
        .filter((m) => !q.trim() || coincide(q, ...textoBuscable(m, porId))),
    [movimientos, dep, tipo, q, porId]
  )
  const visibles = depositos.filter((d) => mios.includes(d.empresa_id))

  return (
    <div className="mt-4 rounded-2xl border border-border bg-card shadow-tarjeta">
      <div className="flex flex-wrap items-center gap-2 border-b border-divisor px-4 py-3">
        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <MagnifyingGlass size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            value={q}
            onChange={(e) => { setQ(e.target.value); setCuantos(PAGINA) }}
            placeholder="Buscar proveedor, cliente, remito, producto"
            aria-label="Buscar movimientos"
            className={cn(inputCls, 'pl-9')}
          />
        </div>
        {visibles.length > 1 && (
          <select aria-label="Depósito" value={dep} onChange={(e) => { setDep(e.target.value); setCuantos(PAGINA) }} className={cn(inputCls, 'w-auto')}>
            <option value="todos">Todos los depósitos</option>
            {visibles.map((d) => <option key={d.empresa_id} value={d.empresa_id}>{corto(d.nombre)}</option>)}
          </select>
        )}
        <select aria-label="Tipo" value={tipo} onChange={(e) => { setTipo(e.target.value as TipoMovimiento | 'todos'); setCuantos(PAGINA) }} className={cn(inputCls, 'w-auto')}>
          <option value="todos">Todos los tipos</option>
          {(Object.keys(TIPOS) as TipoMovimiento[]).map((t) => <option key={t} value={t}>{TIPOS[t].corto}</option>)}
        </select>
      </div>

      {filas.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">
          {movimientos.length ? 'Ningún movimiento coincide.' : 'Todavía no hay movimientos. El stock arranca en cero.'}
        </p>
      ) : (
        <ul className="divide-y divide-divisor">
          {filas.slice(0, cuantos).map((m) => {
            const estado = estadoMovimiento(m, cierres)
            const lugar = m.tipo === 'envio' ? `${nombreDep.get(m.empresa_id)} → ${nombreDep.get(m.destino_id!)}` : nombreDep.get(m.empresa_id)
            return (
              <li key={m.id}>
                <button type="button" onClick={() => onVer(m)} className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-hover">
                  <span className="w-[76px] shrink-0 pt-0.5 text-xs text-muted-foreground tabular-nums">{fmtFecha(m.fecha)}</span>
                  <span className="min-w-0 flex-1">
                    <span className={cn('flex flex-wrap items-center gap-x-2 gap-y-1 text-sm', m.anulado_at && 'text-muted-foreground line-through')}>
                      <span className="font-semibold text-foreground">{TIPOS[m.tipo].corto}</span>
                      <span className="text-texto-2">{lugar}</span>
                      {m.contraparte && <span className="text-texto-2">· {m.contraparte}</span>}
                      {m.tipo === 'salida' && <span className="text-xs text-muted-foreground">{m.con_devolucion ? 'con devolución' : 'consumo'}</span>}
                    </span>
                    <span className={cn('mt-0.5 block truncate text-xs text-muted-foreground', m.anulado_at && 'line-through')}>{resumenLineas(m, porId)}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    {m.adjuntos > 0 && (
                      <span className="inline-flex items-center gap-0.5 text-xs text-muted-foreground" title="Comprobantes">
                        <Paperclip size={14} aria-hidden /> {m.adjuntos}
                      </span>
                    )}
                    {estado && <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', TONO_ESTADO[estado])}>{ESTADOS[estado]}</span>}
                    {m.created_by && autores[m.created_by] && <span className="hidden text-xs text-muted-foreground md:inline">{autores[m.created_by]}</span>}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {filas.length > cuantos && (
        <div className="border-t border-divisor px-4 py-3 text-center">
          <Button variant="ghost" size="sm" onClick={() => setCuantos((c) => c + PAGINA)}>
            Ver más ({filas.length - cuantos})
          </Button>
        </div>
      )}
    </div>
  )
}
