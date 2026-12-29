-- ============================================================
-- Maquinaria: ficha más completa (29/12/2026, pedido de Agustín).
--
-- "Palas cargadoras" pasa a ser "Maquinaria": palas, barredoras, autoelevadores y
-- otras. El tipo es `equipos.categoria` (modules/maquinaria/reglas.ts), así que no
-- hace falta tabla ni columna nueva para eso, y las palas ya cargadas no se tocan.
--
-- Acá solo se suman datos de la ficha. Todas las columnas son NULL y opcionales:
-- no cambian nada de los equipos que ya existen (matafuegos, equipos de medición)
-- ni de ninguna policy (la RLS de `equipos` es por fila). El historial de cambios
-- (trigger trg_auditoria, migración 28) las toma solo.
--
-- Aplicar en el SQL editor de Supabase ANTES de publicar el código.
-- Volver atrás (borra lo que se haya cargado en estos campos):
--   alter table public.equipos drop column dominio, drop column numero_motor,
--     drop column combustible, drop column ubicacion, drop column titularidad;
-- ============================================================

begin;

alter table public.equipos
  add column if not exists dominio      text,
  add column if not exists numero_motor text,
  add column if not exists combustible  text,
  add column if not exists ubicacion    text,
  add column if not exists titularidad  text;

-- Las mismas listas que COMBUSTIBLES y TITULARIDADES de modules/maquinaria/reglas.ts.
alter table public.equipos
  drop constraint if exists equipos_combustible_valido,
  add constraint equipos_combustible_valido
    check (combustible is null or combustible in ('Diésel', 'Nafta', 'GLP', 'GNC', 'Eléctrica')),
  drop constraint if exists equipos_titularidad_valida,
  add constraint equipos_titularidad_valida
    check (titularidad is null or titularidad in ('Propia', 'Alquilada', 'Leasing'));

comment on column public.equipos.dominio     is 'Patente de la máquina, si tiene.';
comment on column public.equipos.ubicacion   is 'Planta o lugar donde trabaja la máquina.';
comment on column public.equipos.titularidad is 'Propia | Alquilada | Leasing.';

commit;

-- Tiene que devolver 5.
select count(*) as columnas_nuevas
  from information_schema.columns
 where table_schema = 'public' and table_name = 'equipos'
   and column_name in ('dominio', 'numero_motor', 'combustible', 'ubicacion', 'titularidad');
