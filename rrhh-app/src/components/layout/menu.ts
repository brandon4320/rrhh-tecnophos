import {
  Bell,
  Boat,
  Bulldozer,
  Certificate,
  ClockCountdown,
  ClockCounterClockwise,
  FileZip,
  FolderSimple,
  House,
  IdentificationBadge,
  Package,
  Pulse,
  ShippingContainer,
  Signature,
  ShieldCheck,
  SquaresFour,
  Truck,
  UploadSimple,
  UserPlus,
  Users,
  type Icon,
} from '@phosphor-icons/react'
import { ENLACES_ARCOR } from '@/modules/arcor/enlaces'
import { llevaPestcontrol } from '@/modules/pestcontrol/reglas'

export type Item = { key: string; label: string; href: string; icon: Icon; active: boolean; external?: boolean; cuenta?: number; ojo?: boolean }
export type Grupo = { titulo: string | null; items: Item[] }

export interface EntradaMenu {
  /** `usePathname()`: sin la query. */
  pathname: string
  /** `?vista=` (Resumen y Habilitaciones de una empresa comparten pathname). */
  vista: string | null
  /** En la sección Tecnophos - ARCOR y con permiso para verla. */
  arcor: boolean
  /** La empresa elegida si se mira UNA sola; null si se miran varias (o todas). */
  una: { slug: string; nombre: string } | null
  /** Las empresas a la vista (para Pestcontrol con varias). */
  vistas: { nombre: string }[]
  /** El `?empresa=` de lo que se mira con varias (null = todas). */
  paramVistas: string | null
  empleados: number
  vencidos: number
  sesion: { rol: string; superAdmin?: boolean; veRecibos?: boolean; vePestcontrol?: boolean; veAccesos?: boolean }
}

/**
 * El menú lateral (y la hoja "Más" y ⌘K, que salen de él). Las MISMAS secciones con una empresa
 * que con varias: lo que es de cada empresa (Habilitaciones, Mensual, Armar carpeta, Palas, Stock,
 * Pestcontrol) con varias a la vista abre su pantalla con `?empresa=a,b` y ahí se elige una
 * entre esas (`ElegirEmpresa`); nunca se entra sola en una empresa que no se eligió.
 */
export function armarMenu(e: EntradaMenu): Grupo[] {
  const { pathname, una, sesion } = e
  if (e.arcor) {
    return [
      {
        titulo: null,
        items: [
          { key: 'resumen', label: 'Resumen', href: '/arcor', icon: SquaresFour, active: pathname === '/arcor' },
          { key: 'actividad', label: 'Actividad', href: '/arcor/actividad', icon: Pulse, active: pathname.startsWith('/arcor/actividad') },
          { key: 'alertas', label: 'Alertas', href: '/arcor/alertas', icon: Bell, active: pathname.startsWith('/arcor/alertas') },
          { key: 'contenedores', label: 'Contenedores', href: '/arcor/contenedores', icon: ShippingContainer, active: pathname.startsWith('/arcor/contenedores') },
          // La operación (subir/corregir certificados) vive en el sistema externo: se abre aparte.
          { key: 'carga', label: 'Carga manual', href: ENLACES_ARCOR.cargar, icon: UploadSimple, active: false, external: true },
        ],
      },
      ...administracion(e),
    ]
  }

  // Con una: `?empresa=<slug>`. Con varias: el `?empresa=a,b` de lo que se mira (o nada si son todas).
  const de = (ruta: string) => (una ? `${ruta}?empresa=${una.slug}` : e.paramVistas ? `${ruta}?empresa=${e.paramVistas}` : ruta)
  // `usePathname()` no incluye la query: Resumen y Habilitaciones comparten pathname
  // y se distinguen por ?vista= (mismo criterio que `empresa/[slug]/page.tsx`).
  const enEmpresa = !!una && pathname === `/empresa/${una.slug}`
  const enDocumentacion = e.vista === 'documentacion'
  const conPestcontrol = sesion.vePestcontrol && (una ? llevaPestcontrol(una) : e.vistas.some(llevaPestcontrol))

  return [
    {
      titulo: null,
      items: [
        // Con una empresa, su Resumen; con varias, el Inicio (junta el hub y el dashboard, overhaul 18/11).
        una
          ? { key: 'resumen', label: 'Resumen', href: `/empresa/${una.slug}`, icon: House, active: enEmpresa && !enDocumentacion }
          : { key: 'resumen', label: 'Inicio', href: de('/dashboard'), icon: House, active: pathname.startsWith('/dashboard') },
        { key: 'empleados', label: 'Empleados', href: de('/empleados'), icon: IdentificationBadge, active: pathname.startsWith('/empleados'), cuenta: e.empleados },
        { key: 'vencimientos', label: 'Vencimientos', href: de('/vencimientos'), icon: ClockCountdown, active: pathname.startsWith('/vencimientos'), cuenta: e.vencidos, ojo: true },
        // Firmas de recibos: lo ve solo quien tiene `ve_recibos`, igual que la RLS de la migración 31.
        ...(sesion.veRecibos ? [{ key: 'firmas', label: 'Firmas', href: de('/firmas'), icon: Signature, active: pathname.startsWith('/firmas') }] : []),
      ],
    },
    {
      titulo: 'Documentación',
      items: [
        // Habilitaciones de la empresa, programas de seguridad, vehículos y equipos.
        una
          ? { key: 'documentacion', label: 'Habilitaciones', href: `/empresa/${una.slug}?vista=documentacion`, icon: Certificate, active: enEmpresa && enDocumentacion }
          : { key: 'documentacion', label: 'Habilitaciones', href: de('/habilitaciones'), icon: Certificate, active: pathname.startsWith('/habilitaciones') },
        // Carpetas del mes: F931, ART, SVO, recibos…
        { key: 'documentos', label: 'Mensual', href: de('/documentos'), icon: FolderSimple, active: pathname.startsWith('/documentos') },
        // ZIP con la documentación elegida de personas, vehículos y empresa, para mandar a una planta.
        { key: 'carpeta', label: 'Armar carpeta', href: de('/carpeta'), icon: FileZip, active: pathname.startsWith('/carpeta') },
      ],
    },
    {
      titulo: 'Recursos',
      items: [
        { key: 'flota', label: 'Flota', href: de('/flota'), icon: Truck, active: pathname.startsWith('/flota') },
        // Maquinaria pesada con ficha y documentación. Hoy solo ADC tiene palas, pero
        // la entrada va para todas: la pantalla funciona igual y así no hay un slug
        // escrito a mano en el menú que haya que recordar si mañana compran una.
        { key: 'palas', label: 'Palas cargadoras', href: de('/palas'), icon: Bulldozer, active: pathname.startsWith('/palas') },
        { key: 'stock', label: 'Stock', href: de('/stock'), icon: Package, active: pathname.startsWith('/stock') },
        // Stock de fumigación de barcos: solo en las empresas que lo llevan y para quien tiene
        // `ve_pestcontrol`, igual que la RLS de la migración 37.
        ...(conPestcontrol ? [{ key: 'pestcontrol', label: 'Pestcontrol', href: de('/pestcontrol'), icon: Boat, active: pathname.startsWith('/pestcontrol') }] : []),
      ],
    },
    ...administracion(e),
  ]
}

function administracion({ pathname, una, sesion }: EntradaMenu): Grupo[] {
  if (sesion.rol !== 'admin') return []
  return [
    {
      titulo: 'Administración',
      items: [
        // El alta se abre en una hoja sobre Empleados (/admin/empleados/nuevo sigue existiendo).
        { key: 'nuevo-empleado', label: 'Nuevo empleado', href: una ? `/empleados?empresa=${una.slug}&nuevo=1` : '/empleados?nuevo=1', icon: UserPlus, active: pathname.startsWith('/admin/empleados') },
        { key: 'usuarios', label: 'Usuarios', href: '/admin/usuarios', icon: Users, active: pathname.startsWith('/admin/usuarios') },
        // Quién cargó o cambió cada cosa (tabla `auditoria`): solo el administrador general.
        ...(sesion.superAdmin ? [{ key: 'historial', label: 'Historial', href: '/admin/historial', icon: ClockCounterClockwise, active: pathname.startsWith('/admin/historial') }] : []),
        // Planilla de accesos de la intranet (perfiles.ve_accesos, migración 43).
        ...(sesion.veAccesos ? [{ key: 'accesos', label: 'Accesos', href: '/accesos', icon: ShieldCheck, active: pathname.startsWith('/accesos') }] : []),
      ],
    },
  ]
}
