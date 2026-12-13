// ============================================================
// Acceso a `accesos_personas` (migración 43). No está en types/database.ts (mismo criterio que
// pest_* y arcor_*): el cliente se castea y los tipos viven acá. Se castea el cliente que se
// recibe, así la RLS sigue siendo la de la sesión (app_ve_accesos()).
// ============================================================
import { normalizarMarcado, type Marcado } from './reglas'

export interface PersonaAccesos {
  id: string
  slug: string
  nombre: string
  login: string
  /** Nota: usuarios con los que entra hoy y se cierran al pasar a la intranet. Solo texto. */
  usuarios_hoy: string
  orden: number
  activo: boolean
  marcado: Marcado
  version: number
  updated_at: string
  actualizado_por_nombre: string | null
}

export const COLUMNAS_PERSONA = 'id, slug, nombre, login, usuarios_hoy, orden, activo, marcado, version, updated_at, actualizado_por_nombre'

/* eslint-disable @typescript-eslint/no-explicit-any */
export function adb(cliente: unknown): any {
  return cliente
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** Una fila de la base, con el marcado validado contra el catálogo. */
export function aPersona(fila: Record<string, unknown>): PersonaAccesos {
  return {
    id: String(fila.id),
    slug: String(fila.slug),
    nombre: String(fila.nombre ?? ''),
    login: String(fila.login ?? ''),
    usuarios_hoy: String(fila.usuarios_hoy ?? ''),
    orden: Number(fila.orden ?? 0),
    activo: fila.activo !== false,
    marcado: normalizarMarcado(fila.marcado),
    version: Number(fila.version ?? 1),
    updated_at: String(fila.updated_at ?? ''),
    actualizado_por_nombre: (fila.actualizado_por_nombre as string | null) ?? null,
  }
}
