'use client'

// Piezas chicas de la planilla de accesos: casilla, interruptor, chip y avatar con el rol.
import { Check } from '@phosphor-icons/react'
import { cn } from '@/lib/utils'
import type { RolPlanilla } from '@/modules/accesos/catalogo'

/** Casilla de 18 px con un área de toque de 40 px (la de la maqueta / el menú). */
export function Casilla({
  marcada,
  deshabilitada,
  etiqueta,
  onCambio,
}: {
  marcada: boolean
  deshabilitada?: boolean
  etiqueta: string
  onCambio: (v: boolean) => void
}) {
  return (
    <label className={cn('relative grid size-10 place-items-center', deshabilitada ? 'cursor-not-allowed' : 'cursor-pointer')}>
      {/* La casilla real es invisible (globals.css pinta el fondo de todo input): se ve el cuadro de al lado. */}
      <input
        type="checkbox"
        checked={marcada}
        disabled={deshabilitada}
        aria-label={etiqueta}
        onChange={(e) => onCambio(e.target.checked)}
        className="peer absolute inset-0 m-0 cursor-[inherit] opacity-0"
      />
      <span
        aria-hidden
        className="grid size-[18px] place-items-center rounded-[5px] border-[1.5px] border-border-strong bg-card text-primary-foreground transition-colors duration-100 peer-checked:border-primary peer-checked:bg-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring peer-disabled:opacity-45 [&>svg]:invisible peer-checked:[&>svg]:visible"
      >
        <Check size={11} weight="bold" />
      </span>
    </label>
  )
}

/** Interruptor "entra a este sistema". */
export function Interruptor({
  prendido,
  deshabilitado,
  etiqueta,
  onCambio,
}: {
  prendido: boolean
  deshabilitado?: boolean
  etiqueta: string
  onCambio: () => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={prendido}
      aria-label={etiqueta}
      disabled={deshabilitado}
      onClick={onCambio}
      className={cn(
        'relative h-[22px] w-[38px] shrink-0 cursor-pointer rounded-full transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50',
        'before:absolute before:-inset-2.5 before:content-[""]',
        prendido ? 'bg-primary' : 'bg-border-strong'
      )}
    >
      <span
        aria-hidden
        className={cn(
          'absolute top-[3px] left-[3px] size-4 rounded-full bg-white shadow-[0_1px_2px_rgb(0_0_0/0.2)] transition-transform duration-200 ease-[cubic-bezier(.23,1,.32,1)]',
          prendido && 'translate-x-4'
        )}
      />
    </button>
  )
}

/** Sede o empresa tildable. */
export function Chip({
  marcado,
  deshabilitado,
  texto,
  onCambio,
}: {
  marcado: boolean
  deshabilitado?: boolean
  texto: string
  onCambio: (v: boolean) => void
}) {
  return (
    <label
      className={cn(
        'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors select-none has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring',
        marcado ? 'border-transparent bg-accent text-accent-foreground' : 'border-border bg-card text-texto-2 hover:bg-hover',
        deshabilitado ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
      )}
    >
      <input type="checkbox" className="sr-only" checked={marcado} disabled={deshabilitado} onChange={(e) => onCambio(e.target.checked)} />
      {marcado && <span aria-hidden className="size-1.5 rounded-full bg-current" />}
      {texto}
    </label>
  )
}

/** Iniciales en círculo; el color dice el rol (con el nombre del rol siempre al lado). */
export function Avatar({ nombre, rol, grande }: { nombre: string; rol: RolPlanilla; grande?: boolean }) {
  const ini = nombre.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?'
  return (
    <span
      aria-hidden
      className={cn(
        'grid shrink-0 place-items-center rounded-full font-medium',
        grande ? 'size-10 text-sm' : 'size-[30px] text-[11px]',
        rol === 'admin' ? 'bg-primary text-primary-foreground' : rol === 'supervisor' ? 'bg-accent text-accent-foreground' : 'bg-muted text-texto-2'
      )}
    >
      {ini}
    </span>
  )
}
