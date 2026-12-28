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

export const esPreventa = (p) => p?.stock === true && p?.disponible === "Preventa";

export const sePuedeComprar = (p) => p?.disponible === "Disponible" || esPreventa(p);
