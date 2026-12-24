'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Hoja, HojaCabecera } from '@/components/ui/hoja'
import { Etiquetas } from '@/components/ui/etiquetas'
import { adb } from '@/modules/agroquimicos/db'
import {
  codigoTrabajo, estadoTrabajo, fmtCantidad, fmtFecha, mensajeAgro, nombreProducto, usadoDe,
  type AgroMovimiento, type AgroProducto, type AgroTrabajo, type MaterialTrabajo,
} from '@/modules/agroquimicos/reglas'
import { inputCls, labelCls } from '../stock/estilos'
import { resumenLineas } from './AgroquimicosClient'

interface Props {
  trabajo: AgroTrabajo | null
  material: MaterialTrabajo | undefined
  deposito: string
  propio: boolean
  porId: Map<string, AgroProducto>
  autores: Record<string, string>
  onCerrar: () => void
  onCambio: () => void
  onLlevar: (t: AgroTrabajo) => void
  onCerrarTrabajo: (t: AgroTrabajo) => void
  onVer: (m: AgroMovimiento) => void
}

const VACIO: MaterialTrabajo = { llevado: {}, volvio: null, salidas: [], cierre: null }

/** Ficha de un trabajo: lo llevado, lo usado, lo que volvió, cada salida y reabrir o anular. */
export default function TrabajoDetalleHoja(props: Props) {
  return (
    <Hoja abierta={!!props.trabajo} onCerrar={props.onCerrar} etiqueta={{ id: 'hoja-agro-trab-det' }} ancho={540}>
      {props.trabajo && <Contenido key={props.trabajo.id} {...props} trabajo={props.trabajo} />}
    </Hoja>
  )
}

function Contenido({ trabajo: t, material = VACIO, deposito, propio, porId, autores, onCerrar, onCambio, onLlevar, onCerrarTrabajo, onVer }: Props & { trabajo: AgroTrabajo }) {
  const [supabase] = useState(() => createClient())
  const [accion, setAccion] = useState<'reabrir' | 'anular' | null>(null)
  const [motivo, setMotivo] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const estado = estadoTrabajo(t)
  const usado = material.volvio ? usadoDe(material) : null
  const ids = Object.keys(material.llevado)

  async function confirmar() {
    if (!accion) return
    setOcupado(true)
    try {
      const { error } = await adb(supabase).rpc(accion === 'reabrir' ? 'agro_trabajo_reabrir' : 'agro_trabajo_anular', { p_trabajo: t.id, p_motivo: motivo })
      if (error) throw error
      toast.success(accion === 'reabrir' ? `${codigoTrabajo(t)} abierto de nuevo` : `${codigoTrabajo(t)} anulado`, {
        description: accion === 'reabrir' ? 'Lo que había vuelto sale otra vez hasta que lo cierres.' : 'Lo que se llevó volvió al depósito.',
      })
      onCambio()
      onCerrar()
    } catch (e) {
      toast.error(mensajeAgro(e, accion === 'reabrir' ? 'reabrir el trabajo' : 'anular el trabajo'))
      setOcupado(false)
    }
  }

  const datos: [string, string | null][] = [
    ['Cliente', t.cliente],
    ['Aplicador', t.aplicador],
    ['Desde', fmtFecha(t.fecha)],
    ['Cerrado', t.fecha_cierre ? `${fmtFecha(t.fecha_cierre)}${t.cerrado_por && autores[t.cerrado_por] ? ` · ${autores[t.cerrado_por]}` : ''}` : null],
    ['Abrió', t.created_by ? autores[t.created_by] ?? null : null],
    ['Notas', t.notas],
  ]

  return (
    <>
      <HojaCabecera tituloId="hoja-agro-trab-det" rotulo={`${codigoTrabajo(t)} · ${deposito}`} titulo={t.lugar} onCerrar={onCerrar} />
      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 md:px-5">
        <p
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium',
            estado === 'abierto' ? 'bg-azul-subtle text-azul' : estado === 'cerrado' ? 'bg-success-subtle text-success-text' : 'bg-muted text-muted-foreground'
          )}
        >
          <span className="size-1.5 rounded-full bg-current" aria-hidden />
          {estado === 'abierto' ? 'En curso' : estado === 'cerrado' ? 'Cerrado' : 'Anulado'}
        </p>
        {t.anulado_at && (
          <p className="text-sm text-texto-2">
            Anulado{t.anulado_por && autores[t.anulado_por] ? ` por ${autores[t.anulado_por]}` : ''}
            {t.motivo_anulacion ? `: ${t.motivo_anulacion}` : ''}
          </p>
        )}

        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          {datos.filter(([, v]) => v).map(([k, v]) => (
            <div key={k} className={cn('min-w-0', k === 'Notas' && 'col-span-2')}>
              <dt className="text-xs text-muted-foreground">{k}</dt>
              <dd className="mt-0.5 whitespace-pre-wrap break-words text-foreground">{v}</dd>
            </div>
          ))}
        </dl>

        <div>
          <p className={labelCls}>Material</p>
          <ul className="divide-y divide-divisor rounded-xl border border-border">
            {ids.length === 0 && <li className="px-3 py-3 text-sm text-muted-foreground">Sin material.</li>}
            {ids.map((id) => {
              const p = porId.get(id)
              const f = (n: number) => (p ? fmtCantidad(n, p) : String(n))
              return (
                <li key={id} className="px-3 py-2.5">
                  <p className="text-sm font-medium text-foreground">{p ? nombreProducto(p) : 'Producto'}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                    Se llevó {f(material.llevado[id])}
                    {usado && (
                      <>
                        {' · '}
                        <span className="text-foreground">usó {f(usado[id] ?? 0)}</span>
                        {' · '}
                        {material.volvio?.[id] ? `volvió ${f(material.volvio[id])}` : 'no volvió nada'}
                      </>
                    )}
                  </p>
                </li>
              )
            })}
          </ul>
        </div>

        {(material.salidas.length > 0 || material.cierre) && (
          <div>
            <p className={labelCls}>Movimientos</p>
            <ul className="divide-y divide-divisor rounded-xl border border-border">
              {[...material.salidas, ...(material.cierre ? [material.cierre] : [])].map((m, i) => (
                <li key={m.id}>
                  <button type="button" onClick={() => onVer(m)} className="flex w-full items-start gap-3 px-3 py-2.5 text-left hover:bg-hover">
                    <span className="w-[72px] shrink-0 pt-px text-xs text-muted-foreground tabular-nums">{fmtFecha(m.fecha)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-foreground">
                        {m.tipo === 'devolucion' ? 'Volvió al depósito' : i === 0 ? 'Salida' : 'Llevó más'}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {m.tipo === 'devolucion' && !m.lineas.length ? 'Nada: se usó todo' : resumenLineas(m, porId)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {accion && (
          <div className="space-y-2 rounded-xl border border-danger/30 bg-danger-subtle px-3 py-3">
            <label htmlFor="tr-motivo" className={labelCls}>
              {accion === 'reabrir' ? 'Por qué lo reabrís' : 'Por qué lo anulás'}
            </label>
            <input
              id="tr-motivo"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder={accion === 'reabrir' ? 'Se cargó mal lo usado' : 'Se cargó dos veces'}
              className={inputCls}
              autoFocus
            />
            <p className="text-xs text-texto-2">
              {accion === 'reabrir'
                ? 'Lo que volvió sale otra vez del depósito hasta que lo cierres de nuevo.'
                : 'Lo que se llevó vuelve al depósito y el trabajo queda tachado.'}
            </p>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" disabled={ocupado} onClick={() => setAccion(null)}>No</Button>
              <Button size="sm" variant="destructive" disabled={ocupado} onClick={confirmar}>
                <Etiquetas
                  actual={ocupado ? 'Guardando…' : accion === 'reabrir' ? 'Reabrir trabajo' : 'Anular trabajo'}
                  todas={['Guardando…', 'Reabrir trabajo', 'Anular trabajo']}
                />
              </Button>
            </div>
          </div>
        )}
      </div>
      {propio && estado !== 'anulado' && !accion && (
        <div className="flex flex-wrap gap-2 border-t border-divisor px-4 py-3 max-sm:pb-[calc(12px+env(safe-area-inset-bottom))] sm:justify-end md:px-5">
          {estado === 'abierto' ? (
            <>
              <Button variant="ghost" onClick={() => setAccion('anular')} className="max-sm:h-12">Anular</Button>
              <Button variant="outline" onClick={() => onLlevar(t)} className="max-sm:h-12 max-sm:flex-1">Llevar más</Button>
              <Button onClick={() => onCerrarTrabajo(t)} className="max-sm:h-12 max-sm:flex-1">Cerrar trabajo</Button>
            </>
          ) : (
            <Button variant="outline" onClick={() => setAccion('reabrir')} className="max-sm:h-12 max-sm:flex-1">Reabrir</Button>
          )}
        </div>
      )}
    </>
  )
}
