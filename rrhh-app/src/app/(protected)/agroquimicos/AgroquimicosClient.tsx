'use client'

import { useMemo, useState, type ReactNode } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  ArrowDown, ArrowUp, Bell, ListChecks, CheckCircle, ClockCountdown, Flask, MagnifyingGlass, Paperclip, Plus, Truck, WarningCircle, Wrench,
} from '@phosphor-icons/react'
import { cn } from '@/lib/utils'
import { coincide } from '@/lib/texto'
import { Button } from '@/components/ui/button'
import { hoyClave } from '@/modules/stock/reglas'
import {
  ESTADOS, TIPOS, calcularStock, cierresPorReferencia, codigoTrabajo, diasEntre, enCamino, enTrabajos, estadoMovimiento,
  estadoTrabajo, fmtCantidad, fmtFecha, fmtNumero, materialDeTrabajos, ordenarRecientes, pendientes, resumenMes, stockDe,
  sumaEn, textoBuscable, unidadDe, usadoDe, vigentes, FORMAS, formaDe,
  type AgroDeposito, type AgroMovimiento, type AgroProducto, type AgroTrabajo, type EstadoMovimiento, type FormaProducto, type TipoAlta,
  type TipoMovimiento,
} from '@/modules/agroquimicos/reglas'
import { inputCls, segBtn } from '../stock/estilos'
import MovimientoHoja from './MovimientoHoja'
import CerrarHoja from './CerrarHoja'
import DetalleHoja from './DetalleHoja'
import ProductosHoja from './ProductosHoja'
import ProductoHoja from './ProductoHoja'
import TrabajoHoja from './TrabajoHoja'
import CerrarTrabajoHoja from './CerrarTrabajoHoja'
import TrabajoDetalleHoja from './TrabajoDetalleHoja'

const PAGINA = 80
/** Un trabajo abierto hace más de esto pide cerrarse (va a "Requiere atención"). */
const DIAS_PARA_CERRAR = 7

interface Props {
  depositos: AgroDeposito[]
  /** Depósitos que esta persona opera (perfiles.agro_empresas). */
  mios: string[]
  productos: AgroProducto[]
  movimientos: AgroMovimiento[]
  trabajos: AgroTrabajo[]
  autores: Record<string, string>
}

type HojaAbierta =
  | { que: 'trabajo'; trabajo: AgroTrabajo | null; producto?: string }
  | { que: 'cerrar'; trabajo: AgroTrabajo }
  | { que: 'mov'; tipos: TipoAlta[]; titulo: string; producto?: string; todos?: boolean }
  | { que: 'recibir'; mov: AgroMovimiento }
  | null

/**
 * Agroquímicos (opción A de la demo, 24/12/2026): los TRABAJOS al frente. Arriba lo que pide
 * una acción, después los trabajos abiertos y el stock separado en depósito / en trabajos /
 * en camino; a la derecha los trabajos cerrados y las compras, ventas y envíos.
 */
export default function AgroquimicosClient({ depositos, mios, productos, movimientos, trabajos, autores }: Props) {
  const router = useRouter()
  const params = useSearchParams()
  const propios = useMemo(() => depositos.filter((d) => mios.includes(d.empresa_id)), [depositos, mios])
  const [sede, setSede] = useState<string>(() => {
    const s = params.get('sede')
    return s && propios.some((d) => d.slug === s) ? propios.find((d) => d.slug === s)!.empresa_id : propios.length === 1 ? propios[0].empresa_id : 'todas'
  })
  const [vista, setVista] = useState<'tablero' | 'movimientos'>(params.get('vista') === 'movimientos' ? 'movimientos' : 'tablero')
  const [hoja, setHoja] = useState<HojaAbierta>(null)
  const [viendo, setViendo] = useState<AgroMovimiento | null>(null)
  const [viendoTrabajo, setViendoTrabajo] = useState<AgroTrabajo | null>(null)
  const [viendoProducto, setViendoProducto] = useState<AgroProducto | null>(null)
  const [catalogo, setCatalogo] = useState(false)

  const deps = useMemo(() => (sede === 'todas' ? propios.map((d) => d.empresa_id) : [sede]), [sede, propios])
  const nombreDep = useMemo(() => new Map(depositos.map((d) => [d.empresa_id, corto(d.nombre)])), [depositos])
  const porId = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos])
  const activos = useMemo(() => productos.filter((p) => p.activo), [productos])
  const stock = useMemo(() => calcularStock(movimientos), [movimientos])
  const cierres = useMemo(() => cierresPorReferencia(movimientos), [movimientos])
  const material = useMemo(() => materialDeTrabajos(movimientos), [movimientos])
  const enTrab = useMemo(() => enTrabajos(trabajos, movimientos), [trabajos, movimientos])
  const camino = useMemo(() => enCamino(movimientos), [movimientos])
  const hoy = hoyClave()
  // Lo ya escrito antes, lo más reciente primero: se ofrece al tipear (fricción cero).
  const sugerencias = useMemo(() => {
    const unicos = (xs: (string | null)[]) => [...new Set(xs.map((x) => x?.trim()).filter((x): x is string => !!x))].slice(0, 40)
    const ts = [...trabajos].sort((a, b) => b.orden - a.orden)
    const ms = ordenarRecientes(vigentes(movimientos))
    return {
      lugar: unicos(ts.map((t) => t.lugar)),
      cliente: unicos([...ts.map((t) => t.cliente), ...ms.filter((m) => m.tipo === 'venta').map((m) => m.contraparte)]),
      aplicador: unicos(ts.map((t) => t.aplicador)),
      compra: unicos(ms.filter((m) => m.tipo === 'compra').map((m) => m.contraparte)),
      venta: unicos([...ms.filter((m) => m.tipo === 'venta').map((m) => m.contraparte), ...ts.map((t) => t.cliente)]),
    }
  }, [trabajos, movimientos])

  const abiertos = useMemo(
    () => trabajos.filter((t) => estadoTrabajo(t) === 'abierto' && deps.includes(t.empresa_id)).sort((a, b) => (a.fecha === b.fecha ? a.orden - b.orden : a.fecha < b.fecha ? -1 : 1)),
    [trabajos, deps]
  )
  const cerrados = useMemo(
    () =>
      trabajos
        .filter((t) => estadoTrabajo(t) === 'cerrado' && deps.includes(t.empresa_id))
        .sort((a, b) => ((a.fecha_cierre ?? '') === (b.fecha_cierre ?? '') ? b.orden - a.orden : (a.fecha_cierre ?? '') < (b.fecha_cierre ?? '') ? 1 : -1)),
    [trabajos, deps]
  )

  // Lo que pide una acción de ESTA persona en las sedes a la vista.
  const atencion = useMemo(() => {
    const p = pendientes(movimientos)
    return {
      recibir: p.envios.filter((m) => m.destino_id && deps.includes(m.destino_id) && mios.includes(m.destino_id)),
      devolver: p.salidas.filter((m) => deps.includes(m.empresa_id)),
      viejos: abiertos.filter((t) => diasEntre(t.fecha, hoy) > DIAS_PARA_CERRAR),
      negativos: productos.filter((x) => deps.some((d) => stockDe(stock, x.id, d) < 0)),
    }
  }, [movimientos, deps, mios, abiertos, hoy, productos, stock])
  const cuantosAtencion = atencion.recibir.length + atencion.devolver.length + atencion.viejos.length + atencion.negativos.length

  const compraAlguno = propios.some((d) => d.compra)
  const depositoNuevo = sede === 'todas' ? null : sede
  const listo = () => router.refresh()
  const cerrarHoja = () => setHoja(null)
  const guardado = () => {
    setHoja(null)
    listo()
  }

  function cambiarUrl(clave: string, valor: string | null) {
    try {
      const url = new URL(window.location.href)
      if (valor) url.searchParams.set(clave, valor)
      else url.searchParams.delete(clave)
      window.history.replaceState(null, '', url)
    } catch { /* la URL es cosmética */ }
  }
  const elegirSede = (id: string) => {
    setSede(id)
    cambiarUrl('sede', id === 'todas' ? null : depositos.find((d) => d.empresa_id === id)?.slug ?? null)
  }
  const elegirVista = (v: 'tablero' | 'movimientos') => {
    setVista(v)
    cambiarUrl('vista', v === 'movimientos' ? v : null)
    window.scrollTo({ top: 0 }) // la barra queda fija: cambiar de vista desde abajo empieza arriba
  }

  // Nada cargado todavía en estas sedes: lo primero es cargar lo que ya hay en el depósito.
  const arranque = !trabajos.some((t) => deps.includes(t.empresa_id)) && !movimientos.some((m) => !m.anulado_at && m.lineas.some((l) => deps.includes(l.empresa_id)))
  const subtitulo = [
    arranque ? 'Todavía no hay nada cargado' : abiertos.length ? `${abiertos.length} ${abiertos.length === 1 ? 'trabajo abierto' : 'trabajos abiertos'}` : 'Ningún trabajo abierto',
    atencion.recibir.length > 0 && `${atencion.recibir.length} ${atencion.recibir.length === 1 ? 'envío' : 'envíos'} para recibir`,
  ].filter(Boolean)

  return (
    <div className="px-4 pt-2 pb-24 md:px-7 md:pt-5 md:pb-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.02em]">Agroquímicos</h1>
          <p className="mt-0.5 text-sm text-texto-2">
            {subtitulo.map((t, i) => (
              <span key={i}>
                {i > 0 && ' · '}
                {t}
              </span>
            ))}
          </p>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
          {arranque ? (
            <>
              <Button onClick={() => setHoja({ que: 'mov', tipos: ['ajuste'], titulo: 'Cargar lo que hay', todos: true })} className="col-span-2 max-sm:h-12 sm:order-last">
                <ListChecks weight="bold" /> Cargar lo que hay
              </Button>
              {compraAlguno && (
                <Button variant="outline" onClick={() => setHoja({ que: 'mov', tipos: ['compra'], titulo: 'Entrada' })} className="col-span-2 max-sm:h-12 sm:col-span-1">
                  <ArrowDown /> Entrada
                </Button>
              )}
            </>
          ) : (
            <>
              <Button onClick={() => setHoja({ que: 'trabajo', trabajo: null })} className="col-span-2 max-sm:h-12 sm:order-last">
                <Plus weight="bold" /> Nuevo trabajo
              </Button>
              {compraAlguno && (
                <Button variant="outline" onClick={() => setHoja({ que: 'mov', tipos: ['compra'], titulo: 'Entrada' })} className="max-sm:h-12">
                  <ArrowDown /> Entrada
                </Button>
              )}
              <Button
                variant="outline"
                onClick={() => setHoja({ que: 'mov', tipos: ['venta', 'envio'], titulo: 'Salida' })}
                className={cn('max-sm:h-12', !compraAlguno && 'col-span-2')}
              >
                <ArrowUp /> Salida
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Sedes y vistas quedan fijas al bajar (en el celular no: ahí ocupan tres renglones). */}
      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between md:sticky md:top-0 md:z-20 md:-mx-7 md:-mb-2 md:mt-2 md:bg-[color-mix(in_oklch,var(--panel)_88%,transparent)] md:px-7 md:py-2 md:backdrop-blur-[14px]">
        {propios.length > 1 ? (
          <div className="grid grid-cols-2 gap-1 rounded-[12px] bg-muted p-1 sm:inline-flex" role="group" aria-label="Sede">
            {[{ empresa_id: 'todas', nombre: 'Todas' }, ...propios].map((d) => (
              <button key={d.empresa_id} type="button" aria-pressed={sede === d.empresa_id} onClick={() => elegirSede(d.empresa_id)} className={segBtn(sede === d.empresa_id)}>
                {corto(d.nombre)}
              </button>
            ))}
          </div>
        ) : (
          <span className="text-sm font-medium text-texto-2">{propios[0] ? corto(propios[0].nombre) : ''}</span>
        )}
        <div className="grid grid-cols-2 gap-1 rounded-[12px] bg-muted p-1 sm:inline-flex" role="tablist" aria-label="Vista">
          {(['tablero', 'movimientos'] as const).map((v) => (
            <button key={v} type="button" role="tab" aria-selected={vista === v} onClick={() => elegirVista(v)} className={segBtn(vista === v)}>
              {v === 'tablero' ? 'Trabajos y stock' : 'Movimientos'}
            </button>
          ))}
        </div>
      </div>

      {vista === 'movimientos' ? (
        <Libro
          movimientos={movimientos}
          deps={deps}
          nombreDep={nombreDep}
          porId={porId}
          cierres={cierres}
          trabajos={trabajos}
          autores={autores}
          onVer={setViendo}
        />
      ) : (
        <div className="mt-4 flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
          <Kpis
            className="max-lg:order-3 lg:col-span-2"
            abiertos={abiertos}
            cerrados={cerrados}
            movimientos={movimientos}
            trabajos={trabajos}
            productos={activos}
            stock={stock}
            enTrab={enTrab}
            deps={deps}
            hoy={hoy}
            onProducto={setViendoProducto}
          />

          <div className="flex min-w-0 flex-col gap-4 max-lg:contents">
            <Bandeja
              className="max-lg:order-1"
              icono={<Bell size={16} />}
              titulo="Requiere atención"
              conteo={cuantosAtencion}
            >
              {cuantosAtencion === 0 ? (
                <p className="flex items-center gap-2 rounded-[16px] bg-card px-4 py-3 text-sm text-texto-2">
                  <CheckCircle size={18} weight="fill" className="text-success" aria-hidden /> Nada pendiente
                </p>
              ) : (
                <ul className="divide-y divide-divisor rounded-[16px] border border-border bg-card">
                  {atencion.viejos.map((t) => (
                    <FilaAtencion
                      key={t.id}
                      icono={<ClockCountdown size={18} />}
                      tono="warning"
                      titulo={`${t.lugar} · abierto hace ${diasEntre(t.fecha, hoy)} días`}
                      detalle={`${codigoTrabajo(t)} · ${nombreDep.get(t.empresa_id)}${t.cliente ? ` · ${t.cliente}` : ''}`}
                      onVer={() => setViendoTrabajo(t)}
                      accion={mios.includes(t.empresa_id) ? { texto: 'Cerrar', fn: () => setHoja({ que: 'cerrar', trabajo: t }) } : undefined}
                    />
                  ))}
                  {atencion.recibir.map((m) => (
                    <FilaAtencion
                      key={m.id}
                      icono={<Truck size={18} />}
                      tono="azul"
                      titulo={`Envío de ${nombreDep.get(m.empresa_id)} para ${nombreDep.get(m.destino_id!)}`}
                      detalle={`${fmtFecha(m.fecha)} · ${resumenLineas(m, porId, 2)}`}
                      onVer={() => setViendo(m)}
                      accion={{ texto: 'Recibir', fn: () => setHoja({ que: 'recibir', mov: m }) }}
                    />
                  ))}
                  {atencion.devolver.map((m) => (
                    <FilaAtencion
                      key={m.id}
                      icono={<Wrench size={18} />}
                      tono="warning"
                      titulo={`Salida con devolución${m.contraparte ? ` · ${m.contraparte}` : ''}`}
                      detalle={`${fmtFecha(m.fecha)} · ${resumenLineas(m, porId, 2)}`}
                      onVer={() => setViendo(m)}
                      accion={mios.includes(m.empresa_id) ? { texto: 'Cargar lo que volvió', fn: () => setHoja({ que: 'recibir', mov: m }) } : undefined}
                    />
                  ))}
                  {atencion.negativos.map((p) => (
                    <FilaAtencion
                      key={p.id}
                      icono={<WarningCircle size={18} />}
                      tono="danger"
                      titulo={`${p.nombre} da negativo`}
                      detalle={deps
                        .filter((d) => stockDe(stock, p.id, d) < 0)
                        .map((d) => `${nombreDep.get(d)}: ${fmtCantidad(stockDe(stock, p.id, d), p)}`)
                        .join(' · ')}
                      onVer={() => setViendoProducto(p)}
                      accion={{ texto: 'Contar', fn: () => setHoja({ que: 'mov', tipos: ['ajuste'], titulo: 'Contar', producto: p.id }) }}
                    />
                  ))}
                </ul>
              )}
            </Bandeja>

            <Bandeja className="max-lg:order-2" icono={<Wrench size={16} />} titulo="Trabajos abiertos" conteo={abiertos.length}>
              {abiertos.length === 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] bg-card px-4 py-3">
                  <p className="text-sm text-texto-2">Ningún trabajo abierto.</p>
                  <Button size="sm" variant="ghost" onClick={() => setHoja({ que: 'trabajo', trabajo: null })}>
                    <Plus /> Abrir uno
                  </Button>
                </div>
              ) : (
                <div className="grid gap-1 [grid-template-columns:repeat(auto-fill,minmax(min(100%,290px),1fr))]">
                  {abiertos.map((t) => (
                    <TarjetaTrabajo
                      key={t.id}
                      trabajo={t}
                      llevado={material.get(t.id)?.llevado ?? {}}
                      porId={porId}
                      deposito={sede === 'todas' && propios.length > 1 ? nombreDep.get(t.empresa_id) : undefined}
                      dias={diasEntre(t.fecha, hoy)}
                      propio={mios.includes(t.empresa_id)}
                      onVer={() => setViendoTrabajo(t)}
                      onLlevar={() => setHoja({ que: 'trabajo', trabajo: t })}
                      onCerrar={() => setHoja({ que: 'cerrar', trabajo: t })}
                    />
                  ))}
                </div>
              )}
            </Bandeja>

            <Stock
              className="max-lg:order-4"
              productos={productos}
              stock={stock}
              enTrab={enTrab}
              camino={camino}
              deps={deps}
              onProducto={setViendoProducto}
              onCatalogo={() => setCatalogo(true)}
            />
          </div>

          <aside className="flex min-w-0 flex-col gap-4 max-lg:contents lg:sticky lg:top-[68px] no-scrollbar lg:max-h-[calc(100dvh-84px)] lg:overflow-y-auto">
            <Bandeja className="max-lg:order-5" icono={<CheckCircle size={16} />} titulo="Trabajos cerrados" conteo={cerrados.length}>
              {cerrados.length === 0 ? (
                <p className="rounded-[16px] bg-card px-4 py-3 text-sm text-muted-foreground">Todavía no se cerró ninguno.</p>
              ) : (
                <ul className="divide-y divide-divisor rounded-[16px] border border-border bg-card">
                  {cerrados.slice(0, 6).map((t) => {
                    const mat = material.get(t.id)
                    return (
                      <li key={t.id}>
                        <button type="button" onClick={() => setViendoTrabajo(t)} className="w-full px-3 py-2.5 text-left hover:bg-hover">
                          <span className="flex items-baseline justify-between gap-2">
                            <span className="min-w-0 truncate text-sm font-medium text-foreground">{t.lugar}</span>
                            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{t.fecha_cierre ? fmtFecha(t.fecha_cierre).slice(0, 5) : ''}</span>
                          </span>
                          <span className="mt-0.5 block truncate text-xs text-muted-foreground">{mat ? resumenUso(mat, porId) : codigoTrabajo(t)}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </Bandeja>

            <Bandeja
              className="max-lg:order-6"
              icono={<Truck size={16} />}
              titulo="Compras, ventas y envíos"
              extra={
                <button type="button" onClick={() => elegirVista('movimientos')} className="text-xs font-medium text-accent-foreground hover:underline">
                  Ver todos
                </button>
              }
            >
              <Recientes movimientos={movimientos} deps={deps} nombreDep={nombreDep} porId={porId} cierres={cierres} onVer={setViendo} />
            </Bandeja>
          </aside>
        </div>
      )}

      {hoja?.que === 'trabajo' && (
        <TrabajoHoja
          trabajo={hoja.trabajo}
          propios={propios}
          depositoInicial={depositoNuevo}
          productos={activos}
          stock={stock}
          productoInicial={hoja.producto}
          sugerencias={sugerencias}
          onCerrar={cerrarHoja}
          onGuardado={guardado}
        />
      )}
      {hoja?.que === 'cerrar' && (
        <CerrarTrabajoHoja
          trabajo={hoja.trabajo}
          material={material.get(hoja.trabajo.id) ?? { llevado: {}, volvio: null, salidas: [], cierre: null }}
          porId={porId}
          deposito={nombreDep.get(hoja.trabajo.empresa_id) ?? ''}
          onCerrar={cerrarHoja}
          onGuardado={guardado}
        />
      )}
      {hoja?.que === 'mov' && (
        <MovimientoHoja
          depositos={depositos}
          mios={mios}
          productos={activos}
          stock={stock}
          tipos={hoja.tipos}
          titulo={hoja.titulo}
          depositoInicial={depositoNuevo}
          productoInicial={hoja.producto}
          sugerencias={{ compra: sugerencias.compra, venta: sugerencias.venta }}
          todos={hoja.todos}
          onCerrar={cerrarHoja}
          onGuardado={guardado}
        />
      )}
      {hoja?.que === 'recibir' && (
        <CerrarHoja movimiento={hoja.mov} nombreDep={nombreDep} porId={porId} onCerrar={cerrarHoja} onGuardado={guardado} />
      )}
      <DetalleHoja
        movimiento={viendo}
        cierre={viendo ? cierres.get(viendo.id) ?? null : null}
        referencia={viendo?.referencia_id ? movimientos.find((m) => m.id === viendo.referencia_id) ?? null : null}
        trabajo={viendo?.trabajo_id ? trabajos.find((t) => t.id === viendo.trabajo_id) ?? null : null}
        estado={viendo ? estadoMovimiento(viendo, cierres) : null}
        mios={mios}
        nombreDep={nombreDep}
        porId={porId}
        autores={autores}
        onCerrar={() => setViendo(null)}
        onCambio={listo}
        onCerrarPendiente={(m) => {
          setViendo(null)
          setHoja({ que: 'recibir', mov: m })
        }}
        onVer={setViendo}
        onVerTrabajo={(t) => {
          setViendo(null)
          setViendoTrabajo(t)
        }}
      />
      <TrabajoDetalleHoja
        trabajo={viendoTrabajo}
        material={viendoTrabajo ? material.get(viendoTrabajo.id) : undefined}
        deposito={viendoTrabajo ? nombreDep.get(viendoTrabajo.empresa_id) ?? '' : ''}
        propio={!!viendoTrabajo && mios.includes(viendoTrabajo.empresa_id)}
        porId={porId}
        autores={autores}
        onCerrar={() => setViendoTrabajo(null)}
        onCambio={listo}
        onLlevar={(t) => {
          setViendoTrabajo(null)
          setHoja({ que: 'trabajo', trabajo: t })
        }}
        onCerrarTrabajo={(t) => {
          setViendoTrabajo(null)
          setHoja({ que: 'cerrar', trabajo: t })
        }}
        onVer={(m) => {
          setViendoTrabajo(null)
          setViendo(m)
        }}
      />
      <ProductoHoja
        producto={viendoProducto}
        depositos={propios}
        stock={stock}
        enTrab={enTrab}
        camino={camino}
        movimientos={movimientos}
        nombreDep={nombreDep}
        onCerrar={() => setViendoProducto(null)}
        onContar={(p) => {
          setViendoProducto(null)
          setHoja({ que: 'mov', tipos: ['ajuste'], titulo: 'Contar', producto: p.id })
        }}
        onLlevar={(p) => {
          setViendoProducto(null)
          setHoja({ que: 'trabajo', trabajo: null, producto: p.id })
        }}
        onVer={(m) => {
          setViendoProducto(null)
          setViendo(m)
        }}
      />
      <ProductosHoja abierta={catalogo} productos={productos} onCerrar={() => setCatalogo(false)} onCambio={listo} />
    </div>
  )
}

/** "Tecnophos Bahía Blanca" → "Bahía Blanca" (las tres son de Tecnophos). */
export function corto(nombre: string): string {
  return nombre.replace(/^tecnophos\s+/i, '')
}

/** Resumen de las líneas de un movimiento: "Quickphos · 4 tarros, Kurafos 50 · 2 bidones". */
export function resumenLineas(m: AgroMovimiento, porId: Map<string, AgroProducto>, max = 3): string {
  const partes = m.lineas.map((l) => {
    const p = porId.get(l.producto_id)
    return p ? `${p.nombre} · ${fmtCantidad(Math.abs(l.cantidad), p)}` : `${fmtNumero(Math.abs(l.cantidad))}`
  })
  if (!partes.length) return 'Sin cantidades'
  return partes.length > max ? `${partes.slice(0, max).join(', ')} y ${partes.length - max} más` : partes.join(', ')
}

/** "usó 24 kg de Quickphos · volvieron 6 kg" (el primer producto) + "y 2 más". */
function resumenUso(mat: { llevado: Record<string, number>; volvio: Record<string, number> | null }, porId: Map<string, AgroProducto>): string {
  const usado = usadoDe(mat)
  const ids = Object.keys(mat.llevado)
  const id = ids[0]
  const p = id ? porId.get(id) : undefined
  if (!p) return ''
  const v = mat.volvio?.[id] ?? 0
  const resto = ids.length > 1 ? ` · y ${ids.length - 1} más` : ''
  return `usó ${fmtCantidad(usado[id] ?? 0, p)} de ${p.nombre} · ${v ? `volvió ${fmtCantidad(v, p)}` : 'no volvió nada'}${resto}`
}

function Bandeja({ icono, titulo, conteo, extra, className, children }: { icono: ReactNode; titulo: string; conteo?: number; extra?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section aria-label={titulo} className={cn('min-w-0 rounded-[20px] bg-muted p-1', className)}>
      <div className="flex h-9 items-center gap-2 px-3">
        <span className="text-muted-foreground" aria-hidden>{icono}</span>
        <h2 className="text-sm font-medium text-foreground">{titulo}</h2>
        {conteo !== undefined && <span className="text-sm text-muted-foreground tabular-nums">{conteo}</span>}
        <span className="ml-auto">{extra}</span>
      </div>
      {children}
    </section>
  )
}

const TONO: Record<'warning' | 'azul' | 'danger', string> = {
  warning: 'bg-warning-subtle text-warning-text',
  azul: 'bg-azul-subtle text-azul',
  danger: 'bg-danger-subtle text-danger-text',
}

function FilaAtencion({ icono, tono, titulo, detalle, onVer, accion }: { icono: ReactNode; tono: keyof typeof TONO; titulo: string; detalle: string; onVer: () => void; accion?: { texto: string; fn: () => void } }) {
  return (
    <li className="flex items-center gap-3 px-3 py-2.5">
      <span className={cn('grid size-9 shrink-0 place-items-center rounded-[10px]', TONO[tono])} aria-hidden>{icono}</span>
      <button type="button" onClick={onVer} className="min-w-0 flex-1 text-left">
        <span className="line-clamp-2 text-sm font-medium text-foreground sm:line-clamp-1">{titulo}</span>
        <span className="line-clamp-2 text-xs text-muted-foreground sm:line-clamp-1">{detalle}</span>
      </button>
      {accion && (
        <Button size="sm" variant="outline" onClick={accion.fn} className="shrink-0 max-sm:h-10">
          {accion.texto}
        </Button>
      )}
    </li>
  )
}

function TarjetaTrabajo({
  trabajo: t, llevado, porId, deposito, dias, propio, onVer, onLlevar, onCerrar,
}: {
  trabajo: AgroTrabajo
  llevado: Record<string, number>
  porId: Map<string, AgroProducto>
  deposito?: string
  dias: number
  propio: boolean
  onVer: () => void
  onLlevar: () => void
  onCerrar: () => void
}) {
  const ids = Object.keys(llevado)
  const viejo = dias > DIAS_PARA_CERRAR
  return (
    <article className="relative flex min-w-0 flex-col gap-3 rounded-[16px] border border-border bg-card p-4 transition-shadow [@media(hover:hover)]:hover:shadow-tarjeta">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-base font-medium tracking-tight text-foreground">
            <button type="button" onClick={onVer} className="text-left after:absolute after:inset-0 after:rounded-[16px] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring/30">
              {t.lugar}
            </button>
          </h3>
          <p className="truncate text-xs text-muted-foreground">{[t.cliente, t.aplicador, deposito].filter(Boolean).join(' · ') || codigoTrabajo(t)}</p>
        </div>
        <span className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium', viejo ? 'bg-warning-subtle text-warning-text' : 'bg-azul-subtle text-azul')}>
          <span className="size-1.5 rounded-full bg-current" aria-hidden />
          {viejo ? `Hace ${dias} días` : dias === 0 ? 'Desde hoy' : dias === 1 ? 'Desde ayer' : `Hace ${dias} días`}
        </span>
      </div>
      <ul className="flex flex-wrap gap-1.5" aria-label="Llevado">
        {ids.slice(0, 4).map((id) => {
          const p = porId.get(id)
          return (
            <li key={id} className="max-w-full truncate rounded-[7px] bg-azul-subtle px-2 py-0.5 text-xs text-azul">
              {p ? `${p.nombre} · ${fmtCantidad(llevado[id], p)}` : fmtNumero(llevado[id])}
            </li>
          )
        })}
        {ids.length > 4 && <li className="rounded-[7px] bg-muted px-2 py-0.5 text-xs text-texto-2">+{ids.length - 4}</li>}
      </ul>
      <div className="mt-auto flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">
          {codigoTrabajo(t)}
        </span>
        {propio && (
          <span className="relative z-10 flex shrink-0 gap-1">
            <Button size="sm" variant="ghost" onClick={onLlevar} className="max-sm:h-10">Llevar más</Button>
            <Button size="sm" variant="outline" onClick={onCerrar} className="max-sm:h-10">Cerrar</Button>
          </span>
        )}
      </div>
    </article>
  )
}

function Kpis({
  className, abiertos, cerrados, movimientos, trabajos, productos, stock, enTrab, deps, hoy, onProducto,
}: {
  className?: string
  abiertos: AgroTrabajo[]
  cerrados: AgroTrabajo[]
  movimientos: AgroMovimiento[]
  trabajos: AgroTrabajo[]
  productos: AgroProducto[]
  stock: Record<string, Record<string, number>>
  enTrab: Record<string, Record<string, number>>
  deps: string[]
  hoy: string
  onProducto: (p: AgroProducto) => void
}) {
  // Sin nada cargado en estas sedes no hay qué contar: la fila no aparece.
  const hayAlgo = trabajos.some((t) => deps.includes(t.empresa_id)) || movimientos.some((m) => !m.anulado_at && m.lineas.some((l) => deps.includes(l.empresa_id)))
  if (!hayAlgo) return null

  const mes = hoy.slice(0, 7)
  const nombreMes = new Intl.DateTimeFormat('es-AR', { month: 'long', timeZone: 'UTC' }).format(new Date(`${mes}-15T12:00:00Z`))
  const r = resumenMes(movimientos, trabajos, mes, deps)
  const masViejo = abiertos[0]

  // Lo que está afuera ahora, de más a menos (hasta 3), con cuánto queda en el depósito.
  const afuera = productos
    .map((p) => ({ p, tr: sumaEn(enTrab, p.id, deps), dep: Math.max(0, deps.reduce((a, d) => a + stockDe(stock, p.id, d), 0)) }))
    .filter((f) => f.tr > 0)
    .sort((a, b) => b.tr / (b.tr + b.dep) - a.tr / (a.tr + a.dep))
  const vista = afuera.slice(0, 3)

  return (
    <div className={cn('grid grid-cols-2 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,1fr)]', className)}>
      <Kpi rotulo="Trabajos abiertos" cifra={abiertos.length} pie={masViejo ? `El más viejo desde el ${fmtFecha(masViejo.fecha).slice(0, 5)}` : 'Ninguno abierto'} />
      <div className="col-span-2 flex min-w-0 flex-col rounded-[20px] bg-muted p-1 lg:col-span-1 max-lg:order-first">
        <div className="flex h-9 items-center gap-2 px-3">
          <Flask size={16} className="text-muted-foreground" aria-hidden />
          <span className="text-sm font-medium text-foreground">En trabajos ahora</span>
          {afuera.length > 0 && <span className="text-sm text-muted-foreground tabular-nums">{afuera.length}</span>}
        </div>
        <div className="flex-1 rounded-[16px] border border-border bg-card px-4 py-3">
          {vista.length === 0 ? (
            <p className="text-sm text-texto-2">Nada afuera: todo está en el depósito.</p>
          ) : (
            <ul className="space-y-2.5">
              {vista.map(({ p, tr, dep }) => (
                <li key={p.id}>
                  <button type="button" onClick={() => onProducto(p)} className="w-full text-left">
                    <span className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="min-w-0 truncate font-medium text-foreground">{p.nombre}</span>
                      <span className="shrink-0 tabular-nums text-azul">
                        {fmtCantidad(tr, p)}
                        <span className="text-muted-foreground"> · quedan {fmtNumero(dep)}</span>
                      </span>
                    </span>
                    <span className="mt-1 flex h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                      <span className="h-full bg-[repeating-linear-gradient(135deg,var(--azul)_0_3px,transparent_3px_6px)]" style={{ width: `${(tr / (tr + dep)) * 100}%` }} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {afuera.length > vista.length && <p className="px-3 py-2 text-xs text-texto-2">y {afuera.length - vista.length} más en la tabla de stock</p>}
      </div>
      <Kpi
        rotulo={`Cerrados en ${nombreMes}`}
        cifra={r.cerrados}
        pie={`${r.compras} ${r.compras === 1 ? 'compra' : 'compras'} · ${r.ventas} ${r.ventas === 1 ? 'venta' : 'ventas'} · ${r.envios} ${r.envios === 1 ? 'envío' : 'envíos'}`}
        sub={cerrados[0]?.fecha_cierre?.startsWith(mes) ? `Último: ${cerrados[0].lugar}` : undefined}
      />
    </div>
  )
}

function Kpi({ rotulo, cifra, pie, sub }: { rotulo: string; cifra: number; pie: string; sub?: string }) {
  return (
    <div className="flex min-w-0 flex-col rounded-[20px] bg-muted p-1">
      <p className="flex h-9 items-center px-3 text-sm font-medium text-foreground">{rotulo}</p>
      <div className="flex-1 rounded-[16px] border border-border bg-card p-4">
        <p className="text-[32px] leading-none font-semibold tracking-[-0.03em] text-foreground tabular-nums">{cifra}</p>
        {sub && <p className="mt-2 truncate text-xs text-muted-foreground">{sub}</p>}
      </div>
      <p className="truncate px-3 py-2 text-xs text-texto-2">{pie}</p>
    </div>
  )
}

/** Alguna sede da negativo aunque el total no: falta cargar algo (se arregla con Contar). */
function Negativo() {
  return (
    <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-danger-subtle px-1.5 py-px align-middle text-xs font-medium text-danger-text">
      <WarningCircle size={12} weight="fill" aria-hidden /> Revisar
    </span>
  )
}

function Cifra({ n, p, fuerte }: { n: number; p: AgroProducto; fuerte?: boolean }) {
  if (n === 0) return <span className="text-muted-foreground">—</span>
  if (n < 0) {
    return (
      <span className="inline-flex items-center gap-1 font-medium text-danger" title="Stock negativo: falta cargar una compra o un conteo">
        <WarningCircle size={14} weight="fill" aria-hidden />
        {fmtNumero(n)}
        <span className="sr-only">(negativo)</span>
      </span>
    )
  }
  return (
    <span className={cn('text-foreground', fuerte && 'font-semibold')}>
      {fmtNumero(n)} <span className="text-xs font-normal text-muted-foreground">{unidadDe(p, n)}</span>
    </span>
  )
}

function Stock({
  className, productos, stock, enTrab, camino, deps, onProducto, onCatalogo,
}: {
  className?: string
  productos: AgroProducto[]
  stock: Record<string, Record<string, number>>
  enTrab: Record<string, Record<string, number>>
  camino: Record<string, Record<string, number>>
  deps: string[]
  onProducto: (p: AgroProducto) => void
  onCatalogo: () => void
}) {
  const [q, setQ] = useState('')
  const [forma, setForma] = useState<FormaProducto | 'todas'>('todas')
  const todas = productos
    .map((p) => {
      const dep = deps.reduce((a, d) => a + stockDe(stock, p.id, d), 0)
      const tr = sumaEn(enTrab, p.id, deps)
      const ca = sumaEn(camino, p.id, deps)
      return {
        p,
        forma: formaDe(p),
        dep: Math.round(dep * 1000) / 1000,
        tr,
        ca,
        total: Math.round((dep + tr + ca) * 1000) / 1000,
        neg: deps.some((d) => stockDe(stock, p.id, d) < 0),
      }
    })
    // Un producto archivado sigue a la vista mientras tenga stock, algo afuera o un negativo.
    .filter((f) => (f.p.activo || f.dep !== 0 || f.tr || f.ca) && (!q.trim() || coincide(q, f.p.nombre, f.p.presentacion, f.p.rubro)))
    .sort((x, y) => x.p.nombre.localeCompare(y.p.nombre, 'es') || (x.p.presentacion ?? '').localeCompare(y.p.presentacion ?? '', 'es'))
  const conteo = (id: FormaProducto) => todas.filter((f) => f.forma === id).length
  const formas = FORMAS.filter((f) => conteo(f.id) > 0)
  const elegida = forma !== 'todas' && conteo(forma) === 0 ? 'todas' : forma
  const grupos = formas
    .filter((f) => elegida === 'todas' || f.id === elegida)
    .map((f) => ({ ...f, filas: todas.filter((x) => x.forma === f.id) }))
  const filas = grupos.flatMap((g) => g.filas)
  const conTitulo = grupos.length > 1
  const hayTr = filas.some((f) => f.tr)
  const hayCa = filas.some((f) => f.ca)
  const columnas = 2 + (hayTr ? 1 : 0) + (hayCa ? 1 : 0) + (hayTr || hayCa ? 1 : 0)
  const detalle = (x: AgroProducto) => [x.presentacion, x.rubro].filter(Boolean).join(' · ')

  return (
    <Bandeja
      className={className}
      icono={<Flask size={16} />}
      titulo="Stock"
      conteo={filas.length}
      extra={
        <Button size="sm" variant="ghost" onClick={onCatalogo} className="h-7">
          Catálogo
        </Button>
      }
    >
      <div className="rounded-[16px] border border-border bg-card">
        <div className="flex flex-col gap-2.5 border-b border-divisor p-3">
          <div className="relative sm:max-w-xs">
            <MagnifyingGlass size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar producto" aria-label="Buscar producto" className={cn(inputCls, 'pl-9')} />
          </div>
          {formas.length > 1 && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Categoría">
              {[{ id: 'todas' as const, label: 'Todos', n: todas.length }, ...formas.map((f) => ({ ...f, n: conteo(f.id) }))].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={elegida === f.id}
                  onClick={() => setForma(f.id)}
                  className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors max-sm:h-10',
                    elegida === f.id ? 'border-foreground bg-foreground text-background' : 'border-border bg-card text-texto-2 hover:bg-muted'
                  )}
                >
                  {f.label}
                  <span className={cn('tabular-nums', elegida === f.id ? 'opacity-70' : 'text-muted-foreground')}>{f.n}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        {filas.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            {productos.length ? 'Ningún producto coincide.' : 'Todavía no hay productos: cargalos desde Catálogo.'}
          </p>
        ) : (
          <>
            <table className="w-full text-sm max-md:hidden">
              <thead>
                <tr className="border-b border-border text-left text-xs font-medium text-texto-2">
                  <th className="px-4 py-2.5 font-medium">Producto</th>
                  <th className="px-3 py-2.5 text-right font-medium">En depósito</th>
                  {hayTr && <th className="px-3 py-2.5 text-right font-medium">En trabajos</th>}
                  {hayCa && <th className="px-3 py-2.5 text-right font-medium">En camino</th>}
                  {(hayTr || hayCa) && <th className="px-4 py-2.5 text-right font-medium">Total</th>}
                </tr>
              </thead>
              {grupos.map((g) => (
                <tbody key={g.id}>
                  {conTitulo && (
                    <tr className="border-b border-divisor bg-muted/60">
                      <th colSpan={columnas} scope="colgroup" className="px-4 py-1.5 text-left text-xs font-medium text-texto-2">
                        {g.label} <span className="font-normal text-muted-foreground tabular-nums">{g.filas.length}</span>
                      </th>
                    </tr>
                  )}
                  {g.filas.map(({ p, dep, tr, ca, total, neg }) => (
                    <tr key={p.id} onClick={() => onProducto(p)} className="cursor-pointer border-b border-divisor hover:bg-hover">
                      <td className="px-4 py-2.5">
                        <button type="button" onClick={(e) => { e.stopPropagation(); onProducto(p) }} className={cn('text-left font-medium text-foreground', !p.activo && 'text-muted-foreground')}>
                          {p.nombre}
                          {neg && <Negativo />}
                          {!p.activo && <span className="ml-2 text-xs font-normal">archivado</span>}
                        </button>
                        {detalle(p) && <p className="text-xs text-muted-foreground">{detalle(p)}</p>}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums"><Cifra n={dep} p={p} fuerte={!hayTr && !hayCa} /></td>
                      {hayTr && <td className="px-3 py-2.5 text-right text-azul tabular-nums">{tr ? fmtNumero(tr) : <span className="text-muted-foreground">—</span>}</td>}
                      {hayCa && <td className="px-3 py-2.5 text-right text-warning-text tabular-nums">{ca ? fmtNumero(ca) : <span className="text-muted-foreground">—</span>}</td>}
                      {(hayTr || hayCa) && <td className="px-4 py-2.5 text-right tabular-nums"><Cifra n={total} p={p} fuerte /></td>}
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
            <div className="md:hidden">
              {grupos.map((g) => (
                <section key={g.id} aria-label={g.label}>
                  {conTitulo && (
                    <h3 className="border-b border-divisor bg-muted/60 px-4 py-1.5 text-xs font-medium text-texto-2">
                      {g.label} <span className="font-normal text-muted-foreground tabular-nums">{g.filas.length}</span>
                    </h3>
                  )}
                  <ul className="divide-y divide-divisor border-b border-divisor">
                    {g.filas.map(({ p, dep, tr, ca, neg }) => (
                      <li key={p.id}>
                        <button type="button" onClick={() => onProducto(p)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left active:bg-hover">
                          <span className="min-w-0 flex-1">
                            <span className={cn('block text-sm font-medium text-foreground', !p.activo && 'text-muted-foreground')}>
                              {p.nombre}
                              {neg && <Negativo />}
                            </span>
                            {detalle(p) && <span className="block truncate text-xs text-muted-foreground">{detalle(p)}</span>}
                            {(tr > 0 || ca > 0) && (
                              <span className="block truncate text-xs">
                                {tr > 0 && <span className="text-azul">{fmtNumero(tr)} en trabajos</span>}
                                {tr > 0 && ca > 0 && <span className="text-muted-foreground"> · </span>}
                                {ca > 0 && <span className="text-warning-text">{fmtNumero(ca)} en camino</span>}
                              </span>
                            )}
                          </span>
                          <span className="shrink-0 text-right tabular-nums"><Cifra n={dep} p={p} fuerte /></span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </>
        )}
      </div>
    </Bandeja>
  )
}

const TONO_ESTADO: Record<Exclude<EstadoMovimiento, null>, string> = {
  anulado: 'bg-muted text-muted-foreground',
  en_transito: 'bg-warning-subtle text-warning-text',
  en_trabajo: 'bg-warning-subtle text-warning-text',
  recibido: 'bg-success-subtle text-success-text',
  cerrada: 'bg-success-subtle text-success-text',
}

function Recientes({
  movimientos, deps, nombreDep, porId, cierres, onVer,
}: {
  movimientos: AgroMovimiento[]
  deps: string[]
  nombreDep: Map<string, string>
  porId: Map<string, AgroProducto>
  cierres: Map<string, AgroMovimiento>
  onVer: (m: AgroMovimiento) => void
}) {
  const filas = ordenarRecientes(
    vigentes(movimientos).filter((m) => !m.trabajo_id && (deps.includes(m.empresa_id) || (m.destino_id && deps.includes(m.destino_id))))
  ).slice(0, 6)
  if (!filas.length) return <p className="rounded-[16px] bg-card px-4 py-3 text-sm text-muted-foreground">Sin movimientos todavía.</p>
  return (
    <ul className="divide-y divide-divisor rounded-[16px] border border-border bg-card">
      {filas.map((m) => {
        const estado = estadoMovimiento(m, cierres)
        return (
          <li key={m.id}>
            <button type="button" onClick={() => onVer(m)} className="w-full px-3 py-2.5 text-left hover:bg-hover">
              <span className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate text-sm text-foreground">
                  <span className="font-medium">{TIPOS[m.tipo].corto}</span>
                  <span className="text-texto-2"> · {m.tipo === 'envio' ? `${nombreDep.get(m.empresa_id)} → ${nombreDep.get(m.destino_id!)}` : m.contraparte ?? nombreDep.get(m.empresa_id)}</span>
                </span>
                {estado === 'en_transito' ? (
                  <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-xs font-medium', TONO_ESTADO.en_transito)}>En camino</span>
                ) : (
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{fmtFecha(m.fecha).slice(0, 5)}</span>
                )}
              </span>
              <span className="mt-0.5 block truncate text-xs text-muted-foreground">{resumenLineas(m, porId, 2)}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function Libro({
  movimientos, deps, nombreDep, porId, cierres, trabajos, autores, onVer,
}: {
  movimientos: AgroMovimiento[]
  deps: string[]
  nombreDep: Map<string, string>
  porId: Map<string, AgroProducto>
  cierres: Map<string, AgroMovimiento>
  trabajos: AgroTrabajo[]
  autores: Record<string, string>
  onVer: (m: AgroMovimiento) => void
}) {
  const [q, setQ] = useState('')
  const [tipo, setTipo] = useState<TipoMovimiento | 'todos'>('todos')
  const [cuantos, setCuantos] = useState(PAGINA)
  const trabajoDe = useMemo(() => new Map(trabajos.map((t) => [t.id, t])), [trabajos])

  const filas = useMemo(
    () =>
      ordenarRecientes(movimientos)
        .filter((m) => deps.includes(m.empresa_id) || (m.destino_id && deps.includes(m.destino_id)))
        .filter((m) => tipo === 'todos' || m.tipo === tipo)
        .filter((m) => !q.trim() || coincide(q, ...textoBuscable(m, porId), m.trabajo_id ? codigoTrabajo(trabajoDe.get(m.trabajo_id) ?? { orden: 0 }) : null)),
    [movimientos, deps, tipo, q, porId, trabajoDe]
  )

  return (
    <div className="mt-4 rounded-[20px] bg-muted p-1">
      <div className="flex flex-col gap-2 p-2 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1 sm:max-w-sm">
          <MagnifyingGlass size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            value={q}
            onChange={(e) => { setQ(e.target.value); setCuantos(PAGINA) }}
            placeholder="Proveedor, cliente, buque, remito o producto"
            aria-label="Buscar movimientos"
            className={cn(inputCls, 'pl-9')}
          />
        </div>
        <select aria-label="Tipo" value={tipo} onChange={(e) => { setTipo(e.target.value as TipoMovimiento | 'todos'); setCuantos(PAGINA) }} className={cn(inputCls, 'sm:w-auto')}>
          <option value="todos">Todos los tipos</option>
          {(Object.keys(TIPOS) as TipoMovimiento[]).map((t) => <option key={t} value={t}>{TIPOS[t].corto}</option>)}
        </select>
        <span className="text-xs text-muted-foreground tabular-nums sm:ml-auto sm:pr-2">{filas.length} {filas.length === 1 ? 'movimiento' : 'movimientos'}</span>
      </div>

      <div className="rounded-[16px] border border-border bg-card">
        {filas.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            {movimientos.length ? 'Ningún movimiento coincide.' : 'Todavía no hay movimientos. El stock arranca en cero.'}
          </p>
        ) : (
          <ul className="divide-y divide-divisor">
            {filas.slice(0, cuantos).map((m) => {
              const estado = estadoMovimiento(m, cierres)
              const t = m.trabajo_id ? trabajoDe.get(m.trabajo_id) : undefined
              const lugar = m.tipo === 'envio' ? `${nombreDep.get(m.empresa_id)} → ${nombreDep.get(m.destino_id!)}` : nombreDep.get(m.empresa_id)
              return (
                <li key={m.id}>
                  <button type="button" onClick={() => onVer(m)} className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-hover">
                    <span className="w-[76px] shrink-0 pt-0.5 text-xs text-muted-foreground tabular-nums">{fmtFecha(m.fecha)}</span>
                    <span className="min-w-0 flex-1">
                      <span className={cn('flex flex-wrap items-center gap-x-2 gap-y-1 text-sm', m.anulado_at && 'text-muted-foreground line-through')}>
                        <span className="font-medium text-foreground">{t ? (m.tipo === 'devolucion' ? 'Cierre de trabajo' : 'Salida a trabajo') : TIPOS[m.tipo].corto}</span>
                        <span className="text-texto-2">{lugar}</span>
                        {m.contraparte && <span className="text-texto-2">· {m.contraparte}</span>}
                        {t && <span className="font-mono text-xs text-muted-foreground">{codigoTrabajo(t)}</span>}
                      </span>
                      <span className={cn('mt-0.5 block truncate text-xs text-muted-foreground', m.anulado_at && 'line-through')}>
                        {m.tipo === 'devolucion' && t && !m.lineas.length ? 'No volvió nada: se usó todo' : resumenLineas(m, porId)}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      {m.adjuntos > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-xs text-muted-foreground" title="Comprobantes">
                          <Paperclip size={14} aria-hidden /> {m.adjuntos}
                        </span>
                      )}
                      {estado && <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', TONO_ESTADO[estado])}>{estado === 'en_transito' ? 'En camino' : ESTADOS[estado]}</span>}
                      {m.created_by && autores[m.created_by] && <span className="hidden text-xs text-muted-foreground md:inline">{autores[m.created_by]}</span>}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        {filas.length > cuantos && (
          <div className="border-t border-divisor px-4 py-3 text-center">
            <Button variant="ghost" size="sm" onClick={() => setCuantos((c) => c + PAGINA)}>
              Ver más ({filas.length - cuantos})
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
