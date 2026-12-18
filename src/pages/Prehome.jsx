import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  SLIDES_PORTADA,
  TARJETAS_PORTADA,
  leerFotosCache,
  getFotosPortada,
  leerSlidesCache,
  getSlidesPortada,
  slidesVisibles,
} from "../functions/portada";
import {
  MAX_POR_CARRIL,
  recientesHome,
  masVendidosHome,
  botellasHome,
  videosHome,
  casasHome,
} from "../functions/seccionesHome";
import { getCasasConImagen } from "../functions/getCasas";
import { agruparFormatos } from "../functions/mismoPerfume";
import { getTemporada, TEXTOS_TEMPORADA } from "../functions/temporada";
import { useParfums } from "../context/ParfumsContext";
import HeroSlider from "../ui/home/HeroSlider";
import CollectionTiles from "../ui/home/CollectionTiles";
import ProductRail from "../ui/home/ProductRail";
import VideoRail from "../ui/home/VideoRail";
import BrandRail from "../ui/home/BrandRail";
import ComoFunciona from "../ui/ComoFunciona";
import CTAWhatsApp from "../ui/CTAWhatsApp";
import TestimoniosSeccion from "../ui/TestimoniosSeccion";
import SEO from "../ui/SEO";
import GrupoWhatsApp from "../ui/GrupoWhatsApp";
import DecoracionTemporada from "../ui/DecoracionTemporada";

// Página de inicio. La portada deslizable (fotos, textos, links, fechas) se
// edita en /admin/portada (tabla portada_slides; si falla, las de
// src/functions/portada.js) y qué perfumes van en cada carril en
// src/functions/seccionesHome.js (que también usa la versión para Google).
function Prehome() {
  const temporada = getTemporada();
  const { parfums = [], loading } = useParfums() || {};

  // Mientras se consultan las fotos (primera visita) se muestra un fondo liso
  // para no enseñar una foto y luego cambiarla.
  const [fotos, setFotos] = useState(leerFotosCache);
  const [fotosCasas, setFotosCasas] = useState({});
  // Tarjetas de la portada (editables). null = aún no se leen o no se pudo.
  const [filasSlides, setFilasSlides] = useState(leerSlidesCache);
  const [slidesFallaron, setSlidesFallaron] = useState(false);
  useEffect(() => {
    let cancelado = false;
    getFotosPortada().then((f) => !cancelado && setFotos(f));
    getSlidesPortada().then((filas) => {
      if (cancelado) return;
      if (filas) setFilasSlides(filas);
      else setSlidesFallaron(true);
    });
    getCasasConImagen()
      .then((c) => !cancelado && setFotosCasas(Object.fromEntries(c.map((x) => [x.nombre, x.imagen_hero]))))
      .catch(() => {});
    return () => {
      cancelado = true;
    };
  }, []);
  const conFoto = (t) => ({ ...t, image: fotos ? fotos[t.clave] || t.image : null });

  // Las de siempre: si aún no existe la tabla o falla la conexión.
  const slidesFijos = SLIDES_PORTADA.filter((s) => temporada || s.clave !== "slide-temporada").map((s) =>
    conFoto(
      s.clave === "slide-temporada"
        ? { ...s, title: TEXTOS_TEMPORADA[temporada].titulo, texto: TEXTOS_TEMPORADA[temporada].subtitulo, etiqueta: "Temporada" }
        : s,
    ),
  );
  const slides = filasSlides
    ? slidesVisibles(filasSlides, temporada, TEXTOS_TEMPORADA)
    : slidesFallaron
        ? slidesFijos
        : slidesFijos.map((s) => ({ ...s, image: null })); // primera visita: sin foto hasta saber cuál va

  const carriles = useMemo(() => {
    // Decant y botella del mismo perfume en una sola tarjeta.
    const armar = (lista) => agruparFormatos(lista).slice(0, MAX_POR_CARRIL);
    return {
      recientes: armar(recientesHome(parfums)),
      vendidos: armar(masVendidosHome(parfums)),
      botellas: botellasHome(parfums).slice(0, MAX_POR_CARRIL),
      videos: videosHome(parfums).slice(0, MAX_POR_CARRIL),
    };
  }, [parfums]);
  const casas = useMemo(
    () =>
      casasHome(parfums)
        .map((c) => ({ ...c, image: fotosCasas[c.nombre] }))
        .filter((c) => c.image),
    [parfums, fotosCasas],
  );

  return (
    <div className="bg-white">
      <SEO />
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600&display=swap"
      />
      <div className={`relative text-center px-4 ${temporada === "navidad" ? "pt-20 pb-4 sm:pt-14" : "pt-6 pb-4"}`}>
        <DecoracionTemporada />
        <h1 className="pdd-serif relative text-[#A47E3B] text-[1.65rem] sm:text-4xl leading-tight">
          {temporada === "navidad" ? "Regala perfume esta Navidad" : "Compra tus perfumes favoritos"}
        </h1>
      </div>
      <GrupoWhatsApp variant="linea" />

      <div className="max-w-6xl mx-auto md:px-6 md:pt-2">
        <HeroSlider slides={slides} />
      </div>
      <CollectionTiles tarjetas={TARJETAS_PORTADA.map(conFoto)} />

      <ProductRail titulo="Recién llegados" to="/recien-llegados" parfums={carriles.recientes} cargando={loading} />
      <ProductRail titulo="Más vendidos" to="/best-sellers" parfums={carriles.vendidos} cargando={loading} />
      <ProductRail titulo="Botellas" to="/botellas" parfums={carriles.botellas} cargando={loading} />
      <VideoRail videos={carriles.videos} />
      <BrandRail casas={casas} />

      <ComoFunciona />
      <TestimoniosSeccion />

      <div className="bg-white py-8 px-6 text-center border-t border-gray-100">
        <p className="text-gray-700 text-sm sm:text-base mb-2">¿Tienes dudas antes de comprar?</p>
        <Link
          to="/faqs"
          className="inline-block text-[#A47E3B] font-semibold text-sm sm:text-base hover:underline"
        >
          Revisa nuestras preguntas frecuentes →
        </Link>
      </div>

      <CTAWhatsApp />
    </div>
  );
}

export default Prehome;
