import supabase from "../services/supabase";

// Tandas: cada lugar paga una cantidad por semana durante N semanas (10).
// Tablas libro_tandas y libro_tanda_lugares (scripts/sql/libro-tandas.sql).

const diaLocal = (d = new Date()) => {
  const x = new Date(d);
  x.setMinutes(x.getMinutes() - x.getTimezoneOffset());
  return x.toISOString().slice(0, 10);
};
export const hoyISO = () => diaLocal();

/** Fecha (YYYY-MM-DD) de la semana i (0 = primera). */
export function fechaSemana(tanda, i) {
  if (!tanda.fecha_inicio) return null;
  const d = new Date(`${tanda.fecha_inicio}T12:00:00`);
  d.setDate(d.getDate() + 7 * i);
  return diaLocal(d);
}

/** Pagos del lugar con el largo de la tanda (true = pagada). */
export const pagosDe = (lugar, semanas = 10) =>
  Array.from({ length: semanas }, (_, i) => !!(lugar.pagos || [])[i]);

/** Semana en curso (0 = primera); -1 si no ha empezado; semanas si ya terminó. */
export function semanaActual(tanda, hoy = hoyISO()) {
  if (!tanda.fecha_inicio) return null;
  const dias = Math.floor((new Date(`${hoy}T12:00:00`) - new Date(`${tanda.fecha_inicio}T12:00:00`)) / 86400000);
  if (dias < 0) return -1;
  return Math.min(Math.floor(dias / 7), tanda.semanas || 10);
}

/** Números de un lugar: pagado, total, faltan (semanas), atrasadas. */
export function cuentasLugar(tanda, lugar, hoy = hoyISO()) {
  const semanas = tanda.semanas || 10;
  const pagos = pagosDe(lugar, semanas);
  const pago = Number(lugar.pago) || 0;
  const pagadas = pagos.filter(Boolean).length;
  const actual = semanaActual(tanda, hoy);
  // Atrasadas: semanas cuya fecha ya llegó y no están pagadas.
  const atrasadas = actual === null ? 0 : pagos.filter((p, i) => !p && i <= actual && i < semanas).length;
  return {
    pagadas,
    faltan: semanas - pagadas,
    pagado: pagadas * pago,
    total: semanas * pago,
    porCobrar: (semanas - pagadas) * pago,
    atrasadas,
  };
}

export const lugarOcupado = (l) => !!String(l.cliente || "").trim();

/** Resumen de una tanda. */
export function cuentasTanda(tanda, hoy = hoyISO()) {
  const ocupados = tanda.lugares.filter(lugarOcupado);
  const r = { lugares: tanda.lugares.length, ocupados: ocupados.length, pagado: 0, total: 0, atrasados: 0, porEntregar: 0 };
  for (const l of ocupados) {
    const c = cuentasLugar(tanda, l, hoy);
    r.pagado += c.pagado;
    r.total += c.total;
    if (c.atrasadas) r.atrasados++;
    if (!l.entregado) r.porEntregar++;
  }
  r.terminada = ocupados.length > 0 && ocupados.every((l) => l.entregado && cuentasLugar(tanda, l, hoy).faltan === 0);
  return r;
}

// ---------- Base de datos ----------

export async function getTandas() {
  const [{ data: tandas, error: e1 }, { data: lugares, error: e2 }] = await Promise.all([
    supabase.from("libro_tandas").select("*").order("fecha_inicio", { ascending: false, nullsFirst: false }).order("id", { ascending: false }),
    supabase.from("libro_tanda_lugares").select("*").order("posicion").order("id"),
  ]);
  if (e1) throw e1;
  if (e2) throw e2;
  const porTanda = new Map((tandas || []).map((t) => [t.id, { ...t, lugares: [] }]));
  for (const l of lugares || []) porTanda.get(l.tanda_id)?.lugares.push(l);
  // Más reciente primero (sin fecha al final).
  return [...porTanda.values()].sort(
    (a, b) =>
      (b.fecha_inicio || "").localeCompare(a.fecha_inicio || "") || (Number(b.numero) || 0) - (Number(a.numero) || 0),
  );
}

const num = (v) => (v === "" || v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v));

export async function guardarTanda(t) {
  const fila = {
    numero: num(t.numero),
    fecha_inicio: t.fecha_inicio || null,
    semanas: num(t.semanas) || 10,
    notas: t.notas || "",
  };
  if (t.id) {
    const { error } = await supabase.from("libro_tandas").update(fila).eq("id", t.id);
    if (error) throw error;
    return t.id;
  }
  const { data, error } = await supabase.from("libro_tandas").insert(fila).select("id").single();
  if (error) throw error;
  return data.id;
}

export async function borrarTanda(id) {
  const { error } = await supabase.from("libro_tandas").delete().eq("id", id);
  if (error) throw error;
}

export async function guardarLugar(l, semanas = 10) {
  const fila = {
    tanda_id: l.tanda_id,
    numero: num(l.numero),
    cliente: String(l.cliente || "").trim(),
    perfume: String(l.perfume || "").trim(),
    pago: num(l.pago),
    pagos: pagosDe(l, semanas),
    entregado: !!l.entregado,
    notas: l.notas || "",
    posicion: l.posicion ?? 0,
  };
  const q = l.id
    ? supabase.from("libro_tanda_lugares").update(fila).eq("id", l.id)
    : supabase.from("libro_tanda_lugares").insert(fila);
  const { data, error } = await q.select("*").single();
  if (error) throw error;
  return data;
}

/** Cambia solo algunos campos (pagos, entregado) de un lugar. */
export async function actualizarLugar(id, cambios) {
  const { error } = await supabase.from("libro_tanda_lugares").update(cambios).eq("id", id);
  if (error) throw error;
}

export async function borrarLugar(id) {
  const { error } = await supabase.from("libro_tanda_lugares").delete().eq("id", id);
  if (error) throw error;
}

// ---------- Excel (hoja "Tandas") ----------

const texto = (v) => (v === null || v === undefined ? "" : String(v).trim());
const numero = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/[$,\s]/g, ""));
  return Number.isFinite(n) ? n : null;
};

/**
 * Lee la hoja "Tandas" de tu Excel: bloques "TANDA n", encabezado
 * (Número, Cliente, Perfume, Precio, 1..10, Faltan, Entregado), renglón de
 * fechas (opcional) y un renglón por lugar. En las semanas: 1 = falta pagar,
 * 0 = pagado.
 */
export async function leerTandasExcel(archivo) {
  const { default: readXlsxFile } = await import("read-excel-file/browser");
  const hojas = await readXlsxFile(archivo);
  const hoja = hojas.find((h) => /tanda/i.test(h.sheet));
  if (!hoja) throw new Error('No encontré la hoja "Tandas" en el archivo.');

  const tandas = [];
  let actual = null;
  let col = null;
  for (const fila of hoja.data) {
    const a = texto(fila[0]);
    const m = a.match(/^tanda\s*(\d+)/i);
    if (m) {
      actual = { numero: Number(m[1]), fecha_inicio: null, semanas: 10, lugares: [] };
      tandas.push(actual);
      col = null;
      continue;
    }
    if (!actual) continue;
    if (/^n[uú]mero$/i.test(a) || fila.some((c) => /^cliente$/i.test(texto(c)))) {
      // Encabezado: ubica columnas por nombre.
      const h = fila.map(texto);
      const i1 = h.findIndex((x) => x === "1");
      col = {
        numero: h.findIndex((x) => /^n[uú]mero$/i.test(x)),
        cliente: h.findIndex((x) => /^cliente$/i.test(x)),
        perfume: h.findIndex((x) => /^perfume$/i.test(x)),
        precio: h.findIndex((x) => /^precio$/i.test(x)),
        semanas: i1,
        entregado: h.findIndex((x) => /^entregado$/i.test(x)),
      };
      let n = 0;
      while (i1 >= 0 && h[i1 + n] === String(n + 1)) n++;
      actual.semanas = n || 10;
      continue;
    }
    if (!col) continue;
    // Renglón de fechas (debajo del encabezado).
    if (!texto(fila[col.cliente]) && fila[col.semanas] instanceof Date && !actual.lugares.length) {
      actual.fecha_inicio = fila[col.semanas].toISOString().slice(0, 10);
      continue;
    }
    const cliente = texto(fila[col.cliente]);
    const n = numero(fila[col.numero]);
    const marcas = Array.from({ length: actual.semanas }, (_, i) => fila[col.semanas + i]);
    if (!cliente && n === null && marcas.every((x) => x === null || x === undefined)) continue;
    actual.lugares.push({
      numero: n,
      cliente,
      perfume: texto(fila[col.perfume]),
      pago: numero(fila[col.precio]),
      // En tu Excel 1 = falta, 0 = pagado.
      pagos: marcas.map((x) => numero(x) === 0),
      entregado: /^(yes|si|sí)$/i.test(texto(fila[col.entregado])),
    });
  }
  return tandas.filter((t) => t.lugares.length);
}

export async function importarTandas(tandas) {
  const { data, error } = await supabase.rpc("libro_importar_tandas", { p_tandas: tandas });
  if (error) throw error;
  return data;
}
