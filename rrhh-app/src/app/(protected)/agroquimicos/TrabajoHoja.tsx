'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'sonner'
import { Info } from '@phosphor-icons/react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Hoja, HojaCabecera } from '@/components/ui/hoja'
import { Etiquetas } from '@/components/ui/etiquetas'
import { hoyClave } from '@/modules/stock/reglas'
import { adb } from '@/modules/agroquimicos/db'
import {
  codigoTrabajo, fmtCantidad, mensajeAgro, stockDe,
  type AgroDeposito, type AgroProducto, type AgroTrabajo,
} from '@/modules/agroquimicos/reglas'
import { inputCls, labelCls, segBtn } from '../stock/estilos'
import { corto } from './AgroquimicosClient'
import { Lineas, Sugerencias, lineasListas, type Linea } from './Lineas'

interface Props {
  /** Llevar más a este trabajo; sin trabajo, abre uno nuevo. */
  trabajo: AgroTrabajo | null
  propios: AgroDeposito[]
  depositoInicial: string | null
  productos: AgroProducto[]
  stock: Record<string, Record<string, number>>
  productoInicial?: string
  sugerencias?: { lugar: string[]; cliente: string[]; aplicador: string[] }
  onCerrar: () => void
  onGuardado: () => void
}

/**
 * Abrir un trabajo (buque, silo, planta) llevando material, o llevar más a uno abierto.
 * El material sale del depósito y queda "en trabajos" hasta cerrarlo. Una sola llamada:
 * agro_trabajo_abrir / agro_trabajo_llevar (la base controla depósito y fechas).
 */
export default function TrabajoHoja({ trabajo, propios, depositoInicial, productos, stock, productoInicial, sugerencias, onCerrar, onGuardado }: Props) {
  const [supabase] = useState(() => createClient())
  const router = useRouter()
  const nuevo = !trabajo
  const [empresaId, setEmpresaId] = useState(trabajo?.empresa_id ?? depositoInicial ?? propios[0]?.empresa_id ?? '')
  const deposito = propios.find((d) => d.empresa_id === empresaId) ?? null
  const [cab, setCab] = useState({ lugar: '', cliente: '', aplicador: '', fecha: hoyClave(), notas: '' })
  const [lineas, setLineas] = useState<Linea[]>([{ key: 1, producto_id: productoInicial ?? '', cantidad: '' }])
  const [guardando, setGuardando] = useState(false)
  const campo = (k: keyof typeof cab) => ({
    value: cab[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setCab((c) => ({ ...c, [k]: e.target.value })),
  })

  async function guardar() {
    if (nuevo && !cab.lugar.trim()) return toast.error('Poné el buque, silo o lugar del trabajo.')
    if (!cab.fecha) return toast.error('Poné la fecha.')
    const listas = lineasListas(lineas)
    if (typeof listas === 'string') return toast.error(listas)
    setGuardando(true)
    try {
      const db = adb(supabase)
      const { data: nuevoId, error } = nuevo
        ? await db.rpc('agro_trabajo_abrir', { p: { empresa_id: empresaId, ...cab, lineas: listas } })
        : await db.rpc('agro_trabajo_llevar', { p_trabajo: trabajo.id, p_fecha: cab.fecha, p_lineas: listas, p_notas: cab.notas })
      if (error) throw error
      toast.success(nuevo ? `Trabajo abierto: ${cab.lugar.trim()}` : `Material sumado a ${trabajo.lugar}`, {
        description: 'Queda en trabajos hasta que lo cierres.',
        duration: 8000,
        action:
          nuevo && typeof nuevoId === 'string'
            ? {
                label: 'Deshacer',
                onClick: async () => {
                  const { error: e2 } = await adb(supabase).rpc('agro_trabajo_anular', { p_trabajo: nuevoId, p_motivo: 'Deshecho al abrirlo' })
                  if (e2) toast.error(mensajeAgro(e2, 'deshacer'))
                  else {
                    toast.success('Trabajo deshecho: el material volvió al depósito')
                    router.refresh()
                  }
                },
              }
            : undefined,
      })
      onGuardado()
    } catch (e) {
      toast.error(mensajeAgro(e, nuevo ? 'abrir el trabajo' : 'llevar el material'))
      setGuardando(false)
    }
  }

  const titulo = nuevo ? 'Nuevo trabajo' : `Llevar más a ${trabajo.lugar}`
  const accion = nuevo ? 'Abrir y llevar' : 'Llevar'

  return (
    <Hoja abierta onCerrar={onCerrar} etiqueta={{ id: 'hoja-agro-trab' }} ancho={560}>
      <HojaCabecera
        tituloId="hoja-agro-trab"
        rotulo={nuevo ? corto(deposito?.nombre ?? 'Agroquímicos') : `${codigoTrabajo(trabajo)} · ${corto(deposito?.nombre ?? '')}`}
        titulo={titulo}
        onCerrar={onCerrar}
      />
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 md:px-5">
        {nuevo && propios.length > 1 && (
          <div>
            <p className={labelCls}>Sale de</p>
            <div className="flex flex-wrap gap-1 rounded-[12px] bg-muted p-1 sm:inline-flex" role="group" aria-label="Depósito">
              {propios.map((d) => (
                <button key={d.empresa_id} type="button" aria-pressed={d.empresa_id === empresaId} onClick={() => setEmpresaId(d.empresa_id)} className={segBtn(d.empresa_id === empresaId)}>
                  {corto(d.nombre)}
                </button>
              ))}
            </div>
          </div>
        )}

        {nuevo && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="tr-lugar" className={labelCls}>Buque, silo o lugar</label>
              <input id="tr-lugar" placeholder="MV Ocean Grace · Puerto Ing. White" className={inputCls} autoFocus list="tr-lugar-lista" autoComplete="off" {...campo('lugar')} />
              <Sugerencias id="tr-lugar-lista" valores={sugerencias?.lugar} />
            </div>
            <div>
              <label htmlFor="tr-cliente" className={labelCls}>Cliente</label>
              <input id="tr-cliente" placeholder="Cargill, ACA, Bunge…" className={inputCls} list="tr-cliente-lista" autoComplete="off" {...campo('cliente')} />
              <Sugerencias id="tr-cliente-lista" valores={sugerencias?.cliente} />
            </div>
            <div>
              <label htmlFor="tr-aplicador" className={labelCls}>Aplicador</label>
              <input id="tr-aplicador" placeholder="Quién lo lleva" className={inputCls} list="tr-aplicador-lista" autoComplete="off" {...campo('aplicador')} />
              <Sugerencias id="tr-aplicador-lista" valores={sugerencias?.aplicador} />
            </div>
          </div>
        )}

        <div className="max-w-[12rem]">
          <label htmlFor="tr-fecha" className={labelCls}>Fecha</label>
          <input id="tr-fecha" type="date" className={inputCls} {...campo('fecha')} />
        </div>

        <Lineas
          productos={productos}
          lineas={lineas}
          onCambio={setLineas}
          rotulo="Cantidad"
          ayuda={(p, n) => {
            const hay = stockDe(stock, p.id, empresaId)
            const queda = Math.round((hay - n) * 1000) / 1000
            return queda < 0
              ? { texto: `En ${corto(deposito?.nombre ?? '')} hay ${fmtCantidad(hay, p)}`, mal: true }
              : { texto: n ? `Quedan ${fmtCantidad(queda, p)}` : `Hay ${fmtCantidad(hay, p)}` }
          }}
        />

        <p className="flex gap-2 rounded-xl bg-azul-subtle px-3 py-2.5 text-sm text-texto-2">
          <Info size={18} className="mt-px shrink-0 text-azul" aria-hidden />
          Sale del depósito como provisorio. Al cerrar el trabajo cargás lo que se usó y el resto vuelve solo.
        </p>

        <div>
          <label htmlFor="tr-notas" className={labelCls}>Notas · opcional</label>
          <textarea id="tr-notas" rows={2} className={inputCls} {...campo('notas')} />
        </div>
      </div>
      <div className="flex gap-2 border-t border-divisor px-4 py-3 max-sm:pb-[calc(12px+env(safe-area-inset-bottom))] sm:justify-end md:px-5">
        <Button variant="outline" onClick={onCerrar} disabled={guardando} className="max-sm:h-12 max-sm:flex-1">Cancelar</Button>
        <Button onClick={guardar} disabled={guardando || !deposito} className="max-sm:h-12 max-sm:flex-[2]">
          <Etiquetas actual={guardando ? 'Guardando…' : accion} todas={['Guardando…', accion]} />
        </Button>
      </div>
    </Hoja>
  )
}

