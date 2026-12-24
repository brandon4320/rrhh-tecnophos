'use client'

import { useRef, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Paperclip } from '@phosphor-icons/react'
import { mensajeError } from '@/lib/errores'
import { createClient } from '@/lib/supabase/client'
import { subirAdjuntoAgro } from '@/lib/upload-client'
import { Button } from '@/components/ui/button'
import { Hoja, HojaCabecera } from '@/components/ui/hoja'
import { Etiquetas } from '@/components/ui/etiquetas'
import { hoyClave } from '@/modules/stock/reglas'
import { adb } from '@/modules/agroquimicos/db'
import {
  TIPOS, fmtCantidad, mensajeAgro, stockDe, tiposPara, validarAdjunto,
  type AgroDeposito, type AgroProducto, type TipoAlta,
} from '@/modules/agroquimicos/reglas'
import { inputCls, labelCls, segBtn } from '../stock/estilos'
import { corto } from './AgroquimicosClient'
import { Lineas, Sugerencias, lineasListas, type Linea } from './Lineas'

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

const CARGADO: Record<TipoAlta, string> = {
  compra: 'Compra cargada',
  venta: 'Venta cargada',
  envio: 'Envío cargado: queda en camino hasta que lo reciban',
  salida: 'Salida cargada',
  ajuste: 'Conteo cargado',
}

const ROTULO: Record<TipoAlta, string> = {
  compra: 'Compra a proveedor',
  venta: 'Venta',
  envio: 'Envío a otra sede',
  salida: 'Salida',
  ajuste: 'Contar',
}

const CONTRAPARTE: Partial<Record<TipoAlta, { label: string; placeholder: string }>> = {
  compra: { label: 'Proveedor', placeholder: 'UPL, Gleba, Terramar…' },
  venta: { label: 'Cliente', placeholder: 'Empresa a la que se le vende' },
}

interface Props {
  depositos: AgroDeposito[]
  mios: string[]
  productos: AgroProducto[]
  stock: Record<string, Record<string, number>>
  /** Qué se puede cargar en esta hoja: Entrada = compra; Salida = venta y envío; Contar = ajuste. */
  tipos: TipoAlta[]
  titulo: string
  depositoInicial?: string | null
  productoInicial?: string | null
  sugerencias?: { compra: string[]; venta: string[] }
  /** Carga inicial: todos los productos ya listados, se completa solo lo que hay. */
  todos?: boolean
  onCerrar: () => void
  onGuardado: () => void
}

/**
 * Compra, venta, envío o conteo. Se guarda en UNA llamada a agro_registrar (la base valida
 * quién compra, el depósito y, en el conteo, calcula la diferencia contra el stock del
 * momento). Los comprobantes se suben después, porque cuelgan del movimiento ya guardado.
 */
export default function MovimientoHoja({ depositos, mios, productos, stock, tipos: permitidos, titulo, depositoInicial, productoInicial, sugerencias, todos, onCerrar, onGuardado }: Props) {
  const [supabase] = useState(() => createClient())
  // Solo los depósitos de la persona donde se puede cargar alguno de estos tipos (Necochea no compra).
  const propios = depositos.filter((d) => mios.includes(d.empresa_id) && tiposPara(d).some((t) => permitidos.includes(t)))
  const [empresaElegida, setEmpresaId] = useState(depositoInicial ?? '')
  const empresaId = propios.some((d) => d.empresa_id === empresaElegida) ? empresaElegida : propios[0]?.empresa_id ?? ''
  const deposito = propios.find((d) => d.empresa_id === empresaId) ?? null
  const tipos = tiposPara(deposito).filter((t) => permitidos.includes(t))
  const [tipoElegido, setTipo] = useState<TipoAlta>(permitidos[0])
  const tipo: TipoAlta = tipos.includes(tipoElegido) ? tipoElegido : tipos[0] ?? permitidos[0]
  const destinos = depositos.filter((d) => d.empresa_id !== empresaId)
  const [destinoElegido, setDestino] = useState('')
  const destinoId = destinos.some((d) => d.empresa_id === destinoElegido) ? destinoElegido : destinos[0]?.empresa_id ?? ''
  const [cab, setCab] = useState({ fecha: hoyClave(), contraparte: '', comprobante: '', notas: '' })
  const [lineas, setLineas] = useState<Linea[]>(() =>
    todos && productos.length ? productos.map((p, i) => ({ key: i + 1, producto_id: p.id, cantidad: '' })) : [{ key: 1, producto_id: productoInicial ?? '', cantidad: '' }]
  )
  const [archivos, setArchivos] = useState<File[]>([])
  const [guardando, setGuardando] = useState(false)

  const ajuste = tipo === 'ajuste'
  const sale = tipo === 'venta' || tipo === 'envio'
  const contra = CONTRAPARTE[tipo]
  const campo = (k: keyof typeof cab) => ({
    value: cab[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setCab((c) => ({ ...c, [k]: e.target.value })),
  })

  async function guardar() {
    if (!cab.fecha) return toast.error('Poné la fecha.')
    if (contra && !cab.contraparte.trim()) return toast.error(`Poné el ${contra.label.toLowerCase()}.`)
    // En el conteo vale contar 0 (se terminó); en el resto, al menos una cantidad.
    const listas = lineasListas(lineas, ajuste)
    if (typeof listas === 'string') return toast.error(listas)

    setGuardando(true)
    try {
      const { data: id, error } = await adb(supabase).rpc('agro_registrar', {
        p: {
          tipo,
          empresa_id: empresaId,
          destino_id: tipo === 'envio' ? destinoId : null,
          fecha: cab.fecha,
          contraparte: contra ? cab.contraparte : null,
          comprobante: ajuste ? null : cab.comprobante,
          notas: cab.notas,
          con_devolucion: null,
          lineas: listas,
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
    <Hoja abierta onCerrar={onCerrar} etiqueta={{ id: 'hoja-agro-mov' }} ancho={560}>
      <HojaCabecera tituloId="hoja-agro-mov" rotulo={corto(deposito?.nombre ?? 'Agroquímicos')} titulo={tipos.length > 1 || todos ? titulo : TIPOS[tipo].label} onCerrar={onCerrar} />
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 md:px-5">
        {propios.length === 0 && (
          <p className="rounded-xl bg-muted px-3 py-2.5 text-sm text-texto-2">Ninguno de tus depósitos compra a proveedores: lo que entra llega por envío.</p>
        )}
        {propios.length > 1 && (
          <div>
            <p className={labelCls}>Depósito</p>
            <div className="flex flex-wrap gap-1 rounded-[12px] bg-muted p-1 sm:inline-flex" role="group" aria-label="Depósito">
              {propios.map((d) => (
                <button key={d.empresa_id} type="button" aria-pressed={d.empresa_id === empresaId} onClick={() => setEmpresaId(d.empresa_id)} className={segBtn(d.empresa_id === empresaId)}>
                  {corto(d.nombre)}
                </button>
              ))}
            </div>
          </div>
        )}

        {tipos.length > 1 && (
          <div className="flex flex-wrap gap-1 rounded-[12px] bg-muted p-1 sm:inline-flex" role="group" aria-label="Tipo de movimiento">
            {tipos.map((t) => (
              <button key={t} type="button" aria-pressed={t === tipo} onClick={() => setTipo(t)} className={segBtn(t === tipo)}>
                {ROTULO[t]}
              </button>
            ))}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          {contra && (
            <div className="sm:col-span-2">
              <label htmlFor="ag-contra" className={labelCls}>{contra.label}</label>
              <input id="ag-contra" placeholder={contra.placeholder} className={inputCls} list="ag-contra-lista" autoComplete="off" {...campo('contraparte')} />
              <Sugerencias id="ag-contra-lista" valores={tipo === 'compra' ? sugerencias?.compra : sugerencias?.venta} />
            </div>
          )}
          {tipo === 'envio' && (
            <div>
              <label htmlFor="ag-destino" className={labelCls}>Envía a</label>
              <select id="ag-destino" className={inputCls} value={destinoId} onChange={(e) => setDestino(e.target.value)}>
                {destinos.map((d) => <option key={d.empresa_id} value={d.empresa_id}>{corto(d.nombre)}</option>)}
              </select>
            </div>
          )}
          <div>
            <label htmlFor="ag-fecha" className={labelCls}>Fecha</label>
            <input id="ag-fecha" type="date" className={inputCls} {...campo('fecha')} />
          </div>
          {!ajuste && (
            <div>
              <label htmlFor="ag-comp" className={labelCls}>{tipo === 'envio' ? 'Remito · opcional' : 'Factura o remito · opcional'}</label>
              <input id="ag-comp" placeholder="0001-00001234" className={inputCls} {...campo('comprobante')} />
            </div>
          )}
        </div>

        <Lineas
          productos={productos}
          lineas={lineas}
          onCambio={setLineas}
          rotulo={ajuste ? 'Contado' : 'Cantidad'}
          ayuda={(p, n) => {
            const hay = stockDe(stock, p.id, empresaId)
            if (ajuste) return { texto: `El sistema dice ${fmtCantidad(hay, p)}` }
            if (!sale) return { texto: `Hay ${fmtCantidad(hay, p)}` }
            const queda = Math.round((hay - n) * 1000) / 1000
            return queda < 0 ? { texto: `En ${corto(deposito?.nombre ?? '')} hay ${fmtCantidad(hay, p)}`, mal: true } : { texto: n ? `Quedan ${fmtCantidad(queda, p)}` : `Hay ${fmtCantidad(hay, p)}` }
          }}
        />

        {!ajuste && (
          <div className="space-y-2">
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
              Adjuntar factura o foto
            </ElegirArchivos>
          </div>
        )}

        <div>
          <label htmlFor="ag-notas" className={labelCls}>Notas · opcional</label>
          <textarea id="ag-notas" rows={2} className={inputCls} {...campo('notas')} />
        </div>
      </div>
      <div className="flex gap-2 border-t border-divisor px-4 py-3 max-sm:pb-[calc(12px+env(safe-area-inset-bottom))] sm:justify-end md:px-5">
        <Button variant="outline" onClick={onCerrar} disabled={guardando} className="max-sm:h-12 max-sm:flex-1">Cancelar</Button>
        <Button onClick={guardar} disabled={guardando || !deposito} className="max-sm:h-12 max-sm:flex-[2]">
          <Etiquetas actual={guardando ? 'Guardando…' : 'Guardar'} todas={['Guardando…', 'Guardar']} />
        </Button>
      </div>
    </Hoja>
  )
}
