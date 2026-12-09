// Importar el libro desde tu Excel (hoja "Pedidos Botellas") y descargarlo
// como Excel. Las librerías se cargan solo al usar estos botones, para no
// hacer más pesada la tienda.
import { costoTotal, ganancia, margen, guiasDeOrden, fechaVentaDe, enStock } from "./libroBotellas";
import { resumenPorMes } from "./libroResumen";

const texto = (v) => (v === null || v === undefined ? "" : String(v).trim());
const numero = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/[$,\s]/g, ""));
  return Number.isFinite(n) ? n : null;
};
const siNo = (v) => /^(yes|si|sí|s|y|true|1)$/i.test(texto(v));
const MESES_TEXTO = {
  ene: 1, jan: 1, feb: 2, mar: 3, abr: 4, apr: 4, may: 5, jun: 6, jul: 7,
  ago: 8, aug: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12, dec: 12,
};
/**
 * Fecha a YYYY-MM-DD. Acepta fechas de Excel y texto como "27 nov" o
 * "01 dec" (escrito sin año): en ese caso toma el año de la fila anterior.
 */
const fechaISO = (v, anioAnterior) => {
  if (!v) return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10);
  const m = texto(v)
    .toLowerCase()
    .match(/^(\d{1,2})[\s/-]*([a-zé]{3})[a-zé]*\.?(?:[\s/-]*(\d{4}))?$/);
  if (m && MESES_TEXTO[m[2]]) {
    const anio = Number(m[3]) || anioAnterior;
    if (!anio) return null;
    return `${anio}-${String(MESES_TEXTO[m[2]]).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  const d = new Date(v);
  return Number.isNaN(d.getTime()) || d.getFullYear() < 2020 ? null : d.toISOString().slice(0, 10);
};
const mediana = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

// Encabezados de tu Excel → campo. Se buscan por nombre, así no importa si
// mueves columnas de lugar.
const COLUMNAS = {
  proveedor: [/^supplier/i, /^proveedor/i],
  orden: [/^order/i, /^orden/i],
  fecha: [/^date/i, /^fecha/i],
  abierto: [/^opened/i, /^abierto/i],
  en_mexico: [/^delivered/i, /^en m[eé]xico/i],
  perfume: [/^perfume/i],
  cliente: [/^client/i, /^cliente/i],
  costo_usd: [/^buy dl/i, /^usd/i, /d[oó]lares/i],
  costo_mxn: [/^buy mxn/i, /^mxn/i, /^pesos/i],
  importacion: [/^importing/i, /^importaci/i],
  venta: [/^sell/i, /^venta/i],
};

/**
 * Lee el Excel y lo agrupa en órdenes (misma orden + proveedor + fecha).
 * Devuelve { ordenes, botellas, avisos }.
 */
export async function leerExcel(archivo) {
  const { default: readXlsxFile } = await import("read-excel-file/browser");
  const hojas = await readXlsxFile(archivo);
  const hoja =
    hojas.find((h) => /pedidos\s*botellas/i.test(h.sheet)) ||
    hojas.find((h) => (h.data[0] || []).some((c) => /^perfume$/i.test(texto(c))));
  if (!hoja) throw new Error('No encontré la hoja "Pedidos Botellas" en el archivo.');

  const encabezado = (hoja.data[0] || []).map(texto);
  const col = {};
  for (const [campo, patrones] of Object.entries(COLUMNAS)) {
    col[campo] = encabezado.findIndex((h) => patrones.some((p) => p.test(h)));
  }
  const faltan = ["perfume", "costo_mxn", "venta"].filter((c) => col[c] < 0);
  if (faltan.length) throw new Error(`No encontré las columnas: ${faltan.join(", ")}.`);

  const val = (fila, campo) => (col[campo] >= 0 ? fila[col[campo]] : null);
  const grupos = new Map();
  let botellas = 0;
  let anioAnterior = null;
  for (const fila of hoja.data.slice(1)) {
    const perfume = texto(val(fila, "perfume"));
    if (!perfume) continue;
    const proveedor = texto(val(fila, "proveedor"));
    const orden = texto(val(fila, "orden"));
    const fecha = fechaISO(val(fila, "fecha"), anioAnterior);
    if (fecha) anioAnterior = Number(fecha.slice(0, 4));
    const clave = `${proveedor.toLowerCase().replace(/\s+/g, "")}|${orden.toLowerCase()}|${fecha}`;
    if (!grupos.has(clave)) grupos.set(clave, { proveedor, orden, fecha, botellas: [] });
    grupos.get(clave).botellas.push({
      perfume,
      cliente: texto(val(fila, "cliente")),
      costo_usd: numero(val(fila, "costo_usd")),
      costo_mxn: numero(val(fila, "costo_mxn")),
      importacion: numero(val(fila, "importacion")),
      venta: numero(val(fila, "venta")),
      abierto: siNo(val(fila, "abierto")),
      en_mexico: siNo(val(fila, "en_mexico")),
    });
    botellas++;
  }

  const ordenes = [...grupos.values()].map((o) => {
    // Tipo de cambio de la orden: el que resulta de tus pesos ÷ dólares.
    const tasas = o.botellas
      .filter((b) => b.costo_usd > 0 && b.costo_mxn > 0)
      .map((b) => b.costo_mxn / b.costo_usd)
      .filter((t) => t > 5 && t < 50);
    const tc = mediana(tasas);
    return { ...o, tipo_cambio: tc ? Math.round(tc * 100) / 100 : null };
  });

  return { ordenes, botellas };
}

const fechaCorta = (iso) => (iso ? new Date(`${iso}T12:00:00`) : null);

/** Descarga todo el libro como Excel (una fila por botella + resumen). */
export async function descargarExcel(ordenes) {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const negrita = (v) => ({ value: v, fontWeight: "bold" });
  const titulos = [
    "Proveedor", "Orden", "Fecha compra", "Fecha venta", "Abierto", "En México", "Perfume", "Cliente",
    "USD", "Tipo de cambio", "MXN", "Importación", "Costo total", "Venta", "Ganancia", "%",
    "Paquetería", "Guías", "Rastreo",
  ].map(negrita);
  // Link de rastreo clicable en Excel (la primera guía de la orden).
  const excelTexto = (t) => String(t).replace(/"/g, '""');
  const linkRastreo = (g) =>
    g
      ? {
          type: "Formula",
          value: `HYPERLINK("${excelTexto(g.url)}","${excelTexto(`${g.paqueteria.nombre} ${/^https?:/i.test(g.guia) ? "" : g.guia}`.trim())}")`,
          color: "#1155CC",
          textDecoration: { underline: true },
        }
      : null;

  const filas = [titulos];
  for (const o of ordenes) {
    const guias = guiasDeOrden(o);
    for (const b of o.botellas) {
      filas.push([
        o.proveedor || null,
        o.orden || null,
        fechaCorta(o.fecha) ? { value: fechaCorta(o.fecha), type: Date, format: "dd/mm/yyyy" } : null,
        !enStock(b) && fechaVentaDe(b, o)
          ? { value: fechaCorta(fechaVentaDe(b, o)), type: Date, format: "dd/mm/yyyy" }
          : null,
        b.abierto ? "YES" : "NO",
        b.en_mexico ? "YES" : "NO",
        b.perfume || null,
        b.cliente || null,
        b.costo_usd ?? null,
        o.tipo_cambio ?? null,
        b.costo_mxn ?? null,
        b.importacion ?? null,
        b.costo_mxn ? costoTotal(b) : null,
        b.venta ?? null,
        ganancia(b),
        margen(b) === null ? null : Math.round(margen(b) * 10) / 10,
        [...new Set(guias.map((g) => g.paqueteria.nombre))].join(", ") || null,
        guias.map((g) => g.guia).join(", ") || null,
        linkRastreo(guias[0]),
      ]);
    }
  }

  const meses = resumenPorMes(ordenes);
  const resumen = [
    ["Mes", "Compradas", "Vendidas", "Costo de lo vendido", "Venta", "Ganancia"].map(negrita),
    ...meses.map((m) => [m.etiqueta, m.botellas, m.vendidas, m.costo, m.venta, m.ganancia]),
  ];

  const hoy = new Date().toISOString().slice(0, 10);
  await writeXlsxFile(
    [
      { sheet: "Pedidos Botellas", data: filas, stickyRowsCount: 1, columns: [16, 14, 12, 12, 8, 9, 28, 20, 9, 9, 10, 10, 11, 10, 10, 7, 12, 30, 26].map((width) => ({ width })) },
      { sheet: "Resumen por mes", data: resumen, stickyRowsCount: 1, columns: [18, 10, 10, 12, 12, 12].map((width) => ({ width })) },
    ],
  ).toFile(`pedidos-botellas-${hoy}.xlsx`);
}
