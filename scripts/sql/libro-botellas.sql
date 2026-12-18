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

-- ============ Proveedores y clientes (nombre oficial + variantes) ============
-- "Luckyscent", "Lucky scents", "luckyscent" son el mismo: se comparan por una
-- CLAVE sin mayúsculas, acentos, espacios ni "s" final. Cada proveedor/cliente
-- tiene un nombre oficial y otras claves (alias) que también son él.
create or replace function public.libro_clave(t text)
returns text
language sql
immutable
as $$
  select regexp_replace(
           regexp_replace(
             translate(lower(coalesce(t, '')), 'áàäâãéèëêíìïîóòöôõúùüûñç', 'aaaaaeeeeiiiiooooouuuunc'),
             '[^a-z0-9]', '', 'g'),
           's$', '')
$$;

create table if not exists public.libro_contactos (
  id bigint generated always as identity primary key,
  tipo text not null check (tipo in ('proveedor', 'cliente')),
  nombre text not null,
  clave text generated always as (public.libro_clave(nombre)) stored,
  alias text[] not null default '{}',   -- otras claves que son este mismo
  notas text not null default '',
  created_at timestamptz not null default now()
);
create unique index if not exists libro_contactos_tipo_clave on public.libro_contactos(tipo, clave);

alter table public.libro_contactos enable row level security;
drop policy if exists "libro_contactos admin" on public.libro_contactos;
create policy "libro_contactos admin" on public.libro_contactos
  for all to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

-- Nombre oficial de un proveedor/cliente. Si es nuevo, se da de alta tal cual.
create or replace function public.libro_nombre_oficial(p_tipo text, p_nombre text)
returns text
language plpgsql
set search_path = public
as $$
declare
  k text := libro_clave(p_nombre);
  n text;
begin
  if btrim(coalesce(p_nombre, '')) = '' or k = '' then
    return btrim(coalesce(p_nombre, ''));
  end if;
  select c.nombre into n from libro_contactos c
   where c.tipo = p_tipo and (c.clave = k or k = any(c.alias))
   limit 1;
  if n is null then
    insert into libro_contactos (tipo, nombre) values (p_tipo, btrim(p_nombre)) on conflict do nothing;
    return btrim(p_nombre);
  end if;
  return n;
end;
$$;

-- Al guardar una orden o botella, el proveedor/cliente queda con su nombre oficial.
create or replace function public.libro_ordenes_proveedor_oficial()
returns trigger language plpgsql as $$
begin
  new.proveedor := libro_nombre_oficial('proveedor', new.proveedor);
  return new;
end;
$$;
drop trigger if exists libro_ordenes_proveedor_oficial on public.libro_ordenes;
create trigger libro_ordenes_proveedor_oficial
  before insert or update of proveedor on public.libro_ordenes
  for each row execute function public.libro_ordenes_proveedor_oficial();

create or replace function public.libro_botellas_cliente_oficial()
returns trigger language plpgsql as $$
begin
  new.cliente := libro_nombre_oficial('cliente', new.cliente);
  return new;
end;
$$;
drop trigger if exists libro_botellas_cliente_oficial on public.libro_botellas;
create trigger libro_botellas_cliente_oficial
  before insert or update of cliente on public.libro_botellas
  for each row execute function public.libro_botellas_cliente_oficial();

-- Une varios proveedores/clientes en uno (sin revisar permisos: uso interno).
create or replace function public.libro_unir_contactos_interno(p_destino bigint, p_origenes bigint[])
returns void
language plpgsql
set search_path = public
as $$
declare
  d libro_contactos%rowtype;
  claves text[];
begin
  select * into d from libro_contactos where id = p_destino;
  if d.id is null then raise exception 'No existe ese contacto'; end if;
  select coalesce(array_agg(distinct k), '{}') into claves from (
    select c.clave as k from libro_contactos c where c.id = any(p_origenes) and c.id <> d.id and c.tipo = d.tipo
    union
    select unnest(c.alias) from libro_contactos c where c.id = any(p_origenes) and c.id <> d.id and c.tipo = d.tipo
  ) x;
  delete from libro_contactos where id = any(p_origenes) and id <> d.id and tipo = d.tipo;
  update libro_contactos
     set alias = coalesce((select array_agg(distinct a) from unnest(alias || claves) a where a <> d.clave), '{}')
   where id = d.id;
  if d.tipo = 'proveedor' then
    update libro_ordenes set proveedor = d.nombre where libro_clave(proveedor) = any(claves);
  elsif d.tipo = 'perfume' then
    update libro_botellas set perfume = d.nombre where libro_clave(perfume) = any(claves);
  else
    update libro_botellas set cliente = d.nombre where libro_clave(cliente) = any(claves);
  end if;
end;
$$;
revoke execute on function public.libro_unir_contactos_interno(bigint, bigint[]) from public;

create or replace function public.libro_unir_contactos(p_destino bigint, p_origenes bigint[])
returns void
language plpgsql
set search_path = public
as $$
begin
  if not exists (select 1 from admin_users a where a.user_id = auth.uid()) then
    raise exception 'Solo el admin puede unir nombres';
  end if;
  perform libro_unir_contactos_interno(p_destino, p_origenes);
end;
$$;
grant execute on function public.libro_unir_contactos(bigint, bigint[]) to authenticated;

-- Cambia el nombre oficial (el anterior queda como variante) y lo corrige en
-- todas las órdenes / botellas.
create or replace function public.libro_renombrar_contacto(p_id bigint, p_nombre text)
returns void
language plpgsql
set search_path = public
as $$
declare
  c libro_contactos%rowtype;
  nueva text := libro_clave(p_nombre);
begin
  if not exists (select 1 from admin_users a where a.user_id = auth.uid()) then
    raise exception 'Solo el admin puede cambiar nombres';
  end if;
  select * into c from libro_contactos where id = p_id;
  if btrim(coalesce(p_nombre, '')) = '' then raise exception 'Escribe un nombre'; end if;
  if exists (select 1 from libro_contactos x where x.tipo = c.tipo and x.id <> c.id and (x.clave = nueva or nueva = any(x.alias))) then
    raise exception 'Ya existe otro con ese nombre: únelos';
  end if;
  update libro_contactos
     set nombre = btrim(p_nombre),
         alias = coalesce((select array_agg(distinct a) from unnest(alias || array[c.clave]) a where a <> nueva), '{}')
   where id = c.id;
  if c.tipo = 'proveedor' then
    update libro_ordenes set proveedor = btrim(p_nombre)
     where libro_clave(proveedor) = c.clave or libro_clave(proveedor) = any(c.alias);
  elsif c.tipo = 'perfume' then
    update libro_botellas set perfume = btrim(p_nombre)
     where libro_clave(perfume) = c.clave or libro_clave(perfume) = any(c.alias);
  else
    update libro_botellas set cliente = btrim(p_nombre)
     where libro_clave(cliente) = c.clave or libro_clave(cliente) = any(c.alias);
  end if;
end;
$$;
grant execute on function public.libro_renombrar_contacto(bigint, text) to authenticated;

-- "Tú" como cliente (Diego, es_propio): nunca se sugiere unirlo con nadie.
alter table public.libro_contactos add column if not exists es_propio boolean not null default false;

-- Separar una variante que se unió por error: deja de ser este contacto y
-- pasa a ser uno propio. (Las botellas que ya se cambiaron de nombre se
-- corrigen al volver a importar el Excel, o a mano.)
create or replace function public.libro_separar_variante(p_id bigint, p_variante text, p_nombre text)
returns bigint
language plpgsql
set search_path = public
as $$
declare
  c libro_contactos%rowtype;
  nuevo bigint;
begin
  if not exists (select 1 from admin_users a where a.user_id = auth.uid()) then
    raise exception 'Solo el admin puede separar nombres';
  end if;
  select * into c from libro_contactos where id = p_id;
  update libro_contactos set alias = array_remove(alias, p_variante) where id = c.id;
  insert into libro_contactos (tipo, nombre) values (c.tipo, btrim(p_nombre)) on conflict do nothing;
  select id into nuevo from libro_contactos where tipo = c.tipo and clave = libro_clave(p_nombre);
  if libro_clave(p_nombre) <> p_variante then
    update libro_contactos set alias = array_append(array_remove(alias, p_variante), p_variante) where id = nuevo;
  end if;
  return nuevo;
end;
$$;
grant execute on function public.libro_separar_variante(bigint, text, text) to authenticated;

-- En Texas: ya está en la bodega de Laredo, falta cruzar a México.
alter table public.libro_botellas add column if not exists en_texas boolean not null default false;

-- Por comprar: anotaste el pedido de un cliente pero aún no lo compras.
-- No cuenta en el resumen ni en compras hasta que tocas "Ya lo compré".
alter table public.libro_ordenes add column if not exists por_comprar boolean not null default false;

-- De dónde viene la orden: 'excel' (importada) o 'pagina' (capturada aquí).
-- Al importar el Excel solo se reemplazan las del Excel; las de la página
-- se conservan (salvo que el Excel traiga esa misma orden).
alter table public.libro_ordenes add column if not exists origen text;
-- Órdenes que ya existían: las que llegaron juntas en una importación
-- (misma hora exacta, 10 o más) son del Excel; las demás, de la página.
update public.libro_ordenes
   set origen = case
     when created_at in (select created_at from public.libro_ordenes group by created_at having count(*) >= 10)
       then 'excel' else 'pagina' end
 where origen is null;
alter table public.libro_ordenes alter column origen set default 'pagina';

-- Importar desde el Excel: reemplaza las órdenes del Excel en una sola operación (si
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
           estado_rastreo, rastreo_entregado, rastreo_actualizado, entregas, por_comprar
    from libro_ordenes
    where guias <> '' or paqueteria is not null or notas <> '' or entrega_estimada is not null
       or entregas <> '{}'::jsonb or por_comprar;

  -- Botellas de antes, para conservar su fecha de venta. Se reconocen por
  -- orden + perfume + cuál de ellas es (si la orden trae el mismo perfume
  -- varias veces).
  create temp table _libro_botellas_antes on commit drop as
    select lower(regexp_replace(o.proveedor, '\s', '', 'g')) || '|' || lower(o.orden) || '|' || coalesce(o.fecha::text, '')
             || '|' || libro_clave(b.perfume)
             || '|' || row_number() over (partition by b.orden_id, libro_clave(b.perfume) order by b.posicion, b.id) as clave,
           b.cliente, b.fecha_venta, b.finalizada, b.guia, b.caja_id, b.importacion, b.en_texas
    from libro_botellas b
    join libro_ordenes o on o.id = b.orden_id;

  -- Órdenes que trae el Excel (proveedor oficial + número + fecha).
  create temp table _libro_claves_excel on commit drop as
    select distinct lower(regexp_replace(libro_nombre_oficial('proveedor', e->>'proveedor'), '\s', '', 'g'))
             || '|' || lower(coalesce(e->>'orden', '')) || '|' || coalesce(nullif(e->>'fecha', ''), '') as clave
    from jsonb_array_elements(p_ordenes) e;

  -- Se reemplazan las del Excel. Las capturadas en la página se conservan,
  -- salvo que el Excel traiga esa misma orden (entonces manda el Excel, con
  -- las guías, cajas, fechas y demás que ya tenía en la página).
  delete from libro_ordenes l
   where coalesce(l.origen, 'excel') <> 'pagina'
      or lower(regexp_replace(l.proveedor, '\s', '', 'g')) || '|' || lower(l.orden) || '|' || coalesce(l.fecha::text, '')
         in (select clave from _libro_claves_excel);

  for o in select * from jsonb_array_elements(p_ordenes) loop
    insert into libro_ordenes (proveedor, orden, fecha, tipo_cambio, origen)
    values (
      coalesce(o->>'proveedor', ''),
      coalesce(o->>'orden', ''),
      nullif(o->>'fecha', '')::date,
      nullif(o->>'tipo_cambio', '')::numeric,
      'excel'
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
           por_comprar = g.por_comprar,
           notas = g.notas,
           tipo_cambio = coalesce(g.tipo_cambio, l.tipo_cambio)
      from _libro_guardado g
     where l.id = nueva_id
       and g.clave = lower(regexp_replace(l.proveedor, '\s', '', 'g')) || '|' || lower(l.orden) || '|' || coalesce(l.fecha::text, '');

    insert into libro_botellas
      (orden_id, perfume, cliente, costo_usd, costo_mxn, importacion, venta, abierto, en_mexico, en_texas, posicion, finalizada, guia, caja_id, fecha_venta)
    select nueva_id,
           x.perfume,
           x.cliente,
           x.costo_usd, x.costo_mxn,
           -- Si llegó en una caja de la página, su importación es la de la caja.
           case when a.caja_id is not null then a.importacion else x.importacion end,
           x.venta,
           x.abierto or a.caja_id is not null or coalesce(a.en_texas, false),
           x.en_mexico or a.caja_id is not null,
           coalesce(a.en_texas, false), -- lo marcado en la página (el Excel no lo tiene)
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
             lower(regexp_replace(libro_nombre_oficial('proveedor', o->>'proveedor'), '\s', '', 'g')) || '|' || lower(coalesce(o->>'orden', '')) || '|' || coalesce(nullif(o->>'fecha', ''), '')
               || '|' || libro_clave(libro_nombre_oficial('perfume', coalesce(b->>'perfume', '')))
               || '|' || row_number() over (partition by libro_clave(libro_nombre_oficial('perfume', coalesce(b->>'perfume', ''))) order by n) as clave
      from jsonb_array_elements(o->'botellas') with ordinality as t(b, n)
    ) x
    left join _libro_botellas_antes a on a.clave = x.clave;

    total := total + jsonb_array_length(o->'botellas');
  end loop;

  return total;
end;
$$;

grant execute on function public.libro_importar(jsonb) to authenticated;

-- ============ Alta inicial de proveedores y clientes ============
-- A partir de lo que ya hay: de cada grupo de variantes, el nombre más usado
-- queda como oficial. (Se puede volver a correr: no duplica.)
insert into public.libro_contactos (tipo, nombre)
select distinct on (k) 'proveedor', nombre from (
  select btrim(o.proveedor) as nombre, public.libro_clave(o.proveedor) as k, count(b.id) as n
    from public.libro_ordenes o left join public.libro_botellas b on b.orden_id = o.id
   where btrim(o.proveedor) <> '' and public.libro_clave(o.proveedor) <> ''
   group by 1, 2
) x order by k, n desc
on conflict do nothing;

insert into public.libro_contactos (tipo, nombre)
select distinct on (k) 'cliente', nombre from (
  select btrim(cliente) as nombre, public.libro_clave(cliente) as k, count(*) as n
    from public.libro_botellas
   where btrim(cliente) <> '' and public.libro_clave(cliente) <> ''
   group by 1, 2
) x order by k, n desc
on conflict do nothing;

-- Los que confirmaste que son el mismo (oficial ← variante).
do $$
declare
  r record;
  d bigint;
  o bigint;
begin
  for r in select * from (values
    ('proveedor', 'DHub95', 'dh95'),
    ('proveedor', 'Ediscount', 'edisccount'),
    ('proveedor', 'Xtrait', 'xtraitperfuemery'),
    ('proveedor', 'Aura Fragrance', 'aura'),
    ('cliente', 'Kadder', 'kaddertiktok')
  ) v(tipo, nombre, variante) loop
    select id into d from public.libro_contactos where tipo = r.tipo and clave = public.libro_clave(r.nombre);
    if d is null then
      insert into public.libro_contactos (tipo, nombre) values (r.tipo, r.nombre) returning id into d;
    end if;
    select id into o from public.libro_contactos where tipo = r.tipo and clave = r.variante;
    if o is not null and o <> d then
      perform public.libro_unir_contactos_interno(d, array[o]);
    end if;
    update public.libro_contactos
       set alias = coalesce((select array_agg(distinct a) from unnest(alias || array[r.variante]) a where a <> clave), '{}')
     where id = d;
  end loop;
end $$;

-- Diego (tú) es solo "Diego": si se le unieron "Diego bazar", "Diego tiktok",
-- etc., se separan otra vez. Las botellas de esos nombres que vienen del
-- Excel recuperan su nombre al volver a importarlo.
update public.libro_contactos set es_propio = true where tipo = 'cliente' and clave = 'diego';
do $$
declare
  d bigint;
  v text;
  nombres text[] := array['Diego bazar', 'Diego tiktok', 'Diego Decants', 'Diego Zetuna', 'Diego gris charnel'];
  n text;
begin
  select id into d from public.libro_contactos where tipo = 'cliente' and clave = 'diego';
  if d is null then return; end if;
  -- Variantes con nombre conocido: vuelven a ser contactos propios.
  foreach n in array nombres loop
    v := public.libro_clave(n);
    if exists (select 1 from public.libro_contactos where id = d and v = any(alias)) then
      update public.libro_contactos set alias = array_remove(alias, v) where id = d;
      insert into public.libro_contactos (tipo, nombre) values ('cliente', n) on conflict do nothing;
    end if;
  end loop;
  -- Cualquier otra variante "diego…" que no sea Diego solo, también fuera.
  for v in select unnest(alias) from public.libro_contactos where id = d loop
    if v like 'diego%' and v <> 'diego' then
      update public.libro_contactos set alias = array_remove(alias, v) where id = d;
      insert into public.libro_contactos (tipo, nombre) values ('cliente', v) on conflict do nothing;
    end if;
  end loop;
end $$;

-- Anotaciones sin número de orden capturadas en la página y que aún no
-- tienen nada en camino: quedan como "Por comprar".
update public.libro_ordenes o
   set por_comprar = true
 where o.origen = 'pagina' and btrim(o.orden) = '' and not o.por_comprar
   and not exists (select 1 from public.libro_botellas b
                    where b.orden_id = o.id and (b.en_mexico or b.finalizada or b.abierto));

-- Deja todo lo que ya existe con su nombre oficial.
update public.libro_ordenes set proveedor = proveedor where btrim(proveedor) <> '';
update public.libro_botellas set cliente = cliente where btrim(cliente) <> '';

-- ============ Perfumes: un nombre oficial y sus variantes ============
-- Igual que proveedores y clientes: "Notre dame notte di natale" y "Notre
-- Dame Notte Di Natale" quedan como uno solo (mayúsculas, acentos, espacios y
-- signos no cuentan). Los que se escriben distinto se unen en la pestaña
-- Perfumes. "Tester" sigue siendo otro perfume.
do $$
declare r record;
begin
  for r in select conname from pg_constraint
            where conrelid = 'public.libro_contactos'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) like '%tipo%' loop
    execute format('alter table public.libro_contactos drop constraint %I', r.conname);
  end loop;
end $$;
alter table public.libro_contactos
  add constraint libro_contactos_tipo_check check (tipo in ('proveedor', 'cliente', 'perfume'));

-- Alta de los perfumes que ya hay: de cada grupo, el nombre más usado.
insert into public.libro_contactos (tipo, nombre)
select distinct on (k) 'perfume', nombre from (
  select btrim(perfume) as nombre, public.libro_clave(perfume) as k, count(*) as n
    from public.libro_botellas
   where btrim(perfume) <> '' and public.libro_clave(perfume) <> ''
   group by 1, 2
) x order by k, n desc
on conflict do nothing;

create or replace function public.libro_botellas_perfume_oficial()
returns trigger language plpgsql as $$
begin
  new.perfume := libro_nombre_oficial('perfume', new.perfume);
  return new;
end;
$$;
drop trigger if exists libro_botellas_perfume_oficial on public.libro_botellas;
create trigger libro_botellas_perfume_oficial
  before insert or update of perfume on public.libro_botellas
  for each row execute function public.libro_botellas_perfume_oficial();

-- Deja los que ya existen con su nombre oficial.
update public.libro_botellas set perfume = perfume where btrim(perfume) <> '';

-- ============ Botellas para ti (Diego) ============
-- Si el cliente eres tú (contacto es_propio), la venta es exactamente lo que
-- costó con importación: ganancia 0. Se recalcula sola al cambiar el costo,
-- la importación (también al registrar una caja) o el cliente.
-- (Corre después de libro_botellas_cliente_oficial: el nombre ya es el oficial.)
create or replace function public.libro_botellas_venta_propia()
returns trigger language plpgsql as $$
begin
  if btrim(coalesce(new.cliente, '')) <> '' and exists (
    select 1 from public.libro_contactos c
     where c.tipo = 'cliente' and c.es_propio and c.nombre = new.cliente
  ) then
    new.venta := nullif(round(coalesce(new.costo_mxn, 0) + coalesce(new.importacion, 0), 2), 0);
  end if;
  return new;
end;
$$;
drop trigger if exists libro_botellas_venta_propia on public.libro_botellas;
create trigger libro_botellas_venta_propia
  before insert or update on public.libro_botellas
  for each row execute function public.libro_botellas_venta_propia();

-- Las tuyas que ya existen: venta = costo + importación.
update public.libro_botellas b
   set venta = b.venta
 where exists (select 1 from public.libro_contactos c
                where c.tipo = 'cliente' and c.es_propio and c.nombre = b.cliente);

-- Verificación:
-- select count(*) as ordenes from libro_ordenes;
-- select count(*) as botellas from libro_botellas;
-- select tipo, count(*) from libro_contactos group by tipo;
-- select count(*) as vendidas_sin_fecha from libro_botellas where cliente <> '' and fecha_venta is null;  -- debe ser 0
-- select count(*) as tuyas_con_ganancia from libro_botellas b join libro_contactos c on c.tipo = 'cliente' and c.es_propio and c.nombre = b.cliente
--  where coalesce(b.venta, 0) <> round(coalesce(b.costo_mxn, 0) + coalesce(b.importacion, 0), 2) and b.costo_mxn is not null;  -- debe ser 0
