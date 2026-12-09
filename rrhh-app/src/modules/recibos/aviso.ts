// ============================================================
// El aviso de recibos: quién tiene recibos para firmar, a quién ya se le avisó
// y a quién le falta. PURO: recibe las filas ya leídas y no toca la base, así
// se testea entero.
//
// El aviso es el mail que dice "tenés un recibo para firmar" con un link
// nuevo. Lo manda quien liquida, con el botón "Enviar recibos" de /firmas,
// cuando ya revisó que lo cargado está bien. No sale solo al cargar: entre que
// el lector sube los PDF y que alguien los mira puede aparecer una liquidación
// mal hecha, y un mail que ya salió no se puede despedir.
// ============================================================
import { diaClaveAR } from '@/lib/fechas-ar'
import { BAJA_POR_CORRECCION, mismoMail } from './onboarding-servidor'

export const TIPO_AVISO = 'aviso'

/** Cuántos meses para atrás se siguen mostrando los recibos ya firmados. */
export const MESES_FIRMADOS_VISIBLES = 3

export interface FilaEmpleadoAviso {
  id: string
  /** Puede estar de baja: la liquidación final es justo de quien ya se fue. */
  activo: boolean
  nombre: string
  apellido: string | null
  email: string | null
  tieneCuil: boolean
  tieneFirma: boolean
  empresa: string
  empresaSlug: string
}

export interface FilaReciboAviso {
  empleado_id: string
  tipo: string
  periodo: string
  estado: string
  created_at: string
}

export interface FilaMailAviso {
  empleado_id: string
  destinatario: string
  estado: string
  error: string | null
  created_at: string
}

/** Un link de firma (aviso o bienvenida) y cuándo se entró por última vez con él. */
export interface FilaTokenAviso {
  empleado_id: string
  ultimo_uso_at: string | null
}

export interface ReciboCorto {
  tipo: string
  periodo: string
}

export interface ConRecibos {
  id: string
  activo: boolean
  nombre: string
  apellido: string | null
  empresa: string
  empresaSlug: string
  email: string | null
  tieneCuil: boolean
  tieneFirma: boolean
  /** Los que faltan firmar, del período más nuevo al más viejo. */
  pendientes: ReciboCorto[]
  /** Firmados de los últimos {@link MESES_FIRMADOS_VISIBLES} meses. */
  firmados: number
  /** Cuándo entró el pendiente más nuevo: un aviso anterior no lo cubre. */
  cargadoAt: string | null
  /** El último aviso que salió al mail que tiene HOY y cubre lo cargado. */
  avisadoAt: string | null
  /**
   * La última vez que entró a un link (puso su CUIL) después de que se cargó
   * lo que tiene pendiente. Se mide desde la carga y no desde el último aviso:
   * si entró con el primer link, un reenvío no lo vuelve a marcar "no entró".
   * null = no entró (o no hay aviso): no vio el mail, le cayó en spam o no lo abrió.
   */
  entroAt: string | null
  /**
   * El último aviso salió, pero a otra dirección: el mail se corrigió después
   * (casi siempre porque rebotó). Hay que mandarlo de nuevo y dar de baja ese.
   */
  avisoAOtra: boolean
  /** El último intento que falló, si no salió nada después. */
  error: string | null
}

export type EstadoAviso = 'firmo' | 'avisado' | 'error' | 'falta' | 'listo'

/**
 * Arma la lista de la pestaña Recibos.
 *
 * Aparece quien tiene algo pendiente O firmó algo en los últimos meses: la
 * pantalla sirve también para ver quién ya firmó, no solo a quién avisar.
 * Los anulados (una liquidación que se rehízo) no cuentan para nada.
 */
export function armarAvisos(
  empleados: FilaEmpleadoAviso[],
  recibos: FilaReciboAviso[],
  mails: FilaMailAviso[],
  ahora: Date = new Date(),
  tokens: FilaTokenAviso[] = []
): ConRecibos[] {
  const hoy = diaClaveAR(ahora)
  // Por instante, no por texto: dos ISO con distinto huso no se ordenan bien
  // comparándolos como strings.
  const ms = (iso: string) => Date.parse(iso)
  const porEmpleado = new Map<string, FilaReciboAviso[]>()
  for (const r of recibos) {
    if (r.estado !== 'pendiente' && r.estado !== 'firmado') continue
    const lista = porEmpleado.get(r.empleado_id) ?? []
    lista.push(r)
    porEmpleado.set(r.empleado_id, lista)
  }

  // El más nuevo primero, con el que salió y el que falló por separado.
  const ordenados = [...mails].sort((a, b) => ms(b.created_at) - ms(a.created_at))
  const salio = new Map<string, FilaMailAviso>()
  const fallo = new Map<string, FilaMailAviso>()
  for (const m of ordenados) {
    if (m.estado === 'enviado') {
      if (!salio.has(m.empleado_id)) salio.set(m.empleado_id, m)
    } else if (m.error !== BAJA_POR_CORRECCION && !fallo.has(m.empleado_id)) {
      fallo.set(m.empleado_id, m)
    }
  }

  // Cualquier link sirve para entrar (el del aviso y el de bienvenida muestran
  // los mismos pendientes), así que vale el uso más nuevo de todos.
  const entro = new Map<string, string>()
  for (const t of tokens) {
    if (!t.ultimo_uso_at) continue
    const previo = entro.get(t.empleado_id)
    if (!previo || ms(t.ultimo_uso_at) > ms(previo)) entro.set(t.empleado_id, t.ultimo_uso_at)
  }

  const out: ConRecibos[] = []
  for (const e of empleados) {
    const suyos = porEmpleado.get(e.id)
    if (!suyos?.length) continue

    const pend = suyos
      .filter((r) => r.estado === 'pendiente')
      .sort((a, b) => b.periodo.localeCompare(a.periodo) || ms(b.created_at) - ms(a.created_at))
    const cargadoAt = pend.reduce<string | null>((max, r) => (!max || ms(r.created_at) > ms(max) ? r.created_at : max), null)

    const ultimo = salio.get(e.id)
    const aOtra = Boolean(ultimo) && pend.length > 0 && !mismoMail(ultimo!.destinatario, e.email)
    // Un aviso cubre lo cargado si fue a la dirección que tiene hoy y salió
    // DESPUÉS de que entrara el pendiente más nuevo... o salió HOY. El tope es
    // de un aviso por día, así que hoy no se le puede mandar otro igual; y no
    // hace falta: el link que ya tiene muestra todos sus pendientes, también
    // el que entró después.
    const cubre =
      Boolean(ultimo) &&
      !aOtra &&
      (!cargadoAt || ms(ultimo!.created_at) >= ms(cargadoAt) || diaClaveAR(ultimo!.created_at) === hoy)
    const f = fallo.get(e.id)
    const error = f && (!ultimo || ms(f.created_at) > ms(ultimo.created_at)) ? (f.error ?? 'Falló sin detalle') : null
    const avisadoAt = cubre ? ultimo!.created_at : null
    const uso = entro.get(e.id)
    const desde = cargadoAt ?? avisadoAt
    const entroAt = avisadoAt && desde && uso && ms(uso) >= ms(desde) ? uso : null

    out.push({
      id: e.id,
      activo: e.activo,
      nombre: e.nombre,
      apellido: e.apellido,
      empresa: e.empresa,
      empresaSlug: e.empresaSlug,
      email: e.email,
      tieneCuil: e.tieneCuil,
      tieneFirma: e.tieneFirma,
      pendientes: pend.map((r) => ({ tipo: r.tipo, periodo: r.periodo })),
      firmados: suyos.filter((r) => r.estado === 'firmado').length,
      cargadoAt,
      avisadoAt,
      entroAt,
      avisoAOtra: aOtra,
      error,
    })
  }
  return out
}

export function estadoAviso(c: ConRecibos): EstadoAviso {
  if (c.pendientes.length === 0) return 'firmo'
  if (c.avisadoAt) return 'avisado'
  if (!c.email || !c.tieneCuil) return 'falta'
  if (c.error) return 'error'
  return 'listo'
}

/**
 * ¿Se le puede mandar el aviso? Tiene que tener algo para firmar, un mail, y
 * CUIL (sin CUIL la puerta del link no abre), y no tener ya un aviso que
 * cubra lo cargado.
 */
export function puedeAvisar(c: ConRecibos): boolean {
  const e = estadoAviso(c)
  return e === 'listo' || e === 'error'
}

/**
 * ¿Se le puede REENVIAR el aviso? Ya se le mandó, sigue sin firmar y el último
 * salió un día anterior: la base admite un aviso por persona por día
 * (`recibo_mails_uno_por_dia_tipo`, migración 34), así que hoy no se puede.
 * El link viejo sigue sirviendo; el reenvío manda uno nuevo para quien no
 * encuentra el mail.
 */
export function puedeReenviar(c: ConRecibos, ahora: Date = new Date()): boolean {
  return (
    estadoAviso(c) === 'avisado' &&
    Boolean(c.email) &&
    c.tieneCuil &&
    diaClaveAR(c.avisadoAt!) !== diaClaveAR(ahora)
  )
}

export function resumenAvisos(cs: ConRecibos[]) {
  const est = cs.map(estadoAviso)
  return {
    total: cs.length,
    firmaron: est.filter((e) => e === 'firmo').length,
    avisados: est.filter((e) => e === 'avisado').length,
    sinAvisar: est.filter((e) => e === 'listo' || e === 'error').length,
    sinDatos: est.filter((e) => e === 'falta').length,
  }
}

/** Primer día del mes que está {@link MESES_FIRMADOS_VISIBLES} meses atrás, en hora AR. */
export function desdeFirmadosVisibles(ahora: Date = new Date()): string {
  const [anio, mes] = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
  })
    .format(ahora)
    .split('-')
    .map(Number)
  const total = anio * 12 + (mes - 1) - MESES_FIRMADOS_VISIBLES
  const a = Math.floor(total / 12)
  const m = (total % 12) + 1
  return `${a}-${String(m).padStart(2, '0')}-01`
}
