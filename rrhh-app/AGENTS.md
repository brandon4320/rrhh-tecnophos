# Contexto del proyecto — leer ANTES de tocar código

> Este documento es el onboarding del proyecto. Si sos un agente de IA (Claude Code,
> Cursor, etc.) se carga automáticamente: seguí sus reglas. Si sos humano, leelo
> entero una vez — está escrito para que puedas trabajar con independencia.

---

## ⚠️ 1. Este NO es el Next.js que conocés

Next.js **16.2.1** tiene breaking changes respecto de lo que probablemente aprendiste:
- `params` y `searchParams` son **Promise** (hay que `await`).
- El middleware se llama **`src/proxy.ts`** (export `proxy`), no `middleware.ts`.
- Ante cualquier duda de API, leé la doc local: `node_modules/next/dist/docs/`.

---

## 2. Qué es este sistema (negocio)

**"Gestión"** es la plataforma interna del grupo de empresas de Brandon:
**Tecnophos** (fumigación, 3 sedes: Bahía Blanca / Rosario / Necochea), **ADC S.R.L.**
(fumigación y servicio de limpieza) y **Serviwhite**. Es un **sistema REAL en
producción, usado a diario** por ~5 usuarios (administración de las empresas) para
gestionar ~110 empleados.

Un solo login con **módulos** (registro en `src/config/modules.ts`):

| Módulo | Ruta | Qué hace | Quién lo usa |
|---|---|---|---|
| **RRHH** | `/(protected)` → `/dashboard`, `/empleados`, `/empresa/[slug]`, `/legajo/[id]`, `/vencimientos`, `/documentos`, `/stock`, `/admin/*` | Carpeta documental: empleados, certificados con vencimiento, vehículos, equipos/activos (matafuegos, Draeger), habilitaciones de empresa, archivos adjuntos, comprobantes de sueldo. **Documentación mensual** (`/documentos?empresa=slug&anio=`): AÑO → MES → carpetas fijas (F931, ART, SVO…) con archivos. **Stock por empresa** (`/stock?empresa=slug`): catálogo de ítems + compras/consumos/ajustes | Administración (desktop) |
| ~~Operaciones~~ | — | **Eliminado (2026-09)**: reemplazado por el sistema externo unipar-app.vercel.app (repo aparte). Las tablas `limpieza_*` y los usuarios con roles de limpieza siguen en la DB como legacy. | — |
| **Gestión Comercial** | `/comercial` | CRM: clientes, proyectos (pipeline), tareas, agenda, viajes, equipo, reportes. Workspace estilo Notion con kanban | Equipo comercial (MUY mobile) |
| **Tecnophos - ARCOR** | `/(protected)/arcor` (+ `/actividad`, `/alertas`, `/contenedores`) | **Observabilidad** del sistema externo de certificados de fumigación de contenedores (repo `C:\Dev\Arcor`: FastAPI + n8n en un droplet). Espejo de la planilla de contenedores, feed de actividad, estado de WhatsApp/crédito Claude/cola Colabora y alertas con historial. Solo lectura: los datos entran por `POST /api/arcor/ingest` | Admin + usuarios RRHH que ven todas las empresas |
| Mantenimiento | — | `enabled: false`, futuro | — |

**Regla de arquitectura (decisión de Brandon):** los módulos son contextos
**independientes**. Operaciones NO usa las tablas de RRHH (tiene `limpieza_personal`
propio); Comercial tiene sus tablas `comercial_*`. No crear FKs cruzadas entre módulos.

**Importante:** el módulo RRHH es **de escritorio** (no invertir en mobile ahí).
Comercial y Operaciones **sí son mobile-first**.

---

## 3. Stack y servicios

- **Next.js 16.2.1** (App Router, Turbopack) + **React 19** + **TypeScript** + **Tailwind v4** (tokens en `src/app/globals.css`, sin config JS).
- **Supabase** (Postgres 17, región São Paulo, ref `feccpqcmwtsnbhnnhqwg`): DB + Auth (`@supabase/ssr`). **RLS estricta es la seguridad real** (ver §5).
- **Cloudflare R2** (bucket `brandon4320`): archivos adjuntos, vía presigned URLs con `@aws-sdk/client-s3` (`src/lib/r2/`).
- **Vercel**: proyecto `rrhh-tecnophos` (team `brandon4320s-projects`). **Push a `main` = deploy automático a producción.** URL: `gestion-tecnophos.vercel.app`.
- UI: componentes shadcn/ui parciales en `src/components/ui/`, íconos **lucide-react** (nunca emojis como íconos), toasts **sonner** (ya montado en el root layout: `import { toast } from 'sonner'`).
- Tests: vitest (`src/modules/*/reglas.test.ts` — lógica pura).

### Setup local
```bash
cd rrhh-app
npm install
# Pedile a Brandon el .env.local por un canal seguro (NUNCA está en el repo):
# NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY,
# CLOUDFLARE_ACCOUNT_ID, R2_BUCKET_NAME, R2_ACCESS_KEY_ID*, R2_SECRET_ACCESS_KEY*
#   (*las claves R2 pueden faltar en local: solo hacen falta para subir archivos)
npm run dev
```

---

## 4. Mapa del repo (lo que importa)

```
rrhh-app/src/
├── app/
│   ├── page.tsx                    # Hub de módulos (post-login)
│   ├── login/
│   ├── (protected)/                # ═══ MÓDULO RRHH ═══ (layout exige rol RRHH)
│   │   ├── layout.tsx              # auth + datos del sidebar (AppShell)
│   │   ├── dashboard/              # Dashboard general (todas las empresas)
│   │   ├── empresa/[slug]/         # Resumen por empresa + ?vista=documentacion
│   │   │   ├── EmpresaCertsClient  #   habilitaciones de empresa
│   │   │   ├── VehiculosClient     #   vehículos + certificados
│   │   │   └── EquiposClient       #   activos por sección (Matafuegos, Draeger…)
│   │   ├── empleados/  legajo/[id]/  vencimientos/  admin/
│   │   ├── documentos/             # Documentación mensual por empresa: DocumentosClient (año → mes → carpetas)
│   │   ├── stock/                  # Stock por empresa: StockClient (CRUD ítems + movimientos)
│   │   ├── flota/                  # Flota: semáforo, ficha del vehículo, QR imprimibles (ver §6)
│   │   └── arcor/                  # ═══ TECNOPHOS - ARCOR (observabilidad) ═══ ver §8b
│   ├── operaciones/                # ═══ MÓDULO OPERACIONES ═══
│   ├── comercial/                  # ═══ MÓDULO COMERCIAL ═══
│   └── api/
│       ├── upload-url/             # firma URL para PUT directo a R2
│       ├── upload/                 # registra fila archivo (+fallback multipart)
│       ├── archivo/                # GET url firmada (valida RLS) / DELETE
│       ├── recibos/  documentos/   # registran filas de recibos_sueldo / documentos_mensuales (+fallback, DELETE)
│       ├── arcor/ingest/           # ★ entrada de datos del sistema ARCOR (token, service role)
│       ├── externo/comercial/      # ★ lectura para el Sistema de Gestión Comercial (token, service role, ver §8c)
│       └── comercial/{tarea,proyecto,tags,tarea-rapida}/
├── components/
│   ├── layout/AppShell.tsx         # Sidebar única RRHH (selector "Viendo": todas / empresa / ARCOR)
│   ├── ui/                         # sistema de diseño (ver §7)
│   ├── comercial/  arcor/  brand/
├── config/modules.ts               # registro de módulos + acceso por rol
├── lib/
│   ├── auth/{roles,session}.ts     # ★ autorización central
│   ├── supabase/{server,client,admin}.ts
│   ├── r2/{client,operations}.ts
│   └── upload-client.ts            # helper de subida (browser)
├── modules/comercial/              # queries/actions/tipos/reglas del CRM
├── modules/arcor/                  # reglas (puras, con tests) / queries / acceso / tipos del módulo ARCOR
├── modules/stock/reglas.ts         # stock = suma de movimientos; estado por mínimo; compras del mes (con tests)
├── modules/agroquimicos/reglas.ts  # stock de agroquímicos de Tecnophos: saldo, pendientes, unidades (con tests)
├── modules/documentos/reglas.ts    # carpetas fijas del mes, completitud, estado del mes, claves R2 (con tests)
├── types/{index,database}.ts       # dominio + tipos generados de la DB
supabase/                           # schema.sql + migraciones numeradas (ver §6)
```

---

## 5. Autenticación, roles y RLS — ★ LA REGLA DE ORO

- Login por **username** (se convierte a email interno `nombre@users.internal`,
  helpers en `src/lib/auth-helpers.ts`). Los usuarios se crean desde
  `/admin/usuarios` (RRHH) o `/comercial/configuracion` con el **admin client**
  (service role, solo server).
- **`src/lib/auth/session.ts`**: usar SIEMPRE `getSesion()` (cacheada por request) /
  `requireSesion()` / `requireRol()` / `requireModulo()`. NO hacer
  `getUser()` + query a `perfiles` a mano. En **route handlers** (JSON) usar
  `sesionApi(roles, mensaje403)`: devuelve `{ error: NextResponse }` o `{ supabase, sesion }`
  en vez de redirigir (lo usan `/api/recibos` y `/api/documentos`).
- **`src/lib/auth/roles.ts`**: roles y grupos (`RRHH_ROLES`, `LEGAJO_ESCRITURA`,
  `COMERCIAL_GESTION`, etc.).

> ⚠ **No verifiques permisos con una consulta al catálogo.** Tanto
> `information_schema.role_table_grants` como `has_table_privilege` dicen que `anon` puede
> leer, insertar, actualizar y borrar CUALQUIER tabla — y es cierto a nivel GRANT: Supabase
> le da permisos de tabla a `anon` en todo lo que se crea en `public`, `recibos_sueldo`
> incluida. **Eso no es un agujero: la frontera es la RLS, no los GRANT.** Revocarlos a mano
> no sirve (se vuelven a aplicar) y además confunde al que mire después. La única
> verificación que vale es **pegarle a la API con la clave anónima** y leer el mensaje:
> `new row violates row-level security policy` = la RLS hizo su trabajo;
> `permission denied for function …` = lo frenó el permiso de un helper (como
> `app_ve_recibos`, que la migración 23 le revoca a anon). Esto costó una falsa alarma el
> 03/11/2026.

**La seguridad REAL es la RLS de Postgres**, no los guards de UI. Helpers SQL
`app_rol()`, `app_es_rrhh()` (= admin|usuario), `app_ve_empresa(id)`,
`app_empresa_acceso()` (`perfiles.empresa_acceso`: `null` = ve todas las empresas;
seteado = solo esa — ej. Soledad solo ve Tecnophos Rosario).

> ★ **Regla de oro:** cualquier guard de UI debe ESPEJAR la policy de RLS.
> Si la UI permite algo que la RLS rechaza, el usuario ve un formulario que
> falla en silencio. Si agregás una tabla nueva: RLS desde el día uno
> (mirá migraciones 02/05/08/12 como patrón). Si agregás una entidad colgada de
> `certificados` o `archivos`, actualizá también esas policies (nos pasó con
> `equipos`: migración 10).

> ★ **Velocidad de la RLS (migración 21, 2026-10-02):** las funciones de permisos son
> SECURITY DEFINER y Postgres las evalúa FILA POR FILA si se llaman sueltas. Escribí
> las policies así (se calculan una vez por consulta):
> `(select app_es_rrhh()) and ((select app_ve_todas_empresas()) or empresa_id = (select app_empresa_acceso()))`
> y `id = (select auth.uid())`. NO uses `app_ve_empresa(empresa_id)` en policies nuevas
> (las migraciones 02/05/08/12 tienen la forma lenta: copiá la lógica, no la forma).
> Antes de la 21, certificados tardaba 130-360 ms; después, 4-35 ms.
>
> **`perfiles` es de solo lectura para los usuarios** (migración 22): se escribe SOLO con
> el cliente admin (service role). Antes cualquiera podía hacerse admin con un PATCH.
>
> **Recibos de sueldo — quién ABRE cada uno** (migraciones 45, 46 y 47, 14/12/2026,
> acuerdo de Brandon, Mariano y Agus; reemplaza a la 23/41/42). Todo RRHH **ve la lista** de
> recibos de las empresas que ya ve (nombre, mes, estado, fecha de firma: ninguna columna tiene
> montos), los carga, usa la pantalla **Firmas** y manda los avisos. **Abrir el PDF** es otra cosa:
> - `perfiles.ve_recibos` (Brandon y Mariano): abren todo.
> - `perfiles.recibos_empresas` (uuid[], migración 47): las empresas cuyos recibos abre esa
>   persona. Aylen: todas menos Rosario; Soledad: Rosario; el resto (y todo usuario nuevo):
>   NULL = ninguno. Una empresa nueva **no se suma sola**. Se escribe por SQL o con el cliente admin.
> - Los de `empleados.recibo_reservado` (sector Administración o Sistemas; un alta o un cambio a
>   esos sectores lo reserva solo; los **supervisores NO** desde la 46, porque entran a planta y
>   Aylen y Soledad cargan sus recibos en los portales): solo `ve_recibos`, aunque la empresa esté
>   en la lista. Sacar la reserva: solo con `ve_recibos` o por SQL.
>
> El candado real es la firma de la URL: `/api/archivo`, `/api/carpeta` y `/api/carpeta/archivo`
> preguntan a `app_paths_bloqueados()` (SECURITY DEFINER, decide con `auth.uid()`) vía
> `modules/recibos/reservados.ts` y no firman; si la base no contesta, tampoco firman. Vale para
> el original, el firmado, la copia firmada del Mensual (`clave_externa` `recibo-firmado:<id>`) y
> todo lo que esté en la carpeta "Recibos de sueldos" del Mensual (también lo cargado a mano).
> Borrar un recibo (o algo de la carpeta de recibos del Mensual) exige poder abrirlo (RLS de la 47).
> Para que nadie "desreserve": la RLS no deja modificar ni borrar los recibos de un reservado ni
> su copia del Mensual sin `ve_recibos`, y el trigger `trg_empleados_recibo_reservado` no deja
> sacar la reserva, cambiar el mail o el CUIL (el link de firma va a ese mail y pide ese CUIL) ni
> borrar al empleado. CHECK `*_path_propio`: cada tabla apunta solo a sus prefijos (`archivos`
> nunca a `recibos/`/`documentos/`/`firmas/`: /api/carpeta y el QR firman `archivos.path`
> directo). En la UI, el legajo y el Mensual muestran lo que no se puede abrir con un candado
> "Restringido", sin Ver ni borrar (`getSesion().recibosEmpresas` lo espeja). **Al tocar una
> ruta nueva que firme un archivo de `recibos/` o `documentos/`, pasala por `pathsBloqueados`.**
> El estado real: `select nombre, ve_recibos, recibos_empresas from perfiles` y
> `select count(*) from empleados where recibo_reservado`.
>
> **Stock (migración 24, 2026-10-03):** `stock_movimientos.created_by` default `auth.uid()`
> (columna "Cargó"; los nombres se resuelven en el server con el cliente admin porque
> `perfiles` solo deja leer la fila propia), tipo `devolucion` (suma stock, no es compra) y
> `empleado_id` opcional: si "Entregado a / Devuelto por" coincide exacto con un empleado
> (`empleadoPorNombre`), la entrega queda en su legajo (sección "EPP y ropa entregada").

Roles de Operaciones (`admin_adc`, `supervisor`, `operario`, `admin_unipar`) **no
pueden ver RRHH** (la RLS lo garantiza). El vendedor comercial solo ve/edita lo
propio (`responsable_id = auth.uid()`), gestión ve todo.

---

## 6. Base de datos y migraciones

- **No hay CLI de Supabase configurada.** Las migraciones son archivos SQL numerados
  en `supabase/` (`NN_descripcion_fecha.sql`) que se aplican **a mano** en el SQL
  editor de Supabase (o vía MCP). Flujo: escribir el archivo → aplicarlo en prod →
  commitear el archivo. `schema.sql` es el estado histórico inicial (OJO: sus
  policies viejas ya no existen en prod; las vigentes son las de las migraciones).
- **`src/types/database.ts`**: tipos generados. Tras cambiar el schema, actualizalo
  (regenerando con `supabase gen types` o editando a mano el bloque de la tabla,
  como se vino haciendo).
- Las tablas `comercial_*` **no están** en `database.ts`: el módulo comercial usa
  `cdb()` (cliente casteado a `any`) + casts `rows<T>()`. Es deliberado (MVP).
  Las `arcor_*` siguen el mismo criterio (`modules/arcor/db.ts`).
- Modelo RRHH clave: `certificados` tiene dueño **excluyente** (constraint
  `check_owner`): empleado_id | empresa_id | vehiculo_id | equipo_id.
  `tipos_certificado` tiene flags `aplica_personal/empresa/vehiculo/equipo`.
  `equipos` tiene `categoria` (texto) y las secciones viven en `activo_secciones`
  (pueden existir vacías; matchean por nombre).
- **Comprobantes de sueldo** (migración 15): tabla `recibos_sueldo` colgada de `empleados`
  (período = primer día del mes, tipo mensual/sac/liquidacion_final/otro, archivo en R2,
  `origen` manual|automatico, unique empleado+periodo+tipo). NO son certificados: no vencen
  ni entran en `/vencimientos`. RLS espejo de `empleados`. UI en el legajo
  (`legajo/[id]/RecibosSueldo.tsx`), API `/api/recibos`, reglas puras en `lib/recibos.ts`.
- **Stock** (migración 16): `stock_items` (catálogo por empresa, unique empresa+nombre, `activo`
  = archivado conserva historial) + `stock_movimientos` (tipo compra/consumo/ajuste; `empresa_id`
  denormalizado para que la RLS sea la misma de RRHH). **El stock actual nunca se guarda**: es la
  suma de movimientos (`modules/stock/reglas.ts::calcularStock`, en JS — volúmenes chicos; la
  página pagina el libro de a 1000 porque PostgREST corta ahí). El ajuste guarda la DIFERENCIA
  contra el stock contado, con signo, **calculada con una lectura fresca de los movimientos del
  ítem** (no con el estado de la pestaña: otro usuario pudo mover stock) y deja `Conteo: X` en
  notas. Mutaciones directas con el cliente de Supabase desde `StockClient` (RLS decide) + estado
  local + `router.refresh()`; `stock/page.tsx` remonta el client con `key={empresa.id}`.
  Migración 18: FK compuesta `(item_id, empresa_id) → stock_items` (el `empresa_id` denormalizado
  no puede apuntar a un ítem de otra empresa).
  **Organización de la vista (tarjetas, 24/12/2026, demo B elegida por Brandon)**: la mitad del
  catálogo son talles de una misma prenda ("Camisa ADC T 36"… "T 54"). Cada prenda es una
  **tarjeta** con sus talles como cuadraditos (solo los que existen; rojo sin stock, naranja en el
  mínimo) y el resto de los ítems, una tarjeta con el número grande, ordenadas por urgencia
  (`agruparPrendas`/`ordenarPorUrgencia`, con tests). Las tarjetas se agrupan por categoría (la ropa
  arriba) y la categoría también es un filtro (chips, ocultos si hay una sola). Tocar un talle o una
  tarjeta abre la **hoja** del ítem (`Inventario.tsx::HojaItem`: Entregar / Ingresar / Contar,
  editar, archivar, historial). Un stock **negativo** se marca "Revisar" y su acción principal es
  Contar (es un error de carga). "Para reponer" = sin stock, bajo el mínimo o negativo. Ya no hay
  KPIs ni bloque "Hay que comprar" arriba: los totales del mes están en Movimientos. Un talle sin marcador "T" ("BOTINES SEGURIDAD 39") agrupa solo
  si 3+ ítems comparten la base normalizada (sin acentos ni "de"). Las prendas se **rotulan,
  nunca se fusionan**: cada celda es un ítem con su id, porque el ajuste por conteo escribe la
  diferencia contra el stock de UN ítem — una fila-prenda con stock sumado escribiría basura.
  Regla dura: `abrirMovimiento` solo con un id real. Ojo: `calcularStock` recibe SIEMPRE el
  catálogo completo (si se alimenta con la lista filtrada, los ítems ocultos pierden su stock).
  **Uso real**: casi todo son ENTREGAS de EPP/ropa a empleados (en pantalla consumo = "Entrega",
  compra = "Ingreso"). "Registrar entrega" es la acción principal y es de varias líneas (encabezado
  "Entregado a" + fecha, N líneas ítem + cantidad) guardadas en UN insert; el destinatario va en
  `notas` (no hay vínculo con empleados). La pestaña **Movimientos** (`?tab=movimientos`) lista el
  libro entero con filtros y busca también en las notas. `router.refresh()` va UNA vez al cerrar el
  panel de movimientos, no por línea (la pantalla vive de su estado local; el refresh es para la
  caché `staleTimes`).
  El estado `sin_fecha` se rotula **"En cero"**, no "Sin alerta": solo ocurre con stock ≤ 0 y sin
  mínimo, o sea que la fila está vacía aunque nadie pidió que avise (y no entra en "hay que
  comprar" ni en "Para reponer").
- **Pestcontrol** (migración 37, 25/11/2026) — **SACADO DEL SISTEMA el 24/12/2026 (pedido de Brandon)**:
  ya no está en el menú y nadie tiene `ve_pestcontrol` (la página redirige al inicio). Las tablas y
  los movimientos cargados siguen en la DB, sin tocar. Lo de abajo queda como referencia. stock de insumos de fumigación de barcos de **Tecnophos
  Bahía Blanca** (fosfuro en tarros —14 por caja—, latas de 14 kg, equipos de seguridad chicos/grandes,
  mangas; motores AD3 y caños PVC quedaron archivados —`activo = false`— por la migración 38: no se
  muestran, pero sus líneas viejas se conservan y al editar un movimiento se reenvían). Reemplaza la planilla Excel "PESTCONTROL - MOV. BARCOS Y FOSFURO"; el
  historial (273 movimientos 06/2019–11/2026) se cargó aparte por SQL (no está en el repo: es público).
  Tablas `pest_insumos` / `pest_movimientos` / `pest_lineas` (entrada y salida por insumo) / `pest_adjuntos`
  (remitos y facturas en R2, prefijo `pestcontrol/<movimiento>/`, que /api/archivo resuelve contra
  `pest_adjuntos`; por eso `pestcontrol` es slug reservado). **El saldo nunca se guarda**: es la suma en orden
  de fecha + `orden` de carga (`modules/pestcontrol/reglas.ts::armarLibro`, con tests). Alta/edición en UNA
  transacción con `rpc('pest_guardar_movimiento')` (security invoker: decide la RLS). Un saldo que no
  coincide con lo físico se corrige con un movimiento de ajuste, nunca tocando filas viejas.
  **Acceso por persona**, como los recibos: `perfiles.ve_pestcontrol` (+ RRHH + ver la empresa) y solo en
  las empresas de `EMPRESAS_PESTCONTROL` (por nombre normalizado, no por slug). Lo tienen SOLO Brandon (Administrador) y Nicole Vallejos, por id (migración 38; la 37 se lo había dado
  a todo admin y le tocó a Marcelo Arias). El estado real:
  `select nombre, ve_pestcontrol from perfiles`). `getSesion().vePestcontrol` espeja la RLS en el menú
  (Recursos → Pestcontrol). Las tablas no están en `database.ts`: `modules/pestcontrol/db.ts::pdb()` castea.
- **Stock de agroquímicos** (migración 49, 24/12/2026, pedido de Agustín): `/agroquimicos` (Recursos →
  Agroquímicos), stock de las tres sedes de **Tecnophos**. Cada sede es un DEPÓSITO
  (`agro_depositos`, clave = `empresa_id`, sembrado por nombre); `compra` = compra a proveedor (Bahía
  Blanca y Rosario sí, **Necochea no**; Necochea sí vende, envía, saca a trabajo y ajusta). Catálogo
  único `agro_productos` (unidad `kg` | `l` | `unidad` + `envase`; se archiva, no se borra; la unidad no
  cambia si ya tiene movimientos). Movimientos `agro_movimientos` + `agro_lineas` (cantidad con signo
  y su depósito) + `agro_adjuntos` (R2 `agroquimicos/<movimiento>/`, que /api/archivo resuelve contra
  `agro_adjuntos`; por eso `agroquimicos` es slug reservado y prefijo prohibido en `archivos`).
  Tipos: compra, venta, envío, recepción, salida, devolución, ajuste. **Envío en dos pasos**: queda
  "en tránsito" hasta que el depósito de destino lo recibe (lo que no llegó queda a la vista). **Salida
  con interruptor `con_devolucion`**: sin él es consumo; con él queda "en trabajo" hasta cargar lo que
  volvió (puede volver 0). El ajuste recibe lo CONTADO y guarda la diferencia contra el saldo del
  momento. **El saldo nunca se guarda** (`modules/agroquimicos/reglas.ts`, con tests). Un error no se
  edita: se **anula** (queda tachado con quién y por qué); un envío recibido o una salida devuelta se
  anulan después de anular su cierre.
  **Escritura SOLO por funciones SECURITY DEFINER** (`agro_registrar`, `agro_cerrar`, `agro_anular`)
  que vuelven a verificar sesión, RRHH y depósito y cortan con SQLSTATE `AG001` + texto para mostrar
  tal cual (`mensajeAgro`). Movimientos y líneas no tienen policies de escritura; el catálogo sí
  (alta y edición para quien tenga algún depósito). **Acceso por persona y depósito**:
  `perfiles.agro_empresas` (uuid[], NULL = nada) + RRHH; `getSesion().agroEmpresas` espeja la RLS en el
  menú y la pantalla. Hoy solo el Administrador, en los tres. Gisela (Bahía Blanca) todavía no tiene
  usuario; Rosario queda solo para el Administrador hasta que Ricardo tenga el suyo. Se asigna por SQL:
  `update perfiles set agro_empresas = array[(select id from empresas where slug = 'tecnophos-bb')] where id = '<id>'`.
  El depósito de destino ve el envío que le llega (y sus líneas) aunque sea de otra sede. El stock
  arrancó en cero; los nombres del catálogo inicial salen de las facturas de compra de Bahía Blanca.
  Pestcontrol es aparte (no comparte tablas). Verificación: `supabase/verificacion_rls_agroquimicos_2026_12_24.sql`.
  **Trabajos** (migración 50, 24/12/2026, opción A de la demo elegida por Brandon): `agro_trabajos`
  (lugar, cliente, aplicador, fecha; código `TR-0007` = `orden`). Lo que se lleva a un trabajo es una
  **salida provisoria** (`agro_movimientos.trabajo_id`, `con_devolucion = false`): baja del depósito y
  queda "en trabajos" hasta cerrar. **Al cerrar se carga lo USADO** (`agro_trabajo_cerrar`, p_usado;
  un producto sin cargar = se usó todo; nunca más de lo llevado) y la función genera UNA devolución con
  el resto (índice único por trabajo). Reabrir = anular esa devolución (`agro_trabajo_reabrir`); anular
  un trabajo abierto anula sus salidas (`agro_trabajo_anular`). `agro_anular` no deja anular suelto el
  cierre de un trabajo ni la única salida de uno. Funciones: `agro_trabajo_abrir|llevar|cerrar|reabrir|anular`
  (SECURITY DEFINER, `AG001`). Cuentas puras en `reglas.ts` (`materialDeTrabajos`, `enTrabajos`,
  `enCamino`, `resumenMes`). Pantalla: cabecera con Entrada (compra) / Salida (venta, envío) / **Nuevo
  trabajo**; "Requiere atención" (trabajos de más de 7 días, envíos por recibir, salidas viejas con
  devolución, stock negativo → Contar); tarjetas de trabajos abiertos; stock en depósito / en trabajos /
  en camino; a la derecha trabajos cerrados y últimos movimientos; `?vista=movimientos` = el libro. Las
  salidas viejas con `con_devolucion` siguen funcionando (se cierran con `agro_cerrar`).
- **Planilla de accesos** (migración 43, 13/12/2026): `/accesos` (Administración → Accesos), donde
  Brandon y Agus Alvarez anotan a qué sistemas y funciones va a entrar cada persona en la intranet
  única. **Es una planilla: no cambia el permiso real de nadie en ningún sistema.** Tabla
  `accesos_personas` (una fila por persona; `marcado` jsonb con la forma de la maqueta
  `{rol, soloVer, recibos, acc}`; baja = `activo` false; `version` + trigger de sello para que dos
  personas tocando la misma fila no se pisen: la acción guarda "si sigue en la versión que leí" y si
  no devuelve `conflicto`). El catálogo de sistemas y funciones vive en código
  (`modules/accesos/catalogo.ts`; no cambiar ids), las reglas en `modules/accesos/reglas.ts` (con
  tests). Permiso por persona `perfiles.ve_accesos` (RLS `app_ve_accesos()`; hoy solo Administrador).
  **Rol `accesos`** = usuario que SOLO entra a esta pantalla: no es RRHH (la RLS no le da nada), el
  hub lo manda a `/accesos`, y la ruta vive en `src/app/(accesos)/` (fuera de `(protected)`, que lo
  echaría) con un marco propio (`ShellAccesos`); la gente de Gestión la ve con el AppShell de siempre.
  Se crea desde `/admin/usuarios` eligiendo el rol "Solo Accesos" (nace con `ve_accesos`). Los datos
  iniciales (nombres y correos reales) NO están en el repo: se cargan aparte por SQL.
- **Documentación mensual** (migración 17): `documentos_mensuales` colgada de `empresas`
  (`periodo` = primer día del mes, `carpeta` texto con `''` = archivos sueltos del mes, archivo en
  R2, `origen` manual|automatico, `clave_externa` única por empresa para que un proceso automático
  pueda re-correr sin duplicar). **`carpeta` guarda la RUTA, no un solo nombre**
  (`Recibos de sueldos/Limpieza/Aguinaldo`, separador `/`, hasta `MAX_NIVELES_CARPETA` tramos):
  la oficinista divide Recibos de sueldos por sector/planta y adentro por concepto. Solo el PRIMER
  tramo se canoniza contra `CARPETAS_FIJAS`, y todo lo que mira carpetas de primer nivel
  (`carpetasExtra`, `completitudMes`) usa `raizCarpeta()`; la pantalla arma el árbol con
  `arbolCarpetas()`. En la clave de R2 la ruta se aplasta a UN segmento (`slugCarpeta`). Réplica de las carpetas en disco de la oficinista: las **6 carpetas
  fijas** (Aportes sindicales, ART, F931, Pagos, Recibos de sueldos, SVO) viven en código
  (`modules/documentos/reglas.ts::CARPETAS_FIJAS`) y se muestran siempre; se admiten carpetas
  extra escritas a mano. **No todas las empresas llevan las seis**: `CARPETAS_POR_EMPRESA`
  (por slug) define el subconjunto y `carpetasFijasDe(slug)` lo resuelve — hoy solo
  `tecnophos-necochea`, con ART + Recibos de sueldos, porque las otras cuatro quedaban vacías
  para siempre y el mes nunca llegaba a 6/6. Esa lista decide lo que se MUESTRA y lo que CUENTA
  para la completitud (`carpetasDelMes`, `completitudMes` y las rayitas del chip del mes la
  reciben por parámetro). **La canonización sigue usando las seis** (`normalizarCarpeta`,
  `esCarpetaFija`): si no, "F931" en Necochea dejaría de unificarse con "f931". Y
  `carpetasExtra` filtra contra la lista de la empresa, no contra `esCarpetaFija`, para que una
  carpeta con archivos se vea SIEMPRE: sacar una del subconjunto nunca esconde lo ya cargado. Son documentos de la EMPRESA: lo de cada persona sigue en `recibos_sueldo`
  (la carpeta "Recibos de sueldos" muestra cuántos empleados activos ya tienen el suyo y cuenta como
  completa si están todos). UI en `documentos/DocumentosClient.tsx`, API `/api/documentos`.
- **MCP para conectar una IA** (migración 29, 22/10/2026): `POST /api/mcp` (en `PUBLIC_PATHS` de
  `src/proxy.ts`), clave `Authorization: Bearer ges_…` que cada persona crea en el menú de usuario →
  **Conectar una IA** (`/cuenta/ia`; tabla `claves_ia`, solo el SHA-256, RLS: cada uno las suyas).
  **Solo lectura.** Consulta con el cliente de servicio, así que CADA herramienta filtra a mano por las
  empresas que esa persona ve (igual que la RLS: rol admin/usuario, `empresa_acceso`). Nunca recibos.
  Herramientas en `src/lib/mcp/gestion.ts` (empresas, resumen, vencimientos, buscar_empleados, legajo,
  flota, stock, habilitaciones_empresa); núcleo `src/lib/mcp/servidor.ts` = mismo archivo que el CRM
  (`worker/mcp/servidor.ts`), copialo si lo cambiás. Cómo conectar Grok: `docs/MCP.md` del CRM.
- **Historial de cambios** (migración 28, 22/10/2026): tabla `auditoria` escrita por el trigger
  `trg_auditoria` → `app_auditar()` (SECURITY DEFINER) en las tablas de Gestión de Recursos (empleados,
  certificados, archivos, vehículos y flota, equipos, stock, documentación mensual, recibos, perfiles,
  empresas, tipos, ajustes). Quién (`auth.uid()` + nombre congelado; null = sistema/formulario QR),
  alta/cambio/baja, en los cambios solo los campos que cambiaron `{campo: [antes, después]}`, una
  `etiqueta` legible congelada y `ref` con los ids para el link. Nunca frena un guardado (warning y
  sigue), nunca guarda el token del QR. **Solo la lee el super admin** (RLS); nadie escribe a mano.
  Pantalla: `/admin/historial` (texto en `src/modules/auditoria/reglas.ts`). **Tabla nueva de
  Gestión de Recursos = sumarla al array de la migración 28** (y a `GRUPOS` en las reglas).
- **Pase de la intranet** (migración 44, 13/12/2026, **sin aplicar en prod hasta que Brandon lo active**;
  especificación en `Desktop/CLAUDE/intranet/PASE.md`): Gestión es la intranet y le firma a cada persona un
  pase de un solo uso para abrir otro sistema (CRM, ERP de Serviwhite, UNIPAR, checklist) sin volver a
  poner la contraseña. `GET /api/pase?sistema=crm` (con sesión) busca la fila activa en `intranet_cuentas`
  (quién tiene pase a qué y con qué mail EN ESE sistema; lee cada uno las suyas, escribe solo el super
  admin), la anota en `intranet_pases` (con la sesión, así el historial sabe quién: "entró con pase a") y
  hace 303 a `{URL_PASE[sistema]}/auth/pase?t=<JWT>`. JWT ES256, 60 s, `jti` aleatorio, `aud` = sistema,
  `iss` = `INTRANET_URL` (o `INTRANET_PASE_EMISOR`), `vuelta` = la intranet. Firma con
  `INTRANET_PASE_CLAVE_PRIVADA` (PKCS8 PEM, solo en Vercel; sin ella, el pase dice "todavía no está activo"
  y no pasa nada más); la pública sale sola en `/.well-known/jwks.json` (en `PUBLIC_PATHS`, `kid` = huella
  RFC 7638). Código puro con tests en `src/lib/pase/firmar.ts`; URLs en `src/config/sistemas.ts`. El pase
  **nunca crea cuentas**: el sistema de destino busca un usuario que ya exista y esté activo.
- **Maquinaria** (migraciones 26 y 51; hasta el 29/12/2026 se llamaba "Palas cargadoras"): palas,
  barredoras, autoelevadores y otras. **NO hay tabla propia**: una máquina es un `equipos` cuya
  `categoria` es una de `modules/maquinaria/reglas.ts::TIPOS_MAQUINA` (con tests). El motivo es el
  constraint `check_owner` de `certificados`, que admite UN dueño entre empleado | empresa | vehiculo |
  equipo. Colgadas de `equipos` heredan certificados con vencimiento, adjuntos en R2 y RLS (migración 10)
  sin tocar nada. **Sumar un tipo de máquina es agregar un renglón a esa lista**; el valor de `categoria`
  de uno que ya existe no se cambia (es lo guardado en la base). Ficha: marca, modelo, año, horómetro
  (26), patente, n° de motor, combustible, ubicación y titularidad (51); `numero_serie` es serie o
  chasis y `descripcion`, observaciones. Las CHECK de combustible y titularidad espejan
  `COMBUSTIBLES` / `TITULARIDADES`.
  **Una sola pantalla por unidad**: `/palas?empresa=slug&pala=id` (Recursos → Maquinaria; la ruta no
  cambió para no romper links) reusa `EquiposClient` con `maquinaria`, y Habilitaciones la excluye con
  `excluirCategorias={CATEGORIAS_MAQUINARIA}`. Si se saca uno de los dos, la misma máquina aparece en
  dos lugares. Los links a un equipo salen siempre de `hrefEquipo(slug, id, categoria)`, por eso **los
  selects de /dashboard, /vencimientos y el resumen de la empresa traen `equipos.categoria`**: sin esa
  columna el link vuelve silenciosamente al lugar equivocado.
  El horómetro es el km de las camionetas pero **se carga a mano** (las máquinas no tienen el
  checklist por QR: eso lo hace el sistema aparte de checklist.serviwhite.com) y `validarHorometro`
  no lo deja bajar.
- **En los `<select>` de tipo de certificado, la opción "Otro" usa el valor
  `'otro'`, que NO es un UUID**: al guardar va `tipo_id: null` +
  `tipo_nombre_custom`. Ese bug ya se arregló una vez — no lo reintroduzcas.
- **Flota** (migración 20, 02/10/2026): checklist quincenal por QR, kilómetros, novedades y
  mantenimiento. Cada vehículo tiene un `checklist_token` (24 hex) y un QR impreso dentro de la
  camioneta que abre **`/v/<token>`: página PÚBLICA, sin login** (la completa quien maneja). Todo lo
  que escribe pasa por `/api/v/<token>` y `/api/v/<token>/foto` con **service role, después de
  validar el token** (`modules/flota/servidor.ts`); las tablas no tienen policies para anon. Las tres
  rutas, más `/api/cron`, están en `PUBLIC_PATHS` del proxy.
  - Tablas: `vehiculo_checklists` (respuestas/notas/fotos en jsonb por id de ítem),
    `vehiculo_novedades` (lo que hay que arreglar: nace de cada ítem "Mal", de un reporte suelto
    por QR o de Gestión), `vehiculo_mantenimiento_plan` + `vehiculo_services` (el próximo service se
    CALCULA: último service del tipo + intervalo, proyectado con los km/día de los checklists),
    `flota_encargados` (celulares que reciben los avisos) y `flota_avisos` (registro; `clave` única
    = no se manda dos veces lo mismo). Todas con `empresa_id` denormalizado y FK compuesta a
    `vehiculos(id, empresa_id)`, como stock.
  - **El contenido del checklist vive en código** (`modules/flota/reglas.ts`: `FOTOS_CHECKLIST`,
    `SECCIONES_CHECKLIST`, con tests). Sumar o sacar un ítem es editar la lista; las respuestas se
    guardan por id, así que **no le cambies el id a un ítem existente**. Para **sacar** un ítem,
    movelo a `ITEMS_RETIRADOS` (no lo borres): deja de pedirse, el servidor ignora sus respuestas y
    el historial no lo muestra (solo lista los ítems vigentes). El 16/10/2026 se sacaron chaleco,
    botiquín, kit para derrames, envases y carga estibada, y se limpiaron sus respuestas y novedades
    ya guardadas (copia en `respaldo.flota_checklists_items_retirados_20261016` y
    `respaldo.flota_novedades_items_retirados_20261016`). Las balizas también salieron ese día pero
    volvieron enseguida (se compraron para toda la flota): sus respuestas se repusieron del respaldo. "Mal" en un ítem `critico`
    abre una novedad grave y avisa al instante. **"No apta" = tiene novedades graves ABIERTAS**
    (`resumen.ts::noApta`), no "el último checklist dio no apto": se limpia cuando la oficina las
    resuelve. Un ítem que ya tiene una novedad abierta no abre otra en el checklist siguiente.
  - **Vencimiento por período de calendario** (`estadoChecklist`, con tests), no "N días desde el
    último": con `checklist_cada_dias` < 28 los períodos son quincenas (1–14 y 15–fin de mes); con
    ≥ 28, el mes. Hecho en cualquier día del período, queda al día; los primeros
    `GRACIA_CHECKLIST_DIAS` (3) de un período sin checklist son "Toca hacerlo" (`vence_pronto`) y
    después "Vencido". Si se salteó un período entero, está vencido aunque el nuevo esté en gracia.
    **Sin ser estrictos con la fecha** (Brandon, 16/10/2026): hecho en los últimos
    `ADELANTO_CHECKLIST_DIAS` (3) antes de que arranque un período, ya cuenta para ese período
    (`periodoCubierto`): el del 14 cubre la quincena del 15. Uno solo por mes no alcanza igual,
    porque el período que queda sin hacer se ve vencido hasta que se hace.
  - **Envío idempotente**: el celular genera un `envioId` (uuid) al empezar el borrador y el server
    lo usa como `id` del checklist / novedad; un reintento con el mismo id (la respuesta se perdió
    por la señal) devuelve lo ya guardado sin duplicar novedades ni avisos. El borrador vive en
    `localStorage` con modo/paso (se retoma si la cámara mata la pestaña) y se descarta a las 12 h o
    al cambiar de período; el server solo acepta fotos del mes actual o el anterior. Las fotos se
    suben de fondo con timeout y reintentos (el blob queda en memoria): se puede avanzar y solo
    Enviar espera a que estén todas arriba.
  - Un km que no cuadra (menor al último, o un salto imposible) **se guarda igual** marcado
    `km_inconsistente`, no pisa `vehiculos.km_actual` y abre una novedad "Revisar el kilometraje":
    quien está en la camioneta no puede corregir el pasado. El formulario avisa con la MISMA regla
    (`evaluarKm`) y pide confirmar una primera lectura > 500.000 km. Un service cargado en Gestión
    que sube el km pone `km_actualizado_at` = fecha del service, no "ahora".
  - Fotos: se comprimen en el celular (1600 px, JPEG) y suben por el server, así que **no dependen
    del CORS de R2**. Viven en `flota/<vehiculo_id>/<mes>/…` y `/api/archivo` las autoriza por la
    visibilidad del vehículo. `flota` es slug de empresa reservado.
  - Avisos: cron de Vercel (`vercel.json`, lunes a viernes 11:00 UTC = 08:00 AR) en
    `/api/cron/flota`, firmado con `CRON_SECRET`. Arma el resumen del día por empresa
    (`mensajeResumenDiario`, la misma cuenta que ve `/flota`) y lo manda por WhatsApp
    (`lib/whatsapp.ts`, WAHA). **Sin las variables `WHATSAPP_WAHA_*` no se manda nada**: el aviso
    queda registrado como "sin canal" en `flota_avisos`. **Por decisión de Brandon (02/10/2026) el
    WhatsApp queda "en desarrollo"**: `/flota` muestra un cartel en vez de la gestión de encargados
    (`EncargadosClient.tsx` existe pero no se usa). Para habilitarlo: decidir el número, cargar las
    variables y volver a montar `EncargadosClient` en `flota/page.tsx`.
  - Pantallas: `/flota?empresa=slug` (semáforo por vehículo con patente/marca/modelo/año y
    botón "QR" por fila que abre la hoja de esa camioneta con `imprimir=1` y lanza la impresión),
    `/flota/<id>` (ficha: checklists con fotos y comparación con el anterior, novedades,
    mantenimiento, datos, QR y rotación del token), `/flota/qr` (hoja imprimible, 4 por A4) y
    `/flota/datos` (marca/modelo/año de toda la flota en una grilla).
  - La etiqueta impresa dice "Checklist obligatorio" sin frecuencia: se hace los días 1 y 15 y
    puede pasar a mensual sin reimprimir.
  - **Tipo de vehículo** (migración 25, 14/10/2026): `vehiculos.tipo` = pickup | utilitario | furgon |
    trailer (NULL = se deduce del modelo con `inferirTipo`; `tipoDe()` es el que manda). El checklist
    sale de `seccionesPara(tipo)` / `fotosPara(tipo)`: cada ítem/foto declara `para` (por defecto, los
    que tienen motor) y puede cambiar de rótulo según el tipo **sin cambiar el id**. Al trailer no se le
    piden km, tablero, motor, cabina ni elementos obligatorios; tiene sección Enganche y Chasis, y su
    plan es `revision_trailer` cada 12 meses (triggers de alta y de cambio de tipo). Utilitarios y
    furgones revisan compartimento de carga, mampara y puertas; las pickups, tapa/lona de la caja.
    Los patentes de acoplado empiezan con "101" (101AG048TW es un trailer, no un duplicado de AG048TW).
  - **Quién hace el checklist**: cada uno escribe su nombre y apellido (pedido de Brandon, 14/10);
    no hay lista de empleados en la página pública. Queda recordado en el celular (`flota-quien`).
    El server sigue aceptando `realizadoPor` (id de empleado) por compatibilidad, pero el formulario
    manda siempre `nombreLibre`.
  - **Conductor habitual**: también se escribe a mano (`vehiculos.conductor_nombre`, migración 26).
    `conductor_id` quedó sin uso; no volver a la lista de empleados.
  - **Agregar un vehículo**: botón "Agregar vehículo" de `/flota` (`AgregarVehiculo.tsx`: patente, tipo,
    marca, modelo, año y conductor) o desde Habilitaciones. Los dos avisan si la patente ya está en otra
    empresa (`/api/vehiculos/patente`); el token del QR y el plan los pone la base.
  - **Sacar un vehículo de la flota** = `vehiculos.activo = false`, **nunca borrar la fila**: todas
    las consultas filtran `activo` (incluida la del QR público), así que desaparece de las pantallas
    y su QR deja de abrir, pero los checklists y la documentación quedan. Además `vehiculo_checklists`
    y `vehiculo_novedades` tienen FK `on delete restrict`: un vehículo con historial **no se puede**
    borrar. Todavía no hay UI para esto: se hace por SQL (ver
    `supabase/flota_elementos_obligatorios_2026_10_16.sql`, baja de AD778EL).
  - **Documentos desde el QR**: la pantalla del QR muestra seguro/VTV con "Ver documento"; abre
    `/api/v/<token>/documento/<archivoId>`, que solo firma archivos de certificados de ESE vehículo
    (302 a una URL de R2 de 5 min, inline con el nombre original) — para mostrarlo en un control.

---

## 7. Sistema de diseño — UNA sola línea con el CRM (22/10/2026)

**Nombre del sistema: "Gestión de Recursos"** (Brandon, 22/10/2026), par de "Gestión Comercial" (el CRM).
Así aparece en el menú, el inicio, el login ("Sistema de" chico + el nombre grande, como el CRM) y la pestaña.

Pedido de Brandon (22/10/2026): Gestión se ve igual que el **Sistema de Gestión Comercial**
(crm.tecnophos.com.ar, repo `comercial-tecnophos`, sistema visual "Aire" en su `src/index.css` y
`docs/DISENO.md`). Una sola línea de diseño para los dos: si algo cambia allá, se cambia acá.

- **Tokens** (`src/app/globals.css`): los mismos valores del CRM con los nombres de shadcn.
  `background` #f5f4fa (lavanda), `card` blanco, `foreground` #17161f (tinta), `texto-2` #55526a,
  `muted-foreground` #6a677c (texto-3, AA), `muted` #f3f2f8 (suave), `accent` #eeeefd /
  `accent-foreground` #4338ca, `border` #eceaf3, `border-strong`/`input` #d9d6e6, `divisor`, `hover`,
  `primary` #4f46e5 + `primary-hover`. Estados en tres piezas: `success|warning|danger` (cifras,
  puntos, barras), `-subtle` (fondo pastel) y `-text` (texto de la pastilla, AA sobre su fondo).
  `zona` = lavanda del saludo del CRM para el bloque destacado (reemplazó al hero negro).
  Sombras `shadow-tarjeta` y `shadow-flotante`. `rounded-2xl` vale **20px** (radio "tarjeta" del CRM).
- **Recetas** (copiarlas tal cual, son las del CRM):
  - Tarjeta: `rounded-2xl border border-border bg-card shadow-tarjeta`.
  - Título de página: `<h1 className="text-[28px] leading-tight font-semibold tracking-[-0.02em]">`.
    Título de tarjeta: `text-base font-semibold tracking-tight`.
  - Botón principal: `rounded-[10px] bg-primary font-semibold text-primary-foreground hover:bg-primary-hover active:scale-[0.97]`
    (alto 40px). Secundario: `rounded-[10px] border border-border-strong bg-card text-foreground hover:bg-muted`.
    Mejor todavía: `<Button>` de `components/ui/button.tsx`, que ya trae las variantes del CRM.
  - Campo: `min-h-10 rounded-[10px] border border-input bg-card px-3 py-2 text-sm focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/15`.
  - Pestañas: `Segmented` / `SegmentedLocal` (riel `bg-muted` 12px, activa blanca 9px).
  - Menú lateral: filas `h-10 rounded-[10px] px-3 text-sm font-medium`, activa `bg-accent text-accent-foreground`,
    resto `text-texto-2 hover:bg-muted`; íconos `size-[18px]` con trazo 1.75.
- **Sin textos de relleno** (regla de Brandon, 22/10/2026): nada de taglines, textos de ayuda bajo
  los títulos ni etiquetas secundarias ("(opcional)", "(si no…)", "Estado general de…"). Si una
  pantalla los necesita para entenderse, se arregla el layout (p. ej. el campo Nombre del alta de
  usuarios aparece solo cuando no se elige un empleado: `admin/usuarios/QuienEs.tsx`). Cada cambio
  tiene que mejorar a la vez la experiencia de quien usa, de quien programa y de los agentes, sin romper nada.
- **UN solo acento**: índigo (`--primary`). **PROHIBIDO** reintroducir colores por empresa ni
  colores de Tailwind sueltos (`red-500`, `emerald-400`…): todo sale de los tokens.
- **El color solo comunica estado**, siempre con texto o ícono al lado.
- Tema **claro por defecto**; el oscuro usa la misma familia lavanda/índigo en tonos de noche.
- **Componentes obligatorios** (`src/components/ui/`):
  - `EstadoPill` / `EstadoBadgeSuave` — ÚNICO encoding de estado de vencimiento.
  - `Monograma` — avatares de iniciales (`redondo` para personas, como el CRM).
  - `BarraVencimiento`, `Donut` (SVG puro), `Segmented` (tabs), `Button`, `Input`, `Card`, `Table`.
- **AppShell** (`components/layout/AppShell.tsx`): el menú lateral del CRM (248px). Arriba la marca
  (`public/logo-grupo.svg`, el mismo ícono del grupo que el CRM) + "Gestión de Recursos"; el
  **selector de empresas del CRM**: íconos encimados en el botón y casillas en el menú para mirar
  una o varias (la última no se saca); ARCOR no está ahí: se abre desde "Otros sistemas" del Inicio
  (pedido de Brandon, 24/12/2026). Lo tildado vive en la
  URL: `?empresa=a,b` (helpers en `src/lib/empresas-vistas.ts`); sin el parámetro son todas; lo
  último se recuerda en `localStorage.empresa_activa` para las pantallas que no dicen empresa.
  **El menú es el MISMO con una o con varias tildadas** (pedido de Brandon, 12/12/2026), armado
  por `armarMenu` (`components/layout/menu.ts`, con tests): **Menú** (Resumen con una / Inicio con
  varias, Empleados, Vencimientos, Firmas), **Documentación** (Habilitaciones, Mensual, Armar
  carpeta), **Recursos** (Flota, Maquinaria, Stock) y **Administración**. Inicio,
  Empleados, Vencimientos, Flota y Firmas filtran por la lista (sin select de empresa: manda el
  menú). Lo que es de UNA empresa (Habilitaciones = `/empresa/<slug>?vista=documentacion`, Mensual,
  Armar carpeta, Maquinaria, Stock, Pestcontrol) con varias abre su pantalla con `?empresa=a,b` y ahí
  cuenta, entre esas, **las que tienen algo cargado en ESA pantalla** (`contarPorEmpresa` con
  consultas `head` del cliente de la sesión + `elegirConDatos`, ambos en `lib/empresas-vistas.ts`
  y con tests; pedido de Brandon, 12/12/2026: "si Serviwhite no tiene palas, no la sugieras"):
  **una → entra directo** (sin cambiar lo tildado arriba), **varias → `ElegirEmpresa`** con la
  cantidad en cada tarjeta, **ninguna → vacío** y, si la pantalla carga y la persona puede, "Cargar
  la primera en" con todas. Qué cuenta: Maquinaria = máquinas activas; Stock = ítems no archivados; Mensual
  = filas de `documentos_mensuales` (cualquier año); Armar carpeta = empleados activos; Pestcontrol
  = insumos activos; Habilitaciones = `certificados` de la empresa (habilitaciones y programas).
  Habilitaciones pasa por `/habilitaciones`, que solo elige y redirige: **nunca se entra sola en
  una empresa que no se eligió**. Pestcontrol aparece con `vePestcontrol` y alguna empresa a la
  vista que lo lleve, y su "elegí" lista solo esas. La hoja "Más" del celular muestra todo lo
  que no está en la barra de abajo (Firmas incluida). Cambiar de empresa te deja en la MISMA
  pantalla (`destino()`). Abajo, la tarjeta de la
  persona abre Inicio, tema y cerrar sesión. Sin rail de módulos (decisión de Brandon).
- **Pendiente**: el módulo viejo `/comercial` (reemplazado por el CRM) sigue con su estética propia;
  no vale la pena migrarlo.

---

## 8. Archivos adjuntos (R2) — no romper esto

Vercel corta cualquier request > 4.5MB con 413 **antes** de llegar a la app.
Por eso la subida es **directa a R2 con URL prefirmada**:

1. `POST /api/upload-url` → valida sesión + rol + que el certificado sea **visible
   por RLS** → devuelve `{ url, path }`.
2. El browser hace `PUT` directo a R2 (sin límite).
3. `POST /api/upload` (JSON) registra la fila en `archivos` (gated por RLS).

El helper es `src/lib/upload-client.ts` (`subirArchivo`) — usalo siempre; tiene
fallback multipart para archivos ≤4MB si el PUT directo falla. Los comprobantes de sueldo
usan el mismo circuito con `subirRecibo` (`/api/upload-url` con `recurso: 'recibo'`, fila en
`recibos_sueldo` vía `/api/recibos`) y la documentación mensual con `subirDocumento` (`recurso:
'documento'`, fila en `documentos_mensuales` vía `/api/documentos`, path `documentos/<empresaId>/…`
que el registro valida); `GET /api/archivo` elige la tabla dueña por el **prefijo del path**
(`recibos/` → `recibos_sueldo`, `documentos/` → `documentos_mensuales`, resto → `archivos`) y
valida vía RLS antes de firmar. Por eso `recibos` y `documentos` son slugs de empresa reservados.

- `GET /api/archivo` verifica que el archivo exista **vía RLS antes de firmar** la
  URL de descarga (fix de un IDOR real). `DELETE` borra la fila primero y R2 después.
  **No cambiar ese orden ni saltear la verificación.**
- ⚠️ **CORS del bucket:** el PUT directo requiere CORS en el bucket `brandon4320`
  (AllowedOrigins: dominios de la app; Methods PUT/GET/HEAD). Al momento de escribir
  esto estaba **pendiente de configurar en el dashboard de Cloudflare** — si los
  archivos grandes fallan, verificá eso primero.

---

## 8b. Sección Tecnophos - ARCOR (observabilidad del sistema externo)

El sistema de certificados de fumigación de contenedores para ARCOR es **otro proyecto**
(`C:\Dev\Arcor`, repo privado `AgusAlvarez3/tecnophos-arcor`): FastAPI + n8n + Evolution
(WhatsApp) en un droplet, con Google Sheets como fuente de verdad. Gestión **no lo opera**:
solo muestra lo que ese sistema le reporta.

- **Modelo push.** El servicio (`servicio/gestion.py`) y tres workflows de n8n (WF0 fallos,
  WF10 crédito Claude, WF12 guardia WhatsApp) hacen `POST /api/arcor/ingest` con items
  `contenedor` / `evento` / `estado`. n8n no toca Supabase ni conoce el token: llama a
  `POST servicio:8077/gestion/notificar` y el servicio reenvía.
- **Auth del ingest:** `Authorization: Bearer <token>`; sha256 del token en
  `arcor_config.ingest_token_hash` (el route handler usa service role). El token en claro vive
  en el `.env` del droplet y en Bitwarden. **No hay env var nueva en Vercel** a propósito.
  La ruta está en `PUBLIC_PATHS` del proxy. **El hash NO se commitea** (el repo es público):
  la migración 14 lleva un placeholder y el INSERT real se corre solo en el SQL editor. Si la DB
  falla o falta el hash el ingest responde **503**, no 401: un 401 es token equivocado de verdad.
- **Tablas `arcor_*`** (migración 14): `arcor_contenedores` (unique `(contenedor, mes)`, misma
  clave que el appendOrUpdate del Sheets), `arcor_eventos` (log; las alertas con estado usan
  `clave_alerta` + `resuelto_en`: una abierta por clave), `arcor_estado` (clave → último valor:
  whatsapp, claude, heartbeat, publicaciones), `arcor_config`. RLS de lectura
  `app_es_rrhh() and app_ve_todas_empresas()` = `puedeVerArcor()`; **sin policies de
  escritura** para authenticated. No están en `database.ts`: `modules/arcor/db.ts` castea.
- **Silencio del sistema** no vive en la DB: `evaluarSilencio()` compara el heartbeat con
  la hora AR al renderizar (3 h de día, 11 h de noche, y hasta las 08:30 sigue valiendo el umbral
  nocturno porque la guardia de las 08:00 puede demorar). El heartbeat se toca **solo si la request
  procesó al menos un item** (una request que falla entera no es "el sistema está vivo") y guarda
  `procesados`/`errores`.
- **Reglas del ingest para contenedores:** un reporte posterior con MENOS datos no borra lo que
  ya se sabía (booking/OE/hash se conservan si vienen vacíos; observaciones ídem — trampa #17) y
  un contenedor `encontrado` **no vuelve** a `pendiente_arcor`, `revisar_foto` ni `descartado`
  por una foto re-enviada, una fila vieja del NO ENCONTRADOS o una limpieza de la galería. Los `(ilegible)` sin hash se clavean por
  `fecha|lugar|observaciones` (backfill idempotente). Las alertas abiertas se refrescan también en
  `severidad`/`titulo` (warning → critical se ve). Las lecturas (`queries.ts`) **lanzan** si
  Supabase falla y `arcor/error.tsx` lo muestra: en observabilidad, "no pude leer" nunca puede
  parecer "todo en cero". Un contenedor re-enviado sin cambios (mismo estado, publicado, booking,
  OE, lugar y fecha — `fusionarContenedor`) responde `accion: 'sin_cambios'` y **no suma evento**.
- **Lectura del tablero (2026-10-02):** "Pendiente ARCOR" y "Revisar foto" son **colas de todos
  los meses** (`getColasAbiertas`: un pendiente del 30/09 sigue esperando el 1/10) y el tile de
  Revisar foto muestra el mismo número que el botón "Revisar dudosas". El total del mes se compara
  con el mes anterior **hasta el mismo día**. La actividad oculta por defecto `TIPOS_RUIDO`
  (`imagen_ignorada`, `ocr_claude`: eran el 65 % del log; opción "Todo"), cuenta con
  `count: 'exact', head: true` y pagina con cursor `?antes=<ts>,<id>` (el id desempata: un lote
  del ingest graba todos los eventos con el mismo ts). Contenedores: `?q=` busca en todos los
  meses, `?mes=todos` saca el filtro de mes, los descartados solo se ven con su filtro o buscando.
  `AutoRefresh` refresca las pantallas cada 2 min y al volver a la pestaña.
- **Acceso:** `puedeVerArcor(sesion)` (rol RRHH + `empresaAcceso == null`) es el ÚNICO guard
  válido; `puedeAccederModulo(rol, 'arcor')` es más laxo (solo rol) y no alcanza. El hub filtra
  ARCOR con `puedeVerArcor` antes de decidir la redirección directa.
- **Pendiente del lado ARCOR (repo `C:\Dev\Arcor`):** el productor nunca cierra un
  `pendiente_arcor`/`revisar_foto` (WF8, WF11 y la galería no reportan a Gestión), y WF10 ignora
  `sin_credito`. Gestión ya muestra `sin_credito` como crítico; falta que el productor lo alerte.
- Las reglas de negocio espejadas (4 lugares, `mesDeFecha` = pestaña del Sheets, fallback
  BUENOS AIRES) están en `modules/arcor/reglas.ts` **con tests**. Si cambian en el servicio Python,
  cambian acá.
- Fechas en hora AR: `src/lib/fechas-ar.ts` (compartible; comercial tiene su copia histórica).
- **La operación vive en el sistema externo** (páginas `/cargar` y `/cargar/revisar` del droplet):
  Gestión enlaza a ellas desde la sección (`components/arcor/AccionesArcor.tsx`, tile "Revisar
  foto", vista "Carga manual" en la sidebar). URLs centralizadas en `modules/arcor/enlaces.ts`.
  El hub ya no tiene fila externa de ARCOR (se unificó el 2026-09-08).

---

## 8c. Integración con el Sistema de Gestión Comercial (Cloudflare)

El CRM nuevo de los comerciales (repo local `comercial-tecnophos`, Worker en Cloudflare) **lee**
documentación de RRHH para mostrarla en su Biblioteca. Es solo lectura y máquina a máquina:

- `GET /api/externo/comercial/documentos?marca=tecnophos|adc` → certificados **de la empresa**
  (habilitaciones, inscripciones, seguros, PTS) con sus archivos + los últimos 3 meses de las
  carpetas mensuales **ART** y **SVO**. `GET /api/externo/comercial/archivo?tipo=certificado|mensual&id=`
  → `{ url, nombre }` firmada de R2 por 5 min, solo si el archivo entra en el recorte (si no, 404).
- **El recorte vive en `modules/integracion-comercial/reglas.ts`** (con tests). Decisión de Brandon
  (15/10/2026): nada del personal (cursos, médicos, carnets), ni F931, ni recibos. Si cambia, se cambia ahí.
- Auth: `Authorization: Bearer <token>`; sha256 en `integraciones` (clave `comercial`, migración 27,
  RLS prendida sin policies = solo service role). El token en claro es el secret `RRHH_TOKEN` del
  Worker. **El hash no se commitea** (repo público). DB caída o hash faltante → 503, no 401.
- Las rutas están en `PUBLIC_PATHS` del proxy (`/api/externo`) y validan su propio token.

### Recibos de Serviwhite para el sistema de Serviwhite (PRFV) — migración 48

El sistema de Serviwhite (otro repo, otra base) muestra en su módulo PRFV la carpeta "Recibos de
sueldos" del Mensual de **Serviwhite**, para un administrativo sin usuario en Gestión.

- `GET /api/externo/prfv/recibos` → `{ generado, recibos[], sinAtribuir }`;
  `GET /api/externo/prfv/archivo?id=` → `{ url, nombre }` firmada de R2 por 5 min, solo si el
  archivo entra en el recorte (si no, 404). Token en `integraciones` (clave `prfv-recibos`).
- **El recorte vive en `modules/recibos/prfv.ts`** (con tests): nunca salen los recibos de los
  empleados con `empleados.recibo_oculto_prfv` (por el empleado del recibo en las copias
  automáticas, por el apellido en el nombre del archivo en las cargadas a mano), ni un archivo
  cargado a mano que no se pueda atribuir a UNA persona de Serviwhite. Sin ninguna marca → 503.
- La marca solo se cambia por SQL: un trigger impide tocarla desde una sesión, y también cambiarle
  nombre, apellido o empresa a una persona marcada, o borrarla.

### Portal de Trazabilidad (carnets de aplicador)

El Portal de Trazabilidad de Fumigación (`trazabilidad.tecnophos.com.ar`, repo
`trazabilidad-tecnophos`, Worker en Cloudflare) **lee** los carnets de aplicador para armar la
cuadrilla de cada fumigación, así no se cargan dos veces. Solo lectura, máquina a máquina:

- `GET /api/externo/trazabilidad/aplicadores?marca=tecnophos|adc` → aplicadores **activos** con
  certificado "Carnet de Aplicador": nombre, sede (base), número, vencimiento e id del archivo.
  `GET /api/externo/trazabilidad/carnet?id=` → `{ url, nombre, mime }` firmada de R2 por 5 min, solo
  si el archivo es un carnet de aplicador del recorte (si no, 404). El portal la muestra y no la guarda.
- `GET /api/externo/trazabilidad/detectores?marca=tecnophos|adc` → detectores de gas **Dräger**
  activos (tabla `equipos`, por tipo o nombre) con su último certificado "Calibración": nombre, nº de
  serie, sede, emisión, vencimiento e id del archivo. `GET /api/externo/trazabilidad/calibracion?id=`
  → URL firmada de 5 min solo para el certificado de calibración de un detector del recorte (si no, 404).
  Palas, autoelevadores y matafuegos no salen.
- **El recorte vive en `modules/integracion-trazabilidad/reglas.ts`** (con tests). Decisión de
  Brandon (25/11/2026): solo el carnet de aplicador; nada más del legajo (ni DNI/CUIL, médicos,
  cursos, otros carnets ni sueldos). Ampliado el 28/11/2026 a los detectores Dräger y su calibración.
- Auth: igual que el Comercial, clave `trazabilidad` en `integraciones` (migración 40). El token en
  claro es el secret `GESTION_TOKEN` del Worker del portal. **El hash no se commitea.**

---

## 9. Fechas — Argentina (UTC-3), fuente de bugs recurrentes

`new Date('2026-08-10')` es medianoche **UTC** = día anterior a las 21:00 en
Argentina. Patrones obligatorios:

- Para `<input type="date">`: `fecha?.slice(0, 10)`.
- Para MOSTRAR una fecha date-only: `new Date(f.slice(0,10) + 'T12:00:00')`.
- Estado/conteo de días: `getEstadoVencimiento(fecha, alerta_dias)` y
  `diasHastaVencimiento(fecha)` de `src/types/index.ts` — **pasá siempre
  `alerta_dias`** (cada certificado define su ventana de alerta).
- En Comercial (timestamps con hora): `src/modules/comercial/fechas.ts`
  (`fmtFechaAR/fmtHoraAR/fmtFechaHoraAR`, formatean en TZ América/Argentina).

---

## 10. Flujo de trabajo y convenciones

- **`npm run build` SIEMPRE antes de pushear** (compila + typecheck). Si no compila,
  no se pushea.
- **Push a `main` deploya DIRECTO a producción** (no hay staging). El sistema se usa
  a diario: pensá dos veces los cambios destructivos y avisá a Brandon ante cambios
  de flujo grandes. Rollback: desde el dashboard de Vercel.
- **NUNCA** commitear `.env.local` ni secretos (el `.gitignore` ya cubre, no lo toques).
- Migraciones: ver §6 (archivo + aplicar a mano + commit).
- Mutaciones desde client components: patrón `fetch` a una API route +
  `router.refresh()` + `toast` de sonner (nada de `window.location.reload()`).
- Errores al usuario: en RRHH conviven `alert()` viejos y toasts; para código nuevo,
  **toast siempre**, y jamás tragarse un error de Supabase en silencio. El texto sale de
  `mensajeError(e, 'guardar')` (`src/lib/errores.ts`), nunca el mensaje crudo de Postgres;
  en lecturas del server usá `leer(res)` para que un fallo lance en vez de mostrar "Todo al día".
- Búsquedas en listas: `coincide(busqueda, ...campos)` de `src/lib/texto.ts` (por palabras,
  sin acentos, en cualquier orden).
- **Armar carpeta para planta** (`/carpeta?empresa=slug`, 2026-10-03): selección múltiple de la
  documentación de personas (filtro por sector = planta en Rosario), vehículos, empresa y
  mensual; el ZIP se arma en el NAVEGADOR (fflate, nivel 0) bajando cada archivo directo de R2
  con URLs firmadas de `/api/carpeta` (solo lo que la RLS deja ver; los recibos, solo los que esa persona puede abrir).
  Plan B por archivo: `/api/carpeta/archivo` (pasa por el server, hasta ~4 MB). Nombres en
  `modules/documentos/carpeta.ts` ("ART - vence 31-12-2026.pdf"). Depende del CORS de R2 (GET).
- Helpers compartidos (2026-10-02): `lib/paginar.ts` (`traerTodo`: PostgREST corta en 1000
  filas sin avisar, paginá todo lo que pueda crecer), `lib/vencimientos.ts` (links profundos
  `/legajo/<id>?cert=` y `?vista=documentacion&veh=|equipo=`), `lib/archivos-client.ts`
  (ver/borrar adjuntos con toast), `lib/formularios.ts` (números como texto mientras se tipean),
  `lib/imagen.ts` (comprime imágenes antes de subir) y `lib/empleados.ts` (duplicados de alta).
- Después de mutar desde el cliente: estado local + `router.refresh()` (con
  `staleTimes.dynamic=30`, sin el refresh Atrás muestra el estado viejo 30 s).
- Navegación: cada carpeta con `page.tsx` que se visita seguido necesita su `loading.tsx`
  (el de un segmento solo cubre a sus hijos). El hub vive en `src/app/(hub)/` para que su
  loading no envuelva /login ni el QR público.
- Español rioplatense en la UI (vos/agregá/podés).

---

## 11. Estado actual y pendientes (a la fecha de este documento)

**Hecho y estable:** los 3 módulos completos en producción; rediseño RRHH completo
(F1–F4); subida directa a R2; secciones dinámicas de activos; workspace comercial
(tabs Hoy/Por proyecto/Por comercial/Tablero, kanban, métricas por comercial).

**Pendientes conocidos (prioridad aproximada):**
1. **CORS del bucket R2** (§8) — bloquea subidas > 4MB. Config manual en Cloudflare.
2. **F5 diseño**: llevar tokens/EstadoPill a Comercial y Operaciones.
3. **Performance RRHH — HECHO (2026-09)**, mantener el patrón: funciones Vercel en
   `gru1` (vercel.json, colocadas con la DB São Paulo); `loading.tsx` por segmento
   (sin uno, la navegación queda congelada hasta el payload completo — no borrarlos);
   un solo `Promise.all` por página (nada de lookups seriales: filtrar por
   `empresas!inner(slug)`); filtros gruesos por fecha en la DB con holgura ±1 día y
   refinado exacto en JS (`/vencimientos`, `/dashboard`); tabs con `SegmentedLocal`
   (contenido en el payload, sin round-trip; `Segmented` con Links queda para tabs
   que sí cambian los datos); `staleTimes.dynamic=30` en next.config; auth por
   `getClaims()` (con signing keys asimétricas en Supabase verifica local; NO volver
   a `getUser()` en el camino caliente).
4. RRHH: botón **"Renovar"** certificado en el legajo (copiar cert con fecha +1 año).
5. Comercial: **TagPicker UI** (la DB `comercial_tags` + `etiquetas[]` ya existe),
   posponer/snooze de tareas (el PATCH ya acepta `fecha_vencimiento`), marcar
   "en proceso" de 1 toque, recordatorios (`fecha_recordatorio` existe sin uso;
   no hay web-push), tablas de proyectos/clientes como cards en mobile,
   columna `valor_cierre` en proyectos (hoy "monto ganado" usa `valor_estimado`).
6. Operaciones: dashboard de métricas, export PDF del reporte diario.

---

## 12. Gotchas rápidos (aprendidos a golpes)

- `params`/`searchParams` son Promise (Next 16). `proxy.ts`, no middleware.
- Tipos de Supabase para `comercial_*` no existen → `cdb()`/`rows<T>()`.
- `'otro'` en selects de tipo de certificado NO es UUID (§6).
- Guards de UI ⇄ RLS siempre sincronizados (§5). `LEGAJO_ESCRITURA = [admin, usuario]`
  espeja `app_es_rrhh()`.
- Fechas: §9. Todo bug de "aparece un día menos" viene de ahí.
- Strings con acentos en JSX: cuidado con el encoding (hubo mojibake una vez);
  los archivos son UTF-8, no copiar/pegar desde fuentes raras.
- `.no-scrollbar` es una utility propia (globals.css).
- El RRHH multi-empresa incluye a Serviwhite como EMPRESA, pero el **ERP de
  Serviwhite es OTRO proyecto** (repo `serviwhite`) — no confundirlos.
- Assets de marca en `public/`: `logo-*-iso.png` (isologos selector), versiones
  `-blanco` para fondos oscuros. El logo de ADC es el PNG oficial (no recrear en SVG).
- Usuarios reales: Administrador (Brandon), Nicole, Aylen, Mariano (rol `usuario`,
  ven todo), Soledad (`usuario` scoped a Tecnophos Rosario).
- **"Hoy" siempre en hora AR**: `diaClaveAR(new Date())` / `anioMesAR()` / `hoyClave()` /
  `mesActualInput()`. NUNCA `new Date().toISOString().slice(0,10)` ni `getMonth()` a secas
  para decidir un mes o una fecha por defecto (a las 21:00 AR ya es "mañana" en UTC).
- Slugs de empresa reservados: `recibos`, `documentos`, `docs`, `flota`, `agroquimicos` (migraciones 18, 20 y 49 lo imponen).
- `AppShell` recuerda lo elegido solo entre empresas y "todas"; el portal ARCOR nunca queda
  como preferido (si no, /dashboard mostraba la sidebar de ARCOR). En las pantallas que
  aceptan varias empresas (`RUTAS_GLOBALES`: /dashboard, /empleados, /vencimientos, /flota,
  /firmas, y las que piden elegir una: /documentos, /carpeta, /palas, /stock, /pestcontrol,
  /habilitaciones), **no tener `?empresa=` significa "todas"**, no "la última elegida".
