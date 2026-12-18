import supabase from "../services/supabase";

// Fotos de la página de inicio (/): la portada deslizable y las 4 colecciones.
// Se pueden cambiar desde /admin/portada; si no hay foto guardada se usa la de
// siempre.
const STORAGE = "https://xpxfacujdaiugphvpili.supabase.co/storage/v1/object/public/";
const BASE = `${STORAGE}perfumsImages/`;

// Portada deslizable. El texto y el link se editan aquí. La de "temporada"
// solo sale en Navidad, Halloween y Día de Muertos (su texto viene de
// src/functions/temporada.js).
export const SLIDES_PORTADA = [
  {
    clave: "slide-temporada",
    title: "Temporada",
    image: `${BASE}chatgpt-image-sep-14-2026-04-36-33-pm-1789425398216.jpg`,
    alt: "Before The First Step de Benneviento",
    boton: "Ver la colección",
    to: "/temporada",
  },
  {
    clave: "slide-benneviento",
    title: "Benneviento",
    etiqueta: "Hechos a mano",
    texto: "Frascos únicos, hechos uno a uno, inspirados en los sueños de su autor.",
    image: `${STORAGE}casasImages/mystical-kaleidoscope-perfume-still-life-1797528528590.jpg`,
    alt: "Kaleidoscope Mind de Benneviento",
    boton: "Ver perfumes",
    to: "/casa/benneviento",
  },
  {
    clave: "slide-adi-ale-van",
    title: "Adi Ale Van",
    etiqueta: "Perfumería artesanal",
    texto: "Encuéntralos en decant o en botella.",
    image: `${STORAGE}casasImages/images-3--1778021643594.jpg`,
    alt: "Perfumes de Adi Ale Van",
    boton: "Ver perfumes",
    to: "/casa/adi-ale-van",
  },
  {
    clave: "slide-filippo-sorcinelli",
    title: "Filippo Sorcinelli",
    etiqueta: "Ultra nicho",
    texto: "Pruébalos en decant antes de elegir tu botella.",
    image: `${STORAGE}casasImages/haecfinale-d54711a9-cc34-42d2-81ea-8aad5c16ce1d-1778025485662.webp`,
    alt: "Perfumes de Filippo Sorcinelli",
    boton: "Ver perfumes",
    to: "/casa/filippo-sorcinelli",
  },
];

export const TARJETAS_PORTADA = [
  {
    clave: "decants",
    image: `${BASE}o.rZpkAR0ZbQi.jpg`,
    title: "Decants",
    to: "/decants",
    etiqueta: "Prueba antes de comprar",
  },
  {
    clave: "best-sellers",
    image: `${BASE}foto%20portada.jpeg`,
    title: "Mejor vendidos",
    to: "/best-sellers",
    etiqueta: "Los favoritos",
  },
  {
    clave: "botellas",
    image: `${BASE}haec%20foto.webp`,
    title: "Botellas completas y parciales",
    corto: "Botellas",
    to: "/botellas",
    etiqueta: "Completas y parciales",
  },
  {
    clave: "recien-llegados",
    image: `${STORAGE}casasImages/chatgpt-image-jul-26-2026-09-34-22-am-1787597426037.jpg`,
    title: "Recién llegados",
    to: "/recien-llegados",
    etiqueta: "Nuevo",
  },
];

const KEY_CACHE = "perfumes-diego-portada";

/** Fotos guardadas la última vez (para mostrarlas sin esperar). */
export function leerFotosCache() {
  try {
    return JSON.parse(localStorage.getItem(KEY_CACHE) || "null");
  } catch {
    return null;
  }
}

/** { clave: imagen } desde Supabase. Si falla, devuelve {}. */
export async function getFotosPortada() {
  const { data, error } = await supabase.from("config_portada").select("clave, imagen");
  if (error) {
    console.error("Error leyendo config_portada:", error);
    return {};
  }
  const fotos = Object.fromEntries(
    (data || []).filter((r) => r.imagen).map((r) => [r.clave, r.imagen]),
  );
  try {
    localStorage.setItem(KEY_CACHE, JSON.stringify(fotos));
  } catch {
    // sin localStorage
  }
  return fotos;
}

export async function guardarFotoPortada(clave, imagen) {
  const { error } = await supabase
    .from("config_portada")
    .upsert({ clave, imagen, updated_at: new Date().toISOString() }, { onConflict: "clave" });
  if (error) throw error;
}

// ---------- Portada deslizable editable (tabla portada_slides) ----------
// Se edita en /admin/portada. Si la tabla aún no existe (falta correr
// scripts/sql/portada-slides.sql) o falla la conexión, se usan las de arriba.

const KEY_CACHE_SLIDES = "perfumes-diego-portada-slides";

const hoyLocal = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};

/** Tarjetas guardadas la última vez (para mostrarlas sin esperar). */
export function leerSlidesCache() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY_CACHE_SLIDES) || "null");
    return Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

/** Todas las tarjetas en orden, o null si no se pudieron leer. */
export async function getSlidesPortada() {
  const { data, error } = await supabase
    .from("portada_slides")
    .select("*")
    .order("orden", { ascending: true })
    .order("id", { ascending: true });
  if (error) {
    console.error("Error leyendo portada_slides:", error);
    return null;
  }
  try {
    localStorage.setItem(KEY_CACHE_SLIDES, JSON.stringify(data || []));
  } catch {
    // sin localStorage
  }
  return data || [];
}

/**
 * ¿Cómo está la tarjeta hoy? "visible" | "apagada" | "programada" (aún no
 * empieza) | "vencida" (ya pasó su fecha) | "fuera de temporada".
 */
export function estadoSlide(s, temporada, hoy = hoyLocal()) {
  if (!s.activo) return "apagada";
  if (s.desde && hoy < s.desde) return "programada";
  if (s.hasta && hoy > s.hasta) return "vencida";
  if (s.automatica === "temporada" && !temporada) return "fuera de temporada";
  return "visible";
}

/**
 * Tarjetas que se ven hoy, listas para HeroSlider. La de temporada toma su
 * título y texto de la temporada en curso.
 */
export function slidesVisibles(filas, temporada, textosTemporada, hoy = hoyLocal()) {
  return (filas || [])
    .filter((s) => estadoSlide(s, temporada, hoy) === "visible")
    .map((s) => {
      const t = s.automatica === "temporada" && temporada ? textosTemporada?.[temporada] : null;
      return {
        clave: `slide-${s.id}`,
        etiqueta: s.etiqueta,
        title: t?.titulo || s.titulo,
        texto: t?.subtitulo || s.texto,
        boton: s.boton,
        to: s.link || "/",
        image: s.imagen,
        alt: s.alt || s.titulo,
      };
    });
}

const filaSlide = (s) => ({
  orden: Number(s.orden) || 0,
  activo: !!s.activo,
  automatica: s.automatica || null,
  etiqueta: String(s.etiqueta || "").trim(),
  titulo: String(s.titulo || "").trim(),
  texto: String(s.texto || "").trim(),
  boton: String(s.boton || "").trim() || "Ver más",
  link: String(s.link || "").trim() || "/",
  imagen: s.imagen || null,
  alt: String(s.alt || "").trim(),
  desde: s.desde || null,
  hasta: s.hasta || null,
  updated_at: new Date().toISOString(),
});

/** Crea o actualiza una tarjeta. Devuelve la fila guardada. */
export async function guardarSlide(s) {
  const q = s.id
    ? supabase.from("portada_slides").update(filaSlide(s)).eq("id", s.id)
    : supabase.from("portada_slides").insert(filaSlide(s));
  const { data, error } = await q.select().single();
  if (error) throw error;
  return data;
}

export async function borrarSlide(id) {
  const { error } = await supabase.from("portada_slides").delete().eq("id", id);
  if (error) throw error;
}

/** Guarda el orden nuevo (lista de ids de arriba a abajo). */
export async function reordenarSlides(ids) {
  for (const [i, id] of ids.entries()) {
    const { error } = await supabase.from("portada_slides").update({ orden: i }).eq("id", id);
    if (error) throw error;
  }
}
