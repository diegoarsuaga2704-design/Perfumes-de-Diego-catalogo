-- Tandas (/admin/tandas). Correr en Supabase → SQL Editor DESPUÉS de
-- libro-botellas.sql (usa sus proveedores/clientes). Se puede volver a correr.
--
-- libro_tandas         una tanda: número, fecha del primer pago, semanas (10)
-- libro_tanda_lugares  cada lugar: número (turno), cliente, perfume, pago por
--                      semana y qué semanas ya pagó. Sin cliente = disponible.

create table if not exists public.libro_tandas (
  id bigint generated always as identity primary key,
  numero int,
  fecha_inicio date,                 -- semana 1; cada semana +7 días
  semanas int not null default 10,
  notas text not null default '',
  origen text default 'pagina',      -- 'excel' = importada
  created_at timestamptz not null default now()
);

create table if not exists public.libro_tanda_lugares (
  id bigint generated always as identity primary key,
  tanda_id bigint not null references public.libro_tandas(id) on delete cascade,
  numero int,                        -- turno
  cliente text not null default '',  -- vacío = lugar disponible
  perfume text not null default '',
  pago numeric,                      -- pago por semana
  pagos boolean[] not null default array_fill(false, array[10]),  -- true = semana pagada
  entregado boolean not null default false,
  notas text not null default '',
  posicion int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists libro_tanda_lugares_tanda_idx on public.libro_tanda_lugares(tanda_id);

alter table public.libro_tandas enable row level security;
alter table public.libro_tanda_lugares enable row level security;
drop policy if exists "libro_tandas admin" on public.libro_tandas;
create policy "libro_tandas admin" on public.libro_tandas
  for all to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));
drop policy if exists "libro_tanda_lugares admin" on public.libro_tanda_lugares;
create policy "libro_tanda_lugares admin" on public.libro_tanda_lugares
  for all to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

-- El cliente queda con su nombre oficial (la misma lista de Clientes).
create or replace function public.libro_tanda_cliente_oficial()
returns trigger language plpgsql as $$
begin
  new.cliente := libro_nombre_oficial('cliente', new.cliente);
  return new;
end;
$$;
drop trigger if exists libro_tanda_cliente_oficial on public.libro_tanda_lugares;
create trigger libro_tanda_cliente_oficial
  before insert or update of cliente on public.libro_tanda_lugares
  for each row execute function public.libro_tanda_cliente_oficial();

-- Importar las tandas del Excel (hoja "Tandas"). Reemplaza las tandas que
-- vienen en el Excel (mismo número y fecha de inicio); las creadas en la
-- página se conservan. Todo en una sola operación.
create or replace function public.libro_importar_tandas(p_tandas jsonb)
returns int
language plpgsql
set search_path = public
as $$
declare
  t jsonb;
  nueva bigint;
  total int := 0;
begin
  if not exists (select 1 from admin_users a where a.user_id = auth.uid()) then
    raise exception 'Solo el admin puede importar';
  end if;

  delete from libro_tandas x
   where coalesce(x.origen, 'excel') = 'excel'
      or exists (select 1 from jsonb_array_elements(p_tandas) e
                  where (e->>'numero')::int is not distinct from x.numero
                    and nullif(e->>'fecha_inicio', '')::date is not distinct from x.fecha_inicio);

  for t in select * from jsonb_array_elements(p_tandas) loop
    insert into libro_tandas (numero, fecha_inicio, semanas, origen)
    values ((t->>'numero')::int, nullif(t->>'fecha_inicio', '')::date, coalesce((t->>'semanas')::int, 10), 'excel')
    returning id into nueva;

    insert into libro_tanda_lugares (tanda_id, numero, cliente, perfume, pago, pagos, entregado, posicion)
    select nueva,
           nullif(l->>'numero', '')::int,
           coalesce(l->>'cliente', ''),
           coalesce(l->>'perfume', ''),
           nullif(l->>'pago', '')::numeric,
           coalesce(array(select (p)::boolean from jsonb_array_elements_text(l->'pagos') p), array_fill(false, array[10])),
           coalesce((l->>'entregado')::boolean, false),
           (n - 1)::int
    from jsonb_array_elements(t->'lugares') with ordinality as x(l, n);

    total := total + 1;
  end loop;
  return total;
end;
$$;
grant execute on function public.libro_importar_tandas(jsonb) to authenticated;

-- Verificación:
-- select t.numero, t.fecha_inicio, count(l.id) as lugares
-- from libro_tandas t left join libro_tanda_lugares l on l.tanda_id = t.id
-- group by t.id order by t.fecha_inicio desc nulls last;
