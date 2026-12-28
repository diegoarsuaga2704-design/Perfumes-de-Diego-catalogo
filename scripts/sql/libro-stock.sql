-- Stock del catálogo conectado con Pedidos de botellas + tamaño de botella.
--
-- 1) libro_botellas.ml: tamaño de cada botella (30, 50, 75, 100, 125 ml u otro).
-- 2) libro_stock_ligas: cada perfume de Pedidos (pestaña Perfumes) se liga una
--    vez con su botella del catálogo (parfums con stock = true), por tamaño.
--    ml vacío en la liga = cualquier tamaño.
-- 3) Desde ahí el catálogo se actualiza solo, con las botellas LIBRES (sin
--    cliente, no finalizadas):
--      alguna en México                      → Disponible, "botellasDisponibles" = cuántas
--      compradas, en camino o en Texas       → Preventa (se puede pagar)
--      solo en órdenes "Por comprar"         → Próximamente (solo Avísame)
--      ninguna                               → Agotado
-- Se puede correr varias veces. Requiere libro-botellas.sql y preventa.sql.

alter table public.libro_botellas add column if not exists ml numeric;

create table if not exists public.libro_stock_ligas (
  id bigint generated always as identity primary key,
  contacto_id bigint not null references public.libro_contactos(id) on delete cascade,
  ml numeric,              -- vacío = cualquier tamaño
  parfum_id bigint not null,
  created_at timestamptz not null default now()
);
create unique index if not exists libro_stock_ligas_unica
  on public.libro_stock_ligas(contacto_id, coalesce(ml, -1));
create index if not exists libro_stock_ligas_parfum on public.libro_stock_ligas(parfum_id);

alter table public.libro_stock_ligas enable row level security;
drop policy if exists "libro_stock_ligas admin" on public.libro_stock_ligas;
create policy "libro_stock_ligas admin" on public.libro_stock_ligas
  for all to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

-- Producto del catálogo de una botella: la liga de su tamaño exacto o, si no
-- hay, la de "cualquier tamaño".
create or replace function public.libro_parfum_de(p_perfume text, p_ml numeric)
returns bigint
language sql
stable
security definer
set search_path = public
as $$
  select l.parfum_id
    from libro_stock_ligas l
    join libro_contactos c on c.id = l.contacto_id
   where c.tipo = 'perfume' and c.nombre = p_perfume
     and (l.ml = p_ml or l.ml is null)
   order by (l.ml is null), l.id
   limit 1
$$;

-- Recalcula el stock de un producto del catálogo.
create or replace function public.libro_sync_stock(p_parfum bigint)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  en_mexico int;
  en_camino int;
  pendientes int;
  cant int;
  nuevo text;
begin
  if p_parfum is null then return; end if;
  if not exists (select 1 from libro_stock_ligas where parfum_id = p_parfum) then
    return; -- ya no está ligado: se deja como esté
  end if;
  select count(*) filter (where not o.por_comprar and b.en_mexico),
         count(*) filter (where not o.por_comprar and not b.en_mexico),
         count(*) filter (where o.por_comprar)
    into en_mexico, en_camino, pendientes
    from libro_botellas b
    join libro_ordenes o on o.id = b.orden_id
   where btrim(b.cliente) = '' and not b.finalizada
     and libro_parfum_de(b.perfume, b.ml) = p_parfum;

  nuevo := case when en_mexico > 0 then 'Disponible'
                when en_camino > 0 then 'Preventa'
                when pendientes > 0 then 'Próximamente'
                else 'Agotado' end;
  cant := case when en_mexico > 0 then en_mexico else null end;

  update parfums p
     set disponible = nuevo,
         "botellasDisponibles" = cant,
         -- Vuelve a estar disponible: cuenta como recién llegado.
         disponible_desde = case when nuevo = 'Disponible' and p.disponible is distinct from 'Disponible'
                                 then current_date else p.disponible_desde end
   where p.id = p_parfum
     and (p.disponible is distinct from nuevo or p."botellasDisponibles" is distinct from cant);
end;
$$;
revoke execute on function public.libro_sync_stock(bigint) from public;

-- Al cambiar una botella (cliente, en México, finalizada, perfume, tamaño, borrar…).
create or replace function public.libro_botellas_sync_stock()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  antes bigint;
  despues bigint;
begin
  if tg_op in ('UPDATE', 'DELETE') then antes := libro_parfum_de(old.perfume, old.ml); end if;
  if tg_op in ('UPDATE', 'INSERT') then despues := libro_parfum_de(new.perfume, new.ml); end if;
  perform libro_sync_stock(antes);
  if despues is distinct from antes then perform libro_sync_stock(despues); end if;
  return null;
end;
$$;
drop trigger if exists libro_botellas_sync_stock on public.libro_botellas;
create trigger libro_botellas_sync_stock
  after insert or delete or update of cliente, en_mexico, finalizada, perfume, ml, orden_id on public.libro_botellas
  for each row execute function public.libro_botellas_sync_stock();

-- Al marcar una orden como comprada (o volverla "por comprar").
create or replace function public.libro_ordenes_sync_stock()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare r record;
begin
  for r in select distinct libro_parfum_de(b.perfume, b.ml) as pid from libro_botellas b where b.orden_id = new.id loop
    perform libro_sync_stock(r.pid);
  end loop;
  return null;
end;
$$;
drop trigger if exists libro_ordenes_sync_stock on public.libro_ordenes;
create trigger libro_ordenes_sync_stock
  after update of por_comprar on public.libro_ordenes
  for each row when (old.por_comprar is distinct from new.por_comprar)
  execute function public.libro_ordenes_sync_stock();

-- Al ligar, cambiar o quitar una liga.
create or replace function public.libro_ligas_sync_stock()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then perform libro_sync_stock(new.parfum_id); end if;
  if tg_op = 'UPDATE' and old.parfum_id is distinct from new.parfum_id then perform libro_sync_stock(old.parfum_id); end if;
  return null;
end;
$$;
drop trigger if exists libro_ligas_sync_stock on public.libro_stock_ligas;
create trigger libro_ligas_sync_stock
  after insert or update on public.libro_stock_ligas
  for each row execute function public.libro_ligas_sync_stock();

-- Verificación:
-- select c.nombre as perfume_pedidos, l.ml, p.nombre as catalogo, p."mlBotella", p.disponible, p."botellasDisponibles"
-- from libro_stock_ligas l join libro_contactos c on c.id = l.contacto_id join parfums p on p.id = l.parfum_id
-- order by c.nombre, l.ml;
