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
 * edite desde /firmas es dónde está el botón, no de quién es el dato.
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

  // ★ El CUIL vacío NO borra el que haya: se deja como está.
  //
  // La pantalla no muestra el CUIL cargado (son datos de 94 personas a la
  // vista para corregir el de una), así que el campo aparece vacío siempre. Si
  // vacío significara "borralo", editarle el mail a alguien le borraría el
  // CUIL y lo dejaría afuera de su propio link sin que nadie lo note. Tampoco
  // existe el caso contrario: borrar un CUIL no arregla nada.
  //
  // El mail sí: es el único campo que se ve, así que vaciarlo es una orden.
  const escrito = typeof cuerpo?.cuil === 'string' ? cuerpo.cuil.trim() : ''
  const v = validarContacto(typeof cuerpo?.email === 'string' ? cuerpo.email : '', escrito)
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 })
  const { email } = v.valor
  const cuil = escrito ? v.valor.cuil : null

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

    // El CUIL repetido no se puede forzar: dos personas no comparten CUIL, así
    // que uno de los dos legajos está mal y hay que mirarlo antes de pisar
    // nada.
    const mismoCuil = cuil ? choques.find((e) => e.cuil === cuil) : undefined
    if (mismoCuil) {
      return NextResponse.json(
        { error: `Ese CUIL ya está cargado en ${nombreDe(mismoCuil)}. Dos personas no pueden tener el mismo.` },
        { status: 409 }
      )
    }

    // El mail repetido sí: pasa de verdad cuando dos personas de la casa
    // comparten una casilla. Se avisa y se deja seguir.
    const mismoMail = email ? choques.find((e) => e.email === email) : undefined
    if (mismoMail && cuerpo?.forzar !== true) {
      return NextResponse.json({
        aviso: `Ese mail ya es el de ${nombreDe(mismoMail)}${mismoMail.activo === false ? ' (dado de baja)' : ''}. Las dos personas van a recibir su propio link a la misma casilla.`,
      })
    }
  }

  const { data, error } = await supabase
    .from('empleados')
    .update(cuil ? { email, cuil } : { email })
    .eq('id', id)
    .select('id, email, cuil')
    .maybeSingle()

  if (error) {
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
