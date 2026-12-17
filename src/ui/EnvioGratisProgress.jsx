import { useState } from "react";
import { Check, Gift, Truck } from "lucide-react";
import { useCart } from "../context/CartContext";
import { formatPrecio } from "../functions/formatPrecio";
import {
  getEstadoEnvioGratis,
  UMBRAL_ENVIO_GRATIS,
  UMBRAL_REGALO,
} from "../functions/envioGratis";

// Punto de una meta sobre la barra: gris si falta, verde con palomita si ya.
function Meta({ children, lograda, posicion }) {
  return (
    <span
      className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full border-2 flex items-center justify-center transition-colors duration-500 ${
        lograda ? "bg-green-600 border-green-600 text-white" : "bg-white border-gray-300 text-gray-500"
      }`}
      style={{ left: `${posicion}%` }}
      aria-hidden="true"
    >
      {children}
      {lograda && (
        <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-white text-green-600 border border-green-600 flex items-center justify-center">
          <Check size={10} strokeWidth={4} />
        </span>
      )}
    </span>
  );
}

const pesos = (n) => `$${formatPrecio(Math.ceil(n), 0)}`;

function EnvioGratisProgress() {
  const {
    cartItems,
    isDiscountApplied,
    discountType,
    discountValue,
    discountTarget,
  } = useCart();
  const [showTerms, setShowTerms] = useState(false);

  const { califica, falta, ganaRegalo, faltaRegalo, porcentaje, hayElegibles } =
    getEstadoEnvioGratis({
      cartItems,
      isDiscountApplied,
      discountType,
      discountValue,
      discountTarget,
    });

  // Sin decants en el carrito: no hay nada que mostrar.
  if (!hayElegibles) return null;

  const posEnvio = (UMBRAL_ENVIO_GRATIS / UMBRAL_REGALO) * 100;
  const monto = (n) => <span className="font-bold text-[#A47E3B]">{pesos(n)}</span>;

  const botonTerminos = (
    <>
      <button
        onClick={() => setShowTerms(!showTerms)}
        className="text-xs text-gray-500 hover:text-[#A47E3B] underline mt-1 block mx-auto"
      >
        {showTerms ? "Ocultar términos" : "Ver términos del envío gratis y del regalo"}
      </button>

      {showTerms && (
        <div className="mt-2 p-3 bg-white border border-gray-200 rounded-md text-xs text-gray-600 leading-relaxed">
          <p className="font-semibold text-gray-800 mb-1">
            Términos del envío gratis y del regalo
          </p>
          <ul className="list-disc pl-4 space-y-1">
            <li>
              Aplica únicamente en decants individuales. No válido en botellas
              completas ni parciales.
            </li>
            <li>
              Monto mínimo: ${formatPrecio(UMBRAL_ENVIO_GRATIS, 0)} en decants
              individuales para el envío gratis y ${formatPrecio(UMBRAL_REGALO, 0)}{" "}
              para el decant sorpresa.
            </li>
            <li>
              El regalo es un decant sorpresa que yo elijo. Uno por pedido, sin
              cambios.
            </li>
            <li>
              Si usas un código de descuento, los mínimos se cuentan con el
              descuento ya aplicado.
            </li>
            <li>
              El envío gratis es solo para{" "}
              <strong>zonas regulares de DHL</strong>. No aplica en zonas
              extendidas o de cobertura especial.
            </li>
            <li>
              En caso de zona extendida, se cotizará el envío por WhatsApp al
              finalizar el pedido.
            </li>
          </ul>
        </div>
      )}
    </>
  );

  return (
    <div className="px-6 py-3 bg-gradient-to-r from-amber-50 to-white border-b border-amber-100">
      <p
        role="status"
        className={`text-sm text-center mb-3 ${
          ganaRegalo ? "text-green-700 font-semibold" : "text-gray-700"
        }`}
      >
        {ganaRegalo ? (
          "🎉 ¡Ya tienes envío gratis y un decant sorpresa!"
        ) : califica ? (
          <>
            <span className="font-semibold text-green-700">¡Ya tienes envío gratis!</span>{" "}
            Te faltan {monto(faltaRegalo)} en decants para tu{" "}
            <span className="font-semibold">decant sorpresa de regalo</span>
          </>
        ) : (
          <>
            Te faltan {monto(falta)} en decants para{" "}
            <span className="font-semibold">envío gratis</span>
          </>
        )}
      </p>

      {/* El margen derecho deja lugar al ícono y al texto de la última meta. */}
      <div className="mr-10">
        <div className="relative h-8 flex items-center">
          <div
            role="progressbar"
            aria-label="Avance para envío gratis y decant sorpresa"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(porcentaje)}
            className="w-full bg-gray-200 rounded-full h-2 overflow-hidden"
          >
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                califica
                  ? "bg-gradient-to-r from-green-400 to-green-600"
                  : "bg-gradient-to-r from-[#A47E3B] to-[#D4AF7A]"
              }`}
              style={{ width: `${porcentaje}%` }}
            />
          </div>
          <Meta lograda={califica} posicion={posEnvio}>
            <Truck size={16} />
          </Meta>
          <Meta lograda={ganaRegalo} posicion={100}>
            <Gift size={16} />
          </Meta>
        </div>
        <div className="relative h-9 mt-1 text-[11px] leading-tight text-gray-600 text-center">
          <span className="absolute -translate-x-1/2 w-20" style={{ left: `${posEnvio}%` }}>
            Envío gratis
            <br />
            {pesos(UMBRAL_ENVIO_GRATIS)}
          </span>
          <span className="absolute -translate-x-1/2 w-20" style={{ left: "100%" }}>
            Sorpresa
            <br />
            {pesos(UMBRAL_REGALO)}
          </span>
        </div>
      </div>

      {botonTerminos}
    </div>
  );
}

export default EnvioGratisProgress;
