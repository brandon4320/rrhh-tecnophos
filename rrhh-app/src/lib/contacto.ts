// ============================================================
// Mail y CUIL de un empleado: normalizar y validar. Puro, con tests.
//
// Son los dos datos que decide si una persona puede recibir y abrir su link
// de firma, y hasta ahora entraban SOLO por el script de emparejamiento o por
// SQL. Al poder escribirlos a mano aparecen los errores de tipeo, y un error
// acá no se ve: el mail sale igual y la persona nunca lo recibe, o recibe un
// link que no puede abrir porque los 4 números no coinciden con nada.
// ============================================================

/** Lo que de verdad se guarda, ya limpio. `null` = el campo queda vacío. */
export interface Contacto {
  email: string | null
  cuil: string | null
}

export type Validacion = { ok: true; valor: Contacto } | { ok: false; error: string }

/**
 * Forma mínima de un mail. A propósito NO es una regex "completa" de RFC
 * 5322: esas aceptan cosas que ningún servidor real usa y rechazan direcciones
 * válidas raras. Lo único que tiene que atajar es el tipeo —espacios, falta la
 * arroba, falta el punto del dominio—; si la dirección existe o no lo dice el
 * rebote, no una regex.
 */
const FORMA_MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/**
 * Normaliza el mail: sin espacios alrededor y todo en minúsculas.
 *
 * Lo de las minúsculas no es cosmético: el mismo mail escrito de dos formas
 * son dos filas distintas a la hora de buscar duplicados, y la parte de la
 * izquierda en teoría distingue mayúsculas pero en la práctica ningún
 * proveedor que usemos lo hace.
 */
export function normalizarEmail(v: string | null | undefined): string | null {
  const s = (v ?? '').trim().toLowerCase()
  return s || null
}

/** Solo los dígitos: así se guarda el CUIL y así lo compara la puerta del link. */
export function normalizarCuil(v: string | null | undefined): string | null {
  const s = (v ?? '').replace(/\D/g, '')
  return s || null
}

const PESOS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2]

/**
 * El dígito verificador del CUIL (módulo 11), el mismo que usa AFIP.
 *
 * Vale la pena validarlo y no solo contar 11 números: un dígito cambiado pasa
 * el "son 11" y rompe justo lo que importa —los últimos 4 son la contraseña
 * del link— y la persona no tiene forma de saber que el error está del lado
 * del sistema. Si el CUIL cargado está mal, nadie entra.
 */
export function cuilValido(cuil: string): boolean {
  if (!/^\d{11}$/.test(cuil)) return false
  const d = [...cuil].map(Number)
  const suma = PESOS.reduce((acc, p, i) => acc + p * d[i], 0)
  let dv = 11 - (suma % 11)
  if (dv === 11) dv = 0
  if (dv === 10) dv = 9
  return dv === d[10]
}

/**
 * Valida los dos campos juntos. Vacío es válido: sirve para borrar un mail
 * mal cargado sin tener que inventar otro.
 */
export function validarContacto(email: string, cuil: string): Validacion {
  const e = normalizarEmail(email)
  if (e && !FORMA_MAIL.test(e)) {
    return { ok: false, error: 'Ese mail no parece una dirección válida. Fijate que no falte la arroba o el punto.' }
  }

  const c = normalizarCuil(cuil)
  if (c && c.length !== 11) {
    return { ok: false, error: `El CUIL tiene que tener 11 números y escribiste ${c.length}.` }
  }
  if (c && !cuilValido(c)) {
    return { ok: false, error: 'Ese CUIL no es válido. Fijate que no haya un número cambiado.' }
  }

  return { ok: true, valor: { email: e, cuil: c } }
}
