import { Link } from "react-router-dom";
import { Play } from "lucide-react";
import Seccion from "./Seccion";
import Carril from "./Carril";
import { imagenThumb } from "../../functions/imagenThumb";
import { slugify } from "../../functions/slugify";

const fechaCorta = (d) =>
  d
    ? d.toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" }).replace(/\./g, "").toUpperCase()
    : "";

// Perfumes de los que Diego hizo un video. Llevan a la página del perfume,
// donde está el botón para ver el video en TikTok.
export default function VideoRail({ videos = [] }) {
  if (!videos.length) return null;
  return (
    <Seccion titulo="Reseñas en video" to="/tiktok">
      <Carril>
        {videos.map((p) => (
          <Link
            key={p.id}
            to={`/product/${slugify(p.nombre)}/${p.id}`}
            draggable={false}
            className="shrink-0 w-[62%] sm:w-64 group block"
          >
            <div className="relative aspect-square overflow-hidden bg-gray-100">
              <img
                src={imagenThumb(p.image, 500)}
                alt={`${p.nombre} de ${p.casa}`}
                loading="lazy"
                decoding="async"
                draggable={false}
                onError={(e) => {
                  if (e.currentTarget.src !== p.image) e.currentTarget.src = p.image;
                }}
                className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-black/40 group-hover:bg-black/30 transition-colors" />
              <div className="absolute inset-0 flex flex-col items-center justify-center text-white">
                <span className="w-12 h-12 rounded-full border-2 border-white flex items-center justify-center">
                  <Play size={22} fill="currentColor" className="ml-0.5" aria-hidden="true" />
                </span>
                <span className="mt-3 text-sm font-semibold tracking-[0.25em]">RESEÑA</span>
              </div>
              {p.fechaVideo && (
                <span className="absolute left-3 bottom-2 text-xs font-semibold text-white">
                  {fechaCorta(p.fechaVideo)}
                </span>
              )}
            </div>
            <h3 className="mt-3 text-center text-sm text-gray-900">
              <span className="font-semibold">{p.nombre}</span> de {p.casa}
            </h3>
          </Link>
        ))}
      </Carril>
    </Seccion>
  );
}
