-- Cotizador (/admin/cotizador): IVA que pagas al SAT (RESICO 7%, normal 16%).
-- iva = IVA en factura · iva_sat = IVA al SAT · isr = ISR sobre la venta sin IVA.
-- Las cotizaciones de antes quedan con iva_sat vacío. Se puede correr varias veces.
alter table public.cotizaciones add column if not exists iva_sat numeric;
