-- 42 · Recibos de sueldo (PDF con montos) y pantalla Firmas: solo Brandon (Administrador) y Mariano
-- (decisión de Brandon, 13/12/2026). Revierte la 41 ("recibos para todos", 09/12).
-- Ya aplicada en producción el 13/12/2026.
--
-- Estado ANTES: los 7 perfiles en true y el valor por defecto en true.
-- Estado DESPUÉS: Administrador y Mariano en true, el resto en false; por defecto false
-- (un usuario nuevo NO ve recibos hasta que Brandon se lo dé).

alter table public.perfiles alter column ve_recibos set default false;

update public.perfiles
   set ve_recibos = (id in ('a5b527a3-847b-4c4d-9be7-58c8533fafba',   -- Administrador (Brandon)
                            '91a13255-fee0-44d5-957a-0b617bd1b6ab'))  -- Mariano
returning nombre, ve_recibos;
