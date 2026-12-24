import { describe, expect, it } from 'vitest'
import {
  afuera, calcularStock, diferencias, estadoMovimiento, cierresPorReferencia, fmtCantidad, fmtFecha, mensajeAgro,
  parseCantidad, pathAdjunto, pendientes, plural, stockDe, tiposPara, unidadDe, validarAdjunto,
  codigoTrabajo, diasEntre, enCamino, enTrabajos, estadoTrabajo, materialDeTrabajos, resumenMes, sumaEn, usadoDe, vuelveAlCerrar,
  type AgroMovimiento, type AgroTrabajo,
  formaDe,
} from './reglas'

const BB = 'bb', ROS = 'ros', NEC = 'nec'
const P1 = 'p1', P2 = 'p2'
let n = 0

function mov(m: Partial<AgroMovimiento> & Pick<AgroMovimiento, 'tipo' | 'empresa_id'>, lineas: [string, number, string?][] = []): AgroMovimiento {
  n += 1
  return {
    id: m.id ?? `m${n}`, destino_id: null, fecha: '2026-12-01', contraparte: null, comprobante: null, notas: null,
    con_devolucion: m.tipo === 'salida' ? false : null, referencia_id: null, trabajo_id: null, anulado_at: null, motivo_anulacion: null,
    orden: n, created_by: null, anulado_por: null, adjuntos: 0,
    ...m,
    lineas: lineas.map(([producto_id, cantidad, empresa_id]) => ({ producto_id, cantidad, empresa_id: empresa_id ?? m.empresa_id })),
  }
}

describe('calcularStock', () => {
  it('suma compras y resta ventas por depósito', () => {
    const s = calcularStock([
      mov({ tipo: 'compra', empresa_id: BB }, [[P1, 10], [P2, 4.5]]),
      mov({ tipo: 'venta', empresa_id: BB }, [[P1, -3]]),
      mov({ tipo: 'compra', empresa_id: ROS }, [[P1, 2]]),
    ])
    expect(stockDe(s, P1, BB)).toBe(7)
    expect(stockDe(s, P2, BB)).toBe(4.5)
    expect(stockDe(s, P1, ROS)).toBe(2)
    expect(stockDe(s, P1, NEC)).toBe(0)
  })

  it('los anulados no cuentan', () => {
    const s = calcularStock([
      mov({ tipo: 'compra', empresa_id: BB }, [[P1, 10]]),
      mov({ tipo: 'venta', empresa_id: BB, anulado_at: '2026-12-02T10:00:00Z' }, [[P1, -10]]),
    ])
    expect(stockDe(s, P1, BB)).toBe(10)
  })

  it('un envío sale del origen y entra al destino recién con la recepción', () => {
    const envio = mov({ id: 'e1', tipo: 'envio', empresa_id: BB, destino_id: NEC }, [[P1, -5]])
    const sinRecibir = calcularStock([mov({ tipo: 'compra', empresa_id: BB }, [[P1, 10]]), envio])
    expect(stockDe(sinRecibir, P1, BB)).toBe(5)
    expect(stockDe(sinRecibir, P1, NEC)).toBe(0)
    const recibido = calcularStock([
      mov({ tipo: 'compra', empresa_id: BB }, [[P1, 10]]), envio,
      mov({ tipo: 'recepcion', empresa_id: NEC, referencia_id: 'e1' }, [[P1, 4.5]]),
    ])
    expect(stockDe(recibido, P1, NEC)).toBe(4.5)
  })

  it('no acumula error de coma flotante', () => {
    const s = calcularStock([
      mov({ tipo: 'compra', empresa_id: BB }, [[P1, 0.1]]),
      mov({ tipo: 'compra', empresa_id: BB }, [[P1, 0.2]]),
    ])
    expect(stockDe(s, P1, BB)).toBe(0.3)
  })
})

describe('pendientes y afuera', () => {
  const envio = mov({ id: 'e1', tipo: 'envio', empresa_id: BB, destino_id: ROS }, [[P1, -5]])
  const salidaFija = mov({ id: 's1', tipo: 'salida', empresa_id: BB, con_devolucion: false }, [[P1, -2]])
  const salidaTemp = mov({ id: 's2', tipo: 'salida', empresa_id: BB, con_devolucion: true }, [[P1, -5], [P2, -1]])

  it('lista envíos sin recibir y salidas con devolución abiertas (no las fijas)', () => {
    const p = pendientes([envio, salidaFija, salidaTemp])
    expect(p.envios.map((m) => m.id)).toEqual(['e1'])
    expect(p.salidas.map((m) => m.id)).toEqual(['s2'])
  })

  it('una recepción o devolución anulada reabre el pendiente', () => {
    const dev = mov({ tipo: 'devolucion', empresa_id: BB, referencia_id: 's2', anulado_at: 'x' }, [[P1, 2]])
    expect(pendientes([salidaTemp, dev]).salidas).toHaveLength(1)
    const dev2 = mov({ tipo: 'devolucion', empresa_id: BB, referencia_id: 's2' }, [[P1, 2]])
    expect(pendientes([salidaTemp, dev2]).salidas).toHaveLength(0)
  })

  it('suma lo que está en tránsito y en trabajos', () => {
    const a = afuera([envio, salidaFija, salidaTemp])
    expect(a.transito).toEqual({ [P1]: 5 })
    expect(a.trabajo).toEqual({ [P1]: 5, [P2]: 1 })
  })
})

describe('diferencias y estado', () => {
  it('en una salida, la diferencia es lo usado', () => {
    const s = mov({ id: 's9', tipo: 'salida', empresa_id: BB, con_devolucion: true }, [[P1, -5], [P2, -1]])
    const d = mov({ tipo: 'devolucion', empresa_id: BB, referencia_id: 's9' }, [[P1, 2.5]])
    expect(diferencias(s, d)).toEqual([
      { producto_id: P1, salio: 5, volvio: 2.5, diferencia: 2.5 },
      { producto_id: P2, salio: 1, volvio: 0, diferencia: 1 },
    ])
  })

  it('estado de envíos y salidas', () => {
    const e = mov({ id: 'e5', tipo: 'envio', empresa_id: BB, destino_id: NEC }, [[P1, -1]])
    const r = mov({ tipo: 'recepcion', empresa_id: NEC, referencia_id: 'e5' }, [[P1, 1]])
    expect(estadoMovimiento(e, cierresPorReferencia([e]))).toBe('en_transito')
    expect(estadoMovimiento(e, cierresPorReferencia([e, r]))).toBe('recibido')
    expect(estadoMovimiento({ ...e, anulado_at: 'x' }, cierresPorReferencia([e]))).toBe('anulado')
    expect(estadoMovimiento(mov({ tipo: 'compra', empresa_id: BB }), new Map())).toBeNull()
  })
})

describe('tiposPara', () => {
  it('Necochea no compra; el resto hace todo', () => {
    expect(tiposPara({ compra: false })).toEqual(['venta', 'envio', 'salida', 'ajuste'])
    expect(tiposPara({ compra: true })).toContain('compra')
    expect(tiposPara(null)).toEqual([])
  })
})

describe('cantidades y unidades', () => {
  it('parsea coma y punto decimal', () => {
    expect(parseCantidad('2,5')).toBe(2.5)
    expect(parseCantidad('2.5')).toBe(2.5)
    expect(parseCantidad('1.200,5')).toBe(1200.5)
    expect(parseCantidad('-3')).toBe(0)
    expect(parseCantidad('abc')).toBe(0)
    expect(parseCantidad('')).toBe(0)
  })

  it('plural en castellano', () => {
    expect(plural('tarro')).toBe('tarros')
    expect(plural('bidón')).toBe('bidones')
    expect(plural('tambor')).toBe('tambores')
    expect(plural('flask')).toBe('flasks')
  })

  it('muestra la unidad según el producto', () => {
    expect(fmtCantidad(12.5, { unidad: 'kg', envase: null })).toBe('12,5 kg')
    expect(fmtCantidad(3, { unidad: 'l', envase: null })).toBe('3 L')
    expect(fmtCantidad(1, { unidad: 'unidad', envase: 'cilindro' })).toBe('1 cilindro')
    expect(fmtCantidad(-4, { unidad: 'unidad', envase: 'bidón' })).toBe('-4 bidones')
    expect(unidadDe({ unidad: 'unidad', envase: null })).toBe('unidades')
  })

  it('fecha sin pasar por Date', () => {
    expect(fmtFecha('2026-12-01')).toBe('01/12/2026')
  })
})

describe('mensajeAgro', () => {
  it('muestra tal cual los errores de negocio de la base', () => {
    expect(mensajeAgro({ code: 'AG001', message: 'Ese envío ya se recibió.' }, 'guardar')).toBe('Ese envío ya se recibió.')
  })
  it('traduce el resto', () => {
    expect(mensajeAgro({ code: '23505', message: 'duplicate key' }, 'guardar')).toBe('Eso ya existe.')
  })
})

describe('adjuntos', () => {
  it('valida foto o PDF hasta 15 MB', () => {
    expect(validarAdjunto({ name: 'remito.pdf', type: 'application/pdf', size: 1000 })).toBeNull()
    expect(validarAdjunto({ name: 'planilla.xlsx', type: 'application/vnd.ms-excel', size: 1000 })).toMatch(/fotos o PDF/)
    expect(validarAdjunto({ name: 'grande.pdf', type: 'application/pdf', size: 16 * 1024 * 1024 })).toMatch(/15 MB/)
  })
  it('arma el path bajo agroquimicos/<movimiento>/', () => {
    expect(pathAdjunto('abc', 'Remito Nº 12.pdf', 1)).toMatch(/^agroquimicos\/abc\/1-/)
  })
})

describe('trabajos', () => {
  const T1 = 't1', T2 = 't2'
  const trabajo = (id: string, extra: Partial<AgroTrabajo> = {}): AgroTrabajo => ({
    id, empresa_id: BB, lugar: 'MV Prueba', cliente: null, aplicador: null, fecha: '2026-12-01', notas: null,
    cerrado_at: null, cerrado_por: null, fecha_cierre: null, anulado_at: null, anulado_por: null, motivo_anulacion: null,
    orden: 7, created_by: null, ...extra,
  })
  const movs = [
    mov({ tipo: 'compra', empresa_id: BB }, [[P1, 50], [P2, 10]]),
    mov({ tipo: 'salida', empresa_id: BB, trabajo_id: T1 }, [[P1, -30]]),
    mov({ tipo: 'salida', empresa_id: BB, trabajo_id: T1 }, [[P1, -6], [P2, -2]]),
    mov({ tipo: 'salida', empresa_id: BB, trabajo_id: T2 }, [[P1, -4]]),
    mov({ tipo: 'devolucion', empresa_id: BB, trabajo_id: T2 }, [[P1, 1]]),
    mov({ tipo: 'salida', empresa_id: BB, trabajo_id: T1, anulado_at: '2026-12-02T10:00:00Z' }, [[P1, -99]]),
  ]

  it('suma lo llevado y lo que volvió por trabajo', () => {
    const mat = materialDeTrabajos(movs)
    expect(mat.get(T1)?.llevado).toEqual({ [P1]: 36, [P2]: 2 })
    expect(mat.get(T1)?.volvio).toBeNull()
    expect(mat.get(T1)?.salidas).toHaveLength(2)
    expect(usadoDe(mat.get(T2)!)).toEqual({ [P1]: 3 })
  })

  it('en trabajos cuenta solo los abiertos, en el depósito de origen', () => {
    const t = enTrabajos([trabajo(T1), trabajo(T2, { cerrado_at: 'x', fecha_cierre: '2026-12-05' })], movs)
    expect(sumaEn(t, P1, [BB])).toBe(36)
    expect(sumaEn(t, P2, [BB, ROS])).toBe(2)
  })

  it('el stock en depósito ya descontó lo llevado y sumó lo que volvió', () => {
    expect(stockDe(calcularStock(movs), P1, BB)).toBe(50 - 36 - 4 + 1)
  })

  it('lo que vuelve nunca es negativo ni más de lo llevado', () => {
    expect(vuelveAlCerrar(30, 24)).toBe(6)
    expect(vuelveAlCerrar(30, 40)).toBe(0)
    expect(vuelveAlCerrar(30, -2)).toBe(30)
    expect(vuelveAlCerrar(2.5, 0.1)).toBe(2.4)
  })

  it('en camino se cuenta en el destino', () => {
    const e = enCamino([mov({ tipo: 'envio', empresa_id: BB, destino_id: NEC, id: 'e9' }, [[P1, -5]])])
    expect(sumaEn(e, P1, [NEC])).toBe(5)
    expect(sumaEn(e, P1, [BB])).toBe(0)
  })

  it('código, estado, días y resumen del mes', () => {
    expect(codigoTrabajo({ orden: 7 })).toBe('TR-0007')
    expect(estadoTrabajo({ cerrado_at: null, anulado_at: 'x' })).toBe('anulado')
    expect(diasEntre('2026-11-28', '2026-12-03')).toBe(5)
    const r = resumenMes(movs, [trabajo(T2, { cerrado_at: 'x', fecha_cierre: '2026-12-05' })], '2026-12', [BB])
    expect(r).toEqual({ compras: 1, ventas: 0, envios: 0, cerrados: 1 })
  })
})

describe('formaDe', () => {
  const p = (nombre: string, presentacion: string | null, unidad: 'kg' | 'l' | 'unidad', envase: string | null = null) => ({ nombre, presentacion, unidad, envase })
  it('separa líquidos aunque se cuenten por caja o tambor', () => {
    expect(formaDe(p('Kurafos 50', 'Tambor 200 L', 'unidad', 'tambor'))).toBe('liquido')
    expect(formaDe(p('Deltaglex 1,5 EC', 'Caja 12 × 1 L', 'unidad', 'caja'))).toBe('liquido')
    expect(formaDe(p('Glifosato 54 %', null, 'l'))).toBe('liquido')
  })
  it('fumigantes sólidos, polvo y gas', () => {
    expect(formaDe(p('Quickphos tabletas (fosfuro de aluminio 57 %)', 'Tarro 1,5 kg · caja de 14', 'unidad', 'tarro'))).toBe('solido')
    expect(formaDe(p('Quickphos bolsitas', 'Bolsita 204 g · caja de 70', 'unidad', 'bolsita'))).toBe('solido')
    expect(formaDe(p('Metsulfurón 60 %', 'Sobre 100 g', 'kg'))).toBe('polvo')
    expect(formaDe(p('Fosfuro de hidrógeno', 'Cilindro 22 kg', 'unidad', 'cilindro'))).toBe('gas')
  })
  it('lo que no se reconoce va a Otros', () => {
    expect(formaDe(p('Etiquetas de seguridad', null, 'unidad'))).toBe('otro')
  })
})
