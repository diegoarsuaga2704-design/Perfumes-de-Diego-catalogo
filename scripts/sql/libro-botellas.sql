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

-- Fecha de VENTA de cada botella (distinta a la fecha de compra de la orden).
-- Se pone sola el día en que se le escribe cliente a la botella; si se le
-- quita el cliente, se borra. Se puede corregir a mano desde la página.
alter table public.libro_botellas add column if not exists fecha_venta date;

create or replace function public.libro_botellas_fecha_venta()
returns trigger
language plpgsql
as $$
begin
  if btrim(coalesce(new.cliente, '')) = '' then
    new.fecha_venta := null;
  elsif new.fecha_venta is null then
    new.fecha_venta := (now() at time zone 'America/Mexico_City')::date;
  end if;
  return new;
end;
$$;

drop trigger if exists libro_botellas_fecha_venta on public.libro_botellas;
create trigger libro_botellas_fecha_venta
  before insert or update on public.libro_botellas
  for each row execute function public.libro_botellas_fecha_venta();

-- Botellas que ya tenían cliente antes de existir esta columna: se toma la
-- fecha de la orden (lo mismo que hacía el Excel). Se pueden corregir a mano.
update public.libro_botellas b
   set fecha_venta = coalesce(o.fecha, b.created_at::date)
  from public.libro_ordenes o
 where o.id = b.orden_id
   and btrim(b.cliente) <> ''
   and b.fecha_venta is null;

-- Finalizada = pagada y entregada (el verde del Excel): ya no hay nada que
-- hacerle a esa botella.
alter table public.libro_botellas add column if not exists finalizada boolean not null default false;

-- Fecha estimada de entrega de la orden (la de la guía de rastreo).
alter table public.libro_ordenes add column if not exists entrega_estimada date;
-- Rastreo automático (UPS): último estado, si ya se entregó y cuándo se consultó.
alter table public.libro_ordenes add column if not exists estado_rastreo text;
alter table public.libro_ordenes add column if not exists rastreo_entregado boolean not null default false;
alter table public.libro_ordenes add column if not exists rastreo_actualizado timestamptz;

-- Guía por botella (cuando una orden llega en varios paquetes):
--   null = la(s) guía(s) de la orden · '' = aún no se envía · texto = esa guía
alter table public.libro_botellas add column if not exists guia text;
-- Entrega estimada y estado POR GUÍA: { "<guía>": { "fecha": "2026-12-12",
--   "estado": "...", "entregado": false, "actualizado": "..." } }
alter table public.libro_ordenes add column if not exists entregas jsonb not null default '{}'::jsonb;

-- Cajas: un paquete que te llega con perfumes de varias órdenes. Su costo
-- de importación se reparte parejo entre los perfumes que trajo.
create table if not exists public.libro_cajas (
  id bigint generated always as identity primary key,
  fecha date not null default ((now() at time zone 'America/Mexico_City')::date),
  costo numeric not null default 0,
  notas text not null default '',
  created_at timestamptz not null default now()
);
alter table public.libro_cajas enable row level security;
drop policy if exists "libro_cajas admin" on public.libro_cajas;
create policy "libro_cajas admin" on public.libro_cajas
  for all to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

alter table public.libro_botellas
  add column if not exists caja_id bigint references public.libro_cajas(id) on delete set null;
create index if not exists libro_botellas_caja_idx on public.libro_botellas(caja_id);

-- Guarda una caja (nueva o editada) con sus botellas, en una sola operación:
--   · a cada botella le pone importación = costo ÷ número de perfumes,
--     "En México" y "Con guía"
--   · las que se quitaron de la caja quedan sin caja y sin esa importación
create or replace function public.libro_guardar_caja(
  p_id bigint, p_fecha date, p_costo numeric, p_notas text, p_botellas bigint[]
)
returns bigint
language plpgsql
security invoker
set search_path = public
as $$
declare
  caja bigint := p_id;
  n int := coalesce(array_length(p_botellas, 1), 0);
begin
  if not exists (select 1 from admin_users a where a.user_id = auth.uid()) then
    raise exception 'Solo el admin puede guardar cajas';
  end if;
  if caja is null then
    insert into libro_cajas (fecha, costo, notas)
    values (coalesce(p_fecha, (now() at time zone 'America/Mexico_City')::date), coalesce(p_costo, 0), coalesce(p_notas, ''))
    returning id into caja;
  else
    update libro_cajas set fecha = coalesce(p_fecha, fecha), costo = coalesce(p_costo, 0), notas = coalesce(p_notas, '')
     where id = caja;
  end if;

  update libro_botellas set caja_id = null, importacion = null
   where caja_id = caja and not (id = any(coalesce(p_botellas, '{}')));

  if n > 0 then
    update libro_botellas
       set caja_id = caja,
           importacion = round(coalesce(p_costo, 0) / n, 2),
           en_mexico = true,
           abierto = true
     where id = any(p_botellas);
  end if;
  return caja;
end;
$$;
grant execute on function public.libro_guardar_caja(bigint, date, numeric, text, bigint[]) to authenticated;

-- Borra una caja: sus botellas quedan sin caja y sin esa importación.
create or replace function public.libro_borrar_caja(p_id bigint)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not exists (select 1 from admin_users a where a.user_id = auth.uid()) then
    raise exception 'Solo el admin puede borrar cajas';
  end if;
  update libro_botellas set caja_id = null, importacion = null where caja_id = p_id;
  delete from libro_cajas where id = p_id;
end;
$$;
grant execute on function public.libro_borrar_caja(bigint) to authenticated;

-- Importar desde el Excel: reemplaza todo el libro en una sola operación (si
-- algo falla, no cambia nada). Conserva guías, paquetería, notas y tipo de
-- cambio y entrega estimada capturados en la página, reconociendo cada orden por
-- proveedor + número de orden + fecha.
-- Las botellas en verde en el Excel llegan como finalizadas (pagadas y
-- entregadas); una que se finalizó en la página sigue finalizada.
-- Fecha de venta de cada botella (el Excel no la tiene):
--   · ya tenía cliente en la página  → conserva su fecha de venta
--   · estaba en stock y ahora trae cliente → se vendió entre importaciones:
--     fecha de hoy
--   · botella nueva (primera importación u orden nueva) → fecha de la orden
-- También se conserva la guía asignada a cada botella en la página y la caja
-- en que llegó (con la importación que le tocó de esa caja).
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
           guias, paqueteria, notas, tipo_cambio, entrega_estimada,
           estado_rastreo, rastreo_entregado, rastreo_actualizado, entregas
    from libro_ordenes
    where guias <> '' or paqueteria is not null or notas <> '' or entrega_estimada is not null
       or entregas <> '{}'::jsonb;

  -- Botellas de antes, para conservar su fecha de venta. Se reconocen por
  -- orden + perfume + cuál de ellas es (si la orden trae el mismo perfume
  -- varias veces).
  create temp table _libro_botellas_antes on commit drop as
    select lower(regexp_replace(o.proveedor, '\s', '', 'g')) || '|' || lower(o.orden) || '|' || coalesce(o.fecha::text, '')
             || '|' || lower(btrim(b.perfume))
             || '|' || row_number() over (partition by b.orden_id, lower(btrim(b.perfume)) order by b.posicion, b.id) as clave,
           b.cliente, b.fecha_venta, b.finalizada, b.guia, b.caja_id, b.importacion
    from libro_botellas b
    join libro_ordenes o on o.id = b.orden_id;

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
           entrega_estimada = g.entrega_estimada,
           estado_rastreo = g.estado_rastreo,
           rastreo_entregado = g.rastreo_entregado,
           rastreo_actualizado = g.rastreo_actualizado,
           entregas = g.entregas,
           notas = g.notas,
           tipo_cambio = coalesce(g.tipo_cambio, l.tipo_cambio)
      from _libro_guardado g
     where l.id = nueva_id
       and g.clave = lower(regexp_replace(l.proveedor, '\s', '', 'g')) || '|' || lower(l.orden) || '|' || coalesce(l.fecha::text, '');

    insert into libro_botellas
      (orden_id, perfume, cliente, costo_usd, costo_mxn, importacion, venta, abierto, en_mexico, posicion, finalizada, guia, caja_id, fecha_venta)
    select nueva_id,
           x.perfume,
           x.cliente,
           x.costo_usd, x.costo_mxn,
           -- Si llegó en una caja de la página, su importación es la de la caja.
           case when a.caja_id is not null then a.importacion else x.importacion end,
           x.venta,
           x.abierto or a.caja_id is not null,
           x.en_mexico or a.caja_id is not null,
           x.posicion,
           -- Finalizada si está en verde en el Excel o ya se finalizó en la página.
           x.finalizada or coalesce(a.finalizada, false),
           a.guia, -- la guía que se le asignó en la página
           a.caja_id, -- la caja en que llegó

           case
             when btrim(x.cliente) = '' then null
             when a.clave is null then coalesce(nullif(o->>'fecha', '')::date, (now() at time zone 'America/Mexico_City')::date)
             when btrim(a.cliente) <> '' then coalesce(a.fecha_venta, nullif(o->>'fecha', '')::date)
             else (now() at time zone 'America/Mexico_City')::date
           end
    from (
      select coalesce(b->>'perfume', '') as perfume,
             coalesce(b->>'cliente', '') as cliente,
             nullif(b->>'costo_usd', '')::numeric as costo_usd,
             nullif(b->>'costo_mxn', '')::numeric as costo_mxn,
             nullif(b->>'importacion', '')::numeric as importacion,
             nullif(b->>'venta', '')::numeric as venta,
             coalesce((b->>'abierto')::boolean, false) as abierto,
             coalesce((b->>'en_mexico')::boolean, false) as en_mexico,
             coalesce((b->>'finalizada')::boolean, false) as finalizada,
             (n - 1)::int as posicion,
             lower(regexp_replace(coalesce(o->>'proveedor', ''), '\s', '', 'g')) || '|' || lower(coalesce(o->>'orden', '')) || '|' || coalesce(nullif(o->>'fecha', ''), '')
               || '|' || lower(btrim(coalesce(b->>'perfume', '')))
               || '|' || row_number() over (partition by lower(btrim(coalesce(b->>'perfume', ''))) order by n) as clave
      from jsonb_array_elements(o->'botellas') with ordinality as t(b, n)
    ) x
    left join _libro_botellas_antes a on a.clave = x.clave;

    total := total + jsonb_array_length(o->'botellas');
  end loop;

  return total;
end;
$$;

grant execute on function public.libro_importar(jsonb) to authenticated;

-- Verificación:
-- select count(*) as ordenes from libro_ordenes;
-- select count(*) as botellas from libro_botellas;
-- select count(*) as vendidas_sin_fecha from libro_botellas where cliente <> '' and fecha_venta is null;  -- debe ser 0
