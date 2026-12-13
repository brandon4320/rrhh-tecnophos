import { redirect } from 'next/navigation'
import { getSesion } from '@/lib/auth/session'
import { shellDeAccesos } from '@/modules/accesos/acceso'
import ProtectedLayout from '@/app/(protected)/layout'
import ShellAccesos from '@/components/layout/ShellAccesos'

/**
 * /accesos vive fuera de (protected) a propósito: ese layout echa a todo el que no es RRHH, y la
 * planilla la usa también un usuario con rol `accesos` (Agus Alvarez) que no puede ver nada más.
 *  · Gente de Gestión de Recursos (Brandon): el layout de siempre, con su menú completo.
 *  · Rol `accesos`: un marco propio con solo Accesos, tema y cerrar sesión.
 * El permiso de la pantalla (ve_accesos) lo mira la página (modules/accesos/acceso.ts).
 */
export default async function AccesosLayout({ children }: { children: React.ReactNode }) {
  const sesion = await getSesion()
  if (!sesion) redirect('/login?next=/accesos')
  if (shellDeAccesos(sesion.rol) === 'gestion') return <ProtectedLayout>{children}</ProtectedLayout>
  return <ShellAccesos nombre={sesion.nombre ?? sesion.email ?? 'Usuario'}>{children}</ShellAccesos>
}
