// ============================================================
// Stock de agroquímicos de Tecnophos (migración 49). Funciones puras.
//
// Cada sede de Tecnophos es un DEPÓSITO. El stock NUNCA se guarda: es la suma de las
// líneas (con signo) de los movimientos no anulados. Los envíos quedan "en tránsito"
// hasta que el destino los recibe; las salidas con devolución quedan "en trabajo"
// hasta que se carga lo que volvió.
//
// Las reglas que cruzan filas (quién compra, no recibir dos veces, no devolver más de
// lo que salió, el ajuste contra el saldo del momento) las hace cumplir la base
// (funciones agro_registrar / agro_cerrar / agro_anular). Acá solo se espejan para la UI.
// ============================================================

import { mensajeError } from '@/lib/errores'
import { sanitizarNombreArchivo } from '@/modules/documentos/reglas'

export type Unidad = 'kg' | 'l' | 'unidad'
export type TipoMovimiento = 'compra' | 'venta' | 'envio' | 'recepcion' | 'salida' | 'devolucion' | 'ajuste'
/** Los que se cargan desde "Cargar movimiento" (recepción y devolución cierran otro). */
export type TipoAlta = 'compra' | 'venta' | 'envio' | 'salida' | 'ajuste'

export const SIN_PERMISO_AGRO = 'No tenés acceso al stock de agroquímicos.'

export interface AgroDeposito {
  empresa_id: string
  nombre: string
  slug: string
  /** Compra a proveedores (Bahía Blanca y Rosario; Necochea no). */
  compra: boolean
  orden: number
}

export interface AgroProducto {
  id: string
  nombre: string
  presentacion: string | null
  unidad: Unidad
  /** Nombre de la unidad cuando se cuenta en unidades: tarro, bidón, cilindro… */
  envase: string | null
  rubro: string | null
  activo: boolean
}

export interface AgroLinea {
  producto_id: string
  empresa_id: string
  /** Con signo: + entra al depósito, − sale. */
  cantidad: number
}

export interface AgroMovimiento {
  id: string
  tipo: TipoMovimiento
  empresa_id: string
  destino_id: string | null
  fecha: string
  contraparte: string | null
  comprobante: string | null
  notas: string | null
  con_devolucion: boolean | null
  referencia_id: string | null
  anulado_at: string | null
  motivo_anulacion: string | null
  orden: number
  created_by: string | null
  anulado_por: string | null
  /** Salida o devolución de un trabajo (migración 50). */
  trabajo_id: string | null
  lineas: AgroLinea[]
  /** Cantidad de comprobantes adjuntos. */
  adjuntos: number
}

export const TIPOS: Record<TipoMovimiento, { label: string; corto: string }> = {
  compra: { label: 'Compra a proveedor', corto: 'Compra' },
  venta: { label: 'Venta', corto: 'Venta' },
  envio: { label: 'Envío a otra sede', corto: 'Envío' },
  recepcion: { label: 'Recepción de envío', corto: 'Recepción' },
  salida: { label: 'Salida a trabajo', corto: 'Salida' },
  devolucion: { label: 'Devolución de trabajo', corto: 'Devolución' },
  ajuste: { label: 'Ajuste por conteo', corto: 'Ajuste' },
}

export const TIPOS_ALTA: TipoAlta[] = ['compra', 'venta', 'envio', 'salida', 'ajuste']

/** Qué se puede cargar en un depósito: todo, menos comprar donde no compra (Necochea). */
export function tiposPara(deposito: Pick<AgroDeposito, 'compra'> | null | undefined): TipoAlta[] {
  if (!deposito) return []
  return TIPOS_ALTA.filter((t) => t !== 'compra' || deposito.compra)
}

export const UNIDADES: { valor: Unidad; label: string }[] = [
  { valor: 'kg', label: 'Kilos' },
  { valor: 'l', label: 'Litros' },
  { valor: 'unidad', label: 'Unidades' },
]

// ── Cantidades ──

export function redondear(n: number): number {
  return Math.round(n * 1000) / 1000
}

const NUM = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 3 })

export function fmtNumero(n: number): string {
  return NUM.format(redondear(n))
}

/** "tarro" → "tarros", "bidón" → "bidones", "tambor" → "tambores", "flask" → "flasks". */
export function plural(palabra: string): string {
  const p = palabra.trim()
  if (!p) return p
  if (/ón$/i.test(p)) return p.replace(/ón$/i, 'ones')
  if (/[aeiouáéíóú]$/i.test(p) || /[kt]$/i.test(p)) return `${p}s`
  if (/z$/i.test(p)) return p.replace(/z$/i, 'ces')
  return `${p}es`
}

/** La unidad para mostrar junto a una cantidad: "kg", "L", "tarro"/"tarros". */
export function unidadDe(p: Pick<AgroProducto, 'unidad' | 'envase'>, cantidad = 2): string {
  if (p.unidad === 'kg') return 'kg'
  if (p.unidad === 'l') return 'L'
  const envase = p.envase?.trim() || 'unidad'
  return Math.abs(cantidad) === 1 ? envase : plural(envase)
}

/** "12,5 kg", "3 L", "4 tarros", "1 cilindro". */
export function fmtCantidad(cantidad: number, p: Pick<AgroProducto, 'unidad' | 'envase'>): string {
  return `${fmtNumero(cantidad)} ${unidadDe(p, cantidad)}`
}

/** Cantidad tipeada ("12,5", "12.5", "1.200,5") → número ≥ 0. Lo que no es un número válido cuenta como 0. */
export function parseCantidad(s: string): number {
  const t = s.trim()
  if (!t) return 0
  const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t)
  return Number.isFinite(n) && n > 0 ? redondear(n) : 0
}

/** Número → texto para un input ("2,5"); 0 → "". */
export function aTexto(n: number): string {
  return n ? String(redondear(n)).replace('.', ',') : ''
}

export function nombreProducto(p: Pick<AgroProducto, 'nombre' | 'presentacion'>): string {
  return p.presentacion ? `${p.nombre} · ${p.presentacion}` : p.nombre
}

// ── Stock ──

/** Movimientos que cuentan (los anulados quedan en el libro, tachados, pero no suman). */
export function vigentes(movs: AgroMovimiento[]): AgroMovimiento[] {
  return movs.filter((m) => !m.anulado_at)
}

/** Stock en depósito: producto → depósito → cantidad. Lo que está en tránsito o en un trabajo ya salió. */
export function calcularStock(movs: AgroMovimiento[]): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {}
  for (const m of vigentes(movs)) {
    for (const l of m.lineas) {
      const fila = (out[l.producto_id] ??= {})
      fila[l.empresa_id] = redondear((fila[l.empresa_id] ?? 0) + l.cantidad)
    }
  }
  return out
}

export function stockDe(stock: Record<string, Record<string, number>>, productoId: string, empresaId: string): number {
  return stock[productoId]?.[empresaId] ?? 0
}

/** El movimiento vigente que cierra a otro (la recepción de un envío, la devolución de una salida). */
export function cierresPorReferencia(movs: AgroMovimiento[]): Map<string, AgroMovimiento> {
  const out = new Map<string, AgroMovimiento>()
  for (const m of vigentes(movs)) if (m.referencia_id) out.set(m.referencia_id, m)
  return out
}

/** Envíos sin recibir y salidas con devolución todavía abiertas. */
export function pendientes(movs: AgroMovimiento[]): { envios: AgroMovimiento[]; salidas: AgroMovimiento[] } {
  const cierres = cierresPorReferencia(movs)
  const abiertos = vigentes(movs).filter((m) => !cierres.has(m.id))
  return {
    envios: ordenarRecientes(abiertos.filter((m) => m.tipo === 'envio')),
    salidas: ordenarRecientes(abiertos.filter((m) => m.tipo === 'salida' && m.con_devolucion)),
  }
}

/** Cuánto de cada producto está afuera: en tránsito (envíos sin recibir) y en trabajos (salidas abiertas). */
export function afuera(movs: AgroMovimiento[]): { transito: Record<string, number>; trabajo: Record<string, number> } {
  const { envios, salidas } = pendientes(movs)
  const suma = (lista: AgroMovimiento[]) => {
    const out: Record<string, number> = {}
    for (const m of lista) for (const l of m.lineas) out[l.producto_id] = redondear((out[l.producto_id] ?? 0) + Math.abs(l.cantidad))
    return out
  }
  return { transito: suma(envios), trabajo: suma(salidas) }
}

/**
 * Comparación entre lo que salió y lo que volvió o llegó, por producto:
 * en un envío, `diferencia` = lo que no llegó; en una salida, = lo que se usó.
 */
export function diferencias(salio: AgroMovimiento, cierre: AgroMovimiento | null | undefined): { producto_id: string; salio: number; volvio: number; diferencia: number }[] {
  return salio.lineas.map((l) => {
    const volvio = cierre?.lineas.find((x) => x.producto_id === l.producto_id)?.cantidad ?? 0
    const s = Math.abs(l.cantidad)
    return { producto_id: l.producto_id, salio: s, volvio: Math.abs(volvio), diferencia: redondear(s - Math.abs(volvio)) }
  })
}

export type EstadoMovimiento = 'anulado' | 'en_transito' | 'recibido' | 'en_trabajo' | 'cerrada' | null

export function estadoMovimiento(m: AgroMovimiento, cierres: Map<string, AgroMovimiento>): EstadoMovimiento {
  if (m.anulado_at) return 'anulado'
  if (m.tipo === 'envio') return cierres.has(m.id) ? 'recibido' : 'en_transito'
  if (m.tipo === 'salida' && m.con_devolucion) return cierres.has(m.id) ? 'cerrada' : 'en_trabajo'
  return null
}

export const ESTADOS: Record<Exclude<EstadoMovimiento, null>, string> = {
  anulado: 'Anulado',
  en_transito: 'En tránsito',
  recibido: 'Recibido',
  en_trabajo: 'En trabajo',
  cerrada: 'Devuelto',
}

// ── Trabajos (migración 50) ──
//
// Un trabajo (buque, silo, planta) se abre llevando material: sale del depósito y queda "en
// trabajos". Se puede llevar más. Al cerrarlo se declara cuánto se usó de cada producto y lo
// que sobra vuelve solo al depósito (una devolución con trabajo_id).

export interface AgroTrabajo {
  id: string
  empresa_id: string
  lugar: string
  cliente: string | null
  aplicador: string | null
  fecha: string
  notas: string | null
  cerrado_at: string | null
  cerrado_por: string | null
  fecha_cierre: string | null
  anulado_at: string | null
  anulado_por: string | null
  motivo_anulacion: string | null
  orden: number
  created_by: string | null
}

export type EstadoTrabajo = 'abierto' | 'cerrado' | 'anulado'

export function estadoTrabajo(t: Pick<AgroTrabajo, 'cerrado_at' | 'anulado_at'>): EstadoTrabajo {
  return t.anulado_at ? 'anulado' : t.cerrado_at ? 'cerrado' : 'abierto'
}

/** "TR-0007": el número de carga del trabajo, para nombrarlo por teléfono. */
export function codigoTrabajo(t: Pick<AgroTrabajo, 'orden'>): string {
  return `TR-${String(t.orden).padStart(4, '0')}`
}

export interface MaterialTrabajo {
  /** Lo llevado por producto (positivo), sumando todas las salidas vigentes. */
  llevado: Record<string, number>
  /** Lo que volvió al cerrar (positivo); null mientras está abierto. */
  volvio: Record<string, number> | null
  salidas: AgroMovimiento[]
  cierre: AgroMovimiento | null
}

/** Por trabajo: qué se llevó, qué volvió y con qué movimientos. */
export function materialDeTrabajos(movs: AgroMovimiento[]): Map<string, MaterialTrabajo> {
  const out = new Map<string, MaterialTrabajo>()
  for (const m of vigentes(movs)) {
    if (!m.trabajo_id) continue
    const t = out.get(m.trabajo_id) ?? { llevado: {}, volvio: null, salidas: [], cierre: null }
    if (m.tipo === 'salida') {
      t.salidas.push(m)
      for (const l of m.lineas) t.llevado[l.producto_id] = redondear((t.llevado[l.producto_id] ?? 0) + Math.abs(l.cantidad))
    } else if (m.tipo === 'devolucion') {
      t.cierre = m
      t.volvio = Object.fromEntries(m.lineas.map((l) => [l.producto_id, Math.abs(l.cantidad)]))
    }
    out.set(m.trabajo_id, t)
  }
  for (const t of out.values()) t.salidas = ordenarRecientes(t.salidas).reverse()
  return out
}

/** Lo usado en un trabajo cerrado: llevado − volvió, por producto. */
export function usadoDe(mat: Pick<MaterialTrabajo, 'llevado' | 'volvio'>): Record<string, number> {
  return Object.fromEntries(Object.entries(mat.llevado).map(([id, n]) => [id, redondear(n - (mat.volvio?.[id] ?? 0))]))
}

/** Lo que vuelve al depósito si se usó `usado`: nunca negativo ni más de lo llevado. */
export function vuelveAlCerrar(llevado: number, usado: number): number {
  return redondear(Math.max(0, llevado - Math.min(Math.max(usado, 0), llevado)))
}

type PorDeposito = Record<string, Record<string, number>>

function sumar(out: PorDeposito, producto: string, deposito: string, n: number) {
  const fila = (out[producto] ??= {})
  fila[deposito] = redondear((fila[deposito] ?? 0) + n)
}

/**
 * Lo que está afuera en trabajos abiertos, por producto y depósito de origen. También cuenta
 * las salidas sueltas "con devolución" de la migración 49 que siguen abiertas.
 */
export function enTrabajos(trabajos: AgroTrabajo[], movs: AgroMovimiento[]): PorDeposito {
  const abiertos = new Set(trabajos.filter((t) => estadoTrabajo(t) === 'abierto').map((t) => t.id))
  const out: PorDeposito = {}
  for (const m of vigentes(movs)) {
    if (m.tipo !== 'salida' || !m.trabajo_id || !abiertos.has(m.trabajo_id)) continue
    for (const l of m.lineas) sumar(out, l.producto_id, m.empresa_id, Math.abs(l.cantidad))
  }
  for (const m of pendientes(movs).salidas) for (const l of m.lineas) sumar(out, l.producto_id, m.empresa_id, Math.abs(l.cantidad))
  return out
}

/** Envíos sin recibir, por producto y depósito de DESTINO (es lo que ese depósito espera). */
export function enCamino(movs: AgroMovimiento[]): PorDeposito {
  const out: PorDeposito = {}
  for (const m of pendientes(movs).envios) {
    if (!m.destino_id) continue
    for (const l of m.lineas) sumar(out, l.producto_id, m.destino_id, Math.abs(l.cantidad))
  }
  return out
}

/** Suma de un producto en los depósitos elegidos. */
export function sumaEn(tabla: PorDeposito, productoId: string, depositos: string[]): number {
  return redondear(depositos.reduce((a, d) => a + (tabla[productoId]?.[d] ?? 0), 0))
}

/** Movimientos y trabajos cerrados de un mes ('YYYY-MM'), en los depósitos elegidos. */
export function resumenMes(movs: AgroMovimiento[], trabajos: AgroTrabajo[], mes: string, depositos: string[]) {
  const del = vigentes(movs).filter((m) => m.fecha.startsWith(mes) && depositos.includes(m.empresa_id))
  return {
    compras: del.filter((m) => m.tipo === 'compra').length,
    ventas: del.filter((m) => m.tipo === 'venta').length,
    envios: del.filter((m) => m.tipo === 'envio').length,
    cerrados: trabajos.filter((t) => estadoTrabajo(t) === 'cerrado' && t.fecha_cierre?.startsWith(mes) && depositos.includes(t.empresa_id)).length,
  }
}

/** Días enteros entre dos fechas 'YYYY-MM-DD' (sin pasar por la zona horaria). */
export function diasEntre(desde: string, hasta: string): number {
  const a = Date.UTC(+desde.slice(0, 4), +desde.slice(5, 7) - 1, +desde.slice(8, 10))
  const b = Date.UTC(+hasta.slice(0, 4), +hasta.slice(5, 7) - 1, +hasta.slice(8, 10))
  return Math.round((b - a) / 86_400_000)
}

// ── Libro ──

export function ordenarRecientes<T extends { fecha: string; orden: number }>(movs: T[]): T[] {
  return [...movs].sort((a, b) => (a.fecha === b.fecha ? b.orden - a.orden : a.fecha < b.fecha ? 1 : -1))
}

/** Lo que busca el filtro de texto del libro (por palabras, sin acentos: `coincide`). */
export function textoBuscable(m: AgroMovimiento, productos: Map<string, AgroProducto>): (string | null)[] {
  return [m.contraparte, m.comprobante, m.notas, m.motivo_anulacion, TIPOS[m.tipo].corto, ...m.lineas.map((l) => productos.get(l.producto_id)?.nombre ?? null)]
}

/** 'YYYY-MM-DD' → 'DD/MM/YYYY' sin pasar por Date (AGENTS.md §9). */
export function fmtFecha(fecha: string): string {
  const [a, m, d] = fecha.slice(0, 10).split('-')
  return d && m && a ? `${d}/${m}/${a}` : fecha
}

// ── Errores ──

/**
 * Los errores de negocio de la base vienen con SQLSTATE AG001 y un texto ya pensado para
 * la pantalla ("Ese envío ya se recibió."): se muestran tal cual. El resto, traducido.
 */
export function mensajeAgro(e: unknown, accion: string): string {
  const err = (typeof e === 'object' && e !== null ? e : {}) as { code?: string; message?: string }
  if (err.code === 'AG001' && err.message) return err.message
  if (err.code === '42501' && err.message && /depósito|permiso/i.test(err.message)) return err.message
  return mensajeError(e, accion)
}

// ── Comprobantes adjuntos (R2) ──

export const MAX_ADJUNTO_BYTES = 15 * 1024 * 1024
const EXT_ADJUNTO = /\.(pdf|jpe?g|png|webp|heic|heif)$/i
const MIME_ADJUNTO = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']

/** Foto o PDF del remito/factura, hasta 15 MB. Se aplica en el browser Y en el servidor. */
export function validarAdjunto(file: { type: string; size: number; name: string }): string | null {
  if (!file.name) return 'Elegí un archivo.'
  if (file.size === 0) return `"${file.name}" está vacío.`
  if (file.size > MAX_ADJUNTO_BYTES) return `"${file.name}" pesa más de 15 MB.`
  const mimeOk = !file.type || file.type === 'application/octet-stream' || MIME_ADJUNTO.includes(file.type)
  if (!EXT_ADJUNTO.test(file.name) || !mimeOk) return `"${file.name}": solo se aceptan fotos o PDF.`
  return null
}

export function prefijoAdjuntos(movimientoId: string): string {
  return `agroquimicos/${movimientoId}/`
}

/** Clave en R2: `agroquimicos/<movimiento>/<ts>-<nombre>`. El registro valida el prefijo del movimiento. */
export function pathAdjunto(movimientoId: string, nombre: string, now: number = Date.now()): string {
  return `${prefijoAdjuntos(movimientoId)}${now}-${sanitizarNombreArchivo(nombre)}`
}

// ─────────────────────────────────────────────────────────────────────────────
// Categorías del stock por FORMA (24/12/2026, pedido de Brandon: "separá líquidos del resto").
// Se deducen solas de la unidad, la presentación y el envase: un producto nuevo cae en su
// lugar sin que nadie elija nada. El rubro (insecticida, herbicida…) se muestra aparte.
// ─────────────────────────────────────────────────────────────────────────────

export type FormaProducto = 'liquido' | 'solido' | 'polvo' | 'gas' | 'otro'

export const FORMAS: { id: FormaProducto; label: string }[] = [
  { id: 'liquido', label: 'Líquidos' },
  { id: 'solido', label: 'Pastillas' },
  { id: 'polvo', label: 'Polvos' },
  { id: 'gas', label: 'Gas' },
  { id: 'otro', label: 'Otros' },
]

const sinAcentos = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export function formaDe(p: Pick<AgroProducto, 'nombre' | 'presentacion' | 'unidad' | 'envase'>): FormaProducto {
  const nombre = sinAcentos(p.nombre)
  const pres = sinAcentos(p.presentacion ?? '')
  const envase = sinAcentos(p.envase ?? '')
  const todo = `${nombre} ${pres} ${envase}`
  if (/\bcilindro|\bgas\b|hidrogeno/.test(todo)) return 'gas'
  if (p.unidad === 'l' || /\d\s*(l|lt|lts|litros?)\b/.test(pres) || /\b(bidon|tambor|bidones)\b/.test(todo) || /\b(ec|sc|sl|ew|me)\b/.test(nombre)) return 'liquido'
  if (/\b(tabletas?|pastillas?|pellets?|bolsitas?|placas?|tarros?|flask)\b|fosfuro de (aluminio|magnesio)/.test(todo)) return 'solido'
  if (p.unidad === 'kg' || /\d\s*(g|gr|kg)\b/.test(pres) || /\b(polvo|granulado|wg|wp|sobre)\b/.test(todo)) return 'polvo'
  return 'otro'
}
