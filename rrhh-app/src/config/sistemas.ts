// ============================================================
// Otros sistemas del grupo, por marca: lo que antes mostraba el hub (/) y ahora vive en la
// sección "Otros sistemas" del Inicio (overhaul 18/11/2026). El hub sigue usándolo para los
// roles que no entran a Gestión de Recursos. Un solo lugar para las URLs.
// ============================================================

// Sistema del servicio de limpieza para UNIPAR (deploy propio, fuera de este repo).
export const UNIPAR_APP_URL = 'https://unipar-app.vercel.app/'
// Checklist de maquinaria pesada (fotos, chequeo interior y horómetro por turno):
// otro proyecto con deploy propio, carpeta `C:\Dev\Detalle maquinaria`. Apunta al
// panel de administración, que es lo que usa la oficina; los operarios entran por
// su propio enlace.
export const CHECKLIST_MAQUINARIA_URL = 'https://checklist.serviwhite.com/admin'
// ERP de Serviwhite (alquiler y venta de módulos): otro repo, con su propio login.
// La raíz redirige sola al login si no hay sesión.
export const SERVIWHITE_ERP_URL = 'https://gestion.serviwhite.com/'
// El Sistema de Gestión Comercial nuevo (otro proyecto, en Cloudflare; repo comercial-tecnophos), con
// su propio login. `?empresa=` abre esa empresa (la suma a las que se miran). El módulo /comercial
// de acá es el CRM viejo: queda en el código pero el inicio ya no lo ofrece.
export const CRM_URL = 'https://crm.tecnophos.com.ar/'
// Recorrido de limpieza de baños: vive en el ERP de Serviwhite (arma el recorrido
// y el link del encargado). Se pide con el mismo login del ERP.
export const SERVIWHITE_LIMPIEZA_URL = 'https://gestion.serviwhite.com/limpieza'
// Control de plagas: una sola página estática en public/ (los datos van a una planilla de
// Google vía Apps Script, no usa Supabase). Tiene dos entradas: el panel de oficina para
// supervisores (tareas, calendario, rutas; pide su propio PIN de administrador) y la app
// que usan los operarios en la planta. El `#` le dice a la página por cuál abrir.
export const PANEL_PLAGAS_URL = '/control-plagas.html#panel'
export const CONTROL_PLAGAS_URL = '/control-plagas.html#operario'

// Marcas del grupo: agrupan las empresas (sedes) por prefijo de slug
export const MARCAS = [
  { key: 'tecnophos', nombre: 'Tecnophos', logo: '/logo-tecnophos-iso.png', icono: '/icono-tecnophos.png', match: (s: string) => s.startsWith('tecnophos') },
  { key: 'adc', nombre: 'ADC S.R.L.', logo: '/logo-adc.png', icono: '/icono-adc.png', match: (s: string) => s === 'adc' },
  { key: 'serviwhite', nombre: 'Serviwhite', logo: '/logo-serviwhite-iso.png', icono: '/icono-serviwhite.png', match: (s: string) => s === 'serviwhite' },
] as const

// ── Pase de la intranet (migración 44, especificación en Desktop/CLAUDE/intranet/PASE.md) ──
// Gestión firma un pase de un solo uso y manda a la persona a `{URL}/auth/pase?t=…`; el otro
// sistema lo verifica y abre su propia sesión. Quién tiene pase a qué lo decide Brandon en la
// tabla `intranet_cuentas`. El nombre de cada sistema es el `aud` del token: no cambiarlo.
export const SISTEMAS_PASE = ['crm', 'erp-serviwhite', 'unipar', 'checklist'] as const
export type SistemaPase = (typeof SISTEMAS_PASE)[number]

/** Origen de cada sistema que recibe el pase (sin barra final). */
export const URL_PASE: Record<SistemaPase, string> = {
  crm: 'https://crm.tecnophos.com.ar',
  'erp-serviwhite': 'https://gestion.serviwhite.com',
  unipar: 'https://unipar-app.vercel.app',
  checklist: 'https://checklist.serviwhite.com',
}

/**
 * La intranet que firma (`iss` del pase) y adonde vuelve el link "Volver a la intranet".
 * Es fija y no sale del pedido: entrando por gestion-tecnophos.vercel.app el `iss` sigue siendo este.
 * INTRANET_PASE_EMISOR la cambia (pruebas locales, o el día que pase a intranet.tecnophos.com.ar).
 */
export const INTRANET_URL = 'https://gestion.tecnophos.com.ar'
