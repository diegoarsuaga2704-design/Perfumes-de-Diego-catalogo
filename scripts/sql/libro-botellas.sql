-- Libro de pedidos de botellas (/admin/pedidos-botellas).
-- Correr UNA vez en Supabase → SQL Editor. Se puede volver a correr sin
-- problema (no borra datos).
--
-- Tablas nuevas (no tocan las viejas de Sistema B ni la tabla parfums):
--   libro_ordenes   una compra a un proveedor: orden, fecha, tipo de cambio
--                   FIJO de ese día, guías de rastreo
--   libro_botellas  cada botella de la orden: perfume, cliente, costo, venta

create table if not exists public.libro_ordenes (
  id bigint generated always as identity primary key,
  proveedor text not null default '',
  orden text not null default '',
  fecha date,
  tipo_cambio numeric,            -- pesos por dólar del día de la compra (no se actualiza)
  guias text not null default '', -- una guía por renglón (número o link)
  paqueteria text,                -- vacío = se detecta por el número
  notas text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.libro_botellas (
  id bigint generated always as identity primary key,
  orden_id bigint not null references public.libro_ordenes(id) on delete cascade,
  perfume text not null default '',
  cliente text not null default '',   -- vacío = en stock
  costo_usd numeric,
  costo_mxn numeric,
  importacion numeric,
  venta numeric,
  abierto boolean not null default false,
  en_mexico boolean not null default false,
  notas text not null default '',
  posicion int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists libro_botellas_orden_idx on public.libro_botellas(orden_id);
create index if not exists libro_ordenes_fecha_idx on public.libro_ordenes(fecha desc);

-- Solo el admin puede ver y editar (nadie más, ni con la llave pública).
alter table public.libro_ordenes enable row level security;
alter table public.libro_botellas enable row level security;

drop policy if exists "libro_ordenes admin" on public.libro_ordenes;
create policy "libro_ordenes admin" on public.libro_ordenes
  for all to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

drop policy if exists "libro_botellas admin" on public.libro_botellas;
create policy "libro_botellas admin" on public.libro_botellas
  for all to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

-- Importar desde el Excel: reemplaza todo el libro en una sola operación (si
-- algo falla, no cambia nada). Conserva guías, paquetería, notas y tipo de
-- cambio capturados en la página, reconociendo cada orden por
-- proveedor + número de orden + fecha.
create or replace function public.libro_importar(p_ordenes jsonb)
returns int
language plpgsql
security invoker
set search_path = public
as $$
declare
  o jsonb;
  nueva_id bigint;
  total int := 0;
begin
  if not exists (select 1 from admin_users a where a.user_id = auth.uid()) then
    raise exception 'Solo el admin puede importar';
  end if;

  create temp table _libro_guardado on commit drop as
    select lower(regexp_replace(proveedor, '\s', '', 'g')) || '|' || lower(orden) || '|' || coalesce(fecha::text, '') as clave,
           guias, paqueteria, notas, tipo_cambio
    from libro_ordenes
    where guias <> '' or paqueteria is not null or notas <> '';

  delete from libro_ordenes where id is not null;

  for o in select * from jsonb_array_elements(p_ordenes) loop
    insert into libro_ordenes (proveedor, orden, fecha, tipo_cambio)
    values (
      coalesce(o->>'proveedor', ''),
      coalesce(o->>'orden', ''),
      nullif(o->>'fecha', '')::date,
      nullif(o->>'tipo_cambio', '')::numeric
    )
    returning id into nueva_id;

    update libro_ordenes l
       set guias = g.guias,
           paqueteria = g.paqueteria,
           notas = g.notas,
           tipo_cambio = coalesce(g.tipo_cambio, l.tipo_cambio)
      from _libro_guardado g
     where l.id = nueva_id
       and g.clave = lower(regexp_replace(l.proveedor, '\s', '', 'g')) || '|' || lower(l.orden) || '|' || coalesce(l.fecha::text, '');

    insert into libro_botellas
      (orden_id, perfume, cliente, costo_usd, costo_mxn, importacion, venta, abierto, en_mexico, posicion)
    select nueva_id,
           coalesce(b->>'perfume', ''),
           coalesce(b->>'cliente', ''),
           nullif(b->>'costo_usd', '')::numeric,
           nullif(b->>'costo_mxn', '')::numeric,
           nullif(b->>'importacion', '')::numeric,
           nullif(b->>'venta', '')::numeric,
           coalesce((b->>'abierto')::boolean, false),
           coalesce((b->>'en_mexico')::boolean, false),
           (n - 1)::int
    from jsonb_array_elements(o->'botellas') with ordinality as t(b, n);

    total := total + jsonb_array_length(o->'botellas');
  end loop;

  return total;
end;
$$;

grant execute on function public.libro_importar(jsonb) to authenticated;

-- Verificación:
-- select count(*) as ordenes from libro_ordenes;
-- select count(*) as botellas from libro_botellas;
