// Importar el libro desde tu Excel (hoja "Pedidos Botellas") y descargarlo
// como Excel. Las librerías se cargan solo al usar estos botones, para no
// hacer más pesada la tienda.
import { costoTotal, ganancia, margen, guiasDeOrden, guiasDeBotella, infoGuia, fechaVentaDe, enStock } from "./libroBotellas";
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
 * Filas (número de renglón de Excel, empezando en 1) que tienen relleno
 * VERDE en la columna del perfume. En tu Excel, verde = pagada y entregada.
 * Se lee directo del archivo, porque los colores no vienen con los datos.
 */
async function filasVerdes(archivo, nombreHoja) {
  const { unzipSync, strFromU8 } = await import("fflate");
  const zip = unzipSync(new Uint8Array(await archivo.arrayBuffer()));
  const xml = (ruta) => (zip[ruta] ? new DOMParser().parseFromString(strFromU8(zip[ruta]), "application/xml") : null);
  const porTag = (doc, tag) => [...doc.getElementsByTagNameNS("*", tag)];

  // Hoja → archivo dentro del .xlsx
  const libro = xml("xl/workbook.xml");
  const rels = xml("xl/_rels/workbook.xml.rels");
  if (!libro || !rels) return new Set();
  const hoja = porTag(libro, "sheet").find((h) => h.getAttribute("name") === nombreHoja);
  const rid = hoja?.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id") || hoja?.getAttribute("r:id");
  const destino = porTag(rels, "Relationship").find((r) => r.getAttribute("Id") === rid)?.getAttribute("Target");
  if (!destino) return new Set();
  const hojaXml = xml(destino.startsWith("/") ? destino.slice(1) : `xl/${destino}`);
  const estilos = xml("xl/styles.xml");
  if (!hojaXml || !estilos) return new Set();

  // Rellenos verdes: más verde que rojo y azul (D9EAD3, B6D7A8, C6EFCE, 00FF00…)
  const esVerde = (rgb) => {
    const h = String(rgb || "").slice(-6);
    if (!/^[0-9a-f]{6}$/i.test(h)) return false;
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    return g - Math.max(r, b) >= 12;
  };
  const fills = porTag(porTag(estilos, "fills")[0] || estilos, "fill").map((f) => {
    const pf = porTag(f, "patternFill")[0];
    const fg = pf && porTag(pf, "fgColor")[0];
    return pf?.getAttribute("patternType") === "solid" && esVerde(fg?.getAttribute("rgb"));
  });
  const xfs = porTag(porTag(estilos, "cellXfs")[0] || estilos, "xf").map((x) => fills[Number(x.getAttribute("fillId") || 0)]);

  const verdes = new Set();
  for (const c of porTag(hojaXml, "c")) {
    const ref = c.getAttribute("r") || "";
    if (!/^F\d+$/.test(ref)) continue; // columna del perfume
    if (xfs[Number(c.getAttribute("s") || 0)]) verdes.add(Number(ref.slice(1)));
  }
  return verdes;
}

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
  let verdes = new Set();
  try {
    verdes = await filasVerdes(archivo, hoja.sheet);
  } catch (e) {
    console.error("No se pudieron leer los colores del Excel:", e);
  }
  const grupos = new Map();
  let botellas = 0;
  let anioAnterior = null;
  let finalizadas = 0;
  for (const [i, fila] of hoja.data.entries()) {
    if (i === 0) continue; // encabezados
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
      // Verde en el Excel = pagada y entregada (renglón de Excel = índice + 1).
      finalizada: verdes.has(i + 1),
    });
    if (verdes.has(i + 1)) finalizadas++;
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

  return { ordenes, botellas, finalizadas };
}

const VERDE = "#D9EAD3";
const fechaCorta = (iso) => (iso ? new Date(`${iso}T12:00:00`) : null);

/** Descarga todo el libro como Excel (una fila por botella + resumen). */
export async function descargarExcel(ordenes) {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const negrita = (v) => ({ value: v, fontWeight: "bold" });
  const titulos = [
    "Proveedor", "Orden", "Fecha compra", "Fecha venta", "Finalizada", "Con guía", "En México", "Perfume", "Cliente",
    "USD", "Tipo de cambio", "MXN", "Importación", "Costo total", "Venta", "Ganancia", "%",
    "Paquetería", "Guías", "Rastreo", "Entrega estimada",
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
    const guiasOrden = guiasDeOrden(o);
    for (const b of o.botellas) {
      // Guía(s) del paquete en que va esta botella (puede ser distinta por botella).
      const deBotella = guiasDeBotella(o, b);
      const guias = guiasOrden.filter((g) => deBotella.includes(g.guia));
      const entrega = deBotella.length ? infoGuia(o, deBotella[deBotella.length - 1]).fecha : null;
      const fila = [
        o.proveedor || null,
        o.orden || null,
        fechaCorta(o.fecha) ? { value: fechaCorta(o.fecha), type: Date, format: "dd/mm/yyyy" } : null,
        !enStock(b) && fechaVentaDe(b, o)
          ? { value: fechaCorta(fechaVentaDe(b, o)), type: Date, format: "dd/mm/yyyy" }
          : null,
        b.finalizada ? "SÍ" : "NO",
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
        guias.map((g) => g.guia).join(", ") || (b.guia === "" ? "Aún no se envía" : null),
        linkRastreo(guias[0]),
        entrega ? { value: fechaCorta(entrega), type: Date, format: "dd/mm/yyyy" } : null,
      ];
      // Finalizadas en verde, como en tu Excel.
      filas.push(
        b.finalizada
          ? fila.map((c) =>
              c && typeof c === "object" && !(c instanceof Date)
                ? { ...c, backgroundColor: VERDE }
                : { value: c ?? undefined, backgroundColor: VERDE },
            )
          : fila,
      );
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
      { sheet: "Pedidos Botellas", data: filas, stickyRowsCount: 1, columns: [16, 14, 12, 12, 10, 8, 9, 28, 20, 9, 9, 10, 10, 11, 10, 10, 7, 12, 30, 26, 14].map((width) => ({ width })) },
      { sheet: "Resumen por mes", data: resumen, stickyRowsCount: 1, columns: [18, 10, 10, 12, 12, 12].map((width) => ({ width })) },
    ],
  ).toFile(`pedidos-botellas-${hoy}.xlsx`);
}
