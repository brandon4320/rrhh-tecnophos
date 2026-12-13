import { describe, expect, it } from 'vitest'
import { contarPorEmpresa, elegirConDatos, empresaElegida, filtroEmpresas, paramEmpresas, slugsDe } from './empresas-vistas'

const TODAS = ['adc', 'serviwhite', 'tecnophos-bb']

describe('slugsDe', () => {
  it('vacío sin parámetro', () => expect(slugsDe(null)).toEqual([]))
  it('una o varias, sin repetidos ni espacios', () => expect(slugsDe('adc, serviwhite,adc')).toEqual(['adc', 'serviwhite']))
  it('descarta las que no existen', () => expect(slugsDe('adc,otra', TODAS)).toEqual(['adc']))
})

describe('paramEmpresas', () => {
  it('todas o ninguna = sin parámetro', () => {
    expect(paramEmpresas(TODAS, TODAS)).toBeNull()
    expect(paramEmpresas([], TODAS)).toBeNull()
  })
  it('sigue el orden de la lista completa', () => expect(paramEmpresas(['tecnophos-bb', 'adc'], TODAS)).toBe('adc,tecnophos-bb'))
})

describe('filtroEmpresas', () => {
  it('null cuando son todas', () => {
    expect(filtroEmpresas(undefined, TODAS)).toBeNull()
    expect(filtroEmpresas('serviwhite,adc,tecnophos-bb', TODAS)).toBeNull()
  })
  it('la lista cuando son algunas', () => expect(filtroEmpresas('adc,serviwhite', TODAS)).toEqual(['adc', 'serviwhite']))
})

describe('empresaElegida', () => {
  const LISTA = TODAS.map((slug) => ({ slug }))
  it('una pedida: esa', () => expect(empresaElegida('serviwhite', LISTA)).toEqual({ elegida: { slug: 'serviwhite' }, opciones: [] }))
  it('varias pedidas: pide elegir entre ellas, en el orden de la lista', () =>
    expect(empresaElegida('tecnophos-bb,adc', LISTA)).toEqual({ elegida: null, opciones: [{ slug: 'adc' }, { slug: 'tecnophos-bb' }] }))
  it('sin parámetro: pide elegir entre todas', () => expect(empresaElegida(null, LISTA)).toEqual({ elegida: null, opciones: LISTA }))
  it('una pedida que no existe: pide elegir entre todas', () => expect(empresaElegida('otra', LISTA).opciones).toEqual(LISTA))
  it('varias pedidas y una sola válida: esa', () => expect(empresaElegida('adc,otra', LISTA).elegida).toEqual({ slug: 'adc' }))
  it('quien ve una sola empresa entra directo', () => expect(empresaElegida(null, [{ slug: 'adc' }]).elegida).toEqual({ slug: 'adc' }))
  it('sin empresas: nada que elegir', () => expect(empresaElegida('adc', [])).toEqual({ elegida: null, opciones: [] }))
})

describe('elegirConDatos', () => {
  const OPC = [
    { id: '1', slug: 'adc' },
    { id: '2', slug: 'serviwhite' },
    { id: '3', slug: 'tecnophos-bb' },
  ]
  it('una sola con datos: entra directo (la captura de Palas: solo ADC tiene)', () =>
    expect(elegirConDatos(OPC, { adc: 3, serviwhite: 0, 'tecnophos-bb': 0 })).toEqual({ tipo: 'directa', empresa: OPC[0] }))
  it('lo que no está en las cantidades cuenta como 0', () =>
    expect(elegirConDatos(OPC, { serviwhite: 2 })).toEqual({ tipo: 'directa', empresa: OPC[1] }))
  it('varias con datos: elige solo entre esas, con su cantidad y en el orden de las opciones', () =>
    expect(elegirConDatos(OPC, { 'tecnophos-bb': 12, adc: 3 })).toEqual({
      tipo: 'elegir',
      opciones: [
        { id: '1', slug: 'adc', cantidad: 3 },
        { id: '3', slug: 'tecnophos-bb', cantidad: 12 },
      ],
    }))
  it('ninguna con datos: vacía, con todas para empezar en una', () =>
    expect(elegirConDatos(OPC, {})).toEqual({ tipo: 'vacia', opciones: OPC }))
  it('una sola opción: directo aunque no tenga nada (su pantalla ya sabe estar vacía)', () =>
    expect(elegirConDatos([OPC[2]], {})).toEqual({ tipo: 'directa', empresa: OPC[2] }))
  it('sin opciones: vacía y sin dónde empezar', () => expect(elegirConDatos([], {})).toEqual({ tipo: 'vacia', opciones: [] }))
})

describe('contarPorEmpresa', () => {
  const EMP = [
    { id: 'i1', slug: 'adc' },
    { id: 'i2', slug: 'serviwhite' },
  ]
  it('cuenta por slug y un count nulo es 0', async () => {
    const res = await contarPorEmpresa(EMP, async (id) => ({ count: id === 'i1' ? 4 : null, error: null }))
    expect(res).toEqual({ adc: 4, serviwhite: 0 })
  })
  it('un error de lectura lanza (nunca parece "no tiene nada")', async () => {
    await expect(contarPorEmpresa(EMP, async () => ({ count: null, error: { message: 'permiso' } }))).rejects.toThrow('permiso')
  })
  it('sin empresas no consulta nada', async () => {
    let llamadas = 0
    expect(await contarPorEmpresa([], async () => { llamadas++; return { count: 1, error: null } })).toEqual({})
    expect(llamadas).toBe(0)
  })
})
