import Link from 'next/link'
import { ShieldCheck, SignOut } from '@phosphor-icons/react/dist/ssr'
import { cerrarSesion } from '@/app/actions/sesion'
import { ThemeToggle } from '@/components/theme-toggle'

/**
 * Marco de la planilla de accesos para un usuario con rol `accesos` (no es de Gestión de
 * Recursos): la barra de arriba del inicio, con la marca, la única pantalla que tiene, el tema
 * y cerrar sesión. Nada de selector de empresas ni del menú de RRHH: no tiene acceso a eso.
 * La gente de Gestión ve /accesos dentro del AppShell de siempre (ver app/(accesos)/layout.tsx).
 */
export default function ShellAccesos({ nombre, children }: { nombre: string; children: React.ReactNode }) {
  return (
    <div className="min-h-[100dvh] bg-background">
      <header className="sticky top-0 z-20 border-b border-border bg-card/90 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-3 px-4 md:px-7">
          {/* eslint-disable-next-line @next/next/no-img-element -- svg chico, sin optimizar */}
          <img src="/logo-grupo.svg" alt="" width={28} height={28} className="shrink-0 select-none" draggable={false} />
          <span className="hidden text-[15px] font-semibold tracking-[-0.015em] sm:inline">Gestión de Recursos</span>
          <nav aria-label="Menú" className="sm:ml-3">
            <Link
              href="/accesos"
              aria-current="page"
              className="flex h-9 items-center gap-2 rounded-xl bg-card px-3 text-sm font-medium text-foreground shadow-min outline outline-1 -outline-offset-1 outline-border"
            >
              <ShieldCheck size={17} weight="fill" aria-hidden />
              Accesos
            </Link>
          </nav>
          <div className="ml-auto flex min-w-0 items-center gap-1">
            <span className="mr-1 hidden truncate text-sm text-texto-2 md:inline">{nombre}</span>
            <ThemeToggle className="size-10 md:size-8" />
            <form action={cerrarSesion}>
              <button
                type="submit"
                className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-[10px] px-2.5 text-sm font-medium text-texto-2 transition-colors hover:bg-muted hover:text-foreground md:h-8"
              >
                <SignOut size={16} aria-hidden />
                Salir
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1400px]">{children}</main>
    </div>
  )
}
