'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Hoja, HojaCabecera } from '@/components/ui/hoja'
import { Etiquetas } from '@/components/ui/etiquetas'
import { hoyClave } from '@/modules/stock/reglas'
import { adb } from '@/modules/agroquimicos/db'
import {
  aTexto, fmtCantidad, fmtFecha, mensajeAgro, nombreProducto, parseCantidad, redondear, unidadDe,
  type AgroMovimiento, type AgroProducto,
} from '@/modules/agroquimicos/reglas'
import { inputCls, labelCls } from '../stock/estilos'

interface Props {
  movimiento: AgroMovimiento
  nombreDep: Map<string, string>
  porId: Map<string, AgroProducto>
  onCerrar: () => void
  onGuardado: () => void
}

/**
 * Recibir un envío (lo marca el depósito de destino) o cargar lo que volvió de un trabajo.
 * La recepción arranca con lo enviado (lo normal es que llegue todo); la devolución arranca
 * vacía. Nunca más de lo que salió: la base (agro_cerrar) lo vuelve a controlar.
 */
export default function CerrarHoja({ movimiento: m, nombreDep, porId, onCerrar, onGuardado }: Props) {
  const [supabase] = useState(() => createClient())
  const recepcion = m.tipo === 'envio'
  const [fecha, setFecha] = useState(() => (hoyClave() < m.fecha ? m.fecha : hoyClave()))
  const [notas, setNotas] = useState('')
  const [cant, setCant] = useState<Record<string, string>>(() =>
    Object.fromEntries(m.lineas.map((l) => [l.producto_id, recepcion ? aTexto(Math.abs(l.cantidad)) : '']))
  )
  const [guardando, setGuardando] = useState(false)

  async function guardar() {
    for (const l of m.lineas) {
      if (parseCantidad(cant[l.producto_id] ?? '') > Math.abs(l.cantidad)) {
        return toast.error(recepcion ? 'No puede llegar más de lo que se envió.' : 'No puede volver más de lo que salió.')
      }
    }
    setGuardando(true)
    try {
      const { error } = await adb(supabase).rpc('agro_cerrar', {
        p_referencia: m.id,
        p_fecha: fecha,
        p_notas: notas,
        p_lineas: m.lineas.map((l) => ({ producto_id: l.producto_id, cantidad: parseCantidad(cant[l.producto_id] ?? '') })),
      })
      if (error) throw error
      toast.success(recepcion ? 'Envío recibido' : 'Devolución cargada')
      onGuardado()
    } catch (e) {
      toast.error(mensajeAgro(e, recepcion ? 'recibir el envío' : 'cargar la devolución'))
      setGuardando(false)
    }
  }

  const titulo = recepcion ? `Recibir en ${nombreDep.get(m.destino_id!) ?? ''}` : 'Devolución del trabajo'
  const rotulo = recepcion
    ? `Envío de ${nombreDep.get(m.empresa_id)} · ${fmtFecha(m.fecha)}`
    : `${m.contraparte ?? 'Salida'} · ${fmtFecha(m.fecha)}`

  return (
    <Hoja abierta onCerrar={onCerrar} etiqueta={{ id: 'hoja-agro-cerrar' }} ancho={540}>
      <HojaCabecera tituloId="hoja-agro-cerrar" rotulo={rotulo} titulo={titulo} onCerrar={onCerrar} />
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 md:px-5">
        <div className="sm:w-1/2">
          <label htmlFor="ag-c-fecha" className={labelCls}>Fecha</label>
          <input id="ag-c-fecha" type="date" min={m.fecha} className={inputCls} value={fecha} onChange={(e) => setFecha(e.target.value)} />
        </div>

        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[420px] text-sm">
            <thead>
              <tr className="border-b border-border bg-muted text-left text-xs font-semibold text-foreground">
                <th className="px-3 py-2 font-semibold">Producto</th>
                <th className="px-2 py-2 text-right font-semibold">{recepcion ? 'Enviado' : 'Salió'}</th>
                <th className="w-36 px-2 py-2 font-semibold">{recepcion ? 'Llegó' : 'Volvió'}</th>
              </tr>
            </thead>
            <tbody>
              {m.lineas.map((l) => {
                const p = porId.get(l.producto_id)
                const salio = Math.abs(l.cantidad)
                const volvio = parseCantidad(cant[l.producto_id] ?? '')
                const dif = redondear(salio - volvio)
                return (
                  <tr key={l.producto_id} className="border-b border-divisor last:border-0 align-top">
                    <td className="px-3 py-2">
                      <p className="text-foreground">{p ? nombreProducto(p) : 'Producto'}</p>
                      {p && dif > 0 && (cant[l.producto_id] ?? '') !== '' && (
                        <p className={cn('text-xs', recepcion ? 'text-warning-text' : 'text-muted-foreground')}>
                          {recepcion ? `Faltan ${fmtCantidad(dif, p)}` : `Se usó ${fmtCantidad(dif, p)}`}
                        </p>
                      )}
                    </td>
                    <td className="px-2 py-2 text-right text-texto-2 tabular-nums">{p ? fmtCantidad(salio, p) : salio}</td>
                    <td className="px-2 py-1.5">
                      <div className="relative">
                        <input
                          inputMode="decimal"
                          aria-label={`${recepcion ? 'Llegó' : 'Volvió'} de ${p?.nombre ?? 'producto'}`}
                          value={cant[l.producto_id] ?? ''}
                          placeholder="0"
                          onChange={(e) => setCant((c) => ({ ...c, [l.producto_id]: e.target.value.replace(/[^\d.,]/g, '') }))}
                          className={cn(inputCls, 'pr-16 text-right tabular-nums')}
                        />
                        {p && <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">{unidadDe(p)}</span>}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <div>
          <label htmlFor="ag-c-notas" className={labelCls}>Notas</label>
          <textarea id="ag-c-notas" rows={2} className={inputCls} value={notas} onChange={(e) => setNotas(e.target.value)} />
        </div>
      </div>
      <div className="flex justify-end gap-2 border-t border-divisor px-4 py-3 md:px-5">
        <Button variant="outline" onClick={onCerrar} disabled={guardando}>Cancelar</Button>
        <Button onClick={guardar} disabled={guardando}>
          <Etiquetas actual={guardando ? 'Guardando…' : recepcion ? 'Marcar recibido' : 'Guardar devolución'} todas={['Guardando…', recepcion ? 'Marcar recibido' : 'Guardar devolución']} />
        </Button>
      </div>
    </Hoja>
  )
}
