import { redirect } from 'next/navigation'
import { Warning } from '@phosphor-icons/react/dist/ssr'
import { createClient } from '@/lib/supabase/server'
import { getSesion } from '@/lib/auth/session'
import { tieneRol, RRHH_ROLES } from '@/lib/auth/roles'
import { filtroEmpresas } from '@/lib/empresas-vistas'
import { hayCanalMail, urlApp } from '@/lib/mail'
import { Segmented } from '@/components/ui/segmented'
import { candidatosOnboarding } from '@/modules/recibos/onboarding-servidor'
import { candidatosAviso } from '@/modules/recibos/aviso-servidor'
import FirmasClient from './FirmasClient'
import RecibosClient from './RecibosClient'
import ProbarCasilla from './ProbarCasilla'

export const dynamic = 'force-dynamic'

/**
 * Firmas de recibos, en dos pestañas:
 *
 *  · Recibos (la principal): quién tiene recibos cargados para firmar, a
 *    quién ya le llegó el aviso y quién firmó. Acá está "Enviar recibos".
 *  · Firmas (`?vista=firma`): el onboarding, quién dejó su firma guardada.
 *
 * Cada pestaña trae solo lo suyo (son Links, no tabs en memoria): las dos
 * listas leen tablas distintas y no tiene sentido pagar las dos consultas.
 *
 * El permiso es `perfiles.ve_recibos` (migración 23) y lo aplica la RLS: sin
 * él, `recibos_sueldo`, `firmas_empleado` y `recibo_mails` no devuelven una
 * sola fila. El guard de acá solo evita que la pantalla aparezca vacía y sin
 * explicación —espeja la policy, no la reemplaza (AGENTS.md §5).
 */
export default async function FirmasPage({
  searchParams,
}: {
  searchParams: Promise<{ empresa?: string; vista?: string }>
}) {
  const { empresa, vista } = await searchParams
  const sesion = await getSesion()
  if (!sesion || !tieneRol(sesion.rol, RRHH_ROLES) || !sesion.veRecibos) redirect('/')

  const enFirmas = vista === 'firma'
  const supabase = await createClient()

  const [{ data: empresas }, onboarding, avisos] = await Promise.all([
    supabase.from('empresas').select('slug').order('nombre'),
    enFirmas ? candidatosOnboarding(supabase) : null,
    enFirmas ? null : candidatosAviso(supabase),
  ])
  if (onboarding?.error) throw new Error(onboarding.error.message)
  if (avisos?.error) throw new Error(avisos.error.message)

  const filtro = filtroEmpresas(empresa, (empresas ?? []).map((e) => e.slug))
  const deLaVista = <T extends { empresaSlug: string }>(xs: T[]) => (filtro ? xs.filter((c) => filtro.includes(c.empresaSlug)) : xs)

  // Si falta la casilla o la dirección pública, la pantalla lo dice ANTES de
  // que alguien apriete Enviar y se coma un 503 por cada tanda.
  const canal = hayCanalMail() && Boolean(urlApp())

  const href = (v: string | null) => {
    const q = new URLSearchParams()
    if (empresa) q.set('empresa', empresa)
    if (v) q.set('vista', v)
    const s = q.toString()
    return s ? `/firmas?${s}` : '/firmas'
  }

  return (
    <div className="space-y-4 px-4 pt-2 pb-28 md:px-7 md:pt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl leading-tight font-medium tracking-[-0.025em]">Firmas de recibos</h1>
        <ProbarCasilla />
      </div>

      <Segmented
        active={enFirmas ? 'firma' : 'recibos'}
        tabs={[
          { key: 'recibos', label: 'Recibos', href: href(null) },
          { key: 'firma', label: 'Firmas guardadas', href: href('firma') },
        ]}
      />

      {!canal && (
        <div className="flex items-start gap-2.5 rounded-xl border border-warning-subtle bg-warning-subtle px-4 py-2.5 text-sm text-warning-text">
          <Warning className="mt-0.5 size-[18px] shrink-0" weight="bold" />
          <p>
            Falta configurar el envío de mails en el servidor (la casilla y la dirección pública del
            sistema). Hasta que estén, el botón de enviar no va a funcionar.
          </p>
        </div>
      )}

      {onboarding?.data && <FirmasClient candidatos={deLaVista(onboarding.data)} canal={canal} />}
      {avisos?.data && <RecibosClient lista={deLaVista(avisos.data)} canal={canal} />}
    </div>
  )
}
