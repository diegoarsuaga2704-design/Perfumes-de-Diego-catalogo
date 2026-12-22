import supabase from "../services/supabase";

// Decants y parciales (antes la hoja "DecantsParciales" del Excel).
// Tabla libro_decants (SQL en scripts/sql/libro-decants.sql).

export async function getDecants() {
  const rows = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await supabase
      .from("libro_decants")
      .select("*")
      .order("fecha", { ascending: false, nullsFirst: false })
      .order("id", { ascending: false })
      .range(desde, desde + 999);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) break;
  }
  return rows;
}

const fila = (v) => ({
  fecha: v.fecha || null,
  cliente: String(v.cliente || "").trim(),
  monto: Number(v.monto) || 0,
  notas: String(v.notas || ""),
});

export async function guardarDecant(v) {
  const q = v.id
    ? supabase.from("libro_decants").update(fila(v)).eq("id", v.id)
    : supabase.from("libro_decants").insert(fila(v));
  const { data, error } = await q.select().single();
  if (error) throw error;
  return data;
}

export async function borrarDecant(id) {
  const { error } = await supabase.from("libro_decants").delete().eq("id", id);
  if (error) throw error;
}

/** Total por mes { "2026-11": monto }. */
export function decantsPorMes(ventas) {
  const m = new Map();
  for (const v of ventas || []) {
    if (!v.fecha) continue;
    const k = v.fecha.slice(0, 7);
    m.set(k, (m.get(k) || 0) + (Number(v.monto) || 0));
  }
  return m;
}

// ---------- Importar la hoja "DecantsParciales" del Excel ----------

const MESES_CORTOS = {
  en: 1, ene: 1, feb: 2, mar: 3, ab: 4, abr: 4, may: 5, jun: 6, jul: 7,
  ag: 8, ago: 8, sep: 9, sept: 9, oc: 10, oct: 10, ocy: 10, nov: 11, dic: 12,
};

const iso = (d) => d.toISOString().slice(0, 10);

/**
 * Lee la hoja: columnas Fecha, Cliente, Venta (sin envío). Fechas escritas a
 * mano ("16 ab", "17 ocy") se entienden con el año del renglón anterior.
 */
export async function leerDecantsExcel(archivo) {
  const { default: readXlsxFile } = await import("read-excel-file/browser");
  const hojas = await readXlsxFile(archivo);
  const hoja = hojas.find((h) => /decants?\s*parciales/i.test(h.sheet));
  if (!hoja) throw new Error('No encontré la hoja "DecantsParciales" en el archivo.');

  const ventas = [];
  let anio = new Date().getFullYear();
  let ultima = null;
  for (const f of hoja.data.slice(1)) {
    const [a, b, c] = f;
    const monto = typeof c === "number" ? c : Number(String(c ?? "").replace(/[$,\s]/g, ""));
    if (!monto) continue;
    let fecha = null;
    if (a instanceof Date) {
      fecha = iso(a);
      anio = a.getUTCFullYear();
    } else if (a) {
      const m = String(a).trim().toLowerCase().match(/^(\d{1,2})\s*([a-zñ]+)/);
      const mes = m && MESES_CORTOS[m[2].slice(0, 4)] ? MESES_CORTOS[m[2].slice(0, 4)] : m && MESES_CORTOS[m[2].slice(0, 3)];
      if (m && mes) fecha = `${anio}-${String(mes).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    }
    fecha = fecha || ultima;
    ultima = fecha;
    ventas.push({ fecha, cliente: String(b ?? "").trim() === "-" ? "" : String(b ?? "").trim(), monto });
  }
  return ventas;
}

export async function importarDecants(ventas) {
  const { data, error } = await supabase.rpc("libro_importar_decants", { p_ventas: ventas });
  if (error) throw error;
  return data;
}
