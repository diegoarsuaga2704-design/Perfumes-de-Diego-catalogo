import { Gift } from "lucide-react";
import { useCart } from "../context/CartContext";
import { getEstadoEnvioGratis, NOMBRE_REGALO } from "../functions/envioGratis";

// Renglón del decant sorpresa en el carrito y el checkout. Aparece al llegar
// a la meta y se quita solo si el carrito baja de ella.
export default function LineaRegalo() {
  const { cartItems, isDiscountApplied, discountType, discountValue, discountTarget } = useCart();
  const { ganaRegalo } = getEstadoEnvioGratis({
    cartItems,
    isDiscountApplied,
    discountType,
    discountValue,
    discountTarget,
  });
  if (!ganaRegalo) return null;

  return (
    <div className="mx-6 mb-6 flex items-center gap-3 rounded-md border border-green-200 bg-green-50 p-3">
      <span className="shrink-0 w-12 h-12 rounded-md bg-green-600 text-white flex items-center justify-center">
        <Gift size={24} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-gray-900">{NOMBRE_REGALO}</p>
        <p className="text-xs text-gray-600">Yo lo elijo por ti</p>
      </div>
      <span className="text-sm font-semibold text-green-700">Gratis</span>
    </div>
  );
}
