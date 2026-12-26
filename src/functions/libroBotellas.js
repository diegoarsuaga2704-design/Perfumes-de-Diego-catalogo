import supabase from "../services/supabase";
import { listaGuias, detectarPaqueteria } from "./paqueterias";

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

// Clientes que eres tú (contactos con es_propio). Lo que compras para ti no
// deja ganancia: se cuenta como vendido al costo. "Diego" por defecto, hasta
// que cargan los contactos.
const clave = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
let propios = new Set(["diego"]);
/** Nombres de los contactos es_propio (se llama al cargar los contactos). */
export function setClientesPropios(nombres) {
  const lista = (nombres || []).map(clave).filter(Boolean);
  propios = new Set(lista.length ? lista : ["diego"]);
}
/** ¿Esta botella es para ti (Diego)? */
export const esPropia = (b) => propios.has(clave(b.cliente));

/** Venta de una botella tuya: costo en pesos + importación (texto para el campo). */
export const ventaPropia = (b) => {
  const v = Math.round(costoTotal(b) * 100) / 100;
  return v ? String(v) : "";
};

/** Venta que cuenta: la tuya es al costo (ganancia 0). */
export const ventaEfectiva = (b) => (esPropia(b) ? costoTotal(b) : num(b.venta));

/** Ganancia: venta − costo total. Solo si tiene costo y venta. Tuya = 0. */
export function ganancia(b) {
  if (esPropia(b)) return num(b.costo_mxn) ? 0 : null;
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
// (en paqueterias.js, sin imports, para usarlo también en /api/rastreo)
export { PAQUETERIAS, detectarPaqueteria, listaGuias, guiasDeOrden } from "./paqueterias";
// ---------- Entrega estimada ----------

const diaLocal = (d = new Date()) => {
  const x = new Date(d);
  x.setMinutes(x.getMinutes() - x.getTimezoneOffset());
  return x.toISOString().slice(0, 10);
};
const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

const fechaCortaDia = (iso) => {
  const f = new Date(`${iso}T12:00:00`);
  return `${DIAS[f.getDay()]} ${f.getDate()} ${f.toLocaleDateString("es-MX", { month: "short" }).replace(".", "")}`;
};

/**
 * Datos guardados de una guía: { fecha, estado, entregado, actualizado }.
 * Órdenes capturadas antes de que hubiera fecha por guía: usa la de la orden.
 */
export function infoGuia(orden, guia) {
  const e = guia ? orden.entregas?.[guia] : null;
  if (e) return e;
  const hayPorGuia = orden.entregas && Object.keys(orden.entregas).length > 0;
  if (!hayPorGuia && (orden.entrega_estimada || orden.estado_rastreo))
    return {
      fecha: orden.entrega_estimada,
      estado: orden.estado_rastreo,
      entregado: orden.rastreo_entregado,
      actualizado: orden.rastreo_actualizado,
    };
  return {};
}

/**
 * Las botellas de la orden agrupadas por paquete (guía):
 *   { guias: ["1Z…"], botellas, pendiente }  · pendiente = "aún no se envía"
 * Botella con guia null = va en la(s) guía(s) de la orden (si la orden tiene
 * varias y no se le asignó una, sale en un grupo con todas las guías sin
 * botellas propias).
 */
export function gruposPorGuia(orden) {
  const guias = listaGuias(orden.guias);
  const porGuia = new Map(guias.map((g) => [g, []]));
  const sinAsignar = [];
  const pendientes = [];
  for (const b of orden.botellas || []) {
    if (b.guia === "") pendientes.push(b);
    else if (b.guia && porGuia.has(b.guia)) porGuia.get(b.guia).push(b);
    else if (guias.length === 1) porGuia.get(guias[0]).push(b);
    else sinAsignar.push(b);
  }
  const grupos = [];
  const guiasSinBotellas = guias.filter((g) => !porGuia.get(g).length);
  for (const g of guias) if (porGuia.get(g).length) grupos.push({ guias: [g], botellas: porGuia.get(g) });
  if (sinAsignar.length || (guiasSinBotellas.length && !grupos.length))
    grupos.push({ guias: guiasSinBotellas.length ? guiasSinBotellas : [], botellas: sinAsignar });
  else for (const g of guiasSinBotellas) grupos.push({ guias: [g], botellas: [] });
  if (pendientes.length) grupos.push({ guias: [], botellas: pendientes, pendiente: true });
  return grupos;
}

/** La(s) guía(s) en las que va una botella ([] = aún no se envía / sin guía). */
export function guiasDeBotella(orden, b) {
  const guias = listaGuias(orden.guias);
  if (b.guia === "") return [];
  if (b.guia && guias.includes(b.guia)) return [b.guia];
  return guias;
}

/**
 * Aviso de llegada de un paquete: null si no tiene fecha o sus botellas ya
 * están en Texas, en México o finalizadas.
 * { texto, tono: "atrasado" | "hoy" | "pronto" | "normal" | "entregado", dias }
 */
export function avisoEntrega(info, botellas = [], hoy = diaLocal()) {
  if (!info?.fecha) return null;
  // Ya llegó a Texas, a México o se entregó: el aviso de llegada ya no aplica.
  if (botellas.length && botellas.every((b) => b.en_texas || b.en_mexico || b.finalizada)) return null;
  if (info.entregado) return { dias: 0, tono: "entregado", texto: `Entregado ${fechaCortaDia(info.fecha)}` };
  const dias = Math.round((new Date(`${info.fecha}T12:00:00`) - new Date(`${hoy}T12:00:00`)) / 86400000);
  const fecha = fechaCortaDia(info.fecha);
  if (dias < 0) return { dias, tono: "atrasado", texto: `Atrasado ${-dias} día${dias === -1 ? "" : "s"} (era ${fecha})` };
  if (dias === 0) return { dias, tono: "hoy", texto: "Llega hoy" };
  if (dias === 1) return { dias, tono: "pronto", texto: "Llega mañana" };
  return { dias, tono: dias <= 7 ? "pronto" : "normal", texto: `Llega ${fecha}` };
}

/**
 * Guías por rastrear: de órdenes ya compradas, que no se han marcado "Ya llegó"
 * y cuyas botellas aún no están En Texas, En México ni finalizadas.
 */
export function guiasPorRastrear(orden) {
  if (orden.por_comprar) return [];
  const faltan = (b) => !b.en_texas && !b.en_mexico && !b.finalizada;
  const out = [];
  for (const g of gruposPorGuia(orden)) {
    if (g.pendiente || !g.guias.length) continue;
    if (!(g.botellas.length ? g.botellas : orden.botellas).some(faltan)) continue;
    for (const guia of g.guias) if (!infoGuia(orden, guia).entregado) out.push(guia);
  }
  return out;
}

/** Avisos de todos los paquetes de la orden (para filtros). */
export function avisosOrden(orden) {
  return gruposPorGuia(orden)
    .filter((g) => !g.pendiente && g.guias.length)
    .map((g) => avisoEntrega(infoGuia(orden, g.guias[g.guias.length - 1]), g.botellas.length ? g.botellas : orden.botellas))
    .filter(Boolean);
}

// ---------- Rastreo automático (UPS) ----------

/** ¿La orden tiene guías que se pueden consultar solas? (por ahora UPS) */
export const tieneRastreoAuto = (orden) =>
  listaGuias(orden.guias).some((g) => !/^https?:/i.test(g) && (orden.paqueteria || detectarPaqueteria(g)) === "UPS");

/** Pide a /api/rastreo que consulte la paquetería y guarde la fecha estimada. */
export async function actualizarRastreo(ordenId) {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  const r = await fetch("/api/rastreo", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ orden_id: ordenId }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
  return j;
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

// "*": así la página sigue funcionando aunque todavía no se corra el SQL de
// una columna nueva (como en_texas).
const COLS_BOTELLA = "*";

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
  ...entregasDeOrden(o),
  por_comprar: !!o.por_comprar,
});

/**
 * Fechas por guía (solo de guías que siguen en la orden) y, para filtros y
 * compatibilidad, la fecha general = la última de los paquetes no entregados.
 */
function entregasDeOrden(o) {
  const guias = listaGuias(o.guias);
  const entregas = {};
  for (const g of guias) {
    const e = o.entregas?.[g];
    if (e && (e.fecha || e.estado || e.entregado)) entregas[g] = e;
  }
  const pendientes = Object.values(entregas).filter((e) => !e.entregado && e.fecha).map((e) => e.fecha).sort();
  const todas = Object.values(entregas).filter((e) => e.fecha).map((e) => e.fecha).sort();
  return {
    entregas,
    entrega_estimada: pendientes[pendientes.length - 1] || todas[todas.length - 1] || null,
  };
}

const filaBotella = (b, ordenId, posicion) => ({
  orden_id: ordenId,
  perfume: String(b.perfume || "").trim(),
  cliente: String(b.cliente || "").trim(),
  costo_usd: limpiarNum(b.costo_usd),
  costo_mxn: limpiarNum(b.costo_mxn),
  importacion: limpiarNum(b.importacion),
  // Tuya (Diego): la venta es exactamente lo que costó con importación.
  venta: esPropia(b) ? Math.round(costoTotal(b) * 100) / 100 || null : limpiarNum(b.venta),
  abierto: !!b.abierto,
  en_mexico: !!b.en_mexico,
  // En la bodega de Laredo. Solo se manda si la columna ya existe.
  ...(b.en_texas === undefined ? {} : { en_texas: !!b.en_texas }),
  // Tamaño en ml (columna de libro-stock.sql): solo si la botella lo trae.
  ...(b.ml === undefined ? {} : { ml: b.ml === null || b.ml === "" ? null : Number(b.ml) || null }),
  notas: String(b.notas || ""),
  posicion,
  finalizada: !!b.finalizada,
  // null = la(s) guía(s) de la orden · "" = aún no se envía · texto = esa guía
  guia: b.guia === undefined ? null : b.guia,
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

  // "Con guía" (la columna Opened Label del Excel) = ya te compartieron la
  // guía y la estás vigilando. Se marca sola en las botellas que van en una
  // guía; "aún no se envía" la quita.
  const guias = listaGuias(orden.guias);
  for (const [i, b] of botellas.entries()) {
    // Guía que ya no está en la orden → vuelve a "la de la orden".
    const guia = b.guia && !guias.includes(b.guia) ? null : b.guia ?? null;
    // En México o en Texas = ya tuvo guía, siempre "Con guía".
    const abierto = b.en_mexico || b.en_texas ? true : guia === "" ? false : guias.length ? true : !!b.abierto;
    const fila = filaBotella({ ...b, guia, abierto }, id, i);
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

/** Cambia un solo campo de una botella (los botones Con guía / En México). */
export async function actualizarBotella(id, cambios) {
  const { error } = await supabase.from("libro_botellas").update(cambios).eq("id", id);
  if (error) throw error;
}

/** Mismo cambio a varias botellas a la vez ("Cambiar toda la orden"). */
export async function actualizarBotellas(ids, cambios) {
  if (!ids.length) return;
  const { error } = await supabase.from("libro_botellas").update(cambios).in("id", ids);
  if (error) throw error;
}

/**
 * Guarda una sola botella (el detalle que se abre al tocar el perfume).
 * Devuelve la fila como quedó guardada.
 */
export async function guardarBotella(b, orden) {
  const guias = listaGuias(orden.guias);
  const guia = b.guia && !guias.includes(b.guia) ? null : b.guia ?? null;
  const { orden_id, posicion, ...fila } = filaBotella({ ...b, guia }, b.orden_id, b.posicion);
  void orden_id;
  void posicion;
  if (fila.en_mexico || fila.en_texas) fila.abierto = true;
  else if (guia === "") fila.abierto = false;
  const { data, error } = await supabase
    .from("libro_botellas")
    .update(fila)
    .eq("id", b.id)
    .select(COLS_BOTELLA)
    .single();
  if (error) throw error;
  return data;
}

/** Quita una botella de su orden. */
export async function borrarBotella(id) {
  const { error } = await supabase.from("libro_botellas").delete().eq("id", id);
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

// ---------- Cajas (paquetes con perfumes de varias órdenes) ----------

/** Todas las cajas, de la más nueva a la más vieja. */
export async function getCajas() {
  const { data, error } = await supabase
    .from("libro_cajas")
    .select("*")
    .order("fecha", { ascending: false, nullsFirst: false })
    .order("id", { ascending: false });
  if (error) throw error;
  return data || [];
}

/**
 * Guarda una caja con sus botellas: reparte el costo parejo entre ellas y las
 * marca En México / Con guía (todo en Supabase, en una sola operación).
 */
export async function guardarCaja({ id, fecha, costo, notas, botellas }) {
  const { data, error } = await supabase.rpc("libro_guardar_caja", {
    p_id: id || null,
    p_fecha: fecha || null,
    p_costo: Number(costo) || 0,
    p_notas: notas || "",
    p_botellas: botellas,
  });
  if (error) throw error;
  return data;
}

export async function borrarCaja(id) {
  const { error } = await supabase.rpc("libro_borrar_caja", { p_id: id });
  if (error) throw error;
}

// ---------- Proveedores y clientes (nombre oficial + variantes) ----------

/** Misma clave que libro_clave() en Supabase: sin mayúsculas, acentos, espacios ni "s" final. */
export const claveNombre = (t) =>
  String(t || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]/g, "")
    .replace(/s$/, "");

export async function getContactos() {
  const { data, error } = await supabase.from("libro_contactos").select("*").order("nombre");
  if (error) throw error;
  return data || [];
}

/** Junta varios proveedores/clientes en uno; corrige el nombre en todo el libro. */
export async function unirContactos(destinoId, origenIds) {
  const { error } = await supabase.rpc("libro_unir_contactos", { p_destino: destinoId, p_origenes: origenIds });
  if (error) throw error;
}

export async function renombrarContacto(id, nombre) {
  const { error } = await supabase.rpc("libro_renombrar_contacto", { p_id: id, p_nombre: nombre });
  if (error) throw error;
}

export async function guardarNotasContacto(id, notas) {
  const { error } = await supabase.from("libro_contactos").update({ notas }).eq("id", id);
  if (error) throw error;
}

/** Separa una variante que se unió por error: pasa a ser su propio proveedor/cliente. */
export async function separarVariante(id, variante, nombre) {
  const { error } = await supabase.rpc("libro_separar_variante", { p_id: id, p_variante: variante, p_nombre: nombre });
  if (error) throw error;
}

/**
 * "Ya lo compré": la orden deja de ser "por comprar". Fecha de compra = hoy y
 * tipo de cambio de hoy (fijo); los pesos de cada botella se recalculan con
 * ese tipo de cambio si tienen precio en dólares.
 */
export async function marcarComprada(orden, { numero, proveedor, fecha, tipoCambio }) {
  const tc = Number(tipoCambio) || null;
  return guardarOrden({
    ...orden,
    orden: numero,
    proveedor: proveedor || orden.proveedor,
    fecha,
    tipo_cambio: tc ?? orden.tipo_cambio,
    por_comprar: false,
    botellas: orden.botellas.map((b) => ({
      ...b,
      costo_mxn: tc && Number(b.costo_usd) ? Math.round(Number(b.costo_usd) * tc * 100) / 100 : b.costo_mxn,
    })),
  });
}

// ---------- Stock del catálogo (libro_stock_ligas, scripts/sql/libro-stock.sql) ----------

/** Botellas del catálogo (parfums con stock = true) para ligar. */
export async function getCatalogoBotellas() {
  const { data, error } = await supabase
    .from("parfums")
    .select('id, nombre, casa, concentracion, "mlBotella", disponible, "botellasDisponibles", stock')
    .eq("stock", true)
    .order("nombre", { ascending: true });
  if (error) throw error;
  return data || [];
}

/** Ligas perfume de Pedidos ↔ producto del catálogo. null si falta el SQL. */
export async function getLigasStock() {
  const { data, error } = await supabase.from("libro_stock_ligas").select("*");
  if (error) return null;
  return data || [];
}

export async function crearLigas(ligas) {
  if (!ligas.length) return [];
  const { data, error } = await supabase.from("libro_stock_ligas").insert(ligas).select();
  if (error) throw error;
  return data;
}

export async function borrarLiga(id) {
  const { error } = await supabase.from("libro_stock_ligas").delete().eq("id", id);
  if (error) throw error;
}
