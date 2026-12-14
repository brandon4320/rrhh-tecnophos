-- ============================================================
-- 47 — Quién abre los recibos de sueldo, por persona y por empresa (14/12/2026)
-- ============================================================
--
-- Pedido de Brandon y Mariano, por medio de Agus:
--   · Brandon y Mariano (perfiles.ve_recibos) abren TODO, como hasta ahora.
--   · Aylen abre los recibos de operarios y supervisores de todas las empresas MENOS Rosario.
--   · Soledad abre los de Rosario.
--   · El resto de RRHH (Magali, Nicole, Marcelo y cualquier usuario nuevo) NO abre ninguno.
--   · Los de Administración y Sistemas (empleados.recibo_reservado, migraciones 45 y 46)
--     siguen siendo solo de Brandon y Mariano, aunque la empresa esté en la lista.
--
-- Qué NO cambia: todo RRHH sigue viendo la lista de recibos (nombre, mes, estado, fecha de
-- firma; ninguna columna tiene montos), los carga, usa la pantalla Firmas y manda los
-- avisos. Lo que se cierra es abrir el PDF: /api/archivo, /api/carpeta y
-- /api/carpeta/archivo preguntan a app_paths_bloqueados() y no firman la URL.
--
-- Cómo:
--   · perfiles.recibos_empresas (uuid[]): las empresas cuyos recibos abre esa persona.
--     NULL = ninguna. Se escribe solo por SQL o con el cliente admin (perfiles es de solo
--     lectura para los usuarios, migración 22). Una empresa nueva NO se suma sola: si Aylen
--     tiene que abrirla, se agrega a su lista.
--   · app_paths_bloqueados(paths): de esos paths, los que la persona de la sesión NO puede
--     abrir. Cuenta el recibo original, el firmado, la copia firmada del Mensual y también
--     todo lo que esté en la carpeta "Recibos de sueldos" del Mensual (los cargados a mano).
--
-- Volver atrás (deja todo como después de la 46: todo RRHH abre operarios y supervisores):
--   update public.perfiles set recibos_empresas = null;
--   y volver el código a llamar a app_paths_reservados (la función sigue existiendo).
--   Para borrar lo nuevo: drop function public.app_paths_bloqueados(text[]);
--   drop function public.app_recibos_empresas(); alter table public.perfiles drop column recibos_empresas;
--
-- ORDEN: aplicar ANTES de mergear el código que llama a app_paths_bloqueados. Si el
-- código llega primero, la función no existe y nadie sin ve_recibos abre ningún recibo
-- hasta que se aplique (falla cerrado, no abierto).
-- ============================================================

begin;

alter table public.perfiles add column if not exists recibos_empresas uuid[];
comment on column public.perfiles.recibos_empresas is
  'Empresas cuyos recibos de sueldo (no reservados) abre esta persona. NULL = ninguna. ve_recibos abre todo (migración 47).';

create or replace function public.app_recibos_empresas() returns uuid[]
  language sql stable security definer set search_path = public as
$$ select coalesce((select recibos_empresas from perfiles where id = auth.uid()), '{}'::uuid[]) $$;
revoke execute on function public.app_recibos_empresas() from public, anon;
grant execute on function public.app_recibos_empresas() to authenticated, service_role;

create or replace function public.app_paths_bloqueados(p_paths text[]) returns setof text
  language plpgsql stable security definer set search_path = public as
$$
declare
  v_emp uuid[];
begin
  if public.app_ve_recibos() then
    return;
  end if;
  v_emp := public.app_recibos_empresas();
  return query
    select r.path from recibos_sueldo r join empleados e on e.id = r.empleado_id
     where r.path = any(p_paths)
       and (e.recibo_reservado or not (e.empresa_id = any(v_emp)))
    union
    select r.firmado_path from recibos_sueldo r join empleados e on e.id = r.empleado_id
     where r.firmado_path = any(p_paths)
       and (e.recibo_reservado or not (e.empresa_id = any(v_emp)))
    union
    select d.path from documentos_mensuales d
      left join recibos_sueldo r on d.clave_externa = 'recibo-firmado:' || r.id::text
      left join empleados e on e.id = r.empleado_id
     where d.path = any(p_paths)
       and (coalesce(e.recibo_reservado, false)
            or ((r.id is not null or lower(split_part(d.carpeta, '/', 1)) like 'recibo%')
                and not (d.empresa_id = any(v_emp))));
end
$$;
revoke execute on function public.app_paths_bloqueados(text[]) from public, anon;
grant execute on function public.app_paths_bloqueados(text[]) to authenticated, service_role;

-- Aylen: todas las empresas menos Tecnophos Rosario.
update public.perfiles
   set recibos_empresas = (select array_agg(id order by slug) from public.empresas
                            where slug in ('adc', 'serviwhite', 'tecnophos-bb', 'tecnophos-necochea'))
 where id = 'ec42854d-eb2a-4fe5-8a2b-d62bd0bea572';

-- Soledad: Tecnophos Rosario.
update public.perfiles
   set recibos_empresas = array[(select id from public.empresas where slug = 'tecnophos-rosario')]
 where id = 'e6fe9f6c-c419-4651-b3c7-d85e2e249d7c';

commit;

-- Control: Brandon y Mariano con ve_recibos; Aylen con 4 empresas sin Rosario; Soledad con
-- Rosario; el resto sin nada.
select p.nombre, p.ve_recibos,
       (select string_agg(e.slug, ', ' order by e.slug) from public.empresas e
         where e.id = any(p.recibos_empresas)) as abre_recibos_de
  from public.perfiles p
 order by p.ve_recibos desc, p.nombre;
