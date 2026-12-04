// ============================================================
// Dónde va la copia de un recibo FIRMADO dentro de Documentación → Mensual.
// Puro, sin I/O, con tests.
//
// Decisión de Agus (04/12/2026): el firmado se guarda igual que lo venía
// cargando la oficina a mano, así la carpeta del mes no cambia de forma:
//
//  · Todo Tecnophos va al Mensual de Tecnophos Bahía Blanca, en
//    "Recibos de sueldos/<Sede>" (Bahía Blanca, Rosario, Necochea). Los
//    administrativos de Bahía Blanca, en "Bahía Blanca/Oficina".
//  · Las demás empresas (ADC, Serviwhite), en su propio Mensual, con la
//    subcarpeta del sector cuando la oficina ya tiene una (Limpieza, Sal,
//    Palas, Fumigación, Oficina).
//  · El recibo de un mes va en la carpeta del MES SIGUIENTE: el sueldo de
//    noviembre se paga y se firma en diciembre (así estaban los de octubre).
//  · Nombre "APELLIDO NOMBRE MM-AA.pdf", con el mes de la liquidación, como
//    los que se suben a mano.
// ============================================================
import { CARPETA_RECIBOS, SEP_CARPETA } from '@/modules/documentos/reglas'

/** Prefijo de `documentos_mensuales.clave_externa` de estas copias. */
export const CLAVE_FIRMADO = 'recibo-firmado:'

export const claveFirmado = (reciboId: string) => `${CLAVE_FIRMADO}${reciboId}`

/** Donde viven los recibos de todo Tecnophos. */
export const EMPRESA_RECIBOS_TECNOPHOS = 'tecnophos-bb'

const SEDES_TECNOPHOS: Record<string, string> = {
  'tecnophos-bb': 'Bahía Blanca',
  'tecnophos-rosario': 'Rosario',
  'tecnophos-necochea': 'Necochea',
}

/** Sector de Gestión → subcarpeta que la oficina ya usa (fuera de Tecnophos). */
const SUBCARPETA_SECTOR: [RegExp, string][] = [
  [/^administr/, 'Oficina'],
  [/^limpieza/, 'Limpieza'],
  [/^sal$/, 'Sal'],
  [/^palas?$/, 'Palas'],
  [/^fumigaci/, 'Fumigación'],
]

const SUBCARPETA_TIPO: Record<string, string> = {
  sac: 'Aguinaldo',
  liquidacion_final: 'Liquidación final',
}

const normal = (s: string | null | undefined) =>
  (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()

export interface ReciboParaMensual {
  tipo: string
  /** Primer día del mes liquidado: '2026-11-01'. */
  periodo: string
  empleado: { nombre: string | null; apellido: string | null; sector: string | null; empresaSlug: string }
}

export interface DestinoMensual {
  empresaSlug: string
  /** Primer día del mes de la carpeta: '2026-12-01'. */
  periodo: string
  carpeta: string
  nombreArchivo: string
}

/** '2026-11-01' → '2026-12-01'; '2026-12-01' → '2027-01-01'. */
export function mesSiguiente(periodo: string): string {
  const [a, m] = periodo.slice(0, 7).split('-').map(Number)
  return m === 12 ? `${a + 1}-01-01` : `${a}-${String(m + 1).padStart(2, '0')}-01`
}

export function destinoMensual(r: ReciboParaMensual): DestinoMensual {
  const slug = r.empleado.empresaSlug
  const sector = normal(r.empleado.sector)
  const tramos: string[] = [CARPETA_RECIBOS]
  let empresaSlug = slug

  const sede = SEDES_TECNOPHOS[slug]
  if (sede) {
    empresaSlug = EMPRESA_RECIBOS_TECNOPHOS
    tramos.push(sede)
    if (slug === 'tecnophos-bb' && sector.startsWith('administr')) tramos.push('Oficina')
  } else {
    const sub = SUBCARPETA_SECTOR.find(([re]) => re.test(sector))
    if (sub) tramos.push(sub[1])
  }

  const porTipo = SUBCARPETA_TIPO[r.tipo]
  if (porTipo) tramos.push(porTipo)

  const [a, m] = r.periodo.slice(0, 7).split('-')
  const persona = [r.empleado.apellido, r.empleado.nombre]
    .map((s) => (s ?? '').trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')

  return {
    empresaSlug,
    periodo: mesSiguiente(r.periodo),
    carpeta: tramos.join(SEP_CARPETA),
    nombreArchivo: `${persona || 'Recibo'} ${m}-${a.slice(2)}.pdf`,
  }
}
