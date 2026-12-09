-- 41 · Recibos de sueldo para todos los usuarios de Gestión de Recursos (pedido de Agus,
-- 09/12/2026). Hasta ahora solo los veía quien tenía `perfiles.ve_recibos` (migración 23).
--
-- NO se toca la RLS: se prende el permiso para todos y pasa a venir prendido por defecto.
-- Así sigue valiendo todo lo demás de la 23 y la 31:
--   · hace falta ser RRHH (admin | usuario): los roles de Operaciones y del CRM siguen sin ver nada;
--   · cada uno ve los recibos de las empresas que ya ve (Soledad, solo Tecnophos Rosario);
--   · anon sigue sin poder llamar a app_ve_recibos().
-- Ojo: el permiso es uno solo y también habilita la pantalla Firmas (mandar avisos y el mail
-- de bienvenida, ver quién firmó).
--
-- Estado ANTES de correrla (leído el 09/12/2026):
--   Administrador true · Aylen Storm true · Magali Villalba true · Mariano true
--   Marcelo Arias false · Nicole Vallejos false · Soledad false
--
-- Para volver atrás:
--   alter table public.perfiles alter column ve_recibos set default false;
--   update public.perfiles set ve_recibos = false
--    where nombre in ('Marcelo Arias', 'Nicole Vallejos', 'Soledad');

alter table public.perfiles alter column ve_recibos set default true;

update public.perfiles set ve_recibos = true
 where ve_recibos = false
returning nombre, ve_recibos;
