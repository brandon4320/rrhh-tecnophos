import { NextResponse } from 'next/server'
import { sesionApi } from '@/lib/auth/session'
import { LEGAJO_ESCRITURA } from '@/lib/auth/roles'
import { validarContacto } from '@/lib/contacto'

/**
 * Cambia el mail y el CUIL de un empleado.
 *
 * Son los dos datos que deciden si alguien puede recibir y abrir su link de
 * firma, y hasta ahora entraban solo por el script de emparejamiento o por
 * SQL: una persona con el mail mal cargado quedaba trabada sin forma de
 * arreglarla desde la app.
 *
 * ── Permisos ──────────────────────────────────────────────────
 * Va con el cliente de SESIÓN, no con el admin: `empleados` SÍ tiene policies
 * de escritura y la RLS ya resuelve las dos preguntas —rol de RRHH y
 * `empresa_acceso`—, así que un id de otra empresa escrito a mano no actualiza
 * ninguna fila. `LEGAJO_ESCRITURA` espeja `app_es_rrhh()` (AGENTS.md §5): está
 * para que la pantalla no muestre un formulario que después falla, no para
 * reemplazar a la RLS.
 *
 * No pide `ve_recibos`: esto es un dato del legajo, no un recibo. Que hoy se
 * edite desde /firmas es dónde está el botón, no de quién es el dato. La
 * excepción son los empleados con recibos RESERVADOS (migración 45): ahí lo
 * frena un trigger de la base y se devuelve su mensaje.
 *
 * El cambio queda en `auditoria` por el trigger de la migración 28: quién,
 * cuándo, y los valores de antes y después.
 */
export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f-]{36}$/i

export async function PATCH(request: Request) {
  const s = await sesionApi(LEGAJO_ESCRITURA)
  if ('error' in s) return s.error
  const { supabase } = s

  const cuerpo = (await request.json().catch(() => null)) as
    | { id?: unknown; email?: unknown; cuil?: unknown; forzar?: unknown }
    | null

  const id = typeof cuerpo?.id === 'string' ? cuerpo.id : ''
  if (!UUID.test(id)) {
    return NextResponse.json({ error: 'No se entendió a quién editar.' }, { status: 400 })
  }

  // ★ Un campo que NO viene no se toca. Un campo que viene VACÍO sí.
  //
  // La diferencia importa porque los dos borrados son invisibles: dejan a la
  // persona afuera de su propio link y el guardado contesta que salió bien.
  //   · `cuil` ausente o vacío → se deja el que haya. La pantalla no muestra
  //     el CUIL cargado (son datos de 94 personas a la vista para corregir el
  //     de una), así que el campo aparece vacío siempre; si vacío significara
  //     "borralo", editarle el mail a alguien le borraría el CUIL. Y borrar un
  //     CUIL no arregla nada, así que el caso contrario no existe.
  //   · `email` ausente → se deja el que haya; vacío → se borra. La pantalla
  //     SÍ lo muestra, así que vaciarlo a mano es una orden; pero un pedido
  //     que ni menciona el mail no está pidiendo nada sobre el mail.
  const mandaEmail = typeof cuerpo?.email === 'string'
  const escrito = typeof cuerpo?.cuil === 'string' ? cuerpo.cuil.trim() : ''
  const v = validarContacto(mandaEmail ? (cuerpo!.email as string) : '', escrito)
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 })
  const email = mandaEmail ? v.valor.email : undefined
  const cuil = escrito ? v.valor.cuil : undefined

  // ── Repetidos ──
  // Se busca con el cliente de sesión, así que solo ve las empresas que esa
  // persona ve. Es a propósito: avisar de un choque en una empresa ajena
  // obligaría a mostrar de quién es, y eso es justo lo que la RLS esconde. Lo
  // que de verdad protege es la puerta del link, que pide los últimos 4 del
  // CUIL del dueño: un mail puesto por error en la persona equivocada no abre
  // los recibos de nadie.
  if (email || cuil) {
    // Dos consultas con `.eq()` y no una sola con `.or()`: el `or` de PostgREST
    // se arma pegando texto, y un mail con una coma adentro —que la validación
    // de forma deja pasar— partiría el filtro en dos condiciones inventadas.
    const porCampo = (campo: 'email' | 'cuil', valor: string) =>
      supabase
        .from('empleados')
        .select('id, nombre, apellido, email, cuil, activo')
        .eq(campo, valor)
        .neq('id', id)
        .limit(3)

    const [pm, pc] = await Promise.all([
      email ? porCampo('email', email) : Promise.resolve({ data: [], error: null }),
      cuil ? porCampo('cuil', cuil) : Promise.resolve({ data: [], error: null }),
    ])

    if (pm.error || pc.error) {
      console.error('[contacto] buscar repetidos:', pm.error?.message ?? pc.error?.message)
      return NextResponse.json({ error: 'El sistema no está disponible. Probá en unos minutos.' }, { status: 503 })
    }
    const choques = [...(pm.data ?? []), ...(pc.data ?? [])]

    const nombreDe = (e: { nombre: string; apellido: string | null }) =>
      `${e.apellido ?? ''} ${e.nombre}`.trim()

    // Los dos choques AVISAN y dejan seguir; ninguno corta.
    //
    // El del mail porque pasa de verdad: dos personas de la casa comparten una
    // casilla. El del CUIL porque, aunque dos personas no comparten CUIL, UNA
    // persona sí puede tener dos legajos en el grupo —Tecnophos y ADC son
    // empresas distintas con nóminas distintas— y ahí el mismo CUIL va en los
    // dos. Cortar con un error dejaría ese caso sin salida más que por SQL,
    // que es justo el agujero que este botón vino a tapar.
    const mismoCuil = cuil ? choques.find((e) => e.cuil === cuil) : undefined
    const mismoMail = email ? choques.find((e) => e.email === email) : undefined
    const deBaja = (e: { activo: boolean | null }) => (e.activo === false ? ' (dado de baja)' : '')

    if (cuerpo?.forzar !== true && (mismoCuil || mismoMail)) {
      const avisos = [
        mismoCuil &&
          `Ese CUIL ya está cargado en ${nombreDe(mismoCuil)}${deBaja(mismoCuil)}. Si no es la misma persona con dos legajos, uno de los dos está mal.`,
        mismoMail &&
          `Ese mail ya es el de ${nombreDe(mismoMail)}${deBaja(mismoMail)}. Las dos personas van a recibir su propio link a la misma casilla.`,
      ].filter(Boolean)
      return NextResponse.json({ aviso: avisos.join(' ') })
    }
  }

  // Solo los campos que el pedido trajo. Un `update({})` lo rechaza PostgREST,
  // pero a esa altura ya pasó la validación: si no hay nada que cambiar, se
  // contesta que no hay nada que cambiar.
  const cambios = { ...(mandaEmail ? { email } : {}), ...(cuil ? { cuil } : {}) }
  if (Object.keys(cambios).length === 0) {
    return NextResponse.json({ error: 'No mandaste nada para cambiar.' }, { status: 400 })
  }

  const { data, error } = await supabase
    .from('empleados')
    .update(cambios)
    .eq('id', id)
    .select('id, email, cuil')
    .maybeSingle()

  if (error) {
    // RS403 = lo frenó el trigger de la migración 45 (SQLSTATE propio, no el 42501 de la
    // RLS): el mail y el CUIL de alguien con recibos reservados solo los cambian Brandon o
    // Mariano (el aviso de firma va a ese mail y se entra con ese CUIL). El texto es el del
    // trigger, escrito para mostrarse.
    if (error.code === 'RS403') return NextResponse.json({ error: error.message }, { status: 403 })
    console.error('[contacto] guardar:', error.message)
    return NextResponse.json({ error: 'No se pudo guardar. Probá de nuevo.' }, { status: 500 })
  }
  // Sin filas: la RLS no deja tocar a esa persona (otra empresa) o no existe.
  // Hacia afuera es lo mismo, y tiene que serlo: distinguirlos diría si existe.
  if (!data) {
    return NextResponse.json({ error: 'No se pudo guardar: esa persona no está en lo que podés editar.' }, { status: 403 })
  }

  return NextResponse.json({ ok: true, empleado: data })
}
