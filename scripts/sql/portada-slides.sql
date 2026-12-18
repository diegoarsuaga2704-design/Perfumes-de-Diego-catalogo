-- Portada deslizable del inicio (las tarjetas grandes de hasta arriba).
-- Se editan en /admin/portada: foto, etiqueta, título, texto, botón, link,
-- encendida/apagada, fechas (desde/hasta) y orden.
-- Se puede correr varias veces: no duplica las tarjetas.

create table if not exists public.portada_slides (
  id bigserial primary key,
  orden int not null default 0,
  activo boolean not null default true,
  -- 'temporada' = la toma automática de Navidad / Halloween / Día de Muertos
  -- (sale solo en esas fechas, con su título y texto). null = normal.
  automatica text,
  etiqueta text not null default '',
  titulo text not null default '',
  texto text not null default '',
  boton text not null default 'Ver más',
  link text not null default '/',
  imagen text,
  alt text not null default '',
  desde date, -- vacío = desde ya
  hasta date, -- vacío = sin fin
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.portada_slides enable row level security;

-- Cualquiera la lee (es lo que se ve en la tienda); solo el admin la cambia.
drop policy if exists portada_slides_leer on public.portada_slides;
create policy portada_slides_leer on public.portada_slides
  for select using (true);

drop policy if exists portada_slides_admin on public.portada_slides;
create policy portada_slides_admin on public.portada_slides
  for all to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

-- Arranca con las 4 tarjetas que ya había (con la foto que hayas subido en
-- "Fotos de la portada", si cambiaste alguna). Solo si la tabla está vacía.
do $$
declare
  st text := 'https://xpxfacujdaiugphvpili.supabase.co/storage/v1/object/public/';
  foto text;
begin
  if exists (select 1 from public.portada_slides) then
    return;
  end if;

  select imagen into foto from public.config_portada where clave = 'slide-temporada';
  insert into public.portada_slides (orden, automatica, etiqueta, titulo, texto, boton, link, imagen, alt)
  values (0, 'temporada', 'Temporada', 'Temporada', '', 'Ver la colección', '/temporada',
          coalesce(foto, st || 'perfumsImages/chatgpt-image-sep-14-2026-04-36-33-pm-1789425398216.jpg'),
          'Before The First Step de Benneviento');

  select imagen into foto from public.config_portada where clave = 'slide-benneviento';
  insert into public.portada_slides (orden, etiqueta, titulo, texto, boton, link, imagen, alt)
  values (1, 'Hechos a mano', 'Benneviento',
          'Frascos únicos, hechos uno a uno, inspirados en los sueños de su autor.',
          'Ver perfumes', '/casa/benneviento',
          coalesce(foto, st || 'casasImages/mystical-kaleidoscope-perfume-still-life-1797528528590.jpg'),
          'Kaleidoscope Mind de Benneviento');

  select imagen into foto from public.config_portada where clave = 'slide-adi-ale-van';
  insert into public.portada_slides (orden, etiqueta, titulo, texto, boton, link, imagen, alt)
  values (2, 'Perfumería artesanal', 'Adi Ale Van', 'Encuéntralos en decant o en botella.',
          'Ver perfumes', '/casa/adi-ale-van',
          coalesce(foto, st || 'casasImages/images-3--1778021643594.jpg'),
          'Perfumes de Adi Ale Van');

  select imagen into foto from public.config_portada where clave = 'slide-filippo-sorcinelli';
  insert into public.portada_slides (orden, etiqueta, titulo, texto, boton, link, imagen, alt)
  values (3, 'Ultra nicho', 'Filippo Sorcinelli', 'Pruébalos en decant antes de elegir tu botella.',
          'Ver perfumes', '/casa/filippo-sorcinelli',
          coalesce(foto, st || 'casasImages/haecfinale-d54711a9-cc34-42d2-81ea-8aad5c16ce1d-1778025485662.webp'),
          'Perfumes de Filippo Sorcinelli');
end $$;

-- Verificación:
-- select orden, activo, automatica, titulo, link, desde, hasta from portada_slides order by orden;
