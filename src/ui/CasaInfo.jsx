import { useEffect, useState } from "react";
import supabase from "../services/supabase";
import { slugify } from "../functions/slugify";
import { parrafosDescripcion } from "../functions/seoProducto";

/**
 * Encabezado de /casa/:slug: nombre de la casa y su descripción (la que se
 * escribe en /admin/casas). Es el mismo texto que recibe Google en
 * api/og.mjs, para que clientes y buscadores vean lo mismo.
 * Si la casa no tiene descripción, no se muestra nada.
 */
export default function CasaInfo({ slug }) {
  const [casa, setCasa] = useState(null);
  const [abierto, setAbierto] = useState(false);

  useEffect(() => {
    let vivo = true;
    setCasa(null);
    setAbierto(false);
    supabase
      .from("casas")
      .select("nombre, descripcion")
      .then(({ data }) => {
        if (!vivo) return;
        const encontrada = (data || []).find((c) => slugify(c.nombre) === slug);
        setCasa(encontrada || null);
      });
    return () => {
      vivo = false;
    };
  }, [slug]);

  const parrafos = parrafosDescripcion(casa?.descripcion);
  if (!casa || parrafos.length === 0) return null;

  const largo = casa.descripcion.length > 220 || parrafos.length > 1;

  return (
    <section className="bg-gray-100 px-4 sm:px-6 pt-5">
      <div className="max-w-3xl mx-auto text-center">
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">{casa.nombre}</h1>
        <div
          className={`mt-2 text-sm sm:text-base text-gray-700 leading-relaxed space-y-3 ${
            largo && !abierto ? "line-clamp-3" : ""
          }`}
        >
          {parrafos.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </div>
        {largo && (
          <button
            type="button"
            onClick={() => setAbierto((v) => !v)}
            className="mt-1 text-sm font-semibold text-[#A47E3B] hover:underline"
          >
            {abierto ? "Leer menos" : "Leer más"}
          </button>
        )}
      </div>
    </section>
  );
}
