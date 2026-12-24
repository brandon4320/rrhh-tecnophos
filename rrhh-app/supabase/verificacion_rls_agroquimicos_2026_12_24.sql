-- ============================================================
-- Verificación de la migración 49 (stock de agroquímicos)
-- Se corre DESPUÉS de aplicar la 49. NO deja nada escrito: todo termina en `rollback`.
-- ============================================================
--
-- Por cada usuario de Gestión se finge su sesión (rol `authenticated` + su JWT en
-- `request.jwt.claims`, de donde sale auth.uid()), que es la misma puerta que usa la app:
--
--   ve_prod / ve_mov   cuántos productos / movimientos ve
--   compra_bb          ¿puede registrar una compra en Bahía Blanca? (agro_registrar)
--   compra_nec         ¿puede registrar una compra en Necochea? (Necochea no compra: siempre false)
--   directo            ¿puede insertar un movimiento a mano, salteando la función? (siempre false)
--   error              el mensaje de la base cuando no pudo comprar en Bahía Blanca
--
-- Qué tiene que dar hoy:
--   · Administrador:  ve_prod = 18, compra_bb = true, compra_nec = false, directo = false
--   · Todos los demás: ve_prod = 0, ve_mov = 0, compra_bb = false (error "No tenés acceso
--     a ese depósito." o "No tenés permiso…"), compra_nec = false, directo = false
--
-- anon no se puede fingir con un JWT: se prueba pegándole a la API con la clave anónima
-- (`rpc/agro_registrar` tiene que contestar "permission denied for function").
-- ============================================================

begin;

create temp table rls_check (
  quien text, rol text, ve_prod int, ve_mov int, compra_bb boolean, compra_nec boolean, directo boolean, error text
) on commit drop;
grant insert on rls_check to authenticated;
alter table rls_check enable row level security;
create policy rls_check_abierta on rls_check for all using (true) with check (true);

do $$
declare
  usuarios jsonb;
  u jsonb;
  bb uuid := (select empresa_id from agro_depositos where compra order by orden limit 1);
  nec uuid := (select empresa_id from agro_depositos where not compra limit 1);
  prod uuid := (select id from agro_productos where activo order by nombre limit 1);
  n_prod int; n_mov int; v_bb boolean; v_nec boolean; v_dir boolean; v_err text; n int;
begin
  select jsonb_agg(jsonb_build_object('id', p.id, 'nombre', p.nombre, 'rol', p.rol) order by p.nombre)
    into usuarios from perfiles p;

  perform set_config('role', 'authenticated', true);

  for u in select * from jsonb_array_elements(usuarios) loop
    perform set_config('request.jwt.claims', jsonb_build_object('sub', u->>'id', 'role', 'authenticated')::text, true);
    select count(*) into n_prod from agro_productos;
    select count(*) into n_mov from agro_movimientos;
    v_err := null;

    begin
      perform agro_registrar(jsonb_build_object('tipo', 'compra', 'empresa_id', bb, 'fecha', current_date,
        'contraparte', 'Prueba RLS', 'lineas', jsonb_build_array(jsonb_build_object('producto_id', prod, 'cantidad', 1))));
      v_bb := true;
      raise exception 'deshacer';
    exception when others then if sqlerrm <> 'deshacer' then v_bb := false; v_err := sqlerrm; end if; end;

    begin
      perform agro_registrar(jsonb_build_object('tipo', 'compra', 'empresa_id', nec, 'fecha', current_date,
        'contraparte', 'Prueba RLS', 'lineas', jsonb_build_array(jsonb_build_object('producto_id', prod, 'cantidad', 1))));
      v_nec := true;
      raise exception 'deshacer';
    exception when others then if sqlerrm <> 'deshacer' then v_nec := false; end if; end;

    begin
      insert into agro_movimientos (tipo, empresa_id, fecha) values ('ajuste', bb, current_date);
      get diagnostics n = row_count; v_dir := n > 0;
      raise exception 'deshacer';
    exception when others then if sqlerrm <> 'deshacer' then v_dir := false; end if; end;

    insert into rls_check values (u->>'nombre', u->>'rol', n_prod, n_mov, v_bb, v_nec, v_dir, v_err);
  end loop;

  perform set_config('role', 'postgres', true);
end $$;

select * from rls_check order by quien;

rollback;
