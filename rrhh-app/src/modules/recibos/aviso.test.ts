import { describe, expect, it } from 'vitest'
import {
  armarAvisos, desdeFirmadosVisibles, estadoAviso, puedeAvisar, puedeReenviar, resumenAvisos,
  type FilaEmpleadoAviso, type FilaMailAviso, type FilaReciboAviso, type FilaTokenAviso,
} from './aviso'
import { BAJA_POR_CORRECCION } from './onboarding-servidor'

const emp = (p: Partial<FilaEmpleadoAviso> = {}): FilaEmpleadoAviso => ({
  id: 'e1',
  activo: true,
  nombre: 'ANA',
  apellido: 'PEREZ',
  email: 'ana@example.com',
  tieneCuil: true,
  tieneFirma: true,
  empresa: 'Tecnophos',
  empresaSlug: 'tecnophos-bb',
  ...p,
})

const rec = (p: Partial<FilaReciboAviso> = {}): FilaReciboAviso => ({
  empleado_id: 'e1',
  tipo: 'mensual',
  periodo: '2026-11-01',
  estado: 'pendiente',
  created_at: '2026-12-05T12:00:00Z',
  ...p,
})

const mail = (p: Partial<FilaMailAviso> = {}): FilaMailAviso => ({
  empleado_id: 'e1',
  destinatario: 'ana@example.com',
  estado: 'enviado',
  error: null,
  created_at: '2026-12-05T13:00:00Z',
  ...p,
})

// "Hoy" fijo y lejos de las fechas de los casos, para que la regla de "ya se
// le mandó hoy" no se mezcle salvo en los tests que la prueban.
const AHORA = new Date('2027-01-15T15:00:00Z')

const uno = (recibos: FilaReciboAviso[], mails: FilaMailAviso[] = [], e = emp(), ahora = AHORA) => {
  const [c] = armarAvisos([e], recibos, mails, ahora)
  return c!
}

describe('armarAvisos', () => {
  it('sin recibos no aparece', () => {
    expect(armarAvisos([emp()], [], [])).toEqual([])
  })

  it('los anulados no cuentan: solo anulados = no aparece', () => {
    expect(armarAvisos([emp()], [rec({ estado: 'anulado' })], [])).toEqual([])
  })

  it('con un pendiente y sin aviso: se le puede avisar', () => {
    const c = uno([rec()])
    expect(estadoAviso(c)).toBe('listo')
    expect(puedeAvisar(c)).toBe(true)
    expect(c.pendientes).toEqual([{ tipo: 'mensual', periodo: '2026-11-01' }])
  })

  it('pendientes del más nuevo al más viejo', () => {
    const c = uno([rec({ periodo: '2026-10-01' }), rec({ periodo: '2026-11-01', tipo: 'sac' })])
    expect(c.pendientes.map((r) => r.periodo)).toEqual(['2026-11-01', '2026-10-01'])
  })

  it('un aviso posterior a la carga lo cubre', () => {
    const c = uno([rec()], [mail()])
    expect(estadoAviso(c)).toBe('avisado')
    expect(puedeAvisar(c)).toBe(false)
  })

  it('un recibo cargado DESPUÉS del último aviso pide otro aviso', () => {
    const c = uno(
      [rec({ created_at: '2026-12-01T12:00:00Z' }), rec({ tipo: 'sac', created_at: '2026-12-20T12:00:00Z' })],
      [mail({ created_at: '2026-12-02T12:00:00Z' })]
    )
    expect(estadoAviso(c)).toBe('listo')
  })

  it('un recibo que entra después de un aviso de HOY no pide otro: tope de uno por día, y el link ya lo muestra', () => {
    const c = uno(
      [rec({ created_at: '2026-12-05T18:00:00Z' })],
      [mail({ created_at: '2026-12-05T13:00:00Z' })],
      emp(),
      new Date('2026-12-05T20:00:00Z')
    )
    expect(estadoAviso(c)).toBe('avisado')
  })

  it('al día siguiente, ese mismo recibo sí pide aviso', () => {
    const c = uno(
      [rec({ created_at: '2026-12-05T18:00:00Z' })],
      [mail({ created_at: '2026-12-05T13:00:00Z' })],
      emp(),
      new Date('2026-12-06T12:00:00Z')
    )
    expect(estadoAviso(c)).toBe('listo')
  })

  it('compara por instante, no por texto (otro huso horario)', () => {
    // 10:30 -03:00 = 13:30 UTC: el aviso es POSTERIOR a la carga de las 13:00 UTC.
    const c = uno([rec({ created_at: '2026-12-05T13:00:00+00:00' })], [mail({ created_at: '2026-12-05T10:30:00-03:00' })])
    expect(estadoAviso(c)).toBe('avisado')
  })

  it('alguien de baja con su liquidación final aparece y se le puede avisar', () => {
    const c = uno([rec({ tipo: 'liquidacion_final' })], [], emp({ activo: false }))
    expect(c.activo).toBe(false)
    expect(puedeAvisar(c)).toBe(true)
  })

  it('aviso a otra dirección (mail corregido): no cubre y se marca', () => {
    const c = uno([rec()], [mail({ destinatario: 'ana@exampel.com' })])
    expect(c.avisoAOtra).toBe(true)
    expect(estadoAviso(c)).toBe('listo')
  })

  it('mayúsculas y espacios no son otra dirección', () => {
    const c = uno([rec()], [mail({ destinatario: ' ANA@example.com ' })])
    expect(c.avisoAOtra).toBe(false)
    expect(estadoAviso(c)).toBe('avisado')
  })

  it('todo firmado: "firmó", aunque el mail haya cambiado', () => {
    const c = uno([rec({ estado: 'firmado' })], [mail({ destinatario: 'otra@x.com' })])
    expect(estadoAviso(c)).toBe('firmo')
    expect(c.avisoAOtra).toBe(false)
    expect(c.firmados).toBe(1)
  })

  it('sin mail o sin CUIL: faltan datos, no se puede avisar', () => {
    expect(estadoAviso(uno([rec()], [], emp({ email: null })))).toBe('falta')
    expect(puedeAvisar(uno([rec()], [], emp({ tieneCuil: false })))).toBe(false)
  })

  it('un fallo posterior al último envío se muestra y se puede reintentar', () => {
    const c = uno(
      [rec({ created_at: '2026-12-10T12:00:00Z' })],
      [mail({ created_at: '2026-12-01T12:00:00Z' }), mail({ estado: 'error', error: '535', created_at: '2026-12-10T13:00:00Z' })]
    )
    expect(estadoAviso(c)).toBe('error')
    expect(c.error).toBe('535')
    expect(puedeAvisar(c)).toBe(true)
  })

  it('un fallo viejo, tapado por un envío posterior, no se muestra', () => {
    const c = uno([rec()], [mail({ estado: 'error', error: '535', created_at: '2026-12-05T12:30:00Z' }), mail()])
    expect(c.error).toBeNull()
  })

  it('la baja por corrección no se muestra como error', () => {
    const c = uno([rec()], [mail({ estado: 'error', error: BAJA_POR_CORRECCION })])
    expect(c.error).toBeNull()
    expect(estadoAviso(c)).toBe('listo')
  })

  it('el mail de otro empleado no cuenta', () => {
    const c = uno([rec()], [mail({ empleado_id: 'e2' })])
    expect(estadoAviso(c)).toBe('listo')
  })
})

describe('resumenAvisos', () => {
  it('cuenta cada estado', () => {
    const lista = armarAvisos(
      [emp({ id: 'a' }), emp({ id: 'b' }), emp({ id: 'c' }), emp({ id: 'd', email: null })],
      [
        rec({ empleado_id: 'a', estado: 'firmado' }),
        rec({ empleado_id: 'b' }),
        rec({ empleado_id: 'c' }),
        rec({ empleado_id: 'd' }),
      ],
      [mail({ empleado_id: 'b' })],
      AHORA
    )
    expect(resumenAvisos(lista)).toEqual({ total: 4, firmaron: 1, avisados: 1, sinAvisar: 1, sinDatos: 1 })
  })
})

describe('entró al link y reenvío', () => {
  const uso = (ultimo_uso_at: string | null, empleado_id = 'e1'): FilaTokenAviso => ({ empleado_id, ultimo_uso_at })
  const con = (tokens: FilaTokenAviso[], mails = [mail()], ahora = AHORA, e = emp()) =>
    armarAvisos([e], [rec()], mails, ahora, tokens)[0]!

  it('sin tokens usados: avisado y no entró', () => {
    const c = con([uso(null)])
    expect(estadoAviso(c)).toBe('avisado')
    expect(c.entroAt).toBeNull()
  })

  it('entró después del aviso: se ve la fecha, con cualquier link', () => {
    expect(con([uso('2026-12-06T10:00:00Z'), uso('2026-12-07T10:00:00Z')]).entroAt).toBe('2026-12-07T10:00:00Z')
  })

  it('entró después de la carga con el primer link: un reenvío no lo borra', () => {
    const c = con([uso('2026-12-05T14:00:00Z')], [mail(), mail({ created_at: '2026-12-09T13:00:00Z' })])
    expect(c.avisadoAt).toBe('2026-12-09T13:00:00Z')
    expect(c.entroAt).toBe('2026-12-05T14:00:00Z')
  })

  it('haber entrado ANTES de la carga no cuenta (era por otro recibo)', () => {
    expect(con([uso('2026-12-01T10:00:00Z')]).entroAt).toBeNull()
  })

  it('el uso de otro empleado no se mezcla', () => {
    expect(con([uso('2026-12-07T10:00:00Z', 'otro')]).entroAt).toBeNull()
  })

  it('sin aviso no hay "entró"', () => {
    expect(armarAvisos([emp()], [rec()], [], AHORA, [uso('2026-12-07T10:00:00Z')])[0]!.entroAt).toBeNull()
  })

  it('avisado un día anterior y sin firmar: se puede reenviar, no avisar de nuevo', () => {
    const c = con([])
    expect(puedeAvisar(c)).toBe(false)
    expect(puedeReenviar(c, AHORA)).toBe(true)
  })

  it('avisado HOY (hora AR): no se puede reenviar', () => {
    // 05/12 13:00 UTC = 10:00 AR; "ahora" 06/12 02:00 UTC = 05/12 23:00 AR, mismo día
    expect(puedeReenviar(con([]), new Date('2026-12-06T02:00:00Z'))).toBe(false)
    // 06/12 04:00 UTC = 06/12 01:00 AR: ya es otro día
    expect(puedeReenviar(con([]), new Date('2026-12-06T04:00:00Z'))).toBe(true)
  })

  it('ya firmó todo: no hay reenvío', () => {
    const c = armarAvisos([emp()], [rec({ estado: 'firmado' })], [mail()], AHORA)[0]!
    expect(puedeReenviar(c, AHORA)).toBe(false)
  })

  it('sin mail o sin CUIL: no hay reenvío', () => {
    expect(puedeReenviar(con([], [mail()], AHORA, emp({ email: null })), AHORA)).toBe(false)
    expect(puedeReenviar(con([], [mail()], AHORA, emp({ tieneCuil: false })), AHORA)).toBe(false)
  })

  it('el mail se corrigió después del aviso: es un aviso nuevo, no un reenvío', () => {
    const c = con([], [mail({ destinatario: 'vieja@example.com' })])
    expect(puedeAvisar(c)).toBe(true)
    expect(puedeReenviar(c, AHORA)).toBe(false)
  })
})

describe('desdeFirmadosVisibles', () => {
  it('tres meses para atrás, en hora AR', () => {
    expect(desdeFirmadosVisibles(new Date('2026-12-04T15:00:00Z'))).toBe('2026-09-01')
  })

  it('cruza el año', () => {
    expect(desdeFirmadosVisibles(new Date('2027-02-10T15:00:00Z'))).toBe('2026-11-01')
  })

  it('el 1° a las 00:30 AR sigue siendo el mes anterior en UTC: manda la hora AR', () => {
    // 2027-01-01 01:30 UTC = 31/12/2026 22:30 en Argentina
    expect(desdeFirmadosVisibles(new Date('2027-01-01T01:30:00Z'))).toBe('2026-09-01')
  })
})
