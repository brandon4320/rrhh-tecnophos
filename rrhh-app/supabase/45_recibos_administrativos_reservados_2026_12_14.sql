-- 45 · Recibos de sueldo: los de operarios, abiertos para todo RRHH; los de administrativos y
-- supervisores, RESERVADOS (acuerdo de Brandon, Mariano y Agus, 14/12/2026). Reemplaza a la 42.
--
-- Qué cambia:
--   · Todo usuario RRHH (admin | usuario) ve los recibos de las empresas que ya ve, los carga,
--     usa la pantalla Firmas y manda los avisos. Lo mismo para la carpeta "Recibos de sueldos"
--     del Mensual.
--   · Un recibo es RESERVADO si su empleado tiene `empleados.recibo_reservado = true`. Su fila
--     se ve (nombre, mes, estado, fecha de firma: ninguna columna tiene montos), pero el PDF solo
--     lo abre quien tiene `perfiles.ve_recibos` (Brandon y Mariano). El PDF vive en R2 y solo se
--     abre con una URL firmada por el servidor: las rutas que firman preguntan antes a
--     `app_paths_reservados()` y no firman un path reservado para quien no tiene el permiso.
--     Vale para el original, la copia firmada y la copia del Mensual (clave `recibo-firmado:<id>`).
--   · Los recibos viejos del Mensual cargados a mano (carpetas "Oficina") NO quedan reservados:
--     no están vinculados a un empleado (decisión de Agus, 14/12).
--
-- Para que nadie sin permiso pueda "desreservar" un archivo, la base no le deja:
--   · cambiar `recibo_reservado`, ni el mail ni el CUIL de un empleado reservado (el aviso de
--     firma va a ese mail y se entra con ese CUIL), ni borrarlo (borraría sus recibos en cascada);
--   · modificar ni borrar un recibo de un empleado reservado, ni su copia en el Mensual
--     (borrar la fila y volver a darla de alta apuntando al mismo archivo lo dejaría abierto);
--   · apuntar una fila de `archivos` a un archivo de otra tabla (/api/carpeta, el QR de flota y
--     las integraciones firman `archivos.path` sin pasar por el ruteo por prefijo).
-- El cliente de servicio (firma por link, carga automática, copia al Mensual) y el SQL editor
-- no tienen auth.uid(), así que no los frena nada de esto.
--
-- Quiénes quedan reservados: los de sector Administración, Supervisor o Sistemas (sin importar
-- mayúsculas ni acentos). Un alta o un cambio de sector a uno de esos lo reserva solo; sacarle
-- la reserva a alguien es solo para Brandon y Mariano (o por SQL).
-- Los errores del trigger usan el SQLSTATE propio 'RS403' (no 42501, que es también el de la
-- RLS): /api/empleados/contacto muestra su texto solo para ese código.
--
-- Estado ANTES (13/12/2026, migración 42): ve_recibos solo Administrador y Mariano; el resto no
-- veía ni filas ni carpeta de recibos. Policies: recibos_rrhh_all, documentos_mensuales_rrhh_all
-- y las de lectura de firmas_empleado / recibo_tokens / recibo_mails / recibo_cargas con
-- app_ve_recibos().
--
-- Para volver atrás (= estado de la 42):
--   begin;
--   drop trigger if exists trg_empleados_recibo_reservado on public.empleados;
--   drop policy if exists recibos_lee on public.recibos_sueldo;
--   drop policy if exists recibos_alta on public.recibos_sueldo;
--   drop policy if exists recibos_cambia on public.recibos_sueldo;
--   drop policy if exists recibos_baja on public.recibos_sueldo;
--   create policy recibos_rrhh_all on public.recibos_sueldo for all
--     using ((select app_es_rrhh()) and (select app_ve_recibos()) and exists (select 1 from empleados e where e.id = recibos_sueldo.empleado_id
--       and ((select app_ve_todas_empresas()) or e.empresa_id = (select app_empresa_acceso()))))
--     with check ((select app_es_rrhh()) and (select app_ve_recibos()) and exists (select 1 from empleados e where e.id = recibos_sueldo.empleado_id
--       and ((select app_ve_todas_empresas()) or e.empresa_id = (select app_empresa_acceso()))));
--   drop policy if exists documentos_mensuales_lee on public.documentos_mensuales;
--   drop policy if exists documentos_mensuales_alta on public.documentos_mensuales;
--   drop policy if exists documentos_mensuales_cambia on public.documentos_mensuales;
--   drop policy if exists documentos_mensuales_baja on public.documentos_mensuales;
--   create policy documentos_mensuales_rrhh_all on public.documentos_mensuales for all
--     using ((select app_es_rrhh()) and ((select app_ve_todas_empresas()) or empresa_id = (select app_empresa_acceso()))
--       and (lower(split_part(carpeta, '/', 1)) not like 'recibo%' or (select app_ve_recibos())))
--     with check ((select app_es_rrhh()) and ((select app_ve_todas_empresas()) or empresa_id = (select app_empresa_acceso()))
--       and (lower(split_part(carpeta, '/', 1)) not like 'recibo%' or (select app_ve_recibos())));
--   -- y volver a poner `(select app_ve_recibos()) and` en las cuatro policies de lectura de la sección 5
--   -- (texto completo en la migración 31, sección 6).
--   commit;
-- Las columnas, funciones y CHECK nuevos pueden quedar: sin las policies no cambian nada.

begin;

-- ------------------------------------------------------------
-- 1. Quién es reservado
-- ------------------------------------------------------------
alter table public.empleados add column if not exists recibo_reservado boolean not null default false;
comment on column public.empleados.recibo_reservado is
  'Sus recibos de sueldo se ven en Gestión pero el PDF solo lo abre quien tiene perfiles.ve_recibos (migración 45).';
comment on column public.perfiles.ve_recibos is
  'Abre los PDF de los recibos RESERVADOS (empleados.recibo_reservado). Los demás recibos los ve todo RRHH (migración 45).';

create or replace function public.app_sector_reservado(p_sector text) returns boolean
  language sql immutable set search_path = public as
$$ select coalesce(lower(translate(trim(p_sector), 'ÁÉÍÓÚáéíóú', 'AEIOUaeiou')) in ('administracion', 'supervisor', 'sistemas'), false) $$;

update public.empleados set recibo_reservado = true
 where not recibo_reservado and public.app_sector_reservado(sector);

-- ------------------------------------------------------------
-- 2. Guardia sobre empleados
-- ------------------------------------------------------------
-- "Sin permiso" = hay sesión de usuario (auth.uid()) y no tiene ve_recibos. El cliente de
-- servicio y el SQL editor no tienen auth.uid().
create or replace function public.app_guarda_recibo_reservado() returns trigger
  language plpgsql security definer set search_path = public as
$$
declare
  sin_permiso boolean := auth.uid() is not null and not coalesce(public.app_ve_recibos(), false);
begin
  if tg_op = 'DELETE' then
    if old.recibo_reservado and sin_permiso then
      raise exception 'Solo Brandon o Mariano pueden borrar a un empleado con recibos reservados.'
        using errcode = 'RS403';
    end if;
    return old;
  end if;

  -- Reservar nunca es peligroso: un alta o un CAMBIO a un sector reservado reserva solo.
  -- Solo en esos dos momentos: si fuera en cada update, sacarle la reserva a alguien que
  -- sigue en Administración sería imposible (hasta para Brandon o por SQL).
  if public.app_sector_reservado(new.sector)
     and (tg_op = 'INSERT' or new.sector is distinct from old.sector) then
    new.recibo_reservado := true;
  end if;

  if tg_op = 'UPDATE' and old.recibo_reservado and sin_permiso then
    if not new.recibo_reservado then
      raise exception 'Solo Brandon o Mariano pueden sacarle la reserva de recibos a un empleado.'
        using errcode = 'RS403';
    end if;
    if new.email is distinct from old.email or new.cuil is distinct from old.cuil then
      raise exception 'Solo Brandon o Mariano pueden cambiar el mail o el CUIL de un empleado con recibos reservados.'
        using errcode = 'RS403';
    end if;
  end if;
  return new;
end
$$;

drop trigger if exists trg_empleados_recibo_reservado on public.empleados;
create trigger trg_empleados_recibo_reservado
  before insert or update or delete on public.empleados
  for each row execute function public.app_guarda_recibo_reservado();

-- ------------------------------------------------------------
-- 3. ¿Este archivo es reservado?
-- ------------------------------------------------------------
-- SECURITY DEFINER a propósito: tiene que mirar TODAS las filas que apuntan a ese path, no solo
-- las que la RLS le deja ver a quien pregunta (una fila propia apuntando al archivo de otro no
-- puede abrirlo). Devuelve solo los paths reservados de la lista, nada más.
create or replace function public.app_paths_reservados(p_paths text[]) returns setof text
  language sql stable security definer set search_path = public as
$$
  select r.path from recibos_sueldo r join empleados e on e.id = r.empleado_id
   where e.recibo_reservado and r.path = any(p_paths)
  union
  select r.firmado_path from recibos_sueldo r join empleados e on e.id = r.empleado_id
   where e.recibo_reservado and r.firmado_path = any(p_paths)
  union
  select d.path from documentos_mensuales d
    join recibos_sueldo r on d.clave_externa = 'recibo-firmado:' || r.id::text
    join empleados e on e.id = r.empleado_id
   where e.recibo_reservado and d.path = any(p_paths)
$$;
revoke execute on function public.app_paths_reservados(text[]) from public, anon;
grant execute on function public.app_paths_reservados(text[]) to authenticated, service_role;

-- ¿Esta fila del Mensual es la copia firmada de un recibo reservado?
create or replace function public.app_documento_reservado(p_clave text) returns boolean
  language sql stable security definer set search_path = public as
$$
  select p_clave like 'recibo-firmado:%' and exists (
    select 1 from recibos_sueldo r join empleados e on e.id = r.empleado_id
     where 'recibo-firmado:' || r.id::text = p_clave and e.recibo_reservado)
$$;
revoke execute on function public.app_documento_reservado(text) from public, anon;
grant execute on function public.app_documento_reservado(text) to authenticated, service_role;

-- ------------------------------------------------------------
-- 4. RLS de recibos_sueldo y documentos_mensuales
-- ------------------------------------------------------------
drop policy if exists recibos_rrhh_all on public.recibos_sueldo;
drop policy if exists recibos_lee on public.recibos_sueldo;
drop policy if exists recibos_alta on public.recibos_sueldo;
drop policy if exists recibos_cambia on public.recibos_sueldo;
drop policy if exists recibos_baja on public.recibos_sueldo;

create policy recibos_lee on public.recibos_sueldo for select to authenticated
  using ((select app_es_rrhh()) and exists (select 1 from empleados e where e.id = recibos_sueldo.empleado_id
    and ((select app_ve_todas_empresas()) or e.empresa_id = (select app_empresa_acceso()))));

create policy recibos_alta on public.recibos_sueldo for insert to authenticated
  with check ((select app_es_rrhh()) and exists (select 1 from empleados e where e.id = recibos_sueldo.empleado_id
    and ((select app_ve_todas_empresas()) or e.empresa_id = (select app_empresa_acceso()))));

create policy recibos_cambia on public.recibos_sueldo for update to authenticated
  using ((select app_es_rrhh()) and exists (select 1 from empleados e where e.id = recibos_sueldo.empleado_id
    and ((select app_ve_todas_empresas()) or e.empresa_id = (select app_empresa_acceso()))
    and ((select app_ve_recibos()) or not e.recibo_reservado)))
  with check ((select app_es_rrhh()) and exists (select 1 from empleados e where e.id = recibos_sueldo.empleado_id
    and ((select app_ve_todas_empresas()) or e.empresa_id = (select app_empresa_acceso()))
    and ((select app_ve_recibos()) or not e.recibo_reservado)));

create policy recibos_baja on public.recibos_sueldo for delete to authenticated
  using ((select app_es_rrhh()) and exists (select 1 from empleados e where e.id = recibos_sueldo.empleado_id
    and ((select app_ve_todas_empresas()) or e.empresa_id = (select app_empresa_acceso()))
    and ((select app_ve_recibos()) or not e.recibo_reservado)));

drop policy if exists documentos_mensuales_rrhh_all on public.documentos_mensuales;
drop policy if exists documentos_mensuales_lee on public.documentos_mensuales;
drop policy if exists documentos_mensuales_alta on public.documentos_mensuales;
drop policy if exists documentos_mensuales_cambia on public.documentos_mensuales;
drop policy if exists documentos_mensuales_baja on public.documentos_mensuales;

create policy documentos_mensuales_lee on public.documentos_mensuales for select to authenticated
  using ((select app_es_rrhh()) and ((select app_ve_todas_empresas()) or empresa_id = (select app_empresa_acceso())));

create policy documentos_mensuales_alta on public.documentos_mensuales for insert to authenticated
  with check ((select app_es_rrhh()) and ((select app_ve_todas_empresas()) or empresa_id = (select app_empresa_acceso())));

create policy documentos_mensuales_cambia on public.documentos_mensuales for update to authenticated
  using ((select app_es_rrhh()) and ((select app_ve_todas_empresas()) or empresa_id = (select app_empresa_acceso()))
    and ((select app_ve_recibos()) or not public.app_documento_reservado(clave_externa)))
  with check ((select app_es_rrhh()) and ((select app_ve_todas_empresas()) or empresa_id = (select app_empresa_acceso()))
    and ((select app_ve_recibos()) or not public.app_documento_reservado(clave_externa)));

create policy documentos_mensuales_baja on public.documentos_mensuales for delete to authenticated
  using ((select app_es_rrhh()) and ((select app_ve_todas_empresas()) or empresa_id = (select app_empresa_acceso()))
    and ((select app_ve_recibos()) or not public.app_documento_reservado(clave_externa)));

-- ------------------------------------------------------------
-- 5. Pantalla Firmas para todo RRHH (solo lectura; escribe el servidor)
-- ------------------------------------------------------------
alter policy firmas_empleado_lectura on public.firmas_empleado
  using ((select app_es_rrhh()) and exists (
    select 1 from empleados e where e.id = firmas_empleado.empleado_id
      and ((select app_ve_todas_empresas()) or e.empresa_id = (select app_empresa_acceso()))));

alter policy recibo_tokens_lectura on public.recibo_tokens
  using ((select app_es_rrhh()) and exists (
    select 1 from empleados e where e.id = recibo_tokens.empleado_id
      and ((select app_ve_todas_empresas()) or e.empresa_id = (select app_empresa_acceso()))));

alter policy recibo_mails_lectura on public.recibo_mails
  using ((select app_es_rrhh()) and exists (
    select 1 from empleados e where e.id = recibo_mails.empleado_id
      and ((select app_ve_todas_empresas()) or e.empresa_id = (select app_empresa_acceso()))));

alter policy recibo_cargas_lectura on public.recibo_cargas
  using ((select app_es_rrhh()));

-- ------------------------------------------------------------
-- 6. Cada tabla apunta solo a sus propios archivos
-- ------------------------------------------------------------
-- /api/archivo elige la tabla por el prefijo del path, pero /api/carpeta, el QR de flota y las
-- integraciones firman `archivos.path` directo: una fila de `archivos` apuntando a un recibo
-- lo abriría sin pasar por nada de lo de arriba. Los datos ya cumplen (revisado el 14/12/2026).
alter table public.archivos drop constraint if exists archivos_path_propio;
alter table public.archivos add constraint archivos_path_propio
  check (split_part(path, '/', 1) not in ('recibos', 'documentos', 'firmas', 'pestcontrol', 'flota'));

alter table public.documentos_mensuales drop constraint if exists documentos_mensuales_path_propio;
alter table public.documentos_mensuales add constraint documentos_mensuales_path_propio
  check (path like 'documentos/%');

alter table public.recibos_sueldo drop constraint if exists recibos_sueldo_path_propio;
alter table public.recibos_sueldo add constraint recibos_sueldo_path_propio
  check (path like 'recibos/%' and (firmado_path is null or firmado_path like 'recibos/%'));

-- Control: tiene que listar a los reservados por empresa.
select em.slug, count(*) filter (where e.recibo_reservado) as reservados, count(*) as total
  from empleados e join empresas em on em.id = e.empresa_id
 where e.activo
 group by em.slug order by em.slug;

commit;
