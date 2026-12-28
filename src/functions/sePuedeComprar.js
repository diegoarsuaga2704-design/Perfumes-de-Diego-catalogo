/**
 * Estados de un perfume (parfums.disponible), de mejor a peor:
 * - Disponible:   lo tengo, se paga ya.
 * - Preventa:     botella completa que ya compré y viene en camino, se paga ya.
 *                 Solo botellas: los decants no se acaban, no hay prisa por apartarlos.
 * - Próximamente: lo quiero traer pero no lo he comprado; solo "Avísame".
 * - Agotado.
 */
export const ESTADOS = ["Disponible", "Preventa", "Próximamente", "Agotado"];

/** Orden para elegir la mejor versión de un perfume (menor = mejor). */
export const ordenEstado = (p) => ({ Disponible: 0, Preventa: 1, Próximamente: 2 })[p?.disponible] ?? 3;

// Excepción: decants que se venden como preventa (lanzamientos). Están
// "Disponible" en el admin, pero el cliente ve PREVENTA y "viene en camino".
// Se compara por nombre sin mayúsculas, acentos ni espacios.
const DECANTS_EN_PREVENTA = ["kaleidoscopemind"];
const claveNombre = (t) =>
  String(t || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
export const preventaEspecial = (p) =>
  p?.disponible === "Disponible" && DECANTS_EN_PREVENTA.includes(claveNombre(p?.nombre));

export const esPreventa = (p) => (p?.stock === true && p?.disponible === "Preventa") || preventaEspecial(p);

export const sePuedeComprar = (p) => p?.disponible === "Disponible" || esPreventa(p);
