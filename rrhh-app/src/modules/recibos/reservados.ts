// ============================================================
// Quién ABRE cada recibo de sueldo (migraciones 45 a 47). Todo RRHH ve la lista,
// carga recibos, usa Firmas y manda avisos; abrir el PDF es otra cosa:
//   · perfiles.ve_recibos (Brandon y Mariano): abren todo.
//   · perfiles.recibos_empresas: las empresas cuyos recibos abre esa persona
//     (Aylen: todas menos Rosario; Soledad: Rosario). Vacío = ninguno.
//   · Los de empleados.recibo_reservado (Administración y Sistemas): solo ve_recibos.
//
// El PDF vive en R2 y se abre únicamente con una URL que firma el servidor, así
// que el candado real es no firmar: /api/archivo, /api/carpeta y
// /api/carpeta/archivo preguntan acá. La regla vive en la base
// (app_paths_bloqueados, SECURITY DEFINER, mira la sesión): la UI solo la espeja.
// ============================================================
import type { SupabaseClient } from '@supabase/supabase-js'

export const SIN_PERMISO_RESERVADO = 'No tenés permiso para abrir este recibo.'

/** Solo estos prefijos pueden ser de un recibo (los CHECK de la migración 45 lo imponen). */
export function puedeSerReservado(path: string): boolean {
  return path.startsWith('recibos/') || path.startsWith('documentos/')
}

/**
 * Cuáles de estos paths NO puede abrir la persona de la sesión (la base lo
 * decide con auth.uid(): ve_recibos, recibos_empresas y la reserva). LANZA si la
 * base no contesta: quien llama tiene que cortar (no firmar) ante la duda.
 */
export async function pathsReservados(supabase: SupabaseClient, paths: string[]): Promise<Set<string>> {
  const candidatos = [...new Set(paths.filter(puedeSerReservado))]
  const out = new Set<string>()
  for (let i = 0; i < candidatos.length; i += 200) {
    const { data, error } = await supabase.rpc('app_paths_bloqueados', { p_paths: candidatos.slice(i, i + 200) })
    if (error) throw new Error(`app_paths_bloqueados: ${error.message}`)
    for (const fila of (data ?? []) as unknown[]) {
      // `returns setof text` llega como lista de strings.
      if (typeof fila === 'string') out.add(fila)
      else if (fila && typeof fila === 'object') {
        const v = Object.values(fila as Record<string, unknown>)[0]
        if (typeof v === 'string') out.add(v)
      }
    }
  }
  return out
}

/**
 * Los paths que esta persona NO puede abrir. Quien tiene `ve_recibos` abre
 * todo (no se consulta nada).
 */
export async function pathsBloqueados(supabase: SupabaseClient, veRecibos: boolean, paths: string[]): Promise<Set<string>> {
  if (veRecibos) return new Set()
  return pathsReservados(supabase, paths)
}
