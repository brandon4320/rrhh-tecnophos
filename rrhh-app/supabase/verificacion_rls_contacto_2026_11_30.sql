-- ============================================================
-- Verificación de la RLS al editar el mail y el CUIL de un empleado
-- (botón "editar" de /firmas, 30/11/2026). Se puede correr cuando sea.
-- ============================================================
--
-- Para qué: comprobar, sin entrar con la cuenta de nadie, que la policy
-- `empleados_rrhh_all` (migración 02, reescrita por la 21) deja que cada
-- persona EDITE solo a los empleados de las empresas que ve.
--
-- Importa porque hasta ahora `empleados` no se escribía desde ninguna
-- pantalla: se daba de alta y listo. Con el botón nuevo hay un UPDATE que sale
-- del navegador, y el route handler lo manda con el cliente de SESIÓN justamente
-- para que la frontera sea esta policy y no un `if` del server.
--
-- Cómo funciona: por cada perfil se cambia el rol de la sesión a
-- `authenticated` y se finge su JWT con `request.jwt.claims`, que es de donde
-- sale `auth.uid()`. Es la misma puerta que atraviesa la app.
--
-- NO escribe nada: el UPDATE de prueba pisa el mail con su propio valor
-- (`set email = email`) y además todo pasa dentro de un `begin … rollback`.
--
-- Qué tiene que dar:
--
--   · rol admin o usuario, sin empresa_acceso  → puede_editar = todos
--   · rol admin o usuario, con empresa_acceso  → puede_editar = SOLO los de esa
--     empresa (ej. Soledad: los de Tecnophos Rosario y ninguno más)
--   · roles de Operaciones/Comercial           → puede_editar = 0, siempre
--
-- Si alguna fila muestra que alguien puede editar a gente de una empresa que
-- no ve, el botón de /firmas es un agujero y hay que frenarlo.
-- ============================================================

begin;

create temp table rls_contacto (
  quien        text,
  rol          text,
  empresa      text,
  ve_empleados int,
  puede_editar int
) on commit drop;

grant insert on rls_contacto to authenticated;

-- ⚠ Solo para que el editor de Supabase no corte el script con "esta consulta
-- crea una tabla sin RLS". No aplica a una tabla temporal, pero si se acepta
-- la corrección que ofrece (prender RLS sin policy) el bloque de abajo no
-- puede ni escribir sus propios conteos. Se prende y se deja pasar.
alter table rls_contacto enable row level security;
create policy rls_contacto_abierta on rls_contacto for all using (true) with check (true);

do $$
declare
  usuarios jsonb;
  u jsonb;
  n_ve int;
  n_edita int;
begin
  -- La lista se arma ANTES de cambiar de rol: como authenticated, `perfiles`
  -- solo deja leer la fila propia (migración 22).
  select jsonb_agg(
           jsonb_build_object('id', p.id, 'nombre', p.nombre, 'rol', p.rol,
                              'empresa', e.nombre)
           order by p.nombre)
    into usuarios
    from perfiles p
    left join empresas e on e.id = p.empresa_acceso;

  perform set_config('role', 'authenticated', true);

  for u in select * from jsonb_array_elements(usuarios) loop
    perform set_config('request.jwt.claims',
                       jsonb_build_object('sub', u->>'id', 'role', 'authenticated')::text,
                       true);

    select count(*) into n_ve from empleados where activo;

    -- El UPDATE de verdad, con el mismo valor que ya tiene: lo que se mide es
    -- a cuántas filas LLEGA, no qué les escribe.
    with tocadas as (
      update empleados set email = email where activo returning 1
    )
    select count(*) into n_edita from tocadas;

    insert into rls_contacto values (
      u->>'nombre', u->>'rol', coalesce(u->>'empresa', 'todas'), n_ve, n_edita
    );
  end loop;
exception
  when insufficient_privilege then
    raise notice 'Cortado por permiso denegado: %', sqlerrm;
end $$;

reset role;

select * from rls_contacto order by puede_editar desc, quien;

-- Y el detalle de quién queda al alcance de la persona con empresa acotada:
-- tiene que ser una sola empresa.
select r.quien, r.rol, r.empresa, r.ve_empleados, r.puede_editar
  from rls_contacto r
 where r.empresa <> 'todas';

rollback;

-- ============================================================
-- El caso `anon` no está acá porque no se puede fingir con un JWT: se prueba
-- pegándole a la API con la clave anónima (AGENTS.md §5). Lo que tiene que
-- contestar un PATCH a /rest/v1/empleados con la anon key es
-- `new row violates row-level security policy`, no un 200.
-- ============================================================
