import { useState, useEffect, useRef } from "react";
import { Search } from "lucide-react";
import { useParfums } from "../context/ParfumsContext";
import { useNavigate, useLocation } from "react-router-dom";
import { slugify } from "../functions/slugify";
import { normalizarTexto } from "../functions/normalizarTexto";
import { imagenThumb } from "../functions/imagenThumb";
import { agruparFormatos } from "../functions/mismoPerfume";

function SearchBar({ onSearchResult }) {
  const { parfums, error } = useParfums();
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const prevPathRef = useRef(location.pathname);

  // Resetear el buscador al navegar a una sección del menú (Decants, Casas,
  // etc.). Se omite "/home" porque ahí es donde aterrizan los resultados de
  // búsqueda, así que resetear ahí borraría la búsqueda recién hecha.
  useEffect(() => {
    if (location.pathname !== prevPathRef.current) {
      prevPathRef.current = location.pathname;
      if (location.pathname !== "/home") {
        setQuery("");
        setSuggestions([]);
        setShowSuggestions(false);
        onSearchResult(null);
      }
    }
  }, [location.pathname, onSearchResult]);

  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const timerFoco = useRef(null);

  // Al ir a resultados o a un perfume desde el buscador: cancela el ajuste de
  // scroll pendiente del foco y, cuando el teclado del celular ya se cerró,
  // vuelve a subir la página nueva. Sin esto, en celular la página nueva podía
  // abrir hasta abajo (el teclado al cerrarse restaura la posición anterior).
  const subirTrasBuscar = () => {
    clearTimeout(timerFoco.current);
    [0, 150, 400].forEach((ms) =>
      setTimeout(() => window.scrollTo({ top: 0, left: 0, behavior: "instant" }), ms),
    );
  };
  useEffect(() => () => clearTimeout(timerFoco.current), []);

  useEffect(() => {
    if (query.trim() === "") {
      setSuggestions([]);
      setShowSuggestions(false);
      onSearchResult(null);
      return;
    }

    const lowerQuery = normalizarTexto(query.trim());
    const safeLower = normalizarTexto;
    // Separar en dos grupos:
    // 1️⃣ los que empiezan con el texto
    const startsWithMatches = parfums.filter(
      (p) =>
        safeLower(p.nombre).startsWith(lowerQuery) ||
        safeLower(p.casa).startsWith(lowerQuery),
    );
    // 2️⃣ los que contienen el texto pero no empiezan con él
    const containsMatches = parfums.filter(
      (p) =>
        !safeLower(p.nombre).startsWith(lowerQuery) &&
        !safeLower(p.casa).startsWith(lowerQuery) &&
        (safeLower(p.nombre).includes(lowerQuery) ||
          safeLower(p.casa).includes(lowerQuery)),
    );
    // Combinar ambos, priorizando los que empiezan igual
    const orderedSuggestions = [...startsWithMatches, ...containsMatches];
    // Un solo renglón por perfume (decant y botella juntos), máximo 20.
    setSuggestions(agruparFormatos(orderedSuggestions).slice(0, 20));
    setShowSuggestions(true);
  }, [query, parfums, onSearchResult]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const handleSelect = (item) => {
    setQuery("");
    setShowSuggestions(false);
    inputRef.current?.blur();
    navigate(`/product/${slugify(item.nombre)}/${item.id}`);
    subirTrasBuscar();
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!query.trim()) return;

    // ¿Hay un perfume con ese nombre exacto?
    const exactMatch = parfums.find(
      (p) => normalizarTexto(p.nombre) === normalizarTexto(query.trim()),
    );

    if (exactMatch) {
      // Coincidencia exacta: comportamiento de siempre
      onSearchResult(exactMatch);
    } else {
      // No hay exacta: búsqueda parcial
      onSearchResult({ query: query.trim() });
    }

    setShowSuggestions(false);
    inputRef.current?.blur();
    // La búsqueda va en la URL (?q=) para que siga ahí al regresar con "atrás".
    navigate(`/home?${new URLSearchParams({ q: query.trim() })}`);
    subirTrasBuscar();
  };

  const handleClear = () => {
    setQuery("");
    setSuggestions([]);
    setShowSuggestions(false);
    onSearchResult(null);
    // Si estaba viendo resultados, vuelve al catálogo completo.
    if (location.pathname === "/home" && new URLSearchParams(location.search).has("q")) {
      navigate("/home", { replace: true });
    }
  };

  if (error) {
    return <div className="text-center text-red-500 mt-10">{error}</div>;
  }

  return (
    <div
      ref={containerRef}
      className="relative w-full sm:w-[500px] xl:w-[360px] sm:mb-3"
    >
      <form onSubmit={handleSubmit} className="flex items-center w-full">
        <div className="relative w-full">
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar..."
            className="w-full px-4 pr-10 py-2 focus:outline-none text-base sm:text-sm h-10 rounded-l-md border border-gray-300 text-gray-800"
            onFocus={() => {
              setShowSuggestions(true);
              // En mobile, esperar a que aparezca el teclado virtual y
              // scrollear el input al top para que las sugerencias queden
              // visibles. En desktop el efecto es imperceptible.
              // Solo si la barra no está ya arriba (la barra es fija, casi
              // nunca hace falta); se cancela si el cliente busca antes.
              clearTimeout(timerFoco.current);
              timerFoco.current = setTimeout(() => {
                const el = inputRef.current;
                if (!el || document.activeElement !== el) return;
                if (el.getBoundingClientRect().top < 120) return;
                el.scrollIntoView({ behavior: "smooth", block: "start" });
              }, 300);
            }}
            onBlur={() => clearTimeout(timerFoco.current)}
          />

          {query && (
            <button
              type="button"
              onClick={handleClear}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 transition"
            >
              ✕
            </button>
          )}
        </div>

        <button
          type="submit"
          className="bg-[#A47E3B] hover:bg-[#D4AF7A] text-white px-4 py-2 rounded-r-md flex items-center justify-center h-10"
        >
          <Search size={18} />
        </button>
      </form>

      {/* Lista de sugerencias */}
      {showSuggestions && suggestions.length > 0 && (
        <ul className="absolute z-10 w-full bg-white border border-gray-300 rounded-md mt-1 shadow-md max-h-60 overflow-y-auto">
          {suggestions.map((item) => (
            <li
              key={item.id}
              className="flex items-center px-3 py-2 cursor-pointer hover:bg-gray-100"
              onMouseDown={(e) => {
                e.preventDefault(); // evita que el input pierda foco antes del click
                handleSelect(item);
                setTimeout(() => {
                  setShowSuggestions(false);
                }, 0); // permite que React actualice antes de cerrar la lista
              }}
            >
              <img
                src={imagenThumb(item.image, 80)}
                alt={item.nombre}
                loading="lazy"
                decoding="async"
                onError={(e) => {
                  // Si falla la miniatura, usa la imagen original.
                  if (e.currentTarget.src !== item.image) e.currentTarget.src = item.image;
                }}
                className="h-7 w-7 rounded object-cover mr-3 shrink-0"
              />
              <span className="text-sm text-gray-600">{item.nombre}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default SearchBar;
