import { afterEach, describe, expect, it } from 'vitest'
import { casillaMail, hayCanalMail, huellaClave, largoClave, limpiarClave } from './mail'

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

  it('el largo de la clave se cuenta ya limpia', () => {
    process.env.GMAIL_USER = 'casilla@example.com'
    process.env.GMAIL_APP_PASSWORD = 'abcd efgh ijkl mnop'
    // Lo que importa del diagnóstico: con espacios son 19, y eso haría pensar
    // que la clave está mal cuando en realidad mide los 16 que tiene que medir.
    expect(largoClave()).toBe(16)

    process.env.GMAIL_APP_PASSWORD = 'abcdefghijklmnopqrst'
    expect(largoClave()).toBe(20)
  })

  it('sin clave, el largo es 0 y no revienta', () => {
    delete process.env.GMAIL_APP_PASSWORD
    expect(largoClave()).toBe(0)
  })

  it('el largo no depende de GMAIL_USER', () => {
    // Si saliera de `credenciales()`, sin usuario diría 0 teniendo la clave
    // cargada, y mandaría a corregir la variable que estaba bien.
    delete process.env.GMAIL_USER
    process.env.GMAIL_APP_PASSWORD = 'abcdefghijklmnop'
    expect(hayCanalMail()).toBe(false)
    expect(largoClave()).toBe(16)
  })

  it('la huella es la misma con o sin espacios, y cambia con la clave', () => {
    process.env.GMAIL_APP_PASSWORD = 'abcd efgh ijkl mnop'
    const conEspacios = huellaClave()
    process.env.GMAIL_APP_PASSWORD = 'abcdefghijklmnop'
    expect(huellaClave()).toBe(conEspacios)
    expect(huellaClave()).toMatch(/^[0-9a-f]{6}$/)
    process.env.GMAIL_APP_PASSWORD = 'abcdefghijklmnoq'
    expect(huellaClave()).not.toBe(conEspacios)
  })

  it('sin clave no hay huella', () => {
    delete process.env.GMAIL_APP_PASSWORD
    expect(huellaClave()).toBeNull()
  })

  it('sin variables, no hay canal', () => {
    delete process.env.GMAIL_USER
    delete process.env.GMAIL_APP_PASSWORD
    expect(hayCanalMail()).toBe(false)
    expect(casillaMail()).toBeNull()
  })
})
