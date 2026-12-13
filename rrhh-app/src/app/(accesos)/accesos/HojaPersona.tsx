'use client'

// Alta y edición de una persona de la planilla (nombre, con qué entra y la nota de los usuarios
// de hoy). Quitar = activo false (se puede deshacer desde el aviso). Nada de esto toca usuarios
// reales de ningún sistema.
import { useState } from 'react'
import { Hoja, HojaCabecera } from '@/components/ui/hoja'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { PersonaAccesos } from '@/modules/accesos/db'

export function HojaPersona({
  abierta,
  modo,
  persona,
  onCerrar,
  onAgregar,
  onGuardar,
  onQuitar,
}: {
  abierta: boolean
  modo: 'nueva' | 'editar'
  persona: PersonaAccesos | null
  onCerrar: () => void
  /** Devuelve el error para mostrar, o null si salió bien. */
  onAgregar: (d: { nombre: string; login: string }) => Promise<string | null>
  onGuardar: (d: { nombre: string; login: string; usuarios_hoy: string }) => void
  onQuitar: () => void
}) {
  return (
    <Hoja abierta={abierta} onCerrar={onCerrar} etiqueta={{ id: 'hoja-persona-accesos' }}>
      {abierta && (
        <Formulario
          key={`${modo}-${persona?.id ?? 'nueva'}`}
          modo={modo}
          persona={persona}
          onCerrar={onCerrar}
          onAgregar={onAgregar}
          onGuardar={onGuardar}
          onQuitar={onQuitar}
        />
      )}
    </Hoja>
  )
}

function Formulario({
  modo,
  persona,
  onCerrar,
  onAgregar,
  onGuardar,
  onQuitar,
}: {
  modo: 'nueva' | 'editar'
  persona: PersonaAccesos | null
  onCerrar: () => void
  onAgregar: (d: { nombre: string; login: string }) => Promise<string | null>
  onGuardar: (d: { nombre: string; login: string; usuarios_hoy: string }) => void
  onQuitar: () => void
}) {
  const [nombre, setNombre] = useState(persona?.nombre ?? '')
  const [login, setLogin] = useState(persona?.login ?? '')
  const [hoy, setHoy] = useState(persona?.usuarios_hoy ?? '')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const editando = modo === 'editar' && persona

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    if (!nombre.trim()) return setError('Escribí el nombre.')
    if (editando) return onGuardar({ nombre, login, usuarios_hoy: hoy })
    setEnviando(true)
    const err = await onAgregar({ nombre, login })
    setEnviando(false)
    setError(err)
  }

  const campo = 'block text-sm font-medium text-foreground mb-1.5'
  return (
    <>
      <HojaCabecera tituloId="hoja-persona-accesos" titulo={editando ? persona.nombre : 'Agregar persona'} onCerrar={onCerrar} />
      <form onSubmit={enviar} className="flex min-h-0 flex-1 flex-col">
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4 md:p-5">
          <div>
            <label htmlFor="acc-nombre" className={campo}>Nombre</label>
            <Input id="acc-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="off" data-autofocus maxLength={120} required />
          </div>
          <div>
            <label htmlFor="acc-login" className={campo}>Entra con</label>
            <Input id="acc-login" value={login} onChange={(e) => setLogin(e.target.value)} autoComplete="off" placeholder="nombre.apellido@tecnophos.com.ar" maxLength={120} className="font-mono" />
          </div>
          {editando && (
            <div>
              <label htmlFor="acc-hoy" className={campo}>Usuarios de hoy que se cierran</label>
              <textarea
                id="acc-hoy"
                value={hoy}
                onChange={(e) => setHoy(e.target.value)}
                rows={3}
                maxLength={500}
                className="min-h-10 w-full rounded-[10px] border border-input bg-card px-3 py-2 text-base focus:border-ring focus:ring-2 focus:ring-ring/15 focus:outline-none md:text-sm"
              />
            </div>
          )}
          {error && <p role="alert" className="rounded-xl bg-danger-subtle px-3 py-2.5 text-[13px] text-danger-text">{error}</p>}
        </div>
        <div className="flex items-center gap-2 border-t border-divisor p-4 pb-[calc(16px+env(safe-area-inset-bottom))] md:px-5">
          {editando && (
            <Button type="button" variant="destructive" onClick={() => { if (window.confirm(`¿Sacar a ${persona.nombre} de la planilla?`)) onQuitar() }}>
              Quitar de la planilla
            </Button>
          )}
          <Button type="submit" disabled={enviando} className="ml-auto">
            {editando ? 'Guardar' : enviando ? 'Agregando…' : 'Agregar'}
          </Button>
        </div>
      </form>
    </>
  )
}
