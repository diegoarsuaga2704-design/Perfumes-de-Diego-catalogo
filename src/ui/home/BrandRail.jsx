import { Link } from "react-router-dom";
import Seccion from "./Seccion";
import Carril from "./Carril";
import { imagenThumb } from "../../functions/imagenThumb";
import { slugify } from "../../functions/slugify";

// Casas con más perfumes disponibles, con la foto que tienen en /casas.
export default function BrandRail({ casas = [] }) {
  if (!casas.length) return null;
  return (
    <Seccion titulo="Casas destacadas" to="/casas" verTodo="Ver todas las casas">
      <Carril>
        {casas.map((c) => (
          <Link
            key={c.nombre}
            to={`/casa/${slugify(c.nombre)}`}
            draggable={false}
            className="shrink-0 w-[44%] sm:w-48 group block text-center"
          >
            <div className="relative aspect-square overflow-hidden bg-gray-100">
              <img
                src={imagenThumb(c.image, 400)}
                alt={`Perfumes de ${c.nombre}`}
                loading="lazy"
                decoding="async"
                draggable={false}
                onError={(e) => {
                  if (e.currentTarget.src !== c.image) e.currentTarget.src = c.image;
                }}
                className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-gray-900">{c.nombre}</h3>
            <p className="text-xs text-gray-500 group-hover:text-[#A47E3B]">Ver colección</p>
          </Link>
        ))}
      </Carril>
    </Seccion>
  );
}
