-- ============================================================
-- 48 — Recibos de sueldo de Serviwhite para el sistema de Serviwhite (PRFV) (21/12/2026)
-- ============================================================
--
-- Pedido de Agus: un administrativo de Serviwhite que trabaja en el módulo PRFV del sistema
-- de Serviwhite (otro sistema, otra base) y NO tiene usuario en Gestión tiene que ver la
-- carpeta "Recibos de sueldos" del Mensual de Serviwhite, MENOS los recibos de tres personas.
--
-- Cómo:
--   · El sistema de Serviwhite lee por `GET /api/externo/prfv/recibos` y abre cada PDF por
--     `GET /api/externo/prfv/archivo?id=` (URL firmada de R2 por 5 minutos). Máquina a
--     máquina, con token: mismo molde que el Comercial (migración 27). Ver
--     src/modules/recibos/prfv.ts (el recorte, con tests) y prfv-servidor.ts.
--   · `empleados.recibo_oculto_prfv`: los recibos de esa persona NO salen nunca por esa
--     integración, ni los automáticos (por el empleado del recibo) ni los cargados a mano (por
--     el apellido en el nombre del archivo). Un archivo cargado a mano que no se pueda atribuir
--     a UNA persona de Serviwhite tampoco sale (falla cerrado).
--   · Si no hay NINGUNA persona marcada, la integración responde 503 en vez de mostrar todo:
--     así perder las marcas (por ejemplo, volver a crear la columna) no destapa nada.
--   · La marca se pone y se saca solo por SQL o con el cliente de servicio: desde una sesión
--     de Gestión no se puede tocar, ni cambiarle el nombre o el apellido a una persona marcada,
--     ni borrarla (el recorte de los archivos cargados a mano depende de su apellido).
--
-- Quiénes quedan marcados: los tres que pidió Agus (por id; los nombres no van en este repo,
-- que es público).
--
-- ⚠ EL HASH DEL TOKEN NO SE COMMITEA. Lo que va abajo es un placeholder: el UPDATE de verdad se
-- corre aparte (ver el final del archivo).
--
-- ORDEN: aplicar ANTES de mergear el código. Si el código llega primero, la columna no existe,
-- la consulta falla y la integración responde 503 (falla cerrado, no abierto).
--
-- Volver atrás:
--   drop trigger if exists trg_empleados_recibo_oculto_prfv on public.empleados;
--   drop function if exists public.app_guarda_recibo_oculto_prfv();
--   alter table public.empleados drop column if exists recibo_oculto_prfv;
--   delete from public.integraciones where clave = 'prfv-recibos';
-- ============================================================

begin;

alter table public.empleados add column if not exists recibo_oculto_prfv boolean not null default false;
comment on column public.empleados.recibo_oculto_prfv is
  'Sus recibos no salen por la integración con el sistema de Serviwhite (PRFV). Solo por SQL (migración 48).';

update public.empleados set recibo_oculto_prfv = true
 where id in ('6d2d07f5-d09f-4ad4-82d2-9b1abce96171',
              '23ffb93e-0ae1-4734-badb-b20b35b73167',
              'ea47cb5b-6bdf-4ed4-a3b2-1171b3552e3e');

-- "Desde una sesión" = hay auth.uid(). El cliente de servicio y el SQL editor no tienen.
create or replace function public.app_guarda_recibo_oculto_prfv() returns trigger
  language plpgsql security definer set search_path = public as
$$
begin
  if auth.uid() is null then
    return coalesce(new, old);
  end if;
  if tg_op = 'DELETE' then
    if old.recibo_oculto_prfv then
      raise exception 'Este empleado no se puede borrar desde Gestión (recibos fuera de PRFV).'
        using errcode = 'RS403';
    end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    if new.recibo_oculto_prfv then
      raise exception 'La marca de recibos fuera de PRFV se pone solo por SQL.' using errcode = 'RS403';
    end if;
    return new;
  end if;
  if new.recibo_oculto_prfv is distinct from old.recibo_oculto_prfv then
    raise exception 'La marca de recibos fuera de PRFV se cambia solo por SQL.' using errcode = 'RS403';
  end if;
  if old.recibo_oculto_prfv
     and (new.nombre is distinct from old.nombre
          or new.apellido is distinct from old.apellido
          or new.empresa_id is distinct from old.empresa_id) then
    raise exception 'El nombre, el apellido y la empresa de este empleado se cambian solo por SQL (recibos fuera de PRFV).'
      using errcode = 'RS403';
  end if;
  return new;
end
$$;

drop trigger if exists trg_empleados_recibo_oculto_prfv on public.empleados;
create trigger trg_empleados_recibo_oculto_prfv
  before insert or update or delete on public.empleados
  for each row execute function public.app_guarda_recibo_oculto_prfv();

insert into public.integraciones (clave, token_hash, notas)
values (
  'prfv-recibos',
  'PENDIENTE-cargar-a-mano-el-sha256-real',
  'Sistema de Serviwhite (módulo PRFV) -> GET /api/externo/prfv/*. '
  'Solo lee la carpeta Recibos de sueldos del Mensual de Serviwhite, sin los empleados con recibo_oculto_prfv.'
)
on conflict (clave) do nothing;

commit;

-- Control: tienen que salir 3 filas, las tres de serviwhite.
select e.id, s.slug, e.activo
  from public.empleados e join public.empresas s on s.id = e.empresa_id
 where e.recibo_oculto_prfv;

-- ============================================================
-- Y DESPUÉS, una sola vez (no commitear el hash real):
--
--   update public.integraciones set token_hash = '<sha256 del token>' where clave = 'prfv-recibos';
--
-- El token en claro va del lado de Serviwhite (tabla integraciones_externas, migración 0119 de
-- ese repo). Para rotar: generar otro, actualizar los dos lados.
-- ============================================================
