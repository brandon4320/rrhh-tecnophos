'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { EnvelopeSimple } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { mensajeError } from '@/lib/errores'

/**
 * Prueba el canal de mails contra Gmail sin mandarle nada a nadie. Es un
 * diagnóstico, no un envío: ninguna fila de `recibo_mails`, ningún token,
 * ningún empleado.
 *
 * ★ Prueba el canal ENTERO, no solo la casilla. El envío necesita las dos
 *   cosas —la casilla Y la dirección pública— y corta con 503 si falta
 *   cualquiera de las dos. Un verde que mire solo a Gmail dejaría apretar
 *   Enviar para enterarse recién ahí de que faltaba la URL.
 *
 * Cada intento es un login contra Gmail: si la clave está mal, repetirlo
 * muchas veces seguidas puede hacer que Google bloquee la cuenta por un rato.
 * Se aprieta para confirmar un cambio, no en loop.
 */
export default function ProbarCasilla() {
  const [probando, setProbando] = useState(false)

  async function probar() {
    setProbando(true)
    try {
      const res = await fetch('/api/recibos/probar-casilla', { method: 'POST' })
      const json = await res.json().catch(() => null)
      if (!res.ok) throw new Error(json?.error ?? `El servidor respondió ${res.status}`)
      if (!json) throw new Error('El servidor contestó algo que no se entiende.')

      if (!json.ok) {
        // Con qué probó, además de lo que contestó Gmail: el error de Google
        // no nombra la casilla ni dice si la clave tiene el largo que debería.
        toast.error('Gmail no aceptó la casilla.', {
          description: `${json.error} — Probó con ${json.casilla ?? 'ninguna casilla'} y una clave de ${json.largoClave} caracteres; una contraseña de aplicación tiene 16.`,
          duration: 20_000,
        })
      } else if (!json.url) {
        toast.warning('La casilla anda, pero falta la dirección pública del sistema.', {
          description: 'Sin NEXT_PUBLIC_APP_URL el envío corta igual: los links del mail no se pueden armar.',
          duration: 15_000,
        })
      } else {
        toast.success('El envío está listo.', {
          description: `Manda desde ${json.casilla} y los links van a ${json.url}.`,
        })
      }
    } catch (e) {
      toast.error(mensajeError(e, 'probar la casilla'))
    } finally {
      setProbando(false)
    }
  }

  return (
    <Button variant="outline" onClick={probar} disabled={probando}>
      <EnvelopeSimple size={16} aria-hidden />
      {probando ? 'Probando…' : 'Probar la casilla'}
    </Button>
  )
}
