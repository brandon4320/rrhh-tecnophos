import { describe, expect, it } from 'vitest'
import { atribuirPorNombre, esCarpetaRecibos, palabrasOcultas, recortePrfv, type DocMensualPrfv, type EmpleadoPrfv } from './prfv'

// Nombres inventados: este repo es público.
const emp = (id: string, apellido: string, nombre: string, oculto = false): EmpleadoPrfv => ({ id, apellido, nombre, oculto })
const PEREZ_ANA = emp('e1', 'Pérez', 'Ana')
const PEREZ_JUAN = emp('e2', 'Perez', 'Juan Carlos')
const DE_LA_TORRE = emp('e3', 'De la Torre', 'Martín')
const GOMEZ_OCULTO = emp('e4', 'Gómez Ruiz', 'Lucía', true)
const SOSA_OCULTO = emp('e5', 'Sosa', 'Pedro', true)
const OTRA_EMPRESA = emp('e9', 'Ibarra', 'Rosa')
const TODOS = [PEREZ_ANA, PEREZ_JUAN, DE_LA_TORRE, GOMEZ_OCULTO, SOSA_OCULTO, OTRA_EMPRESA]
const SW = new Set(['e1', 'e2', 'e3', 'e4', 'e5'])

let n = 0
const doc = (nombre_archivo: string, extra: Partial<DocMensualPrfv> = {}): DocMensualPrfv => ({
  id: `d${++n}`,
  carpeta: 'Recibos de sueldos',
  periodo: '2026-12-01',
  nombre_archivo,
  clave_externa: null,
  mime_type: 'application/pdf',
  size_bytes: 1000,
  created_at: '2026-12-05T12:00:00Z',
  ...extra,
})

describe('recibos para PRFV: a quién es cada archivo cargado a mano', () => {
  it('apellido único alcanza; si se repite, desempata el nombre', () => {
    const sw = TODOS.filter((e) => SW.has(e.id))
    expect(atribuirPorNombre('Recibo de Sueldo De la Torre.pdf', sw)?.id).toBe('e3')
    expect(atribuirPorNombre('PEREZ ANA 10-26.pdf', sw)?.id).toBe('e1')
    expect(atribuirPorNombre('Perez Juan 10-26.pdf', sw)?.id).toBe('e2')
    expect(atribuirPorNombre('Recibo Perez.pdf', sw)).toBeNull()
  })

  it('un lote o un nombre que no dice de quién es no se atribuye', () => {
    const sw = TODOS.filter((e) => SW.has(e.id))
    expect(atribuirPorNombre('Recibos octubre.pdf', sw)).toBeNull()
    expect(atribuirPorNombre('Perez Ana - De la Torre Martin.pdf', sw)).toBeNull()
    // Apellido compuesto: hacen falta TODAS sus palabras.
    expect(atribuirPorNombre('Torre 10-26.pdf', sw)).toBeNull()
  })

  it('palabras ocultas: las del apellido de los marcados, sin las cortas', () => {
    expect([...palabrasOcultas([...TODOS, emp('e6', 'De Sa', 'X', true)])].sort()).toEqual(['gomez', 'ruiz', 'sosa'])
  })

  it('solo la carpeta de recibos (y sus subcarpetas)', () => {
    expect(esCarpetaRecibos('Recibos de sueldos')).toBe(true)
    expect(esCarpetaRecibos('Recibos de sueldos/Limpieza')).toBe(true)
    expect(esCarpetaRecibos('recibos')).toBe(true)
    expect(esCarpetaRecibos('F931')).toBe(false)
    expect(esCarpetaRecibos('')).toBe(false)
    expect(esCarpetaRecibos('Varios/Recibos de sueldos')).toBe(false)
  })
})

describe('recibos para PRFV: el recorte', () => {
  const recibos = new Map([['r1', 'e1'], ['r4', 'e4'], ['r9', 'e9']])

  it('los marcados no salen por ningún camino', () => {
    const docs = [
      doc('Gomez Ruiz Lucia 11-26.pdf', { clave_externa: 'recibo-firmado:r4' }),
      doc('Gomez Lucia 10-26.pdf'), // sin el segundo apellido
      doc('Sosa Pedro 10-26.pdf'),
      doc('Recibo de Sueldo Sosa.pdf'),
      // Copia automática de un marcado con un nombre de archivo que no lo delata.
      doc('archivo.pdf', { clave_externa: 'recibo-firmado:r4' }),
      // Un archivo con el apellido de un marcado se tapa aunque nombre a otro.
      doc('Perez Ana y Sosa 10-26.pdf'),
    ]
    const r = recortePrfv(docs, TODOS, SW, recibos)
    expect(r.recibos).toEqual([])
    expect(r.sinAtribuir).toBe(0)
  })

  it('sale lo atribuible a una persona de Serviwhite; lo demás se cuenta pero no sale', () => {
    const docs = [
      doc('Perez Ana 11-26.pdf', { clave_externa: 'recibo-firmado:r1' }),
      doc('Recibo de Sueldo De la Torre.pdf', { carpeta: 'Recibos de sueldos/Limpieza', periodo: '2026-10-01' }),
      doc('Recibos octubre.pdf'),
      doc('Ibarra Rosa 10-26.pdf'), // de otra empresa
      doc('x.pdf', { clave_externa: 'recibo-firmado:r9' }), // recibo de otra empresa
      doc('y.pdf', { clave_externa: 'recibo-firmado:no-existe' }),
      doc('Perez Ana 10-26.pdf', { carpeta: 'F931' }), // otra carpeta: ni se cuenta
    ]
    const r = recortePrfv(docs, TODOS, SW, recibos)
    expect(r.recibos.map((x) => [x.nombre, x.empleado.id, x.origen])).toEqual([
      ['Perez Ana 11-26.pdf', 'e1', 'firmado'],
      ['Recibo de Sueldo De la Torre.pdf', 'e3', 'manual'],
    ])
    expect(r.recibos[0].empleado.nombre).toBe('Pérez Ana')
    expect(r.sinAtribuir).toBe(4)
  })
})
