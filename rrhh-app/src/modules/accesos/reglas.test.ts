import { describe, expect, it } from 'vitest'
import { SISTEMAS } from './catalogo'
import {
  alcanceDe, alternarSistema, conAlcance, conExtra, conFuncion, conRol, cuentaSistemas, efectivo,
  marcadoVacio, normalizarMarcado, resumenSistema, sistemaOn, slugDe, todoOSoloVer,
} from './reglas'

const ges = SISTEMAS.find((s) => s.id === 'ges')!
const crm = SISTEMAS.find((s) => s.id === 'crm')!
const fn = (s: typeof ges, id: string) => s.funciones.find((f) => f.id === id)!

describe('catálogo', () => {
  it('ids únicos por sistema (lo marcado se guarda por id)', () => {
    expect(new Set(SISTEMAS.map((s) => s.id)).size).toBe(SISTEMAS.length)
    for (const s of SISTEMAS) expect(new Set(s.funciones.map((f) => f.id)).size).toBe(s.funciones.length)
  })
})

describe('normalizarMarcado', () => {
  it('basura → vacío A medida', () => {
    expect(normalizarMarcado(null)).toEqual(marcadoVacio())
    expect(normalizarMarcado('x')).toEqual(marcadoVacio())
    expect(normalizarMarcado({ rol: 'dios' }).rol).toBe('custom')
  })
  it('descarta sistemas, funciones, niveles y sedes que no existen', () => {
    const m = normalizarMarcado({
      rol: 'custom',
      acc: {
        ges: { on: true, alc: ['adc', 'marte', 'adc'], f: { empleados: { ver: true, editar: true }, inicio: { editar: true }, inventado: { ver: true } } },
        otro: { on: true },
      },
    })
    expect(Object.keys(m.acc)).toEqual(SISTEMAS.map((s) => s.id))
    expect(m.acc.ges.alc).toEqual(['adc'])
    expect(m.acc.ges.f).toEqual({ empleados: { ver: true, editar: true } }) // inicio solo tiene "ver"
  })
  it('conserva lo válido de la maqueta tal cual', () => {
    const m = alternarSistema(marcadoVacio(), 'crm')
    expect(normalizarMarcado(JSON.parse(JSON.stringify(m)))).toEqual(m)
  })
})

describe('efectivo (lo que termina teniendo)', () => {
  it('administrador: todo, recibos incluidos', () => {
    const m = conRol(marcadoVacio(), 'admin')
    expect(efectivo(m, ges, fn(ges, 'recibos'), 'ver')).toBe(true)
    expect(efectivo(m, ges, fn(ges, 'firmas'), 'editar')).toBe(true)
    expect(efectivo(m, ges, fn(ges, 'inicio'), 'editar')).toBe(false) // no existe ese nivel
    expect(cuentaSistemas(m)).toBe(SISTEMAS.length)
  })
  it('supervisor: todo menos recibos/firmas, salvo con la casilla', () => {
    let m = conRol(marcadoVacio(), 'supervisor')
    expect(efectivo(m, ges, fn(ges, 'empleados'), 'editar')).toBe(true)
    expect(efectivo(m, ges, fn(ges, 'recibos'), 'ver')).toBe(false)
    m = conExtra(m, 'recibos', true)
    expect(efectivo(m, ges, fn(ges, 'recibos'), 'ver')).toBe(true)
  })
  it('supervisor "Solo mirar": nada de editar', () => {
    const m = conExtra(conExtra(conRol(marcadoVacio(), 'supervisor'), 'soloVer', true), 'recibos', true)
    expect(efectivo(m, ges, fn(ges, 'empleados'), 'ver')).toBe(true)
    expect(efectivo(m, ges, fn(ges, 'empleados'), 'editar')).toBe(false)
    expect(efectivo(m, ges, fn(ges, 'firmas'), 'editar')).toBe(false)
  })
  it('A medida: solo lo marcado y con el sistema prendido', () => {
    let m = conFuncion(marcadoVacio(), 'ges', 'stock', 'editar', true)
    expect(efectivo(m, ges, fn(ges, 'stock'), 'editar')).toBe(false) // sistema apagado
    m = alternarSistema(m, 'ges')
    expect(efectivo(m, ges, fn(ges, 'stock'), 'editar')).toBe(true)
  })
})

describe('cambios', () => {
  it('prender un sistema por primera vez: solo ver y todas las sedes', () => {
    const m = alternarSistema(marcadoVacio(), 'ges')
    expect(sistemaOn(m, ges)).toBe(true)
    expect(alcanceDe(m, ges)).toHaveLength(ges.alcance!.opciones.length)
    expect(efectivo(m, ges, fn(ges, 'empleados'), 'ver')).toBe(true)
    expect(efectivo(m, ges, fn(ges, 'empleados'), 'editar')).toBe(false)
    // recibos también es "ver": la maqueta los prende al prender el sistema
    expect(efectivo(m, ges, fn(ges, 'recibos'), 'ver')).toBe(true)
  })
  it('apagar y volver a prender conserva lo marcado', () => {
    let m = conFuncion(alternarSistema(marcadoVacio(), 'crm'), 'crm', 'pipeline', 'editar', true)
    m = alternarSistema(alternarSistema(m, 'crm'), 'crm')
    expect(efectivo(m, crm, fn(crm, 'pipeline'), 'editar')).toBe(true)
  })
  it('"Todo" y "Solo ver" no tocan recibos ni firmas', () => {
    const todo = todoOSoloVer(alternarSistema(marcadoVacio(), 'ges'), 'ges', 'editar')
    expect(efectivo(todo, ges, fn(ges, 'flota'), 'editar')).toBe(true)
    expect(efectivo(todo, ges, fn(ges, 'recibos'), 'ver')).toBe(false)
    expect(efectivo(todo, ges, fn(ges, 'firmas'), 'ver')).toBe(false)
    const ver = todoOSoloVer(todo, 'ges', 'ver')
    expect(efectivo(ver, ges, fn(ges, 'flota'), 'editar')).toBe(false)
    expect(efectivo(ver, ges, fn(ges, 'flota'), 'ver')).toBe(true)
  })
  it('editar prende ver; sacar ver saca editar', () => {
    let m = alternarSistema(marcadoVacio(), 'crm')
    m = conFuncion(m, 'crm', 'proyectos', 'editar', true)
    expect(m.acc.crm.f.proyectos).toEqual({ ver: true, editar: true })
    m = conFuncion(m, 'crm', 'proyectos', 'ver', false)
    expect(m.acc.crm.f.proyectos).toEqual({ ver: false, editar: false })
  })
  it('"Aprobar rendiciones" solo se edita: marcar editar no inventa un ver', () => {
    const m = conFuncion(alternarSistema(marcadoVacio(), 'crm'), 'crm', 'rendiciones', 'editar', true)
    expect(m.acc.crm.f.rendiciones).toEqual({ editar: true })
  })
  it('chips de sedes', () => {
    let m = conAlcance(marcadoVacio(), 'ges', 'adc', true)
    m = conAlcance(m, 'ges', 'adc', true)
    expect(m.acc.ges.alc).toEqual(['adc'])
    expect(conAlcance(m, 'ges', 'marte', true)).toBe(m)
    expect(conAlcance(m, 'ges', 'adc', false).acc.ges.alc).toEqual([])
  })
  it('nunca muta el original', () => {
    const m = marcadoVacio()
    const copia = structuredClone(m)
    alternarSistema(m, 'ges')
    conFuncion(m, 'ges', 'stock', 'editar', true)
    conRol(m, 'admin')
    expect(m).toEqual(copia)
  })
})

describe('resumen', () => {
  it('cuenta funciones, sedes y recibos', () => {
    let m = alternarSistema(marcadoVacio(), 'ges')
    m = conAlcance(conAlcance(m, 'ges', 'adc', false), 'ges', 'serviwhite', false)
    const r = resumenSistema(m, ges)
    expect(r.on).toBe(true)
    expect(r.ve).toBe(ges.funciones.filter((f) => f.niveles.includes('ver')).length)
    expect(r.edita).toBe(0)
    expect(r.alcance).toBe('Tecnophos Bahía Blanca, Tecnophos Necochea, Tecnophos Rosario')
    expect(r.recibos).toBe(true)
    expect(resumenSistema(marcadoVacio(), ges)).toMatchObject({ on: false, alcance: null })
    expect(resumenSistema(conRol(marcadoVacio(), 'supervisor'), ges).alcance).toBe('Todas')
  })
})

describe('slugDe', () => {
  it('sin acentos ni espacios y sin repetir', () => {
    expect(slugDe('Germán Budassi', [])).toBe('german-budassi')
    expect(slugDe('Germán Budassi', ['german-budassi'])).toBe('german-budassi-2')
    expect(slugDe('   ', [])).toBe('persona')
  })
})
