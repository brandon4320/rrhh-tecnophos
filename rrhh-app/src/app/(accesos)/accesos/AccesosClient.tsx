'use client'

// Planilla de accesos de la intranet: la maqueta aprobada (maquetas/intranet-accesos) sobre la
// base. Cada cambio se ve al instante y se guarda solo (400 ms quieto, por persona, en orden).
// Si otro (Agus / Brandon) cambió a la misma persona, el guardado vuelve con `conflicto`: se carga
// lo último y se avisa, nunca se pisa a ciegas. Al volver a la pestaña (y cada minuto) se recarga
// lo de los demás. NO cambia el permiso real de nadie: es una planilla.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import {
  Broom, Bug, CaretLeft, CaretRight, ClipboardText, CloudArrowUp, CloudCheck, Cube, Handshake, Info,
  MagnifyingGlass, PencilSimple, Plus, Table, UsersThree, Warning, type Icon,
} from '@phosphor-icons/react'
import { cn } from '@/lib/utils'
import { coincide } from '@/lib/texto'
import { mensajeError } from '@/lib/errores'
import { Button } from '@/components/ui/button'
import { ROLES_PLANILLA, SISTEMAS, type Nivel, type RolPlanilla, type Sistema } from '@/modules/accesos/catalogo'
import {
  alcanceDe, alternarSistema, celdaFija, conAlcance, conExtra, conFuncion, conRol, cuentaSistemas, efectivo,
  sistemaOn, tiene, todoOSoloVer, type Marcado,
} from '@/modules/accesos/reglas'
import type { PersonaAccesos } from '@/modules/accesos/db'
import { agregarPersona, guardarPersona, leerPersonas } from './acciones'
import { Avatar, Casilla, Chip, Interruptor } from './piezas'
import { HojaPersona } from './HojaPersona'
import { Resumen } from './Resumen'

const ICONOS: Record<Sistema['icono'], Icon> = { UsersThree, Handshake, Cube, Broom, ClipboardText, Bug }

type Cambios = Parameters<typeof guardarPersona>[2]
type Estado = 'quieto' | 'guardando' | 'guardado' | 'error'

const ESPERA = 400
const RECARGA_MS = 60_000

export default function AccesosClient({ inicial }: { inicial: PersonaAccesos[] }) {
  const [personas, setPersonas] = useState(inicial)
  const [selId, setSelId] = useState<string | null>(inicial[0]?.id ?? null)
  const [q, setQ] = useState('')
  const [estado, setEstado] = useState<Estado>('quieto')
  const [resumen, setResumen] = useState(false)
  const [hoja, setHoja] = useState<null | 'nueva' | 'editar'>(null)

  // ── Motor de guardado ──
  const personasRef = useRef(personas)
  useEffect(() => { personasRef.current = personas })
  const versiones = useRef(new Map<string, number>())
  const pendientes = useRef(new Map<string, Cambios>())
  const timers = useRef(new Map<string, number>())
  const enVuelo = useRef(new Map<string, Promise<void>>())
  const fallo = useRef(false)

  const ocupada = (id: string) => pendientes.current.has(id) || timers.current.has(id) || enVuelo.current.has(id)

  const actualizarEstado = useCallback(() => {
    if (fallo.current) return setEstado('error')
    const algo = pendientes.current.size + timers.current.size + enVuelo.current.size
    setEstado(algo ? 'guardando' : 'guardado')
  }, [])

  const enviar = useCallback((id: string) => {
    const t = timers.current.get(id)
    if (t) window.clearTimeout(t)
    timers.current.delete(id)
    const anterior = enVuelo.current.get(id) ?? Promise.resolve()
    const p = anterior.then(async () => {
      const cambios = pendientes.current.get(id)
      if (!cambios) return
      pendientes.current.delete(id)
      const version = versiones.current.get(id) ?? personasRef.current.find((x) => x.id === id)?.version ?? 1
      let r: Awaited<ReturnType<typeof guardarPersona>>
      try {
        r = await guardarPersona(id, version, cambios)
      } catch (e) {
        r = { error: mensajeError(e, 'guardar') }
      }
      if ('ok' in r) {
        fallo.current = false
        const srv = r.persona
        versiones.current.set(id, srv.version)
        const masCambios = pendientes.current.has(id) || timers.current.has(id)
        setPersonas((ps) =>
          ps
            .map((x) => (x.id !== id ? x : masCambios ? { ...x, version: srv.version, updated_at: srv.updated_at, actualizado_por_nombre: srv.actualizado_por_nombre } : srv))
            .filter((x) => x.activo)
        )
      } else if ('conflicto' in r) {
        const srv = r.conflicto
        const t2 = timers.current.get(id)
        if (t2) window.clearTimeout(t2)
        timers.current.delete(id)
        pendientes.current.delete(id)
        versiones.current.set(id, srv.version)
        setPersonas((ps) => ps.map((x) => (x.id === id ? srv : x)).filter((x) => x.activo))
        toast.warning(`${srv.actualizado_por_nombre ?? 'Alguien'} cambió a ${srv.nombre} recién`, {
          description: 'Se cargó lo último que guardó. Revisá y volvé a marcar lo tuyo si hace falta.',
        })
      } else {
        // Se reintenta: lo que no se guardó vuelve a la cola (lo más nuevo manda).
        fallo.current = true
        pendientes.current.set(id, { ...cambios, ...pendientes.current.get(id) })
        toast.error(r.error)
      }
    })
    enVuelo.current.set(id, p)
    actualizarEstado()
    p.finally(() => {
      if (enVuelo.current.get(id) === p) enVuelo.current.delete(id)
      actualizarEstado()
    })
  }, [actualizarEstado])

  const programar = useCallback((id: string, cambios: Cambios, ya = false) => {
    pendientes.current.set(id, { ...pendientes.current.get(id), ...cambios })
    const t = timers.current.get(id)
    if (t) window.clearTimeout(t)
    if (ya) enviar(id)
    else timers.current.set(id, window.setTimeout(() => enviar(id), ESPERA))
    actualizarEstado()
  }, [enviar, actualizarEstado])

  function reintentar() {
    fallo.current = false
    for (const id of [...pendientes.current.keys()]) enviar(id)
    actualizarEstado()
  }

  // ── Lo de los demás: al volver a la pestaña y cada minuto ──
  const recargar = useCallback(async () => {
    if (document.visibilityState !== 'visible') return
    let r: Awaited<ReturnType<typeof leerPersonas>>
    try { r = await leerPersonas() } catch { return }
    if ('error' in r) return
    const locales = new Map(personasRef.current.map((p) => [p.id, p]))
    const nuevas = r.personas.map((s) => {
      const l = locales.get(s.id)
      if (l && (ocupada(s.id) || l.version > s.version)) return l
      versiones.current.set(s.id, s.version)
      return s
    })
    // Una que estoy tocando y otro quitó: la dejo hasta que su guardado diga qué pasó.
    for (const l of personasRef.current) if (ocupada(l.id) && !nuevas.some((n) => n.id === l.id)) nuevas.push(l)
    setPersonas(nuevas)
  }, [])

  useEffect(() => {
    const alVolver = () => { void recargar() }
    window.addEventListener('focus', alVolver)
    document.addEventListener('visibilitychange', alVolver)
    const cada = window.setInterval(alVolver, RECARGA_MS)
    return () => {
      window.removeEventListener('focus', alVolver)
      document.removeEventListener('visibilitychange', alVolver)
      window.clearInterval(cada)
    }
  }, [recargar])

  useEffect(() => {
    const avisar = (e: BeforeUnloadEvent) => {
      if (pendientes.current.size || timers.current.size || enVuelo.current.size) e.preventDefault()
    }
    window.addEventListener('beforeunload', avisar)
    return () => window.removeEventListener('beforeunload', avisar)
  }, [])

  // ── Selección ──
  const sel = personas.find((p) => p.id === selId) ?? personas[0] ?? null
  const idx = sel ? personas.indexOf(sel) : -1
  const visibles = useMemo(() => personas.filter((p) => coincide(q, p.nombre, p.login)), [personas, q])

  function elegir(id: string) {
    setSelId(id)
    window.scrollTo({ top: 0 })
  }

  function cambiar(fn: (m: Marcado) => Marcado) {
    if (!sel) return
    const marcado = fn(sel.marcado)
    if (marcado === sel.marcado) return
    setPersonas((ps) => ps.map((p) => (p.id === sel.id ? { ...p, marcado } : p)))
    programar(sel.id, { marcado })
  }

  function elegirRol(rol: RolPlanilla) {
    if (!sel || sel.marcado.rol === rol) return
    if (rol === 'admin' && !window.confirm('Administrador total puede cambiar los permisos de todos. ¿Seguro?')) return
    cambiar((m) => conRol(m, rol))
  }

  async function nueva(datos: { nombre: string; login: string }) {
    const r = await agregarPersona(datos.nombre, datos.login).catch((e) => ({ error: mensajeError(e, 'agregar') }))
    if ('error' in r) return r.error
    versiones.current.set(r.persona.id, r.persona.version)
    setPersonas((ps) => [...ps, r.persona])
    setQ('')
    elegir(r.persona.id)
    setHoja(null)
    return null
  }

  function editar(datos: { nombre: string; login: string; usuarios_hoy: string }) {
    if (!sel) return
    setPersonas((ps) => ps.map((p) => (p.id === sel.id ? { ...p, ...datos } : p)))
    programar(sel.id, datos, true)
    setHoja(null)
  }

  function quitar() {
    if (!sel) return
    const siguiente = personas[idx + 1] ?? personas[idx - 1] ?? null
    const quitada = sel
    setPersonas((ps) => ps.filter((p) => p.id !== quitada.id))
    setSelId(siguiente?.id ?? null)
    programar(quitada.id, { activo: false }, true)
    setHoja(null)
    toast.success(`${quitada.nombre} salió de la planilla`, {
      action: {
        label: 'Deshacer',
        onClick: () => {
          setPersonas((ps) => [...ps, { ...quitada, activo: true }].sort((a, b) => a.orden - b.orden))
          setSelId(quitada.id)
          programar(quitada.id, { activo: true }, true)
        },
      },
    })
  }

  // ── Pintar ──
  const indicador = (
    <div
      role="status"
      className={cn(
        'flex min-h-8 items-center gap-1.5 text-xs',
        estado === 'error' ? 'text-danger-text' : 'text-muted-foreground'
      )}
    >
      {estado === 'guardando' && <><CloudArrowUp size={15} aria-hidden />Guardando…</>}
      {estado === 'guardado' && <><CloudCheck size={15} className="text-success" aria-hidden />Guardado</>}
      {estado === 'quieto' && <><CloudCheck size={15} aria-hidden />Sin cambios</>}
      {estado === 'error' && (
        <>
          <Warning size={15} aria-hidden />
          No se guardó
          <button type="button" onClick={reintentar} className="ml-1 cursor-pointer font-medium underline underline-offset-2">Reintentar</button>
        </>
      )}
    </div>
  )

  return (
    <div className="px-4 pt-2 pb-28 md:px-7 md:pt-5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h1 className="text-2xl leading-tight font-medium tracking-[-0.025em]">Accesos</h1>
        {indicador}
      </div>

      <div className="mt-4 grid items-start gap-3 lg:grid-cols-[280px_minmax(0,1fr)]">
        {/* ── Personas ── */}
        <aside className="flex min-w-0 flex-col gap-2.5 rounded-2xl border border-border bg-card p-3 shadow-tarjeta lg:sticky lg:top-4 lg:max-h-[calc(100dvh-32px)]">
          <label className="flex h-10 items-center gap-2 rounded-[10px] border border-input bg-card px-3 focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/15">
            <MagnifyingGlass size={16} className="shrink-0 text-muted-foreground" aria-hidden />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar persona"
              autoComplete="off"
              aria-label="Buscar persona"
              className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-sm"
            />
          </label>
          <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 lg:flex-col lg:gap-0.5 lg:overflow-x-visible lg:overflow-y-auto">
            {visibles.map((p) => {
              const on = sel?.id === p.id
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => elegir(p.id)}
                  aria-current={on ? 'true' : undefined}
                  className={cn(
                    'flex shrink-0 cursor-pointer items-center gap-2.5 rounded-[10px] text-left transition-colors',
                    'max-lg:h-11 max-lg:border max-lg:border-border max-lg:pr-3 max-lg:pl-1.5',
                    'lg:w-full lg:p-2',
                    on ? 'bg-accent max-lg:border-transparent' : 'hover:bg-hover'
                  )}
                >
                  <Avatar nombre={p.nombre} rol={p.marcado.rol} />
                  <span className="min-w-0 lg:flex-1">
                    <span className="block truncate text-[13px] font-medium max-lg:max-w-[160px]">{p.nombre}</span>
                    <span className="block text-xs text-muted-foreground max-lg:hidden">{ROLES_PLANILLA[p.marcado.rol].nombre}</span>
                  </span>
                  <span className="font-mono text-[11px] text-muted-foreground tabular-nums max-lg:hidden">{cuentaSistemas(p.marcado)}/{SISTEMAS.length}</span>
                </button>
              )
            })}
            {visibles.length === 0 && <p className="px-2 py-3 text-sm text-muted-foreground">Nadie con ese nombre.</p>}
          </div>
          <Button variant="outline" onClick={() => setHoja('nueva')} className="w-full">
            <Plus size={16} aria-hidden />
            Agregar persona
          </Button>
        </aside>

        {/* ── Ficha de la persona ── */}
        {!sel ? (
          <div className="rounded-2xl border border-border bg-card px-5 py-10 text-center text-sm text-muted-foreground shadow-tarjeta">
            Todavía no hay nadie en la planilla.
          </div>
        ) : (
          <div className="flex min-w-0 flex-col gap-3">
            <section className="rounded-2xl border border-border bg-card p-4 shadow-tarjeta md:p-5">
              <div className="flex flex-wrap items-center gap-3">
                <Avatar nombre={sel.nombre} rol={sel.marcado.rol} grande />
                <div className="min-w-[180px] flex-1">
                  <h2 className="truncate text-xl leading-tight font-medium tracking-[-0.015em]">{sel.nombre}</h2>
                  {sel.login && <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground">{sel.login}</p>}
                </div>
                <div className="ml-auto flex items-center gap-1.5">
                  <Button variant="outline" size="icon" className="size-10 md:size-9" aria-label="Editar datos de la persona" title="Editar datos" onClick={() => setHoja('editar')}>
                    <PencilSimple size={16} aria-hidden />
                  </Button>
                  <Button variant="outline" size="icon" className="size-10 md:size-9" aria-label="Anterior" title="Anterior" disabled={idx <= 0} onClick={() => elegir(personas[idx - 1].id)}>
                    <CaretLeft size={16} aria-hidden />
                  </Button>
                  <Button variant="outline" size="icon" className="size-10 md:size-9" aria-label="Siguiente" title="Siguiente" disabled={idx >= personas.length - 1} onClick={() => elegir(personas[idx + 1].id)}>
                    <CaretRight size={16} aria-hidden />
                  </Button>
                  <Button onClick={() => setResumen(true)} aria-label="Ver resumen" className="max-sm:w-10 max-sm:px-0">
                    <Table size={16} aria-hidden />
                    <span className="max-sm:hidden">Ver resumen</span>
                  </Button>
                </div>
              </div>

              {sel.usuarios_hoy && (
                <p className="mt-3 text-xs text-muted-foreground">
                  <span className="font-medium text-texto-2">Usuarios de hoy que se cierran:</span> {sel.usuarios_hoy}
                </p>
              )}

              <div role="radiogroup" aria-label="Rol" className="mt-4 grid gap-2.5 sm:grid-cols-3">
                {(Object.keys(ROLES_PLANILLA) as RolPlanilla[]).map((k) => {
                  const on = sel.marcado.rol === k
                  return (
                    <button
                      key={k}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => elegirRol(k)}
                      className={cn(
                        'flex cursor-pointer items-start gap-2.5 rounded-[14px] border bg-card px-3.5 py-3 text-left transition-[border-color,box-shadow] duration-150',
                        on ? 'border-primary ring-[3px] ring-accent' : 'border-border hover:border-border-strong'
                      )}
                    >
                      <span aria-hidden className={cn('mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border-[1.5px]', on ? 'border-primary' : 'border-border-strong')}>
                        {on && <span className="size-2 rounded-full bg-primary" />}
                      </span>
                      <span>
                        <b className="block text-sm font-medium">{ROLES_PLANILLA[k].nombre}</b>
                        <span className="mt-0.5 block text-xs text-muted-foreground">{ROLES_PLANILLA[k].descripcion}</span>
                      </span>
                    </button>
                  )
                })}
              </div>

              {sel.marcado.rol === 'supervisor' && (
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 border-t border-divisor pt-2">
                  <ExtraSupervisor marcado={sel.marcado.soloVer} texto="Solo mirar: no carga ni edita nada" onCambio={(v) => cambiar((m) => conExtra(m, 'soloVer', v))} />
                  <ExtraSupervisor marcado={sel.marcado.recibos} texto="Ve los recibos de sueldo con montos" onCambio={(v) => cambiar((m) => conExtra(m, 'recibos', v))} />
                </div>
              )}

              {sel.actualizado_por_nombre && (
                <p className="mt-3 text-xs text-muted-foreground">
                  Último cambio: {sel.actualizado_por_nombre}, {fechaHora(sel.updated_at)}
                </p>
              )}
            </section>

            {celdaFija(sel.marcado) && (
              <div className="flex items-start gap-2.5 rounded-[14px] bg-accent px-3.5 py-3 text-[13px] text-accent-foreground">
                <Info size={18} className="mt-px shrink-0" aria-hidden />
                <span>
                  {sel.marcado.rol === 'admin'
                    ? 'Tiene todo marcado y puede cambiar los accesos de los demás.'
                    : 'Tiene todo marcado en todos los sistemas y empresas. Los recibos de sueldo dependen de la casilla de arriba.'}{' '}
                  Para elegir sistema por sistema, pasalo a «A medida».
                </span>
              </div>
            )}

            {SISTEMAS.map((s) => (
              <TarjetaSistema key={s.id} s={s} m={sel.marcado} cambiar={cambiar} />
            ))}
          </div>
        )}
      </div>

      <HojaPersona
        abierta={hoja !== null}
        modo={hoja ?? 'nueva'}
        persona={hoja === 'editar' ? sel : null}
        onCerrar={() => setHoja(null)}
        onAgregar={nueva}
        onGuardar={editar}
        onQuitar={quitar}
      />
      {resumen && <Resumen personas={personas} onCerrar={() => setResumen(false)} />}
    </div>
  )
}

function ExtraSupervisor({ marcado, texto, onCambio }: { marcado: boolean; texto: string; onCambio: (v: boolean) => void }) {
  return (
    <span className="-ml-2.5 inline-flex items-center text-sm">
      <Casilla marcada={marcado} etiqueta={texto} onCambio={onCambio} />
      <span aria-hidden>{texto}</span>
    </span>
  )
}

function TarjetaSistema({ s, m, cambiar }: { s: Sistema; m: Marcado; cambiar: (fn: (m: Marcado) => Marcado) => void }) {
  const on = sistemaOn(m, s)
  const fijo = celdaFija(m)
  const Ico = ICONOS[s.icono]
  const alcance = alcanceDe(m, s)
  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-tarjeta">
      <div className="flex flex-wrap items-center gap-3 px-4 py-3.5">
        <span className={cn('grid size-[34px] shrink-0 place-items-center rounded-[10px]', on ? 'bg-accent text-accent-foreground' : 'bg-muted text-texto-2')}>
          <Ico size={18} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <b className="block text-[15px] font-medium">{s.nombre}</b>
          <span className="block text-xs text-muted-foreground">{s.descripcion}</span>
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          {!fijo && on && (
            <>
              <Button variant="outline" size="sm" onClick={() => cambiar((x) => todoOSoloVer(x, s.id, 'editar'))}>Todo</Button>
              <Button variant="outline" size="sm" onClick={() => cambiar((x) => todoOSoloVer(x, s.id, 'ver'))}>Solo ver</Button>
            </>
          )}
          <span className="grid size-10 place-items-center">
            <Interruptor prendido={on} deshabilitado={fijo} etiqueta={`Entra a ${s.nombre}`} onCambio={() => cambiar((x) => alternarSistema(x, s.id))} />
          </span>
        </div>
      </div>

      {on && s.alcance && (
        <div role="group" aria-label={s.alcance.nombre} className="flex flex-wrap gap-2 px-4 pb-3 md:pl-[62px]">
          {s.alcance.opciones.map(([k, t]) => (
            <Chip key={k} texto={t} marcado={alcance.includes(k)} deshabilitado={fijo} onCambio={(v) => cambiar((x) => conAlcance(x, s.id, k, v))} />
          ))}
        </div>
      )}

      {on && (
        <div className="border-t border-divisor">
          <div className="grid h-8 grid-cols-[minmax(0,1fr)_56px_56px] items-center bg-muted px-4 text-[11px] tracking-[0.02em] text-muted-foreground md:grid-cols-[minmax(0,1fr)_72px_72px] md:pl-[62px]">
            <span>Función</span>
            <span className="justify-self-center">Ver</span>
            <span className="justify-self-center">Editar</span>
          </div>
          {s.funciones.map((fn) => {
            const dis = fijo
            const celda = (nivel: Nivel) =>
              tiene(fn, nivel) ? (
                <Casilla
                  marcada={efectivo(m, s, fn, nivel)}
                  deshabilitada={dis}
                  etiqueta={`${nivel === 'ver' ? 'Ver' : 'Editar'} ${fn.nombre}`}
                  onCambio={(v) => cambiar((x) => conFuncion(x, s.id, fn.id, nivel, v))}
                />
              ) : (
                <span className="text-xs text-muted-foreground/60" aria-label="No aplica">—</span>
              )
            return (
              <div key={fn.id} className="grid min-h-[42px] grid-cols-[minmax(0,1fr)_56px_56px] items-center border-t border-divisor px-4 hover:bg-hover md:grid-cols-[minmax(0,1fr)_72px_72px] md:pl-[62px]">
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 py-2 text-sm">
                  <span className="min-w-0">
                    {fn.nombre}
                    {fn.detalle && <small className="block text-xs text-muted-foreground">{fn.detalle}</small>}
                  </span>
                  {fn.sensible && <span className="rounded-md bg-danger-subtle px-1.5 py-px text-[11px] whitespace-nowrap text-danger-text">Sensible</span>}
                </div>
                <span className="justify-self-center">{celda('ver')}</span>
                <span className="justify-self-center">{celda('editar')}</span>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

function fechaHora(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(d)
}
