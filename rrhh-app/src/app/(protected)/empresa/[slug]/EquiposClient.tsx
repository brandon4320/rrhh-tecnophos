'use client'

import { useEffect, useMemo, useState, type InputHTMLAttributes, type KeyboardEvent, type SelectHTMLAttributes } from 'react'
import { useRouter } from 'next/navigation'
import { format } from 'date-fns'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { getEstadoVencimiento } from '@/types'
import { EstadoPill } from '@/components/ui/estado-pill'
import type { Equipo, TipoCertificado } from '@/types'
import { mensajeError } from '@/lib/errores'
import { abrirArchivo, borrarArchivo, subirArchivosACertificado } from '@/lib/archivos-client'
import {
  ALERTA_DIAS_DEFECTO, ALERTA_DIAS_MAX, AVISO_SIN_VENCIMIENTO, alertaComoTexto, llevarALaVista, useEnfocarAlAbrir,
  validarAlertaDias,
} from '@/lib/formularios'
import clsx from 'clsx'

type ArchivoCert = { id: string; nombre: string; path: string }

import {
  COMBUSTIBLES, DOCUMENTOS_MAQUINA, TIPOS_MAQUINA, TITULARIDADES, detalleMaquina, esMaquina, fmtHorometro, tipoMaquina,
  validarAnio, validarHorometro,
} from '@/modules/maquinaria/reglas'
import { Button } from '@/components/ui/button'
import { Etiquetas } from '@/components/ui/etiquetas'

interface CertEquipo {
  id: string
  tipo_id?: string | null
  tipo_nombre_custom?: string | null
  fecha_vencimiento?: string | null
  notas?: string | null
  alerta_dias: number | null
  tipo?: { nombre: string } | null
  archivos?: ArchivoCert[]
}

interface EquipoConCerts extends Equipo {
  certificados: CertEquipo[]
}

interface Seccion {
  id: string
  nombre: string
}

interface Props {
  equipos: EquipoConCerts[]
  secciones: Seccion[]
  tiposCertificado: TipoCertificado[]
  canEdit: boolean
  empresaSlug: string
  empresaId: string
  /** Ítem a mostrar abierto al entrar (?equipo=<id>, desde el dashboard o vencimientos). */
  abiertoInicial?: string | null
  /**
   * Pantalla de Maquinaria (/palas): los grupos son los tipos de máquina que haya, el alta
   * es una sola (el tipo se elige en el formulario) y no hay gestión de secciones.
   */
  maquinaria?: boolean
  /** Categorías que esta pantalla NO muestra (la maquinaria tiene la suya aparte). */
  excluirCategorias?: readonly string[]
}

const FORM_EMPTY = {
  tipo_id: '',
  tipo_nombre_custom: '',
  fecha_vencimiento: '',
  notas: '',
  /** Texto crudo: se valida al guardar (ver validarAlertaDias). */
  alerta_dias: String(ALERTA_DIAS_DEFECTO),
}

// De `categoria` en adelante es la ficha de una máquina y solo se pide en Maquinaria;
// para un matafuego el formulario es nombre, tipo y número de serie.
const ITEM_EMPTY = {
  nombre: '', tipo: '', numero_serie: '',
  categoria: '', marca: '', modelo: '', anio: '', horometro: '',
  dominio: '', numero_motor: '', combustible: '', ubicacion: '', titularidad: '', descripcion: '',
}

// Sugerencias para el datalist de secciones nuevas
const SECCIONES_SUGERIDAS = ['Equipos de medición', 'Matafuegos', 'Herramientas', 'Instalaciones']

const inputCls = 'min-h-10 w-full px-3 py-2 rounded-[10px] border border-input text-sm focus:outline-none focus:ring-2 focus:ring-ring/15 bg-card focus:border-ring'

function escCancela(cancelar: () => void) {
  return (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      cancelar()
    }
  }
}

export default function EquiposClient({
  equipos: initEquipos,
  secciones: initSecciones,
  tiposCertificado,
  canEdit,
  empresaSlug,
  empresaId,
  abiertoInicial = null,
  maquinaria = false,
  excluirCategorias = [],
}: Props) {
  const supabase = createClient()
  const router = useRouter()
  const [equipos, setEquipos] = useState(initEquipos)
  const [secciones, setSecciones] = useState(initSecciones)
  const [expandedId, setExpandedId] = useState<string | null>(abiertoInicial)
  const [editingCert, setEditingCert] = useState<string | null>(null)
  const [addingTo, setAddingTo] = useState<string | null>(null)
  const [form, setForm] = useState(FORM_EMPTY)
  const [saving, setSaving] = useState(false)
  const [uploadingCert, setUploadingCert] = useState<string | null>(null)
  // Cada apertura del formulario de certificado lo trae a la vista con el foco puesto.
  const [aperturas, setAperturas] = useState(0)
  const formRef = useEnfocarAlAbrir<HTMLFormElement>(aperturas, 'nearest')

  // Alta de sección (solo el título)
  const [nuevaSeccionOpen, setNuevaSeccionOpen] = useState(false)
  const [nombreSeccion, setNombreSeccion] = useState('')
  const [savingSeccion, setSavingSeccion] = useState(false)

  // Alta de ítem dentro de una sección (nombre de la sección, o null). En Maquinaria solo dice
  // que el formulario está abierto: el tipo sale de `itemForm.categoria`.
  const [creandoItemEn, setCreandoItemEn] = useState<string | null>(null)
  /** id del ítem en edición; null = el formulario es de alta. */
  const [editandoItem, setEditandoItem] = useState<string | null>(null)
  const [itemForm, setItemForm] = useState(ITEM_EMPTY)
  const [savingItem, setSavingItem] = useState(false)

  // Link profundo (?equipo=): el ítem ya arranca abierto; falta llevarlo a la vista.
  useEffect(() => {
    if (!abiertoInicial) return
    const el = document.getElementById(`equipo-${abiertoInicial}`)
    if (el) llevarALaVista(el, 'start')
  }, [abiertoInicial])

  // Secciones a mostrar: tabla de secciones ∪ categorías usadas por equipos
  // (por si quedó algún equipo con categoría sin fila de sección)
  // El llamador pasa un literal nuevo en cada render; sin aplanarlo a texto, la
  // identidad del arreglo cambia siempre y el memo de abajo no memoriza nada.
  const excluidas = excluirCategorias.join('|')
  const nombresSecciones = useMemo(() => {
    // En Maquinaria, un grupo por tipo de máquina que tenga alguna, en el orden de la lista.
    if (maquinaria) return TIPOS_MAQUINA.map((t) => t.categoria).filter((c) => equipos.some((e) => e.categoria === c))
    const set = new Set<string>(secciones.map((s) => s.nombre))
    for (const e of equipos) set.add(e.categoria || 'Equipos de medición')
    for (const fuera of excluidas ? excluidas.split('|') : []) set.delete(fuera)
    return [...set].sort((a, b) =>
      a === 'Equipos de medición' ? -1 : b === 'Equipos de medición' ? 1 : a.localeCompare(b, 'es')
    )
  }, [secciones, equipos, maquinaria, excluidas])

  async function handleCrearSeccion() {
    const nombre = nombreSeccion.trim()
    if (!nombre) return
    if (nombresSecciones.some((n) => n.toLowerCase() === nombre.toLowerCase())) {
      toast.error('Ya existe una sección con ese nombre.')
      return
    }
    // Una sección con ese nombre quedaría escondida acá: la maquinaria tiene su pantalla.
    if (esMaquina(nombre)) {
      toast.error('Las máquinas se cargan en Recursos → Maquinaria.')
      return
    }
    setSavingSeccion(true)
    const { data, error: err } = await supabase
      .from('activo_secciones')
      .insert({ empresa_id: empresaId, nombre })
      .select('id, nombre')
      .single()

    setSavingSeccion(false)
    if (err || !data) {
      toast.error(mensajeError(err, 'crear la sección'))
      return
    }
    setSecciones((prev) => [...prev, data])
    setNombreSeccion('')
    setNuevaSeccionOpen(false)
    toast.success(`Sección "${nombre}" creada`)
    router.refresh()
  }

  async function handleEliminarSeccion(nombre: string) {
    const fila = secciones.find((s) => s.nombre === nombre)
    if (!fila) return
    if (!confirm(`¿Eliminar la sección "${nombre}"?`)) return
    const { data, error: err } = await supabase.from('activo_secciones').delete().eq('id', fila.id).select('id')
    if (err || !data?.length) {
      toast.error(err ? mensajeError(err, 'eliminar la sección') : 'No se pudo eliminar: la sección ya no existe o no tenés permiso.')
      return
    }
    setSecciones((prev) => prev.filter((s) => s.id !== fila.id))
    toast.success('Sección eliminada')
    router.refresh()
  }

  function abrirAltaItem(seccion: string) {
    setItemForm(ITEM_EMPTY)
    setEditandoItem(null)
    setCreandoItemEn(seccion)
  }

  /** Abre el MISMO formulario con los datos cargados, para corregirlos. */
  function abrirEdicionItem(eq: EquipoConCerts) {
    setItemForm({
      nombre: eq.nombre ?? '',
      tipo: eq.tipo ?? '',
      numero_serie: eq.numero_serie ?? '',
      marca: eq.marca ?? '',
      modelo: eq.modelo ?? '',
      anio: eq.anio != null ? String(eq.anio) : '',
      horometro: eq.horometro != null ? String(eq.horometro) : '',
      categoria: eq.categoria ?? '',
      dominio: eq.dominio ?? '',
      numero_motor: eq.numero_motor ?? '',
      combustible: eq.combustible ?? '',
      ubicacion: eq.ubicacion ?? '',
      titularidad: eq.titularidad ?? '',
      descripcion: eq.descripcion ?? '',
    })
    setEditandoItem(eq.id)
    setCreandoItemEn(eq.categoria || 'Equipos de medición')
  }

  function cerrarAltaItem() {
    setCreandoItemEn(null)
    setEditandoItem(null)
    setItemForm(ITEM_EMPTY)
  }

  /**
   * Campos de ficha listos para la base, o el mensaje de error.
   * Solo se mandan para la maquinaria: en el resto de las secciones no van y
   * las columnas quedan como estaban.
   */
  function fichaParaGuardar(anterior?: number | null): { datos: Record<string, unknown> } | { error: string } {
    if (!maquinaria) return { datos: {} }
    if (!esMaquina(itemForm.categoria)) return { error: 'Elegí el tipo de máquina.' }
    const errAnio = validarAnio(itemForm.anio)
    if (errAnio) return { error: errAnio }
    const errHoro = validarHorometro(itemForm.horometro, anterior)
    if (errHoro) return { error: errHoro }
    const horometro = itemForm.horometro.trim() ? Number(itemForm.horometro.trim().replace(',', '.')) : null
    return {
      datos: {
        categoria: itemForm.categoria,
        dominio: itemForm.dominio.trim().toUpperCase() || null,
        numero_motor: itemForm.numero_motor.trim() || null,
        combustible: itemForm.combustible || null,
        ubicacion: itemForm.ubicacion.trim() || null,
        titularidad: itemForm.titularidad || null,
        descripcion: itemForm.descripcion.trim() || null,
        marca: itemForm.marca.trim() || null,
        modelo: itemForm.modelo.trim() || null,
        anio: itemForm.anio.trim() ? Number(itemForm.anio.trim()) : null,
        horometro,
        // La fecha solo se toca si el horometro cambió: si no, "actualizado hoy"
        // mentiría cada vez que se corrige el nombre.
        ...(horometro !== (anterior ?? null) ? { horometro_actualizado_at: new Date().toISOString() } : {}),
      },
    }
  }

  async function handleCrearItem() {
    if (!itemForm.nombre.trim() || !creandoItemEn) return
    const ficha = fichaParaGuardar()
    if ('error' in ficha) return toast.error(ficha.error)

    setSavingItem(true)
    const { data, error: err } = await supabase
      .from('equipos')
      .insert({
        nombre: itemForm.nombre.trim(),
        tipo: itemForm.tipo.trim() || null,
        numero_serie: itemForm.numero_serie.trim() || null,
        categoria: creandoItemEn,
        empresa_id: empresaId,
        ...ficha.datos,
      })
      .select('*')
      .single()

    setSavingItem(false)
    if (err || !data) {
      toast.error(mensajeError(err, `crear ${maquinaria ? 'la máquina' : 'el ítem'}`))
      return
    }

    setEquipos((prev) => [...prev, { ...data, certificados: [] }])
    cerrarAltaItem()
    setExpandedId(data.id)
    toast.success(`"${data.nombre}" ${maquinaria ? 'agregada' : 'agregado'}`)
    router.refresh()
  }

  async function handleGuardarItem() {
    if (!itemForm.nombre.trim() || !editandoItem || !creandoItemEn) return
    const actual = equipos.find((e) => e.id === editandoItem)
    const ficha = fichaParaGuardar(actual?.horometro)
    if ('error' in ficha) return toast.error(ficha.error)

    setSavingItem(true)
    const { data, error: err } = await supabase
      .from('equipos')
      .update({
        nombre: itemForm.nombre.trim(),
        tipo: itemForm.tipo.trim() || null,
        numero_serie: itemForm.numero_serie.trim() || null,
        ...ficha.datos,
      })
      .eq('id', editandoItem)
      .select('*')
      .single()

    setSavingItem(false)
    if (err || !data) {
      toast.error(err ? mensajeError(err, 'guardar el ítem') : 'No se pudo guardar: el ítem ya no existe o no tenés permiso.')
      return
    }

    // Los certificados no vienen en el update: se conservan los que ya teníamos.
    setEquipos((prev) => prev.map((e) => (e.id === data.id ? { ...e, ...data } : e)))
    cerrarAltaItem()
    toast.success('Datos guardados')
    router.refresh()
  }

  async function handleDeleteEquipo(eq: EquipoConCerts) {
    const n = eq.certificados.length
    const detalle = n > 0 ? ` y ${n === 1 ? 'su certificado' : `sus ${n} certificados`} (con los archivos adjuntos)` : ''
    if (!confirm(`¿Eliminar "${eq.nombre}"${detalle}? No se puede deshacer.`)) return
    const { data, error: err } = await supabase.from('equipos').delete().eq('id', eq.id).select('id')
    if (err || !data?.length) {
      toast.error(err ? mensajeError(err, 'eliminar el ítem') : 'No se pudo eliminar: el ítem ya no existe o no tenés permiso.')
      return
    }
    setEquipos((prev) => prev.filter((e) => e.id !== eq.id))
    toast.success(maquinaria ? 'Máquina eliminada' : 'Ítem eliminado')
    router.refresh()
  }

  function openAdd(equipoId: string) {
    // Los documentos de una máquina van por nombre (los tipos fijos son de matafuegos y medición):
    // se arranca en "Otro" para que aparezcan las sugerencias.
    setForm(maquinaria ? { ...FORM_EMPTY, tipo_id: 'otro' } : FORM_EMPTY)
    setEditingCert(null)
    setAddingTo(equipoId)
    setExpandedId(equipoId)
    setAperturas((n) => n + 1)
  }

  function openEdit(cert: CertEquipo) {
    setForm({
      // Un certificado "Otro" tiene tipo_id null y el nombre en tipo_nombre_custom:
      // sin esto el select quedaba en "Seleccionar..." y no se podía guardar.
      tipo_id: cert.tipo_id ?? (cert.tipo_nombre_custom ? 'otro' : ''),
      tipo_nombre_custom: cert.tipo_nombre_custom ?? '',
      fecha_vencimiento: cert.fecha_vencimiento?.slice(0, 10) ?? '',
      notas: cert.notas ?? '',
      alerta_dias: alertaComoTexto(cert.alerta_dias),
    })
    setEditingCert(cert.id)
    setAddingTo(null)
    setAperturas((n) => n + 1)
  }

  function cancelarForm() {
    setEditingCert(null)
    setAddingTo(null)
    setForm(FORM_EMPTY)
  }

  async function handleSave(equipoId: string) {
    if (!form.tipo_id) {
      toast.error('Elegí el tipo de certificado.')
      return
    }
    if (form.tipo_id === 'otro' && !form.tipo_nombre_custom.trim()) {
      toast.error('Escribí el nombre del certificado.')
      return
    }
    const alerta = validarAlertaDias(form.alerta_dias)
    if (!alerta.ok) {
      toast.error(alerta.error)
      return
    }
    setSaving(true)

    const payload = {
      equipo_id: equipoId,
      // "otro" no es un UUID: el tipo custom va en tipo_nombre_custom
      tipo_id: form.tipo_id === 'otro' ? null : form.tipo_id || null,
      tipo_nombre_custom: form.tipo_id === 'otro' ? form.tipo_nombre_custom.trim() : null,
      fecha_vencimiento: form.fecha_vencimiento || null,
      notas: form.notas || null,
      alerta_dias: alerta.valor,
    }
    const sinVencimiento = form.fecha_vencimiento ? undefined : { description: AVISO_SIN_VENCIMIENTO }

    if (editingCert) {
      const certId = editingCert
      const { data, error: err } = await supabase
        .from('certificados')
        .update({ ...payload, updated_at: new Date().toISOString() })
        .eq('id', certId)
        .select('*, tipo:tipos_certificado(nombre)')
        .single()

      setSaving(false)
      if (err || !data) {
        toast.error(mensajeError(err, 'guardar el certificado')) // el form queda abierto con lo tipeado
        return
      }

      // El update no trae los adjuntos: se conservan los que ya estaban (antes la
      // fila se reemplazaba entera y los archivos "desaparecían" hasta recargar).
      setEquipos((prev) =>
        prev.map((eq) =>
          eq.id === equipoId
            ? { ...eq, certificados: eq.certificados.map((c) => (c.id === certId ? { ...data, archivos: c.archivos } : c)) }
            : eq
        )
      )
      toast.success('Certificado actualizado', sinVencimiento)
    } else {
      const { data, error: err } = await supabase
        .from('certificados')
        .insert(payload)
        .select('*, tipo:tipos_certificado(nombre)')
        .single()

      setSaving(false)
      if (err || !data) {
        toast.error(mensajeError(err, 'agregar el certificado'))
        return
      }

      setEquipos((prev) =>
        prev.map((eq) =>
          eq.id === equipoId ? { ...eq, certificados: [...eq.certificados, { ...data, archivos: [] }] } : eq
        )
      )
      toast.success('Certificado agregado', sinVencimiento)
    }

    cancelarForm()
    router.refresh()
  }

  async function handleDelete(equipoId: string, cert: CertEquipo) {
    const n = cert.archivos?.length ?? 0
    const adjuntos = n > 0 ? ` y ${n === 1 ? 'su archivo adjunto' : `sus ${n} archivos adjuntos`}` : ''
    if (!confirm(`¿Eliminar el certificado "${cert.tipo?.nombre ?? cert.tipo_nombre_custom ?? 'Sin tipo'}"${adjuntos}? No se puede deshacer.`)) return

    // .select() devuelve lo borrado: si la RLS no dejó borrar nada no hay error, pero tampoco filas.
    const { data, error: err } = await supabase.from('certificados').delete().eq('id', cert.id).select('id')

    if (err || !data?.length) {
      toast.error(err ? mensajeError(err, 'eliminar el certificado') : 'No se pudo eliminar: el certificado ya no existe o no tenés permiso.')
      return
    }

    setEquipos((prev) =>
      prev.map((eq) =>
        eq.id === equipoId
          ? { ...eq, certificados: eq.certificados.filter((c) => c.id !== cert.id) }
          : eq
      )
    )
    toast.success('Certificado eliminado')
    router.refresh()
  }

  async function handleUploadArchivo(equipoId: string, certId: string, files: File[]) {
    setUploadingCert(certId)
    const ok = await subirArchivosACertificado(files, certId, { empresaSlug }, (archivo) =>
      setEquipos((prev) =>
        prev.map((eq) =>
          eq.id === equipoId
            ? { ...eq, certificados: eq.certificados.map((c) => (c.id === certId ? { ...c, archivos: [...(c.archivos ?? []), archivo] } : c)) }
            : eq
        )
      )
    )
    setUploadingCert(null)
    if (ok > 0) router.refresh()
  }

  async function handleDeleteArchivo(equipoId: string, certId: string, archivo: ArchivoCert) {
    if (!confirm(`¿Eliminar el archivo "${archivo.nombre}"?`)) return
    if (!(await borrarArchivo(archivo.id))) return
    setEquipos((prev) =>
      prev.map((eq) =>
        eq.id === equipoId
          ? { ...eq, certificados: eq.certificados.map((c) => (c.id === certId ? { ...c, archivos: (c.archivos ?? []).filter((a) => a.id !== archivo.id) } : c)) }
          : eq
      )
    )
    router.refresh()
  }

  /** Cómo se llama una unidad en los textos de la pantalla. */
  const unidad = maquinaria ? 'máquina' : 'ítem'

  /** Los datos cargados de la máquina que no entran en el subtítulo de la tarjeta. */
  function fichaVisible(eq: EquipoConCerts): [string, string][] {
    if (!maquinaria) return []
    const filas: [string, string | null][] = [
      ['Patente', eq.dominio],
      ['N° de serie o chasis', eq.numero_serie],
      ['N° de motor', eq.numero_motor],
      ['Combustible', eq.combustible],
      ['Titularidad', eq.titularidad],
      ['Observaciones', eq.descripcion],
    ]
    return filas.filter((f): f is [string, string] => Boolean(f[1]))
  }

  function renderEquipoCard(eq: EquipoConCerts) {
    const isOpen = expandedId === eq.id
    const isAddingHere = addingTo === eq.id

    const worstEstado =
      eq.certificados.length > 0
        ? eq.certificados.reduce((worst, c) => {
            const e = getEstadoVencimiento(c.fecha_vencimiento, c.alerta_dias)
            if (e === 'vencido') return 'vencido'
            if (e === 'proximo' && worst !== 'vencido') return 'proximo'
            return worst
          }, 'vigente' as string)
        : 'sin_fecha'

    const estadoColor =
      {
              vencido: 'bg-danger',
              proximo: 'bg-warning',
              vigente: 'bg-success',
              sin_fecha: 'bg-muted-foreground/40',
            }[worstEstado] ?? 'bg-muted-foreground/40'

    // En una máquina el subtítulo es marca, modelo, año, horas y dónde está (el resto de la
    // ficha se ve al abrirla); en los otros activos sigue siendo tipo y número de serie.
    const subtitulo = (
      maquinaria
        ? [detalleMaquina(eq), fmtHorometro(eq.horometro), eq.ubicacion]
        : [eq.tipo, eq.numero_serie ? `N° ${eq.numero_serie}` : null]
    )
      .filter(Boolean)
      .join(' · ')

    return (
      <div
        key={eq.id}
        id={`equipo-${eq.id}`}
        className={clsx(
          'scroll-mt-6 bg-card rounded-2xl border overflow-hidden shadow-tarjeta',
          abiertoInicial === eq.id ? 'border-primary/40' : 'border-border'
        )}
      >
        <div
          className="flex items-center gap-4 px-5 py-3 cursor-pointer hover:bg-accent transition-colors"
          onClick={() => setExpandedId(isOpen ? null : eq.id)}
        >
          <span className={clsx('w-2 h-2 rounded-full shrink-0', estadoColor)} />
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-foreground">{eq.nombre}</p>
            {subtitulo && <p className="text-xs text-muted-foreground">{subtitulo}</p>}
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-muted-foreground max-md:hidden">
              {eq.certificados.length} certificado
              {eq.certificados.length !== 1 ? 's' : ''}
            </span>

            {canEdit && (
              <button
                onClick={(e) => { e.stopPropagation(); abrirEdicionItem(eq) }}
                className="text-xs font-medium text-muted-foreground hover:text-foreground"
                title="Editar los datos"
              >
                Editar
              </button>
            )}

            {canEdit && (
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  openAdd(eq.id)
                }}
                className="text-xs font-medium text-primary hover:text-primary bg-primary/10 hover:bg-primary/20 px-2.5 py-1 rounded-lg transition-colors"
              >
                + Agregar
              </button>
            )}

            <svg
              className={clsx('w-4 h-4 text-muted-foreground transition-transform', isOpen && 'rotate-180')}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
            </svg>
          </div>
        </div>

        {isOpen && (
          <div className="border-t border-border bg-muted px-5 py-4">
            {fichaVisible(eq).length > 0 && (
              <dl className="mb-4 grid grid-cols-2 gap-x-6 gap-y-2 md:grid-cols-3">
                {fichaVisible(eq).map(([rotulo, valor]) => (
                  <div key={rotulo} className={clsx('min-w-0', rotulo === 'Observaciones' && 'col-span-full')}>
                    <dt className="text-xs text-muted-foreground">{rotulo}</dt>
                    <dd className="text-sm break-words whitespace-pre-line text-foreground">{valor}</dd>
                  </div>
                ))}
              </dl>
            )}
            <div className="space-y-2 mb-4">
              {eq.certificados.length === 0 && (
                <p className="text-xs text-muted-foreground py-2">Sin certificados. Agregá el primero.</p>
              )}

              {eq.certificados.map((cert) => {
                const estado = getEstadoVencimiento(cert.fecha_vencimiento, cert.alerta_dias)
                const isEditing = editingCert === cert.id

                return (
                  <div key={cert.id} className="bg-card rounded-lg border border-border overflow-hidden">
                    {!isEditing && (
                      <div className="flex items-center gap-3 px-4 py-3">
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-foreground">
                            {cert.tipo?.nombre ?? cert.tipo_nombre_custom ?? 'Sin tipo'}
                          </p>
                          {cert.notas && (
                            <p className="text-xs text-muted-foreground mt-0.5 truncate">{cert.notas}</p>
                          )}
                        </div>

                        <EstadoPill
                          estado={estado}
                          className="shrink-0"
                          label={cert.fecha_vencimiento
                            ? format(new Date(cert.fecha_vencimiento.slice(0, 10) + 'T12:00:00'), 'dd/MM/yyyy')
                            : undefined}
                        />

                        {canEdit && (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              onClick={() => openEdit(cert)}
                              className="text-xs text-muted-foreground hover:text-primary transition-colors"
                            >
                              Editar
                            </button>
                            <button
                              onClick={() => handleDelete(eq.id, cert)}
                              className="text-xs text-muted-foreground hover:text-danger transition-colors"
                            >
                              Eliminar
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {!isEditing && (
                      <div className="border-t border-border px-4 py-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          {(cert.archivos ?? []).map((a) => (
                            <span key={a.id} className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs">
                              <button type="button" onClick={() => abrirArchivo(a.path)} className="max-w-[160px] truncate text-left text-primary hover:underline">{a.nombre}</button>
                              {canEdit && (
                                <button onClick={() => handleDeleteArchivo(eq.id, cert.id, a)} className="text-muted-foreground hover:text-danger" aria-label="Eliminar archivo">×</button>
                              )}
                            </span>
                          ))}
                          {(cert.archivos ?? []).length === 0 && (
                            <span className="text-xs text-muted-foreground">Sin archivos</span>
                          )}
                          {canEdit && (
                            <label className="inline-flex cursor-pointer items-center rounded-md border border-input px-2 py-1 text-xs text-muted-foreground hover:bg-accent">
                              <Etiquetas actual={uploadingCert === cert.id ? 'Subiendo…' : '+ Adjuntar'} todas={['Subiendo…', '+ Adjuntar']} />
                              <input type="file" multiple accept="application/pdf,image/*" className="hidden" disabled={uploadingCert === cert.id}
                                onChange={(e) => {
                                  // Copiar la lista ANTES de vaciar el input (FileList es una vista
                                  // viva). Vaciarlo permite volver a elegir el mismo archivo tras un error.
                                  const files = Array.from(e.target.files ?? [])
                                  e.target.value = ''
                                  if (files.length) handleUploadArchivo(eq.id, cert.id, files)
                                }} />
                            </label>
                          )}
                        </div>
                      </div>
                    )}

                    {isEditing && renderForm(eq.id, 'Guardar', 'px-4 py-4')}
                  </div>
                )
              })}
            </div>

            {isAddingHere && canEdit && (
              <div className="bg-card rounded-lg border border-primary/30">
                {renderForm(eq.id, 'Agregar', 'p-4', 'Nuevo certificado')}
              </div>
            )}

            {canEdit && (
              <div className="mt-3 text-right">
                <button
                  onClick={() => handleDeleteEquipo(eq)}
                  className="text-xs text-muted-foreground hover:text-danger transition-colors"
                >
                  Eliminar {unidad}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="mb-6 space-y-6">
      {maquinaria && (
        <>
          <datalist id="documentos-maquina">{DOCUMENTOS_MAQUINA.map((d) => <option key={d} value={d} />)}</datalist>
          {canEdit && (creandoItemEn ? renderItemForm(editandoItem ? 'Editar la máquina' : 'Nueva máquina') : (
            <div className="flex justify-end">
              <Button onClick={() => abrirAltaItem('Maquinaria')}>Agregar máquina</Button>
            </div>
          ))}
          {equipos.length === 0 && !creandoItemEn && (
            <div className="rounded-2xl border border-dashed border-border bg-card px-5 py-6 text-center text-sm text-muted-foreground">
              Todavía no hay máquinas cargadas.
            </div>
          )}
        </>
      )}

      {nombresSecciones.map((nombre) => {
        const items = equipos.filter((e) => (e.categoria || 'Equipos de medición') === nombre)
        const agregandoAca = !maquinaria && creandoItemEn === nombre

        return (
          <div key={nombre}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold text-foreground">{nombre}</h2>
              {canEdit && !maquinaria && !agregandoAca && (
                <button
                  onClick={() => abrirAltaItem(nombre)}
                  className="text-xs font-medium text-primary hover:text-primary bg-primary/10 hover:bg-primary/20 px-2.5 py-1 rounded-lg transition-colors"
                >
                  + Agregar ítem
                </button>
              )}
            </div>

            <div className="space-y-2">
              {agregandoAca && canEdit && renderItemForm(editandoItem ? 'Editar el ítem' : `Nuevo ítem en ${nombre}`)}

              {items.map((eq) => renderEquipoCard(eq))}

              {items.length === 0 && !agregandoAca && (
                <div className="bg-card rounded-xl border border-dashed border-border px-5 py-6 text-center">
                  <p className="text-sm text-muted-foreground">
                    Sin ítems en esta sección.{canEdit && ' Agregá el primero con "+ Agregar ítem".'}
                  </p>
                  {canEdit && secciones.some((s) => s.nombre === nombre) && (
                    <button
                      onClick={() => handleEliminarSeccion(nombre)}
                      className="mt-2 text-xs text-muted-foreground hover:text-danger transition-colors"
                    >
                      Eliminar sección
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )
      })}

      {canEdit && !maquinaria && (
        nuevaSeccionOpen ? (
          <form
            onSubmit={(e) => { e.preventDefault(); handleCrearSeccion() }}
            onKeyDown={escCancela(() => { setNuevaSeccionOpen(false); setNombreSeccion('') })}
            className="bg-card rounded-xl border border-primary/30 p-4"
          >
            <p className="text-sm font-medium text-foreground mb-3">Nueva sección</p>
            <div className="flex flex-wrap items-end gap-2">
              <div className="flex-1 min-w-[220px]">
                <label className="block text-xs font-medium text-foreground mb-1">Título de la sección</label>
                <input
                  type="text"
                  list="secciones-sugeridas"
                  value={nombreSeccion}
                  onChange={(e) => setNombreSeccion(e.target.value)}
                  className={inputCls}
                  placeholder="Ej: Matafuegos"
                  autoFocus
                />
                <datalist id="secciones-sugeridas">
                  {SECCIONES_SUGERIDAS.filter((s) => !nombresSecciones.includes(s)).map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>
              <button
                type="submit"
                disabled={savingSeccion || !nombreSeccion.trim()}
                className="bg-primary hover:bg-primary-hover disabled:opacity-50 text-primary-foreground text-xs font-medium px-4 py-2 rounded-[10px] active:scale-[0.97]"
              >
                {savingSeccion ? 'Creando...' : 'Crear sección'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setNuevaSeccionOpen(false)
                  setNombreSeccion('')
                }}
                className="text-xs text-muted-foreground px-3 py-2"
              >
                Cancelar
              </button>
            </div>
          </form>
        ) : (
          <button
            onClick={() => setNuevaSeccionOpen(true)}
            className="w-full rounded-xl border border-dashed border-border px-5 py-3 text-sm font-medium text-muted-foreground hover:border-primary/40 hover:text-primary transition-colors"
          >
            + Nueva sección (ej: Matafuegos, Herramientas…)
          </button>
        )
      )}
    </div>
  )

  /** Un campo de texto del formulario de ítem / máquina. */
  function campo(clave: keyof typeof ITEM_EMPTY, rotulo: string, ejemplo?: string, extra: InputHTMLAttributes<HTMLInputElement> = {}) {
    return (
      <div>
        <label htmlFor={`item-${clave}`} className="block text-xs font-medium text-foreground mb-1">{rotulo}</label>
        <input
          id={`item-${clave}`}
          type="text"
          value={itemForm[clave]}
          onChange={(e) => setItemForm((f) => ({ ...f, [clave]: e.target.value }))}
          className={inputCls}
          placeholder={ejemplo ? `Ej: ${ejemplo}` : undefined}
          {...extra}
        />
      </div>
    )
  }

  function lista(clave: 'categoria' | 'combustible' | 'titularidad', rotulo: string, opciones: readonly { valor: string; texto: string }[], extra: SelectHTMLAttributes<HTMLSelectElement> = {}) {
    return (
      <div>
        <label htmlFor={`item-${clave}`} className="block text-xs font-medium text-foreground mb-1">{rotulo}</label>
        <select
          id={`item-${clave}`}
          value={itemForm[clave]}
          onChange={(e) => setItemForm((f) => ({ ...f, [clave]: e.target.value }))}
          className={inputCls}
          {...extra}
        >
          <option value="">Elegir…</option>
          {opciones.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
        </select>
      </div>
    )
  }

  /** Alta y edición de un ítem; en Maquinaria, la ficha completa. */
  function renderItemForm(titulo: string) {
    const enviar = editandoItem ? 'Guardar cambios' : `Agregar ${unidad}`
    const igual = (o: string) => ({ valor: o, texto: o })
    return (
      <form
        // Pasar de editar una a otra remonta el formulario: el foco lo vuelve a traer a la vista.
        key={editandoItem ?? 'alta'}
        onSubmit={(e) => { e.preventDefault(); if (editandoItem) handleGuardarItem(); else handleCrearItem() }}
        onKeyDown={escCancela(cerrarAltaItem)}
        className={clsx('bg-card border border-primary/30 p-4', maquinaria ? 'rounded-2xl shadow-tarjeta' : 'rounded-xl')}
      >
        <p className="text-sm font-medium text-foreground mb-3">{titulo}</p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {maquinaria ? (
            <>
              {lista('categoria', 'Tipo de máquina', TIPOS_MAQUINA.map((t) => ({ valor: t.categoria, texto: t.nombre })), { autoFocus: true })}
              {campo('nombre', 'Nombre', tipoMaquina(itemForm.categoria)?.ejemplo ?? 'Barredora 1')}
              {campo('ubicacion', 'Ubicación', 'Depósito')}
              {campo('marca', 'Marca')}
              {campo('modelo', 'Modelo')}
              {campo('anio', 'Año', undefined, { inputMode: 'numeric' })}
              {campo('numero_serie', 'N° de serie o chasis')}
              {campo('numero_motor', 'N° de motor')}
              {campo('dominio', 'Patente')}
              {lista('combustible', 'Combustible', COMBUSTIBLES.map(igual))}
              {campo('horometro', 'Horómetro (horas)', undefined, { inputMode: 'decimal' })}
              {lista('titularidad', 'Titularidad', TITULARIDADES.map(igual))}
              <div className="md:col-span-3">
                <label htmlFor="item-descripcion" className="block text-xs font-medium text-foreground mb-1">Observaciones</label>
                <textarea
                  id="item-descripcion"
                  rows={2}
                  value={itemForm.descripcion}
                  onChange={(e) => setItemForm((f) => ({ ...f, descripcion: e.target.value }))}
                  className={inputCls}
                />
              </div>
            </>
          ) : (
            <>
              {campo('nombre', 'Nombre / identificador', 'Matafuego ABC 5kg — Galpón', { autoFocus: true })}
              {campo('tipo', 'Tipo / marca', 'ABC / CO2 (opcional)')}
              {campo('numero_serie', 'N° de serie', undefined, { placeholder: 'Opcional' })}
            </>
          )}
        </div>
        <div className="flex gap-2 mt-3">
          <button
            type="submit"
            disabled={savingItem || !itemForm.nombre.trim() || (maquinaria && !itemForm.categoria)}
            className="bg-primary hover:bg-primary-hover disabled:opacity-50 text-primary-foreground text-xs font-medium px-4 py-2 rounded-[10px] active:scale-[0.97]"
          >
            <Etiquetas actual={savingItem ? 'Guardando...' : enviar} todas={['Guardando...', enviar]} />
          </button>
          <button type="button" onClick={cerrarAltaItem} className="text-xs text-muted-foreground px-3 py-2">
            Cancelar
          </button>
        </div>
      </form>
    )
  }

  function renderForm(equipoId: string, textoBoton: string, className: string, titulo?: string) {
    return (
      <form
        ref={formRef}
        onSubmit={(e) => { e.preventDefault(); handleSave(equipoId) }}
        onKeyDown={escCancela(cancelarForm)}
        className={clsx('scroll-mt-6', className)}
      >
        {titulo && <p className="text-sm font-medium text-foreground mb-3">{titulo}</p>}
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <label className="block text-xs font-medium text-foreground mb-1">Tipo de certificado</label>
            <select
              value={form.tipo_id}
              onChange={(e) => setForm((f) => ({ ...f, tipo_id: e.target.value }))}
              className={inputCls}
            >
              <option value="">Seleccionar...</option>
              {tiposCertificado.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nombre}
                </option>
              ))}
              <option value="otro">Otro (especificar)</option>
            </select>
          </div>

          {form.tipo_id === 'otro' && (
            <div className="col-span-2">
              <label className="block text-xs font-medium text-foreground mb-1">Nombre del certificado</label>
              <input
                type="text"
                value={form.tipo_nombre_custom}
                onChange={(e) => setForm((f) => ({ ...f, tipo_nombre_custom: e.target.value }))}
                className={inputCls}
                list={maquinaria ? 'documentos-maquina' : undefined}
                placeholder={maquinaria ? 'Ej: Seguro Técnico' : 'Ej: Recarga anual'}
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-foreground mb-1">Vencimiento</label>
            <input
              type="date"
              value={form.fecha_vencimiento}
              onChange={(e) => setForm((f) => ({ ...f, fecha_vencimiento: e.target.value }))}
              className={inputCls}
            />
            {!form.fecha_vencimiento && <p className="mt-1 text-[11px] text-warning">{AVISO_SIN_VENCIMIENTO}</p>}
          </div>

          <div>
            <label className="block text-xs font-medium text-foreground mb-1">Alerta, días antes</label>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={ALERTA_DIAS_MAX}
              value={form.alerta_dias}
              onChange={(e) => setForm((f) => ({ ...f, alerta_dias: e.target.value }))}
              className={inputCls}
            />
          </div>

          <div className="col-span-2">
            <label className="block text-xs font-medium text-foreground mb-1">Notas</label>
            <input
              type="text"
              value={form.notas}
              onChange={(e) => setForm((f) => ({ ...f, notas: e.target.value }))}
              className={inputCls}
              placeholder="Información adicional..."
            />
          </div>
        </div>
        <div className="flex gap-2 mt-3">
          <button
            type="submit"
            disabled={saving || !form.tipo_id}
            className="bg-primary hover:bg-primary-hover disabled:opacity-50 text-primary-foreground text-xs font-medium px-4 py-2 rounded-[10px] active:scale-[0.97]"
          >
            <Etiquetas actual={saving ? 'Guardando...' : textoBoton} todas={['Guardando...', textoBoton]} />
          </button>
          <button type="button" onClick={cancelarForm} className="text-xs text-muted-foreground px-3 py-2">
            Cancelar
          </button>
        </div>
      </form>
    )
  }
}
