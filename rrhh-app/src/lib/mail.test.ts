import { afterEach, describe, expect, it } from 'vitest'
import { casillaMail, hayCanalMail, limpiarClave } from './mail'

const original = { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD }

afterEach(() => {
  process.env.GMAIL_USER = original.user
  process.env.GMAIL_APP_PASSWORD = original.pass
  if (original.user === undefined) delete process.env.GMAIL_USER
  if (original.pass === undefined) delete process.env.GMAIL_APP_PASSWORD
})

describe('limpiarClave', () => {
  // Las claves de los ejemplos son inventadas: 16 letras cualquiera.
  it('saca los espacios con los que Google la muestra', () => {
    expect(limpiarClave('abcd efgh ijkl mnop')).toBe('abcdefghijklmnop')
  })

  it('no toca una clave ya pegada', () => {
    expect(limpiarClave('abcdefghijklmnop')).toBe('abcdefghijklmnop')
  })

  it('saca el salto de línea de pegarla desde un archivo', () => {
    expect(limpiarClave('abcdefghijklmnop\n')).toBe('abcdefghijklmnop')
    expect(limpiarClave('  abcdefghijklmnop  ')).toBe('abcdefghijklmnop')
  })

  it('una clave que es solo espacios queda vacía, no "presente"', () => {
    expect(limpiarClave('   ')).toBe('')
    expect(limpiarClave(undefined)).toBe('')
    expect(limpiarClave(null)).toBe('')
  })
})

describe('hayCanalMail', () => {
  it('con las dos variables cargadas, hay canal', () => {
    process.env.GMAIL_USER = 'casilla@example.com'
    process.env.GMAIL_APP_PASSWORD = 'abcd efgh ijkl mnop'
    expect(hayCanalMail()).toBe(true)
    expect(casillaMail()).toBe('casilla@example.com')
  })

  it('una variable en blanco es lo mismo que no tenerla', () => {
    process.env.GMAIL_USER = '  '
    process.env.GMAIL_APP_PASSWORD = 'abcdefghijklmnop'
    expect(hayCanalMail()).toBe(false)
    expect(casillaMail()).toBeNull()

    process.env.GMAIL_USER = 'casilla@example.com'
    process.env.GMAIL_APP_PASSWORD = '\n'
    expect(hayCanalMail()).toBe(false)
  })

  it('sin variables, no hay canal', () => {
    delete process.env.GMAIL_USER
    delete process.env.GMAIL_APP_PASSWORD
    expect(hayCanalMail()).toBe(false)
    expect(casillaMail()).toBeNull()
  })
})
