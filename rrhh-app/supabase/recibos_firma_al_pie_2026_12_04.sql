-- 04/12/2026 — La firma del empleado quedaba ENCIMA de la del presidente.
--
-- En los recibos de Jaque la única "Firma" impresa es "Firma Empleador:" y
-- arriba viene la firma escaneada del presidente (una imagen). El lector medía
-- el lugar libre sobre esa palabra sin ver la imagen, así que los 52 recibos de
-- noviembre de Tecnophos quedaron con la firma apuntando ahí. El primero que se
-- firmó salió con las dos firmas superpuestas.
--
-- El lector ya está corregido (pone la firma al pie de la hoja, en la misma
-- columna, debajo de todo lo impreso). Esto arregla lo que ya estaba cargado:
--
--   1. Los pendientes: misma columna, recuadro al pie. Lo mismo que mide el
--      lector nuevo sobre estos PDFs: x 370,47 · y 28 · 120 × 47,83.
--      Valor anterior: y = 195.29, alto = 50 (x, ancho y página no cambian).
--
--   2. El único firmado vuelve a "pendiente" para que la persona lo firme otra
--      vez (con la firma ya guardada es un solo toque desde el mismo link). El
--      PDF firmado mal se pisa al volver a firmar: queda en la misma ruta. Lo
--      que se borra de la fila queda copiado en respaldo.* (no en el repo, que
--      es público: tiene la IP de quien firmó).

begin;

create schema if not exists respaldo;

create table respaldo.recibos_firma_superpuesta_20261204 as
select id, estado, firmado_at, firmado_path, firma_ip, firma_agente,
       firma_pagina, firma_x, firma_y, firma_ancho, firma_alto
  from public.recibos_sueldo
 where periodo = '2026-11-01'
   and firma_x = 370.47 and firma_y = 195.29 and firma_alto = 50;

-- 1 y 2 juntos: misma caja nueva para los 52.
update public.recibos_sueldo
   set firma_y = 28, firma_alto = 47.83
 where periodo = '2026-11-01'
   and firma_x = 370.47 and firma_y = 195.29 and firma_alto = 50;

update public.recibos_sueldo
   set estado = 'pendiente', firmado_at = null, firmado_path = null,
       firma_ip = null, firma_agente = null
 where id = '20e08fc3-788a-43c7-97df-135d170562d4'
   and estado = 'firmado';

-- Tiene que dar 52 en el respaldo y 52 pendientes con la caja nueva.
select (select count(*) from respaldo.recibos_firma_superpuesta_20261204) as respaldados,
       count(*) filter (where estado = 'pendiente' and firma_y = 28) as pendientes_al_pie,
       count(*) filter (where firma_y = 195.29) as quedan_viejos
  from public.recibos_sueldo
 where periodo = '2026-11-01';

commit;

-- Para volver atrás:
--   update public.recibos_sueldo r
--      set estado = b.estado, firmado_at = b.firmado_at, firmado_path = b.firmado_path,
--          firma_ip = b.firma_ip, firma_agente = b.firma_agente,
--          firma_y = b.firma_y, firma_alto = b.firma_alto
--     from respaldo.recibos_firma_superpuesta_20261204 b
--    where r.id = b.id;
