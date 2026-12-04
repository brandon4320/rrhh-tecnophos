-- 04/12/2026 — Segunda parte de recibos_firma_al_pie_2026_12_04.sql.
--
-- Un empleado firmó a las 13:45 (16:45 UTC) desde el link del mail de
-- bienvenida, que muestra todos sus recibos pendientes. Fue ANTES de correr el
-- arreglo (13:50), así que su PDF salió con la firma encima de la del
-- presidente. El arreglo le movió la caja pero lo dejó firmado; por eso el
-- control dio 51 y no 52.
--
-- Vuelve a pendiente para que firme de nuevo, igual que el primero. Lo que se
-- borra ya está en respaldo.recibos_firma_superpuesta_20261204 (se copió
-- cuando todavía estaba firmado).
--
-- Los dos que firmaron a las 13:51 ya salieron con la firma al pie: no se tocan.

update public.recibos_sueldo
   set estado = 'pendiente', firmado_at = null, firmado_path = null,
       firma_ip = null, firma_agente = null
 where id = '4acad0e5-da7b-407d-b444-a81af3a8ee64'
   and estado = 'firmado'
   and firmado_at < '2026-12-04T16:50:00Z'
returning id, estado;

-- Para volver atrás:
--   update public.recibos_sueldo r
--      set estado = b.estado, firmado_at = b.firmado_at, firmado_path = b.firmado_path,
--          firma_ip = b.firma_ip, firma_agente = b.firma_agente
--     from respaldo.recibos_firma_superpuesta_20261204 b
--    where r.id = b.id and r.id = '4acad0e5-da7b-407d-b444-a81af3a8ee64';
