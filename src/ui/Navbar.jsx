import FilterMenu from "./FilterMenu";
import OrdenarPor from "./OrdenarPor";

// Barra única: filtros a la izquierda y "Ordenar por" a la derecha.
// En celular: una fila de 4 botones (los 3 filtros + Ordenar) y, si hay
// filtro, "Limpiar filtros" abajo.
export default function Navbar({
  onSelectCasa,
  onSelectOcasion,
  onSelectCategoria,
  onSelectLimpiar,
  hayFiltros = false,
}) {
  return (
    <div className="bg-gray-200">
      <nav className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-4 sm:px-6 px-2 py-2 sm:py-3 w-full">
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-center justify-center sm:justify-start gap-x-3 gap-y-0.5">
          <FilterMenu
            onSelectCasa={onSelectCasa}
            onSelectOcasion={onSelectOcasion}
            onSelectCategoria={onSelectCategoria}
          />
          {hayFiltros && (
            <button
              onClick={onSelectLimpiar}
              className="text-sm font-semibold text-[#A47E3B] hover:underline px-1 py-1"
            >
              ✕ Limpiar filtros
            </button>
          )}
        </div>
        <div className="hidden sm:block">
          <OrdenarPor />
        </div>
      </nav>
    </div>
  );
}
