import { describe, expect, it } from 'vitest'
import { normalizarCarpeta } from '@/modules/documentos/reglas'
import { claveFirmado, destinoMensual, mesSiguiente, type ReciboParaMensual } from './mensual'

const rec = (emp: Partial<ReciboParaMensual['empleado']> = {}, p: Partial<ReciboParaMensual> = {}): ReciboParaMensual => ({
  tipo: 'mensual',
  periodo: '2026-11-01',
  empleado: { nombre: 'ANA', apellido: 'PEREZ', sector: 'Fumigación', empresaSlug: 'tecnophos-rosario', ...emp },
  ...p,
})

describe('mesSiguiente', () => {
  it('suma un mes', () => expect(mesSiguiente('2026-11-01')).toBe('2026-12-01'))
  it('cruza el año', () => expect(mesSiguiente('2026-12-01')).toBe('2027-01-01'))
})

describe('destinoMensual', () => {
  it('Tecnophos Rosario va a SU Mensual, en Recibos de sueldos, en el mes siguiente', () => {
    expect(destinoMensual(rec())).toEqual({
      empresaSlug: 'tecnophos-rosario',
      periodo: '2026-12-01',
      carpeta: 'Recibos de sueldos',
      nombreArchivo: 'PEREZ ANA 11-26.pdf',
    })
  })

  it('Necochea, a su propio Mensual', () => {
    const d = destinoMensual(rec({ empresaSlug: 'tecnophos-necochea' }))
    expect(d.empresaSlug).toBe('tecnophos-necochea')
    expect(d.carpeta).toBe('Recibos de sueldos')
  })

  it('Bahía Blanca, a su Mensual en la subcarpeta Bahía Blanca', () => {
    const d = destinoMensual(rec({ empresaSlug: 'tecnophos-bb' }))
    expect(d.empresaSlug).toBe('tecnophos-bb')
    expect(d.carpeta).toBe('Recibos de sueldos/Bahía Blanca')
  })

  it('administración de Bahía Blanca, a Oficina (con o sin acento)', () => {
    expect(destinoMensual(rec({ empresaSlug: 'tecnophos-bb', sector: 'Administración' })).carpeta)
      .toBe('Recibos de sueldos/Bahía Blanca/Oficina')
    expect(destinoMensual(rec({ empresaSlug: 'tecnophos-bb', sector: 'Administracion' })).carpeta)
      .toBe('Recibos de sueldos/Bahía Blanca/Oficina')
  })

  it('el resto de Bahía Blanca, a la sede', () => {
    expect(destinoMensual(rec({ empresaSlug: 'tecnophos-bb', sector: 'Supervisor' })).carpeta)
      .toBe('Recibos de sueldos/Bahía Blanca')
  })

  it('administración de Rosario NO va a Oficina: esa carpeta es solo de Bahía Blanca', () => {
    expect(destinoMensual(rec({ sector: 'Administración' })).carpeta).toBe('Recibos de sueldos')
  })

  it('ADC queda en su empresa, en la carpeta del sector', () => {
    const d = destinoMensual(rec({ empresaSlug: 'adc', sector: 'Limpieza Sacde' }))
    expect(d.empresaSlug).toBe('adc')
    expect(d.carpeta).toBe('Recibos de sueldos/Limpieza')
    expect(destinoMensual(rec({ empresaSlug: 'adc', sector: 'Sal' })).carpeta).toBe('Recibos de sueldos/Sal')
    expect(destinoMensual(rec({ empresaSlug: 'adc', sector: 'Administracion' })).carpeta).toBe('Recibos de sueldos/Oficina')
  })

  it('un sector sin carpeta en la oficina va a la raíz de Recibos de sueldos', () => {
    expect(destinoMensual(rec({ empresaSlug: 'adc', sector: 'Supervisor' })).carpeta).toBe('Recibos de sueldos')
    expect(destinoMensual(rec({ empresaSlug: 'serviwhite', sector: null })).carpeta).toBe('Recibos de sueldos')
  })

  it('aguinaldo y liquidación final, en su subcarpeta', () => {
    expect(destinoMensual(rec({}, { tipo: 'sac' })).carpeta).toBe('Recibos de sueldos/Aguinaldo')
    expect(destinoMensual(rec({ empresaSlug: 'tecnophos-bb', sector: 'Administración' }, { tipo: 'liquidacion_final' })).carpeta)
      .toBe('Recibos de sueldos/Bahía Blanca/Oficina/Liquidación final')
  })

  it('la ruta más larga entra entera en los niveles que se guardan', () => {
    const c = destinoMensual(rec({ empresaSlug: 'tecnophos-bb', sector: 'Administración' }, { tipo: 'sac' })).carpeta
    expect(normalizarCarpeta(c)).toBe(c)
  })

  it('diciembre va a enero del año siguiente; el nombre lleva el mes liquidado', () => {
    const d = destinoMensual(rec({}, { periodo: '2026-12-01' }))
    expect(d.periodo).toBe('2027-01-01')
    expect(d.nombreArchivo).toBe('PEREZ ANA 12-26.pdf')
  })

  it('espacios de más y nombre vacío', () => {
    expect(destinoMensual(rec({ apellido: ' DE  LA  PAZ ', nombre: 'JUAN' })).nombreArchivo).toBe('DE LA PAZ JUAN 11-26.pdf')
    expect(destinoMensual(rec({ apellido: null, nombre: '' })).nombreArchivo).toBe('Recibo 11-26.pdf')
  })
})

describe('claveFirmado', () => {
  it('una por recibo', () => expect(claveFirmado('abc')).toBe('recibo-firmado:abc'))
})
