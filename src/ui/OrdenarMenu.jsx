import { useEffect, useRef } from "react";
import { ArrowUpDown, Check } from "lucide-react";
import { useOrder } from "../context/OrderContext.jsx";
import { OPCIONES_CASA, OPCIONES_DENTRO } from "../data/ordenOpciones";

// Botón "Ordenar" del celular: mismo estilo que los filtros. Abre un panel
// con el orden de las casas y el de los perfumes; cada opción se aplica al
// tocarla.
export default function OrdenarMenu({ openMenu, toggleMenu }) {
  const { ordenCasa, setOrdenCasa, ordenDentro, setOrdenDentro } = useOrder();
  const abierto = openMenu === "ordenar";
  const panelRef = useRef(null);
  const botonRef = useRef(null);

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e) => {
      if (
        panelRef.current &&
        !panelRef.current.contains(e.target) &&
        botonRef.current &&
        !botonRef.current.contains(e.target)
      ) {
        toggleMenu(null);
      }
    };
    document.addEventListener("mousedown", fuera);
    return () => document.removeEventListener("mousedown", fuera);
  }, [abierto, toggleMenu]);

  const Opcion = ({ activo, texto, onClick }) => (
    <button
      type="button"
      onClick={onClick}
      className={`w-full flex items-center justify-between px-3 py-2.5 text-sm text-left border-t border-gray-100 ${
        activo ? "text-[#A47E3B] font-semibold bg-amber-50" : "text-gray-700"
      }`}
    >
      {texto}
      {activo && <Check size={16} />}
    </button>
  );

  return (
    <div className="relative">
      <button
        ref={botonRef}
        type="button"
        onClick={() => toggleMenu("ordenar")}
        aria-expanded={abierto}
        className="w-full flex items-center justify-center gap-1 text-[13px] bg-[#A47E3B] text-white px-1 py-2.5 rounded-md hover:bg-[#D4AF7A] transition-colors whitespace-nowrap"
      >
        <ArrowUpDown className="h-3.5 w-3.5 shrink-0" />
        Ordenar
      </button>

      {abierto && (
        <div
          ref={panelRef}
          className="absolute right-0 mt-2 w-60 bg-white shadow-lg rounded-md border border-gray-200 z-20 overflow-hidden"
        >
          <p className="px-3 pt-2.5 pb-1.5 text-xs font-semibold uppercase tracking-wide text-gray-400">
            Casas
          </p>
          {OPCIONES_CASA.map(([v, t]) => (
            <Opcion key={v} activo={ordenCasa === v} texto={t} onClick={() => setOrdenCasa(v)} />
          ))}
          <p className="px-3 pt-3 pb-1.5 text-xs font-semibold uppercase tracking-wide text-gray-400 border-t border-gray-200">
            {ordenCasa === "ninguno" ? "Perfumes" : "Dentro de cada casa"}
          </p>
          {OPCIONES_DENTRO.map(([v, t]) => (
            <Opcion key={v} activo={ordenDentro === v} texto={t} onClick={() => setOrdenDentro(v)} />
          ))}
          <button
            type="button"
            onClick={() => toggleMenu(null)}
            className="w-full py-2.5 text-sm font-semibold text-white bg-[#A47E3B] hover:bg-[#8b6d32]"
          >
            Listo
          </button>
        </div>
      )}
    </div>
  );
}
