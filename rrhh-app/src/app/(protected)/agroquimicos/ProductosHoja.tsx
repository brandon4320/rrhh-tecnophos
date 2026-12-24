'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { PencilSimple, Plus } from '@phosphor-icons/react'
import { cn } from '@/lib/utils'
import { coincide } from '@/lib/texto'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Hoja, HojaCabecera } from '@/components/ui/hoja'
import { Etiquetas } from '@/components/ui/etiquetas'
import { adb } from '@/modules/agroquimicos/db'
import { UNIDADES, mensajeAgro, unidadDe, type AgroProducto, type Unidad } from '@/modules/agroquimicos/reglas'
import { inputCls, labelCls, segBtn } from '../stock/estilos'

type Form = { id: string | null; nombre: string; presentacion: string; unidad: Unidad; envase: string; rubro: string }
const VACIO: Form = { id: null, nombre: '', presentacion: '', unidad: 'unidad', envase: '', rubro: '' }

/**
 * Catálogo único para las tres sedes. Un producto no se borra (tiene historia): se archiva y
 * deja de ofrecerse al cargar. La unidad no cambia si ya tiene movimientos (trigger de la 49).
 */
export default function ProductosHoja({
  abierta, productos, onCerrar, onCambio,
}: {
  abierta: boolean
  productos: AgroProducto[]
  onCerrar: () => void
  onCambio: () => void
}) {
  const [supabase] = useState(() => createClient())
  const [form, setForm] = useState<Form | null>(null)
  const [q, setQ] = useState('')
  const [verArchivados, setVerArchivados] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const rubros = [...new Set(productos.map((p) => p.rubro).filter((r): r is string => !!r))].sort()

  const lista = productos.filter((p) => (verArchivados || p.activo) && (!q.trim() || coincide(q, p.nombre, p.presentacion, p.rubro)))

  async function guardar() {
    if (!form) return
    if (!form.nombre.trim()) return toast.error('Poné el nombre.')
    setGuardando(true)
    const fila = {
      nombre: form.nombre.trim(),
      presentacion: form.presentacion.trim() || null,
      unidad: form.unidad,
      envase: form.unidad === 'unidad' ? form.envase.trim() || null : null,
      rubro: form.rubro.trim() || null,
    }
    try {
      const { error } = form.id
        ? await adb(supabase).from('agro_productos').update(fila).eq('id', form.id)
        : await adb(supabase).from('agro_productos').insert(fila)
      if (error) throw error
      toast.success(form.id ? 'Producto actualizado' : 'Producto agregado')
      setForm(null)
      onCambio()
    } catch (e) {
      toast.error(mensajeAgro(e, 'guardar el producto'))
    } finally {
      setGuardando(false)
    }
  }

  async function archivar(p: AgroProducto) {
    const { error } = await adb(supabase).from('agro_productos').update({ activo: !p.activo }).eq('id', p.id)
    if (error) return toast.error(mensajeAgro(error, p.activo ? 'archivar el producto' : 'reactivar el producto'))
    toast.success(p.activo ? 'Producto archivado' : 'Producto reactivado')
    onCambio()
  }

  return (
    <Hoja abierta={abierta} onCerrar={onCerrar} etiqueta={{ id: 'hoja-agro-prod' }} ancho={560}>
      <HojaCabecera tituloId="hoja-agro-prod" rotulo="Agroquímicos" titulo={form ? (form.id ? 'Editar producto' : 'Nuevo producto') : 'Productos'} onCerrar={onCerrar} />
      {form ? (
        <>
          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4 md:px-5">
            <div>
              <label htmlFor="ag-p-nombre" className={labelCls}>Nombre</label>
              <input id="ag-p-nombre" className={inputCls} value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} placeholder="Quickphos tabletas" autoFocus />
            </div>
            <div>
              <label htmlFor="ag-p-pres" className={labelCls}>Presentación</label>
              <input id="ag-p-pres" className={inputCls} value={form.presentacion} onChange={(e) => setForm({ ...form, presentacion: e.target.value })} placeholder="Bidón 20 L" />
            </div>
            <div>
              <p className={labelCls}>Se cuenta en</p>
              <div className="inline-flex gap-1 rounded-[12px] bg-muted p-1" role="group" aria-label="Unidad">
                {UNIDADES.map((u) => (
                  <button key={u.valor} type="button" aria-pressed={form.unidad === u.valor} onClick={() => setForm({ ...form, unidad: u.valor })} className={segBtn(form.unidad === u.valor)}>
                    {u.label}
                  </button>
                ))}
              </div>
            </div>
            {form.unidad === 'unidad' && (
              <div>
                <label htmlFor="ag-p-env" className={labelCls}>Envase</label>
                <input id="ag-p-env" className={inputCls} value={form.envase} onChange={(e) => setForm({ ...form, envase: e.target.value })} placeholder="tarro, bidón, cilindro, caja" />
              </div>
            )}
            <div>
              <label htmlFor="ag-p-rubro" className={labelCls}>Rubro</label>
              <input id="ag-p-rubro" list="ag-rubros" className={inputCls} value={form.rubro} onChange={(e) => setForm({ ...form, rubro: e.target.value })} placeholder="Fumigantes" />
              <datalist id="ag-rubros">{rubros.map((r) => <option key={r} value={r} />)}</datalist>
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-divisor px-4 py-3 md:px-5">
            <Button variant="outline" onClick={() => setForm(null)} disabled={guardando}>Volver</Button>
            <Button onClick={guardar} disabled={guardando}>
              <Etiquetas actual={guardando ? 'Guardando…' : 'Guardar'} todas={['Guardando…', 'Guardar']} />
            </Button>
          </div>
        </>
      ) : (
        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4 md:px-5">
          <div className="flex gap-2">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar" aria-label="Buscar producto" className={inputCls} />
            <Button onClick={() => setForm(VACIO)}>
              <Plus weight="bold" /> Nuevo
            </Button>
          </div>
          <ul className="divide-y divide-divisor rounded-xl border border-border">
            {lista.map((p) => (
              <li key={p.id} className="flex items-center gap-2 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className={cn('truncate text-sm font-medium', p.activo ? 'text-foreground' : 'text-muted-foreground')}>{p.nombre}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {[p.presentacion, `en ${unidadDe(p)}`, p.rubro].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <Button size="sm" variant="ghost" onClick={() => archivar(p)}>{p.activo ? 'Archivar' : 'Reactivar'}</Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Editar ${p.nombre}`}
                  onClick={() => setForm({ id: p.id, nombre: p.nombre, presentacion: p.presentacion ?? '', unidad: p.unidad, envase: p.envase ?? '', rubro: p.rubro ?? '' })}
                >
                  <PencilSimple />
                </Button>
              </li>
            ))}
            {lista.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">Ningún producto coincide.</li>}
          </ul>
          {productos.some((p) => !p.activo) && (
            <button type="button" className="text-xs text-muted-foreground hover:underline" onClick={() => setVerArchivados((v) => !v)}>
              {verArchivados ? 'Ocultar archivados' : 'Ver archivados'}
            </button>
          )}
        </div>
      )}
    </Hoja>
  )
}
