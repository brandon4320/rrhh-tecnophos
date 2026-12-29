// ============================================================
// Reglas puras de la maquinaria (sin I/O): palas cargadoras, barredoras,
// autoelevadores y lo que se sume.
//
// Una máquina NO tiene tabla propia: es una fila de `equipos` cuya `categoria`
// es una de las de acá. Ver el encabezado de la migración 26 para el porqué (el
// constraint `check_owner` de `certificados` admite un solo dueño y `equipo` ya
// está contemplado, con su RLS y su lugar en /vencimientos).
//
// Esta lista es la frontera entre las dos pantallas: lo que cae acá se ve en
// Recursos → Maquinaria (/palas) y se saca de Documentación → Habilitaciones,
// para que una misma unidad no aparezca en dos lugares.
//
// Sumar un tipo de máquina es agregar un renglón. `categoria` es lo que queda
// guardado en la base: no se la cambies a una que ya existe.
// ============================================================

export interface TipoMaquina {
  /** Valor de `equipos.categoria`, y título del grupo en la pantalla. */
  categoria: string
  /** Cómo se elige en el formulario. */
  nombre: string
  /** Prefijo corto para nombrar la unidad fuera de su pantalla ("Pala 3"); '' = sin prefijo. */
  corto: string
  /** Ejemplo de nombre en el alta. */
  ejemplo: string
}

export const TIPOS_MAQUINA: readonly TipoMaquina[] = [
  { categoria: 'Palas cargadoras', nombre: 'Pala cargadora', corto: 'Pala', ejemplo: 'Pala 1' },
  { categoria: 'Barredoras', nombre: 'Barredora', corto: 'Barredora', ejemplo: 'Barredora 1' },
  { categoria: 'Autoelevadores', nombre: 'Autoelevador', corto: 'Autoelevador', ejemplo: 'Autoelevador 1' },
  { categoria: 'Otras máquinas', nombre: 'Otra máquina', corto: '', ejemplo: 'Hidrolavadora 1' },
]

/** Las categorías de `equipos` que son maquinaria. */
export const CATEGORIAS_MAQUINARIA: string[] = TIPOS_MAQUINA.map((t) => t.categoria)

/** Valores que admiten las CHECK de la migración 51. */
export const COMBUSTIBLES = ['Diésel', 'Nafta', 'GLP', 'GNC', 'Eléctrica'] as const
export const TITULARIDADES = ['Propia', 'Alquilada', 'Leasing'] as const

/** Documentos usuales de una máquina: sugerencias al cargar uno, no una lista cerrada. */
export const DOCUMENTOS_MAQUINA = [
  'Seguro Automotor', 'Seguro Técnico', 'Título o cédula', 'Certificación técnica', 'Service', 'VTV', 'Matafuego',
]

/** Forma mínima de una máquina para las reglas de acá. */
export interface MaquinaMinima {
  nombre: string
  marca?: string | null
  modelo?: string | null
  anio?: number | null
}

/** El tipo de máquina de esa categoría de equipo, o undefined si no es maquinaria (tolera espacios y mayúsculas). */
export function tipoMaquina(categoria: unknown): TipoMaquina | undefined {
  if (typeof categoria !== 'string') return undefined
  const c = categoria.trim().toLowerCase()
  return TIPOS_MAQUINA.find((t) => t.categoria.toLowerCase() === c)
}

export function esMaquina(categoria: unknown): boolean {
  return tipoMaquina(categoria) !== undefined
}

/** Dónde se ve un equipo: la maquinaria en su pantalla, el resto en Habilitaciones. */
export function hrefEquipo(slug: string, id: string, categoria: unknown): string {
  return esMaquina(categoria)
    ? `/palas?empresa=${slug}&pala=${id}`
    : `/empresa/${slug}?vista=documentacion&equipo=${id}`
}

/**
 * Nombre de una máquina fuera de su pantalla. "3" cargada como pala → "Pala 3"; si el nombre ya
 * dice qué es ("Pala 3", o un "Autoelevador" cargado como pala) queda como está.
 */
export function nombreMaquina(nombre: string, categoria: unknown): string {
  const n = nombre.trim()
  const corto = tipoMaquina(categoria)?.corto
  if (!corto) return n
  const yaDice = TIPOS_MAQUINA.some((t) => t.corto && n.toLowerCase().startsWith(t.corto.toLowerCase()))
  return yaDice ? n : `${corto} ${n}`.trim()
}

/**
 * Marca, modelo y año en una línea, que es el subtítulo de la tarjeta.
 * Vacío si no se cargó ninguno: la pantalla no muestra el renglón.
 */
export function detalleMaquina(p: MaquinaMinima): string {
  return [p.marca, p.modelo, p.anio].filter(Boolean).join(' ')
}

/**
 * Horómetro para mostrar: "1.234 h". Sin separador de miles se lee mal, y es un
 * número que llega a cinco cifras. `null`/vacío devuelve '' (no "0 h", que
 * significaría una máquina sin uso y no "nadie lo cargó todavía").
 */
export function fmtHorometro(h: number | null | undefined): string {
  if (h === null || h === undefined || !Number.isFinite(h)) return ''
  return `${new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 }).format(h)} h`
}

/**
 * Valida el horómetro que se escribe a mano. Devuelve el mensaje de error o null.
 * `permitirMenor` deja bajar la lectura a propósito (se cambió el instrumento,
 * se corrige un dedazo); sin eso, un valor menor al guardado se rechaza, porque
 * el horómetro solo avanza y lo normal es que falte un dígito.
 */
export function validarHorometro(
  valor: string,
  anterior: number | null | undefined,
  permitirMenor = false
): string | null {
  const limpio = valor.trim().replace(',', '.')
  if (!limpio) return null // vacío = no se toca
  const n = Number(limpio)
  if (!Number.isFinite(n)) return 'El horómetro tiene que ser un número.'
  if (n < 0) return 'El horómetro no puede ser negativo.'
  if (n > 200000) return 'Ese horómetro parece un dedazo: son más de 200.000 horas.'
  if (!permitirMenor && anterior != null && n < anterior) {
    return `El horómetro no puede bajar: el último cargado es ${fmtHorometro(anterior)}.`
  }
  return null
}

/** Año verosímil para el formulario (el mismo rango que la CHECK de la migración 26). */
export function validarAnio(valor: string): string | null {
  const limpio = valor.trim()
  if (!limpio) return null
  const n = Number(limpio)
  if (!Number.isInteger(n)) return 'El año tiene que ser un número entero.'
  if (n < 1950 || n > 2100) return 'Revisá el año: tiene que estar entre 1950 y 2100.'
  return null
}

/**
 * Orden de la lista: por nombre, como las lee la oficina. `localeCompare` con
 * 'es' y `numeric` para que "Pala 2" vaya antes que "Pala 10".
 */
export function ordenarMaquinas<T extends { nombre: string }>(maquinas: T[]): T[] {
  return [...maquinas].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true, sensitivity: 'base' }))
}
