-- Estado "Preventa" en parfums.disponible.
--
--   Disponible    lo tengo, se paga ya
--   Preventa      botella completa ya comprada y en camino, se paga ya (decants no)
--   Próximamente  lo quiero traer pero no lo he comprado: solo "Avísame"
--   Agotado
--
-- 1) Si la columna tiene una regla (check) o un tipo enum que solo acepta los
--    3 estados de antes, se amplía para aceptar "Preventa".
-- 2) Las BOTELLAS que hoy están en Próximamente pasan a Preventa, porque hasta
--    hoy esas ya se podían pagar. Los decants en Próximamente no se tocan.
-- Se puede correr varias veces.

do $$
declare
  r record;
  tipo text;
begin
  -- Reglas check que mencionen la columna disponible.
  for r in
    select con.conname
      from pg_constraint con
      join pg_class cl on cl.oid = con.conrelid
      join pg_namespace n on n.oid = cl.relnamespace
     where n.nspname = 'public' and cl.relname = 'parfums' and con.contype = 'c'
       and pg_get_constraintdef(con.oid) ilike '%disponible%'
       and pg_get_constraintdef(con.oid) not ilike '%Preventa%'
  loop
    execute format('alter table public.parfums drop constraint %I', r.conname);
    raise notice 'Regla quitada: %', r.conname;
  end loop;

  -- Si la columna es un enum, se le agrega el valor.
  select t.typname into tipo
    from pg_attribute a
    join pg_class cl on cl.oid = a.attrelid
    join pg_namespace n on n.oid = cl.relnamespace
    join pg_type t on t.oid = a.atttypid
   where n.nspname = 'public' and cl.relname = 'parfums' and a.attname = 'disponible' and t.typtype = 'e';
  if tipo is not null then
    execute format('alter type public.%I add value if not exists %L', tipo, 'Preventa');
    raise notice 'Valor Preventa agregado al tipo %', tipo;
  end if;
end $$;

update public.parfums
   set disponible = 'Preventa'
 where stock = true and disponible = 'Próximamente';

-- Verificación:
-- select disponible, stock, count(*) from parfums group by 1, 2 order by 1, 2;
