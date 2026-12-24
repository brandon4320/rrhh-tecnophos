'use client'

import { useMemo, useRef, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Paperclip, Plus, Trash } from '@phosphor-icons/react'
import { cn } from '@/lib/utils'
import { mensajeError } from '@/lib/errores'
import { createClient } from '@/lib/supabase/client'
import { subirAdjuntoAgro } from '@/lib/upload-client'
import { Button } from '@/components/ui/button'
import { Hoja, HojaCabecera } from '@/components/ui/hoja'
import { Etiquetas } from '@/components/ui/etiquetas'
import { hoyClave } from '@/modules/stock/reglas'
import { adb } from '@/modules/agroquimicos/db'
import {
  TIPOS, fmtCantidad, mensajeAgro, nombreProducto, parseCantidad, stockDe, tiposPara, unidadDe, validarAdjunto,
  type AgroDeposito, type AgroProducto, type TipoAlta,
} from '@/modules/agroquimicos/reglas'
import { inputCls, labelCls, segBtn } from '../stock/estilos'
import { corto } from './AgroquimicosClient'

const ACEPTA = 'image/*,application/pdf,.heic,.heif'

/** Botón que abre el selector de archivos (fotos o PDF, varios a la vez). */
export function ElegirArchivos({ onElegir, disabled, children }: { onElegir: (fs: File[]) => void; disabled?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        ref={ref}
        type="file"
        multiple
        accept={ACEPTA}
        className="hidden"
        onChange={(e) => {
          const fs = [...(e.target.files ?? [])]
          e.target.value = ''
          if (fs.length) onElegir(fs)
        }}
      />
      <Button type="button" variant="outline" disabled={disabled} onClick={() => ref.current?.click()}>
        <Paperclip /> {children}
      </Button>
    </>
  )
}

type Linea = { key: number; producto_id: string; cantidad: string }

const CARGADO: Record<TipoAlta, string> = {
  compra: 'Compra cargada',
  venta: 'Venta cargada',
  envio: 'Envío cargado: queda en tránsito hasta que lo reciban',
  salida: 'Salida cargada',
  ajuste: 'Ajuste cargado',
}

const CONTRAPARTE: Partial<Record<TipoAlta, { label: string; placeholder: string }>> = {
  compra: { label: 'Proveedor', placeholder: 'UPL, Gleba, Terramar…' },
  venta: { label: 'Cliente', placeholder: 'Empresa a la que se le vende' },
  salida: { label: 'Trabajo', placeholder: 'Barco, silo, cliente o lugar' },
}

interface Props {
  depositos: AgroDeposito[]
  mios: string[]
  productos: AgroProducto[]
  stock: Record<string, Record<string, number>>
  onCerrar: () => void
  onGuardado: () => void
}

/**
 * Compra, venta, envío, salida o ajuste. Se guarda en UNA llamada a agro_registrar (la base
 * valida quién compra, el depósito y, en el ajuste, calcula la diferencia contra el stock del
 * momento). Los comprobantes se suben después, porque cuelgan del movimiento ya guardado.
 */
export default function MovimientoHoja({ depositos, mios, productos, stock, onCerrar, onGuardado }: Props) {
  const [supabase] = useState(() => createClient())
  const propios = depositos.filter((d) => mios.includes(d.empresa_id))
  const [empresaId, setEmpresaId] = useState(propios[0]?.empresa_id ?? '')
  const deposito = propios.find((d) => d.empresa_id === empresaId) ?? null
  const tipos = tiposPara(deposito)
  const [tipoElegido, setTipo] = useState<TipoAlta>(tipos[0] ?? 'venta')
  // Si se cambia a un depósito que no compra, la compra elegida deja de valer.
  const tipo: TipoAlta = tipos.includes(tipoElegido) ? tipoElegido : tipos[0] ?? 'venta'
  const destinos = depositos.filter((d) => d.empresa_id !== empresaId)
  const [destinoElegido, setDestino] = useState('')
  const destinoId = destinos.some((d) => d.empresa_id === destinoElegido) ? destinoElegido : destinos[0]?.empresa_id ?? ''
  const [cab, setCab] = useState({ fecha: hoyClave(), contraparte: '', comprobante: '', notas: '' })
  const [conDevolucion, setConDevolucion] = useState(false)
  const [lineas, setLineas] = useState<Linea[]>([{ key: 1, producto_id: '', cantidad: '' }])
  const [archivos, setArchivos] = useState<File[]>([])
  const [guardando, setGuardando] = useState(false)
  const porId = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos])
  const sig = useRef(2)

  const ajuste = tipo === 'ajuste'
  const contra = CONTRAPARTE[tipo]
  const campo = (k: keyof typeof cab) => ({
    value: cab[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setCab((c) => ({ ...c, [k]: e.target.value })),
  })
  const cambiarLinea = (key: number, cambio: Partial<Linea>) => setLineas((ls) => ls.map((l) => (l.key === key ? { ...l, ...cambio } : l)))

  async function guardar() {
    const elegidas = lineas.filter((l) => l.producto_id)
    if (!cab.fecha) return toast.error('Poné la fecha.')
    if (contra && tipo !== 'salida' && !cab.contraparte.trim()) return toast.error(`Poné el ${contra.label.toLowerCase()}.`)
    if (new Set(elegidas.map((l) => l.producto_id)).size !== elegidas.length) return toast.error('Hay un producto cargado dos veces.')
    // En el ajuste vale contar 0 (se terminó); en el resto, al menos una cantidad.
    const conCantidad = elegidas.filter((l) => (ajuste ? l.cantidad.trim() !== '' : parseCantidad(l.cantidad) > 0))
    if (!conCantidad.length) return toast.error(ajuste ? 'Cargá lo contado de al menos un producto.' : 'Cargá la cantidad de al menos un producto.')

    setGuardando(true)
    try {
      const { data: id, error } = await adb(supabase).rpc('agro_registrar', {
        p: {
          tipo,
          empresa_id: empresaId,
          destino_id: tipo === 'envio' ? destinoId : null,
          fecha: cab.fecha,
          contraparte: contra ? cab.contraparte : null,
          comprobante: cab.comprobante,
          notas: cab.notas,
          con_devolucion: tipo === 'salida' ? conDevolucion : null,
          lineas: conCantidad.map((l) => ({ producto_id: l.producto_id, cantidad: parseCantidad(l.cantidad) })),
        },
      })
      if (error || !id) throw error ?? new Error('sin id')

      let fallas = 0
      for (const f of archivos) {
        try {
          await subirAdjuntoAgro(f, id as string)
        } catch (e) {
          fallas += 1
          toast.error(mensajeError(e, `subir "${f.name}"`))
        }
      }
      toast.success(CARGADO[tipo], {
        description: archivos.length && fallas ? `${archivos.length - fallas} de ${archivos.length} comprobantes adjuntados` : undefined,
      })
      onGuardado()
    } catch (e) {
      toast.error(mensajeAgro(e, 'guardar el movimiento'))
      setGuardando(false)
    }
  }

  return (
    <Hoja abierta onCerrar={onCerrar} etiqueta={{ id: 'hoja-agro-mov' }} ancho={600}>
      <HojaCabecera tituloId="hoja-agro-mov" rotulo="Agroquímicos" titulo={TIPOS[tipo].label} onCerrar={onCerrar} />
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 md:px-5">
        {propios.length > 1 && (
          <div>
            <p className={labelCls}>Depósito</p>
            <div className="inline-flex flex-wrap gap-1 rounded-[12px] bg-muted p-1" role="group" aria-label="Depósito">
              {propios.map((d) => (
                <button key={d.empresa_id} type="button" aria-pressed={d.empresa_id === empresaId} onClick={() => setEmpresaId(d.empresa_id)} className={segBtn(d.empresa_id === empresaId)}>
                  {corto(d.nombre)}
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <p className={labelCls}>Movimiento</p>
          <div className="inline-flex flex-wrap gap-1 rounded-[12px] bg-muted p-1" role="group" aria-label="Tipo de movimiento">
            {tipos.map((t) => (
              <button key={t} type="button" aria-pressed={t === tipo} onClick={() => setTipo(t)} className={segBtn(t === tipo)}>
                {TIPOS[t].corto}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="ag-fecha" className={labelCls}>Fecha</label>
            <input id="ag-fecha" type="date" className={inputCls} {...campo('fecha')} />
          </div>
          {tipo === 'envio' && (
            <div>
              <label htmlFor="ag-destino" className={labelCls}>Envía a</label>
              <select id="ag-destino" className={inputCls} value={destinoId} onChange={(e) => setDestino(e.target.value)}>
                {destinos.map((d) => <option key={d.empresa_id} value={d.empresa_id}>{corto(d.nombre)}</option>)}
              </select>
            </div>
          )}
          {contra && (
            <div className={cn(tipo === 'salida' && 'sm:col-span-1')}>
              <label htmlFor="ag-contra" className={labelCls}>{contra.label}</label>
              <input id="ag-contra" placeholder={contra.placeholder} className={inputCls} {...campo('contraparte')} />
            </div>
          )}
          {!ajuste && (
            <div>
              <label htmlFor="ag-comp" className={labelCls}>{tipo === 'compra' || tipo === 'venta' ? 'Factura / remito' : 'Remito'}</label>
              <input id="ag-comp" placeholder="Rto 0001-00001234" className={inputCls} {...campo('comprobante')} />
            </div>
          )}
        </div>

        {tipo === 'salida' && (
          <div>
            <p className={labelCls}>¿Hay devolución?</p>
            <div className="inline-flex gap-1 rounded-[12px] bg-muted p-1" role="group" aria-label="¿Hay devolución?">
              {[false, true].map((v) => (
                <button key={String(v)} type="button" aria-pressed={conDevolucion === v} onClick={() => setConDevolucion(v)} className={segBtn(conDevolucion === v)}>
                  {v ? 'Sí, puede volver' : 'No, se consume'}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[440px] text-sm">
            <thead>
              <tr className="border-b border-border bg-muted text-left text-xs font-semibold text-foreground">
                <th className="px-3 py-2 font-semibold">Producto</th>
                <th className="w-36 px-2 py-2 font-semibold">{ajuste ? 'Contado' : 'Cantidad'}</th>
                <th className="w-10" aria-label="Quitar" />
              </tr>
            </thead>
            <tbody>
              {lineas.map((l) => {
                const p = porId.get(l.producto_id)
                const actual = p ? stockDe(stock, p.id, empresaId) : 0
                return (
                  <tr key={l.key} className="border-b border-divisor last:border-0 align-top">
                    <td className="px-3 py-1.5">
                      <select aria-label="Producto" className={inputCls} value={l.producto_id} onChange={(e) => cambiarLinea(l.key, { producto_id: e.target.value })}>
                        <option value="">Elegí un producto</option>
                        {productos.map((x) => <option key={x.id} value={x.id}>{nombreProducto(x)}</option>)}
                      </select>
                      {p && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          En {corto(deposito?.nombre ?? '')}: {fmtCantidad(actual, p)}
                        </p>
                      )}
                    </td>
                    <td className="px-2 py-1.5">
                      <div className="relative">
                        <input
                          inputMode="decimal"
                          aria-label={ajuste ? 'Cantidad contada' : 'Cantidad'}
                          value={l.cantidad}
                          onChange={(e) => cambiarLinea(l.key, { cantidad: e.target.value.replace(/[^\d.,]/g, '') })}
                          className={cn(inputCls, 'pr-16 text-right tabular-nums')}
                        />
                        {p && <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">{unidadDe(p)}</span>}
                      </div>
                    </td>
                    <td className="py-1.5 pr-2">
                      <Button size="icon-sm" variant="ghost" aria-label="Quitar producto" disabled={lineas.length === 1} onClick={() => setLineas((ls) => ls.filter((x) => x.key !== l.key))}>
                        <Trash />
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <div className="border-t border-divisor px-3 py-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setLineas((ls) => [...ls, { key: sig.current++, producto_id: '', cantidad: '' }])}
              disabled={lineas.length >= productos.length}
            >
              <Plus /> Agregar producto
            </Button>
          </div>
        </div>

        <div className="space-y-2">
          <p className={labelCls}>Comprobantes</p>
          {archivos.length > 0 && (
            <ul className="flex flex-col gap-1 text-sm">
              {archivos.map((f, i) => (
                <li key={i} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate">{f.name}</span>
                  <button type="button" className="text-xs text-muted-foreground underline-offset-2 hover:underline" onClick={() => setArchivos((a) => a.filter((_, j) => j !== i))}>
                    quitar
                  </button>
                </li>
              ))}
            </ul>
          )}
          <ElegirArchivos
            disabled={guardando}
            onElegir={(fs) => {
              fs.map(validarAdjunto).filter((x): x is string => !!x).forEach((m) => toast.error(m))
              setArchivos((a) => [...a, ...fs.filter((f) => !validarAdjunto(f))])
            }}
          >
            Adjuntar factura, remito o foto
          </ElegirArchivos>
        </div>

        <div>
          <label htmlFor="ag-notas" className={labelCls}>Notas</label>
          <textarea id="ag-notas" rows={2} className={inputCls} {...campo('notas')} />
        </div>
      </div>
      <div className="flex justify-end gap-2 border-t border-divisor px-4 py-3 md:px-5">
        <Button variant="outline" onClick={onCerrar} disabled={guardando}>Cancelar</Button>
        <Button onClick={guardar} disabled={guardando || !deposito}>
          <Etiquetas actual={guardando ? 'Guardando…' : 'Guardar'} todas={['Guardando…', 'Guardar']} />
        </Button>
      </div>
    </Hoja>
  )
}
