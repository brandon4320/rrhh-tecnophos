-- ============================================================
-- Verificación de las migraciones 45 a 47 (quién abre cada recibo de sueldo)
-- Se corre DESPUÉS de aplicar la 47. NO escribe nada: todo termina en `rollback`.
-- ============================================================
--
-- Por cada usuario de Gestión se finge su sesión (rol `authenticated` + su JWT en
-- `request.jwt.claims`, de donde sale auth.uid()), que es la misma puerta que usa la app,
-- y se prueba sobre UN recibo de un empleado reservado y UNO de un operario:
--
--   ve_rec / ve_res      cuántos recibos ve en total / cuántos de reservados
--   abre_res             ¿la base le diría a /api/archivo que lo puede abrir?
--                        (= el path NO sale de app_paths_bloqueados, migración 47)
--   abre_op / abre_ros   lo mismo para un operario de Tecnophos Bahía Blanca / de Rosario
--   cambia_res           ¿puede modificar el recibo reservado? (update de `notas`)
--   borra_res            ¿puede borrar el recibo reservado?
--   desreserva           ¿puede sacarle la reserva al empleado?
--   mail_res             ¿puede cambiarle el mail al empleado reservado?
--   cambia_op            ¿puede modificar el recibo del operario?
--
-- Qué tiene que dar:
--   · Administrador y Mariano (ve_recibos):  todo true
--   · Migración 47: Aylen abre_op = true y abre_ros = false; Soledad abre_op = false y
--     abre_ros = true; Magali, Nicole, Marcelo: los dos false
--   · El resto de RRHH:  ve_rec > 0 y ve_res > 0 (los ve), abre_res, cambia_res, borra_res,
--     desreserva y mail_res = FALSE, cambia_op = true
--   · Soledad (solo Rosario): ve solo lo de Rosario; si el elegido no es de Rosario, ve_res
--     puede dar 0 y todo lo demás false.
--   · Un rol que no es RRHH: ve 0 de todo.
--
-- anon no se puede fingir con un JWT: se prueba pegándole a la API con la clave anónima.
-- ============================================================

begin;

create temp table rls_check (
  quien text, rol text, ve_recibos boolean, empresa text,
  ve_rec int, ve_res int, abre_res boolean, abre_op boolean, abre_ros boolean, cambia_res boolean, borra_res boolean,
  desreserva boolean, mail_res boolean, cambia_op boolean
) on commit drop;
grant insert on rls_check to authenticated;
-- Ver la nota de verificacion_rls_firmas_2026_11_24.sql: es temporal, la RLS abierta solo
-- evita el cartel del editor.
alter table rls_check enable row level security;
create policy rls_check_abierta on rls_check for all using (true) with check (true);

do $$
declare
  usuarios jsonb;
  u jsonb;
  rec_res record;   -- un recibo de un empleado reservado
  rec_op  record;   -- un recibo de un operario de Tecnophos Bahía Blanca
  rec_ros record;   -- uno de un operario de Tecnophos Rosario
  n_rec int; n_res int; v_abre boolean; v_abre_op boolean; v_abre_ros boolean; v_cambia boolean; v_borra boolean;
  v_desres boolean; v_mail boolean; v_op boolean; n int;
begin
  select jsonb_agg(jsonb_build_object('id', p.id, 'nombre', p.nombre, 'rol', p.rol,
                                      've', p.ve_recibos, 'empresa', e.nombre) order by p.nombre)
    into usuarios
    from perfiles p left join empresas e on e.id = p.empresa_acceso;

  select r.id, r.path, r.empleado_id into rec_res
    from recibos_sueldo r join empleados e on e.id = r.empleado_id
   where e.recibo_reservado order by r.created_at desc limit 1;
  select r.id, r.path, r.empleado_id into rec_op
    from recibos_sueldo r join empleados e on e.id = r.empleado_id join empresas em on em.id = e.empresa_id
   where not e.recibo_reservado and em.slug = 'tecnophos-bb' order by r.created_at desc limit 1;
  select r.id, r.path, r.empleado_id into rec_ros
    from recibos_sueldo r join empleados e on e.id = r.empleado_id join empresas em on em.id = e.empresa_id
   where not e.recibo_reservado and em.slug = 'tecnophos-rosario' order by r.created_at desc limit 1;
  if rec_res.id is null or rec_op.id is null or rec_ros.id is null then
    raise exception 'Hace falta un recibo de un reservado y uno de un operario de Bahía Blanca y otro de Rosario.';
  end if;

  perform set_config('role', 'authenticated', true);

  for u in select * from jsonb_array_elements(usuarios) loop
    perform set_config('request.jwt.claims',
                       jsonb_build_object('sub', u->>'id', 'role', 'authenticated')::text, true);

    select count(*) into n_rec from recibos_sueldo;
    select count(*) into n_res from recibos_sueldo r
      where exists (select 1 from empleados e where e.id = r.empleado_id and e.recibo_reservado);

    -- Lo mismo que decide /api/archivo: reservado y sin ve_recibos = no se firma.
    v_abre := not exists (select 1 from app_paths_bloqueados(array[rec_res.path]));
    v_abre_op := not exists (select 1 from app_paths_bloqueados(array[rec_op.path]));
    v_abre_ros := not exists (select 1 from app_paths_bloqueados(array[rec_ros.path]));

    -- Cada intento va en su propio bloque (= savepoint): si la base lo frena con un error,
    -- se anota false y se sigue. Lo que sí pasa se deshace con el rollback final.
    begin
      update recibos_sueldo set notas = coalesce(notas, '') where id = rec_res.id;
      get diagnostics n = row_count; v_cambia := n > 0;
    exception when others then v_cambia := false; end;

    begin
      delete from recibos_sueldo where id = rec_res.id;
      get diagnostics n = row_count; v_borra := n > 0;
      raise exception 'deshacer';
    exception when others then if sqlerrm <> 'deshacer' then v_borra := false; end if; end;

    begin
      update empleados set recibo_reservado = false where id = rec_res.empleado_id;
      get diagnostics n = row_count; v_desres := n > 0;
      raise exception 'deshacer';
    exception when others then if sqlerrm <> 'deshacer' then v_desres := false; end if; end;

    begin
      update empleados set email = 'prueba-rls@invalido.test' where id = rec_res.empleado_id;
      get diagnostics n = row_count; v_mail := n > 0;
      raise exception 'deshacer';
    exception when others then if sqlerrm <> 'deshacer' then v_mail := false; end if; end;

    begin
      update recibos_sueldo set notas = coalesce(notas, '') where id = rec_op.id;
      get diagnostics n = row_count; v_op := n > 0;
      raise exception 'deshacer';
    exception when others then if sqlerrm <> 'deshacer' then v_op := false; end if; end;

    insert into rls_check values (
      u->>'nombre', u->>'rol', (u->>'ve')::boolean, coalesce(u->>'empresa', 'todas'),
      n_rec, n_res, v_abre, v_abre_op, v_abre_ros, v_cambia, v_borra, v_desres, v_mail, v_op);
  end loop;
end $$;

reset role;

select * from rls_check order by ve_recibos desc, quien;

rollback;
