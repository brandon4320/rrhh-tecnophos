-- ============================================================
-- 49 · Stock de agroquímicos de Tecnophos (Bahía Blanca, Rosario y Necochea)
-- ============================================================
-- Pedido de Agustín (24/12/2026). Cada sede de Tecnophos es un DEPÓSITO (= su empresa en
-- Gestión). Catálogo único de productos para las tres. Lo que se puede hacer:
--
--   compra       + en el depósito          solo Bahía Blanca y Rosario (agro_depositos.compra)
--   venta        − en el depósito          a una empresa amiga
--   envio        − en el origen            queda "en tránsito" hasta que el destino lo recibe
--   recepcion    + en el destino           cierra un envío; lo que no llegó queda a la vista
--   salida       − en el depósito          a un trabajo; con_devolucion = queda abierta
--   devolucion   + en el depósito          cierra una salida con devolución (puede volver 0)
--   ajuste       ± diferencia              se carga lo CONTADO y se guarda contra el saldo
--
-- El saldo NUNCA se guarda: es la suma de las líneas de los movimientos no anulados
-- (modules/agroquimicos/reglas.ts). Un error no se edita: se ANULA el movimiento y se
-- carga de nuevo, así queda el rastro.
--
-- ACCESO POR PERSONA Y DEPÓSITO: perfiles.agro_empresas (uuid[], NULL = ninguno), además de
-- ser RRHH. Hoy solo el Administrador, en los tres. Gisela (Bahía Blanca) no tiene usuario
-- todavía; Rosario queda solo para el Administrador hasta que Ricardo tenga el suyo.
--
-- ESCRITURA SOLO POR LAS FUNCIONES agro_* (SECURITY DEFINER): las tablas de movimientos y
-- líneas no tienen policies de escritura. Así las reglas que cruzan filas (quién compra, no
-- recibir dos veces, no devolver más de lo que salió, el ajuste contra el saldo del momento)
-- viven en UN lugar y no se pueden saltear con un POST a mano. Cada función vuelve a
-- verificar sesión, RRHH y depósito.
--
-- Errores de negocio: SQLSTATE 'AG001' con el mensaje para mostrar tal cual en la pantalla.
-- ============================================================

begin;

-- ------------------------------------------------------------
-- 1. Permiso por persona
-- ------------------------------------------------------------
alter table public.perfiles add column if not exists agro_empresas uuid[];
comment on column public.perfiles.agro_empresas is
  'Depósitos de agroquímicos (empresas Tecnophos) que esta persona ve y opera. NULL = ninguno. Se escribe por SQL o con el cliente admin (migración 49).';

create or replace function public.app_agro_empresas() returns uuid[]
  language sql stable security definer set search_path = public as
$$ select coalesce((select agro_empresas from perfiles where id = auth.uid()), '{}'::uuid[]) $$;
revoke execute on function public.app_agro_empresas() from public, anon;
grant execute on function public.app_agro_empresas() to authenticated;

-- (app_agro_envios, más abajo, completa la lectura: necesita la tabla de movimientos.)

-- ------------------------------------------------------------
-- 2. Depósitos (las tres sedes de Tecnophos)
-- ------------------------------------------------------------
create table if not exists public.agro_depositos (
  empresa_id  uuid primary key references public.empresas (id),
  -- Compra a proveedor: Bahía Blanca y Rosario sí, Necochea no.
  compra      boolean not null default false,
  orden       smallint not null default 0
);

-- Por NOMBRE (el slug de prod no se deduce del nombre: la 37 se equivocó así).
insert into public.agro_depositos (empresa_id, compra, orden)
select e.id, v.compra, v.orden
from public.empresas e
join (values ('tecnophos bah_a blanca', true, 1), ('tecnophos rosario', true, 2), ('tecnophos necochea', false, 3))
  as v(patron, compra, orden) on e.nombre ilike v.patron
on conflict (empresa_id) do nothing;

do $$
begin
  if (select count(*) from public.agro_depositos) <> 3 then
    raise exception 'Se esperaban 3 depósitos de Tecnophos y hay %', (select count(*) from public.agro_depositos);
  end if;
end $$;

-- ------------------------------------------------------------
-- 3. Catálogo de productos (uno solo para las tres sedes)
-- ------------------------------------------------------------
create table if not exists public.agro_productos (
  id            uuid primary key default gen_random_uuid(),
  nombre        text not null check (btrim(nombre) <> ''),
  -- Envase y contenido tal como lo dice la factura: "Tarro 14 × 1,5 kg", "Bidón 20 L".
  presentacion  text,
  -- Unidad en la que se cuenta: kilos, litros o unidades (tarros, bidones, cilindros…).
  unidad        text not null check (unidad in ('kg', 'l', 'unidad')),
  -- Cómo se llama la unidad cuando es 'unidad' (tarro, bidón, cilindro, caja, sobre).
  envase        text,
  rubro         text,
  activo        boolean not null default true,
  created_by    uuid default auth.uid() references public.perfiles (id) on delete set null,
  created_at    timestamptz not null default now()
);
create unique index if not exists agro_productos_unico
  on public.agro_productos (lower(btrim(nombre)), lower(coalesce(btrim(presentacion), '')));

-- ------------------------------------------------------------
-- 4. Movimientos y líneas
-- ------------------------------------------------------------
create table if not exists public.agro_movimientos (
  id               uuid primary key default gen_random_uuid(),
  tipo             text not null check (tipo in ('compra', 'venta', 'envio', 'recepcion', 'salida', 'devolucion', 'ajuste')),
  -- Depósito donde pasa: el que compra, vende, envía, recibe, saca o cuenta.
  empresa_id       uuid not null references public.agro_depositos (empresa_id),
  -- Solo en los envíos: a qué depósito va.
  destino_id       uuid references public.agro_depositos (empresa_id),
  fecha            date not null,
  -- Proveedor (compra), cliente (venta), trabajo o lugar (salida).
  contraparte      text,
  comprobante      text,
  notas            text,
  -- Solo en las salidas: true = puede volver algo (queda abierta hasta cargar la devolución).
  con_devolucion   boolean,
  -- La recepción apunta a su envío y la devolución a su salida.
  referencia_id    uuid references public.agro_movimientos (id),
  anulado_at       timestamptz,
  anulado_por      uuid references public.perfiles (id) on delete set null,
  motivo_anulacion text,
  -- Desempata movimientos del mismo día.
  orden            bigint generated always as identity,
  created_by       uuid default auth.uid() references public.perfiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  constraint agro_mov_destino check ((tipo = 'envio') = (destino_id is not null) and destino_id is distinct from empresa_id),
  constraint agro_mov_referencia check ((tipo in ('recepcion', 'devolucion')) = (referencia_id is not null)),
  constraint agro_mov_devolucion check ((tipo = 'salida') = (con_devolucion is not null))
);
create index if not exists agro_movimientos_fecha on public.agro_movimientos (fecha, orden);
create index if not exists agro_movimientos_destino on public.agro_movimientos (destino_id) where destino_id is not null;
-- Un envío se recibe una vez y una salida se cierra una vez (si se anula, se puede volver a cargar).
create unique index if not exists agro_movimientos_referencia_unica
  on public.agro_movimientos (referencia_id) where referencia_id is not null and anulado_at is null;

create table if not exists public.agro_lineas (
  id             uuid primary key default gen_random_uuid(),
  movimiento_id  uuid not null references public.agro_movimientos (id) on delete cascade,
  -- Depósito cuyo saldo mueve la línea (el del movimiento, salvo que se diga otra cosa).
  empresa_id     uuid not null references public.agro_depositos (empresa_id),
  producto_id    uuid not null references public.agro_productos (id),
  -- Con signo: + entra al depósito, − sale.
  cantidad       numeric(14, 3) not null check (cantidad <> 0),
  unique (movimiento_id, producto_id)
);
create index if not exists agro_lineas_producto on public.agro_lineas (producto_id, empresa_id);

-- Remitos, facturas y fotos de cada movimiento (R2, prefijo agroquimicos/<movimiento>/).
create table if not exists public.agro_adjuntos (
  id              uuid primary key default gen_random_uuid(),
  movimiento_id   uuid not null references public.agro_movimientos (id) on delete cascade,
  empresa_id      uuid not null references public.agro_depositos (empresa_id),
  path            text not null unique check (path like 'agroquimicos/%'),
  nombre_archivo  text not null,
  mime_type       text,
  size_bytes      bigint,
  uploaded_by     uuid default auth.uid() references public.perfiles (id) on delete set null,
  created_at      timestamptz not null default now()
);
create index if not exists agro_adjuntos_movimiento on public.agro_adjuntos (movimiento_id);

-- La unidad de un producto no cambia si ya tiene movimientos: 10 kg pasarían a ser 10 litros.
create or replace function public.agro_productos_unidad_fija() returns trigger
  language plpgsql set search_path = public as
$$
begin
  if new.unidad is distinct from old.unidad and exists (select 1 from agro_lineas where producto_id = old.id) then
    raise exception 'Este producto ya tiene movimientos: no se le puede cambiar la unidad.' using errcode = 'AG001';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_agro_productos_unidad_fija on public.agro_productos;
create trigger trg_agro_productos_unidad_fija before update on public.agro_productos
  for each row execute function public.agro_productos_unidad_fija();

-- ------------------------------------------------------------
-- 5. RLS (forma rápida de la migración 21)
-- ------------------------------------------------------------
alter table public.agro_depositos enable row level security;
alter table public.agro_productos enable row level security;
alter table public.agro_movimientos enable row level security;
alter table public.agro_lineas enable row level security;
alter table public.agro_adjuntos enable row level security;

drop policy if exists agro_depositos_lectura on public.agro_depositos;
create policy agro_depositos_lectura on public.agro_depositos for select to authenticated
  using ((select app_es_rrhh()) and cardinality((select app_agro_empresas())) > 0);

-- El catálogo es de todos los que usan agroquímicos: lo leen, lo amplían y lo editan.
-- No se borra (un producto con movimientos se archiva con activo = false).
drop policy if exists agro_productos_lectura on public.agro_productos;
create policy agro_productos_lectura on public.agro_productos for select to authenticated
  using ((select app_es_rrhh()) and cardinality((select app_agro_empresas())) > 0);
drop policy if exists agro_productos_alta on public.agro_productos;
create policy agro_productos_alta on public.agro_productos for insert to authenticated
  with check ((select app_es_rrhh()) and cardinality((select app_agro_empresas())) > 0);
drop policy if exists agro_productos_cambio on public.agro_productos;
create policy agro_productos_cambio on public.agro_productos for update to authenticated
  using ((select app_es_rrhh()) and cardinality((select app_agro_empresas())) > 0)
  with check ((select app_es_rrhh()) and cardinality((select app_agro_empresas())) > 0);

-- Los envíos que salieron de mis depósitos. SECURITY DEFINER porque la policy de
-- agro_movimientos no puede consultar su propia tabla (recursión infinita).
create or replace function public.app_agro_envios() returns uuid[]
  language sql stable security definer set search_path = public as
$$ select coalesce(array_agg(id), '{}'::uuid[]) from agro_movimientos
    where tipo = 'envio' and empresa_id = any(app_agro_empresas()) $$;
revoke execute on function public.app_agro_envios() from public, anon;
grant execute on function public.app_agro_envios() to authenticated;

-- Movimientos: los de mis depósitos, los envíos que vienen a uno de ellos y la recepción de
-- los envíos que salieron de ellos (si no, el origen los vería "en tránsito" para siempre).
-- Sin escritura.
drop policy if exists agro_movimientos_lectura on public.agro_movimientos;
create policy agro_movimientos_lectura on public.agro_movimientos for select to authenticated
  using ((select app_es_rrhh())
         and (empresa_id = any((select app_agro_empresas())::uuid[])
              or destino_id = any((select app_agro_empresas())::uuid[])
              or referencia_id = any((select app_agro_envios())::uuid[])));

-- Líneas: las de mis depósitos y las de todo movimiento que puedo ver (la subconsulta pasa
-- por la RLS de agro_movimientos: qué me mandan y qué recibieron de lo que mandé).
drop policy if exists agro_lineas_lectura on public.agro_lineas;
create policy agro_lineas_lectura on public.agro_lineas for select to authenticated
  using ((select app_es_rrhh())
         and (empresa_id = any((select app_agro_empresas())::uuid[])
              or exists (select 1 from agro_movimientos m where m.id = movimiento_id)));

-- Adjuntos: se ven con el movimiento; se agregan y quitan en los movimientos de mis depósitos.
drop policy if exists agro_adjuntos_lectura on public.agro_adjuntos;
create policy agro_adjuntos_lectura on public.agro_adjuntos for select to authenticated
  using ((select app_es_rrhh()) and exists (select 1 from agro_movimientos m where m.id = movimiento_id));
drop policy if exists agro_adjuntos_alta on public.agro_adjuntos;
create policy agro_adjuntos_alta on public.agro_adjuntos for insert to authenticated
  with check ((select app_es_rrhh())
              and empresa_id = any((select app_agro_empresas())::uuid[])
              and exists (select 1 from agro_movimientos m where m.id = movimiento_id and m.empresa_id = agro_adjuntos.empresa_id)
              and path like 'agroquimicos/' || movimiento_id::text || '/%');
drop policy if exists agro_adjuntos_baja on public.agro_adjuntos;
create policy agro_adjuntos_baja on public.agro_adjuntos for delete to authenticated
  using ((select app_es_rrhh()) and empresa_id = any((select app_agro_empresas())::uuid[]));

-- ------------------------------------------------------------
-- 6. Escritura: funciones con todas las reglas
-- ------------------------------------------------------------

-- Sesión RRHH con acceso a ese depósito; si no, corta.
create or replace function public.agro_exigir_deposito(p_empresa uuid) returns void
  language plpgsql stable security definer set search_path = public as
$$
begin
  if auth.uid() is null or not app_es_rrhh() then
    raise exception 'No tenés permiso para hacer esto.' using errcode = '42501';
  end if;
  if p_empresa is null or not (p_empresa = any(app_agro_empresas())) then
    raise exception 'No tenés acceso a ese depósito.' using errcode = '42501';
  end if;
  if not exists (select 1 from agro_depositos where empresa_id = p_empresa) then
    raise exception 'Ese depósito no existe.' using errcode = 'AG001';
  end if;
end;
$$;
revoke execute on function public.agro_exigir_deposito(uuid) from public, anon, authenticated;

-- Las líneas que manda la pantalla: [{ "producto_id": uuid, "cantidad": n }], n ≥ 0.
-- Devuelve las que tienen cantidad > 0, validadas (el producto existe, sin repetir).
-- p_activos = exigir que no esté archivado: sí al cargar algo nuevo, no al recibir o devolver
-- (ya había salido; si se archivó en el medio, el pendiente se tiene que poder cerrar).
create or replace function public.agro_lineas_validas(p_lineas jsonb, p_activos boolean) returns table (producto_id uuid, cantidad numeric)
  language plpgsql stable security definer set search_path = public as
$$
begin
  if jsonb_typeof(coalesce(p_lineas, '[]'::jsonb)) <> 'array' then
    raise exception 'Las cantidades no tienen el formato esperado.' using errcode = 'AG001';
  end if;
  if exists (
    select 1 from jsonb_array_elements(coalesce(p_lineas, '[]'::jsonb)) l
    where (l ->> 'cantidad') is null or (l ->> 'cantidad')::numeric < 0 or (l ->> 'producto_id') is null
  ) then
    raise exception 'Hay una cantidad vacía o negativa.' using errcode = 'AG001';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_lineas) l group by l ->> 'producto_id' having count(*) > 1
  ) then
    raise exception 'Un producto está cargado dos veces.' using errcode = 'AG001';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_lineas) l
    left join agro_productos p on p.id = (l ->> 'producto_id')::uuid
    where round((l ->> 'cantidad')::numeric, 3) > 0 and (p.id is null or (p_activos and not p.activo))
  ) then
    raise exception 'Hay un producto que no existe o está archivado.' using errcode = 'AG001';
  end if;
  return query
    select (l ->> 'producto_id')::uuid, round((l ->> 'cantidad')::numeric, 3)
    from jsonb_array_elements(p_lineas) l
    where round((l ->> 'cantidad')::numeric, 3) > 0;
end;
$$;
revoke execute on function public.agro_lineas_validas(jsonb, boolean) from public, anon, authenticated;

-- Compra, venta, envío, salida o ajuste. p = {
--   tipo, empresa_id, destino_id?, fecha, contraparte?, comprobante?, notas?, con_devolucion?,
--   lineas: [{ producto_id, cantidad }]   (en el ajuste, cantidad = lo CONTADO)
-- }. Devuelve el id del movimiento.
create or replace function public.agro_registrar(p jsonb) returns uuid
  language plpgsql security definer set search_path = public as
$$
declare
  v_tipo     text := p ->> 'tipo';
  v_empresa  uuid := nullif(p ->> 'empresa_id', '')::uuid;
  v_destino  uuid := nullif(p ->> 'destino_id', '')::uuid;
  v_fecha    date := nullif(p ->> 'fecha', '')::date;
  v_contra   text := nullif(btrim(p ->> 'contraparte'), '');
  v_signo    int;
  v_id       uuid;
  v_n        int;
begin
  perform agro_exigir_deposito(v_empresa);
  if v_tipo is null or v_tipo not in ('compra', 'venta', 'envio', 'salida', 'ajuste') then
    raise exception 'Tipo de movimiento inválido.' using errcode = 'AG001';
  end if;
  if v_fecha is null then raise exception 'Poné la fecha.' using errcode = 'AG001'; end if;
  if v_fecha > (now() at time zone 'America/Argentina/Buenos_Aires')::date + 1 then
    raise exception 'La fecha es futura.' using errcode = 'AG001';
  end if;

  if v_tipo = 'compra' and not (select compra from agro_depositos where empresa_id = v_empresa) then
    raise exception 'Ese depósito no compra a proveedores: recibe envíos de otra sede.' using errcode = 'AG001';
  end if;
  if v_tipo = 'compra' and v_contra is null then raise exception 'Poné el proveedor.' using errcode = 'AG001'; end if;
  if v_tipo = 'venta' and v_contra is null then raise exception 'Poné a quién se le vende.' using errcode = 'AG001'; end if;
  if v_tipo = 'envio' then
    if v_destino is null or v_destino = v_empresa or not exists (select 1 from agro_depositos where empresa_id = v_destino) then
      raise exception 'Elegí a qué sede se envía.' using errcode = 'AG001';
    end if;
  else
    v_destino := null;
  end if;

  -- Un solo movimiento a la vez por depósito: el ajuste calcula contra el saldo de ESTE momento.
  perform pg_advisory_xact_lock(hashtext('agro:' || v_empresa::text));

  insert into agro_movimientos (tipo, empresa_id, destino_id, fecha, contraparte, comprobante, notas, con_devolucion)
  values (v_tipo, v_empresa, v_destino, v_fecha, v_contra,
          nullif(btrim(p ->> 'comprobante'), ''), nullif(btrim(p ->> 'notas'), ''),
          case when v_tipo = 'salida' then coalesce((p ->> 'con_devolucion')::boolean, false) end)
  returning id into v_id;

  if v_tipo = 'ajuste' then
    -- Lo contado (incluso 0) contra el saldo actual del depósito; se guarda la diferencia.
    if exists (
      select 1 from jsonb_array_elements(coalesce(p -> 'lineas', '[]'::jsonb)) l
      where (l ->> 'cantidad') is null or (l ->> 'cantidad')::numeric < 0
    ) then
      raise exception 'Hay un conteo vacío o negativo.' using errcode = 'AG001';
    end if;
    if exists (
      select 1 from jsonb_array_elements(p -> 'lineas') l
      left join agro_productos pr on pr.id = (l ->> 'producto_id')::uuid
      where pr.id is null
    ) or exists (
      select 1 from jsonb_array_elements(p -> 'lineas') l group by l ->> 'producto_id' having count(*) > 1
    ) then
      raise exception 'Hay un producto que no existe o está cargado dos veces.' using errcode = 'AG001';
    end if;
    insert into agro_lineas (movimiento_id, empresa_id, producto_id, cantidad)
    select v_id, v_empresa, c.producto_id, c.contado - c.saldo
    from (
      select (l ->> 'producto_id')::uuid as producto_id, round((l ->> 'cantidad')::numeric, 3) as contado,
             coalesce((select sum(x.cantidad) from agro_lineas x join agro_movimientos m on m.id = x.movimiento_id
                       where x.empresa_id = v_empresa and x.producto_id = (l ->> 'producto_id')::uuid
                         and m.anulado_at is null), 0) as saldo
      from jsonb_array_elements(p -> 'lineas') l
      join agro_productos pr on pr.id = (l ->> 'producto_id')::uuid
    ) c
    where c.contado <> c.saldo;
  else
    v_signo := case v_tipo when 'compra' then 1 else -1 end;
    insert into agro_lineas (movimiento_id, empresa_id, producto_id, cantidad)
    select v_id, v_empresa, l.producto_id, v_signo * l.cantidad from agro_lineas_validas(p -> 'lineas', true) l;
  end if;

  get diagnostics v_n = row_count;
  if v_n = 0 then
    raise exception '%', case when v_tipo = 'ajuste'
      then 'El conteo coincide con el stock: no hay nada que ajustar.'
      else 'Cargá la cantidad de al menos un producto.' end
      using errcode = 'AG001';
  end if;
  return v_id;
end;
$$;
revoke execute on function public.agro_registrar(jsonb) from public, anon;
grant execute on function public.agro_registrar(jsonb) to authenticated;

-- Recibir un envío (lo hace el depósito de destino) o cargar la devolución de una salida
-- (lo hace el mismo depósito). p_lineas = lo que llegó / lo que volvió, por producto (0 vale).
-- Nunca más de lo que salió. Una devolución puede quedar sin líneas: se usó todo.
create or replace function public.agro_cerrar(p_referencia uuid, p_fecha date, p_lineas jsonb, p_notas text)
  returns uuid
  language plpgsql security definer set search_path = public as
$$
declare
  v_ref      agro_movimientos%rowtype;
  v_tipo     text;
  v_deposito uuid;
  v_id       uuid;
  v_n        int;
begin
  -- `for update`: recibir y anular el MISMO envío a la vez se ponen en fila (los locks por
  -- depósito no alcanzan: uno es del destino y el otro del origen).
  select * into v_ref from agro_movimientos where id = p_referencia for update;
  if not found or v_ref.anulado_at is not null then
    raise exception 'Ese movimiento no existe o está anulado.' using errcode = 'AG001';
  end if;
  if v_ref.tipo = 'envio' then
    v_tipo := 'recepcion'; v_deposito := v_ref.destino_id;
  elsif v_ref.tipo = 'salida' and v_ref.con_devolucion then
    v_tipo := 'devolucion'; v_deposito := v_ref.empresa_id;
  else
    raise exception 'Ese movimiento no espera recepción ni devolución.' using errcode = 'AG001';
  end if;
  perform agro_exigir_deposito(v_deposito);
  if p_fecha is null then raise exception 'Poné la fecha.' using errcode = 'AG001'; end if;
  if p_fecha < v_ref.fecha then
    raise exception 'La fecha no puede ser anterior a la del %.', case v_tipo when 'recepcion' then 'envío' else 'retiro' end
      using errcode = 'AG001';
  end if;
  if p_fecha > (now() at time zone 'America/Argentina/Buenos_Aires')::date + 1 then
    raise exception 'La fecha es futura.' using errcode = 'AG001';
  end if;

  perform pg_advisory_xact_lock(hashtext('agro:' || v_deposito::text));
  if exists (select 1 from agro_movimientos where referencia_id = p_referencia and anulado_at is null) then
    raise exception '%', case v_tipo when 'recepcion' then 'Ese envío ya se recibió.' else 'Esa salida ya tiene su devolución.' end
      using errcode = 'AG001';
  end if;

  -- Lo que llega o vuelve tiene que ser de los productos que salieron y no más que eso.
  if exists (
    select 1 from agro_lineas_validas(p_lineas, false) l
    left join agro_lineas s on s.movimiento_id = p_referencia and s.producto_id = l.producto_id
    where s.id is null or l.cantidad > abs(s.cantidad)
  ) then
    raise exception '%', case v_tipo when 'recepcion' then 'No puede llegar más de lo que se envió.' else 'No puede volver más de lo que salió.' end
      using errcode = 'AG001';
  end if;

  insert into agro_movimientos (tipo, empresa_id, fecha, notas, referencia_id, contraparte)
  values (v_tipo, v_deposito, p_fecha, nullif(btrim(p_notas), ''), p_referencia, v_ref.contraparte)
  returning id into v_id;

  insert into agro_lineas (movimiento_id, empresa_id, producto_id, cantidad)
  select v_id, v_deposito, l.producto_id, l.cantidad from agro_lineas_validas(p_lineas, false) l;
  get diagnostics v_n = row_count;
  if v_n = 0 and v_tipo = 'recepcion' then
    raise exception 'Cargá lo que llegó. Si no llegó nada, anulá el envío.' using errcode = 'AG001';
  end if;
  return v_id;
end;
$$;
revoke execute on function public.agro_cerrar(uuid, date, jsonb, text) from public, anon;
grant execute on function public.agro_cerrar(uuid, date, jsonb, text) to authenticated;

-- Anular un movimiento (no se borra: deja de contar y queda tachado con quién y por qué).
-- Un envío ya recibido o una salida ya devuelta se anulan después de anular su cierre.
create or replace function public.agro_anular(p_id uuid, p_motivo text) returns void
  language plpgsql security definer set search_path = public as
$$
declare
  v_mov agro_movimientos%rowtype;
begin
  select * into v_mov from agro_movimientos where id = p_id for update;  -- ver agro_cerrar
  if not found then raise exception 'Ese movimiento no existe.' using errcode = 'AG001'; end if;
  perform agro_exigir_deposito(v_mov.empresa_id);
  if v_mov.anulado_at is not null then raise exception 'Ya estaba anulado.' using errcode = 'AG001'; end if;
  perform pg_advisory_xact_lock(hashtext('agro:' || v_mov.empresa_id::text));
  if exists (select 1 from agro_movimientos where referencia_id = p_id and anulado_at is null) then
    raise exception '%', case v_mov.tipo when 'envio' then 'Ese envío ya se recibió: primero anulá la recepción.'
                                          else 'Esa salida ya tiene su devolución: primero anulá la devolución.' end
      using errcode = 'AG001';
  end if;
  update agro_movimientos
     set anulado_at = now(), anulado_por = auth.uid(), motivo_anulacion = nullif(btrim(p_motivo), '')
   where id = p_id;
end;
$$;
revoke execute on function public.agro_anular(uuid, text) from public, anon;
grant execute on function public.agro_anular(uuid, text) to authenticated;

-- ------------------------------------------------------------
-- 7. Historial de cambios (migración 28)
-- ------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['agro_productos', 'agro_movimientos', 'agro_lineas', 'agro_adjuntos'] loop
    execute format('drop trigger if exists trg_auditoria on public.%I', t);
    execute format('create trigger trg_auditoria after insert or update or delete on public.%I for each row execute function public.app_auditar()', t);
  end loop;
end $$;

-- ------------------------------------------------------------
-- 8. Prefijo de R2 reservado: ninguna empresa ni adjunto suelto puede usar agroquimicos/
--    (/api/archivo elige la tabla dueña por el prefijo del path).
-- ------------------------------------------------------------
alter table public.empresas drop constraint if exists empresas_slug_formato;
alter table public.empresas add constraint empresas_slug_formato
  check (slug ~ '^[a-z0-9][a-z0-9-]*$'
         and slug <> all (array['recibos', 'documentos', 'docs', 'flota', 'agroquimicos']));

alter table public.archivos drop constraint if exists archivos_path_propio;
alter table public.archivos add constraint archivos_path_propio
  check (split_part(path, '/', 1) not in ('recibos', 'documentos', 'firmas', 'pestcontrol', 'flota', 'agroquimicos'));

-- ------------------------------------------------------------
-- 9. Catálogo inicial (nombres de las facturas de compra de Bahía Blanca). Stock en 0.
-- ------------------------------------------------------------
insert into public.agro_productos (nombre, presentacion, unidad, envase, rubro) values
  ('Quickphos tabletas (fosfuro de aluminio 57 %)', 'Tarro 1,5 kg · caja de 14', 'unidad', 'tarro', 'Fumigantes'),
  ('Quickphos pellets (fosfuro de aluminio 56 %)', 'Flask 1 kg', 'unidad', 'flask', 'Fumigantes'),
  ('Quickphos bolsitas (fosfuro de aluminio 56 %)', 'Bolsita 204 g · caja de 70', 'unidad', 'bolsita', 'Fumigantes'),
  ('Fosfuro de hidrógeno', 'Cilindro 22 kg', 'unidad', 'cilindro', 'Fumigantes'),
  ('Kurafos 50', 'Bidón 20 L', 'unidad', 'bidón', 'Insecticidas'),
  ('Kurafos 50', 'Tambor 200 L', 'unidad', 'tambor', 'Insecticidas'),
  ('Kurafos 50', 'Caja 4 × 5 L', 'unidad', 'caja', 'Insecticidas'),
  ('Deltaglex 1,5 EC', 'Caja 12 × 1 L', 'unidad', 'caja', 'Insecticidas'),
  ('Defentox D', 'Bidón 5 L', 'l', null, 'Insecticidas'),
  ('Asi Net', 'Caja 12 × 1 L', 'unidad', 'caja', 'Insecticidas'),
  ('Glifosato 54 %', null, 'l', null, 'Herbicidas'),
  ('Haloxifop 54 %', 'Bidón 10 L', 'l', null, 'Herbicidas'),
  ('Metsulfurón 60 %', 'Sobre 100 g', 'kg', null, 'Herbicidas'),
  ('Aceite Versión', null, 'l', null, 'Coadyuvantes'),
  ('Aceite Natural Óleo', 'Bidón 20 L', 'l', null, 'Coadyuvantes'),
  ('Power Plus II', 'Bidón 20 L', 'l', null, 'Coadyuvantes'),
  ('Corrector H Nova', null, 'l', null, 'Coadyuvantes'),
  ('Corrector Rizospray', 'Bidón 1 L', 'l', null, 'Coadyuvantes')
on conflict do nothing;

-- ------------------------------------------------------------
-- 10. Acceso inicial: solo el Administrador, en los tres depósitos.
--     Gisela (Bahía Blanca) y Ricardo (Rosario) cuando tengan usuario:
--       update perfiles set agro_empresas = array[(select id from empresas where slug = 'tecnophos-bb')]
--        where id = '<id de Gisela>';
-- ------------------------------------------------------------
update public.perfiles
   set agro_empresas = (select array_agg(empresa_id order by orden) from public.agro_depositos)
 where id = 'a5b527a3-847b-4c4d-9be7-58c8533fafba';

commit;

-- Control: los tres depósitos, el catálogo y quién tiene acceso.
select e.nombre, d.compra from public.agro_depositos d join public.empresas e on e.id = d.empresa_id order by d.orden;
select count(*) as productos from public.agro_productos;
select nombre, agro_empresas from public.perfiles where agro_empresas is not null order by nombre;

-- Para volver atrás (sin movimientos cargados):
--   drop table agro_adjuntos, agro_lineas, agro_movimientos, agro_productos, agro_depositos;
--   drop function agro_registrar(jsonb), agro_cerrar(uuid, date, jsonb, text), agro_anular(uuid, text),
--     agro_lineas_validas(jsonb, boolean), agro_exigir_deposito(uuid), agro_productos_unidad_fija(), app_agro_envios(),
--     app_agro_empresas();
--   alter table perfiles drop column agro_empresas;
--   y volver a crear empresas_slug_formato y archivos_path_propio sin 'agroquimicos' (migraciones 20 y 45).
