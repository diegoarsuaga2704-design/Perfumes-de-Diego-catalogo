import { useEffect, useState } from "react";
import { ShoppingCart, Menu, X } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import SearchBar from "./SearchBar";
import { useCart } from "../context/CartContext";
import { getTemporada, TEXTOS_TEMPORADA } from "../functions/temporada";

function Header({ onSearchResult, sinMenu = false }) {
  const { toggleCart, cartItems, isCartOpen } = useCart();
  const navigate = useNavigate();
  // Menú del celular: el botón va en la misma fila del logo (antes era una
  // fila aparte que ocupaba espacio fijo en pantalla).
  const [menuAbierto, setMenuAbierto] = useState(false);
  useEffect(() => {
    if (isCartOpen) setMenuAbierto(false);
  }, [isCartOpen]);

  const totalItems = cartItems.length;

  const temporada = getTemporada();
  const categorias = [
    ...(temporada
      ? [{ nombre: TEXTOS_TEMPORADA[temporada].corto, accion: () => navigate("/temporada") }]
      : []),
    // Navidad: link al calendario de adviento (se quita solo el 6 de enero).
    ...(temporada === "navidad"
      ? [
          {
            nombre: "Calendario de adviento",
            corto: "Calendario",
            accion: () => navigate("/calendario-adviento"),
          },
        ]
      : []),
    {
      nombre: "Decants",
      accion: () => navigate("/decants"),
    },
    {
      nombre: "Botellas",
      accion: () => navigate("/botellas"),
    },
    {
      nombre: "Mejor vendidos",
      accion: () => navigate("/best-sellers"),
    },
    {
      nombre: "Casas",
      accion: () => navigate("/casas"),
    },
    {
      nombre: "Recién Llegados",
      accion: () => navigate("/recien-llegados"),
    },
    {
      nombre: "Visto en TikTok",
      accion: () => navigate("/tiktok"),
    },
    {
      nombre: "¿Buscas otro perfume?",
      accion: () => navigate("/pedido-especial"),
    },
  ];

  return (
    <header className="w-full border-b border-gray-200 bg-gray-200">
      {/* Fila superior: Logo + (menú en xl) + Buscador + Carrito */}
      <div className="flex flex-row justify-between items-center px-3 sm:px-6 py-2 sm:pt-4 sm:pb-0 min-[1680px]:py-2 gap-2 sm:gap-3">
        {/* Menú (solo celular) */}
        {!sinMenu && (
          <button
            type="button"
            onClick={() => setMenuAbierto((v) => !v)}
            aria-label={menuAbierto ? "Cerrar menú" : "Abrir menú"}
            className="sm:hidden shrink-0 text-gray-700 -ml-2.5 w-11 h-11 flex items-center justify-center"
          >
            {menuAbierto ? <X size={22} /> : <Menu size={22} />}
          </button>
        )}

        {/* Logo */}
        <Link to="/" className="flex sm:gap-2 items-center flex-shrink-0">
          <img
            src="https://xpxfacujdaiugphvpili.supabase.co/storage/v1/object/public/perfumsImages/perfumes-de-diego-letras-horizontal.png"
            alt="Logo"
            className="w-20 sm:h-20 sm:w-48 sm:my-3 min-[1680px]:h-14 min-[1680px]:w-40 min-[1680px]:my-0"
          />
        </Link>

        {/* Menú en la misma fila — solo en pantallas muy anchas (desde 1680 px;
            en 1280-1536 no cabía y empujaba el carrito fuera de la pantalla) */}
        <nav className="hidden min-[1680px]:flex items-center gap-6">
          {categorias.map((cat, index) => (
            <button
              key={index}
              onClick={cat.accion}
              className="text-gray-700 hover:text-[#A47E3B] font-medium text-sm tracking-wide transition-colors whitespace-nowrap"
            >
              {cat.corto || cat.nombre}
            </button>
          ))}
        </nav>

        {/* Search + Carrito */}
        <div className="flex items-center gap-3 sm:gap-6 text-[#F5F5F5] flex-1 min-w-0 justify-end min-[1680px]:flex-none">
          <SearchBar onSearchResult={onSearchResult} />

          <div className="relative">
            <button onClick={toggleCart} aria-label="Abrir carrito" className="-m-2 p-2 flex">
              <ShoppingCart className="w-7 h-7 sm:w-6 sm:h-6 hover:text-[#A47E3B] cursor-pointer text-[#2C2C2C]" />
            </button>
            {totalItems > 0 && (
              <span className="absolute -top-2 -right-2 bg-[#A47E3B] text-white text-[10px] sm:text-xs rounded-full w-5 h-5 sm:w-4 sm:h-4 flex items-center justify-center font-bold">
                {totalItems}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Menú del celular desplegado */}
      {menuAbierto && !sinMenu && (
        <nav className="sm:hidden bg-white border-t border-gray-200 py-1">
          {categorias.map((cat, index) => (
            <button
              key={index}
              onClick={() => {
                cat.accion();
                setMenuAbierto(false);
              }}
              className="block w-full text-left px-5 py-3 text-gray-700 hover:bg-gray-50 hover:text-[#A47E3B] font-medium text-sm"
            >
              {cat.nombre}
            </button>
          ))}
        </nav>
      )}

      {/* Menú de categorías - escritorio chico/mediano (en su propia fila) */}
      <div className="hidden sm:block min-[1680px]:hidden px-6 pb-3">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          {categorias.map((cat, index) => (
            <button
              key={index}
              onClick={cat.accion}
              className="text-gray-700 hover:text-[#A47E3B] font-medium text-sm tracking-wide transition-colors whitespace-nowrap"
            >
              {cat.corto || cat.nombre}
            </button>
          ))}
        </div>
      </div>
    </header>
  );
}

export default Header;