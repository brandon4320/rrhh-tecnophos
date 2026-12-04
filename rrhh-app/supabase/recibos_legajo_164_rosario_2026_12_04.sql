-- 04/12/2026 — Un empleado de Tecnophos Rosario dado de alta en Gestión el 20/11
-- quedó sin legajo ni base de sueldos. Su recibo de noviembre (legajo 164 de Jaque,
-- base 1) volvió como "No hay nadie con ese legajo en esa empresa" y no se cargó.
--
-- Valor anterior: legajo = null, base_sueldos = null.
-- Para volver atrás:
--   update public.empleados set legajo = null, base_sueldos = null
--   where id = '7b0ea5c4-c1d2-494d-aeb2-00408f95368b';
--
-- El CUIL no se toca: al cargar, Gestión igual compara el del recibo con el de la
-- ficha y corta si no coinciden.

update public.empleados
set legajo = 164, base_sueldos = '1'
where id = '7b0ea5c4-c1d2-494d-aeb2-00408f95368b'
  and legajo is null
  and base_sueldos is null
returning legajo, base_sueldos;
