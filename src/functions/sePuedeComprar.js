/**
 * Qué se puede agregar al carrito y pagar:
 * - todo lo Disponible;
 * - las botellas completas (stock = true) en Próximamente, que ya vienen en camino.
 * Los decants en Próximamente y lo Agotado se piden por WhatsApp.
 */
export const sePuedeComprar = (p) =>
  p?.disponible === "Disponible" || (p?.stock === true && p?.disponible === "Próximamente");

export const esPreventa = (p) => p?.stock === true && p?.disponible === "Próximamente";
