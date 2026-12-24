'use client'

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { FilePdf, Image as ImageIcon, Trash } from '@phosphor-icons/react'
import { cn } from '@/lib/utils'
import { mensajeError } from '@/lib/errores'
import { createClient } from '@/lib/supabase/client'
import { abrirArchivo } from '@/lib/archivos-client'
import { subirAdjuntoAgro } from '@/lib/upload-client'
import { Button } from '@/components/ui/button'
import { Hoja, HojaCabecera } from '@/components/ui/hoja'
import { Etiquetas } from '@/components/ui/etiquetas'
import { adb } from '@/modules/agroquimicos/db'
import {
  ESTADOS, TIPOS, diferencias, fmtCantidad, fmtFecha, mensajeAgro, nombreProducto, validarAdjunto,
  codigoTrabajo,
  type AgroMovimiento, type AgroProducto, type AgroTrabajo, type EstadoMovimiento,
} from '@/modules/agroquimicos/reglas'
import { inputCls, labelCls } from '../stock/estilos'
import { ElegirArchivos } from './MovimientoHoja'

interface Adjunto {
  id: string
  path: string
  nombre_archivo: string
  mime_type: string | null
}

interface Props {
  movimiento: AgroMovimiento | null
  /** La recepción o devolución que lo cerró (si es un envío o una salida con devolución). */
  cierre: AgroMovimiento | null
  /** El envío o la salida que cierra (si es una recepción o una devolución). */
  referencia: AgroMovimiento | null
  /** El trabajo del que sale o al que cierra (migración 50). */
  trabajo: AgroTrabajo | null
  estado: EstadoMovimiento
  mios: string[]
  nombreDep: Map<string, string>
  porId: Map<string, AgroProducto>
  autores: Record<string, string>
  onCerrar: () => void
  onCambio: () => void
  onCerrarPendiente: (m: AgroMovimiento) => void
  onVer: (m: AgroMovimiento) => void
  onVerTrabajo: (t: AgroTrabajo) => void
}

/** Ficha de un movimiento: cantidades, lo que llegó o volvió, comprobantes y anular. */
export default function DetalleHoja(props: Props) {
  return (
    <Hoja abierta={!!props.movimiento} onCerrar={props.onCerrar} etiqueta={{ id: 'hoja-agro-det' }} ancho={560}>
      {props.movimiento && <Contenido key={props.movimiento.id} {...props} movimiento={props.movimiento} />}
    </Hoja>
  )
}

function Contenido({ movimiento: m, cierre, referencia, trabajo, estado, mios, nombreDep, porId, autores, onCerrar, onCambio, onCerrarPendiente, onVer, onVerTrabajo }: Props & { movimiento: AgroMovimiento }) {
  const [supabase] = useState(() => createClient())
  const [adjuntos, setAdjuntos] = useState<Adjunto[] | null>(m.adjuntos ? null : [])
  const [ocupado, setOcupado] = useState(false)
  const [confirmar, setConfirmar] = useState<string | null>(null)
  const [anulando, setAnulando] = useState(false)
  const [motivo, setMotivo] = useState('')
  const propio = mios.includes(m.empresa_id)
  const vigente = !m.anulado_at
  // El cierre de un trabajo no se anula suelto: se reabre el trabajo (la base lo exige igual).
  const anulable = vigente && !(m.trabajo_id && m.tipo === 'devolucion')

  const cargar = useCallback(async () => {
    const { data, error } = await adb(supabase).from('agro_adjuntos').select('id, path, nombre_archivo, mime_type').eq('movimiento_id', m.id).order('created_at')
    if (error) {
      toast.error(mensajeError(error, 'cargar los comprobantes'))
      setAdjuntos([])
      return
    }
    setAdjuntos((data ?? []) as Adjunto[])
  }, [supabase, m.id])

  useEffect(() => {
    // Lectura al abrir la ficha: el setState llega después del await, no en el render.
    if (m.adjuntos) void cargar()
  }, [cargar, m.adjuntos])

  async function agregar(fs: File[]) {
    const validos = fs.filter((f) => {
      const e = validarAdjunto(f)
      if (e) toast.error(e)
      return !e
    })
    if (!validos.length) return
    setOcupado(true)
    let ok = 0
    for (const f of validos) {
      try {
        await subirAdjuntoAgro(f, m.id)
        ok += 1
      } catch (e) {
        toast.error(mensajeError(e, `subir "${f.name}"`))
      }
    }
    setOcupado(false)
    if (ok) {
      toast.success(ok === 1 ? 'Comprobante adjuntado' : `${ok} comprobantes adjuntados`)
      await cargar()
      onCambio()
    }
  }

  async function quitar(id: string) {
    setOcupado(true)
    try {
      const res = await fetch(`/api/agroquimicos/adjuntos?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? 'No se pudo quitar el comprobante.')
      toast.success('Comprobante quitado')
      await cargar()
      onCambio()
    } catch (e) {
      toast.error(mensajeError(e, 'quitar el comprobante'))
    } finally {
      setOcupado(false)
      setConfirmar(null)
    }
  }

  async function anular() {
    setOcupado(true)
    try {
      const { error } = await adb(supabase).rpc('agro_anular', { p_id: m.id, p_motivo: motivo })
      if (error) throw error
      toast.success('Movimiento anulado')
      onCambio()
      onCerrar()
    } catch (e) {
      toast.error(mensajeAgro(e, 'anular el movimiento'))
      setOcupado(false)
    }
  }

  const lugar = m.tipo === 'envio' ? `${nombreDep.get(m.empresa_id)} → ${nombreDep.get(m.destino_id!)}` : nombreDep.get(m.empresa_id)
  const comparar = (m.tipo === 'envio' || (m.tipo === 'salida' && m.con_devolucion)) && cierre
  const puedeCerrar =
    vigente && !cierre &&
    ((m.tipo === 'envio' && !!m.destino_id && mios.includes(m.destino_id)) || (m.tipo === 'salida' && !!m.con_devolucion && propio))

  const datos: [string, string | null][] = [
    ['Fecha', fmtFecha(m.fecha)],
    [m.tipo === 'compra' ? 'Proveedor' : m.tipo === 'venta' ? 'Cliente' : 'Trabajo', m.tipo === 'compra' || m.tipo === 'venta' || (m.tipo === 'salida' && !trabajo) ? m.contraparte : null],
    ['Comprobante', m.comprobante],
    ['Cargó', m.created_by ? autores[m.created_by] ?? null : null],
    ['Notas', m.notas],
  ]

  return (
    <>
      <HojaCabecera
        tituloId="hoja-agro-det"
        rotulo={lugar}
        titulo={trabajo ? (m.tipo === 'devolucion' ? 'Cierre de trabajo' : 'Salida a trabajo') : TIPOS[m.tipo].label}
        onCerrar={onCerrar}
      />
      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 md:px-5">
        {estado && (
          <p className={cn('inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium', estado === 'anulado' ? 'bg-muted text-muted-foreground' : estado === 'en_transito' || estado === 'en_trabajo' ? 'bg-warning-subtle text-warning-text' : 'bg-success-subtle text-success-text')}>
            {ESTADOS[estado]}
          </p>
        )}
        {m.anulado_at && (
          <p className="text-sm text-texto-2">
            Anulado{m.anulado_por && autores[m.anulado_por] ? ` por ${autores[m.anulado_por]}` : ''}
            {m.motivo_anulacion ? `: ${m.motivo_anulacion}` : ''}
          </p>
        )}

        {trabajo && (
          <button type="button" onClick={() => onVerTrabajo(trabajo)} className="flex w-full items-center gap-3 rounded-xl border border-border px-3 py-2.5 text-left hover:bg-hover">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-foreground">{trabajo.lugar}</span>
              <span className="block text-xs text-muted-foreground">
                <span className="font-mono">{codigoTrabajo(trabajo)}</span>
                {trabajo.cliente ? ` · ${trabajo.cliente}` : ''}
              </span>
            </span>
            <span className="text-sm font-medium text-accent-foreground">Ver el trabajo</span>
          </button>
        )}

        <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-1.5 text-sm">
          {m.tipo === 'salida' && !trabajo && (
            <>
              <dt className="text-muted-foreground">Tipo</dt>
              <dd className="text-foreground">{m.con_devolucion ? 'Con devolución' : 'Consumo'}</dd>
            </>
          )}
          {datos.filter(([, v]) => v).map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="whitespace-pre-wrap text-foreground">{v}</dd>
            </div>
          ))}
        </dl>

        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted text-left text-xs font-semibold text-foreground">
                <th className="px-3 py-2 font-semibold">Producto</th>
                {comparar ? (
                  <>
                    <th className="px-2 py-2 text-right font-semibold">{m.tipo === 'envio' ? 'Enviado' : 'Salió'}</th>
                    <th className="px-2 py-2 text-right font-semibold">{m.tipo === 'envio' ? 'Llegó' : 'Volvió'}</th>
                    <th className="px-3 py-2 text-right font-semibold">{m.tipo === 'envio' ? 'Faltó' : 'Se usó'}</th>
                  </>
                ) : (
                  <th className="px-3 py-2 text-right font-semibold">Cantidad</th>
                )}
              </tr>
            </thead>
            <tbody>
              {comparar
                ? diferencias(m, cierre).map((d) => {
                    const p = porId.get(d.producto_id)
                    const f = (n: number) => (p ? fmtCantidad(n, p) : String(n))
                    return (
                      <tr key={d.producto_id} className="border-b border-divisor last:border-0">
                        <td className="px-3 py-2 text-foreground">{p ? nombreProducto(p) : 'Producto'}</td>
                        <td className="px-2 py-2 text-right tabular-nums">{f(d.salio)}</td>
                        <td className="px-2 py-2 text-right tabular-nums">{f(d.volvio)}</td>
                        <td className={cn('px-3 py-2 text-right tabular-nums', m.tipo === 'envio' && d.diferencia > 0 ? 'font-medium text-warning-text' : 'text-texto-2')}>
                          {d.diferencia ? f(d.diferencia) : '—'}
                        </td>
                      </tr>
                    )
                  })
                : m.lineas.map((l) => {
                    const p = porId.get(l.producto_id)
                    return (
                      <tr key={l.producto_id} className="border-b border-divisor last:border-0">
                        <td className="px-3 py-2 text-foreground">{p ? nombreProducto(p) : 'Producto'}</td>
                        <td className={cn('px-3 py-2 text-right tabular-nums', l.cantidad < 0 ? 'text-texto-2' : 'text-foreground')}>
                          {l.cantidad > 0 && m.tipo === 'ajuste' ? '+' : ''}
                          {p ? fmtCantidad(m.tipo === 'ajuste' ? l.cantidad : Math.abs(l.cantidad), p) : l.cantidad}
                        </td>
                      </tr>
                    )
                  })}
              {!comparar && m.lineas.length === 0 && (
                <tr><td colSpan={2} className="px-3 py-3 text-center text-muted-foreground">No volvió nada: se usó todo.</td></tr>
              )}
            </tbody>
          </table>
        </div>

        {(cierre || referencia) && (
          <button type="button" onClick={() => onVer((cierre ?? referencia)!)} className="text-sm font-medium text-accent-foreground hover:underline">
            {cierre
              ? `Ver ${cierre.tipo === 'recepcion' ? 'la recepción' : 'la devolución'} del ${fmtFecha(cierre.fecha)}`
              : `Ver ${referencia!.tipo === 'envio' ? 'el envío' : 'la salida'} del ${fmtFecha(referencia!.fecha)}`}
          </button>
        )}

        <div className="space-y-2">
          <p className={labelCls}>Comprobantes</p>
          {adjuntos === null ? (
            <p className="text-sm text-muted-foreground">Cargando…</p>
          ) : adjuntos.length > 0 ? (
            <ul className="divide-y divide-divisor rounded-xl border border-border">
              {adjuntos.map((a) => {
                const pdf = a.mime_type === 'application/pdf' || /\.pdf$/i.test(a.nombre_archivo)
                return (
                  <li key={a.id} className="flex items-center gap-2 px-3 py-2">
                    {pdf ? <FilePdf size={18} className="shrink-0 text-muted-foreground" aria-hidden /> : <ImageIcon size={18} className="shrink-0 text-muted-foreground" aria-hidden />}
                    <button type="button" onClick={() => abrirArchivo(a.path)} className="min-w-0 flex-1 truncate text-left text-sm font-medium text-foreground hover:underline">
                      {a.nombre_archivo}
                    </button>
                    {propio &&
                      (confirmar === a.id ? (
                        <>
                          <Button size="sm" variant="destructive" disabled={ocupado} onClick={() => quitar(a.id)}>Quitar</Button>
                          <Button size="sm" variant="ghost" disabled={ocupado} onClick={() => setConfirmar(null)}>No</Button>
                        </>
                      ) : (
                        <Button size="icon-sm" variant="ghost" aria-label={`Quitar ${a.nombre_archivo}`} disabled={ocupado} onClick={() => setConfirmar(a.id)}>
                          <Trash />
                        </Button>
                      ))}
                  </li>
                )
              })}
            </ul>
          ) : (
            !propio && <p className="text-sm text-muted-foreground">Sin comprobantes.</p>
          )}
          {propio && (
            <ElegirArchivos onElegir={agregar} disabled={ocupado}>
              <Etiquetas actual={ocupado ? 'Subiendo…' : 'Adjuntar comprobante'} todas={['Subiendo…', 'Adjuntar comprobante']} />
            </ElegirArchivos>
          )}
        </div>

        {anulando && (
          <div className="space-y-2 rounded-xl border border-danger/30 bg-danger-subtle px-3 py-3">
            <label htmlFor="ag-motivo" className={labelCls}>Motivo de la anulación</label>
            <input id="ag-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Cantidad mal cargada" className={inputCls} autoFocus />
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" disabled={ocupado} onClick={() => setAnulando(false)}>No</Button>
              <Button size="sm" variant="destructive" disabled={ocupado} onClick={anular}>
                <Etiquetas actual={ocupado ? 'Anulando…' : 'Anular movimiento'} todas={['Anulando…', 'Anular movimiento']} />
              </Button>
            </div>
          </div>
        )}
      </div>
      {(puedeCerrar || (propio && anulable && !anulando)) && (
        <div className="flex justify-end gap-2 border-t border-divisor px-4 py-3 md:px-5">
          {propio && anulable && !anulando && (
            <Button variant="outline" onClick={() => setAnulando(true)}>Anular</Button>
          )}
          {puedeCerrar && (
            <Button onClick={() => onCerrarPendiente(m)}>{m.tipo === 'envio' ? 'Recibir' : 'Cargar devolución'}</Button>
          )}
        </div>
      )}
    </>
  )
}
