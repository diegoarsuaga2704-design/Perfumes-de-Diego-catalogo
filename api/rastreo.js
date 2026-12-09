/* global process, Buffer */
/**
 * api/rastreo.js — consulta la paquetería y guarda en la orden la fecha
 * estimada de entrega y el último estado del paquete.
 *
 * POST { orden_id }  (con la sesión de admin en Authorization)
 *
 * Por ahora: UPS (Track API, especificación oficial:
 * github.com/UPS-API/api-documentation, Tracking.yaml y OAuthClientCredentials.yaml).
 * Claves en Vercel → Environment Variables:
 *   UPS_CLIENT_ID, UPS_CLIENT_SECRET
 * Las demás paqueterías se ignoran (la fecha se captura a mano).
 */
import { createClient } from "@supabase/supabase-js";
import { detectarPaqueteria, listaGuias } from "../src/functions/paqueterias.js";

const UPS_BASE = "https://onlinetools.ups.com";

// Token de UPS reutilizado mientras la función siga "caliente".
let upsToken = null;
let upsVence = 0;

async function tokenUps() {
  if (upsToken && Date.now() < upsVence - 60_000) return upsToken;
  const id = process.env.UPS_CLIENT_ID;
  const secreto = process.env.UPS_CLIENT_SECRET;
  if (!id || !secreto) throw new Error("Faltan UPS_CLIENT_ID / UPS_CLIENT_SECRET en Vercel");
  const r = await fetch(`${UPS_BASE}/security/v1/oauth/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${Buffer.from(`${id}:${secreto}`).toString("base64")}`,
    },
    body: "grant_type=client_credentials",
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) {
    const msg = j?.response?.errors?.[0]?.message || `HTTP ${r.status}`;
    throw new Error(`UPS no dio acceso: ${msg}`);
  }
  upsToken = j.access_token;
  upsVence = Date.now() + (Number(j.expires_in) || 3600) * 1000;
  return upsToken;
}

// "20261212" → "2026-12-12"
const fechaUps = (d) => (/^\d{8}$/.test(String(d || "")) ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : null);

async function rastrearUps(guia) {
  const token = await tokenUps();
  const numero = guia.replace(/\s/g, "");
  const url = `${UPS_BASE}/api/track/v1/details/${encodeURIComponent(numero)}?locale=es_MX&returnSignature=false&returnMilestones=false&returnPOD=false`;
  const r = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      transId: `pdd${Date.now()}`.slice(0, 32),
      transactionSrc: "perfumesdediego",
    },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = j?.response?.errors?.[0]?.message || `HTTP ${r.status}`;
    return { guia, error: msg };
  }
  const envio = j?.trackResponse?.shipment?.[0];
  const aviso = envio?.warnings?.[0]?.message;
  const paquete = envio?.package?.[0];
  if (!paquete) return { guia, error: aviso || "UPS no regresó datos de esta guía" };

  const fechas = Array.isArray(paquete.deliveryDate) ? paquete.deliveryDate : [];
  const de = (tipo) => fechaUps(fechas.find((f) => f.type === tipo)?.date);
  const estado = paquete.currentStatus || {};
  const ultima = Array.isArray(paquete.activity) ? paquete.activity[0] : null;
  // Entregado: fecha DEL, estado tipo "D" o código de estado 011 (docs de UPS).
  const entregado =
    !!de("DEL") || estado.type === "D" || estado.statusCode === "011" || ultima?.status?.type === "D";
  return {
    guia,
    paqueteria: "UPS",
    entregado,
    // Entregado: la fecha real. Si no: reprogramada (RDD) o la programada (SDD).
    fecha: entregado ? de("DEL") || fechaUps(ultima?.date) : de("RDD") || de("SDD"),
    estado: estado.description || estado.simplifiedTextDescription || ultima?.status?.description || "",
  };
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Usa POST" });

  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return res.status(401).json({ error: "Sin sesión de admin" });
  // Cliente con la sesión del admin: las reglas de Supabase (RLS) deciden.
  const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false },
  });
  const { data: auth } = await supabase.auth.getUser(token);
  if (!auth?.user) return res.status(401).json({ error: "Sin sesión de admin" });

  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }
  const ordenId = Number(body?.orden_id);
  if (!ordenId) return res.status(400).json({ error: "Falta orden_id" });

  const { data: orden, error } = await supabase
    .from("libro_ordenes")
    .select("id, guias, paqueteria, entrega_estimada, entregas")
    .eq("id", ordenId)
    .maybeSingle();
  if (error || !orden) return res.status(404).json({ error: "Orden no encontrada" });

  const resultados = [];
  for (const g of listaGuias(orden.guias)) {
    if (/^https?:/i.test(g)) continue;
    const clave = orden.paqueteria || detectarPaqueteria(g);
    if (clave !== "UPS") continue;
    try {
      resultados.push(await rastrearUps(g));
    } catch (e) {
      resultados.push({ guia: g, error: e.message });
    }
  }

  const buenos = resultados.filter((r) => !r.error);
  if (!buenos.length) {
    return res.status(200).json({ ok: false, resultados, mensaje: resultados.length ? "" : "La orden no tiene guías de UPS" });
  }

  // Varias guías: la orden llega cuando llega la última.
  const pendientes = buenos.filter((r) => !r.entregado);
  const todasEntregadas = pendientes.length === 0;
  const fechas = (todasEntregadas ? buenos : pendientes).map((r) => r.fecha).filter(Boolean).sort();
  const fecha = fechas[fechas.length - 1] || null;
  const estado = todasEntregadas
    ? "Entregado"
    : pendientes.map((r) => r.estado).filter(Boolean)[0] || "En tránsito";

  // Fecha y estado de CADA guía (una orden puede llegar en varios paquetes).
  const ahora = new Date().toISOString();
  const entregas = { ...(orden.entregas || {}) };
  for (const r of buenos)
    entregas[r.guia] = {
      ...(entregas[r.guia] || {}),
      ...(r.fecha ? { fecha: r.fecha } : {}),
      estado: `UPS: ${r.entregado ? "Entregado" : r.estado || "En tránsito"}`,
      entregado: r.entregado,
      actualizado: ahora,
    };

  const cambios = {
    estado_rastreo: `UPS: ${estado}`,
    rastreo_entregado: todasEntregadas,
    rastreo_actualizado: ahora,
    entregas,
  };
  if (fecha) cambios.entrega_estimada = fecha;
  const { error: errGuardar } = await supabase.from("libro_ordenes").update(cambios).eq("id", ordenId);
  if (errGuardar) return res.status(500).json({ error: "No se pudo guardar", resultados });

  return res.status(200).json({ ok: true, resultados, ...cambios, entrega_estimada: fecha || orden.entrega_estimada });
}
