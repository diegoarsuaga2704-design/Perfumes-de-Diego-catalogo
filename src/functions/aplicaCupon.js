// A qué artículos del carrito aplica un cupón, según su "aplica_a".
// Fuente ÚNICA: la usan el carrito, el cálculo del cobro en línea y el
// envío gratis, para que todos descuenten exactamente lo mismo.
//
//   "ALL"                     → todo
//   "DECANT"                  → solo decants
//   "BOTELLA"                 → solo botellas
//   "BOTELLA_SELLADA"         → solo botellas selladas
//   "BOTELLA_CASA:<casa>"     → solo botellas de esa casa (selladas y parciales)
//   "<casa>"                  → solo decants de esa casa

export const PREFIJO_BOTELLA_CASA = "BOTELLA_CASA:";

export function aplicaCupon(item, target) {
  if (!item) return false;
  if (!target || target === "ALL") return true;
  if (target === "DECANT") return item.tipoVenta === "decant";
  if (target === "BOTELLA") return item.tipoVenta === "botella";
  if (target === "BOTELLA_SELLADA")
    return item.tipoVenta === "botella" && String(item.estado_botella || "").startsWith("Sellado");
  if (target.startsWith(PREFIJO_BOTELLA_CASA))
    return item.tipoVenta === "botella" && item.casa === target.slice(PREFIJO_BOTELLA_CASA.length);
  return item.tipoVenta === "decant" && item.casa === target;
}
