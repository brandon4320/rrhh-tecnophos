-- 43 · Planilla de accesos de la intranet (pantalla /accesos).
--
-- Pedido de Brandon (13/12/2026): pasar a Gestión de Recursos la maqueta aprobada
-- (maquetas/intranet-accesos) donde él y Agus Alvarez anotan a qué sistemas y funciones va a
-- entrar cada persona en la intranet única. ES UNA PLANILLA DE PLANIFICACIÓN: no cambia el
-- permiso real de nadie en ningún sistema (ni acá, ni en el CRM, ni en el ERP).
--
-- 1. Rol nuevo `accesos`: un usuario que SOLO entra a esta pantalla. No es RRHH
--    (app_es_rrhh() sigue siendo admin|usuario), así que la RLS existente no le da nada:
--    ni empleados, ni legajos, ni recibos, ni documentos, ni flota. El hub lo manda a /accesos.
-- 2. Permiso por persona `perfiles.ve_accesos` (como ve_recibos / ve_pestcontrol). Hoy solo
--    lo tiene Brandon (Administrador). A Agus se le da al crearle el usuario con el rol
--    "Solo Accesos" desde /admin/usuarios (el alta lo prende sola).
-- 3. Tabla `accesos_personas`: una fila por persona de la planilla con lo marcado en jsonb
--    (misma forma que la maqueta: {rol, soloVer, recibos, acc}). El catálogo de sistemas y
--    funciones vive en código (src/modules/accesos/catalogo.ts), no en la base.
--    Baja = activo false (nunca se borra: no hay policy de delete).
--    `version` sube en cada guardado: la pantalla guarda "si nadie la tocó desde que la leí"
--    y si Agus y Brandon tocan a la misma persona a la vez, el segundo recarga en vez de pisar.
-- 4. Historial: trigger `trg_auditoria` (migración 28) en la tabla nueva.
--
-- SOLO AGREGA (regla de Brandon hasta el pase a la intranet): ningún usuario, login, rol ni
-- permiso existente se borra, renombra, desactiva ni cambia. El CHECK de roles se rehace con la
-- MISMA lista más 'accesos' (todos los perfiles de hoy siguen valiendo); la columna nueva nace en
-- false para todos y solo se prende para Administrador. "Usuarios de hoy que se cierran" es una
-- nota de texto en la planilla: no cierra nada.
--
-- LOS DATOS INICIALES NO ESTÁN EN ESTE ARCHIVO: son nombres y correos reales y el repo es
-- público. Se cargan aparte en el SQL editor, después de esta migración (archivo local
-- intranet/43_accesos_datos_iniciales.sql, armado desde accesos-marcados.json).

begin;

-- 1. Rol nuevo -------------------------------------------------------------------------------
alter table public.perfiles drop constraint if exists perfiles_rol_check;
alter table public.perfiles add constraint perfiles_rol_check check (rol = any (array[
  'admin', 'usuario', 'admin_adc', 'supervisor', 'operario', 'admin_unipar',
  'direccion', 'gerente_comercial', 'vendedor', 'asistente_comercial',
  'accesos'
]));

-- 2. Permiso por persona ---------------------------------------------------------------------
alter table public.perfiles add column if not exists ve_accesos boolean not null default false;

create or replace function public.app_ve_accesos() returns boolean
  language sql stable security definer set search_path = public as
$$ select coalesce((select ve_accesos from perfiles where id = auth.uid()), false) $$;
revoke execute on function public.app_ve_accesos() from public, anon;
grant execute on function public.app_ve_accesos() to authenticated;

update public.perfiles
   set ve_accesos = true
 where id = 'a5b527a3-847b-4c4d-9be7-58c8533fafba'   -- Administrador (Brandon)
returning nombre, rol, ve_accesos;

-- 3. La planilla -----------------------------------------------------------------------------
create table if not exists public.accesos_personas (
  id                      uuid primary key default gen_random_uuid(),
  -- Clave estable de la persona (la de la maqueta: brandon, mariano, ruano…).
  slug                    text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]*$'),
  nombre                  text not null check (length(trim(nombre)) > 0),
  -- Usuario o correo con el que va a entrar.
  login                   text not null default '',
  -- Nota: con qué usuarios entra hoy y se cierran al pasar a la intranet. Solo texto, no hace nada.
  usuarios_hoy            text not null default '',
  orden                   int not null default 0,
  activo                  boolean not null default true,
  marcado                 jsonb not null default '{"rol":"custom","soloVer":false,"recibos":false,"acc":{}}'::jsonb
                          check (jsonb_typeof(marcado) = 'object'),
  version                 int not null default 1,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  actualizado_por         uuid references public.perfiles (id) on delete set null,
  actualizado_por_nombre  text
);
create index if not exists accesos_personas_orden on public.accesos_personas (activo, orden, nombre);

-- Quién y cuándo tocó la fila por última vez, y la versión. Lo pone la base (no el navegador).
create or replace function public.accesos_personas_sello() returns trigger
  language plpgsql security definer set search_path = public as
$$
begin
  new.updated_at := now();
  new.actualizado_por := auth.uid();
  new.actualizado_por_nombre := (select nombre from perfiles where id = auth.uid());
  if tg_op = 'UPDATE' then
    new.version := old.version + 1;
    new.created_at := old.created_at;
  end if;
  return new;
end
$$;
revoke execute on function public.accesos_personas_sello() from public, anon, authenticated;

drop trigger if exists trg_accesos_personas_sello on public.accesos_personas;
create trigger trg_accesos_personas_sello before insert or update on public.accesos_personas
  for each row execute function public.accesos_personas_sello();

-- RLS: leer, agregar y editar solo con ve_accesos. Sin delete (la baja es activo = false).
alter table public.accesos_personas enable row level security;

drop policy if exists accesos_personas_lee on public.accesos_personas;
create policy accesos_personas_lee on public.accesos_personas
  for select to authenticated using ((select app_ve_accesos()));

drop policy if exists accesos_personas_alta on public.accesos_personas;
create policy accesos_personas_alta on public.accesos_personas
  for insert to authenticated with check ((select app_ve_accesos()));

drop policy if exists accesos_personas_edita on public.accesos_personas;
create policy accesos_personas_edita on public.accesos_personas
  for update to authenticated using ((select app_ve_accesos())) with check ((select app_ve_accesos()));

-- 4. Historial (migración 28) ----------------------------------------------------------------
drop trigger if exists trg_auditoria on public.accesos_personas;
create trigger trg_auditoria after insert or update or delete on public.accesos_personas
  for each row execute function public.app_auditar();

commit;

-- Control: solo Administrador con ve_accesos (y los roles de siempre sin cambios), la tabla con RLS y sus dos triggers.
select nombre, rol, ve_accesos from public.perfiles order by nombre;
select relname, relrowsecurity from pg_class where relname = 'accesos_personas';
select tgname from pg_trigger where tgrelid = 'public.accesos_personas'::regclass and not tgisinternal order by tgname;

-- Para volver atrás (si hiciera falta):
--   drop table public.accesos_personas; drop function public.accesos_personas_sello();
--   drop function public.app_ve_accesos(); alter table public.perfiles drop column ve_accesos;
--   (y sacar 'accesos' de perfiles_rol_check cuando no quede ningún perfil con ese rol)
