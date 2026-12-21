// ============================================================
// Recibos de Serviwhite para el sistema de Serviwhite (módulo PRFV): QUÉ sale.
// Puro, sin I/O, con tests (prfv.test.ts). Migración 48.
//
// Sale la carpeta "Recibos de sueldos" del Mensual de Serviwhite, menos los
// recibos de los empleados con `recibo_oculto_prfv`. Cada archivo tiene que
// poder atribuirse a UNA persona de Serviwhite sin la marca; si no, no sale:
//  · Copia automática de un recibo firmado (clave `recibo-firmado:<id>`): la
//    persona es la del recibo.
//  · Cargado a mano: no está vinculado a nadie, así que se reconoce por el
//    nombre del archivo ("APELLIDO NOMBRE MM-AA.pdf", "Recibo de Sueldo
//    APELLIDO.pdf"). Tiene que estar el apellido completo de una sola persona
//    (si dos comparten apellido, desempata el nombre). Un lote con varias
//    personas, o un nombre que no dice de quién es, no sale.
//  · Además, ningún archivo cuyo nombre tenga una palabra del apellido de una
//    persona marcada sale, aunque se haya atribuido a otra (cinturón y tiradores).
// ============================================================
import { CLAVE_FIRMADO } from './mensual'

export interface EmpleadoPrfv {
  id: string
  nombre: string | null
  apellido: string | null
  oculto: boolean
}

export interface DocMensualPrfv {
  id: string
  carpeta: string
  periodo: string
  nombre_archivo: string
  clave_externa: string | null
  mime_type: string | null
  size_bytes: number | null
  created_at: string
}

export interface ReciboPrfv {
  id: string
  /** 'AAAA-MM-01': el mes de la carpeta del Mensual (el sueldo de noviembre va en diciembre). */
  periodo: string
  /** Ruta completa de la carpeta: 'Recibos de sueldos' o 'Recibos de sueldos/Limpieza'. */
  carpeta: string
  nombre: string
  mime: string | null
  tamano: number | null
  subido: string
  origen: 'firmado' | 'manual'
  empleado: { id: string; nombre: string }
}

export interface RecortePrfv {
  recibos: ReciboPrfv[]
  /** Archivos de la carpeta que no se muestran porque no se pudo saber de quién son. */
  sinAtribuir: number
}

/** Palabras en minúscula, sin acentos ni signos. */
export function palabras(s: string | null | undefined): string[] {
  return (s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
}

/** ¿La carpeta es "Recibos de sueldos" (o una subcarpeta)? Mismo criterio que app_paths_bloqueados. */
export function esCarpetaRecibos(carpeta: string | null | undefined): boolean {
  const raiz = (carpeta ?? '').split('/')[0] ?? ''
  return palabras(raiz).join(' ').startsWith('recibo')
}

/** Largo mínimo de una palabra del apellido de un marcado para tapar un archivo ("de" no tapa nada). */
const LARGO_PALABRA_OCULTA = 3

/** Palabras que, si aparecen en el nombre de un archivo, lo dejan afuera. */
export function palabrasOcultas(empleados: EmpleadoPrfv[]): Set<string> {
  const out = new Set<string>()
  for (const e of empleados) {
    if (!e.oculto) continue
    for (const p of palabras(e.apellido)) if (p.length >= LARGO_PALABRA_OCULTA) out.add(p)
  }
  return out
}

/** La persona de un archivo cargado a mano, por su nombre; null si no es UNA sola. */
export function atribuirPorNombre(nombreArchivo: string, empleados: EmpleadoPrfv[]): EmpleadoPrfv | null {
  const enArchivo = new Set(palabras(nombreArchivo.replace(/\.[a-z0-9]{2,5}$/i, '')))
  const porApellido = empleados.filter((e) => {
    const ap = palabras(e.apellido)
    return ap.length > 0 && ap.every((p) => enArchivo.has(p))
  })
  if (porApellido.length === 1) return porApellido[0]
  if (porApellido.length === 0) return null
  const porNombre = porApellido.filter((e) => palabras(e.nombre).some((p) => enArchivo.has(p)))
  return porNombre.length === 1 ? porNombre[0] : null
}

export const nombreVisible = (e: EmpleadoPrfv) =>
  [e.apellido, e.nombre].map((s) => (s ?? '').trim()).filter(Boolean).join(' ') || 'Sin nombre'

/**
 * @param empleados  TODOS los de Serviwhite (activos o no, con o sin marca) más
 *                   los marcados de cualquier empresa.
 * @param empresaEmpleado  id de empleado → ¿es de Serviwhite? (solo los de Serviwhite salen).
 * @param empleadoDeRecibo id de recibo → id de empleado, para las copias automáticas.
 */
export function recortePrfv(
  docs: DocMensualPrfv[],
  empleados: EmpleadoPrfv[],
  deServiwhite: Set<string>,
  empleadoDeRecibo: Map<string, string>
): RecortePrfv {
  const ocultas = palabrasOcultas(empleados)
  const porId = new Map(empleados.map((e) => [e.id, e]))
  const candidatos = empleados.filter((e) => deServiwhite.has(e.id))
  const recibos: ReciboPrfv[] = []
  let sinAtribuir = 0

  for (const d of docs) {
    if (!esCarpetaRecibos(d.carpeta)) continue
    if (palabras(d.nombre_archivo).some((p) => ocultas.has(p))) continue

    let empleado: EmpleadoPrfv | null
    let origen: ReciboPrfv['origen']
    if (d.clave_externa?.startsWith(CLAVE_FIRMADO)) {
      const empId = empleadoDeRecibo.get(d.clave_externa.slice(CLAVE_FIRMADO.length))
      empleado = (empId && porId.get(empId)) || null
      origen = 'firmado'
    } else {
      empleado = atribuirPorNombre(d.nombre_archivo, candidatos)
      origen = 'manual'
    }

    if (!empleado || !deServiwhite.has(empleado.id)) { sinAtribuir++; continue }
    if (empleado.oculto) continue

    recibos.push({
      id: d.id,
      periodo: d.periodo.slice(0, 10),
      carpeta: d.carpeta,
      nombre: d.nombre_archivo,
      mime: d.mime_type,
      tamano: d.size_bytes,
      subido: d.created_at,
      origen,
      empleado: { id: empleado.id, nombre: nombreVisible(empleado) },
    })
  }

  recibos.sort((a, b) => b.periodo.localeCompare(a.periodo) || a.empleado.nombre.localeCompare(b.empleado.nombre, 'es') || a.nombre.localeCompare(b.nombre, 'es'))
  return { recibos, sinAtribuir }
}
