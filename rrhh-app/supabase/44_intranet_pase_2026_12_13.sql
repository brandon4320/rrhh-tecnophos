-- 44 · Pase de la intranet (13/12/2026). Especificación: Desktop/CLAUDE/intranet/PASE.md.
-- Gestión es la intranet: cada persona entra una sola vez acá y, para abrir otro sistema del grupo
-- (CRM, ERP de Serviwhite, UNIPAR, checklist), Gestión le firma un pase de un solo uso
-- (GET /api/pase?sistema=…). El otro sistema lo verifica y abre su propia sesión.
--
-- NO APLICADA EN PRODUCCIÓN todavía (la aplica Brandon cuando decida activarlo).
-- Solo suma: dos tablas nuevas y sus triggers de historial. No toca usuarios, perfiles, roles ni
-- el ingreso de siempre. Vacía, no cambia nada: nadie tiene pase hasta que Brandon cargue filas.
--
-- 1) intranet_cuentas: quién tiene pase a qué sistema y con qué cuenta de ese sistema (el mail del
--    usuario EN EL OTRO SISTEMA, que no tiene por qué ser el de acá). Solo Brandon da permisos:
--    lee cada uno las suyas, escribe solo el super admin. Auditada como las demás tablas.
-- 2) intranet_pases: registro de cada pase emitido (quién, a qué sistema, con qué cuenta, cuándo).
--    Lo escribe /api/pase con la sesión de la persona (así el historial sabe quién fue), solo para
--    una cuenta suya y activa. Nadie lo edita ni lo borra. Cada fila entra al historial como "alta".
--
-- `nombre` (columna generada) es para el historial: app_auditar() toma `nombre` como etiqueta
-- legible ("crm · juan@tecnophos.com.ar"), así no hace falta tocar esa función.

create table if not exists public.intranet_cuentas (
  id uuid primary key default gen_random_uuid(),
  perfil_id uuid not null references public.perfiles (id) on delete cascade,
  sistema text not null check (sistema in ('crm', 'erp-serviwhite', 'unipar', 'checklist')),
  cuenta text not null check (cuenta = lower(btrim(cuenta)) and cuenta like '%_@_%'),
  activo boolean not null default true,
  creado_por uuid default auth.uid(),
  creado_at timestamptz not null default now(),
  nombre text generated always as (sistema || ' · ' || cuenta) stored,
  unique (perfil_id, sistema)
);

alter table public.intranet_cuentas enable row level security;

drop policy if exists intranet_cuentas_lee on public.intranet_cuentas;
create policy intranet_cuentas_lee on public.intranet_cuentas
  for select to authenticated
  using (perfil_id = (select auth.uid()) or (select app_es_super_admin()));

drop policy if exists intranet_cuentas_crea on public.intranet_cuentas;
create policy intranet_cuentas_crea on public.intranet_cuentas
  for insert to authenticated
  with check ((select app_es_super_admin()));

drop policy if exists intranet_cuentas_cambia on public.intranet_cuentas;
create policy intranet_cuentas_cambia on public.intranet_cuentas
  for update to authenticated
  using ((select app_es_super_admin()))
  with check ((select app_es_super_admin()));

drop policy if exists intranet_cuentas_borra on public.intranet_cuentas;
create policy intranet_cuentas_borra on public.intranet_cuentas
  for delete to authenticated
  using ((select app_es_super_admin()));

create table if not exists public.intranet_pases (
  id uuid primary key default gen_random_uuid(),
  perfil_id uuid not null references public.perfiles (id) on delete cascade,
  sistema text not null check (sistema in ('crm', 'erp-serviwhite', 'unipar', 'checklist')),
  cuenta text not null,
  -- El jti del token: si el otro sistema reporta algo raro, se cruza por acá.
  jti uuid not null unique,
  emitido_at timestamptz not null default now(),
  nombre text generated always as (sistema || ' · ' || cuenta) stored
);

create index if not exists intranet_pases_perfil_idx on public.intranet_pases (perfil_id, emitido_at desc);

alter table public.intranet_pases enable row level security;

drop policy if exists intranet_pases_lee on public.intranet_pases;
create policy intranet_pases_lee on public.intranet_pases
  for select to authenticated
  using (perfil_id = (select auth.uid()) or (select app_es_super_admin()));

-- Solo el propio pase, y solo si tiene esa cuenta activa (la misma regla que /api/pase).
drop policy if exists intranet_pases_registra on public.intranet_pases;
create policy intranet_pases_registra on public.intranet_pases
  for insert to authenticated
  with check (
    perfil_id = (select auth.uid())
    and exists (
      select 1 from public.intranet_cuentas c
      where c.perfil_id = (select auth.uid())
        and c.sistema = intranet_pases.sistema
        and c.cuenta = intranet_pases.cuenta
        and c.activo
    )
  );

revoke update, delete, truncate on public.intranet_pases from anon, authenticated;

-- Historial de cambios (migración 28): las dos tablas al trigger de siempre.
do $$
declare
  t text;
begin
  foreach t in array array['intranet_cuentas', 'intranet_pases'] loop
    execute format('drop trigger if exists trg_auditoria on public.%I', t);
    execute format('create trigger trg_auditoria after insert or update or delete on public.%I for each row execute function public.app_auditar()', t);
  end loop;
end $$;

-- Cómo dar un pase (lo hace Brandon, en el SQL editor o con el cliente admin):
--   insert into intranet_cuentas (perfil_id, sistema, cuenta)
--   values ('<id del perfil>', 'crm', 'juan@tecnophos.com.ar');
-- Cortarlo sin borrar nada: update intranet_cuentas set activo = false where …;
--
-- Para volver atrás (no toca nada más):
--   drop table if exists public.intranet_pases;
--   drop table if exists public.intranet_cuentas;
