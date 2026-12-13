import { describe, expect, it } from 'vitest'
import { createLocalJWKSet, decodeProtectedHeader, exportPKCS8, generateKeyPair, jwtVerify } from 'jose'
import { DURACION_PASE_S, clavePaseDelEntorno, esSistemaPase, firmarPase, jwksDe, leerClavePase } from './firmar'

// Claves generadas en la prueba: nunca hay una clave real en el repo.
async function pemDePrueba() {
  const { privateKey } = await generateKeyPair('ES256', { extractable: true })
  return exportPKCS8(privateKey)
}

const DATOS = {
  emisor: 'https://gestion.tecnophos.com.ar',
  sistema: 'crm' as const,
  perfilId: 'a5b527a3-847b-4c4d-9be7-58c8533fafba',
  cuenta: ' Juan@Tecnophos.com.ar ',
  nombre: 'Juan Bras',
  vuelta: 'https://gestion.tecnophos.com.ar/',
  jti: '0f8fad5b-d9cb-469f-a165-70867728950e',
}

describe('leerClavePase', () => {
  it('saca la pública sin la parte privada y le pone kid', async () => {
    const clave = await leerClavePase(await pemDePrueba())
    expect(clave.publica).toMatchObject({ kty: 'EC', crv: 'P-256', alg: 'ES256', use: 'sig', kid: clave.kid })
    expect(clave.publica).not.toHaveProperty('d')
    expect(clave.kid).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(jwksDe(clave)).toEqual({ keys: [clave.publica] })
  })
  it('acepta el PEM con los saltos escritos como \\n (variable de una línea)', async () => {
    const pem = await pemDePrueba()
    const a = await leerClavePase(pem)
    const b = await leerClavePase(pem.replace(/\n/g, '\\n'))
    expect(b.kid).toBe(a.kid)
  })
  it('rechaza algo que no es una clave', async () => {
    await expect(leerClavePase('no es una clave')).rejects.toThrow()
  })
  it('sin la variable no hay clave', () => {
    expect(clavePaseDelEntorno('')).toBeNull()
    expect(clavePaseDelEntorno(undefined)).toBeNull()
  })
})

describe('firmarPase', () => {
  it('firma ES256 con kid y los claims de la especificación', async () => {
    const clave = await leerClavePase(await pemDePrueba())
    const ahora = Date.UTC(2026, 11, 13, 12, 0, 0)
    const token = await firmarPase(clave, DATOS, ahora)

    expect(decodeProtectedHeader(token)).toEqual({ alg: 'ES256', kid: clave.kid, typ: 'JWT' })
    const { payload } = await jwtVerify(token, createLocalJWKSet(jwksDe(clave)), {
      issuer: DATOS.emisor,
      audience: 'crm',
      algorithms: ['ES256'],
      currentDate: new Date(ahora + 10_000),
    })
    expect(payload).toEqual({
      iss: DATOS.emisor,
      aud: 'crm',
      sub: DATOS.perfilId,
      email: 'juan@tecnophos.com.ar',
      nombre: 'Juan Bras',
      vuelta: DATOS.vuelta,
      jti: DATOS.jti,
      iat: ahora / 1000,
      exp: ahora / 1000 + DURACION_PASE_S,
    })
  })

  it('dura 60 segundos', async () => {
    const clave = await leerClavePase(await pemDePrueba())
    const ahora = Date.UTC(2026, 11, 13, 12, 0, 0)
    const token = await firmarPase(clave, DATOS, ahora)
    await expect(jwtVerify(token, createLocalJWKSet(jwksDe(clave)), { currentDate: new Date(ahora + 61_000) })).rejects.toThrow(/exp/)
  })

  it('otra clave no lo verifica', async () => {
    const clave = await leerClavePase(await pemDePrueba())
    const otra = await leerClavePase(await pemDePrueba())
    const token = await firmarPase(clave, DATOS)
    await expect(jwtVerify(token, createLocalJWKSet({ keys: [{ ...otra.publica, kid: clave.kid }] }))).rejects.toThrow()
  })

  it('el aud es el sistema de destino', async () => {
    const clave = await leerClavePase(await pemDePrueba())
    const token = await firmarPase(clave, { ...DATOS, sistema: 'erp-serviwhite' })
    await expect(jwtVerify(token, createLocalJWKSet(jwksDe(clave)), { audience: 'crm' })).rejects.toThrow(/aud/)
  })

  it('no firma para un sistema desconocido', async () => {
    const clave = await leerClavePase(await pemDePrueba())
    await expect(firmarPase(clave, { ...DATOS, sistema: 'otro' as never })).rejects.toThrow(/desconocido/)
  })
})

describe('esSistemaPase', () => {
  it('solo los cuatro sistemas', () => {
    for (const s of ['crm', 'erp-serviwhite', 'unipar', 'checklist']) expect(esSistemaPase(s)).toBe(true)
    for (const s of ['CRM', '', null, undefined, 'gestion']) expect(esSistemaPase(s)).toBe(false)
  })
})
