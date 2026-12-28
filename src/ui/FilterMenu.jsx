import { useState, useMemo } from "react";
import { useParfums } from "../context/ParfumsContext";
import MenuDesplegado from "./MenuDesplegado";
import OrdenarMenu from "./OrdenarMenu";

// 🔒 Helper para evitar null/undefined
const safeString = (v) => (v ?? "").toString();

export default function FilterMenu({
  onSelectCasa,
  onSelectOcasion,
  onSelectCategoria,
}) {
  const [openMenu, setOpenMenu] = useState(null);
  const { parfums } = useParfums();

  // 🔒 LIMPIEZA + UNIQUE + SORT SEGURO (a partir del catálogo ya cargado)
  const casasUnicas = useMemo(() => {
    return [...new Set(
      parfums
        .map((item) => safeString(item.casa))
        .filter((v) => v !== "")
    )].sort((a, b) => safeString(a).localeCompare(safeString(b)));
  }, [parfums]);

  const ocasionesUnicas = useMemo(() => {
    return [...new Set(
      parfums
        .map((item) => safeString(item.disponible))
        .filter((v) => v !== "")
    )].sort((a, b) => safeString(a).localeCompare(safeString(b)));
  }, [parfums]);

  const categoriasUnicas = useMemo(() => {
    return [...new Set(
      parfums
        .map((item) => safeString(item.categoria))
        .filter((v) => v !== "")
    )].sort((a, b) => safeString(a).localeCompare(safeString(b)));
  }, [parfums]);

  const toggleMenu = (menu) => {
    setOpenMenu((prevOpenMenu) =>
      prevOpenMenu === menu ? null : menu
    );
  };

  const handleSelectCasa = (nombreCasa) => {
    onSelectCasa(nombreCasa);
    setOpenMenu(null);
  };

  const handleSelectOcasion = (nombreOcasion) => {
    onSelectOcasion(nombreOcasion);
    setOpenMenu(null);
  };

  const handleSelectCategoria = (nombreCategoria) => {
    onSelectCategoria(nombreCategoria);
    setOpenMenu(null);
  };

  return (
    // Celular: una sola fila de 4 botones iguales (Casa, Disponible,
    // Categoría, Ordenar). Computadora: los 3 filtros en línea; el orden va
    // a la derecha con OrdenarPor.
    <div className="relative grid grid-cols-4 gap-1 w-full sm:flex sm:w-auto sm:justify-start sm:gap-4">
      <MenuDesplegado
        menuType="casa"
        toggleMenu={toggleMenu}
        buttonName="Casa"
        openMenu={openMenu}
        array={casasUnicas}
        onSelectItem={handleSelectCasa}
      />

      <MenuDesplegado
        menuType="ocasion"
        toggleMenu={toggleMenu}
        buttonName="Disponibilidad"
        buttonNameCorto="Disponible"
        openMenu={openMenu}
        array={ocasionesUnicas}
        onSelectItem={handleSelectOcasion}
        prioridad={{ Disponible: 1, Preventa: 2, Próximamente: 3, Agotado: 4 }}
      />

      <MenuDesplegado
        menuType="categoria"
        toggleMenu={toggleMenu}
        buttonName="Categoría"
        alinearDerecha
        openMenu={openMenu}
        array={categoriasUnicas}
        onSelectItem={handleSelectCategoria}
        prioridad={{ Nicho: 1, Diseñador: 2, Árabe: 3 }}
      />

      <div className="sm:hidden">
        <OrdenarMenu openMenu={openMenu} toggleMenu={toggleMenu} />
      </div>
    </div>
  );
}