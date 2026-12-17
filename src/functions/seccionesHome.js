// Qué perfumes van en cada sección de la página de inicio. Lo usan la página
// que ven los clientes (src/pages/Prehome.jsx) y la versión para Google
// (src/seo/paginasBot.js), para que las dos muestren lo mismo.
// Sin imports, para poder usarla también en las funciones de /api.

export const MAX_POR_CARRIL = 20;

const disponible = (p) => p.disponible === "Disponible";
const fecha = (p) => String(p.disponible_desde || "");

/** Lo último que llegó (o volvió a llegar), primero lo más nuevo. */
export const recientesHome = (lista = []) =>
  lista
    .filter((p) => disponible(p) && p.disponible_desde)
    .sort((a, b) => fecha(b).localeCompare(fecha(a)) || b.id - a.id);

/** Más vendidos, alternando casas para que no salga una sola casa seguida. */
export function masVendidosHome(lista = []) {
  const porCasa = new Map();
  for (const p of lista.filter((x) => disponible(x) && x.esBestSeller).sort((a, b) => a.id - b.id)) {
    if (!porCasa.has(p.casa)) porCasa.set(p.casa, []);
    porCasa.get(p.casa).push(p);
  }
  const filas = [...porCasa.values()].sort((a, b) => b.length - a.length);
  const salida = [];
  for (let i = 0; filas.some((f) => i < f.length); i++) {
    for (const f of filas) if (f[i]) salida.push(f[i]);
  }
  return salida;
}

/** Botellas completas y parciales disponibles, primero lo más nuevo. */
export const botellasHome = (lista = []) =>
  lista
    .filter((p) => disponible(p) && p.stock === true)
    .sort((a, b) => fecha(b).localeCompare(fecha(a)) || b.id - a.id);

/**
 * Fecha de un video de TikTok. El número del video trae la hora en que se
 * subió, así que no hay que capturarla. null si el link es de los cortos.
 */
export function fechaTikTok(link) {
  const id = String(link || "").match(/\/video\/(\d{15,})/)?.[1];
  if (!id) return null;
  const d = new Date(Number(BigInt(id) >> 32n) * 1000);
  return d.getFullYear() >= 2016 && d <= new Date() ? d : null;
}

/** Perfumes con video de TikTok (sin los agotados), primero el más nuevo. */
export function videosHome(lista = []) {
  const vistos = new Set();
  return lista
    .filter((p) => p.tiktokLink && p.disponible !== "Agotado")
    .map((p) => ({ ...p, fechaVideo: fechaTikTok(p.tiktokLink) }))
    .sort((a, b) => (b.fechaVideo?.getTime() || 0) - (a.fechaVideo?.getTime() || 0))
    .filter((p) => !vistos.has(p.tiktokLink) && vistos.add(p.tiktokLink));
}

/** Casas con más perfumes disponibles: [{ nombre, total }]. */
export function casasHome(lista = [], max = 16) {
  const n = new Map();
  for (const p of lista) if (p.casa && disponible(p)) n.set(p.casa, (n.get(p.casa) || 0) + 1);
  return [...n]
    .map(([nombre, total]) => ({ nombre, total }))
    .sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, "es"))
    .slice(0, max);
}
