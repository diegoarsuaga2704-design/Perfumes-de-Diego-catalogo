import { useState } from "react";
import { useCart } from "../context/CartContext";

/**
 * Campo para escribir un código de descuento. Lo usan el carrito (plegable,
 * para no quitar espacio) y el checkout (siempre abierto). Los dos aplican el
 * código en el mismo lugar (CartContext), así que lo que se aplica en uno ya
 * aparece en el otro.
 */
export default function CodigoDescuento({ plegable = false }) {
  const { applyDiscountCode, errorMessage, setErrorMessage, isDiscountApplied } = useCart();
  const [inputCode, setInputCode] = useState("");
  const [applying, setApplying] = useState(false);
  const [abierto, setAbierto] = useState(!plegable);

  const aplicar = async () => {
    if (!inputCode.trim() || applying) return;
    setApplying(true);
    try {
      await applyDiscountCode(inputCode);
    } finally {
      setApplying(false);
    }
    setInputCode("");
  };

  if (plegable && !abierto) {
    return (
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="text-sm font-medium text-[#A47E3B] hover:underline mb-3"
      >
        {isDiscountApplied ? "¿Usar otro código de descuento?" : "¿Tienes un código de descuento?"}
      </button>
    );
  }

  return (
    <div className={plegable ? "mb-3" : ""}>
      {!plegable && (
        <label htmlFor="codigo-descuento" className="text-sm font-medium text-gray-700">
          Código de descuento
        </label>
      )}
      <div className={`flex items-center gap-2 ${plegable ? "" : "mt-1"}`}>
        <input
          id={plegable ? undefined : "codigo-descuento"}
          value={inputCode}
          onChange={(e) => {
            setInputCode(e.target.value);
            if (errorMessage) setErrorMessage("");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") aplicar();
          }}
          placeholder="Código de descuento"
          autoCapitalize="characters"
          autoFocus={plegable}
          className="flex-1 min-w-0 border border-gray-300 rounded-md px-3 py-2 text-base sm:text-sm focus:ring-2 focus:ring-[#A47E3B] focus:outline-none"
        />
        <button
          type="button"
          onClick={aplicar}
          disabled={applying}
          className="bg-[#A47E3B] text-white px-4 py-2 rounded-md text-sm hover:bg-[#8b6d32] disabled:opacity-50 whitespace-nowrap"
        >
          {applying ? "Validando..." : "Aplicar"}
        </button>
      </div>
      {errorMessage && <p className="text-xs text-red-500 mt-1">{errorMessage}</p>}
    </div>
  );
}
