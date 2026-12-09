// Paqueterías: detectar cuál es por el número de guía y armar el link de
// rastreo. Sin imports, para usarlo en la página y en las funciones de /api.

const rastreo17 = (n) => `https://t.17track.net/es#nums=${encodeURIComponent(n)}`;

export const PAQUETERIAS = {
  DHL: {
    nombre: "DHL",
    color: "bg-yellow-300 text-red-700",
    url: (n) => `https://www.dhl.com/mx-es/home/rastreo.html?tracking-id=${encodeURIComponent(n)}&submit=1`,
  },
  UPS: {
    nombre: "UPS",
    color: "bg-amber-900 text-amber-200",
    url: (n) => `https://www.ups.com/track?loc=es_MX&tracknum=${encodeURIComponent(n)}`,
  },
  USPS: {
    nombre: "USPS",
    color: "bg-blue-800 text-white",
    url: (n) => `https://tools.usps.com/go/TrackConfirmAction?tLabels=${encodeURIComponent(n)}`,
  },
  FEDEX: {
    nombre: "FedEx",
    color: "bg-purple-700 text-orange-300",
    url: (n) => `https://www.fedex.com/fedextrack/?trknbr=${encodeURIComponent(n)}`,
  },
  ESTAFETA: { nombre: "Estafeta", color: "bg-red-600 text-yellow-200", url: rastreo17 },
  CORREOS: { nombre: "Correos de México", color: "bg-pink-700 text-white", url: rastreo17 },
  OTRA: { nombre: "Otra", color: "bg-gray-600 text-white", url: rastreo17 },
};

/** Adivina la paquetería por el formato del número (o por el link). */
export function detectarPaqueteria(guia) {
  const t = String(guia || "").trim();
  if (!t) return null;
  if (/^https?:\/\//i.test(t)) {
    const h = t.toLowerCase();
    if (h.includes("dhl")) return "DHL";
    if (h.includes("ups.com")) return "UPS";
    if (h.includes("usps")) return "USPS";
    if (h.includes("fedex")) return "FEDEX";
    if (h.includes("estafeta")) return "ESTAFETA";
    return null;
  }
  const s = t.replace(/[\s-]/g, "").toUpperCase();
  if (/^1Z[0-9A-Z]{16}$/.test(s)) return "UPS";
  if (/^9[2-5]\d{18,24}$/.test(s) || /^[A-Z]{2}\d{9}US$/.test(s)) return "USPS";
  if (/^\d{10}$/.test(s) || /^(JJD|JVGL|GM|LX|RX)\w+$/.test(s)) return "DHL";
  if (/^(\d{12}|\d{15}|\d{20}|96\d{20})$/.test(s)) return "FEDEX";
  if (/^[A-Z]{2}\d{9}MX$/.test(s)) return "CORREOS";
  if (/^\d{22}$/.test(s) || /^[0-9A-Z]{22}$/.test(s)) return "ESTAFETA";
  return null;
}

/** Separa el campo de guías (una por renglón, o separadas por coma). */
export const listaGuias = (texto) =>
  String(texto || "")
    .split(/[\n,;]+/)
    .map((g) => g.trim())
    .filter(Boolean);

/** Cada guía de la orden con su paquetería y su link de rastreo. */
export function guiasDeOrden(orden) {
  return listaGuias(orden.guias).map((g) => {
    const clave = orden.paqueteria || detectarPaqueteria(g) || "OTRA";
    const p = PAQUETERIAS[clave] || PAQUETERIAS.OTRA;
    const esLink = /^https?:\/\//i.test(g);
    return { guia: g, clave, paqueteria: p, url: esLink ? g : p.url(g.replace(/\s/g, "")) };
  });
}

