'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { ArrowsClockwise, CheckCircle, PaperPlaneTilt, PencilSimple, WarningCircle } from '@phosphor-icons/react'
import { Monograma } from '@/components/ui/monograma'
import { coincide } from '@/lib/texto'
import { mensajeError } from '@/lib/errores'
import { fmtFechaAR } from '@/lib/fechas-ar'
import { nombreDePila, rotuloPeriodo, rotuloTipo } from '@/modules/recibos/reglas'
import { TANDA } from '@/modules/recibos/onboarding-servidor'
import { estadoAviso, puedeAvisar, puedeReenviar, resumenAvisos, type ConRecibos, type EstadoAviso } from '@/modules/recibos/aviso'
import { cn } from '@/lib/utils'
import ContactoHoja from './ContactoHoja'

/**
 * "Enviar recibos": quién tiene recibos cargados para firmar, a quién ya le
 * llegó el aviso y quién ya firmó.
 *
 * Los recibos los sube el lector desde la PC de sueldos; esta pantalla NO
 * carga nada. El aviso sale recién cuando alguien lo manda desde acá, después
 * de revisar lo cargado (ver modules/recibos/aviso.ts).
 *
 * A quien ya tiene el mail y no entró al link se le puede REENVIAR desde el
 * día siguiente (filtro "No entraron"): "Elegir a todos" tilda los reenvíos
 * solo en ese filtro y en "Mail enviado", nunca mezclados con los nuevos.
 *
 * Misma mecánica que la pestaña Firmas: tandas de {@link TANDA}, confirmación
 * en el lugar, y lo que se manda sale de la lista entera, no de lo filtrado.
 */

const ESTILO: Record<EstadoAviso, { label: string; clase: string; punto: string }> = {
  firmo:   { label: 'Firmó',          clase: 'bg-success-subtle text-success-text', punto: 'bg-success' },
  avisado: { label: 'Mail enviado',   clase: 'bg-accent text-accent-foreground',    punto: 'bg-primary' },
  error:   { label: 'No salió',       clase: 'bg-danger-subtle text-danger-text',   punto: 'bg-danger' },
  falta:   { label: 'Faltan datos',   clase: 'bg-warning-subtle text-warning-text', punto: 'bg-warning' },
  listo:   { label: 'Sin enviar',     clase: 'bg-muted text-texto-2',               punto: 'bg-muted-foreground/40' },
}

function Pastilla({ estado }: { estado: EstadoAviso }) {
  const s = ESTILO[estado]
  return (
    <span className={cn('inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-medium', s.clase)}>
      <span className={cn('size-1.5 shrink-0 rounded-full', s.punto)} />
      {s.label}
    </span>
  )
}

const FILTROS = [
  { key: 'todos', label: 'Todos' },
  { key: 'listo', label: 'Sin enviar' },
  { key: 'avisado', label: 'Mail enviado' },
  { key: 'noEntraron', label: 'No entraron' },
  { key: 'firmo', label: 'Firmó' },
  { key: 'falta', label: 'Faltan datos' },
] as const
type Filtro = (typeof FILTROS)[number]['key']

const nombreCompleto = (c: ConRecibos) => `${c.apellido ?? ''} ${c.nombre}`.trim()

/** Primer aviso o reenvío: lo mismo que acepta /api/recibos/aviso. */
const enviable = (c: ConRecibos) => puedeAvisar(c) || puedeReenviar(c)

/** En estos filtros "Elegir a todos" tilda reenvíos; en el resto, avisos nuevos. */
const FILTROS_DE_REENVIO: Filtro[] = ['avisado', 'noEntraron']

/** "Sueldo mensual · Noviembre 2026" y, si hay más, "+1". */
function Recibos({ c }: { c: ConRecibos }) {
  if (c.pendientes.length === 0) {
    return <span>{c.firmados === 1 ? '1 firmado' : `${c.firmados} firmados`}</span>
  }
  const [primero, ...resto] = c.pendientes
  return (
    <span>
      {rotuloTipo(primero!.tipo)} · {rotuloPeriodo(primero!.periodo)}
      {resto.length > 0 && <span className="ml-1.5 text-xs font-medium text-texto-2">+{resto.length}</span>}
    </span>
  )
}

export default function RecibosClient({ lista, canal }: { lista: ConRecibos[]; canal: boolean }) {
  const router = useRouter()
  const [busqueda, setBusqueda] = useState('')
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [elegidos, setElegidos] = useState<Set<string>>(new Set())
  const [confirmando, setConfirmando] = useState(false)
  const [progreso, setProgreso] = useState<{ hechos: number; total: number } | null>(null)
  const [editando, setEditando] = useState<ConRecibos | null>(null)

  const nums = useMemo(() => resumenAvisos(lista), [lista])
  const enviando = progreso !== null

  const visibles = useMemo(
    () =>
      lista.filter((c) => {
        const e = estadoAviso(c)
        const pasa =
          filtro === 'todos' ||
          e === filtro ||
          (filtro === 'listo' && e === 'error') ||
          (filtro === 'noEntraron' && e === 'avisado' && !c.entroAt)
        return pasa && coincide(busqueda, nombreCompleto(c), c.empresa, c.email)
      }),
    [lista, filtro, busqueda]
  )

  const elegibles = useMemo(
    () => visibles.filter(FILTROS_DE_REENVIO.includes(filtro) ? (c) => puedeReenviar(c) : puedeAvisar),
    [visibles, filtro]
  )
  const todosElegidos = elegibles.length > 0 && elegibles.every((c) => elegidos.has(c.id))

  // ★ Lo que se MANDA sale de la lista entera, no de lo que se ve (mismo
  // motivo que en la pestaña Firmas): buscar un apellido después de tildar a
  // todos no puede dejar a los demás afuera sin avisar.
  const aEnviar = useMemo(() => lista.filter((c) => elegidos.has(c.id) && enviable(c)), [lista, elegidos])
  const reenvios = aEnviar.filter((c) => puedeReenviar(c)).length
  const soloReenvios = aEnviar.length > 0 && reenvios === aEnviar.length
  const ocultos = aEnviar.length - aEnviar.filter((c) => visibles.includes(c)).length

  function alternarTodos() {
    setElegidos((p) => {
      const s = new Set(p)
      if (todosElegidos) elegibles.forEach((c) => s.delete(c.id))
      else elegibles.forEach((c) => s.add(c.id))
      return s
    })
  }

  function alternar(id: string) {
    setElegidos((p) => {
      const s = new Set(p)
      if (s.has(id)) s.delete(id)
      else s.add(id)
      return s
    })
  }

  async function enviar() {
    const ids = aEnviar.map((c) => c.id)
    setConfirmando(false)
    setProgreso({ hechos: 0, total: ids.length })

    let enviados = 0
    const fallaron: string[] = []
    try {
      for (let i = 0; i < ids.length; i += TANDA) {
        const trozo = ids.slice(i, i + TANDA)
        const res = await fetch('/api/recibos/aviso', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: trozo }),
        })
        const json = await res.json().catch(() => null)
        if (!res.ok) throw new Error(json?.error ?? `El servidor respondió ${res.status}`)
        if (!json) throw new Error('El servidor contestó algo que no se entiende.')

        enviados += json.enviados ?? 0
        for (const r of json.resultados ?? []) {
          if (r.estado !== 'enviado') {
            const quien = lista.find((c) => c.id === r.id)
            fallaron.push(`${quien ? nombreDePila(quien.nombre) + ' ' + (quien.apellido ?? '') : 'alguien'}: ${r.motivo}`)
          }
        }
        setProgreso({ hechos: Math.min(i + TANDA, ids.length), total: ids.length })
      }

      if (fallaron.length === 0) {
        toast.success(enviados === 1 ? 'Se mandó 1 mail.' : `Se mandaron ${enviados} mails.`)
      } else {
        toast.warning(
          `Salieron ${enviados} de ${ids.length}. No salieron: ${fallaron.slice(0, 3).join(' · ')}` +
            (fallaron.length > 3 ? ` y ${fallaron.length - 3} más.` : '.')
        )
      }
    } catch (e) {
      toast.error(`Se cortó el envío después de ${enviados}. ${mensajeError(e, 'mandar los mails')}`)
    } finally {
      setProgreso(null)
      setElegidos(new Set())
      router.refresh()
    }
  }

  if (lista.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-card px-5 py-10 text-center shadow-tarjeta">
        <p className="text-base font-semibold tracking-tight">Todavía no hay recibos cargados</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Se cargan desde la PC de sueldos con el ícono “Cargar recibos”.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-y-3 rounded-2xl border border-border bg-card px-5 py-3 shadow-tarjeta sm:grid-cols-4 sm:divide-x sm:divide-border">
        {[
          { n: nums.firmaron, t: 'Firmaron', c: 'text-success' },
          { n: nums.avisados, t: 'Mail enviado', c: 'text-foreground' },
          { n: nums.sinAvisar, t: 'Sin enviar', c: 'text-foreground' },
          { n: nums.sinDatos, t: 'Faltan datos', c: nums.sinDatos ? 'text-warning' : 'text-foreground' },
        ].map((k) => (
          <div key={k.t} className="sm:px-5 sm:first:pl-0 sm:last:pr-0">
            <p className={cn('text-2xl leading-tight font-semibold tabular-nums tracking-tight', k.c)}>{k.n}</p>
            <p className="text-sm text-muted-foreground">{k.t}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5 rounded-[12px] bg-muted p-1">
          {FILTROS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFiltro(f.key)}
              className={cn(
                'h-8 rounded-[9px] px-3 text-sm font-medium transition-colors',
                filtro === f.key ? 'bg-card text-foreground shadow-sm' : 'text-texto-2 hover:text-foreground'
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
        <input
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar por nombre o empresa"
          aria-label="Buscar"
          className="min-h-10 min-w-[220px] flex-1 rounded-[10px] border border-input bg-card px-3 py-2 text-sm focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/15"
        />
      </div>

      <div className="rounded-2xl border border-border bg-card shadow-tarjeta md:overflow-x-auto">
        <table className="w-full text-sm max-md:block md:min-w-[720px]">
          <thead className="max-md:block max-md:border-b max-md:border-border">
            <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground max-md:flex max-md:items-center max-md:border-0">
              <th className="w-10 px-4 py-2">
                <input
                  type="checkbox"
                  checked={todosElegidos}
                  onChange={alternarTodos}
                  disabled={enviando || elegibles.length === 0}
                  aria-label="Elegir a todos los que se pueden mandar"
                  className="size-4 accent-[var(--primary)]"
                />
              </th>
              <th className="px-2 py-2 max-md:font-normal">Persona<span className="md:hidden"> · elegir a todos</span></th>
              <th className="px-3 py-2 max-md:hidden">Empresa</th>
              <th className="px-3 py-2 max-md:hidden">Para firmar</th>
              <th className="px-3 py-2 max-md:hidden">Estado</th>
              <th className="w-10 px-3 py-2 max-md:hidden"><span className="sr-only">Editar</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border max-md:block">
            {visibles.map((c) => {
              const estado = estadoAviso(c)
              const elegible = enviable(c)
              return (
                <tr key={c.id} className={cn('max-md:grid max-md:grid-cols-[auto_minmax(0,1fr)_auto] max-md:items-center max-md:gap-x-2 max-md:gap-y-0.5 max-md:py-2 max-md:pr-4 [&>td]:max-md:py-0', elegidos.has(c.id) && 'bg-accent/40')}>
                  <td className="px-4 py-2 max-md:row-span-2">
                    <input
                      type="checkbox"
                      checked={elegidos.has(c.id)}
                      onChange={() => alternar(c.id)}
                      disabled={!elegible || enviando}
                      aria-label={`Mandarle los recibos a ${nombreCompleto(c)}`}
                      className="size-4 accent-[var(--primary)] disabled:opacity-30"
                    />
                  </td>
                  <td className="px-2 py-2 max-md:col-start-2 max-md:row-start-1 max-md:min-w-0 max-md:px-0">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Monograma nombre={nombreCompleto(c)} size="sm" redondo />
                      <span className="truncate font-medium">{nombreCompleto(c)}</span>
                      {!c.activo && <span className="shrink-0 text-xs text-muted-foreground">De baja</span>}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-muted-foreground max-md:hidden">{c.empresa}</td>
                  <td className="px-3 py-2 text-muted-foreground max-md:col-start-2 max-md:row-start-2 max-md:truncate max-md:px-0 max-md:text-xs">
                    <span className="md:hidden">{c.empresa} · </span>
                    <Recibos c={c} />
                  </td>
                  <td className="px-3 py-2 max-md:col-start-3 max-md:row-start-1 max-md:justify-self-end max-md:px-0">
                    <Pastilla estado={estado} />
                    {estado === 'avisado' && c.avisadoAt && (
                      <p className={cn('mt-1 whitespace-nowrap text-xs', c.entroAt ? 'text-muted-foreground' : 'text-warning-text')}>
                        {fmtFechaAR(c.avisadoAt)} · {c.entroAt ? `entró el ${fmtFechaAR(c.entroAt)}` : 'no entró'}
                      </p>
                    )}
                    {estado === 'avisado' && !elegible && c.email && c.tieneCuil && (
                      <p className="mt-0.5 whitespace-nowrap text-xs text-muted-foreground">Se puede reenviar mañana</p>
                    )}
                    {estado === 'error' && <p className="mt-1 text-xs text-muted-foreground">{c.error}</p>}
                    {estado === 'falta' && (
                      <p className="mt-1 text-xs text-warning-text">{!c.email ? 'Sin mail' : 'Sin CUIL'}</p>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right max-md:col-start-3 max-md:row-start-2 max-md:justify-self-end max-md:px-0">
                    <button
                      type="button"
                      onClick={() => setEditando(c)}
                      disabled={enviando}
                      aria-label={`Editar el mail y el CUIL de ${nombreCompleto(c)}`}
                      className="inline-flex size-8 items-center justify-center rounded-[10px] border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
                    >
                      <PencilSimple size={16} />
                    </button>
                  </td>
                </tr>
              )
            })}
            {visibles.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-sm text-muted-foreground max-md:block">
                  No hay nadie con ese filtro.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {(aEnviar.length > 0 || enviando) && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-card/95 px-4 py-3 shadow-flotante backdrop-blur md:px-7">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
            {enviando ? (
              <>
                <p className="text-sm text-texto-2">
                  Mandando… <span className="font-semibold tabular-nums">{progreso.hechos}</span> de{' '}
                  <span className="tabular-nums">{progreso.total}</span>
                </p>
                <div className="h-1.5 w-40 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-[width]"
                    style={{ width: `${Math.round((progreso.hechos / Math.max(progreso.total, 1)) * 100)}%` }}
                  />
                </div>
              </>
            ) : confirmando ? (
              <>
                <p className="flex items-center gap-2 text-sm font-medium">
                  <WarningCircle className="size-[18px] text-warning" weight="fill" />
                  {soloReenvios
                    ? `Se le reenvía el aviso a ${aEnviar.length} ${aEnviar.length === 1 ? 'persona' : 'personas'}, con un link nuevo. ¿Va?`
                    : `Les llega el aviso para firmar a ${aEnviar.length} ${aEnviar.length === 1 ? 'persona' : 'personas'}${reenvios ? ` (${reenvios} de nuevo)` : ''}. ¿Va?`}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmando(false)}
                    className="h-10 rounded-[10px] border border-border-strong bg-card px-4 text-sm font-semibold text-foreground hover:bg-muted"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={enviar}
                    className="h-10 rounded-[10px] bg-primary px-4 text-sm font-semibold text-primary-foreground transition-[background-color,transform] hover:bg-primary-hover active:scale-[0.97]"
                  >
                    {soloReenvios ? 'Sí, reenviar' : 'Sí, enviar'}
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="flex items-center gap-2 text-sm text-texto-2">
                  <CheckCircle className="size-[18px] text-primary" weight="fill" />
                  {aEnviar.length} {aEnviar.length === 1 ? 'elegida' : 'elegidas'}
                  {ocultos > 0 && <span className="text-muted-foreground">({ocultos} fuera de lo que estás viendo)</span>}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setElegidos(new Set())}
                    className="h-10 rounded-[10px] border border-border-strong bg-card px-4 text-sm font-semibold text-foreground hover:bg-muted"
                  >
                    Deseleccionar
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmando(true)}
                    disabled={!canal}
                    className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-primary px-4 text-sm font-semibold text-primary-foreground transition-[background-color,transform] hover:bg-primary-hover disabled:opacity-50 active:scale-[0.97]"
                  >
                    {soloReenvios ? (
                      <ArrowsClockwise className="size-[18px]" weight="bold" />
                    ) : (
                      <PaperPlaneTilt className="size-[18px]" weight="bold" />
                    )}
                    {soloReenvios ? 'Reenviar' : 'Enviar recibos'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {editando && (
        <ContactoHoja
          persona={editando}
          onCerrar={() => setEditando(null)}
          onGuardado={() => {
            setEditando(null)
            router.refresh()
          }}
        />
      )}
    </div>
  )
}
