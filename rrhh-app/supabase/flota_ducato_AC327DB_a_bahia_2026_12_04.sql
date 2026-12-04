-- ============================================================
-- Flota — la Fiat Ducato AC327DB pasa de Tecnophos Rosario a Tecnophos Bahía
-- Blanca (04/12/2026)
--
-- NO es una migración de schema: es una corrección de DATOS, versionada acá
-- para que quede registro (mismo criterio que rosario_update_2026_04_29.sql).
--
-- Qué pasó: la oficina de Rosario pidió sacarla ("no está acá"). No era una
-- baja: la camioneta está en Bahía Blanca y se usa (checklist por QR el
-- 03/12/2026, y quienes lo firmaron son de Tecnophos Bahía Blanca). Quedó en
-- Rosario desde la carga inicial del 28/03/2026. Darla de baja le habría
-- apagado el QR a una unidad en uso.
--
-- Valores ANTERIORES (leídos de la base el 04/12/2026):
--   vehiculo 6135e769-17ce-4ffa-80b3-0fea15ba58d3 · AC327DB · Fiat Ducato 2017
--     furgón · 278.444 km · activo = true · checklist cada 15 días
--   empresa_id: b8edab8d-1bbb-49e2-8ee7-db8150cd8e20 (Tecnophos Rosario)
--            -> 0ad862c6-361d-49ea-8e8c-02db603805ff (Tecnophos Bahía Blanca)
--   Arrastran la empresa (FK compuesta (vehiculo_id, empresa_id) de la
--   migración 20): 2 vehiculo_checklists y 2 vehiculo_mantenimiento_plan.
--   0 novedades, 0 services, 0 avisos.
--   La VTV y el seguro (certificados) y sus archivos NO guardan empresa: la
--   toman del vehículo y se mudan solos. El QR impreso sigue andando (el
--   token no cambia).
--
-- Por qué UNA sola sentencia: las FK compuestas no son diferibles y no tienen
-- `on update cascade`. Si se actualiza primero el vehículo, los checklists
-- quedan apuntando a (id, Rosario), que ya no existe; si primero los hijos,
-- apuntan a (id, Bahía), que todavía no existe. Con los tres `update` en una
-- misma sentencia (CTE), Postgres revisa las FK al final, con todo ya movido.
-- Si algo falla, la transacción entera vuelve atrás y no cambia nada.
--
-- Para volver atrás: el mismo script con los dos ids de empresa invertidos.
-- ============================================================

begin;

with
  chk as (
    update public.vehiculo_checklists
       set empresa_id = '0ad862c6-361d-49ea-8e8c-02db603805ff'
     where vehiculo_id = '6135e769-17ce-4ffa-80b3-0fea15ba58d3'
       and empresa_id  = 'b8edab8d-1bbb-49e2-8ee7-db8150cd8e20'
    returning 1
  ),
  plan as (
    update public.vehiculo_mantenimiento_plan
       set empresa_id = '0ad862c6-361d-49ea-8e8c-02db603805ff'
     where vehiculo_id = '6135e769-17ce-4ffa-80b3-0fea15ba58d3'
       and empresa_id  = 'b8edab8d-1bbb-49e2-8ee7-db8150cd8e20'
    returning 1
  )
-- AC327DB · empresa: Tecnophos Rosario -> Tecnophos Bahía Blanca
update public.vehiculos
   set empresa_id = '0ad862c6-361d-49ea-8e8c-02db603805ff'
 where id         = '6135e769-17ce-4ffa-80b3-0fea15ba58d3'
   and patente    = 'AC327DB'
   and empresa_id = 'b8edab8d-1bbb-49e2-8ee7-db8150cd8e20'
returning patente,
          (select count(*) from chk)  as checklists_movidos,  -- esperado 2
          (select count(*) from plan) as planes_movidos;      -- esperado 2

commit;

-- Verificación (después del commit): todo en Bahía Blanca, nada en Rosario.
--   select 'vehiculo' as que, empresa_id from public.vehiculos where id = '6135e769-17ce-4ffa-80b3-0fea15ba58d3'
--   union all select 'checklist', empresa_id from public.vehiculo_checklists where vehiculo_id = '6135e769-17ce-4ffa-80b3-0fea15ba58d3'
--   union all select 'plan', empresa_id from public.vehiculo_mantenimiento_plan where vehiculo_id = '6135e769-17ce-4ffa-80b3-0fea15ba58d3';
