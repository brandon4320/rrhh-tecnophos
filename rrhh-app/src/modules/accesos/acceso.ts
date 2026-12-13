// ============================================================
// Quién entra a la planilla de accesos (/accesos). Único punto de verdad en la UI y en las
// acciones del server; espeja la RLS de `accesos_personas` (app_ve_accesos(), migración 43).
// Si cambia acá, cambia la migración — y al revés.
//
// Dos clases de usuario la usan:
//  · alguien de Gestión de Recursos (admin/usuario) con `perfiles.ve_accesos` — hoy Brandon —,
//    que la ve dentro del menú de siempre (Administración → Accesos);
//  · un usuario con rol `accesos` (Agus Alvarez), que no es RRHH: la RLS no le da nada más y
//    la app lo encierra en esta pantalla (hub → /accesos, menú propio con solo Accesos).
// ============================================================
import { tieneRol, RRHH_ROLES, type Rol } from '@/lib/auth/roles'

type SesionMinima = { rol: Rol; veAccesos: boolean } | null

/** ¿Puede leer y marcar la planilla? (la RLS pide lo mismo: ve_accesos). */
export function puedeVerAccesos(s: SesionMinima): boolean {
  return !!s && s.veAccesos
}

/** Usuario cuyo único lugar en la app es la planilla. */
export function esSoloAccesos(rol: Rol | null | undefined): boolean {
  return rol === 'accesos'
}

/**
 * Qué hace /accesos con quien llega:
 *  · 'login'       sin sesión;
 *  · 'pantalla'    tiene el permiso;
 *  · 'inicio'      es de Gestión de Recursos pero sin el permiso → a su inicio de siempre;
 *  · 'sin-permiso' rol `accesos` sin el permiso → se le explica ahí mismo (mandarlo al hub lo
 *                  devolvería a /accesos: vuelta infinita).
 *  · 'hub'         cualquier otro rol (comercial…) → al hub, que lo manda a su módulo.
 */
export function destinoAccesos(s: SesionMinima): 'login' | 'pantalla' | 'inicio' | 'sin-permiso' | 'hub' {
  if (!s) return 'login'
  if (s.veAccesos) return 'pantalla'
  if (esSoloAccesos(s.rol)) return 'sin-permiso'
  if (tieneRol(s.rol, RRHH_ROLES)) return 'inicio'
  return 'hub'
}

/** Con qué menú se dibuja /accesos: el de Gestión de Recursos o el propio de la planilla. */
export function shellDeAccesos(rol: Rol): 'gestion' | 'solo-accesos' {
  return tieneRol(rol, RRHH_ROLES) ? 'gestion' : 'solo-accesos'
}
