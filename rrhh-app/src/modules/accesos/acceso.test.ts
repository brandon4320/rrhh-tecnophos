import { describe, expect, it } from 'vitest'
import { destinoAccesos, esSoloAccesos, puedeVerAccesos, shellDeAccesos } from './acceso'
import { RRHH_ROLES, ROLES, LEGAJO_ESCRITURA, COMERCIAL_ROLES, tieneRol } from '@/lib/auth/roles'
import { modulosPara, puedeAccederModulo, MODULOS } from '@/config/modules'
import { puedeVerArcor } from '@/modules/arcor/acceso'

describe('permiso de la planilla (espeja app_ve_accesos)', () => {
  it('solo con ve_accesos, sea cual sea el rol', () => {
    expect(puedeVerAccesos({ rol: 'admin', veAccesos: true })).toBe(true)
    expect(puedeVerAccesos({ rol: 'accesos', veAccesos: true })).toBe(true)
    expect(puedeVerAccesos({ rol: 'admin', veAccesos: false })).toBe(false)
    expect(puedeVerAccesos({ rol: 'usuario', veAccesos: false })).toBe(false)
    expect(puedeVerAccesos(null)).toBe(false)
  })
})

describe('a dónde va quien entra a /accesos', () => {
  it('sin sesión, al login', () => expect(destinoAccesos(null)).toBe('login'))
  it('con permiso, a la pantalla', () => {
    expect(destinoAccesos({ rol: 'admin', veAccesos: true })).toBe('pantalla')
    expect(destinoAccesos({ rol: 'accesos', veAccesos: true })).toBe('pantalla')
  })
  it('RRHH sin permiso vuelve a su inicio', () => {
    expect(destinoAccesos({ rol: 'usuario', veAccesos: false })).toBe('inicio')
    expect(destinoAccesos({ rol: 'admin', veAccesos: false })).toBe('inicio')
  })
  it('rol accesos sin permiso NO va al hub (el hub lo devolvería: vuelta infinita)', () => {
    expect(destinoAccesos({ rol: 'accesos', veAccesos: false })).toBe('sin-permiso')
  })
  it('un comercial sin permiso va al hub', () => {
    expect(destinoAccesos({ rol: 'vendedor', veAccesos: false })).toBe('hub')
  })
})

describe('rol accesos: encerrado en la planilla', () => {
  it('existe y es "solo accesos"', () => {
    expect(ROLES).toContain('accesos')
    expect(esSoloAccesos('accesos')).toBe(true)
    expect(esSoloAccesos('admin')).toBe(false)
    expect(esSoloAccesos(null)).toBe(false)
  })
  it('no es RRHH ni comercial: no pasa ningún guard de rol existente', () => {
    expect(tieneRol('accesos', RRHH_ROLES)).toBe(false)
    expect(tieneRol('accesos', LEGAJO_ESCRITURA)).toBe(false)
    expect(tieneRol('accesos', COMERCIAL_ROLES)).toBe(false)
  })
  it('no tiene ningún módulo (requireModulo lo echa) ni ARCOR', () => {
    expect(modulosPara('accesos')).toEqual([])
    for (const m of MODULOS) expect(puedeAccederModulo('accesos', m.key)).toBe(false)
    expect(puedeVerArcor({ rol: 'accesos', empresaAcceso: null })).toBe(false)
  })
  it('se dibuja con su propio marco; Brandon con el menú de Gestión', () => {
    expect(shellDeAccesos('accesos')).toBe('solo-accesos')
    expect(shellDeAccesos('admin')).toBe('gestion')
    expect(shellDeAccesos('usuario')).toBe('gestion')
  })
})
