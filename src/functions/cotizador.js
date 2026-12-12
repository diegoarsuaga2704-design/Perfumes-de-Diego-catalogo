// Cotizador de botellas completas: convierte tu costo en dólares a pesos y
// calcula el precio al cliente de modo que, después de pagar IVA e ISR, te
// quede costo + ganancia.
//
// Esquema (precio al cliente = P, ya con IVA en factura incluido):
//   f = IVA en factura (16%), s = IVA que pagas al SAT (RESICO 7%, normal 16%),
//   r = ISR sobre la venta sin IVA (2.5%)
//   precio sin IVA = P / (1 + f)
//   te queda       = P − sin IVA × s − sin IVA × r = costo + ganancia
//   => P = (costo + ganancia) × (1 + f) / (1 + f − s − r)

/** Tipo de cambio USD → MXN actualizado (dos fuentes por si una falla). */
export async function getTipoCambio() {
  const fuentes = [
    async () => {
      const r = await fetch("https://open.er-api.com/v6/latest/USD");
      const j = await r.json();
      return { valor: Number(j?.rates?.MXN), fuente: "open.er-api.com", fecha: j?.time_last_update_utc };
    },
    async () => {
      const r = await fetch("https://api.frankfurter.app/latest?from=USD&to=MXN");
      const j = await r.json();
      return { valor: Number(j?.rates?.MXN), fuente: "frankfurter.app", fecha: j?.date };
    },
  ];
  for (const f of fuentes) {
    try {
      const res = await f();
      if (res.valor > 0) return res;
    } catch {
      // probar la siguiente
    }
  }
  return null;
}

/**
 * @param {object} p
 * @param {number} p.costoUsd     lo que te cuesta la botella, en dólares
 * @param {number} p.tipoCambio   pesos por dólar
 * @param {number} p.ganancia     ganancia que quieres, en pesos (si modo "pesos")
 * @param {number} p.gananciaPct  ganancia en % sobre el costo (si modo "porcentaje")
 * @param {"pesos"|"porcentaje"} p.modoGanancia
 * @param {number} p.ivaFactura   % de IVA en la factura (16)
 * @param {number} p.ivaSat       % de IVA que pagas al SAT sobre la venta sin IVA (RESICO 7)
 * @param {number} p.isrVenta     % de ISR sobre la venta sin IVA (2.5)
 * @param {number} p.envio        envío en pesos (se suma aparte)
 * El precio siempre termina en $90: se sube a la centena y se le restan
 * $10 (de $3,501 a $3,600 queda en $3,590).
 * Si 1 + f − s − r ≤ 0 no hay precio posible: precio 0 e `invalido: true`.
 */
export function calcularCotizacion({
  costoUsd = 0,
  tipoCambio = 0,
  ganancia = 0,
  gananciaPct = 0,
  modoGanancia = "pesos",
  ivaFactura = 16,
  ivaSat = 7,
  isrVenta = 2.5,
  envio = 0,
}) {
  const costoMxn = (Number(costoUsd) || 0) * (Number(tipoCambio) || 0);
  const gananciaMxn =
    modoGanancia === "porcentaje"
      ? costoMxn * ((Number(gananciaPct) || 0) / 100)
      : Number(ganancia) || 0;
  const f = (Number(ivaFactura) || 0) / 100;
  const s = (Number(ivaSat) || 0) / 100;
  const r = (Number(isrVenta) || 0) / 100;
  const envioMxn = Number(envio) || 0;

  const neto = costoMxn + gananciaMxn;
  const divisor = 1 + f - s - r;
  const invalido = divisor <= 0;
  const precioExacto = invalido ? 0 : (neto * (1 + f)) / divisor;
  const precio = precioExacto > 0 ? Math.ceil(precioExacto / 100) * 100 - 10 : 0;

  // Desglose con el precio ya terminado en 90 (puede sumar o restar unos
  // pesos a tu ganancia: como mucho $10 menos).
  const sinIva = precio / (1 + f);
  const ivaFacturaMxn = precio - sinIva;
  const ivaSatMxn = sinIva * s;
  const isrMxn = sinIva * r;
  const teQueda = precio - ivaSatMxn - isrMxn;
  const gananciaReal = teQueda - costoMxn;

  return {
    invalido,
    costoMxn,
    gananciaMxn,
    precioExacto,
    precio,
    sinIva,
    ivaFacturaMxn,
    ivaSatMxn,
    isrMxn,
    teQueda,
    gananciaReal,
    envio: envioMxn,
    total: precio + envioMxn,
  };
}
