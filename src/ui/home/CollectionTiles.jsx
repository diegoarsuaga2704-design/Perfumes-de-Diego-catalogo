import { Link } from "react-router-dom";
import { imagenThumb } from "../../functions/imagenThumb";

// Cuatro colecciones en cuadros (2 x 2 en celular).
export default function CollectionTiles({ tarjetas = [] }) {
  return (
    <section aria-label="Colecciones" className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
        {tarjetas.map((t) => (
          <Link key={t.clave} to={t.to} className="group relative block aspect-square overflow-hidden bg-gray-800">
            {t.image && (
              <img
                src={imagenThumb(t.image, 600)}
                alt=""
                loading="lazy"
                decoding="async"
                onError={(e) => {
                  if (e.currentTarget.src !== t.image) e.currentTarget.src = t.image;
                }}
                className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
            )}
            <div className="absolute inset-0 bg-black/50 group-hover:bg-black/40 transition-colors" />
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center text-white px-2">
              <span className="text-[11px] sm:text-xs tracking-wide mb-1.5">{t.etiqueta}</span>
              <h2 className="pdd-serif uppercase text-xl sm:text-2xl leading-tight">{t.corto || t.title}</h2>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
