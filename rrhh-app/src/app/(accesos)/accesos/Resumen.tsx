'use client'

// "Ver resumen": una fila por persona y una columna por sistema (cuántas funciones ve y edita,
// sedes/empresas y si ve recibos). Diálogo nativo: Esc cierra y el foco queda adentro.
import { useEffect, useRef } from 'react'
import { X } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { ROLES_PLANILLA, SISTEMAS } from '@/modules/accesos/catalogo'
import { resumenSistema } from '@/modules/accesos/reglas'
import type { PersonaAccesos } from '@/modules/accesos/db'

export function Resumen({ personas, onCerrar }: { personas: PersonaAccesos[]; onCerrar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])

  return (
    <dialog
      ref={ref}
      onClose={onCerrar}
      onClick={(e) => { if (e.target === ref.current) onCerrar() }}
      aria-labelledby="resumen-accesos"
      className="m-auto w-[min(1100px,calc(100vw-16px))] max-w-none overflow-hidden rounded-2xl border border-border bg-card p-0 text-foreground shadow-flotante backdrop:bg-[rgb(10_9_15/0.35)] md:w-[min(1100px,calc(100vw-32px))]"
    >
      <div className="flex items-center gap-2.5 border-b border-border px-4 py-3 md:px-5">
        <h3 id="resumen-accesos" className="text-base font-medium">Resumen de accesos</h3>
        <Button variant="outline" size="sm" className="ml-auto h-9 md:h-8" onClick={onCerrar}>
          <X size={14} aria-hidden />
          Cerrar
        </Button>
      </div>
      <div className="max-h-[78dvh] overflow-auto">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr>
              <th className="sticky top-0 left-0 z-20 min-w-[170px] border-b border-border bg-muted px-3 py-2 text-left text-xs font-medium text-muted-foreground">Persona</th>
              <th className="sticky top-0 z-10 border-b border-border bg-muted px-3 py-2 text-left text-xs font-medium text-muted-foreground">Rol</th>
              {SISTEMAS.map((s) => (
                <th key={s.id} className="sticky top-0 z-10 min-w-[140px] border-b border-border bg-muted px-3 py-2 text-left text-xs font-medium text-muted-foreground">{s.nombre}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {personas.map((p) => (
              <tr key={p.id} className="align-top">
                <td className="sticky left-0 z-[1] border-b border-divisor bg-card px-3 py-2.5">
                  <b className="font-medium">{p.nombre}</b>
                  {p.login && <small className="mt-0.5 block font-mono text-xs break-all text-muted-foreground">{p.login}</small>}
                </td>
                <td className="border-b border-divisor px-3 py-2.5 whitespace-nowrap">
                  {ROLES_PLANILLA[p.marcado.rol].nombre}
                  {p.marcado.rol === 'supervisor' && p.marcado.soloVer && <small className="mt-0.5 block text-xs text-muted-foreground">Solo mirar</small>}
                </td>
                {SISTEMAS.map((s) => {
                  const r = resumenSistema(p.marcado, s)
                  if (!r.on) return <td key={s.id} className="border-b border-divisor px-3 py-2.5 text-muted-foreground/60">—</td>
                  return (
                    <td key={s.id} className="border-b border-divisor px-3 py-2.5">
                      {r.ve} de {r.total} funciones{r.edita ? ` · edita ${r.edita}` : ''}
                      {r.alcance && <small className="mt-0.5 block text-xs text-muted-foreground">{r.alcance}</small>}
                      {r.recibos && <small className="mt-0.5 block text-xs text-danger-text">Ve recibos</small>}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </dialog>
  )
}
