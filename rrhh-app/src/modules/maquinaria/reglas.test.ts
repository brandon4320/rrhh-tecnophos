import { describe, it, expect } from 'vitest'
import {
  CATEGORIAS_MAQUINARIA, detalleMaquina, esMaquina, fmtHorometro, hrefEquipo, nombreMaquina, ordenarMaquinas, tipoMaquina,
  validarAnio, validarHorometro,
} from './reglas'

describe('esMaquina', () => {
  it('reconoce cada tipo aunque venga con espacios o distinta caja', () => {
    for (const c of CATEGORIAS_MAQUINARIA) expect(esMaquina(c)).toBe(true)
    expect(esMaquina('  palas cargadoras ')).toBe(true)
    expect(tipoMaquina('BARREDORAS')?.nombre).toBe('Barredora')
  })
  it('las palas ya cargadas siguen siendo maquinaria (el valor guardado no cambia)', () => {
    expect(tipoMaquina('Palas cargadoras')?.nombre).toBe('Pala cargadora')
  })
  it('no confunde con las otras categorías de equipos', () => {
    for (const c of ['Matafuegos', 'Equipos de medición', 'Herramientas', '', null, undefined]) expect(esMaquina(c)).toBe(false)
  })
})

describe('hrefEquipo', () => {
  it('la maquinaria va a su pantalla y el resto a Habilitaciones', () => {
    expect(hrefEquipo('serviwhite', 'x1', 'Barredoras')).toBe('/palas?empresa=serviwhite&pala=x1')
    expect(hrefEquipo('adc', 'x2', 'Palas cargadoras')).toBe('/palas?empresa=adc&pala=x2')
    expect(hrefEquipo('adc', 'x3', 'Matafuegos')).toBe('/empresa/adc?vista=documentacion&equipo=x3')
  })
})

describe('nombreMaquina', () => {
  it('antepone el tipo solo si el nombre no lo dice', () => {
    expect(nombreMaquina('N°3', 'Palas cargadoras')).toBe('Pala N°3')
    expect(nombreMaquina('Pala N°3', 'Palas cargadoras')).toBe('Pala N°3')
    expect(nombreMaquina('Tennant', 'Barredoras')).toBe('Barredora Tennant')
    expect(nombreMaquina('barredora 1', 'Barredoras')).toBe('barredora 1')
  })
  it('un autoelevador cargado como pala no pasa a llamarse "Pala Autoelevador"', () => {
    expect(nombreMaquina('Autoelevador', 'Palas cargadoras')).toBe('Autoelevador')
  })
  it('"Otras máquinas" y lo que no es maquinaria quedan como están', () => {
    expect(nombreMaquina('Hidrolavadora', 'Otras máquinas')).toBe('Hidrolavadora')
    expect(nombreMaquina('Matafuego 5 kg', 'Matafuegos')).toBe('Matafuego 5 kg')
  })
})

describe('detalleMaquina', () => {
  it('arma marca, modelo y año en una línea', () => {
    expect(detalleMaquina({ nombre: 'Pala 1', marca: 'Caterpillar', modelo: '950H', anio: 2015 }))
      .toBe('Caterpillar 950H 2015')
  })
  it('saltea lo que falta y devuelve vacío si no hay nada', () => {
    expect(detalleMaquina({ nombre: 'Pala 1', marca: 'Caterpillar', modelo: null, anio: 2015 })).toBe('Caterpillar 2015')
    expect(detalleMaquina({ nombre: 'Pala 1' })).toBe('')
  })
})

describe('fmtHorometro', () => {
  it('pone separador de miles y la unidad', () => {
    expect(fmtHorometro(1234)).toBe('1.234 h')
    expect(fmtHorometro(980)).toBe('980 h')
    expect(fmtHorometro(1234.5)).toBe('1.234,5 h')
  })
  it('sin dato devuelve vacío, NO "0 h"', () => {
    // "0 h" dice "máquina sin uso"; vacío dice "nadie lo cargó". No es lo mismo.
    expect(fmtHorometro(null)).toBe('')
    expect(fmtHorometro(undefined)).toBe('')
    expect(fmtHorometro(Number.NaN)).toBe('')
    expect(fmtHorometro(0)).toBe('0 h')
  })
})

describe('validarHorometro', () => {
  it('acepta vacío (no se toca) y un número que avanza', () => {
    expect(validarHorometro('', 1000)).toBeNull()
    expect(validarHorometro('1200', 1000)).toBeNull()
    expect(validarHorometro('1200,5', 1000)).toBeNull() // coma decimal de acá
    expect(validarHorometro('500', null)).toBeNull()
  })
  it('rechaza lo que no es número, lo negativo y el dedazo grande', () => {
    expect(validarHorometro('mil', null)).toMatch(/número/)
    expect(validarHorometro('-5', null)).toMatch(/negativo/)
    expect(validarHorometro('999999', null)).toMatch(/dedazo/)
  })
  it('no deja bajar el horómetro salvo que se pida expresamente', () => {
    expect(validarHorometro('900', 1000)).toMatch(/no puede bajar/)
    expect(validarHorometro('900', 1000)).toContain('1.000 h')
    expect(validarHorometro('900', 1000, true)).toBeNull()
  })
})

describe('validarAnio', () => {
  it('acepta vacío y años verosímiles', () => {
    expect(validarAnio('')).toBeNull()
    expect(validarAnio('2015')).toBeNull()
  })
  it('rechaza el dedazo y los decimales', () => {
    expect(validarAnio('20226')).toMatch(/entre 1950 y 2100/)
    expect(validarAnio('1900')).toMatch(/entre 1950 y 2100/)
    expect(validarAnio('2015,5')).toMatch(/entero/)
  })
})

describe('ordenarMaquinas', () => {
  it('ordena por nombre con los números en orden humano', () => {
    const palas = [{ nombre: 'Pala 10' }, { nombre: 'Pala 2' }, { nombre: 'Cargadora A' }]
    expect(ordenarMaquinas(palas).map((p) => p.nombre)).toEqual(['Cargadora A', 'Pala 2', 'Pala 10'])
  })
  it('no toca el arreglo original', () => {
    const palas = [{ nombre: 'B' }, { nombre: 'A' }]
    ordenarMaquinas(palas)
    expect(palas.map((p) => p.nombre)).toEqual(['B', 'A'])
  })
})
