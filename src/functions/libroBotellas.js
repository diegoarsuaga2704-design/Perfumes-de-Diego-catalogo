import supabase from "../services/supabase";

// Libro de pedidos de botellas (lo que antes estaba en la hoja "Pedidos
// Botellas" del Excel). Una ORDEN es una compra a un proveedor (con su
// número, fecha, tipo de cambio y guías de rastreo); cada orden trae una o
// varias BOTELLAS, cada una con su cliente, costo y venta.
//
// Tablas: libro_ordenes y libro_botellas (SQL en scripts/sql/libro-botellas.sql).

// ---------- Cálculos (las fórmulas del Excel) ----------

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Costo total de la botella: pesos + importación (Excel: Buy Total = I + K). */
export const costoTotal = (b) => num(b.costo_mxn) + num(b.importacion);

/** Ganancia: venta − costo total. Solo si tiene costo y venta. */
export function ganancia(b) {
  if (!num(b.costo_mxn) || !num(b.venta)) return null;
  return num(b.venta) - costoTotal(b);
}

/** % de ganancia sobre lo que costó la botella en pesos (Excel: N / J × 100). */
export function margen(b) {
  const g = ganancia(b);
  if (g === null || !num(b.costo_mxn)) return null;
  return (g / num(b.costo_mxn)) * 100;
}

/** Mes en que cuenta la venta: su fecha de venta (o la de la orden si no tiene). */
export const fechaVentaDe = (b, orden) => b.fecha_venta || orden?.fecha || null;

/** Sin cliente = en stock (en el Excel salía en rojo). */
export const enStock = (b) => !String(b.cliente || "").trim();

// ---------- Paqueterías y links de rastreo ----------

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

// ---------- Entrega estimada ----------

const diaLocal = (d = new Date()) => {
  const x = new Date(d);
  x.setMinutes(x.getMinutes() - x.getTimezoneOffset());
  return x.toISOString().slice(0, 10);
};
const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

/**
 * Aviso de llegada de la orden: null si no tiene fecha o ya llegó todo.
 * { texto, tono: "atrasado" | "hoy" | "pronto" | "normal", dias }
 */
export function avisoEntrega(orden, hoy = diaLocal()) {
  if (!orden.entrega_estimada) return null;
  if (orden.botellas?.length && orden.botellas.every((b) => b.en_mexico || b.finalizada)) return null;
  const dias = Math.round(
    (new Date(`${orden.entrega_estimada}T12:00:00`) - new Date(`${hoy}T12:00:00`)) / 86400000,
  );
  const f = new Date(`${orden.entrega_estimada}T12:00:00`);
  const fecha = `${DIAS[f.getDay()]} ${f.getDate()} ${f.toLocaleDateString("es-MX", { month: "short" }).replace(".", "")}`;
  if (dias < 0) return { dias, tono: "atrasado", texto: `Atrasado ${-dias} día${dias === -1 ? "" : "s"} (era ${fecha})` };
  if (dias === 0) return { dias, tono: "hoy", texto: "Llega hoy" };
  if (dias === 1) return { dias, tono: "pronto", texto: "Llega mañana" };
  return { dias, tono: dias <= 7 ? "pronto" : "normal", texto: `Llega ${fecha}` };
}

// ---------- Tipo de cambio del día de la compra ----------

/**
 * Pesos por dólar del día `fecha` (YYYY-MM-DD). Se usa SOLO para llenar el
 * campo al crear la orden; después queda fijo en la orden y no se actualiza.
 * Fuente: Banco Central Europeo (frankfurter) y, si falla, currency-api.
 */
export async function tipoCambioDelDia(fecha) {
  const dia = fecha || new Date().toISOString().slice(0, 10);
  const fuentes = [
    async () => {
      const r = await fetch(`https://api.frankfurter.dev/v1/${dia}?base=USD&symbols=MXN`);
      const j = await r.json();
      return j?.rates?.MXN;
    },
    async () => {
      const r = await fetch(`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${dia}/v1/currencies/usd.json`);
      const j = await r.json();
      return j?.usd?.mxn;
    },
  ];
  for (const f of fuentes) {
    try {
      const v = Number(await f());
      if (v > 5 && v < 50) return Math.round(v * 100) / 100;
    } catch {
      // siguiente fuente
    }
  }
  return null;
}

// ---------- Base de datos ----------

const COLS_BOTELLA =
  "id, orden_id, perfume, cliente, costo_usd, costo_mxn, importacion, venta, abierto, en_mexico, notas, posicion, fecha_venta, finalizada";

/** Todas las órdenes con sus botellas, de la más nueva a la más vieja. */
export async function getLibro() {
  const ordenes = [];
  const botellas = [];
  // Supabase entrega máximo 1000 filas por consulta: se pide por partes.
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await supabase
      .from("libro_ordenes")
      .select("*")
      .order("fecha", { ascending: false, nullsFirst: false })
      .order("id", { ascending: false })
      .range(desde, desde + 999);
    if (error) throw error;
    ordenes.push(...data);
    if (data.length < 1000) break;
  }
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await supabase
      .from("libro_botellas")
      .select(COLS_BOTELLA)
      .order("id", { ascending: true })
      .range(desde, desde + 999);
    if (error) throw error;
    botellas.push(...data);
    if (data.length < 1000) break;
  }
  const porOrden = new Map(ordenes.map((o) => [o.id, { ...o, botellas: [] }]));
  for (const b of botellas) porOrden.get(b.orden_id)?.botellas.push(b);
  for (const o of porOrden.values()) o.botellas.sort((a, b) => a.posicion - b.posicion || a.id - b.id);
  return [...porOrden.values()];
}

const limpiarNum = (v) => (v === "" || v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v));

const filaOrden = (o) => ({
  proveedor: String(o.proveedor || "").trim(),
  orden: String(o.orden || "").trim(),
  fecha: o.fecha || null,
  tipo_cambio: limpiarNum(o.tipo_cambio),
  guias: listaGuias(o.guias).join("\n"),
  paqueteria: o.paqueteria || null,
  notas: String(o.notas || ""),
  entrega_estimada: o.entrega_estimada || null,
});

const filaBotella = (b, ordenId, posicion) => ({
  orden_id: ordenId,
  perfume: String(b.perfume || "").trim(),
  cliente: String(b.cliente || "").trim(),
  costo_usd: limpiarNum(b.costo_usd),
  costo_mxn: limpiarNum(b.costo_mxn),
  importacion: limpiarNum(b.importacion),
  venta: limpiarNum(b.venta),
  abierto: !!b.abierto,
  en_mexico: !!b.en_mexico,
  notas: String(b.notas || ""),
  posicion,
  finalizada: !!b.finalizada,
  // Fecha en que se vendió (se puso cliente). Vacía = la pone Supabase con la
  // fecha de hoy; sin cliente se borra.
  fecha_venta: String(b.cliente || "").trim() ? b.fecha_venta || null : null,
});

/**
 * Guarda una orden completa (nueva o editada) con sus botellas.
 * Las botellas que se quitaron en el formulario se borran.
 */
export async function guardarOrden(orden) {
  let id = orden.id;
  if (id) {
    const { error } = await supabase.from("libro_ordenes").update(filaOrden(orden)).eq("id", id);
    if (error) throw error;
  } else {
    const { data, error } = await supabase.from("libro_ordenes").insert(filaOrden(orden)).select("id").single();
    if (error) throw error;
    id = data.id;
  }

  const botellas = (orden.botellas || []).filter((b) => String(b.perfume || "").trim());
  const conservar = botellas.filter((b) => b.id).map((b) => b.id);
  let borrar = supabase.from("libro_botellas").delete().eq("orden_id", id);
  if (conservar.length) borrar = borrar.not("id", "in", `(${conservar.join(",")})`);
  const { error: errBorrar } = await borrar;
  if (errBorrar) throw errBorrar;

  for (const [i, b] of botellas.entries()) {
    const fila = filaBotella(b, id, i);
    const { error } = b.id
      ? await supabase.from("libro_botellas").update(fila).eq("id", b.id)
      : await supabase.from("libro_botellas").insert(fila);
    if (error) throw error;
  }
  return id;
}

export async function borrarOrden(id) {
  const { error } = await supabase.from("libro_ordenes").delete().eq("id", id);
  if (error) throw error;
}

/** Cambia un solo campo de una botella (los botones Abierto / En México). */
export async function actualizarBotella(id, cambios) {
  const { error } = await supabase.from("libro_botellas").update(cambios).eq("id", id);
  if (error) throw error;
}

/**
 * Reemplaza todo el libro con lo leído del Excel, en una sola operación.
 * Conserva las guías, paquetería y notas que ya se capturaron en la página
 * (se reconocen por proveedor + número de orden + fecha).
 */
export async function importarLibro(ordenes) {
  const { data, error } = await supabase.rpc("libro_importar", { p_ordenes: ordenes });
  if (error) throw error;
  return data;
}
