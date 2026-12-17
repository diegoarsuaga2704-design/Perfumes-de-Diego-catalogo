import { calcularPrecioDecantCarrito } from "./pricingDecant.js";
import { aplicaCupon } from "./aplicaCupon.js";

export const UMBRAL_ENVIO_GRATIS = 1950;

// Segunda meta: con este monto en decants, Diego agrega un decant sorpresa.
export const UMBRAL_REGALO = 2850;
export const NOMBRE_REGALO = "Decant sorpresa de regalo";

// Línea del regalo para guardarla en el pedido (no es un artículo del
// carrito: no suma, no lleva cupón y no se puede editar).
export const lineaRegalo = () => ({
  id: null,
  nombre: NOMBRE_REGALO,
  casa: null,
  image: null,
  tipoVenta: "regalo",
  mililitros: null,
  cantidad: null,
  mlBotella: null,
  estado_botella: null,
  precioUnitario: 0,
  subtotal: 0,
});

// Envío por DHL a zona regular cuando el pedido no tiene envío gratis.
// Las zonas extendidas pagan un costo adicional que se avisa por WhatsApp.
export const COSTO_ENVIO_REGULAR = 150;

/**
 * Fuente ÚNICA de las recompensas por monto: envío gratis y decant sorpresa.
 * Solo suman los decants individuales.
 *
 * @returns {object} {
 *   total,          monto elegible (ya con descuento aplicado)
 *   califica,       si alcanza el envío gratis
 *   falta,          cuánto falta para el umbral
 *   ganaRegalo,     si alcanza el decant sorpresa
 *   faltaRegalo,    cuánto falta para el decant sorpresa
 *   porcentaje,     avance 0-100 para la barra (100 = decant sorpresa)
 *   hayElegibles,   el carrito trae decants que suman
 * }
 */
export function getEstadoEnvioGratis({
  cartItems = [],
  isDiscountApplied = false,
  discountType = null,
  discountValue = 0,
  discountTarget = "ALL",
} = {}) {
  const elegibles = cartItems.filter((i) => i.tipoVenta === "decant");

  const subtotal = elegibles.reduce(
    (sum, item) => sum + calcularPrecioDecantCarrito(item),
    0,
  );

  // Parte de los decants a la que aplica el cupón: todos (ALL / DECANT) o
  // solo los de una casa (cupón por casa). Los cupones de botellas no cuentan.
  let descontable = 0;
  if (isDiscountApplied) {
    descontable = elegibles
      .filter((i) => aplicaCupon(i, discountTarget))
      .reduce((sum, item) => sum + calcularPrecioDecantCarrito(item), 0);
  }

  let total = subtotal;
  if (descontable > 0) {
    if (discountType === "percentage") {
      total = subtotal - (descontable * discountValue) / 100;
    } else if (discountType === "amount") {
      total = subtotal - Math.min(discountValue, descontable);
    }
  }

  return {
    total,
    califica: subtotal > 0 && total >= UMBRAL_ENVIO_GRATIS,
    falta: Math.max(0, UMBRAL_ENVIO_GRATIS - total),
    ganaRegalo: subtotal > 0 && total >= UMBRAL_REGALO,
    faltaRegalo: Math.max(0, UMBRAL_REGALO - total),
    porcentaje: Math.min((total / UMBRAL_REGALO) * 100, 100),
    hayElegibles: elegibles.length > 0,
  };
}
