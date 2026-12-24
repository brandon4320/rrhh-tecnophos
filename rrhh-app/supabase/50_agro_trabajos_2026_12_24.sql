-- ============================================================
-- 50 · Agroquímicos: TRABAJOS con salida provisoria (opción A de la demo, Brandon 24/12/2026)
-- ============================================================
-- Un trabajo (un buque, un silo, una planta) es una cosa propia: cliente, lugar, aplicador y
-- fecha. El material SALE del depósito al trabajo (una o varias veces: "llevar más") y queda
-- "en trabajos" hasta CERRARLO. Al cerrar se declara cuánto se usó de cada producto; lo que
-- sobra VUELVE solo al depósito (una devolución con trabajo_id). Así no hace falta adivinar
-- antes cuánto se va a usar.
--
--   abrir    agro_trabajo_abrir(p)              trabajo + primera salida
--   llevar   agro_trabajo_llevar(id, fecha, lineas, notas)   otra salida al mismo trabajo
--   cerrar   agro_trabajo_cerrar(id, fecha, usado, notas)    devolución = llevado − usado
--   reabrir  agro_trabajo_reabrir(id, motivo)   anula la devolución (se cargó mal lo usado)
--   anular   agro_trabajo_anular(id, motivo)    solo abierto: anula sus salidas
--
-- Las salidas de un trabajo se guardan con con_devolucion = false (la columna es de las
-- salidas sueltas de la migración 49, que la pantalla ya no ofrece pero la base sigue
-- aceptando). Las salidas y la devolución de un trabajo NO se anulan sueltas con agro_anular,
-- salvo una salida de un trabajo abierto (un "llevar más" mal cargado).
--
-- El stock en depósito sigue siendo la suma de líneas; "en trabajos" = lo llevado a los
-- trabajos abiertos (modules/agroquimicos/reglas.ts).
--
-- No había movimientos cargados al aplicarla (el módulo es del mismo día).
-- ============================================================

begin;

create table if not exists public.agro_trabajos (
  id               uuid primary key default gen_random_uuid(),
  empresa_id       uuid not null references public.agro_depositos (empresa_id),
  -- Buque, silo, planta: lo que identifica el trabajo en la pantalla.
  lugar            text not null check (btrim(lugar) <> ''),
  cliente          text,
  aplicador        text,
  fecha            date not null,
  notas            text,
  cerrado_at       timestamptz,
  cerrado_por      uuid references public.perfiles (id) on delete set null,
  fecha_cierre     date,
  anulado_at       timestamptz,
  anulado_por      uuid references public.perfiles (id) on delete set null,
  motivo_anulacion text,
  orden            bigint generated always as identity,
  created_by       uuid default auth.uid() references public.perfiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  constraint agro_trabajo_cierre check ((cerrado_at is null) = (fecha_cierre is null)),
  constraint agro_trabajo_estado check (not (cerrado_at is not null and anulado_at is not null))
);
create index if not exists agro_trabajos_empresa on public.agro_trabajos (empresa_id, fecha);

alter table public.agro_movimientos add column if not exists trabajo_id uuid references public.agro_trabajos (id);
create index if not exists agro_movimientos_trabajo on public.agro_movimientos (trabajo_id) where trabajo_id is not null;

-- Solo salidas y devoluciones cuelgan de un trabajo. La devolución de un trabajo no apunta
-- a una salida (cierra todas las del trabajo de una vez).
alter table public.agro_movimientos drop constraint if exists agro_mov_trabajo;
alter table public.agro_movimientos add constraint agro_mov_trabajo
  check (trabajo_id is null or tipo in ('salida', 'devolucion'));
alter table public.agro_movimientos drop constraint if exists agro_mov_referencia;
alter table public.agro_movimientos add constraint agro_mov_referencia
  check (case tipo
           when 'recepcion' then referencia_id is not null
           when 'devolucion' then (referencia_id is not null) <> (trabajo_id is not null)
           else referencia_id is null
         end);
-- Un trabajo se cierra una vez (si se reabre, la devolución queda anulada y se puede volver a cerrar).
create unique index if not exists agro_movimientos_trabajo_cierre
  on public.agro_movimientos (trabajo_id) where tipo = 'devolucion' and anulado_at is null;

-- RLS: los trabajos de mis depósitos. Sin escritura (solo las funciones).
alter table public.agro_trabajos enable row level security;
drop policy if exists agro_trabajos_lectura on public.agro_trabajos;
create policy agro_trabajos_lectura on public.agro_trabajos for select to authenticated
  using ((select app_es_rrhh()) and empresa_id = any((select app_agro_empresas())::uuid[]));

-- ------------------------------------------------------------
-- Helpers
-- ------------------------------------------------------------
create or replace function public.agro_fecha_valida(p_fecha date, p_desde date) returns void
  language plpgsql immutable as
$$
begin
  if p_fecha is null then raise exception 'Poné la fecha.' using errcode = 'AG001'; end if;
  if p_desde is not null and p_fecha < p_desde then
    raise exception 'La fecha no puede ser anterior al inicio del trabajo.' using errcode = 'AG001';
  end if;
end;
$$;
revoke execute on function public.agro_fecha_valida(date, date) from public, anon, authenticated;

create or replace function public.agro_fecha_no_futura(p_fecha date) returns void
  language plpgsql stable as
$$
begin
  if p_fecha > (now() at time zone 'America/Argentina/Buenos_Aires')::date + 1 then
    raise exception 'La fecha es futura.' using errcode = 'AG001';
  end if;
end;
$$;
revoke execute on function public.agro_fecha_no_futura(date) from public, anon, authenticated;

-- Agrega una salida a un trabajo con las líneas que manda la pantalla (cantidades positivas).
create or replace function public.agro_trabajo_salida(t agro_trabajos, p_fecha date, p_lineas jsonb, p_notas text) returns uuid
  language plpgsql security definer set search_path = public as
$$
declare
  v_id uuid;
  v_n  int;
begin
  insert into agro_movimientos (tipo, empresa_id, fecha, contraparte, notas, con_devolucion, trabajo_id)
  values ('salida', t.empresa_id, p_fecha, t.lugar, nullif(btrim(p_notas), ''), false, t.id)
  returning id into v_id;
  insert into agro_lineas (movimiento_id, empresa_id, producto_id, cantidad)
  select v_id, t.empresa_id, l.producto_id, -l.cantidad from agro_lineas_validas(p_lineas, true) l;
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'Cargá la cantidad de al menos un producto.' using errcode = 'AG001'; end if;
  return v_id;
end;
$$;
revoke execute on function public.agro_trabajo_salida(agro_trabajos, date, jsonb, text) from public, anon, authenticated;

-- El trabajo, bloqueado para que dos cierres o un cierre y un "llevar más" se pongan en fila.
create or replace function public.agro_trabajo_tomar(p_id uuid) returns agro_trabajos
  language plpgsql security definer set search_path = public as
$$
declare
  t agro_trabajos;
begin
  select * into t from agro_trabajos where id = p_id for update;
  if not found then raise exception 'Ese trabajo no existe.' using errcode = 'AG001'; end if;
  perform agro_exigir_deposito(t.empresa_id);
  if t.anulado_at is not null then raise exception 'Ese trabajo está anulado.' using errcode = 'AG001'; end if;
  perform pg_advisory_xact_lock(hashtext('agro:' || t.empresa_id::text));
  return t;
end;
$$;
revoke execute on function public.agro_trabajo_tomar(uuid) from public, anon, authenticated;

-- ------------------------------------------------------------
-- Abrir: p = { empresa_id, fecha, lugar, cliente?, aplicador?, notas?, lineas: [{ producto_id, cantidad }] }
-- ------------------------------------------------------------
create or replace function public.agro_trabajo_abrir(p jsonb) returns uuid
  language plpgsql security definer set search_path = public as
$$
declare
  v_empresa uuid := nullif(p ->> 'empresa_id', '')::uuid;
  v_fecha   date := nullif(p ->> 'fecha', '')::date;
  t         agro_trabajos;
begin
  perform agro_exigir_deposito(v_empresa);
  perform agro_fecha_valida(v_fecha, null);
  perform agro_fecha_no_futura(v_fecha);
  if nullif(btrim(p ->> 'lugar'), '') is null then
    raise exception 'Poné el buque, silo o lugar del trabajo.' using errcode = 'AG001';
  end if;
  perform pg_advisory_xact_lock(hashtext('agro:' || v_empresa::text));

  insert into agro_trabajos (empresa_id, lugar, cliente, aplicador, fecha, notas)
  values (v_empresa, btrim(p ->> 'lugar'), nullif(btrim(p ->> 'cliente'), ''), nullif(btrim(p ->> 'aplicador'), ''),
          v_fecha, nullif(btrim(p ->> 'notas'), ''))
  returning * into t;
  perform agro_trabajo_salida(t, v_fecha, p -> 'lineas', null);
  return t.id;
end;
$$;
revoke execute on function public.agro_trabajo_abrir(jsonb) from public, anon;
grant execute on function public.agro_trabajo_abrir(jsonb) to authenticated;

-- ------------------------------------------------------------
-- Llevar más a un trabajo abierto
-- ------------------------------------------------------------
create or replace function public.agro_trabajo_llevar(p_trabajo uuid, p_fecha date, p_lineas jsonb, p_notas text) returns uuid
  language plpgsql security definer set search_path = public as
$$
declare
  t agro_trabajos := agro_trabajo_tomar(p_trabajo);
begin
  if t.cerrado_at is not null then raise exception 'Ese trabajo ya está cerrado: reabrilo para llevar más.' using errcode = 'AG001'; end if;
  perform agro_fecha_valida(p_fecha, t.fecha);
  perform agro_fecha_no_futura(p_fecha);
  return agro_trabajo_salida(t, p_fecha, p_lineas, p_notas);
end;
$$;
revoke execute on function public.agro_trabajo_llevar(uuid, date, jsonb, text) from public, anon;
grant execute on function public.agro_trabajo_llevar(uuid, date, jsonb, text) to authenticated;

-- ------------------------------------------------------------
-- Cerrar: p_usado = [{ producto_id, cantidad }] lo que SE USÓ (0 vale). Un producto llevado
-- que no viene en la lista cuenta como usado entero. Nunca más de lo llevado.
-- Vuelve al depósito: llevado − usado, en una devolución con trabajo_id.
-- ------------------------------------------------------------
create or replace function public.agro_trabajo_cerrar(p_trabajo uuid, p_fecha date, p_usado jsonb, p_notas text) returns uuid
  language plpgsql security definer set search_path = public as
$$
declare
  t    agro_trabajos := agro_trabajo_tomar(p_trabajo);
  v_id uuid;
begin
  if t.cerrado_at is not null then raise exception 'Ese trabajo ya está cerrado.' using errcode = 'AG001'; end if;
  perform agro_fecha_valida(p_fecha, t.fecha);
  perform agro_fecha_no_futura(p_fecha);
  if jsonb_typeof(coalesce(p_usado, '[]'::jsonb)) <> 'array' then
    raise exception 'Las cantidades no tienen el formato esperado.' using errcode = 'AG001';
  end if;
  if exists (
    select 1 from jsonb_array_elements(coalesce(p_usado, '[]'::jsonb)) u
    where (u ->> 'producto_id') is null or (u ->> 'cantidad') is null or (u ->> 'cantidad')::numeric < 0
  ) then
    raise exception 'Hay una cantidad vacía o negativa.' using errcode = 'AG001';
  end if;

  if exists (
    select 1 from jsonb_array_elements(coalesce(p_usado, '[]'::jsonb)) u group by u ->> 'producto_id' having count(*) > 1
  ) then
    raise exception 'Un producto está cargado dos veces.' using errcode = 'AG001';
  end if;
  if not exists (
    select 1 from agro_movimientos m join agro_lineas l on l.movimiento_id = m.id
    where m.trabajo_id = t.id and m.tipo = 'salida' and m.anulado_at is null
  ) then
    raise exception 'Ese trabajo no tiene material: anulalo.' using errcode = 'AG001';
  end if;
  if exists (
    with llevado as (
      select l.producto_id, -sum(l.cantidad) as cant
      from agro_lineas l join agro_movimientos m on m.id = l.movimiento_id
      where m.trabajo_id = t.id and m.tipo = 'salida' and m.anulado_at is null
      group by l.producto_id
    )
    select 1 from jsonb_array_elements(coalesce(p_usado, '[]'::jsonb)) u
    left join llevado c on c.producto_id = (u ->> 'producto_id')::uuid
    where round((u ->> 'cantidad')::numeric, 3) > coalesce(c.cant, 0)
  ) then
    raise exception 'No se puede usar más de lo que se llevó.' using errcode = 'AG001';
  end if;

  insert into agro_movimientos (tipo, empresa_id, fecha, contraparte, notas, trabajo_id)
  values ('devolucion', t.empresa_id, p_fecha, t.lugar, nullif(btrim(p_notas), ''), t.id)
  returning id into v_id;
  insert into agro_lineas (movimiento_id, empresa_id, producto_id, cantidad)
  select v_id, t.empresa_id, c.producto_id, c.cant - coalesce(round((u.x ->> 'cantidad')::numeric, 3), c.cant)
  from (
    select l.producto_id, -sum(l.cantidad) as cant
    from agro_lineas l join agro_movimientos m on m.id = l.movimiento_id
    where m.trabajo_id = t.id and m.tipo = 'salida' and m.anulado_at is null
    group by l.producto_id
  ) c
  left join lateral (
    select x from jsonb_array_elements(coalesce(p_usado, '[]'::jsonb)) x where (x ->> 'producto_id')::uuid = c.producto_id
  ) u on true
  where c.cant - coalesce(round((u.x ->> 'cantidad')::numeric, 3), c.cant) > 0;

  update agro_trabajos set cerrado_at = now(), cerrado_por = auth.uid(), fecha_cierre = p_fecha where id = t.id;
  return v_id;
end;
$$;
revoke execute on function public.agro_trabajo_cerrar(uuid, date, jsonb, text) from public, anon;
grant execute on function public.agro_trabajo_cerrar(uuid, date, jsonb, text) to authenticated;

-- ------------------------------------------------------------
-- Reabrir un trabajo cerrado (se cargó mal lo usado): la devolución queda anulada, con motivo.
-- ------------------------------------------------------------
create or replace function public.agro_trabajo_reabrir(p_trabajo uuid, p_motivo text) returns void
  language plpgsql security definer set search_path = public as
$$
declare
  t agro_trabajos := agro_trabajo_tomar(p_trabajo);
begin
  if t.cerrado_at is null then raise exception 'Ese trabajo está abierto.' using errcode = 'AG001'; end if;
  update agro_movimientos
     set anulado_at = now(), anulado_por = auth.uid(),
         motivo_anulacion = coalesce(nullif(btrim(p_motivo), ''), 'Trabajo reabierto')
   where trabajo_id = t.id and tipo = 'devolucion' and anulado_at is null;
  update agro_trabajos set cerrado_at = null, cerrado_por = null, fecha_cierre = null where id = t.id;
end;
$$;
revoke execute on function public.agro_trabajo_reabrir(uuid, text) from public, anon;
grant execute on function public.agro_trabajo_reabrir(uuid, text) to authenticated;

-- ------------------------------------------------------------
-- Anular un trabajo abierto (se cargó por error): sus salidas dejan de contar.
-- ------------------------------------------------------------
create or replace function public.agro_trabajo_anular(p_trabajo uuid, p_motivo text) returns void
  language plpgsql security definer set search_path = public as
$$
declare
  t agro_trabajos := agro_trabajo_tomar(p_trabajo);
  v_motivo text := nullif(btrim(p_motivo), '');
begin
  if t.cerrado_at is not null then raise exception 'Ese trabajo está cerrado: primero reabrilo.' using errcode = 'AG001'; end if;
  update agro_movimientos
     set anulado_at = now(), anulado_por = auth.uid(), motivo_anulacion = coalesce(v_motivo, 'Trabajo anulado')
   where trabajo_id = t.id and anulado_at is null;
  update agro_trabajos set anulado_at = now(), anulado_por = auth.uid(), motivo_anulacion = v_motivo where id = t.id;
end;
$$;
revoke execute on function public.agro_trabajo_anular(uuid, text) from public, anon;
grant execute on function public.agro_trabajo_anular(uuid, text) to authenticated;

-- ------------------------------------------------------------
-- agro_anular (migración 49): lo de un trabajo pasa por las funciones del trabajo, salvo
-- una salida de un trabajo abierto (un "llevar más" mal cargado).
-- ------------------------------------------------------------
create or replace function public.agro_anular(p_id uuid, p_motivo text) returns void
  language plpgsql security definer set search_path = public as
$$
declare
  v_mov agro_movimientos%rowtype;
  v_abierto boolean;
begin
  select * into v_mov from agro_movimientos where id = p_id for update;  -- ver agro_cerrar
  if not found then raise exception 'Ese movimiento no existe.' using errcode = 'AG001'; end if;
  perform agro_exigir_deposito(v_mov.empresa_id);
  if v_mov.anulado_at is not null then raise exception 'Ya estaba anulado.' using errcode = 'AG001'; end if;
  if v_mov.trabajo_id is not null then
    if v_mov.tipo = 'devolucion' then
      raise exception 'Es el cierre de un trabajo: reabrí el trabajo.' using errcode = 'AG001';
    end if;
    select cerrado_at is null and anulado_at is null into v_abierto from agro_trabajos where id = v_mov.trabajo_id for update;
    if not v_abierto then
      raise exception 'El trabajo ya está cerrado: reabrilo para corregir lo que se llevó.' using errcode = 'AG001';
    end if;
    if not exists (select 1 from agro_movimientos where trabajo_id = v_mov.trabajo_id and tipo = 'salida' and anulado_at is null and id <> p_id) then
      raise exception 'Es lo único que se llevó a ese trabajo: anulá el trabajo.' using errcode = 'AG001';
    end if;
  end if;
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

-- agro_cerrar (migración 49) no cierra las salidas de un trabajo: esas se cierran con el trabajo.
-- (Tienen con_devolucion = false, así que ya las rechaza con "no espera devolución".)

-- Historial de cambios (migración 28).
drop trigger if exists trg_auditoria on public.agro_trabajos;
create trigger trg_auditoria after insert or update or delete on public.agro_trabajos
  for each row execute function public.app_auditar();

commit;

-- Control
select count(*) as trabajos from public.agro_trabajos;

-- Para volver atrás (sin trabajos cargados):
--   drop function agro_trabajo_abrir(jsonb), agro_trabajo_llevar(uuid, date, jsonb, text),
--     agro_trabajo_cerrar(uuid, date, jsonb, text), agro_trabajo_reabrir(uuid, text), agro_trabajo_anular(uuid, text),
--     agro_trabajo_salida(agro_trabajos, date, jsonb, text), agro_trabajo_tomar(uuid), agro_fecha_valida(date, date),
--     agro_fecha_no_futura(date);
--   alter table agro_movimientos drop constraint agro_mov_trabajo, drop column trabajo_id;
--   volver a crear agro_mov_referencia y agro_anular como en la migración 49; drop table agro_trabajos.
