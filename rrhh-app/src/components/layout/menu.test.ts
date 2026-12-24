import { describe, expect, it } from 'vitest'
import { armarMenu, type EntradaMenu } from './menu'

const BB = { slug: 'tecnophos-bahia-blanca', nombre: 'Tecnophos Bahía Blanca' }
const ADC = { slug: 'adc', nombre: 'ADC S.R.L.' }

const base: EntradaMenu = {
  pathname: '/dashboard',
  vista: null,
  arcor: false,
  una: null,
  vistas: [BB, ADC],
  paramVistas: null,
  empleados: 10,
  vencidos: 2,
  sesion: { rol: 'usuario', veRecibos: true, vePestcontrol: true },
}

/** Secciones y entradas, sin hrefs: lo que se ve en el menú. */
const forma = (e: EntradaMenu) => armarMenu(e).map((g) => [g.titulo, g.items.map((it) => it.label)])
const hrefs = (e: EntradaMenu) => Object.fromEntries(armarMenu(e).flatMap((g) => g.items.map((it) => [it.key, it.href])))

describe('armarMenu: mismo menú con una o varias empresas', () => {
  it('con varias (todas) tiene todas las secciones', () => {
    expect(forma(base)).toEqual([
      [null, ['Inicio', 'Empleados', 'Vencimientos', 'Firmas']],
      ['Documentación', ['Habilitaciones', 'Mensual', 'Armar carpeta']],
      ['Recursos', ['Flota', 'Palas cargadoras', 'Stock']],
    ])
  })

  it('con una tiene las mismas secciones (Resumen en vez de Inicio)', () => {
    expect(forma({ ...base, una: BB, vistas: [BB] })).toEqual([
      [null, ['Resumen', 'Empleados', 'Vencimientos', 'Firmas']],
      ['Documentación', ['Habilitaciones', 'Mensual', 'Armar carpeta']],
      ['Recursos', ['Flota', 'Palas cargadoras', 'Stock']],
    ])
  })

  it('con varias, lo de cada empresa abre su pantalla con lo que se mira (ahí se elige una)', () => {
    const h = hrefs({ ...base, paramVistas: 'adc,tecnophos-bahia-blanca' })
    expect(h.resumen).toBe('/dashboard?empresa=adc,tecnophos-bahia-blanca')
    expect(h.documentacion).toBe('/habilitaciones?empresa=adc,tecnophos-bahia-blanca')
    expect(h.documentos).toBe('/documentos?empresa=adc,tecnophos-bahia-blanca')
    expect(h.carpeta).toBe('/carpeta?empresa=adc,tecnophos-bahia-blanca')
    expect(h.palas).toBe('/palas?empresa=adc,tecnophos-bahia-blanca')
    expect(h.stock).toBe('/stock?empresa=adc,tecnophos-bahia-blanca')
  })

  it('con todas, sin ?empresa= (nunca una empresa que no se eligió)', () => {
    const h = hrefs(base)
    for (const k of ['resumen', 'empleados', 'vencimientos', 'firmas', 'documentacion', 'documentos', 'carpeta', 'flota', 'palas', 'stock']) {
      expect(h[k]).not.toContain('empresa=')
    }
  })

  it('con una, todo apunta a esa empresa', () => {
    const h = hrefs({ ...base, una: ADC, vistas: [ADC] })
    expect(h.resumen).toBe('/empresa/adc')
    expect(h.documentacion).toBe('/empresa/adc?vista=documentacion')
    expect(h.documentos).toBe('/documentos?empresa=adc')
    expect(h.stock).toBe('/stock?empresa=adc')
    expect(h.palas).toBe('/palas?empresa=adc')
  })
})

describe('armarMenu: permisos', () => {
  it('Firmas para todo RRHH, con o sin ve_recibos (migración 45)', () => {
    const sin = { ...base, sesion: { ...base.sesion, veRecibos: false } }
    expect(armarMenu(sin)[0].items.map((it) => it.key)).toContain('firmas')
    expect(armarMenu({ ...sin, una: BB, vistas: [BB] })[0].items.map((it) => it.key)).toContain('firmas')
  })

  it('Pestcontrol ya no está en el menú, ni con permiso', () => {
    const claves = (e: EntradaMenu) => armarMenu(e).flatMap((g) => g.items.map((it) => it.key))
    expect(claves(base)).not.toContain('pestcontrol')
  })

  it('Agroquímicos solo con depósitos asignados (migración 49), igual con una o varias', () => {
    const claves = (e: EntradaMenu) => armarMenu(e).flatMap((g) => g.items.map((it) => it.key))
    expect(claves(base)).not.toContain('agroquimicos')
    const con = { ...base, sesion: { ...base.sesion, veAgro: true } }
    expect(claves(con)).toContain('agroquimicos')
    expect(claves({ ...con, una: BB, vistas: [BB] })).toContain('agroquimicos')
    expect(hrefs({ ...con, una: BB, vistas: [BB] }).agroquimicos).toBe('/agroquimicos')
  })

  it('Administración solo para admin, igual con una o varias', () => {
    const admin = { ...base, sesion: { ...base.sesion, rol: 'admin', superAdmin: true } }
    expect(armarMenu(admin).at(-1)).toMatchObject({ titulo: 'Administración' })
    expect(armarMenu(admin).at(-1)!.items.map((it) => it.key)).toEqual(['nuevo-empleado', 'usuarios', 'historial'])
    expect(hrefs({ ...admin, una: ADC, vistas: [ADC] })['nuevo-empleado']).toBe('/empleados?empresa=adc&nuevo=1')
    expect(armarMenu(base).map((g) => g.titulo)).not.toContain('Administración')
  })
})

describe('armarMenu: activo', () => {
  it('Resumen y Habilitaciones de una empresa se distinguen por ?vista=', () => {
    const una = { ...base, una: ADC, vistas: [ADC], pathname: '/empresa/adc' }
    const activos = (e: EntradaMenu) => armarMenu(e).flatMap((g) => g.items.filter((it) => it.active).map((it) => it.key))
    expect(activos(una)).toEqual(['resumen'])
    expect(activos({ ...una, vista: 'documentacion' })).toEqual(['documentacion'])
    expect(activos({ ...base, pathname: '/habilitaciones' })).toEqual(['documentacion'])
    expect(activos({ ...base, pathname: '/stock' })).toEqual(['stock'])
  })

  it('ARCOR tiene su propio menú', () => {
    expect(forma({ ...base, arcor: true, pathname: '/arcor' })[0][1]).toEqual(['Resumen', 'Actividad', 'Alertas', 'Contenedores', 'Carga manual'])
  })
})
