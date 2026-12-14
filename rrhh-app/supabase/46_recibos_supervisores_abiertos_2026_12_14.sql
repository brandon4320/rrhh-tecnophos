-- ============================================================
-- 46 — Los recibos de los SUPERVISORES dejan de ser reservados (14/12/2026)
-- ============================================================
--
-- Por qué: los supervisores entran a las plantas como los operarios, y los portales de
-- planta piden su recibo. Quienes los cargan (Aylen para Bahía Blanca, Soledad para
-- Rosario) no tenían ve_recibos, así que no los podían bajar. Decisión de Brandon y
-- Mariano, por medio de Agus.
--
-- Qué cambia: la regla de la migración 45 queda solo con Administración y Sistemas. A los
-- supervisores de hoy se les saca la reserva: desde ahora sus recibos los abre todo RRHH
-- que ve esa empresa (igual que los de un operario; Soledad solo ve Rosario). Un alta o un
-- cambio de sector a "Supervisor" ya no reserva a nadie.
--
-- Cómo correrla: en el SQL editor de Supabase. El trigger de la 45 deja sacar la reserva
-- sin ve_recibos porque el editor no tiene sesión de usuario (auth.uid() es null).
--
-- Antes de correrla (14/12/2026): 10 supervisores reservados (ADC 1, Tecnophos BB 2,
-- Tecnophos Rosario 6 —uno inactivo—, Serviwhite 1).
--
-- Volver atrás:
--   create or replace function public.app_sector_reservado(p_sector text) returns boolean
--     language sql immutable set search_path = public as
--   $$ select coalesce(lower(translate(trim(p_sector), 'ÁÉÍÓÚáéíóú', 'AEIOUaeiou'))
--        in ('administracion', 'supervisor', 'sistemas'), false) $$;
--   -- solo a los supervisores: no volver a reservar a un administrativo al que Brandon o
--   -- Mariano le hayan sacado la reserva a propósito.
--   update public.empleados set recibo_reservado = true
--    where not recibo_reservado
--      and lower(translate(trim(sector), 'ÁÉÍÓÚáéíóú', 'AEIOUaeiou')) = 'supervisor';
-- ============================================================

begin;

create or replace function public.app_sector_reservado(p_sector text) returns boolean
  language sql immutable set search_path = public as
$$ select coalesce(lower(translate(trim(p_sector), 'ÁÉÍÓÚáéíóú', 'AEIOUaeiou')) in ('administracion', 'sistemas'), false) $$;

comment on column public.empleados.recibo_reservado is
  'Recibos reservados: listados para todo RRHH, el PDF solo lo abre quien tiene perfiles.ve_recibos. Se prende solo con sector Administración o Sistemas (migraciones 45 y 46).';

update public.empleados
   set recibo_reservado = false
 where recibo_reservado
   and lower(translate(trim(sector), 'ÁÉÍÓÚáéíóú', 'AEIOUaeiou')) = 'supervisor';

commit;

-- Control: tienen que quedar 0 supervisores reservados y solo Administración y Sistemas.
select e.slug as empresa, em.sector, count(*) as reservados
  from public.empleados em join public.empresas e on e.id = em.empresa_id
 where em.recibo_reservado
 group by 1, 2 order by 1, 2;
