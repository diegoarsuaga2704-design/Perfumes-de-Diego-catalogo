-- Decants y parciales (antes la hoja "DecantsParciales" del Excel).
-- Cada renglón es una venta: fecha, cliente o concepto (ajuste, bazar…) y
-- monto sin envío. Todo el monto cuenta como ganancia (la botella de donde
-- salen ya se cargó a tu nombre al costo en Pedidos de botellas).
-- Se puede correr varias veces.

create table if not exists public.libro_decants (
  id bigint generated always as identity primary key,
  fecha date,
  cliente text not null default '',  -- cliente o concepto (Ajuste, Bazar, Decants…)
  monto numeric not null default 0,
  notas text not null default '',
  origen text not null default 'pagina', -- 'excel' (importado) o 'pagina'
  created_at timestamptz not null default now()
);
create index if not exists libro_decants_fecha_idx on public.libro_decants(fecha desc);

alter table public.libro_decants enable row level security;
drop policy if exists "libro_decants admin" on public.libro_decants;
create policy "libro_decants admin" on public.libro_decants
  for all to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

-- Importar la hoja del Excel: reemplaza lo que vino del Excel y conserva lo
-- capturado en la página.
create or replace function public.libro_importar_decants(p_ventas jsonb)
returns int
language plpgsql
set search_path = public
as $$
declare
  total int;
begin
  if not exists (select 1 from admin_users a where a.user_id = auth.uid()) then
    raise exception 'Solo el admin puede importar';
  end if;
  delete from libro_decants where origen = 'excel';
  insert into libro_decants (fecha, cliente, monto, notas, origen)
  select nullif(v->>'fecha', '')::date,
         btrim(coalesce(v->>'cliente', '')),
         coalesce(nullif(v->>'monto', '')::numeric, 0),
         coalesce(v->>'notas', ''),
         'excel'
  from jsonb_array_elements(p_ventas) v;
  get diagnostics total = row_count;
  return total;
end;
$$;
grant execute on function public.libro_importar_decants(jsonb) to authenticated;

-- Verificación:
-- select to_char(fecha, 'YYYY-MM') as mes, count(*), sum(monto) from libro_decants group by 1 order by 1 desc;
