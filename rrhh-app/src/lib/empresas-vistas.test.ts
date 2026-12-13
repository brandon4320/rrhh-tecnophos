import { describe, expect, it } from 'vitest'
import { empresaElegida, filtroEmpresas, paramEmpresas, slugsDe } from './empresas-vistas'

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
