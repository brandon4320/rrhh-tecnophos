import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { sesionApi } from '@/lib/auth/session'
import { RRHH_ROLES } from '@/lib/auth/roles'
import { SIN_PERMISO_RECIBOS } from '@/modules/documentos/reglas'
import { enviarMail, hayCanalMail, urlApp } from '@/lib/mail'
import { linkDeFirma, mailAviso } from '@/modules/recibos/mail'
import { crearToken } from '@/modules/recibos/servidor'
import { darDeBajaEnviosAOtraCasilla, marcarMailError, reservarMail, revocarToken, TANDA } from '@/modules/recibos/onboarding-servidor'
import { estadoAviso, puedeAvisar, puedeReenviar, TIPO_AVISO } from '@/modules/recibos/aviso'
import { candidatosAviso } from '@/modules/recibos/aviso-servidor'

/**
 * "Enviar recibos": manda el aviso con el link para firmar a una TANDA de
 * empleados que tienen recibos pendientes.
 *
 * Es la misma mecánica que `/api/recibos/onboarding` y por las mismas
 * razones (ver ese archivo): de a {@link TANDA} para no pasarse del tiempo de
 * la función, permiso `ve_recibos` chequeado a mano antes de usar el cliente
 * admin, y la lista RELEÍDA con el cliente de sesión, así la RLS decide a
 * quién se le puede escribir y lo que mandó la pantalla no se cree.
 *
 * Tope: un aviso por día por persona (`recibo_mails_uno_por_dia_tipo`,
 * migración 34). Si se carga otro recibo el mismo día después del aviso, el
 * segundo sale al día siguiente.
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 60

type Resultado =
  | { id: string; estado: 'enviado' }
  | { id: string; estado: 'omitido'; motivo: string }
  | { id: string; estado: 'error'; motivo: string }

const UUID = /^[0-9a-f-]{36}$/i

const MOTIVO: Record<string, string> = {
  firmo: 'Ya firmó todo',
  avisado: 'Ya se le mandó hoy',
  falta: 'Le falta el mail o el CUIL',
}

export async function POST(request: Request) {
  const s = await sesionApi(RRHH_ROLES, 'No tenés permisos para esto.')
  if ('error' in s) return s.error
  const { supabase, sesion } = s
  if (!sesion.veRecibos) {
    return NextResponse.json({ error: SIN_PERMISO_RECIBOS }, { status: 403 })
  }

  const cuerpo = (await request.json().catch(() => null)) as { ids?: unknown } | null
  const ids = Array.isArray(cuerpo?.ids) ? cuerpo.ids.filter((x): x is string => typeof x === 'string' && UUID.test(x)) : []
  if (!ids.length) {
    return NextResponse.json({ error: 'No se entendió a quién mandarle el mail.' }, { status: 400 })
  }
  if (ids.length > TANDA) {
    return NextResponse.json({ error: `De a ${TANDA} como máximo.` }, { status: 400 })
  }

  if (!hayCanalMail()) {
    return NextResponse.json(
      { error: 'Falta configurar la casilla de mail (GMAIL_USER y GMAIL_APP_PASSWORD).' },
      { status: 503 }
    )
  }
  const base = urlApp()
  if (!base) {
    return NextResponse.json(
      { error: 'Falta configurar la dirección pública del sistema (NEXT_PUBLIC_APP_URL).' },
      { status: 503 }
    )
  }

  const lista = await candidatosAviso(supabase)
  if (lista.error) {
    console.error('[aviso] leer candidatos:', lista.error.message)
    return NextResponse.json({ error: 'El sistema no está disponible. Probá en unos minutos.' }, { status: 503 })
  }
  const porId = new Map(lista.data.map((c) => [c.id, c]))

  const admin = createAdminClient()
  const resultados: Resultado[] = []

  for (const id of ids) {
    const c = porId.get(id)
    if (!c) {
      resultados.push({ id, estado: 'omitido', motivo: 'No tiene recibos para firmar' })
      continue
    }
    // Primer aviso, o reenvío a quien ya lo tiene de un día anterior y sigue
    // sin firmar (no encuentra el mail). Hoy no: el tope es uno por día.
    if (!(puedeAvisar(c) || puedeReenviar(c)) || !c.email) {
      // Un avisado al que después le borraron el mail o el CUIL no es "ya se
      // le mandó hoy": le faltan datos.
      const motivo = !c.email || !c.tieneCuil ? MOTIVO.falta : MOTIVO[estadoAviso(c)]
      resultados.push({ id, estado: 'omitido', motivo: motivo ?? 'No se le puede mandar' })
      continue
    }

    // El último aviso fue a una dirección que después se corrigió: se da de
    // baja (libera el tope del día y anula ese link) antes de mandar el nuevo.
    if (c.avisoAOtra) {
      try {
        await darDeBajaEnviosAOtraCasilla(admin, c.id, c.email, TIPO_AVISO)
      } catch (e) {
        console.error('[aviso] dar de baja el envío anterior:', c.id, e)
        resultados.push({ id, estado: 'error', motivo: 'No se pudo dar de baja el envío a la dirección vieja' })
        continue
      }
    }

    // El token en claro existe SOLO desde acá hasta que sale el mail. Nunca se loguea.
    let token: { token: string; id: string }
    try {
      token = await crearToken(admin, c.id)
    } catch (e) {
      console.error('[aviso] crear token:', c.id, e)
      resultados.push({ id, estado: 'error', motivo: 'No se pudo generar el link' })
      continue
    }

    const armado = mailAviso({
      nombre: c.nombre,
      link: linkDeFirma(base, token.token),
      recibos: c.pendientes,
      tieneFirma: c.tieneFirma,
    })

    let reserva
    try {
      reserva = await reservarMail(admin, {
        empleadoId: c.id,
        destinatario: c.email,
        asunto: armado.asunto,
        tokenId: token.id,
        tipo: TIPO_AVISO,
      })
    } catch (e) {
      console.error('[aviso] reservar mail:', c.id, e)
      await revocarToken(admin, token.id)
      resultados.push({ id, estado: 'error', motivo: 'No se pudo registrar el envío' })
      continue
    }
    if ('duplicado' in reserva) {
      await revocarToken(admin, token.id)
      resultados.push({ id, estado: 'omitido', motivo: 'Ya se le mandó hoy' })
      continue
    }

    const envio = await enviarMail({ para: c.email, asunto: armado.asunto, texto: armado.texto, html: armado.html })
    if (!envio.ok) {
      // Igual que el onboarding: la fila pasa a 'error' (libera el tope del
      // día) y el token NO se revoca, porque un error de SMTP no prueba que el
      // mail no haya llegado.
      await marcarMailError(admin, reserva.id, envio.error)
      resultados.push({ id, estado: 'error', motivo: envio.error })
      continue
    }

    resultados.push({ id, estado: 'enviado' })
  }

  return NextResponse.json({
    resultados,
    enviados: resultados.filter((r) => r.estado === 'enviado').length,
    errores: resultados.filter((r) => r.estado === 'error').length,
    omitidos: resultados.filter((r) => r.estado === 'omitido').length,
  })
}
