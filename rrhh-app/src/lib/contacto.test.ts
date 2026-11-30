import { describe, expect, it } from 'vitest'
import { cuilValido, normalizarCuil, normalizarEmail, validarContacto } from './contacto'

// CUIL inventados, con el dígito verificador bien calculado. Nunca uno real:
// el repo es público.
const VALIDO = '20123456786'
const VALIDO_27 = '27123456780' // el que cae en el caso "resto 0 → dígito 0"

describe('normalizarEmail', () => {
  it('saca espacios y pasa a minúsculas', () => {
    expect(normalizarEmail('  Ana.Perez@Gmail.COM ')).toBe('ana.perez@gmail.com')
  })
  it('vacío es null, no cadena vacía', () => {
    expect(normalizarEmail('   ')).toBeNull()
    expect(normalizarEmail(null)).toBeNull()
  })
})

describe('normalizarCuil', () => {
  it('se queda solo con los números', () => {
    expect(normalizarCuil('20-12345678-6')).toBe(VALIDO)
    expect(normalizarCuil('20 12345678 6')).toBe(VALIDO)
  })
  it('vacío es null', () => {
    expect(normalizarCuil('--')).toBeNull()
  })
})

describe('cuilValido', () => {
  it('acepta uno bien formado', () => {
    expect(cuilValido(VALIDO)).toBe(true)
    expect(cuilValido(VALIDO_27)).toBe(true)
  })
  it('rechaza un dígito verificador cambiado', () => {
    expect(cuilValido('20123456787')).toBe(false)
  })
  it('rechaza dos números dados vuelta en el medio', () => {
    // El caso típico de tipeo. Son 11 números igual, así que contar no alcanza.
    expect(cuilValido('20123465786')).toBe(false)
  })
  it('rechaza lo que no sean 11 dígitos', () => {
    expect(cuilValido('2012345678')).toBe(false)
    expect(cuilValido('201234567866')).toBe(false)
    expect(cuilValido('2012345678a')).toBe(false)
  })
})

describe('validarContacto', () => {
  it('los dos bien', () => {
    const r = validarContacto(' Ana@Gmail.com ', '20-12345678-6')
    expect(r).toEqual({ ok: true, valor: { email: 'ana@gmail.com', cuil: VALIDO } })
  })

  it('los dos vacíos también: sirve para borrar un mail mal cargado', () => {
    expect(validarContacto('', '')).toEqual({ ok: true, valor: { email: null, cuil: null } })
  })

  it('un mail sin arroba no pasa', () => {
    const r = validarContacto('ana.gmail.com', '')
    expect(r.ok).toBe(false)
  })

  it('un mail con un espacio en el medio no pasa', () => {
    // Pegado desde una planilla, es el error más común y el más invisible.
    expect(validarContacto('ana perez@gmail.com', '').ok).toBe(false)
  })

  it('un mail sin punto en el dominio no pasa', () => {
    expect(validarContacto('ana@gmail', '').ok).toBe(false)
  })

  it('dice cuántos números escribió si no son 11', () => {
    const r = validarContacto('', '2012345678')
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toContain('10')
  })

  it('un CUIL de 11 números pero con uno cambiado tampoco pasa', () => {
    const r = validarContacto('', '20123456787')
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toContain('número cambiado')
  })
})
