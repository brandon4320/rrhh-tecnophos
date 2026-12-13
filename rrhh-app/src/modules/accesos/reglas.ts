// ============================================================
// Planilla de accesos (/accesos): reglas puras, con tests. Misma lógica que la maqueta
// aprobada (maquetas/intranet-accesos/index.html). Todas devuelven un `Marcado` NUEVO
// (la pantalla compara por referencia para saber qué guardar).
// ============================================================
import { SISTEMAS, type Funcion, type Nivel, type RolPlanilla, type Sistema } from './catalogo'

export interface AccesoSistema {
  on: boolean
  /** Sedes / empresas tildadas (ids de `alcance.opciones`). */
  alc: string[]
  f: Record<string, { ver?: boolean; editar?: boolean }>
}

/** Lo que se guarda en `accesos_personas.marcado` (misma forma que el JSON de la maqueta). */
export interface Marcado {
  rol: RolPlanilla
  /** Solo para supervisor: no carga ni edita nada. */
  soloVer: boolean
  /** Solo para supervisor: ve recibos de sueldo con montos y firmas. */
  recibos: boolean
  acc: Record<string, AccesoSistema>
}

const ROLES_VALIDOS: readonly RolPlanilla[] = ['admin', 'supervisor', 'custom']

export const tiene = (fn: Funcion, nivel: Nivel) => fn.niveles.includes(nivel)
const esSensible = (s: Sistema, fn: Funcion) => s.id === 'ges' && fn.sensible === true
const sistema = (id: string) => SISTEMAS.find((s) => s.id === id)

export function marcadoVacio(): Marcado {
  const acc: Record<string, AccesoSistema> = {}
  for (const s of SISTEMAS) acc[s.id] = { on: false, alc: [], f: {} }
  return { rol: 'custom', soloVer: false, recibos: false, acc }
}

/**
 * Lo que venga (de la base o del navegador) llevado a un Marcado válido contra el catálogo:
 * sistemas, funciones, niveles y sedes que no existen se descartan; lo que falta se completa.
 * El server lo corre antes de guardar: nada raro entra a la base.
 */
export function normalizarMarcado(x: unknown): Marcado {
  const m = marcadoVacio()
  if (!x || typeof x !== 'object') return m
  const o = x as Record<string, unknown>
  if (ROLES_VALIDOS.includes(o.rol as RolPlanilla)) m.rol = o.rol as RolPlanilla
  m.soloVer = o.soloVer === true
  m.recibos = o.recibos === true
  const acc = (o.acc && typeof o.acc === 'object' ? o.acc : {}) as Record<string, unknown>
  for (const s of SISTEMAS) {
    const a = acc[s.id]
    if (!a || typeof a !== 'object') continue
    const ao = a as Record<string, unknown>
    const destino = m.acc[s.id]
    destino.on = ao.on === true
    const validas = new Set((s.alcance?.opciones ?? []).map((op) => op[0]))
    if (Array.isArray(ao.alc)) destino.alc = [...new Set(ao.alc.filter((k): k is string => typeof k === 'string' && validas.has(k)))]
    const fs = (ao.f && typeof ao.f === 'object' ? ao.f : {}) as Record<string, unknown>
    for (const fn of s.funciones) {
      const v = fs[fn.id]
      if (!v || typeof v !== 'object') continue
      const vo = v as Record<string, unknown>
      const celda: { ver?: boolean; editar?: boolean } = {}
      if (tiene(fn, 'ver') && vo.ver === true) celda.ver = true
      if (tiene(fn, 'editar') && vo.editar === true) celda.editar = true
      if (celda.ver || celda.editar) destino.f[fn.id] = celda
    }
  }
  return m
}

/**
 * Lo que la persona termina teniendo en una función. Administrador y supervisor no se marcan:
 * tienen todo (el supervisor sin editar si es "Solo mirar"). Recibos y firmas van aparte:
 * el supervisor los tiene solo con la casilla "Ve los recibos".
 */
export function efectivo(m: Marcado, s: Sistema, fn: Funcion, nivel: Nivel): boolean {
  if (!tiene(fn, nivel)) return false
  if (m.rol === 'admin') return true
  if (m.rol === 'supervisor') {
    if (esSensible(s, fn) && !m.recibos) return false
    return !(m.soloVer && nivel === 'editar')
  }
  const a = m.acc[s.id]
  return !!(a?.on && a.f[fn.id]?.[nivel])
}

export function sistemaOn(m: Marcado, s: Sistema): boolean {
  return m.rol !== 'custom' || !!m.acc[s.id]?.on
}

export function alcanceDe(m: Marcado, s: Sistema): string[] {
  if (!s.alcance) return []
  return m.rol !== 'custom' ? s.alcance.opciones.map((o) => o[0]) : m.acc[s.id]?.alc ?? []
}

/** Cuántos sistemas tiene (para la lista de personas: "3/6"). */
export function cuentaSistemas(m: Marcado): number {
  return SISTEMAS.filter((s) => sistemaOn(m, s)).length
}

/** Una celda bloqueada: con rol fijo no se marca nada a mano. */
export function celdaFija(m: Marcado): boolean {
  return m.rol !== 'custom'
}

// ---------- Cambios (devuelven un Marcado nuevo) ----------

function clonar(m: Marcado): Marcado {
  return structuredClone(m)
}

/** Marca `nivel` en las funciones dadas (editar arrastra ver), como `marcar()` de la maqueta. */
function marcarEn(m: Marcado, s: Sistema, ids: string[], nivel: Nivel) {
  const a = m.acc[s.id]
  a.on = true
  for (const id of ids) {
    const fn = s.funciones.find((x) => x.id === id)
    if (!fn) continue
    const v = (a.f[id] ??= {})
    if (nivel === 'editar' && tiene(fn, 'editar')) {
      v.editar = true
      if (tiene(fn, 'ver')) v.ver = true
    } else if (tiene(fn, 'ver')) v.ver = true
  }
}

export function conRol(m: Marcado, rol: RolPlanilla): Marcado {
  const n = clonar(m)
  n.rol = rol
  return n
}

export function conExtra(m: Marcado, campo: 'soloVer' | 'recibos', valor: boolean): Marcado {
  const n = clonar(m)
  n[campo] = valor
  return n
}

/** Prende o apaga un sistema. Al prenderlo por primera vez queda en "solo ver" y con todas las sedes. */
export function alternarSistema(m: Marcado, sisId: string): Marcado {
  const s = sistema(sisId)
  if (!s) return m
  const n = clonar(m)
  const a = n.acc[sisId]
  a.on = !a.on
  if (a.on && Object.keys(a.f).length === 0) {
    marcarEn(n, s, s.funciones.filter((fn) => tiene(fn, 'ver')).map((fn) => fn.id), 'ver')
    if (s.alcance && a.alc.length === 0) a.alc = s.alcance.opciones.map((o) => o[0])
  }
  return n
}

/** Botones "Todo" (editar) y "Solo ver": rehacen el sistema entero, sin tocar recibos ni firmas. */
export function todoOSoloVer(m: Marcado, sisId: string, nivel: Nivel): Marcado {
  const s = sistema(sisId)
  if (!s) return m
  const n = clonar(m)
  n.acc[sisId].f = {}
  marcarEn(n, s, s.funciones.filter((fn) => !esSensible(s, fn)).map((fn) => fn.id), nivel)
  return n
}

/** Una casilla Ver / Editar: editar prende ver; sacar ver saca editar. */
export function conFuncion(m: Marcado, sisId: string, fnId: string, nivel: Nivel, marcado: boolean): Marcado {
  const s = sistema(sisId)
  const fn = s?.funciones.find((x) => x.id === fnId)
  if (!s || !fn || !tiene(fn, nivel)) return m
  const n = clonar(m)
  const a = n.acc[sisId]
  const v = (a.f[fnId] ??= {})
  v[nivel] = marcado
  if (nivel === 'editar' && marcado && tiene(fn, 'ver')) v.ver = true
  if (nivel === 'ver' && !marcado) v.editar = false
  return n
}

export function conAlcance(m: Marcado, sisId: string, opcion: string, marcado: boolean): Marcado {
  const s = sistema(sisId)
  if (!s?.alcance?.opciones.some((o) => o[0] === opcion)) return m
  const n = clonar(m)
  const a = n.acc[sisId]
  a.alc = marcado ? [...new Set([...a.alc, opcion])] : a.alc.filter((x) => x !== opcion)
  return n
}

// ---------- Resumen ----------

export interface ResumenSistema {
  on: boolean
  /** Funciones que ve (o edita). */
  ve: number
  edita: number
  total: number
  /** "Todas", "Ninguna elegida" o la lista; null si el sistema no tiene sedes/empresas. */
  alcance: string | null
  recibos: boolean
}

export function resumenSistema(m: Marcado, s: Sistema): ResumenSistema {
  const on = sistemaOn(m, s)
  const total = s.funciones.length
  if (!on) return { on, ve: 0, edita: 0, total, alcance: null, recibos: false }
  const edita = s.funciones.filter((fn) => efectivo(m, s, fn, 'editar')).length
  const ve = s.funciones.filter((fn) => efectivo(m, s, fn, 'ver') || efectivo(m, s, fn, 'editar')).length
  let alcance: string | null = null
  if (s.alcance) {
    const al = alcanceDe(m, s)
    alcance = al.length === s.alcance.opciones.length
      ? 'Todas'
      : al.map((k) => s.alcance!.opciones.find((o) => o[0] === k)?.[1] ?? k).join(', ') || 'Ninguna elegida'
  }
  const fnRecibos = s.funciones.find((fn) => fn.id === 'recibos')
  const recibos = s.id === 'ges' && !!fnRecibos && efectivo(m, s, fnRecibos, 'ver')
  return { on, ve, edita, total, alcance, recibos }
}

// ---------- Personas ----------

/** Clave estable de una persona nueva a partir del nombre ("Juan Pérez" → "juan-perez", "juan-perez-2"…). */
export function slugDe(nombre: string, existentes: Iterable<string>): string {
  const base = nombre
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'persona'
  const usados = new Set(existentes)
  if (!usados.has(base)) return base
  for (let i = 2; ; i++) if (!usados.has(`${base}-${i}`)) return `${base}-${i}`
}

export function limpiarNombre(s: string): string {
  return s.trim().replace(/\s+/g, ' ').slice(0, 120)
}

export function limpiarLogin(s: string): string {
  return s.trim().replace(/\s+/g, '').slice(0, 120)
}
