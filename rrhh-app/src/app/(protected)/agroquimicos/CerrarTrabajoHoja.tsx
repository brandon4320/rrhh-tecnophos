'use client'

import { useRouter } from 'next/navigation'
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
  aTexto, codigoTrabajo, fmtCantidad, mensajeAgro, nombreProducto, parseCantidad, vuelveAlCerrar,
  type AgroProducto, type AgroTrabajo, type MaterialTrabajo,
} from '@/modules/agroquimicos/reglas'
import { inputCls, labelCls } from '../stock/estilos'
import { Cantidad } from './Lineas'

interface Props {
  trabajo: AgroTrabajo
  material: MaterialTrabajo
  porId: Map<string, AgroProducto>
  deposito: string
  onCerrar: () => void
  onGuardado: () => void
}

/**
 * Cerrar un trabajo: por cada producto llevado se declara cuánto se USÓ (arranca en todo, que
 * es lo normal) y lo que sobra vuelve al depósito en una sola devolución (agro_trabajo_cerrar).
 */
export default function CerrarTrabajoHoja({ trabajo: t, material, porId, deposito, onCerrar, onGuardado }: Props) {
  const [supabase] = useState(() => createClient())
  const router = useRouter()
  const ids = Object.keys(material.llevado)
  const [usado, setUsado] = useState<Record<string, string>>(() => Object.fromEntries(ids.map((id) => [id, aTexto(material.llevado[id])])))
  const [fecha, setFecha] = useState(() => (hoyClave() < t.fecha ? t.fecha : hoyClave()))
  const [notas, setNotas] = useState('')
  const [guardando, setGuardando] = useState(false)

  const todo = (de: 'todo' | 'nada') => setUsado(Object.fromEntries(ids.map((id) => [id, de === 'todo' ? aTexto(material.llevado[id]) : '0'])))
  const vuelve = ids
    .map((id) => ({ id, n: vuelveAlCerrar(material.llevado[id], parseCantidad(usado[id] ?? '')) }))
    .filter((x) => x.n > 0)

  async function guardar() {
    for (const id of ids) {
      if (parseCantidad(usado[id] ?? '') > material.llevado[id]) return toast.error('No se puede usar más de lo que se llevó.')
    }
    setGuardando(true)
    try {
      const { error } = await adb(supabase).rpc('agro_trabajo_cerrar', {
        p_trabajo: t.id,
        p_fecha: fecha,
        p_notas: notas,
        p_usado: ids.map((id) => ({ producto_id: id, cantidad: parseCantidad(usado[id] ?? '') })),
      })
      if (error) throw error
      toast.success(`${codigoTrabajo(t)} cerrado`, {
        description: vuelve.length
          ? `Volvieron a ${deposito}: ${vuelve.map((v) => { const p = porId.get(v.id); return p ? `${fmtCantidad(v.n, p)} de ${p.nombre}` : '' }).join(', ')}`
          : 'Se usó todo lo que se llevó.',
        duration: 8000,
        action: {
          label: 'Deshacer',
          onClick: async () => {
            const { error: e2 } = await adb(supabase).rpc('agro_trabajo_reabrir', { p_trabajo: t.id, p_motivo: 'Deshecho al cerrarlo' })
            if (e2) toast.error(mensajeAgro(e2, 'deshacer'))
            else {
              toast.success(`${codigoTrabajo(t)} abierto de nuevo`)
              router.refresh()
            }
          },
        },
      })
      onGuardado()
    } catch (e) {
      toast.error(mensajeAgro(e, 'cerrar el trabajo'))
      setGuardando(false)
    }
  }

  return (
    <Hoja abierta onCerrar={onCerrar} etiqueta={{ id: 'hoja-agro-cerrar-tr' }} ancho={520}>
      <HojaCabecera tituloId="hoja-agro-cerrar-tr" rotulo={`${codigoTrabajo(t)} · ${deposito}`} titulo={`Cerrar ${t.lugar}`} onCerrar={onCerrar} />
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 md:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium text-texto-2">¿Cuánto se usó?</p>
          <div className="flex gap-1">
            <Button size="sm" variant="outline" onClick={() => todo('todo')}>Se usó todo</Button>
            <Button size="sm" variant="outline" onClick={() => todo('nada')}>No se usó nada</Button>
          </div>
        </div>

        <ul className="space-y-3">
          {ids.map((id) => {
            const p = porId.get(id)
            const llevado = material.llevado[id]
            const u = Math.min(parseCantidad(usado[id] ?? ''), llevado)
            const v = vuelveAlCerrar(llevado, u)
            const pasado = parseCantidad(usado[id] ?? '') > llevado
            const pct = llevado ? (u / llevado) * 100 : 0
            return (
              <li key={id} className="rounded-xl border border-border p-3">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="min-w-0 truncate text-sm font-medium text-foreground">{p ? nombreProducto(p) : 'Producto'}</p>
                  <p className="shrink-0 text-xs text-muted-foreground">Se llevó {p ? fmtCantidad(llevado, p) : llevado}</p>
                </div>
                <div className="mt-2 grid gap-2 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center">
                  <span className="text-xs font-medium text-texto-2">Usó</span>
                  <Cantidad
                    valor={usado[id] ?? ''}
                    onCambio={(x) => setUsado((s) => ({ ...s, [id]: x }))}
                    producto={p ?? null}
                    etiqueta={`Usado de ${p?.nombre ?? 'producto'}`}
                    max={llevado}
                  />
                </div>
                <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                  <div className="h-full bg-primary transition-[width] duration-200" style={{ width: `${pct}%` }} />
                  <div className="h-full flex-1 bg-[repeating-linear-gradient(135deg,var(--success)_0_3px,transparent_3px_6px)] opacity-60" />
                </div>
                <p className={cn('mt-1.5 text-xs', pasado ? 'font-medium text-danger-text' : v ? 'text-success-text' : 'text-muted-foreground')}>
                  {pasado ? `No puede pasar de ${p ? fmtCantidad(llevado, p) : llevado}` : v ? `Vuelve ${p ? fmtCantidad(v, p) : v}` : 'No vuelve nada'}
                </p>
              </li>
            )
          })}
        </ul>

        <div className="grid gap-3 sm:grid-cols-[12rem_minmax(0,1fr)]">
          <div>
            <label htmlFor="ct-fecha" className={labelCls}>Fecha de cierre</label>
            <input id="ct-fecha" type="date" min={t.fecha} value={fecha} onChange={(e) => setFecha(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor="ct-notas" className={labelCls}>Nota · opcional</label>
            <input id="ct-notas" value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Bodegas 3 y 4, 48 h" className={inputCls} />
          </div>
        </div>
      </div>
      <div className="border-t border-divisor px-4 py-3 max-sm:pb-[calc(12px+env(safe-area-inset-bottom))] md:px-5">
        <p className="mb-2 text-xs text-muted-foreground">
          {vuelve.length
            ? `Vuelven a ${deposito}: ${vuelve.map((x) => { const p = porId.get(x.id); return p ? `${fmtCantidad(x.n, p)} de ${p.nombre}` : '' }).join(' · ')}`
            : `No vuelve nada a ${deposito}`}
        </p>
        <div className="flex gap-2 sm:justify-end">
          <Button variant="outline" onClick={onCerrar} disabled={guardando} className="max-sm:h-12 max-sm:flex-1">Cancelar</Button>
          <Button onClick={guardar} disabled={guardando} className="max-sm:h-12 max-sm:flex-[2]">
            <Etiquetas actual={guardando ? 'Cerrando…' : 'Cerrar trabajo'} todas={['Cerrando…', 'Cerrar trabajo']} />
          </Button>
        </div>
      </div>
    </Hoja>
  )
}
