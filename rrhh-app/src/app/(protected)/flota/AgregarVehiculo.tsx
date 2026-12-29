'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { mensajeError } from '@/lib/errores'
import { avisoPatenteDuplicada, normalizarPatente, type DuplicadoPatente } from '@/lib/vehiculos'
import { TIPOS_VEHICULO, TIPO_VEHICULO_LABEL, inferirTipo, type TipoVehiculo } from '@/modules/flota/reglas'
import { Button } from '@/components/ui/button'
import { Hoja, HojaCabecera } from '@/components/ui/hoja'

type Empresa = { id: string; nombre: string; slug: string }

const VACIO = { patente: '', tipo: '', marca: '', modelo: '', anio: '', conductor: '' }
const input = 'min-h-10 w-full rounded-[10px] border border-input bg-card px-3 py-2 text-sm focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/15'
const rotulo = 'mb-1 block text-[13px] font-medium text-texto-2'

/**
 * Alta de un vehículo desde Flota (también se puede desde Habilitaciones). Escribe con el cliente
 * de la sesión: la RLS decide. El QR, el token y el plan de mantenimiento los pone la base; al
 * guardar se abre la ficha, donde se imprime el QR y se carga lo demás.
 */
export function AgregarVehiculo({ empresas }: { empresas: Empresa[] }) {
  const router = useRouter()
  const [abierta, setAbierta] = useState(false)
  const [f, setF] = useState(VACIO)
  const [empresaId, setEmpresaId] = useState('')
  const [guardando, setGuardando] = useState(false)
  // La patente ya está en otra empresa del grupo: se avisa y se puede cargar igual.
  const [aviso, setAviso] = useState<string | null>(null)
  const set = (clave: keyof typeof VACIO, valor: string) => { setF((p) => ({ ...p, [clave]: valor })); if (clave === 'patente') setAviso(null) }
  const empresa = empresas.length === 1 ? empresas[0] : empresas.find((e) => e.id === empresaId)

  function abrir() {
    setF(VACIO)
    setEmpresaId('')
    setAviso(null)
    setAbierta(true)
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    if (guardando) return
    const patente = normalizarPatente(f.patente)
    if (!empresa) return void toast.error('Elegí la empresa.')
    if (!patente) return void toast.error('La patente es requerida.')
    const anio = f.anio.trim()
    if (anio && (!/^\d{4}$/.test(anio) || Number(anio) < 1980 || Number(anio) > new Date().getFullYear() + 1)) return void toast.error('Revisá el año.')

    setGuardando(true)
    const supabase = createClient()
    // En la misma empresa es un error (también si está dado de baja: volver a cargarlo partiría el historial).
    const { data: propios, error: eLeer } = await supabase.from('vehiculos').select('patente, activo').eq('empresa_id', empresa.id)
    if (eLeer) { setGuardando(false); return void toast.error(mensajeError(eLeer, 'revisar la patente')) }
    const igual = propios.find((v) => normalizarPatente(v.patente) === patente)
    if (igual) {
      setGuardando(false)
      return void toast.error(igual.activo === false ? 'Esa patente ya está en la empresa, dada de baja.' : 'Ya existe un vehículo con esa patente.')
    }
    // En OTRA empresa es un aviso, y lo contesta el servidor: la RLS puede no dejarla ver desde acá.
    if (!aviso) {
      try {
        const res = await fetch(`/api/vehiculos/patente?patente=${encodeURIComponent(patente)}&empresa=${empresa.id}`)
        const texto = avisoPatenteDuplicada(((await res.json()) as { duplicados?: DuplicadoPatente[] }).duplicados ?? [])
        if (texto) { setGuardando(false); return setAviso(texto) }
      } catch {
        // El aviso es una ayuda: si no se pudo averiguar, el alta sigue.
      }
    }

    const marca = f.marca.trim() || null
    const modelo = f.modelo.trim() || null
    const { data, error } = await supabase
      .from('vehiculos')
      .insert({
        empresa_id: empresa.id,
        patente,
        marca,
        modelo,
        anio: anio ? Number(anio) : null,
        tipo: (f.tipo || inferirTipo(marca, modelo, patente)) as TipoVehiculo,
        conductor_nombre: f.conductor.trim() || null,
        activo: true,
      })
      .select('id')
      .single()
    setGuardando(false)
    if (error || !data) return void toast.error(mensajeError(error, 'agregar el vehículo'))
    toast.success(`Vehículo ${patente} agregado`)
    setAbierta(false)
    router.push(`/flota/${data.id}`)
    router.refresh()
  }

  const texto = (clave: keyof typeof VACIO, titulo: string, extra: React.ComponentProps<'input'> = {}) => (
    <div>
      <label htmlFor={`veh-${clave}`} className={rotulo}>{titulo}</label>
      <input id={`veh-${clave}`} value={f[clave]} onChange={(e) => set(clave, e.target.value)} disabled={guardando} className={input} {...extra} />
    </div>
  )

  return (
    <>
      <Button onClick={abrir} className="h-auto py-2.5"><Plus strokeWidth={1.75} />Agregar vehículo</Button>
      <Hoja abierta={abierta} onCerrar={() => setAbierta(false)} etiqueta={{ id: 'hoja-vehiculo' }}>
        <HojaCabecera tituloId="hoja-vehiculo" rotulo={empresas.length === 1 ? empresas[0].nombre : undefined} titulo="Agregar vehículo" onCerrar={() => setAbierta(false)} />
        <form onSubmit={guardar} className="flex min-h-0 flex-1 flex-col">
          <div className="grid flex-1 auto-rows-min grid-cols-2 gap-4 overflow-y-auto overscroll-contain p-4 md:p-5">
            {empresas.length > 1 && (
              <div className="col-span-2">
                <label htmlFor="veh-empresa" className={rotulo}>Empresa</label>
                <select id="veh-empresa" value={empresaId} onChange={(e) => { setEmpresaId(e.target.value); setAviso(null) }} disabled={guardando} className={input}>
                  <option value="">Elegir…</option>
                  {empresas.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
                </select>
              </div>
            )}
            {texto('patente', 'Patente', { autoFocus: true, autoComplete: 'off', className: `${input} font-mono uppercase` })}
            <div>
              <label htmlFor="veh-tipo" className={rotulo}>Tipo</label>
              <select id="veh-tipo" value={f.tipo} onChange={(e) => set('tipo', e.target.value)} disabled={guardando} className={input}>
                <option value="">Según el modelo</option>
                {TIPOS_VEHICULO.map((t) => <option key={t} value={t}>{TIPO_VEHICULO_LABEL[t]}</option>)}
              </select>
            </div>
            {texto('marca', 'Marca')}
            {texto('modelo', 'Modelo')}
            {texto('anio', 'Año', { inputMode: 'numeric', maxLength: 4 })}
            {texto('conductor', 'Conductor habitual')}
            {aviso && <p role="alert" className="col-span-2 rounded-[10px] border border-warning/30 bg-warning-subtle px-3 py-2.5 text-xs leading-relaxed text-warning-text">{aviso}</p>}
          </div>
          <div className="flex justify-end gap-2 border-t border-divisor px-4 py-3 md:px-5">
            <Button type="button" variant="outline" onClick={() => setAbierta(false)}>Cancelar</Button>
            <Button type="submit" disabled={guardando || !f.patente.trim() || !empresa}>{guardando ? 'Guardando…' : aviso ? 'Cargarla igual' : 'Agregar vehículo'}</Button>
          </div>
        </form>
      </Hoja>
    </>
  )
}
