// Qué empresas se están mirando. `?empresa=` admite una o varias separadas por coma
// (`?empresa=adc,serviwhite`), como el selector con casillas del CRM: sin el parámetro, o con todas,
// son todas. Las pantallas de cada empresa (Resumen de la empresa, Habilitaciones, Mensual, Stock,
// Palas, Armar carpeta, Pestcontrol) siguen trabajando con UNA: con varias, entre las que se miran
// (`empresaElegida`) se queda con las que tienen algo cargado en esa pantalla (`elegirConDatos`):
// si es una entra directo, si son varias pide elegir y si ninguna lo dice. Las generales (Inicio,
// Empleados, Vencimientos, Flota, Firmas) filtran por la lista.

/** Los slugs pedidos, sin repetidos y (si se pasan los válidos) solo los que existen. */
export function slugsDe(param: string | null | undefined, validos?: readonly string[]): string[] {
  if (!param) return []
  const lista = [...new Set(param.split(',').map((s) => s.trim()).filter(Boolean))]
  return validos ? lista.filter((s) => validos.includes(s)) : lista
}

/** El valor de `?empresa=` para una selección: null si son todas o ninguna. Sigue el orden de `todas`. */
export function paramEmpresas(elegidas: readonly string[], todas: readonly string[]): string | null {
  const orden = todas.filter((s) => elegidas.includes(s))
  if (orden.length === 0 || orden.length === todas.length) return null
  return orden.join(',')
}

/** Filtro para las pantallas generales: null = no filtrar (todas). */
export function filtroEmpresas(param: string | null | undefined, todas: readonly string[]): string[] | null {
  const slugs = slugsDe(param, todas)
  return slugs.length === 0 || slugs.length === todas.length ? null : slugs
}

/**
 * La empresa de una pantalla que trabaja con UNA (Mensual, Stock, Palas…), según `?empresa=`.
 * - Pide exactamente una válida: esa.
 * - Quien ve una sola empresa: esa (no hay nada que elegir).
 * - Si no: ninguna, y `opciones` son las que se miran (las pedidas, o todas si no pidió ninguna
 *   válida) para que la pantalla pida elegir. Nunca entra sola en una empresa que no se eligió.
 */
export function empresaElegida<T extends { slug: string }>(
  param: string | null | undefined,
  lista: readonly T[]
): { elegida: T | null; opciones: T[] } {
  const pedidas = slugsDe(param, lista.map((e) => e.slug))
  if (pedidas.length === 1) return { elegida: lista.find((e) => e.slug === pedidas[0]) ?? null, opciones: [] }
  if (lista.length === 1) return { elegida: lista[0], opciones: [] }
  return { elegida: null, opciones: pedidas.length ? lista.filter((e) => pedidas.includes(e.slug)) : [...lista] }
}

/** Cookie con lo último elegido en el selector del menú (copia de localStorage.empresa_activa que lee el server). */
export const COOKIE_EMPRESA = 'empresa_activa'

/**
 * Qué hace una pantalla de UNA empresa cuando se miran varias, según lo que cada una tiene
 * cargado EN ESA PANTALLA (`cantidades`, por slug; lo que falta cuenta como 0):
 * - `directa`: una sola tiene algo (o hay una sola opción) → se abre esa, sin preguntar.
 * - `elegir`: varias tienen algo → se elige entre ESAS, cada una con su cantidad.
 * - `vacia`: ninguna tiene nada → la pantalla lo dice; `opciones` son todas (para cargar lo primero).
 * Las opciones salen de `empresaElegida` y se respeta su orden.
 */
export type EleccionConDatos<T> =
  | { tipo: 'directa'; empresa: T }
  | { tipo: 'elegir'; opciones: (T & { cantidad: number })[] }
  | { tipo: 'vacia'; opciones: T[] }

export function elegirConDatos<T extends { slug: string }>(
  opciones: readonly T[],
  cantidades: Readonly<Record<string, number>>
): EleccionConDatos<T> {
  if (opciones.length === 1) return { tipo: 'directa', empresa: opciones[0] }
  const conDatos = opciones
    .map((e) => ({ ...e, cantidad: cantidades[e.slug] ?? 0 }))
    .filter((e) => e.cantidad > 0)
  if (conDatos.length === 1) return { tipo: 'directa', empresa: opciones.find((e) => e.slug === conDatos[0].slug)! }
  if (conDatos.length > 1) return { tipo: 'elegir', opciones: conDatos }
  return { tipo: 'vacia', opciones: [...opciones] }
}

/**
 * Cuenta, empresa por empresa y en paralelo, lo que una pantalla tiene cargado (`contar` arma
 * una consulta `head` con `count: 'exact'` del cliente de la sesión: la RLS decide qué se ve).
 * Un error de lectura LANZA (AGENTS.md §10): nunca se confunde con "no tiene nada".
 */
export async function contarPorEmpresa<T extends { id: string; slug: string }>(
  empresas: readonly T[],
  contar: (empresaId: string) => PromiseLike<{ count: number | null; error: { message?: string } | null }>
): Promise<Record<string, number>> {
  const res = await Promise.all(empresas.map((e) => contar(e.id)))
  const out: Record<string, number> = {}
  res.forEach((r, i) => {
    if (r.error) throw new Error(r.error.message ?? 'Error al leer la base de datos')
    out[empresas[i].slug] = r.count ?? 0
  })
  return out
}
