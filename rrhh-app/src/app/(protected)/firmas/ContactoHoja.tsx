'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Hoja, HojaCabecera } from '@/components/ui/hoja'
import { Monograma } from '@/components/ui/monograma'
import { mensajeError } from '@/lib/errores'
import type { Candidato } from '@/modules/recibos/onboarding-servidor'
import { inputCls, labelCls } from '../stock/estilos'
import { Etiquetas } from '@/components/ui/etiquetas'

/**
 * Editar el mail y el CUIL de una persona, sin salir de la pantalla.
 *
 * Son los dos únicos datos que hacen falta para que el link de firma sirva, y
 * hasta ahora no se podían escribir desde ningún lado de la app: entraban por
 * el script de emparejamiento o por SQL. Por eso están acá y no una ficha
 * completa del legajo — se edita lo que esta pantalla necesita.
 *
 * La validación de verdad está en el servidor (`/api/empleados/contacto`) y la
 * frontera es la RLS de `empleados`. Acá no se repite nada: lo que vuelve del
 * server es lo que se muestra.
 */
export default function ContactoHoja({
  persona,
  onCerrar,
  onGuardado,
}: {
  // Lo mínimo: la usan las dos pestañas (Firmas y Recibos), con listas distintas.
  persona: Pick<Candidato, 'id' | 'nombre' | 'apellido' | 'empresa' | 'email' | 'tieneCuil'>
  onCerrar: () => void
  onGuardado: () => void
}) {
  const [email, setEmail] = useState(persona.email ?? '')
  // Arranca vacío aunque tenga uno cargado: no se muestra (ver el comentario
  // del campo) y vacío significa "no lo toques".
  const [cuil, setCuil] = useState('')
  const [guardando, setGuardando] = useState(false)
  // Lo que contestó el server cuando el mail ya es de otra persona. Mientras
  // está, el botón manda `forzar`.
  const [aviso, setAviso] = useState<string | null>(null)

  const nombre = `${persona.apellido ?? ''} ${persona.nombre}`.trim()

  async function guardar(forzar: boolean) {
    if (guardando) return
    setGuardando(true)
    try {
      const res = await fetch('/api/empleados/contacto', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: persona.id, email, cuil, forzar }),
      })
      const payload = await res.json().catch(() => null)
      if (!res.ok) {
        toast.error(payload?.error ?? 'No se pudo guardar.')
        return
      }
      // El server avisa de un choque que se puede pasar por alto: se muestra y
      // se espera otro toque, con los datos tal como están.
      if (payload?.aviso) {
        setAviso(payload.aviso)
        return
      }
      toast.success(`Datos de ${nombre} guardados.`)
      onGuardado()
    } catch (e) {
      toast.error(mensajeError(e, 'guardar los datos'))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Hoja abierta onCerrar={onCerrar} etiqueta={{ id: 'hoja-contacto' }}>
      <HojaCabecera
        tituloId="hoja-contacto"
        tile={<Monograma nombre={nombre} size="sm" redondo />}
        rotulo={persona.empresa}
        titulo={nombre}
        onCerrar={onCerrar}
      />

      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 md:px-5">
        <div>
          <label htmlFor="ct-mail" className={labelCls}>Mail</label>
          <input
            id="ct-mail"
            type="email"
            inputMode="email"
            autoComplete="off"
            data-autofocus
            placeholder="nombre@gmail.com"
            className={inputCls}
            value={email}
            onChange={(e) => { setEmail(e.target.value); setAviso(null) }}
          />
        </div>

        <div>
          <label htmlFor="ct-cuil" className={labelCls}>CUIL</label>
          <input
            id="ct-cuil"
            inputMode="numeric"
            autoComplete="off"
            placeholder={persona.tieneCuil ? 'Cargado — escribilo de nuevo para cambiarlo' : '20-12345678-6'}
            className={inputCls}
            value={cuil}
            onChange={(e) => { setCuil(e.target.value); setAviso(null) }}
          />
          {/* ★ El CUIL NO se muestra: la pantalla la miran cuatro personas y no
              hace falta tener once números de cada empleado a la vista para
              corregir el de uno. Se escribe entero o se deja como está. */}
          <p className="mt-1.5 text-xs text-muted-foreground">
            {persona.tieneCuil
              ? 'Ya tiene uno cargado. Dejalo vacío para no tocarlo.'
              : 'Sin esto no puede abrir su link: la puerta le pide los últimos 4 números.'}
          </p>
        </div>

        {aviso && (
          <div className="rounded-xl border border-warning/40 bg-warning-subtle px-3 py-2.5 text-sm text-warning-text">
            {aviso}
          </div>
        )}
      </div>

      <div className="flex justify-end gap-2 border-t border-divisor px-4 py-3 md:px-5">
        <Button variant="outline" onClick={onCerrar} disabled={guardando}>Cancelar</Button>
        <Button onClick={() => guardar(aviso !== null)} disabled={guardando}>
          <Etiquetas actual={guardando ? 'Guardando…' : aviso ? 'Guardar igual' : 'Guardar'} todas={['Guardando…', aviso ? 'Guardar igual' : 'Guardar']} />
        </Button>
      </div>
    </Hoja>
  )
}
