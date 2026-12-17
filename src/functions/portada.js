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
