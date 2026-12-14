import { describe, expect, it } from 'vitest'
import { pathsBloqueados, pathsReservados, puedeSerReservado } from './reservados'

function fake(respuesta: { data: unknown; error: { message: string } | null }) {
  const llamadas: unknown[] = []
  const cliente = {
    rpc: async (_fn: string, args: unknown) => { llamadas.push(args); return respuesta },
  }
  return { cliente: cliente as never, llamadas }
}

describe('puedeSerReservado', () => {
  it('solo recibos/ y documentos/', () => {
    expect(puedeSerReservado('recibos/adc/x.pdf')).toBe(true)
    expect(puedeSerReservado('documentos/abc/x.pdf')).toBe(true)
    expect(puedeSerReservado('adc/certs/x.pdf')).toBe(false)
    expect(puedeSerReservado('flota/abc/2026-12/x.jpg')).toBe(false)
  })
})

describe('pathsReservados', () => {
  it('no consulta si no hay paths de recibos', async () => {
    const { cliente, llamadas } = fake({ data: [], error: null })
    expect((await pathsReservados(cliente, ['adc/x.pdf'])).size).toBe(0)
    expect(llamadas).toHaveLength(0)
  })

  it('devuelve lo que contesta la base (strings u objetos)', async () => {
    const { cliente } = fake({ data: ['recibos/a.pdf', { app_paths_reservados: 'documentos/b.pdf' }], error: null })
    const r = await pathsReservados(cliente, ['recibos/a.pdf', 'documentos/b.pdf', 'recibos/c.pdf'])
    expect([...r].sort()).toEqual(['documentos/b.pdf', 'recibos/a.pdf'])
  })

  it('lanza si la base falla (ante la duda, no se firma)', async () => {
    const { cliente } = fake({ data: null, error: { message: 'caída' } })
    await expect(pathsReservados(cliente, ['recibos/a.pdf'])).rejects.toThrow()
  })
})

describe('pathsBloqueados', () => {
  it('con ve_recibos no bloquea nada ni consulta', async () => {
    const { cliente, llamadas } = fake({ data: ['recibos/a.pdf'], error: null })
    expect((await pathsBloqueados(cliente, true, ['recibos/a.pdf'])).size).toBe(0)
    expect(llamadas).toHaveLength(0)
  })

  it('sin ve_recibos bloquea los reservados', async () => {
    const { cliente } = fake({ data: ['recibos/a.pdf'], error: null })
    expect([...(await pathsBloqueados(cliente, false, ['recibos/a.pdf', 'recibos/b.pdf']))]).toEqual(['recibos/a.pdf'])
  })
})
