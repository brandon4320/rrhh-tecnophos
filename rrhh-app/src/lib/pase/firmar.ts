// ============================================================
// Pase de la intranet (especificación: Desktop/CLAUDE/intranet/PASE.md, 13/12/2026).
// Gestión firma un JWT de un solo uso (ES256, dura 60 s) para que otro sistema del grupo
// (CRM, ERP de Serviwhite…) abra su propia sesión sin pedir la contraseña de nuevo.
// Puro: sin Next ni Supabase, así se prueba con claves generadas en la prueba.
//
// La clave privada vive SOLO en la variable de entorno INTRANET_PASE_CLAVE_PRIVADA (PKCS8 PEM)
// del proyecto de Vercel. La pública sale de ella y se publica en /.well-known/jwks.json.
// El `kid` es la huella RFC 7638 de la pública: cambia sola si se cambia la clave.
// ============================================================
import { SignJWT, calculateJwkThumbprint, exportJWK, importPKCS8, type JWK } from 'jose'
import { SISTEMAS_PASE, type SistemaPase } from '@/config/sistemas'

export const ALG_PASE = 'ES256'
/** Lo que dura un pase: alcanza para el salto de un sistema al otro y nada más. */
export const DURACION_PASE_S = 60

export interface ClavePase {
  privada: CryptoKey
  /** Solo la parte pública (sin `d`), lista para el JWKS. */
  publica: JWK
  kid: string
}

export function esSistemaPase(valor: unknown): valor is SistemaPase {
  return typeof valor === 'string' && (SISTEMAS_PASE as readonly string[]).includes(valor)
}

/** Lee la clave privada (PKCS8 PEM). Acepta los saltos de línea escritos como `\n` (variables de entorno de una línea). */
export async function leerClavePase(pem: string): Promise<ClavePase> {
  const texto = pem.trim().replace(/\\n/g, '\n')
  const privada = await importPKCS8(texto, ALG_PASE, { extractable: true })
  const jwk = await exportJWK(privada)
  if (jwk.kty !== 'EC' || jwk.crv !== 'P-256') throw new Error('La clave del pase tiene que ser EC P-256.')
  const publica: JWK = { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y }
  const kid = await calculateJwkThumbprint(publica)
  // La CryptoKey que firma no necesita ser exportable.
  const firmadora = await importPKCS8(texto, ALG_PASE)
  return { privada: firmadora, publica: { ...publica, kid, alg: ALG_PASE, use: 'sig' }, kid }
}

let guardada: { pem: string; clave: Promise<ClavePase> } | null = null

/** La clave de la variable de entorno, leída una vez por instancia. null si no está cargada. */
export function clavePaseDelEntorno(pem = process.env.INTRANET_PASE_CLAVE_PRIVADA): Promise<ClavePase> | null {
  if (!pem || !pem.trim()) return null
  if (!guardada || guardada.pem !== pem) {
    const clave = leerClavePase(pem)
    // Una clave mal pegada no queda guardada: el próximo pedido vuelve a intentar.
    clave.catch(() => {
      if (guardada?.clave === clave) guardada = null
    })
    guardada = { pem, clave }
  }
  return guardada.clave
}

/** El JWKS público (lo que sirve /.well-known/jwks.json). */
export function jwksDe(clave: ClavePase): { keys: JWK[] } {
  return { keys: [clave.publica] }
}

export interface DatosPase {
  /** URL de la intranet que firma (`https://gestion.tecnophos.com.ar`). */
  emisor: string
  sistema: SistemaPase
  /** id del perfil en Gestión. */
  perfilId: string
  /** La cuenta en el sistema de destino (de `intranet_cuentas`), no necesariamente la de la intranet. */
  cuenta: string
  nombre: string | null
  /** Link "Volver a la intranet". */
  vuelta: string
  jti: string
}

/** Firma el pase. `ahora` en ms (para las pruebas). */
export async function firmarPase(clave: ClavePase, d: DatosPase, ahora = Date.now()): Promise<string> {
  if (!esSistemaPase(d.sistema)) throw new Error(`Sistema desconocido: ${String(d.sistema)}`)
  const iat = Math.floor(ahora / 1000)
  return new SignJWT({ email: d.cuenta.trim().toLowerCase(), nombre: d.nombre ?? '', vuelta: d.vuelta })
    .setProtectedHeader({ alg: ALG_PASE, kid: clave.kid, typ: 'JWT' })
    .setIssuer(d.emisor)
    .setAudience(d.sistema)
    .setSubject(d.perfilId)
    .setJti(d.jti)
    .setIssuedAt(iat)
    .setExpirationTime(iat + DURACION_PASE_S)
    .sign(clave.privada)
}
