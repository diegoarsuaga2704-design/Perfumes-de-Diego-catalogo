import { useState } from "react";
import { Link } from "react-router-dom";
import { Package } from "lucide-react";
import Seccion from "./Seccion";
import Carril from "./Carril";
import { formatPrecio } from "../../functions/formatPrecio";
import { imagenThumb } from "../../functions/imagenThumb";
import { slugify } from "../../functions/slugify";

const ANCHO = "shrink-0 w-[38%] sm:w-40";

function TarjetaMini({ parfum }) {
  const [falla, setFalla] = useState(0); // 0: miniatura, 1: original, 2: sin foto
  const ambos = parfum.formatos?.decant && parfum.formatos?.botella;
  return (
    <Link to={`/product/${slugify(parfum.nombre)}/${parfum.id}`} draggable={false} className={`${ANCHO} group block`}>
      <div className="relative aspect-square bg-white flex items-center justify-center overflow-hidden">
        {parfum.image && falla < 2 ? (
          <img
            src={falla ? parfum.image : imagenThumb(parfum.image, 360)}
            alt={`${parfum.nombre} de ${parfum.casa}`}
            loading="lazy"
            decoding="async"
            draggable={false}
            onError={() => setFalla((n) => n + 1)}
            className="absolute inset-0 w-full h-full object-contain transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <Package className="text-gray-300" size={40} />
        )}
      </div>
      <div className="mt-3 text-center">
        <p className="text-[11px] uppercase tracking-wide text-gray-500 truncate">{parfum.casa}</p>
        <h3 className="text-sm font-semibold text-gray-900 leading-snug line-clamp-2 min-h-[2.5rem] mt-0.5">
          {parfum.nombre}
        </h3>
        <p className="text-xs text-gray-500 truncate min-h-[1rem]">{parfum.concentracion}</p>
        <p className="text-sm text-gray-900 mt-1">
          {parfum.stock ? `$${formatPrecio(parfum.precio)}` : `$${formatPrecio(parfum.precio)}/ml`}
        </p>
        <p className="text-xs text-[#A47E3B] font-semibold min-h-[1rem]">
          {ambos ? "Decant y botella" : parfum.stock ? "Botella" : ""}
        </p>
      </div>
    </Link>
  );
}

// Carril de perfumes con título. Mientras carga reserva su lugar para que la
// página no brinque; si no hay perfumes, no se muestra.
export default function ProductRail({ titulo, to, parfums = [], cargando = false }) {
  if (!cargando && parfums.length === 0) return null;
  return (
    <Seccion titulo={titulo} to={to}>
      <Carril>
        {cargando
          ? Array.from({ length: 7 }, (_, i) => (
              <div key={i} className={ANCHO} aria-hidden="true">
                <div className="aspect-square bg-gray-100 rounded" />
                <div className="h-[7.25rem] mt-3 bg-gray-50 rounded" />
              </div>
            ))
          : parfums.map((p) => <TarjetaMini key={p.id} parfum={p} />)}
      </Carril>
    </Seccion>
  );
}
