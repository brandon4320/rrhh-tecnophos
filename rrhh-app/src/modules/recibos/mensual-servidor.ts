// ============================================================
// Copia los recibos FIRMADOS a Documentación → Mensual (ver mensual.ts).
//
// Es una sincronización, no un "al firmar, copiá": mira los recibos de los
// últimos meses y deja la carpeta como tiene que estar. Así se arregla sola:
//  · un recibo firmado sin copia (falló R2, o se firmó antes de que esto
//    existiera) → se copia;
//  · uno que se volvió a firmar (la firma cambió) → se reemplaza la copia;
//  · uno que dejó de estar firmado (anulado por una corrección, o vuelto a
//    pendiente) → se saca la copia.
//
// Corre con el cliente de servicio después de cada firma (after() en la ruta
// de firmar): quien firma no tiene sesión. El destino sale entero de la base,
// nunca de lo que manda el navegador.
//
// Es una COPIA aparte en R2, no un puntero al firmado: borrar el archivo desde
// la carpeta mensual no puede dejar al legajo sin su recibo firmado.
//
// Nunca lanza: una copia que falla no puede romper una firma que ya salió.
// ============================================================
import type { Admin } from './servidor'
import { deleteFromR2, downloadFromR2, uploadToR2 } from '@/lib/r2/operations'
import { traerTodo } from '@/lib/paginar'
import { normalizarCarpeta, pathDocumento } from '@/modules/documentos/reglas'
import { claveFirmado, destinoMensual } from './mensual'

/** Cuántos meses de liquidaciones mira cada pasada. */
const MESES_VENTANA = 4
/** Tope de copias por pasada: corre después de una firma y no puede tardar. */
const MAX_COPIAS = 15

interface FilaRecibo {
  id: string
  tipo: string
  periodo: string
  estado: string
  firmado_path: string | null
  firmado_at: string | null
  empleados: { nombre: string | null; apellido: string | null; sector: string | null; empresas: { slug: string } }
}

interface FilaCopia {
  id: string
  path: string
  clave_externa: string
}

function desdePeriodo(ahora: Date): string {
  const d = new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth() - MESES_VENTANA, 1))
  return d.toISOString().slice(0, 10)
}

export async function sincronizarFirmadosEnMensual(
  admin: Admin,
  ahora: Date = new Date()
): Promise<{ copiados: number; reemplazados: number; quitados: number; errores: number }> {
  const res = { copiados: 0, reemplazados: 0, quitados: 0, errores: 0 }
  try {
    const [empRes, recRes] = await Promise.all([
      admin.from('empresas').select('id, slug'),
      traerTodo<FilaRecibo>((d, h) =>
        admin
          .from('recibos_sueldo')
          .select('id, tipo, periodo, estado, firmado_path, firmado_at, empleados!inner(nombre, apellido, sector, empresas!inner(slug))')
          .gte('periodo', desdePeriodo(ahora))
          .order('id')
          .range(d, h) as unknown as PromiseLike<{ data: FilaRecibo[] | null; error: { message: string } | null }>
      ),
    ])
    if (empRes.error) throw new Error(empRes.error.message)
    if (recRes.error) throw new Error(recRes.error.message)
    const empresaId = new Map((empRes.data ?? []).map((e) => [e.slug, e.id]))
    const recibos = recRes.data

    // Las copias que ya existen de esos recibos (por clave, de a tandas: el
    // filtro `in` va en la URL).
    const copias = new Map<string, FilaCopia>()
    const claves = recibos.map((r) => claveFirmado(r.id))
    for (let i = 0; i < claves.length; i += 100) {
      const { data, error } = await admin
        .from('documentos_mensuales')
        .select('id, path, clave_externa')
        .in('clave_externa', claves.slice(i, i + 100))
      if (error) throw new Error(error.message)
      for (const c of (data ?? []) as FilaCopia[]) copias.set(c.clave_externa, c)
    }

    let hechas = 0
    for (const r of recibos) {
      const copia = copias.get(claveFirmado(r.id))
      const firmado = r.estado === 'firmado' && r.firmado_path && r.firmado_at

      // Ya no está firmado: la copia sobra (primero la fila, después R2, como
      // en /api/documentos).
      if (!firmado) {
        if (!copia) continue
        const { error } = await admin.from('documentos_mensuales').delete().eq('id', copia.id)
        if (error) { res.errores++; console.error('[mensual] quitar copia:', r.id, error.message); continue }
        await deleteFromR2(copia.path).catch((e) => console.error('[mensual] R2 quitar:', copia.path, e))
        res.quitados++
        continue
      }

      const destino = destinoMensual({
        tipo: r.tipo,
        periodo: r.periodo,
        empleado: {
          nombre: r.empleados.nombre,
          apellido: r.empleados.apellido,
          sector: r.empleados.sector,
          empresaSlug: r.empleados.empresas.slug,
        },
      })
      const idEmpresa = empresaId.get(destino.empresaSlug)
      if (!idEmpresa) { res.errores++; console.error('[mensual] sin empresa destino:', destino.empresaSlug); continue }
      const carpeta = normalizarCarpeta(destino.carpeta)

      // El path sale de la hora de la firma: el mismo recibo firmado da
      // siempre el mismo path (dos pasadas a la vez escriben lo mismo y la
      // segunda choca con el índice único), y una firma nueva da uno distinto.
      const path = pathDocumento(idEmpresa, destino.periodo, carpeta, destino.nombreArchivo, Date.parse(r.firmado_at!))
      if (copia?.path === path) continue
      if (hechas >= MAX_COPIAS) continue
      hechas++

      try {
        const bytes = await downloadFromR2(r.firmado_path!)
        await uploadToR2(path, bytes, 'application/pdf')
        const fila = {
          empresa_id: idEmpresa,
          periodo: destino.periodo,
          carpeta,
          nombre_archivo: destino.nombreArchivo,
          path,
          mime_type: 'application/pdf',
          size_bytes: bytes.byteLength,
          origen: 'automatico',
          clave_externa: claveFirmado(r.id),
        }
        if (copia) {
          const { error } = await admin.from('documentos_mensuales').update(fila).eq('id', copia.id)
          if (error) throw new Error(error.message)
          await deleteFromR2(copia.path).catch((e) => console.error('[mensual] R2 copia vieja:', copia.path, e))
          res.reemplazados++
        } else {
          const { error } = await admin.from('documentos_mensuales').insert(fila)
          // 23505: otra pasada la insertó recién, con el mismo path y los mismos bytes.
          if (error && error.code !== '23505') throw new Error(error.message)
          if (!error) res.copiados++
        }
      } catch (e) {
        res.errores++
        console.error('[mensual] copiar firmado:', r.id, e)
      }
    }
  } catch (e) {
    res.errores++
    console.error('[mensual] sincronizar:', e)
  }
  return res
}

