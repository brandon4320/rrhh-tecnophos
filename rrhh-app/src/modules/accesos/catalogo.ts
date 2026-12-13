// ============================================================
// Planilla de accesos de la intranet (/accesos): catálogo de sistemas y funciones.
// Copia de la maqueta aprobada (maquetas/intranet-accesos/index.html, 13/12/2026).
// Lo marcado se guarda por id de sistema y de función: NO le cambies el id a uno existente
// (las marcas viejas quedarían huérfanas). Sumar o sacar una función es editar esta lista.
// ============================================================

export type Nivel = 'ver' | 'editar'
export type RolPlanilla = 'admin' | 'supervisor' | 'custom'

export interface Funcion {
  id: string
  nombre: string
  niveles: readonly Nivel[]
  detalle?: string
  /** Recibos con montos y firmas: van aparte del rol (casilla "Ve los recibos"). */
  sensible?: boolean
}

export interface Sistema {
  id: string
  nombre: string
  descripcion: string
  /** Nombre de ícono de Phosphor (lo resuelve la pantalla). */
  icono: 'UsersThree' | 'Handshake' | 'Cube' | 'Broom' | 'ClipboardText' | 'Bug'
  /** Sedes o empresas a las que aplica (chips). */
  alcance?: { nombre: string; opciones: readonly (readonly [string, string])[] }
  funciones: readonly Funcion[]
}

const VE: readonly Nivel[] = ['ver']
const VEED: readonly Nivel[] = ['ver', 'editar']
const ED: readonly Nivel[] = ['editar']

export const SEDES = [
  ['tecnophos-bb', 'Tecnophos Bahía Blanca'],
  ['tecnophos-necochea', 'Tecnophos Necochea'],
  ['tecnophos-rosario', 'Tecnophos Rosario'],
  ['adc', 'ADC'],
  ['serviwhite', 'Serviwhite'],
] as const

export const EMPRESAS = [
  ['T', 'Tecnophos'],
  ['A', 'ADC'],
  ['S', 'Serviwhite'],
] as const

const f = (id: string, nombre: string, niveles: readonly Nivel[], detalle?: string, sensible?: boolean): Funcion =>
  ({ id, nombre, niveles, ...(detalle ? { detalle } : {}), ...(sensible ? { sensible } : {}) })

export const SISTEMAS: readonly Sistema[] = [
  {
    id: 'ges', nombre: 'Gestión de Recursos', descripcion: 'RRHH, legajos, flota, stock y documentación', icono: 'UsersThree',
    alcance: { nombre: 'Sedes', opciones: SEDES },
    funciones: [
      f('inicio', 'Inicio', VE),
      f('empleados', 'Empleados y legajos', VEED),
      f('documentos', 'Documentación mensual', VEED),
      f('carpeta', 'Documentos de la empresa', VEED, 'Certificados y habilitaciones'),
      f('vencimientos', 'Vencimientos', VEED),
      f('flota', 'Flota y vehículos', VEED),
      f('stock', 'Stock', VEED),
      f('palas', 'Palas cargadoras', VEED),
      f('pestcontrol', 'Pestcontrol', VEED),
      f('arcor', 'Tecnophos - ARCOR', VE, 'Certificados del sistema de ARCOR'),
      f('recibos', 'Recibos de sueldo con montos', VE, undefined, true),
      f('firmas', 'Firmas de recibos', VEED, 'Quién firmó y mandar los avisos', true),
      f('historial', 'Historial de cambios', VE),
    ],
  },
  {
    id: 'crm', nombre: 'CRM · Gestión Comercial', descripcion: 'Clientes, pipeline, servicios y tareas', icono: 'Handshake',
    alcance: { nombre: 'Empresas', opciones: EMPRESAS },
    funciones: [
      f('tareas', 'Tareas, agenda y calendario', VEED),
      f('clientes', 'Empresas y contactos', VEED),
      f('proyectos', 'Proyectos', VEED),
      f('servicios', 'Servicios', VEED, 'Lo vendido: documentación y conversación'),
      f('montos', 'Montos y facturación de servicios', VEED),
      f('pipeline', 'Pipeline y oportunidades', VEED),
      f('correo', 'Correo comercial', VEED),
      f('viajes', 'Viajes y gastos', VEED, 'Cargar y rendir los propios'),
      f('rendiciones', 'Aprobar rendiciones', ED),
      f('biblioteca', 'Biblioteca', VEED),
      f('panel', 'Panel de dirección', VE),
      f('equipo', 'Equipo e historial', VE),
    ],
  },
  {
    id: 'erp', nombre: 'ERP Serviwhite', descripcion: 'Alquiler, contratos, cobranzas y caja', icono: 'Cube',
    funciones: [
      f('dashboard', 'Inicio', VE),
      f('clientes', 'Clientes', VEED),
      f('cotizaciones', 'Cotizaciones', VEED),
      f('contratos', 'Contratos', VEED),
      f('precios', 'Precios', VEED),
      f('aumentos', 'Aumentos', VEED),
      f('adicionales', 'Adicionales', VEED),
      f('cobranzas', 'Cobranzas', VEED, 'Editar = facturar y marcar cobrado'),
      f('comisiones', 'Comisiones', VEED),
      f('caja', 'Caja', VEED, 'Editar = cargar movimientos'),
      f('caja_rev', 'Revertir movimientos de caja', ED),
      f('finanzas', 'Finanzas', VEED, 'Banco, cheques y cuentas'),
      f('inventario', 'Equipos e inventario', VEED),
      f('logistica', 'Logística', VEED),
      f('remitos', 'Remitos', VEED),
      f('mantenimiento', 'Mantenimiento', VEED),
      f('limpieza', 'Recorrido de limpieza', VEED),
      f('tareas', 'Tareas', VEED),
      f('alertas', 'Alertas', VEED),
      f('prfv', 'PRFV · paradas de planta', VEED),
      f('reportes', 'Reportes', VE),
      f('configuracion', 'Configuración', VEED),
      f('auditoria', 'Auditoría', VEED, 'Editar = restaurar cambios'),
    ],
  },
  {
    id: 'unipar', nombre: 'App de limpieza UNIPAR', descripcion: 'Control de limpieza en planta', icono: 'Broom',
    funciones: [f('panel', 'Panel de UNIPAR', VEED)],
  },
  {
    id: 'checklist', nombre: 'Checklist de maquinaria', descripcion: 'Panel de oficina del checklist', icono: 'ClipboardText',
    funciones: [f('panel', 'Panel de checklists', VEED, 'Ver checklists y cargar operarios')],
  },
  {
    id: 'plagas', nombre: 'Control de plagas', descripcion: 'Administración del control de plagas', icono: 'Bug',
    funciones: [f('admin', 'Administración', VEED)],
  },
]

export const ROLES_PLANILLA: Record<RolPlanilla, { nombre: string; descripcion: string }> = {
  admin: { nombre: 'Administrador total', descripcion: 'Entra a todo y es el único que da y saca permisos.' },
  supervisor: { nombre: 'Supervisor', descripcion: 'Ve y usa todos los sistemas, pero no cambia roles ni permisos.' },
  custom: { nombre: 'A medida', descripcion: 'Solo lo que marques abajo.' },
}
