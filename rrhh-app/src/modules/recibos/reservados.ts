// ============================================================
// Recibos RESERVADOS (migración 45): los de administrativos, supervisores y
// sistemas (`empleados.recibo_reservado`). Todo RRHH los ve listados, los carga
// y les manda el aviso; el PDF solo lo abre quien tiene `perfiles.ve_recibos`
// (Brandon y Mariano).
//
// El PDF vive en R2 y se abre únicamente con una URL que firma el servidor, así
// que el candado real es este: toda ruta que firma un archivo de `recibos/` o
// `documentos/` pregunta acá antes. La respuesta sale de la base
// (`app_paths_reservados`, SECURITY DEFINER): mira TODAS las filas que apuntan
// a ese archivo, no solo las que la persona ve, así una fila propia apuntando
// al archivo de otro no lo abre.
// ============================================================
import type { SupabaseClient } from '@supabase/supabase-js'

export const SIN_PERMISO_RESERVADO = 'Este recibo es reservado: solo lo pueden abrir Brandon y Mariano.'

/** Solo estos prefijos pueden ser de un recibo (los CHECK de la migración 45 lo imponen). */
export function puedeSerReservado(path: string): boolean {
  return path.startsWith('recibos/') || path.startsWith('documentos/')
}

/**
 * Cuáles de estos paths son de recibos reservados. LANZA si la base no
 * contesta: quien llama tiene que cortar (no firmar) ante la duda.
 */
export async function pathsReservados(supabase: SupabaseClient, paths: string[]): Promise<Set<string>> {
  const candidatos = [...new Set(paths.filter(puedeSerReservado))]
  const out = new Set<string>()
  for (let i = 0; i < candidatos.length; i += 200) {
    const { data, error } = await supabase.rpc('app_paths_reservados', { p_paths: candidatos.slice(i, i + 200) })
    if (error) throw new Error(`app_paths_reservados: ${error.message}`)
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
