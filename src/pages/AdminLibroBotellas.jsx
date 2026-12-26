import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import AdminTandas from "./AdminTandas";
import LibroDecants from "./LibroDecants";
import { getDecants, decantsPorMes } from "../functions/libroDecants";
import {
  ArrowLeft,
  Plus,
  Search,
  ExternalLink,
  X,
  Trash2,
  Download,
  Truck,
  RefreshCw,
  Package,
  Copy,
  ChevronRight,
  User,
  Undo2,
} from "lucide-react";
import { formatPrecio } from "../functions/formatPrecio";
import { normalizarTexto } from "../functions/normalizarTexto";
import {
  getLibro,
  guardarOrden,
  borrarOrden,
  actualizarBotella,
  actualizarBotellas,
  guardarBotella,
  getCajas,
  guardarCaja,
  borrarCaja,
  getContactos,
  setClientesPropios,
  ventaEfectiva,
  esPropia,
  ventaPropia,
  unirContactos,
  renombrarContacto,
  guardarNotasContacto,
  separarVariante,
  marcarComprada,
  claveNombre,
  getCatalogoBotellas,
  getLigasStock,
  crearLigas,
  borrarLiga,
  borrarBotella,
  costoTotal,
  ganancia,
  margen,
  enStock,
  guiasDeOrden,
  guiasDeBotella,
  listaGuias,
  detectarPaqueteria,
  tipoCambioDelDia,
  avisoEntrega,
  avisosOrden,
  infoGuia,
  gruposPorGuia,
  guiasPorRastrear,
  tieneRastreoAuto,
  actualizarRastreo,
  PAQUETERIAS,
} from "../functions/libroBotellas";
import { resumenPorMes, resumenComoExcel, resumenStock } from "../functions/libroResumen";

// Libro de pedidos de botellas: lo que antes era la hoja "Pedidos Botellas"
// del Excel. En celular, cada orden es una tarjeta; los cálculos (pesos,
// costo total, ganancia, %) se hacen solos.

const $ = (n) => `$${formatPrecio(Math.round(Number(n) || 0))}`;
const hoyISO = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};
const fechaTexto = (iso) =>
  iso
    ? new Date(`${iso}T12:00:00`).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" })
    : "Sin fecha";
const formatPrecioDec = (n) => `$${formatPrecio(Number(n) || 0, Number(n) % 1 ? 2 : 0)}`;
const fechaCorta = (iso) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "2-digit" });
const aNumero = (v) => {
  if (v === "" || v === null || v === undefined) return null;
  const n = Number(String(v).replace(/[$,\s]/g, ""));
  return Number.isFinite(n) ? n : null;
};
const POR_PAGINA = 25;

const FILTROS = [
  ["pendientes", "Pendientes"],
  ["por_comprar", "Por comprar"],
  ["todas", "Todas"],
  ["sin_llegar", "Sin llegar"],
  ["texas", "En Texas"],
  ["stock", "Libres"],
  ["por_entregar", "Por entregar"],
  ["hoy", "Llega hoy"],
  ["manana", "Llega mañana"],
  ["llega", "Llega esta semana"],
  ["por_rastrear", "Por rastrear"],
  ["sin_guia", "Sin guía"],
];

/**
 * Si buscas un perfume o cliente, solo se muestran esas botellas de cada
 * orden (no la orden completa). Si lo que coincide es la orden (proveedor,
 * número, guía, notas), se muestran todas. null = mostrar todas.
 */
function botellasQueCoinciden(o, q) {
  if (!q) return null;
  if (normalizarTexto([o.proveedor, o.orden, o.guias, o.notas].join(" ")).includes(q)) return null;
  const ids = o.botellas.filter((b) => normalizarTexto(`${b.perfume} ${b.cliente}`).includes(q)).map((b) => b.id);
  return ids.length ? new Set(ids) : null;
}

/** En la bodega de Laredo: ya tuvo guía, así que también queda "Con guía". */
const cambioTexas = (b) => (b.en_texas ? { en_texas: false } : { en_texas: true, abierto: true });
/** En Texas, todavía sin cruzar a México. */
const enTexas = (b) => !!b.en_texas && !b.en_mexico && !b.finalizada;

/** Orden alfabético de perfumes (sin importar mayúsculas ni acentos; vacíos al final). */
const compararPerfume = (a, b) => {
  const x = String(a.perfume || "").trim();
  const y = String(b.perfume || "").trim();
  if (!x || !y) return Number(!x) - Number(!y);
  return x.localeCompare(y, "es", { sensitivity: "base", numeric: true });
};

/**
 * Botellas del mismo perfume juntas, en orden alfabético (A-Z).
 * Solo cambia cómo se ven, no el orden guardado.
 */
function agruparIguales(botellas) {
  const grupos = new Map();
  for (const b of botellas) {
    const k = normalizarTexto(String(b.perfume || "").trim()) || `id-${b.id}`;
    if (!grupos.has(k)) grupos.set(k, { nombre: k, botellas: [] });
    grupos.get(k).botellas.push(b);
  }
  return [...grupos.values()].sort((a, b) => compararPerfume(a.botellas[0], b.botellas[0]));
}

/** Vendida y ya en México, pero falta entregar (no finalizada). */
const porEntregar = (b) => !enStock(b) && b.en_mexico && !b.finalizada;

/**
 * Botellas a mostrar de la orden según la búsqueda y el filtro.
 * "Por entregar", "En stock" y "En Texas" muestran solo esas botellas. null = todas.
 */
function botellasVisibles(o, busqueda, filtro) {
  let solo = botellasQueCoinciden(o, normalizarTexto(busqueda.trim()));
  const condicion =
    filtro === "por_entregar" ? porEntregar : filtro === "stock" ? enStock : filtro === "texas" ? enTexas : null;
  if (condicion) {
    const ids = o.botellas.filter((b) => condicion(b) && (!solo || solo.has(b.id))).map((b) => b.id);
    solo = new Set(ids);
  }
  return solo;
}

function textoBusqueda(o) {
  return normalizarTexto(
    [o.proveedor, o.orden, o.guias, o.notas, ...o.botellas.flatMap((b) => [b.perfume, b.cliente])].join(" "),
  );
}

export default function AdminLibroBotellas() {
  const navigate = useNavigate();
  const [libro, setLibro] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  // ?tab=tandas abre directo esa pestaña (a donde lleva /admin/tandas).
  const [params, setParams] = useSearchParams();
  const [tab, setTabEstado] = useState(() => params.get("tab") || "ordenes");
  const setTab = (k) => {
    setTabEstado(k);
    setParams(k === "ordenes" ? {} : { tab: k }, { replace: true });
  };
  const [busqueda, setBusqueda] = useState("");
  // Por defecto solo lo que falta: las finalizadas (pagadas y entregadas) ya no
  // necesitan nada.
  const [filtro, setFiltro] = useState("pendientes");
  const [limite, setLimite] = useState(POR_PAGINA);
  const [editando, setEditando] = useState(null);
  /* ------------------------------------------------------------------ */

// Totales de cada proveedor / cliente (por su nombre oficial y variantes).
function estadisticasContactos(tipo, contactos, libro) {
  const deTipo = contactos.filter((c) => c.tipo === tipo);
  const porClave = new Map();
  for (const c of deTipo) {
    porClave.set(c.clave || claveNombre(c.nombre), c.id);
    for (const a of c.alias || []) porClave.set(a, c.id);
  }
  const st = new Map(deTipo.map((c) => [c.id, { ordenes: 0, botellas: 0, vendidas: 0, comprado: 0, vendido: 0, ganancia: 0, porEntregar: 0, ultima: null }]));
  const max = (a, b) => (!a ? b : !b ? a : a > b ? a : b);
  for (const o of libro) {
    if (tipo === "proveedor") {
      if (o.por_comprar) continue;
      const x = st.get(porClave.get(claveNombre(o.proveedor)));
      if (!x) continue;
      x.ordenes++;
      x.botellas += o.botellas.length;
      x.comprado += o.botellas.reduce((t, b) => t + (Number(b.costo_mxn) ? costoTotal(b) : 0), 0);
      x.ultima = max(x.ultima, o.fecha);
    } else if (tipo === "perfume") {
      if (o.por_comprar) continue;
      for (const b of o.botellas) {
        const x = st.get(porClave.get(claveNombre(b.perfume)));
        if (!x) continue;
        x.botellas++;
        x.comprado += Number(b.costo_mxn) ? costoTotal(b) : 0;
        if (!enStock(b)) {
          x.vendidas++;
          x.vendido += ventaEfectiva(b);
          x.ganancia += ganancia(b) ?? 0;
        }
        x.ultima = max(x.ultima, o.fecha);
      }
    } else {
      for (const b of o.botellas) {
        if (enStock(b)) continue;
        const x = st.get(porClave.get(claveNombre(b.cliente)));
        if (!x) continue;
        x.botellas++;
        x.vendido += Number(b.venta) || 0;
        x.ganancia += ganancia(b) ?? 0;
        if (porEntregar(b)) x.porEntregar++;
        x.ultima = max(x.ultima, b.fecha_venta || o.fecha);
      }
    }
  }
  return st;
}

/** Textos de la lista según el tipo. */
const TEXTOS_TIPO = {
  proveedor: { plural: "proveedores", buscar: "Buscar proveedor…", mas: "Más compras" },
  cliente: { plural: "clientes", buscar: "Buscar cliente…", mas: "Más ventas" },
  perfume: { plural: "perfumes", buscar: "Buscar perfume…", mas: "Más vendidos" },
};

// Distancia de edición (para sugerir nombres casi iguales).
function distancia(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 99;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

const KEY_NO_SON = "libro_no_son_el_mismo";
const leerNoSon = () => {
  try {
    return new Set(JSON.parse(localStorage.getItem(KEY_NO_SON) || "[]"));
  } catch {
    return new Set();
  }
};

function ListaContactos({ tipo, contactos, libro, onAbrir, onUnir }) {
  const [busqueda, setBusqueda] = useState("");
  const [orden, setOrden] = useState("mas");
  const [noSon, setNoSon] = useState(leerNoSon);
  const [uniendo, setUniendo] = useState(null);
  const st = useMemo(() => estadisticasContactos(tipo, contactos, libro), [tipo, contactos, libro]);
  const deTipo = contactos.filter((c) => c.tipo === tipo);
  const proveedor = tipo === "proveedor";

  // "¿Son el mismo?": uno empieza como el otro, o difieren en 1 letra.
  const sugerencias = useMemo(() => {
    // Diego (tú, es_propio) nunca se sugiere para unir con nadie.
    const lista = contactos.filter((c) => c.tipo === tipo && !c.es_propio && (c.clave || "").length >= 3);
    const pares = [];
    for (let i = 0; i < lista.length; i++)
      for (let j = i + 1; j < lista.length; j++) {
        const a = lista[i];
        const b = lista[j];
        const ka = a.clave;
        const kb = b.clave;
        // Tester y normal son perfumes distintos: no se sugieren.
        if (ka.includes("tester") !== kb.includes("tester")) continue;
        // Perfumes: "Hacivat" y "Hacivat X", o "Torino 21" y "Torino 22", son
        // distintos. Solo se sugieren los que parecen error de dedo.
        const esPerfume = tipo === "perfume";
        if (esPerfume && ka.replace(/\D/g, "") !== kb.replace(/\D/g, "")) continue;
        const prefijo =
          !esPerfume && ((ka.length >= 4 && kb.startsWith(ka)) || (kb.length >= 4 && ka.startsWith(kb)));
        const casi =
          ka.length >= (esPerfume ? 6 : 5) &&
          kb.length >= (esPerfume ? 6 : 5) &&
          Math.abs(ka.length - kb.length) <= 1 &&
          distancia(ka, kb) <= 1;
        if (!prefijo && !casi) continue;
        const id = [tipo, ...[ka, kb].sort()].join("|");
        if (noSon.has(id)) continue;
        pares.push({ id, a, b });
      }
    return pares.slice(0, 15);
  }, [contactos, tipo, noSon]);

  const descartar = (id) => {
    const n = new Set(noSon);
    n.add(id);
    setNoSon(n);
    try {
      localStorage.setItem(KEY_NO_SON, JSON.stringify([...n]));
    } catch {
      // sin almacenamiento
    }
  };

  const q = claveNombre(busqueda);
  const visibles = deTipo
    .filter((c) => !q || (c.clave || "").includes(q) || (c.alias || []).some((a) => a.includes(q)))
    .sort((a, b) => {
      const x = st.get(a.id);
      const y = st.get(b.id);
      if (orden === "az") return a.nombre.localeCompare(b.nombre, "es");
      if (orden === "reciente") return (y?.ultima || "").localeCompare(x?.ultima || "");
      if (tipo === "perfume") return (y?.vendidas || 0) - (x?.vendidas || 0) || (y?.botellas || 0) - (x?.botellas || 0);
      return proveedor ? (y?.comprado || 0) - (x?.comprado || 0) : (y?.vendido || 0) - (x?.vendido || 0);
    });

  if (!contactos.length)
    return (
      <p className="bg-white rounded-xl p-6 text-center text-sm text-gray-600">
        Aún no hay lista de {TEXTOS_TIPO[tipo].plural}. Corre el SQL de libro-botellas.sql en Supabase.
      </p>
    );

  return (
    <div className="space-y-3">
      {tipo === "perfume" && <LigarAutomatico contactos={contactos} st={st} />}
      {sugerencias.length > 0 && (
        <div className="bg-white rounded-xl border border-amber-300 p-3">
          <p className="text-sm font-semibold text-gray-900 mb-2">¿Son el mismo?</p>
          <div className="space-y-2">
            {sugerencias.map(({ id, a, b }) => {
              const na = st.get(a.id)?.botellas || 0;
              const nb = st.get(b.id)?.botellas || 0;
              // Primero el más usado; con el otro botón se queda el otro nombre.
              const [primero, segundo] = na >= nb ? [a, b] : [b, a];
              return (
                <div key={id} className="flex flex-wrap items-center gap-2 text-sm border-t border-gray-100 pt-2 first:border-0 first:pt-0">
                  <span className="basis-full">
                    <b>{primero.nombre}</b> <span className="text-gray-400">y</span> <b>{segundo.nombre}</b>
                  </span>
                  {[
                    [primero, segundo],
                    [segundo, primero],
                  ].map(([destino, origen], k) => (
                    <button
                      key={destino.id}
                      type="button"
                      disabled={uniendo === id}
                      onClick={async () => {
                        setUniendo(id);
                        await onUnir(destino.id, [origen.id]);
                        setUniendo(null);
                      }}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold disabled:opacity-50 ${
                        k === 0 ? "bg-[#A47E3B] text-white" : "border border-[#A47E3B] text-[#A47E3B] bg-white"
                      }`}
                    >
                      {uniendo === id ? "Uniendo…" : `Unir como "${destino.nombre}"`}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => descartar(id)}
                    className="px-2.5 py-1 rounded-md border border-gray-300 text-xs text-gray-700"
                  >
                    No
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="relative">
        <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder={TEXTOS_TIPO[tipo].buscar}
          className="w-full pl-10 pr-3 py-2.5 rounded-lg border border-gray-300 text-base sm:text-sm"
        />
      </div>
      <div className="flex gap-2 overflow-x-auto -mx-3 px-3">
        {[
          ["mas", TEXTOS_TIPO[tipo].mas],
          ["reciente", "Más recientes"],
          ["az", "A-Z"],
        ].map(([k, t]) => (
          <button
            key={k}
            onClick={() => setOrden(k)}
            className={`shrink-0 px-3 py-1.5 rounded-full text-sm border ${
              orden === k ? "bg-[#A47E3B] text-white border-[#A47E3B]" : "bg-white text-gray-700 border-gray-300"
            }`}
          >
            {t}
          </button>
        ))}
      </div>
      <p className="text-xs text-gray-500">
        {visibles.length} {TEXTOS_TIPO[tipo].plural}
      </p>

      <div className="bg-white rounded-xl border border-gray-200 divide-y divide-black/10 overflow-hidden">
        {visibles.map((c) => {
          const x = st.get(c.id) || {};
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => onAbrir(c)}
              className="w-full text-left px-3 sm:px-4 py-2.5 hover:bg-gray-50 flex items-start justify-between gap-3"
            >
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-gray-900">
                  {c.nombre}
                  {c.es_propio && (
                    <span className="ml-1.5 align-middle text-[10px] font-bold uppercase bg-[#2C2C2C] text-white rounded px-1.5 py-0.5">
                      Tú
                    </span>
                  )}
                </span>
                <span className="block text-xs text-gray-500">
                  {proveedor
                    ? `${x.ordenes || 0} órdenes · ${x.botellas || 0} botellas`
                    : tipo === "perfume"
                      ? `${x.botellas || 0} comprada${x.botellas === 1 ? "" : "s"} · ${x.vendidas || 0} vendida${x.vendidas === 1 ? "" : "s"}`
                      : `${x.botellas || 0} botella${x.botellas === 1 ? "" : "s"}`}
                  {x.ultima ? ` · última ${fechaCorta(x.ultima)}` : ""}
                  {(c.alias || []).length ? ` · ${(c.alias || []).length} variante${c.alias.length === 1 ? "" : "s"}` : ""}
                </span>
                {!proveedor && x.porEntregar > 0 && (
                  <span className="inline-block mt-1 text-[11px] font-semibold text-amber-800 bg-amber-100 rounded px-1.5 py-0.5">
                    {x.porEntregar} por entregar
                  </span>
                )}
              </span>
              <span className="text-right shrink-0">
                <span className="block text-sm font-bold text-gray-900">{$(proveedor ? x.comprado : x.vendido)}</span>
                <span className="block text-xs text-gray-500">
                  {proveedor ? "comprado" : <span className="text-green-700">+{$(x.ganancia)}</span>}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---------- Stock del catálogo: perfume de Pedidos ↔ botella del catálogo ----------

function useStockCatalogo() {
  const [catalogo, setCatalogo] = useState(null);
  const [ligas, setLigas] = useState(undefined); // undefined cargando, null falta SQL
  const recargar = async () => {
    const [c, l] = await Promise.all([getCatalogoBotellas().catch(() => []), getLigasStock()]);
    setCatalogo(c);
    setLigas(l);
  };
  useEffect(() => {
    recargar();
  }, []);
  return { catalogo, ligas, recargar };
}

const textoMl = (ml) => (ml === null || ml === undefined || ml === "" ? "Cualquier tamaño" : `${Number(ml)} ml`);

function EstadoCatalogo({ p }) {
  if (!p) return null;
  const color =
    p.disponible === "Disponible"
      ? "bg-green-100 text-green-800"
      : p.disponible === "Próximamente"
        ? "bg-amber-100 text-amber-800"
        : "bg-gray-100 text-gray-600";
  return (
    <span className={`text-[11px] font-semibold rounded px-1.5 py-0.5 ${color}`}>
      {p.disponible || "—"}
      {p.disponible === "Disponible" && p.botellasDisponibles ? ` · ${p.botellasDisponibles}` : ""}
    </span>
  );
}

/** Dentro del editor de un perfume: con qué botella del catálogo se liga, por tamaño. */
function LigasPerfume({ contacto, libro }) {
  const { catalogo, ligas, recargar } = useStockCatalogo();
  const [ml, setMl] = useState("");
  const [buscar, setBuscar] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const mias = (ligas || []).filter((l) => l.contacto_id === contacto.id);
  const porId = useMemo(() => new Map((catalogo || []).map((p) => [p.id, p])), [catalogo]);
  // Tamaños que ya aparecen en sus botellas.
  const tamanos = useMemo(() => {
    const nombres = new Set([contacto.nombre]);
    const s = new Set();
    for (const o of libro || [])
      for (const b of o.botellas || []) if (nombres.has(b.perfume) && b.ml) s.add(Number(b.ml));
    return [...s].sort((a, b) => a - b);
  }, [libro, contacto.nombre]);

  if (ligas === undefined) return <p className="text-xs text-gray-500">Cargando catálogo…</p>;
  if (ligas === null)
    return (
      <p className="text-xs text-amber-800 bg-amber-50 rounded-md p-2">
        Para conectar con el catálogo corre scripts/sql/libro-stock.sql en Supabase.
      </p>
    );

  const q = normalizarTexto(buscar);
  const clave = contacto.clave || claveNombre(contacto.nombre);
  const resultados = (catalogo || [])
    .filter((p) => (q ? normalizarTexto(`${p.nombre} ${p.casa || ""}`).includes(q) : claveNombre(p.nombre) === clave))
    .slice(0, 8);
  const mlLiga = ml === "" ? null : Number(ml);
  const yaTiene = mias.some((l) => (l.ml === null ? null : Number(l.ml)) === mlLiga);

  const ligar = async (p) => {
    setOcupado(true);
    try {
      await crearLigas([{ contacto_id: contacto.id, ml: mlLiga, parfum_id: p.id }]);
      setBuscar("");
      await recargar();
    } catch (e) {
      alert(e.message || "No se pudo ligar.");
    }
    setOcupado(false);
  };
  const quitar = async (l) => {
    setOcupado(true);
    try {
      await borrarLiga(l.id);
      await recargar();
    } catch (e) {
      alert(e.message || "No se pudo quitar.");
    }
    setOcupado(false);
  };

  return (
    <div>
      <p className="text-xs font-medium text-gray-600 mb-1">Botella en el catálogo (stock automático)</p>
      {mias.length > 0 ? (
        <div className="bg-white rounded-md border border-gray-200 divide-y divide-gray-100 mb-2">
          {mias.map((l) => {
            const p = porId.get(l.parfum_id);
            return (
              <div key={l.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                <span className="flex-1 min-w-0">
                  <span className="block text-xs text-gray-500">{textoMl(l.ml)}</span>
                  <span className="block truncate font-medium text-gray-900">
                    {p ? `${p.nombre}${p.casa ? ` · ${p.casa}` : ""}${p.mlBotella ? ` · ${p.mlBotella} ml` : ""}` : `Producto #${l.parfum_id}`}
                  </span>
                </span>
                <EstadoCatalogo p={p} />
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={() => quitar(l)}
                  aria-label="Quitar liga"
                  className="p-1.5 text-gray-400 hover:text-red-600 disabled:opacity-50"
                >
                  <X size={16} />
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-xs text-gray-500 mb-2">Sin ligar: sus botellas no mueven el stock del catálogo.</p>
      )}
      <div className="flex flex-col sm:flex-row gap-2">
        <select value={ml} onChange={(e) => setMl(e.target.value)} className={`${INPUT} sm:w-44 sm:shrink-0`}>
          <option value="">Cualquier tamaño</option>
          {[...new Set([...TAMANOS_ML, ...tamanos])]
            .sort((a, b) => a - b)
            .map((t) => (
              <option key={t} value={t}>
                {t} ml
              </option>
            ))}
        </select>
        <input
          value={buscar}
          onChange={(e) => setBuscar(e.target.value)}
          placeholder="Busca en el catálogo…"
          className={INPUT}
        />
      </div>
      {yaTiene ? (
        <p className="text-xs text-gray-500 mt-1">Ese tamaño ya está ligado. Quítalo arriba para cambiarlo.</p>
      ) : (
        resultados.length > 0 && (
          <div className="mt-2 bg-white rounded-md border border-gray-200 divide-y divide-gray-100">
            {resultados.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={ocupado}
                onClick={() => ligar(p)}
                className="w-full text-left flex items-center gap-2 px-3 py-2 text-sm hover:bg-gray-50 disabled:opacity-50"
              >
                <span className="flex-1 min-w-0 truncate">
                  {p.nombre}
                  <span className="text-gray-500">
                    {p.casa ? ` · ${p.casa}` : ""}
                    {p.mlBotella ? ` · ${p.mlBotella} ml` : ""}
                  </span>
                </span>
                <EstadoCatalogo p={p} />
                <span className="text-xs font-semibold text-[#A47E3B]">Ligar</span>
              </button>
            ))}
          </div>
        )
      )}
      <p className="text-[11px] text-gray-500 mt-1">
        Al ligar, el catálogo queda así: alguna libre en México → Disponible (con cuántas); solo en camino → Próximamente;
        ninguna libre → Agotado. Las botellas sin tamaño usan la liga "Cualquier tamaño".
      </p>
    </div>
  );
}

/** Lista de Perfumes: liga de un jalón los que se llaman igual que en el catálogo. */
function LigarAutomatico({ contactos, st }) {
  const { catalogo, ligas, recargar } = useStockCatalogo();
  const [ocupado, setOcupado] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const pares = useMemo(() => {
    if (!catalogo || !ligas) return [];
    const ligados = new Set(ligas.map((l) => l.contacto_id));
    const porClave = new Map();
    for (const p of catalogo) {
      const k = claveNombre(p.nombre);
      porClave.set(k, [...(porClave.get(k) || []), p]);
    }
    const r = [];
    for (const c of contactos) {
      if (c.tipo !== "perfume" || ligados.has(c.id)) continue;
      const m = porClave.get(c.clave || claveNombre(c.nombre)) || [];
      if (m.length === 1) r.push({ c, p: m[0] });
    }
    return r;
  }, [catalogo, ligas, contactos]);
  const sinLigar = ligas ? contactos.filter((c) => c.tipo === "perfume" && !ligas.some((l) => l.contacto_id === c.id) && (st.get(c.id)?.botellas || 0) > 0).length : 0;

  if (ligas === undefined) return null;
  if (ligas === null)
    return (
      <p className="bg-white rounded-xl border border-amber-300 p-3 text-sm text-gray-700">
        Para conectar los perfumes con el stock del catálogo corre scripts/sql/libro-stock.sql en Supabase.
      </p>
    );
  if (!pares.length) return null;

  return (
    <div className="bg-white rounded-xl border border-amber-300 p-3">
      <p className="text-sm font-semibold text-gray-900">
        {pares.length} perfume{pares.length === 1 ? "" : "s"} se llama{pares.length === 1 ? "" : "n"} igual que en el catálogo
      </p>
      <p className="text-xs text-gray-500">
        {sinLigar} con botellas siguen sin ligar. Al ligarlos, su estado en el catálogo se calcula con tus botellas libres.
      </p>
      <div className="flex gap-2 mt-2">
        <button type="button" onClick={() => setAbierto((a) => !a)} className="px-3 py-1.5 rounded-md border border-gray-300 text-xs text-gray-700">
          {abierto ? "Ocultar" : "Ver cuáles"}
        </button>
        <button
          type="button"
          disabled={ocupado}
          onClick={async () => {
            if (!window.confirm(`¿Ligar ${pares.length} perfumes con su botella del catálogo? Su estado (Disponible, Próximamente, Agotado) se actualizará con tus botellas libres.`)) return;
            setOcupado(true);
            try {
              await crearLigas(pares.map(({ c, p }) => ({ contacto_id: c.id, ml: null, parfum_id: p.id })));
              await recargar();
            } catch (e) {
              alert(e.message || "No se pudo ligar.");
            }
            setOcupado(false);
          }}
          className="px-3 py-1.5 rounded-md bg-[#A47E3B] text-white text-xs font-semibold disabled:opacity-50"
        >
          {ocupado ? "Ligando…" : `Ligar los ${pares.length}`}
        </button>
      </div>
      {abierto && (
        <div className="mt-2 max-h-64 overflow-y-auto divide-y divide-gray-100 text-sm">
          {pares.map(({ c, p }) => (
            <div key={c.id} className="flex items-center gap-2 py-1.5">
              <span className="flex-1 min-w-0 truncate">
                {c.nombre} <span className="text-gray-400">→</span> {p.nombre}
                <span className="text-gray-500">{p.casa ? ` · ${p.casa}` : ""}</span>
              </span>
              <EstadoCatalogo p={p} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function EditorContacto({ contacto, contactos, libro, onCerrar, onVer, onCambio }) {
  const proveedor = contacto.tipo === "proveedor";
  const [nombre, setNombre] = useState(contacto.nombre);
  const [notas, setNotas] = useState(contacto.notas || "");
  const [buscar, setBuscar] = useState("");
  const [unir, setUnir] = useState(() => new Set());
  const [guardando, setGuardando] = useState(false);
  const st = useMemo(() => estadisticasContactos(contacto.tipo, contactos, libro), [contacto.tipo, contactos, libro]);
  const x = st.get(contacto.id) || {};
  const q = claveNombre(buscar);
  const otros = contactos
    .filter((c) => c.tipo === contacto.tipo && c.id !== contacto.id && q && (c.clave || "").includes(q))
    .slice(0, 12);

  const guardar = async () => {
    setGuardando(true);
    try {
      if (nombre.trim() && nombre.trim() !== contacto.nombre) await renombrarContacto(contacto.id, nombre.trim());
      if (notas !== (contacto.notas || "")) await guardarNotasContacto(contacto.id, notas);
      if (unir.size) await unirContactos(contacto.id, [...unir]);
      await onCambio();
    } catch (e) {
      alert(e.message || "No se pudo guardar.");
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-black/40 flex sm:items-center sm:justify-center">
      <div className="bg-gray-50 w-full sm:max-w-lg sm:rounded-xl sm:max-h-[92vh] h-full sm:h-auto flex flex-col">
        <div className="flex items-center justify-between px-4 py-3 border-b bg-white sm:rounded-t-xl">
          <h2 className="font-bold text-gray-900 truncate">{contacto.nombre}</h2>
          <button onClick={onCerrar} aria-label="Cerrar" className="p-2 -mr-2">
            <X size={22} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          <div className="grid grid-cols-2 gap-2 text-sm">
            {proveedor ? (
              <>
                <Dato titulo="Órdenes" valor={x.ordenes || 0} />
                <Dato titulo="Botellas" valor={x.botellas || 0} />
                <Dato titulo="Comprado" valor={$(x.comprado)} />
                <Dato titulo="Última compra" valor={x.ultima ? fechaCorta(x.ultima) : "—"} />
              </>
            ) : contacto.tipo === "perfume" ? (
              <>
                <Dato titulo="Compradas" valor={x.botellas || 0} />
                <Dato titulo="Vendidas" valor={x.vendidas || 0} />
                <Dato titulo="Vendido" valor={$(x.vendido)} />
                <Dato titulo="Ganancia" valor={$(x.ganancia)} verde />
              </>
            ) : (
              <>
                <Dato titulo="Botellas" valor={x.botellas || 0} />
                <Dato titulo="Vendido" valor={$(x.vendido)} />
                <Dato titulo="Ganancia" valor={$(x.ganancia)} verde />
                <Dato titulo="Por entregar" valor={x.porEntregar || 0} />
              </>
            )}
          </div>
          <button type="button" onClick={() => onVer(contacto.nombre)} className="text-sm text-[#A47E3B] font-semibold underline">
            Ver sus {proveedor ? "órdenes" : contacto.tipo === "perfume" ? "órdenes" : "botellas"}
          </button>
          {contacto.tipo === "perfume" && <LigasPerfume contacto={contacto} libro={libro} />}

          <Campo etiqueta="Nombre oficial">
            <input value={nombre} onChange={(e) => setNombre(e.target.value)} className={INPUT} />
          </Campo>
          {(contacto.alias || []).length > 0 && (
            <div>
              <p className="text-xs font-medium text-gray-600 mb-1">También se reconoce como</p>
              <div className="bg-white rounded-md border border-gray-200 divide-y divide-gray-100">
                {(contacto.alias || []).map((a) => (
                  <div key={a} className="flex items-center gap-2 px-3 py-2 text-sm">
                    <span className="flex-1 min-w-0 truncate text-gray-700">{a}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        const n = window.prompt(`¿Con qué nombre queda "${a}" por separado?`, a);
                        if (!n || !n.trim()) return;
                        try {
                          await separarVariante(contacto.id, a, n.trim());
                          await onCambio();
                        } catch (e) {
                          alert(e.message || "No se pudo separar.");
                        }
                      }}
                      className="px-2 py-1 rounded border border-gray-300 text-xs text-gray-700"
                    >
                      No es el mismo · Separar
                    </button>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-gray-500 mt-1">
                Al separar, las botellas que ya quedaron con este nombre se corrigen al volver a importar tu Excel, o a mano.
              </p>
            </div>
          )}

          <div>
            <p className="text-xs font-medium text-gray-600 mb-1">Unir con otro nombre que es el mismo</p>
            <input
              value={buscar}
              onChange={(e) => setBuscar(e.target.value)}
              placeholder={proveedor ? "Busca el otro proveedor…" : "Busca el otro cliente…"}
              className={INPUT}
            />
            {otros.length > 0 && (
              <div className="mt-2 bg-white rounded-md border border-gray-200 divide-y divide-gray-100">
                {otros.map((c) => (
                  <label key={c.id} className="flex items-center gap-3 px-3 py-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={unir.has(c.id)}
                      onChange={() =>
                        setUnir((u) => {
                          const n = new Set(u);
                          n.has(c.id) ? n.delete(c.id) : n.add(c.id);
                          return n;
                        })
                      }
                      className="w-5 h-5 accent-[#A47E3B]"
                    />
                    {c.nombre}
                    <span className="text-xs text-gray-400 ml-auto">{st.get(c.id)?.botellas || 0} botellas</span>
                  </label>
                ))}
              </div>
            )}
            {unir.size > 0 && (
              <p className="text-xs text-amber-800 mt-1">
                Al guardar, {unir.size} nombre{unir.size === 1 ? "" : "s"} se {unir.size === 1 ? "cambia" : "cambian"} a "
                {nombre.trim() || contacto.nombre}" en todo el libro.
              </p>
            )}
          </div>

          <Campo etiqueta="Notas">
            <textarea value={notas} onChange={(e) => setNotas(e.target.value)} rows={3} className={INPUT} />
          </Campo>
        </div>
        <div className="border-t bg-white px-4 py-3 sm:rounded-b-xl">
          <button
            onClick={guardar}
            disabled={guardando}
            className="w-full py-3 rounded-lg bg-[#A47E3B] text-white font-semibold disabled:opacity-50"
          >
            {guardando ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </div>
    </div>
  );
}

// Detalle de UNA botella (al tocar el perfume): { ordenId, botellaId }
  const [detalle, setDetalle] = useState(null);
  // Cajas: paquetes con perfumes de varias órdenes (importación repartida).
  const [cajas, setCajas] = useState([]);
  const [editandoCaja, setEditandoCaja] = useState(null);
  const cargarCajas = () => getCajas().then(setCajas).catch(() => setCajas([]));
  // Proveedores y clientes con su nombre oficial.
  const [contactos, setContactos] = useState([]);
  const [editandoContacto, setEditandoContacto] = useState(null);
  const cargarContactos = () =>
    getContactos()
      .then((cs) => {
        // Tus nombres (es_propio): esas botellas van con ganancia 0.
        setClientesPropios(cs.filter((c) => c.tipo === "cliente" && c.es_propio).flatMap((c) => [c.nombre, ...(c.alias || [])]));
        setContactos(cs);
      })
      .catch(() => setContactos([]));
  const [descargando, setDescargando] = useState(false);

  const cargar = () =>
    getLibro()
      .then((l) => {
        setLibro(l);
        setError("");
        return l;
      })
      .catch(() =>
        setError("No se pudo cargar el libro. ¿Ya corriste el SQL de scripts/sql/libro-botellas.sql en Supabase?"),
      )
      .finally(() => setCargando(false));

  useEffect(() => {
    window.scrollTo(0, 0);
    cargar();
    cargarCajas();
    cargarContactos();
  }, []);

  // ---- Rastreo automático (UPS): fecha estimada y estado del paquete ----
  const [rastreando, setRastreando] = useState(() => new Set());
  const [avisoRastreo, setAvisoRastreo] = useState("");
  // false = no hay claves de UPS en Vercel: no se muestra nada de rastreo automático.
  const [rastreoActivo, setRastreoActivo] = useState(true);
  const rastreoAuto = useRef(false);

  const rastrear = async (ordenId, silencioso = false) => {
    setRastreando((s) => new Set(s).add(ordenId));
    try {
      const r = await actualizarRastreo(ordenId);
      if (r.ok) {
        setLibro((l) =>
          l.map((o) =>
            o.id === ordenId
              ? {
                  ...o,
                  estado_rastreo: r.estado_rastreo,
                  rastreo_entregado: r.rastreo_entregado,
                  rastreo_actualizado: r.rastreo_actualizado,
                  entrega_estimada: r.entrega_estimada || o.entrega_estimada,
                  entregas: r.entregas || o.entregas,
                }
              : o,
          ),
        );
      } else {
        const err = r.resultados?.find((x) => x.error)?.error || r.mensaje || "Sin datos";
        if (/Faltan UPS/i.test(err)) {
          setRastreoActivo(false);
          return false;
        }
        if (/no dio acceso/i.test(err)) {
          setAvisoRastreo(`Rastreo automático de UPS: ${err}. Revisa las claves en Vercel.`);
          return false;
        }
        if (!silencioso) alert(`UPS: ${err}`);
      }
    } catch (e) {
      if (!silencioso) alert(`No se pudo consultar el rastreo: ${e.message}`);
      return false;
    } finally {
      setRastreando((s) => {
        const n = new Set(s);
        n.delete(ordenId);
        return n;
      });
    }
    return true;
  };

  // Al abrir: actualiza solas (de una en una) las órdenes con guía de UPS que
  // no han llegado y no se consultaron en las últimas 6 horas.
  useEffect(() => {
    if (rastreoAuto.current || !libro.length) return;
    rastreoAuto.current = true;
    const hace6h = Date.now() - 6 * 3600 * 1000;
    const pendientes = libro
      .filter(
        (o) =>
          tieneRastreoAuto(o) &&
          !o.rastreo_entregado &&
          !o.botellas.every((b) => b.en_mexico || b.finalizada) &&
          (!o.rastreo_actualizado || new Date(o.rastreo_actualizado).getTime() < hace6h),
      )
      .slice(0, 15);
    (async () => {
      for (const o of pendientes) if ((await rastrear(o.id, true)) === false) break;
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [libro.length]);

  useEffect(() => setLimite(POR_PAGINA), [busqueda, filtro]);

  const filtradas = useMemo(() => {
    const q = normalizarTexto(busqueda.trim());
    return libro.filter((o) => {
      if (q && !textoBusqueda(o).includes(q)) return false;
      if (filtro === "pendientes") return o.por_comprar || o.botellas.some((b) => !b.finalizada);
      if (filtro === "por_comprar") return !!o.por_comprar;
      // Lo de abajo es de órdenes ya compradas.
      if (o.por_comprar && filtro !== "todas" && filtro !== "stock") return false;
      if (filtro === "hoy") return avisosOrden(o).some((a) => a.dias === 0 && a.tono === "hoy");
      if (filtro === "manana") return avisosOrden(o).some((a) => a.dias === 1 && a.tono !== "entregado");
      if (filtro === "llega") {
        return avisosOrden(o).some((a) => a.dias <= 7);
      }
      if (filtro === "sin_llegar") return o.botellas.some((b) => !b.en_mexico);
      if (filtro === "por_rastrear") return guiasPorRastrear(o).length > 0;
      if (filtro === "stock" || filtro === "por_entregar" || filtro === "texas") return botellasVisibles(o, busqueda, filtro).size > 0;
      // Sin guía: no tiene guía escrita ni está marcada "Con guía", y no ha llegado.
      if (filtro === "sin_guia")
        return !listaGuias(o.guias).length && !o.botellas.some((b) => b.abierto) && o.botellas.some((b) => !b.en_mexico);
      return true;
    })
      // Las "por comprar" siempre hasta arriba, para no olvidar comprarlas.
      .sort((a, b) => Number(!!b.por_comprar) - Number(!!a.por_comprar));
  }, [libro, busqueda, filtro]);

  // Sugerencias para escribir rápido (proveedores, perfumes y clientes ya usados).
  const sugerencias = useMemo(() => {
    const prov = new Set();
    const perf = new Set();
    const cli = new Set();
    for (const o of libro) {
      if (o.proveedor) prov.add(o.proveedor);
      for (const b of o.botellas) {
        if (b.perfume) perf.add(b.perfume);
        if (b.cliente) cli.add(b.cliente);
      }
    }
    // Con la lista de proveedores/clientes, se sugieren solo los nombres oficiales.
    const oficiales = (tipo) => contactos.filter((c) => c.tipo === tipo).map((c) => c.nombre);
    if (contactos.length) {
      prov.clear();
      cli.clear();
      oficiales("proveedor").forEach((n) => prov.add(n));
      oficiales("cliente").forEach((n) => cli.add(n));
    }
    const orden = (s) => [...s].sort((a, b) => a.localeCompare(b, "es"));
    return { proveedores: orden(prov), perfumes: orden(perf), clientes: orden(cli) };
  }, [libro, contactos]);

  // ---- Deshacer (Ctrl+Z o el botón): hasta 20 cambios rápidos de las
  // tarjetas (Con guía, En Texas, En México, Cliente, Finalizar, "toda la
  // orden"). Cada paso guarda cómo estaban esas botellas antes del cambio.
  const historial = useRef([]);
  const [pasos, setPasos] = useState(0);
  const MAX_PASOS = 20;
  const recordar = (ordenId, botellas, cambios) => {
    const campos = Object.keys(cambios);
    // Al poner o quitar cliente, Supabase también cambia la fecha de venta.
    if (campos.includes("cliente")) campos.push("fecha_venta");
    const antes = botellas.map((b) => ({ id: b.id, valores: Object.fromEntries(campos.map((k) => [k, b[k] ?? null])) }));
    historial.current = [...historial.current, { ordenId, antes }].slice(-MAX_PASOS);
    setPasos(historial.current.length);
  };
  const aplicarLocal = (ordenId, porId) =>
    setLibro((l) =>
      l.map((o) =>
        o.id !== ordenId ? o : { ...o, botellas: o.botellas.map((b) => (porId.has(b.id) ? { ...b, ...porId.get(b.id) } : b)) },
      ),
    );
  const deshacer = async () => {
    const paso = historial.current.pop();
    setPasos(historial.current.length);
    if (!paso) return;
    aplicarLocal(paso.ordenId, new Map(paso.antes.map((x) => [x.id, x.valores])));
    // Botellas con los mismos valores anteriores se guardan juntas.
    const grupos = new Map();
    for (const x of paso.antes) {
      const k = JSON.stringify(x.valores);
      if (!grupos.has(k)) grupos.set(k, { valores: x.valores, ids: [] });
      grupos.get(k).ids.push(x.id);
    }
    try {
      for (const g of grupos.values()) await actualizarBotellas(g.ids, g.valores);
    } catch {
      alert("No se pudo deshacer. Revisa tu conexión y recarga la página.");
    }
  };
  const deshacerRef = useRef(deshacer);
  deshacerRef.current = deshacer;
  useEffect(() => {
    const alTeclear = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== "z") return;
      // Escribiendo en un campo, Ctrl+Z es el del navegador.
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable) return;
      if (!historial.current.length) return;
      e.preventDefault();
      deshacerRef.current();
    };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, []);

  const cambiarBotella = async (ordenId, botellaId, cambios) => {
    const aplicar = (c) =>
      setLibro((l) =>
        l.map((o) =>
          o.id !== ordenId ? o : { ...o, botellas: o.botellas.map((b) => (b.id === botellaId ? { ...b, ...c } : b)) },
        ),
      );
    const antes = libro.find((o) => o.id === ordenId)?.botellas.find((b) => b.id === botellaId);
    aplicar(cambios);
    try {
      await actualizarBotella(botellaId, cambios);
      if (antes) recordar(ordenId, [antes], cambios);
    } catch {
      if (antes) aplicar(Object.fromEntries(Object.keys(cambios).map((k) => [k, antes[k]])));
      alert("No se pudo guardar el cambio. Revisa tu conexión.");
    }
  };

  // Cambia Con guía / En Texas / En México de todas las botellas de la orden
  // que no estén finalizadas, de una vez.
  const cambiarTodas = async (ordenId, cambios) => {
    const orden = libro.find((o) => o.id === ordenId);
    const afectadas = (orden?.botellas || []).filter((b) => !b.finalizada);
    const ids = afectadas.map((b) => b.id);
    if (!ids.length) return;
    const antes = new Map(orden.botellas.map((b) => [b.id, b]));
    const aplicar = (fn) =>
      setLibro((l) => l.map((o) => (o.id !== ordenId ? o : { ...o, botellas: o.botellas.map((b) => (ids.includes(b.id) ? fn(b) : b)) })));
    aplicar((b) => ({ ...b, ...cambios }));
    try {
      await actualizarBotellas(ids, cambios);
      recordar(ordenId, afectadas, cambios);
    } catch {
      aplicar((b) => ({ ...b, ...Object.fromEntries(Object.keys(cambios).map((k) => [k, antes.get(b.id)[k]])) }));
      alert("No se pudo guardar el cambio. Revisa tu conexión.");
    }
  };

  const descargar = async () => {
    setDescargando(true);
    try {
      const { descargarExcel } = await import("../functions/libroExcel");
      await descargarExcel(libro);
    } catch (e) {
      console.error(e);
      alert("No se pudo generar el Excel.");
    } finally {
      setDescargando(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-100 pb-24">
      <header className="bg-[#2C2C2C] text-white sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 py-3 flex items-center gap-2">
          <button onClick={() => navigate("/admin")} aria-label="Volver" className="p-2 -ml-2">
            <ArrowLeft size={20} />
          </button>
          <h1 className="text-lg sm:text-xl font-bold flex-1 truncate">Pedidos de botellas</h1>
          {/* Descargar es del libro de órdenes. */}
          {tab !== "tandas" && tab !== "decants" && (
          <>
          <button
            onClick={descargar}
            disabled={descargando || !libro.length}
            className="p-2 rounded-md hover:bg-white/10 disabled:opacity-40"
            title="Descargar Excel"
            aria-label="Descargar Excel"
          >
            <Download size={20} />
          </button>
          </>
          )}
        </div>
        <div className="max-w-5xl mx-auto px-3 sm:px-6 flex gap-1 overflow-x-auto">
          {[
            ["ordenes", "Órdenes"],
            ["cajas", "Cajas"],
            ["tandas", "Tandas"],
            ["decants", "Decants y parciales"],
            ["proveedores", "Proveedores"],
            ["clientes", "Clientes"],
            ["perfumes", "Perfumes"],
            ["resumen", "Resumen"],
          ].map(([k, t]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`shrink-0 whitespace-nowrap px-3 sm:px-4 py-2 text-sm font-semibold border-b-2 ${
                tab === k ? "border-[#D4AF7A] text-[#D4AF7A]" : "border-transparent text-gray-300"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-3 sm:px-6 pt-4">
        {cargando && <p className="text-center text-gray-500 py-10">Cargando…</p>}
        {error && <p className="bg-red-50 text-red-700 rounded-md p-3 text-sm">{error}</p>}
        {avisoRastreo && (
          <p className="bg-amber-50 border border-amber-200 text-amber-900 rounded-md p-3 text-xs mb-3">{avisoRastreo}</p>
        )}

        {!cargando && !error && tab === "ordenes" && (
          <>
            <div className="flex gap-2">
              <div className="relative flex-1 min-w-0">
                <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder="Buscar perfume, cliente, orden, guía…"
                  className="w-full pl-10 pr-10 py-2.5 rounded-lg border border-gray-300 text-base sm:text-sm"
                />
                {/* Borrar la búsqueda de un toque. */}
                {busqueda && (
                  <button
                    type="button"
                    onClick={() => setBusqueda("")}
                    aria-label="Borrar búsqueda"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-full text-gray-500 hover:bg-gray-100 hover:text-gray-800"
                  >
                    <X size={18} />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setEditando({})}
                aria-label="Nueva orden"
                className="shrink-0 inline-flex items-center gap-1 px-3 sm:px-4 rounded-lg bg-[#A47E3B] text-white text-sm font-semibold hover:bg-[#8b6d32]"
              >
                <Plus size={18} /> <span className="hidden sm:inline">Nueva orden</span>
              </button>
            </div>
            <div className="flex gap-2 overflow-x-auto py-3 -mx-3 px-3">
              {FILTROS.map(([k, t]) => (
                <button
                  key={k}
                  onClick={() => setFiltro(k)}
                  className={`shrink-0 px-3 py-1.5 rounded-full text-sm border ${
                    filtro === k ? "bg-[#A47E3B] text-white border-[#A47E3B]" : "bg-white text-gray-700 border-gray-300"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            {!libro.length && (
              <div className="bg-white rounded-xl p-6 text-center text-sm text-gray-600">
                Aún no hay órdenes. Toca <b>+ Nueva orden</b> para agregar una.
              </div>
            )}
            {!!libro.length && (
              <p className="text-xs text-gray-500 mb-2">
                {filtradas.length} orden{filtradas.length === 1 ? "" : "es"} ·{" "}
                {filtradas.reduce((s, o) => {
                  const solo = botellasVisibles(o, busqueda, filtro);
                  return s + (solo ? solo.size : o.botellas.length);
                }, 0)}{" "}
                botellas
              </p>
            )}

            <div className="space-y-3">
              {filtradas.slice(0, limite).map((o, i) => (
                <OrdenCard
                  amarilla={i % 2 === 1}
                  solo={botellasVisibles(o, busqueda, filtro)}
                  key={`${o.id}-${busqueda}-${filtro}`}
                  orden={o}
                  resaltarStock={filtro === "stock"}
                  onEditar={() => setEditando(o)}
                  onCambiarBotella={(bid, c) => cambiarBotella(o.id, bid, c)}
                  onCambiarTodas={(c) => cambiarTodas(o.id, c)}
                  onAbrirBotella={(bid) => setDetalle({ ordenId: o.id, botellaId: bid })}
                  onComprada={async ({ numero, proveedor }) => {
                    const fecha = new Date().toLocaleDateString("en-CA");
                    const tc = await tipoCambioDelDia(fecha);
                    await marcarComprada(o, { numero, proveedor, fecha, tipoCambio: tc });
                    await cargar();
                  }}
                  onRastrear={rastreoActivo ? () => rastrear(o.id) : null}
                  rastreando={rastreando.has(o.id)}
                />
              ))}
            </div>
            {filtradas.length > limite && (
              <button
                onClick={() => setLimite((l) => l + POR_PAGINA)}
                className="w-full mt-4 py-3 rounded-lg bg-white border border-gray-300 text-sm font-semibold text-gray-700"
              >
                Ver más ({filtradas.length - limite} restantes)
              </button>
            )}
          </>
        )}

        {!cargando && !error && tab === "resumen" && <Resumen libro={libro} />}
        {tab === "decants" && <LibroDecants />}
        {tab === "tandas" && (
          <div className="-mx-3 sm:-mx-6 -mt-4">
            <AdminTandas incrustado />
          </div>
        )}
        {!cargando && !error && (tab === "proveedores" || tab === "clientes" || tab === "perfumes") && (
          <ListaContactos
            key={tab}
            tipo={{ proveedores: "proveedor", clientes: "cliente", perfumes: "perfume" }[tab]}
            contactos={contactos}
            libro={libro}
            onAbrir={setEditandoContacto}
            onUnir={async (destino, origenes) => {
              try {
                await unirContactos(destino, origenes);
                await Promise.all([cargar(), cargarContactos()]);
              } catch (e) {
                alert(`No se pudo unir: ${e.message}`);
              }
            }}
          />
        )}
        {!cargando && !error && tab === "cajas" && (
          <ListaCajas cajas={cajas} libro={libro} onNueva={() => setEditandoCaja({})} onAbrir={setEditandoCaja} />
        )}
      </main>

      {/* Deshacer: en celular no hay Ctrl+Z. */}
      {pasos > 0 && tab === "ordenes" && (
        <button
          type="button"
          onClick={deshacer}
          title="Deshacer (Ctrl+Z)"
          className="fixed bottom-5 left-5 z-30 inline-flex items-center gap-1.5 rounded-full bg-[#2C2C2C] text-white text-sm font-semibold px-4 py-2.5 shadow-lg hover:bg-black"
        >
          <Undo2 size={16} /> Deshacer ({pasos})
        </button>
      )}

      {editandoContacto && (
        <EditorContacto
          contacto={editandoContacto}
          contactos={contactos}
          libro={libro}
          onCerrar={() => setEditandoContacto(null)}
          onVer={(nombre) => {
            setEditandoContacto(null);
            setTab("ordenes");
            setFiltro("todas");
            setBusqueda(nombre);
          }}
          onCambio={async () => {
            setEditandoContacto(null);
            await Promise.all([cargar(), cargarContactos()]);
          }}
        />
      )}

      {editandoCaja && (
        <EditorCaja
          inicial={editandoCaja}
          libro={libro}
          onCerrar={() => setEditandoCaja(null)}
          onGuardado={async () => {
            setEditandoCaja(null);
            await Promise.all([cargar(), cargarCajas()]);
          }}
        />
      )}

      {detalle &&
        (() => {
          const o = libro.find((x) => x.id === detalle.ordenId);
          const b = o?.botellas.find((x) => x.id === detalle.botellaId);
          if (!o || !b) return null;
          return (
            <EditorBotella
              caja={cajas.find((c) => c.id === b.caja_id)}
              cajaN={b.caja_id ? libro.reduce((n, x) => n + x.botellas.filter((y) => y.caja_id === b.caja_id).length, 0) : 0}
              orden={o}
              botella={b}
              onCerrar={() => setDetalle(null)}
              onAbrirOrden={() => {
                setDetalle(null);
                setEditando(o);
              }}
              onGuardada={(nueva) => {
                setLibro((l) =>
                  l.map((x) =>
                    x.id !== o.id ? x : { ...x, botellas: x.botellas.map((y) => (y.id === nueva.id ? { ...y, ...nueva } : y)) },
                  ),
                );
                setDetalle(null);
              }}
              onBorrada={() => {
                setLibro((l) => l.map((x) => (x.id !== o.id ? x : { ...x, botellas: x.botellas.filter((y) => y.id !== b.id) })));
                setDetalle(null);
              }}
            />
          );
        })()}

      {editando && (
        <EditorOrden
          inicial={editando}
          sugerencias={sugerencias}
          onCerrar={() => setEditando(null)}
          onGuardado={async (id) => {
            setEditando(null);
            const l = await cargar();
            // Guía de UPS nueva: consultar de una vez su fecha estimada.
            const o = l?.find((x) => x.id === id);
            if (o && tieneRastreoAuto(o) && !o.rastreo_actualizado) rastrear(o.id, true);
          }}
        />
      )}

      <datalist id="libro-proveedores">
        {sugerencias.proveedores.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      <datalist id="libro-perfumes">
        {sugerencias.perfumes.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      <datalist id="libro-clientes">
        {sugerencias.clientes.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function Interruptor({ activo, etiqueta, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-2 py-1 rounded-md text-xs font-semibold border ${
        activo ? "bg-green-100 text-green-800 border-green-300" : "bg-red-100 text-red-700 border-red-300"
      }`}
    >
      {etiqueta}: {activo ? "Sí" : "No"}
    </button>
  );
}

function GuiasLinks({ orden, solo }) {
  const guias = guiasDeOrden(orden).filter((g) => !solo || solo.includes(g.guia));
  if (!guias.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5 mt-2">
      {guias.map((g) => (
        <a
          key={g.guia}
          href={g.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white pl-1 pr-2 py-1 text-xs text-gray-800 hover:border-[#A47E3B] max-w-full"
        >
          <span className={`px-1.5 py-0.5 rounded text-[11px] font-bold ${g.paqueteria.color}`}>
            {g.paqueteria.nombre}
          </span>
          <span className="truncate">{/^https?:/i.test(g.guia) ? "Rastrear" : g.guia}</span>
          <ExternalLink size={12} className="shrink-0" />
        </a>
      ))}
    </div>
  );
}

const TONO_ENTREGA = {
  atrasado: "bg-red-100 text-red-700 border-red-300",
  hoy: "bg-amber-100 text-amber-800 border-amber-300",
  entregado: "bg-green-100 text-green-800 border-green-300",
  pronto: "bg-blue-50 text-blue-800 border-blue-200",
  normal: "bg-gray-50 text-gray-700 border-gray-200",
};

function AvisoEntrega({ info, botellas }) {
  const a = avisoEntrega(info, botellas);
  if (!a) return null;
  return (
    <span className={`inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-md border text-xs font-semibold ${TONO_ENTREGA[a.tono]}`}>
      <Truck size={13} /> {a.texto}
    </span>
  );
}

function BadgeFinalizada({ className = "" }) {
  return (
    <span
      className={`inline-block px-2 py-0.5 rounded-md text-xs font-semibold bg-[#D9EAD3] text-green-800 ${className}`}
    >
      ✓ Pagada y entregada
    </span>
  );
}

const haceCuanto = (iso) => {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 60) return `hace ${Math.max(min, 1)} min`;
  if (min < 48 * 60) return `hace ${Math.round(min / 60)} h`;
  return `hace ${Math.round(min / 1440)} días`;
};

function EstadoRastreo({ orden, guias, onRastrear, rastreando }) {
  if (!onRastrear || !tieneRastreoAuto({ ...orden, guias: guias.join("\n") })) return null;
  const info = infoGuia(orden, guias[guias.length - 1]);
  return (
    <div className="flex items-center gap-2 mt-1 text-xs text-gray-600">
      <span className="truncate">
        {info.estado || "Sin consultar"}
        {info.actualizado && <span className="text-gray-400"> · {haceCuanto(info.actualizado)}</span>}
      </span>
      <button
        type="button"
        onClick={onRastrear}
        disabled={rastreando}
        aria-label="Actualizar rastreo"
        className="p-1 rounded hover:bg-gray-100 text-[#A47E3B] disabled:opacity-50"
      >
        <RefreshCw size={14} className={rastreando ? "animate-spin" : ""} />
      </button>
    </div>
  );
}

function BotellaFila({ b, resaltarStock, todasFinalizadas, onCambiarBotella, onAbrir, porComprar }) {
  const g = ganancia(b);
  const stock = enStock(b);
  // Escribir el cliente directo en la tarjeta (botón Cliente).
  const [editandoCliente, setEditandoCliente] = useState(false);
  const [confirmarFinalizar, setConfirmarFinalizar] = useState(false);
  const [cliente, setCliente] = useState(b.cliente || "");
  const guardarCliente = () => {
    const nuevo = cliente.trim();
    setEditandoCliente(false);
    if (nuevo === (b.cliente || "").trim()) return;
    // Con cliente se vendió hoy (Supabase pone la fecha); sin cliente vuelve a stock.
    onCambiarBotella(b.id, {
      cliente: nuevo,
      fecha_venta: nuevo ? b.fecha_venta || new Date().toLocaleDateString("en-CA") : null,
    });
  };
  return (
    <li
      className={`px-3 sm:px-4 py-2.5 ${b.finalizada ? "bg-[#EEF6EA]" : stock && resaltarStock ? "bg-red-50" : ""}`}
    >
      {/* Tocar el perfume abre el detalle solo de esta botella. */}
      <button
        type="button"
        onClick={onAbrir}
        className="w-full flex items-start justify-between gap-3 text-left rounded-md -mx-1 px-1 hover:bg-black/5"
      >
        <div className="min-w-0">
          <p className="text-sm font-medium text-gray-900 flex items-center gap-0.5">
            <span className="underline decoration-black/20 underline-offset-2">{b.perfume}</span>
            {b.ml ? <span className="ml-1 text-xs font-normal text-gray-500">{Number(b.ml)} ml</span> : null}
            <ChevronRight size={15} className="shrink-0 text-[#A47E3B]" />
          </p>
          {/* Cliente bien visible: es lo que más se busca con la vista. */}
          {!stock && (
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5">
              <span className="inline-flex items-center gap-1 text-sm font-semibold text-[#7A5A22]">
                <User size={14} className="shrink-0" />
                {b.cliente}
              </span>
              {b.fecha_venta && <span className="text-xs text-gray-400">vendida {fechaCorta(b.fecha_venta)}</span>}
            </p>
          )}
        </div>
        {/* Venta y ganancia en un solo renglón: así la fila no queda más alta
            que el nombre del perfume y los botones quedan pegados. */}
        <p className="text-right shrink-0 text-xs text-gray-600 flex flex-wrap justify-end items-baseline gap-x-1.5">
          {b.venta ? <span className="text-sm font-semibold text-gray-900">{$(b.venta)}</span> : null}
          {g !== null && (
            <span className={g >= 0 ? "text-green-700" : "text-red-600"}>
              {g >= 0 ? "+" : ""}
              {$(g)} ({Math.round(margen(b))}%)
            </span>
          )}
        </p>
      </button>
      {b.finalizada ? (
        !todasFinalizadas && <BadgeFinalizada className="mt-1.5" />
      ) : (
        <div className="flex flex-wrap gap-2 mt-1.5">
          {/* Por comprar: todavía no hay guía ni llegada, solo el cliente. */}
          {!porComprar && (
            <>
              <Interruptor activo={b.abierto} etiqueta="Con guía" onClick={() => onCambiarBotella(b.id, { abierto: !b.abierto })} />
              {/* Bodega de Laredo. Ya en México deja de importar y se oculta. */}
              {!b.en_mexico && (
                <Interruptor activo={!!b.en_texas} etiqueta="En Texas" onClick={() => onCambiarBotella(b.id, cambioTexas(b))} />
              )}
              <Interruptor
                activo={b.en_mexico}
                etiqueta="En México"
                // Si ya llegó a México, ya tenía guía: se marca "Con guía" también.
                onClick={() => onCambiarBotella(b.id, b.en_mexico ? { en_mexico: false } : { en_mexico: true, abierto: true })}
              />
            </>
          )}
          {/* Rojo = sin cliente (stock) · verde = ya tiene cliente. Al tocarlo se escribe. */}
          <Interruptor
            activo={!stock}
            etiqueta="Cliente"
            onClick={() => {
              setCliente(b.cliente || "");
              setEditandoCliente(true);
            }}
          />
          {/* Solo se finaliza con todo en Sí: guía, en México y cliente. */}
          {!stock && b.abierto && b.en_mexico && (
            <button
              type="button"
              onClick={() => setConfirmarFinalizar(true)}
              className="px-2 py-1 rounded-md text-xs font-semibold border border-green-600 text-green-700 bg-white"
            >
              ✓ Finalizar
            </button>
          )}
        </div>
      )}
      {confirmarFinalizar && !b.finalizada && (
        <div className="mt-2 rounded-lg border border-green-300 bg-[#EEF6EA] px-3 py-2.5">
          <p className="text-sm text-gray-900">
            ¿<b>{b.cliente}</b> ya te pagó su <b>{b.perfume}</b> y ya se lo entregaste?
          </p>
          <div className="flex gap-2 mt-2">
            <button
              type="button"
              onClick={() => {
                setConfirmarFinalizar(false);
                onCambiarBotella(b.id, { finalizada: true });
              }}
              className="px-3 py-1.5 rounded-md bg-green-700 text-white text-sm font-semibold"
            >
              Sí, finalizar
            </button>
            <button
              type="button"
              onClick={() => setConfirmarFinalizar(false)}
              className="px-3 py-1.5 rounded-md border border-gray-300 bg-white text-sm text-gray-700"
            >
              Todavía no
            </button>
          </div>
        </div>
      )}
      {editandoCliente && (
        <form
          className="flex gap-2 mt-2"
          onSubmit={(e) => {
            e.preventDefault();
            guardarCliente();
          }}
        >
          <input
            autoFocus
            list="libro-clientes"
            value={cliente}
            onChange={(e) => setCliente(e.target.value)}
            placeholder="Nombre del cliente (vacío = stock)"
            className="flex-1 min-w-0 border border-gray-300 rounded-md px-2.5 py-1.5 text-base sm:text-sm focus:ring-2 focus:ring-[#A47E3B] focus:outline-none"
          />
          <button type="submit" className="px-3 py-1.5 rounded-md bg-[#A47E3B] text-white text-sm font-semibold">
            Guardar
          </button>
          <button
            type="button"
            onClick={() => setEditandoCliente(false)}
            aria-label="Cancelar"
            className="px-2 py-1.5 rounded-md border border-gray-300 text-gray-600"
          >
            <X size={16} />
          </button>
        </form>
      )}
    </li>
  );
}

// Como en tu Excel: las órdenes se intercalan blanco / amarillo muy claro para
// distinguir dónde termina una y empieza otra.
const AMARILLO_ORDEN = "bg-[#FFF3D1] border-[#EBD597]";

/**
 * "Toda la orden": pone Con guía / En Texas / En México en Sí o No a todas las
 * botellas de la orden que no están finalizadas (para órdenes grandes).
 */
function TodaLaOrden({ botellas, onCambiar }) {
  const [abierto, setAbierto] = useState(false);
  const cuantas = (k) => botellas.filter((b) => b[k]).length;
  const opciones = [
    // [etiqueta, campo, cambios para Sí, cambios para No]
    ["Con guía", "abierto", { abierto: true }, { abierto: false, en_texas: false, en_mexico: false }],
    ["En Texas", "en_texas", { en_texas: true, abierto: true }, { en_texas: false }],
    ["En México", "en_mexico", { en_mexico: true, abierto: true }, { en_mexico: false }],
  ];
  return (
    <div className="px-3 sm:px-4 pb-2">
      {!abierto ? (
        <button
          type="button"
          onClick={() => setAbierto(true)}
          className="text-xs font-semibold text-[#A47E3B] underline"
        >
          Cambiar toda la orden ({botellas.length} botellas)
        </button>
      ) : (
        <div className="rounded-lg border border-gray-200 bg-white/70 p-2 space-y-1.5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-gray-700">
              Toda la orden · {botellas.length} botellas sin finalizar
            </p>
            <button type="button" onClick={() => setAbierto(false)} aria-label="Cerrar" className="p-1 text-gray-500">
              <X size={14} />
            </button>
          </div>
          {opciones.map(([etiqueta, campo, si, no]) => (
            <div key={campo} className="flex items-center gap-2 text-xs">
              <span className="w-20 shrink-0 text-gray-700">{etiqueta}</span>
              <button
                type="button"
                onClick={() => onCambiar(si)}
                className="px-2.5 py-1 rounded-md border border-green-300 bg-green-50 text-green-800 font-semibold"
              >
                Todas Sí
              </button>
              <button
                type="button"
                onClick={() => onCambiar(no)}
                className="px-2.5 py-1 rounded-md border border-red-300 bg-red-50 text-red-700 font-semibold"
              >
                Todas No
              </button>
              <span className="text-gray-500">
                {cuantas(campo)}/{botellas.length} en Sí
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function OrdenCard({
  orden,
  onEditar,
  onCambiarBotella,
  onCambiarTodas,
  onAbrirBotella,
  onComprada,
  resaltarStock,
  onRastrear,
  rastreando,
  amarilla,
  solo,
}) {
  // "Ya lo compré": pide el número de orden (y proveedor si falta).
  const [comprando, setComprando] = useState(false);
  const [numero, setNumero] = useState("");
  const [prov, setProv] = useState(orden.proveedor || "");
  const [guardandoCompra, setGuardandoCompra] = useState(false);
  // Búsqueda por perfume/cliente: solo esas botellas, con opción de ver todas.
  const [verTodas, setVerTodas] = useState(false);
  const filtrando = !!solo && solo.size < orden.botellas.length && !verTodas;
  const botellasVisibles = filtrando ? orden.botellas.filter((b) => solo.has(b.id)) : orden.botellas;
  // Ganancia de toda la orden, también de las que aún no se venden (con su
  // precio de venta capturado). Abajo dice cuánto es de las que faltan.
  const conGanancia = orden.botellas.filter((b) => ganancia(b) !== null);
  const gananciaOrden = conGanancia.reduce((s, b) => s + ganancia(b), 0);
  const gananciaLibres = conGanancia.filter(enStock).reduce((s, b) => s + ganancia(b), 0);
  const llegaron = orden.botellas.filter((b) => b.en_mexico).length;
  const todasFinalizadas = orden.botellas.length > 0 && orden.botellas.every((b) => b.finalizada);
  // Para la skill "rastrear guías": qué guías de esta orden revisar y su link.
  const porRastrear = guiasPorRastrear(orden);
  const datosRastreo = porRastrear.length
    ? JSON.stringify(guiasDeOrden(orden).filter((g) => porRastrear.includes(g.guia)).map((g) => ({ guia: g.guia, url: g.url })))
    : undefined;

  return (
    <article
      data-orden={`${orden.proveedor} ${orden.orden}`.trim()}
      data-por-rastrear={datosRastreo}
      // Orden con todo pagado y entregado: toda la tarjeta en verde.
      className={`rounded-xl shadow-sm border overflow-hidden ${
        todasFinalizadas ? "bg-[#EEF6EA] border-green-300" : amarilla ? AMARILLO_ORDEN : "bg-white border-gray-200"
      }`}
    >
      <button
        type="button"
        onClick={onEditar}
        className={`w-full text-left p-3 sm:p-4 ${
          todasFinalizadas ? "hover:bg-[#E2F0DC]" : amarilla ? "hover:bg-[#FFEDBD]" : "hover:bg-gray-50"
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-semibold text-gray-900 truncate">
              {orden.proveedor || "Sin proveedor"}
              {orden.orden && <span className="text-gray-500 font-normal"> · #{orden.orden}</span>}
            </p>
            {todasFinalizadas && <BadgeFinalizada />}
            {orden.por_comprar && (
              <span className="inline-block px-2 py-0.5 rounded-md text-xs font-semibold bg-orange-100 text-orange-800 border border-orange-300">
                🛒 Por comprar
              </span>
            )}
            <p className="text-xs text-gray-500">
              {fechaTexto(orden.fecha)}
              {orden.tipo_cambio ? ` · TC ${Number(orden.tipo_cambio).toFixed(2)}` : ""}
              {!orden.por_comprar && ` · llegaron ${llegaron}/${orden.botellas.length}`}
            </p>
          </div>
          {conGanancia.length > 0 && (
            <div className="text-right shrink-0">
              <p className={`font-bold ${gananciaOrden >= 0 ? "text-green-700" : "text-red-600"}`}>{$(gananciaOrden)}</p>
              <p className="text-[11px] text-gray-500">ganancia</p>
              {gananciaLibres !== 0 && (
                <p className="text-[11px] text-gray-400">{$(gananciaLibres)} sin vender</p>
              )}
            </div>
          )}
        </div>
      </button>
      {orden.por_comprar && (
        <div className="px-3 sm:px-4 -mt-1 mb-2">
          {comprando ? (
            <form
              className="rounded-lg border border-orange-300 bg-orange-50 p-3 space-y-2"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!numero.trim()) return;
                setGuardandoCompra(true);
                try {
                  await onComprada({ numero: numero.trim(), proveedor: prov.trim() });
                } catch (err) {
                  alert(err.message || "No se pudo guardar.");
                  setGuardandoCompra(false);
                }
              }}
            >
              <p className="text-sm font-semibold text-gray-900">¿Ya lo compraste?</p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  list="libro-proveedores"
                  value={prov}
                  onChange={(e) => setProv(e.target.value)}
                  placeholder="Proveedor"
                  className={INPUT}
                />
                <input
                  autoFocus
                  value={numero}
                  onChange={(e) => setNumero(e.target.value)}
                  placeholder="Número de orden"
                  className={INPUT}
                />
              </div>
              <p className="text-xs text-gray-600">Fecha de compra: hoy, con el tipo de cambio de hoy.</p>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={guardandoCompra || !numero.trim()}
                  className="px-3 py-1.5 rounded-md bg-orange-600 text-white text-sm font-semibold disabled:opacity-50"
                >
                  {guardandoCompra ? "Guardando…" : "Guardar compra"}
                </button>
                <button
                  type="button"
                  onClick={() => setComprando(false)}
                  className="px-3 py-1.5 rounded-md border border-gray-300 bg-white text-sm text-gray-700"
                >
                  Cancelar
                </button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setComprando(true)}
              className="px-3 py-1.5 rounded-md bg-orange-600 text-white text-sm font-semibold"
            >
              🛒 Ya lo compré
            </button>
          )}
        </div>
      )}
      {filtrando && (
        <p className="px-3 sm:px-4 -mt-1 mb-1 text-xs text-gray-500">
          Mostrando {botellasVisibles.length} de {orden.botellas.length} botellas ·{" "}
          <button type="button" onClick={() => setVerTodas(true)} className="text-[#A47E3B] font-semibold underline">
            Ver todas
          </button>
        </p>
      )}
      {!orden.por_comprar && onCambiarTodas && orden.botellas.filter((b) => !b.finalizada).length > 1 && (
        <TodaLaOrden botellas={orden.botellas.filter((b) => !b.finalizada)} onCambiar={onCambiarTodas} />
      )}
      {(() => {
        const grupos = gruposPorGuia({ ...orden, botellas: botellasVisibles });
        const varios = grupos.length > 1;
        const sinGuias = !listaGuias(orden.guias).length;
        return grupos.map((grupo, gi) => (
          <section key={gi} className={varios ? "border-t border-gray-200 mt-1" : ""}>
            <div className={`px-3 sm:px-4 ${varios ? "pt-2.5" : "-mt-1"}`}>
              {grupo.pendiente ? (
                <p className="inline-flex items-center gap-1 text-xs font-semibold text-gray-600 bg-gray-100 rounded-md px-2 py-1">
                  <Package size={13} /> Aún no se envía
                </p>
              ) : grupo.guias.length ? (
                <>
                  <AvisoEntrega
                    info={infoGuia(orden, grupo.guias[grupo.guias.length - 1])}
                    botellas={grupo.botellas.length ? grupo.botellas : orden.botellas}
                  />
                  <EstadoRastreo orden={orden} guias={grupo.guias} onRastrear={onRastrear} rastreando={rastreando} />
                  <GuiasLinks orden={orden} solo={grupo.guias} />
                </>
              ) : (
                sinGuias &&
                !orden.por_comprar &&
                orden.botellas.some((b) => !b.en_mexico && !b.finalizada) && (
                  <button
                    type="button"
                    onClick={onEditar}
                    className="mt-2 inline-flex items-center gap-1 text-xs text-[#A47E3B] font-semibold"
                  >
                    <Truck size={14} /> Agregar guía de rastreo
                  </button>
                )
              )}
            </div>
            <ul className="divide-y divide-black/10 border-t border-black/10 mt-2.5">
              {agruparIguales(grupo.botellas).flatMap(({ nombre, botellas: iguales }) => [
                // Mismo perfume varias veces: juntas, con cuántas son.
                iguales.length > 1 && (
                  <li key={`g-${nombre}`} className="px-3 sm:px-4 pt-2 pb-0.5 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                    {iguales[0].perfume} · {iguales.length}
                  </li>
                ),
                ...iguales.map((b) => (
                <BotellaFila
                  key={b.id}
                  b={b}
                  resaltarStock={resaltarStock}
                  todasFinalizadas={todasFinalizadas}
                  onCambiarBotella={onCambiarBotella}
                  onAbrir={() => onAbrirBotella(b.id)}
                  porComprar={!!orden.por_comprar}
                />
                )),
              ])}
            </ul>
          </section>
        ));
      })()}
    </article>
  );
}

/* ------------------------------------------------------------------ */

const botellaVacia = () => ({
  clave: Math.random().toString(36).slice(2),
  perfume: "",
  cliente: "",
  costo_usd: "",
  costo_mxn: "",
  importacion: "",
  venta: "",
  abierto: false,
  en_mexico: false,
  mxnAuto: true,
});

const redondear2 = (n) => Math.round(n * 100) / 100;

const TAMANOS_ML = [30, 50, 75, 100, 125];

/** Tamaño de la botella: 30, 50, 75, 100, 125 ml u otra medida. */
function SelectorTamano({ value, onChange }) {
  const v = value === "" || value === null || value === undefined ? null : Number(value);
  const [otra, setOtra] = useState(v !== null && !TAMANOS_ML.includes(v));
  return (
    <div className="col-span-2">
      <span className="text-sm font-medium text-gray-700">Tamaño</span>
      <div className="mt-1 flex flex-wrap items-center gap-1.5">
        {TAMANOS_ML.map((ml) => (
          <button
            key={ml}
            type="button"
            onClick={() => {
              setOtra(false);
              onChange(v === ml ? null : ml);
            }}
            className={`px-2.5 py-1.5 rounded-md border text-sm ${
              v === ml && !otra ? "bg-[#A47E3B] border-[#A47E3B] text-white font-semibold" : "bg-white border-gray-300 text-gray-700"
            }`}
          >
            {ml} ml
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            setOtra(true);
            if (TAMANOS_ML.includes(v)) onChange(null);
          }}
          className={`px-2.5 py-1.5 rounded-md border text-sm ${
            otra ? "bg-[#A47E3B] border-[#A47E3B] text-white font-semibold" : "bg-white border-gray-300 text-gray-700"
          }`}
        >
          Otra
        </button>
        {otra && (
          <input
            inputMode="decimal"
            autoFocus
            value={v ?? ""}
            onChange={(e) => {
              const t = e.target.value.replace(/[^\d.]/g, "");
              onChange(t === "" ? null : Number(t));
            }}
            placeholder="ml"
            aria-label="Otro tamaño en ml"
            className="w-20 border border-gray-300 rounded-md px-2 py-1.5 text-base sm:text-sm"
          />
        )}
      </div>
    </div>
  );
}

function Campo({ etiqueta, children, className = "" }) {
  return (
    <label className={`block ${className}`}>
      <span className="block text-xs font-medium text-gray-600 mb-1">{etiqueta}</span>
      {children}
    </label>
  );
}

const INPUT =
  "w-full border border-gray-300 rounded-md px-2.5 py-2 text-base sm:text-sm focus:ring-2 focus:ring-[#A47E3B] focus:outline-none";

function EditorOrden({ inicial, onCerrar, onGuardado }) {
  const nueva = !inicial.id;
  const [orden, setOrden] = useState(() => ({
    id: inicial.id,
    proveedor: inicial.proveedor || "",
    orden: inicial.orden || "",
    fecha: inicial.fecha || hoyISO(),
    tipo_cambio: inicial.tipo_cambio ?? "",
    guias: inicial.guias || "",
    paqueteria: inicial.paqueteria || "",
    notas: inicial.notas || "",
    // Nueva sin número de orden = anotación de un pedido que aún no compras.
    por_comprar: inicial.id ? !!inicial.por_comprar : true,
    entrega_estimada: inicial.entrega_estimada || "",
    // Fecha estimada por guía. Órdenes de antes: la fecha general para todas.
    entregas: (() => {
      const e = { ...(inicial.entregas || {}) };
      for (const g of listaGuias(inicial.guias))
        if (!e[g] && inicial.entrega_estimada && !Object.keys(inicial.entregas || {}).length)
          e[g] = {
            fecha: inicial.entrega_estimada,
            estado: inicial.estado_rastreo || undefined,
            entregado: inicial.rastreo_entregado || undefined,
          };
      return e;
    })(),
  }));
  const [botellas, setBotellas] = useState(() =>
    inicial.botellas?.length
      ? // En orden A-Z por perfume (al guardar, la orden queda así).
        [...inicial.botellas].sort(compararPerfume).map((b) => ({
          ...b,
          clave: String(b.id),
          costo_usd: b.costo_usd ?? "",
          costo_mxn: b.costo_mxn ?? "",
          importacion: b.importacion ?? "",
          venta: b.venta ?? "",
          // Pesos calculados solos solo si coinciden con dólares × tipo de cambio.
          mxnAuto:
            b.costo_mxn === null ||
            (inicial.tipo_cambio && b.costo_usd && Math.abs(b.costo_usd * inicial.tipo_cambio - b.costo_mxn) < 0.5),
        }))
      : [botellaVacia()],
  );
  const [buscandoTC, setBuscandoTC] = useState(false);
  const [avisoTC, setAvisoTC] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [confirmarBorrar, setConfirmarBorrar] = useState(false);
  const tcPedido = useRef(false);

  const tc = aNumero(orden.tipo_cambio);

  const buscarTC = async (fecha) => {
    setBuscandoTC(true);
    setAvisoTC("");
    const v = await tipoCambioDelDia(fecha);
    setBuscandoTC(false);
    if (v) {
      cambiarTC(v);
      setAvisoTC(`Tipo de cambio del ${fechaTexto(fecha)} (Banco Central Europeo). Puedes cambiarlo.`);
    } else setAvisoTC("No se pudo obtener el tipo de cambio. Escríbelo tú.");
  };

  // Sin tipo de cambio (orden nueva, o una que se guardó sin él porque la
  // consulta falló): se busca el del día de la compra al abrir. Si ya tiene,
  // se queda fijo.
  useEffect(() => {
    if (!orden.por_comprar && !tcPedido.current && !orden.tipo_cambio && orden.fecha) {
      tcPedido.current = true;
      buscarTC(orden.fecha);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cambiarTC = (valor) => {
    setOrden((o) => ({ ...o, tipo_cambio: valor }));
    const t = aNumero(valor);
    if (t)
      setBotellas((bs) =>
        bs.map((b) =>
          b.mxnAuto && aNumero(b.costo_usd) !== null ? { ...b, costo_mxn: redondear2(aNumero(b.costo_usd) * t) } : b,
        ),
      );
  };

  const cambiarB = (clave, cambios) =>
    setBotellas((bs) =>
      bs.map((b) => {
        if (b.clave !== clave) return b;
        const n = { ...b, ...cambios };
        if ("costo_usd" in cambios && n.mxnAuto && tc && aNumero(n.costo_usd) !== null)
          n.costo_mxn = redondear2(aNumero(n.costo_usd) * tc);
        return n;
      }),
    );


  const todas = (campo, valor) => setBotellas((bs) => bs.map((b) => ({ ...b, [campo]: valor })));

  const guiasDetectadas = listaGuias(orden.guias).map((g) => ({
    g,
    clave: orden.paqueteria || detectarPaqueteria(g),
  }));

  const guardar = async () => {
    if (!botellas.some((b) => b.perfume.trim())) {
      alert("Agrega al menos una botella con su perfume.");
      return;
    }
    setGuardando(true);
    try {
      // Último intento: si sigue sin tipo de cambio, se busca antes de guardar
      // y se calculan los pesos de las botellas que tienen dólares.
      let t = aNumero(orden.tipo_cambio);
      if (!t && !orden.por_comprar && orden.fecha) t = await tipoCambioDelDia(orden.fecha);
      const id = await guardarOrden({
        ...orden,
        tipo_cambio: t || orden.tipo_cambio,
        botellas: botellas.map((b) => {
          const usd = aNumero(b.costo_usd);
          const mxn = aNumero(b.costo_mxn);
          return {
            ...b,
            costo_usd: usd,
            costo_mxn: mxn === null && t && usd !== null ? redondear2(usd * t) : mxn,
            importacion: aNumero(b.importacion),
            venta: aNumero(b.venta),
          };
        }),
      });
      await onGuardado(id);
    } catch (e) {
      console.error(e);
      alert("No se pudo guardar. Revisa tu conexión e intenta de nuevo.");
      setGuardando(false);
    }
  };

  const borrar = async () => {
    setGuardando(true);
    try {
      await borrarOrden(orden.id);
      await onGuardado();
    } catch {
      alert("No se pudo borrar.");
      setGuardando(false);
    }
  };

  const totales = botellas.reduce(
    (t, b) => {
      const x = { cliente: b.cliente, costo_mxn: aNumero(b.costo_mxn), importacion: aNumero(b.importacion), venta: aNumero(b.venta) };
      t.costo += x.costo_mxn ? costoTotal(x) : 0;
      t.venta += b.cliente.trim() ? ventaEfectiva(x) : 0; // lo tuyo cuenta al costo
      const g = ganancia(x);
      if (g !== null && b.cliente.trim()) t.ganancia += g;
      return t;
    },
    { costo: 0, venta: 0, ganancia: 0 },
  );

  return (
    <div className="fixed inset-0 z-40 bg-black/40 flex sm:items-center sm:justify-center">
      <div className="bg-gray-50 w-full sm:max-w-3xl sm:rounded-xl sm:max-h-[92vh] h-full sm:h-auto flex flex-col">
        <div className="flex items-center justify-between px-4 py-3 border-b bg-white sm:rounded-t-xl">
          <h2 className="font-bold text-gray-900">{nueva ? "Nueva orden" : "Editar orden"}</h2>
          <button onClick={onCerrar} aria-label="Cerrar" className="p-2 -mr-2">
            <X size={22} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
          <section className="grid grid-cols-2 gap-3">
            <Campo etiqueta="Proveedor" className="col-span-2 sm:col-span-1">
              <input
                list="libro-proveedores"
                value={orden.proveedor}
                onChange={(e) => setOrden({ ...orden, proveedor: e.target.value })}
                className={INPUT}
              />
            </Campo>
            <Campo etiqueta="Número de orden" className="col-span-2 sm:col-span-1">
              <input
                value={orden.orden}
                onChange={(e) => {
                  const numero = e.target.value;
                  // Con número de orden ya está comprada: deja de ser "por comprar".
                  setOrden({ ...orden, orden: numero, ...(numero.trim() ? { por_comprar: false } : {}) });
                  if (numero.trim() && orden.por_comprar && !orden.tipo_cambio && !tcPedido.current) {
                    tcPedido.current = true;
                    buscarTC(orden.fecha);
                  }
                }}
                className={INPUT}
              />
            </Campo>
            <label className="col-span-2 flex items-center gap-2 text-sm rounded-md border border-orange-300 bg-orange-50 px-3 py-2">
              <input
                type="checkbox"
                checked={!!orden.por_comprar}
                onChange={(e) => setOrden({ ...orden, por_comprar: e.target.checked })}
                className="w-5 h-5 accent-orange-600"
              />
              🛒 Todavía no lo compro (por comprar)
            </label>
            <Campo etiqueta={orden.por_comprar ? "Fecha en que lo anotaste" : "Fecha de compra"}>
              <input
                type="date"
                value={orden.fecha || ""}
                onChange={(e) => setOrden({ ...orden, fecha: e.target.value })}
                className={INPUT}
              />
            </Campo>
            <Campo etiqueta="Tipo de cambio (fijo)">
              <input
                inputMode="decimal"
                value={orden.tipo_cambio}
                onChange={(e) => cambiarTC(e.target.value)}
                placeholder="17.50"
                className={INPUT}
              />
            </Campo>
            <div className="col-span-2 -mt-1 text-xs text-gray-500">
              {buscandoTC ? (
                "Buscando el tipo de cambio de ese día…"
              ) : (
                <>
                  {avisoTC || "Se guarda con la orden y no cambia aunque el dólar cambie."}{" "}
                  <button
                    type="button"
                    onClick={() => buscarTC(orden.fecha)}
                    className="text-[#A47E3B] font-semibold underline"
                  >
                    Usar el del {fechaTexto(orden.fecha)}
                  </button>
                </>
              )}
            </div>
          </section>

          <section className="bg-white rounded-lg border border-gray-200 p-3 space-y-2">
            <Campo etiqueta="Guías de rastreo (una por renglón; número o link)">
              <textarea
                value={orden.guias}
                onChange={(e) => {
                  setOrden({ ...orden, guias: e.target.value });
                  // Con guía escrita, todas las botellas quedan "Con guía".
                  // Las botellas que van en una guía quedan "Con guía" (no las de "aún no se envía").
                  if (listaGuias(e.target.value).length)
                    setBotellas((bs) => bs.map((b) => (b.guia === "" ? b : { ...b, abierto: true })));
                }}
                rows={2}
                placeholder="Ej. 1Z999AA10123456784"
                className={INPUT}
              />
            </Campo>
            {guiasDetectadas.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {guiasDetectadas.map(({ g, clave }) => (
                  <span key={g} className="text-xs text-gray-600">
                    <span
                      className={`px-1.5 py-0.5 rounded font-bold ${
                        (PAQUETERIAS[clave] || PAQUETERIAS.OTRA).color
                      }`}
                    >
                      {clave ? PAQUETERIAS[clave].nombre : "¿?"}
                    </span>{" "}
                    {g.length > 26 ? `${g.slice(0, 26)}…` : g}
                  </span>
                ))}
              </div>
            )}
            <Campo etiqueta="Paquetería">
              <select
                value={orden.paqueteria}
                onChange={(e) => setOrden({ ...orden, paqueteria: e.target.value })}
                className={INPUT}
              >
                <option value="">Detectar sola por el número</option>
                {Object.entries(PAQUETERIAS).map(([k, p]) => (
                  <option key={k} value={k}>
                    {p.nombre}
                  </option>
                ))}
              </select>
            </Campo>
            {guiasDetectadas.length > 0 && (
              <div className="space-y-2 pt-1">
                <p className="text-xs font-medium text-gray-600">Entrega estimada de cada guía (la que dice el rastreo; si ya se entregó, esa fecha y "Ya llegó")</p>
                {guiasDetectadas.map(({ g, clave }) => (
                  <div key={g} className="flex items-center gap-2">
                    <span
                      className={`shrink-0 px-1.5 py-0.5 rounded text-xs font-bold ${(PAQUETERIAS[clave] || PAQUETERIAS.OTRA).color}`}
                    >
                      {clave ? PAQUETERIAS[clave].nombre : "¿?"}
                    </span>
                    <span className="text-xs text-gray-600 truncate flex-1 min-w-0">{g}</span>
                    <input
                      type="date"
                      aria-label={`Entrega estimada de ${g}`}
                      value={orden.entregas?.[g]?.fecha || ""}
                      onChange={(e) =>
                        setOrden((o) => ({
                          ...o,
                          entregas: { ...o.entregas, [g]: { ...(o.entregas?.[g] || {}), fecha: e.target.value } },
                        }))
                      }
                      className="border border-gray-300 rounded-md px-2 py-1.5 text-base sm:text-sm w-40 shrink-0"
                    />
                    {/* El rastreo ya marca entregado: la fecha queda como la de entrega. */}
                    <label className="flex items-center gap-1 text-xs text-gray-700 shrink-0 cursor-pointer">
                      <input
                        type="checkbox"
                        aria-label={`Ya llegó ${g}`}
                        checked={!!orden.entregas?.[g]?.entregado}
                        onChange={(e) =>
                          setOrden((o) => ({
                            ...o,
                            entregas: {
                              ...o.entregas,
                              [g]: { ...(o.entregas?.[g] || {}), entregado: e.target.checked || undefined },
                            },
                          }))
                        }
                      />
                      Ya llegó
                    </label>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section>
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-semibold text-gray-900">Botellas ({botellas.length})</h3>
              <div className="flex gap-1.5 text-xs">
                <button type="button" onClick={() => todas("abierto", true)} className="px-2 py-1 rounded border bg-white">
                  Todas con guía
                </button>
                <button
                  type="button"
                  onClick={() => setBotellas((bs) => bs.map((b) => ({ ...b, en_mexico: true, abierto: true })))}
                  className="px-2 py-1 rounded border bg-white"
                >
                  Todas en México
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {botellas.map((b, i) => {
                const x = { cliente: b.cliente, costo_mxn: aNumero(b.costo_mxn), importacion: aNumero(b.importacion), venta: aNumero(b.venta) };
                const g = ganancia(x);
                return (
                  <div
                    key={b.clave}
                    className={`rounded-lg border p-3 ${b.finalizada ? "bg-[#EEF6EA] border-green-300" : "bg-white border-gray-200"}`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-semibold text-gray-500">Botella {i + 1}</span>
                      {b.finalizada && (
                        <span className="flex items-center gap-2">
                          <BadgeFinalizada />
                          <button
                            type="button"
                            onClick={() => cambiarB(b.clave, { finalizada: false })}
                            className="text-xs text-gray-600 underline"
                          >
                            Reabrir
                          </button>
                        </span>
                      )}
                      <span className="flex items-center gap-1">
                        {/* Copiar: otra igual justo abajo (mismo perfume, costo, venta y guía; sin cliente). */}
                        <button
                          type="button"
                          onClick={() =>
                            setBotellas((bs) => {
                              const i = bs.findIndex((y) => y.clave === b.clave);
                              const copia = {
                                ...b,
                                id: undefined,
                                clave: Math.random().toString(36).slice(2),
                                cliente: "",
                                fecha_venta: "",
                                finalizada: false,
                                notas: "",
                              };
                              return [...bs.slice(0, i + 1), copia, ...bs.slice(i + 1)];
                            })
                          }
                          className="flex items-center gap-1 px-2 py-1 rounded-md border border-gray-300 text-xs text-gray-700 hover:border-[#A47E3B]"
                          aria-label="Copiar botella"
                        >
                          <Copy size={14} /> Copiar
                        </button>
                        {botellas.length > 1 && !b.finalizada && (
                          <button
                            type="button"
                            onClick={() => setBotellas((bs) => bs.filter((y) => y.clave !== b.clave))}
                            className="p-1 text-gray-400 hover:text-red-600"
                            aria-label="Quitar botella"
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </span>
                    </div>
                    {/* Finalizada = ya no se cambia nada (se puede reabrir arriba). */}
                    <fieldset disabled={b.finalizada} className="disabled:opacity-70">
                    <div className="grid grid-cols-2 gap-2.5">
                      {guiasDetectadas.length > 0 && (
                        <Campo etiqueta="Va en la guía" className="col-span-2">
                          <select
                            value={b.guia === "" ? "__pendiente" : b.guia && guiasDetectadas.some((x) => x.g === b.guia) ? b.guia : "__orden"}
                            onChange={(e) => {
                              const v = e.target.value;
                              const guia = v === "__pendiente" ? "" : v === "__orden" ? null : v;
                              cambiarB(b.clave, { guia, abierto: guia !== "" });
                            }}
                            className={INPUT}
                          >
                            <option value="__orden">
                              {guiasDetectadas.length === 1
                                ? `La de la orden (${guiasDetectadas[0].g.slice(-8)})`
                                : "Sin asignar (todas las de la orden)"}
                            </option>
                            {guiasDetectadas.length > 1 &&
                              guiasDetectadas.map(({ g, clave }) => (
                                <option key={g} value={g}>
                                  {clave ? PAQUETERIAS[clave].nombre : "Guía"} …{g.slice(-8)}
                                </option>
                              ))}
                            <option value="__pendiente">Aún no se envía</option>
                          </select>
                        </Campo>
                      )}
                      <Campo etiqueta="Perfume" className="col-span-2">
                        <input
                          list="libro-perfumes"
                          value={b.perfume}
                          onChange={(e) => cambiarB(b.clave, { perfume: e.target.value })}
                          className={INPUT}
                        />
                      </Campo>
                      <SelectorTamano value={b.ml} onChange={(ml) => cambiarB(b.clave, { ml })} />
                      <Campo etiqueta="Cliente (vacío = stock)" className="col-span-2">
                        <input
                          list="libro-clientes"
                          value={b.cliente}
                          onChange={(e) => {
                            const cliente = e.target.value;
                            // Al ponerle cliente, se vendió hoy (se puede corregir abajo).
                            cambiarB(b.clave, {
                              cliente,
                              fecha_venta: cliente.trim() ? b.fecha_venta || hoyISO() : "",
                            });
                          }}
                          className={INPUT}
                        />
                      </Campo>
                      {b.cliente.trim() && (
                        <Campo etiqueta="Fecha de venta" className="col-span-2">
                          <input
                            type="date"
                            value={b.fecha_venta || ""}
                            onChange={(e) => cambiarB(b.clave, { fecha_venta: e.target.value })}
                            className={INPUT}
                          />
                        </Campo>
                      )}
                      <Campo etiqueta="Costo en dólares">
                        <input
                          inputMode="decimal"
                          value={b.costo_usd}
                          onChange={(e) => cambiarB(b.clave, { costo_usd: e.target.value })}
                          className={INPUT}
                        />
                      </Campo>
                      <Campo etiqueta={b.mxnAuto && tc ? `Pesos (× ${tc})` : "Pesos cobrados"}>
                        <input
                          inputMode="decimal"
                          value={b.costo_mxn}
                          onChange={(e) => cambiarB(b.clave, { costo_mxn: e.target.value, mxnAuto: false })}
                          className={INPUT}
                        />
                      </Campo>
                      <Campo etiqueta="Importación">
                        <input
                          inputMode="decimal"
                          value={b.importacion}
                          onChange={(e) => cambiarB(b.clave, { importacion: e.target.value })}
                          className={INPUT}
                        />
                      </Campo>
                      <Campo etiqueta={esPropia(b) ? "Venta (tuya = costo)" : "Venta"}>
                        {esPropia(b) ? (
                          <input readOnly value={ventaPropia(b)} className={`${INPUT} bg-gray-100 text-gray-600`} />
                        ) : (
                          <input
                            inputMode="decimal"
                            value={b.venta}
                            onChange={(e) => cambiarB(b.clave, { venta: e.target.value })}
                            className={INPUT}
                          />
                        )}
                      </Campo>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 mt-2.5">
                      <Interruptor
                        activo={b.abierto}
                        etiqueta="Con guía"
                        onClick={() => cambiarB(b.clave, { abierto: !b.abierto })}
                      />
                      {!b.en_mexico && (
                        <Interruptor
                          activo={!!b.en_texas}
                          etiqueta="En Texas"
                          onClick={() => cambiarB(b.clave, cambioTexas(b))}
                        />
                      )}
                      <Interruptor
                        activo={b.en_mexico}
                        etiqueta="En México"
                        onClick={() => cambiarB(b.clave, b.en_mexico ? { en_mexico: false } : { en_mexico: true, abierto: true })}
                      />
                      {!b.finalizada && b.cliente.trim() && b.abierto && b.en_mexico && (
                        <button
                          type="button"
                          onClick={() => cambiarB(b.clave, { finalizada: true })}
                          className="px-2 py-1 rounded-md text-xs font-semibold border border-green-600 text-green-700 bg-white"
                        >
                          ✓ Pagada y entregada
                        </button>
                      )}
                      <span className="ml-auto text-xs text-gray-600">
                        {x.costo_mxn ? `Costo ${$(costoTotal(x))}` : ""}
                        {g !== null && (
                          <b className={g >= 0 ? "text-green-700" : "text-red-600"}>
                            {" "}
                            · {g >= 0 ? "+" : ""}
                            {$(g)} ({Math.round((g / x.costo_mxn) * 100)}%)
                          </b>
                        )}
                      </span>
                    </div>
                    </fieldset>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() =>
                setBotellas((bs) => {
                  const ultima = bs[bs.length - 1];
                  // La nueva copia abierto / en México de la anterior (suelen ir iguales).
                  return [...bs, { ...botellaVacia(), abierto: !!ultima?.abierto, en_texas: !!ultima?.en_texas, en_mexico: !!ultima?.en_mexico }];
                })
              }
              className="mt-3 w-full py-2.5 rounded-lg border-2 border-dashed border-[#A47E3B] text-[#A47E3B] font-semibold text-sm"
            >
              + Agregar botella
            </button>


          </section>

          <Campo etiqueta="Notas">
            <textarea
              value={orden.notas}
              onChange={(e) => setOrden({ ...orden, notas: e.target.value })}
              rows={2}
              className={INPUT}
            />
          </Campo>

          {!nueva && (
            <div className="pt-2">
              {confirmarBorrar ? (
                <div className="flex items-center gap-2 text-sm">
                  <span>¿Borrar la orden y sus {botellas.length} botellas?</span>
                  <button onClick={borrar} className="px-3 py-1.5 rounded bg-red-600 text-white">
                    Sí, borrar
                  </button>
                  <button onClick={() => setConfirmarBorrar(false)} className="px-3 py-1.5 rounded border">
                    No
                  </button>
                </div>
              ) : (
                <button onClick={() => setConfirmarBorrar(true)} className="text-sm text-red-600 underline">
                  Borrar esta orden
                </button>
              )}
            </div>
          )}
        </div>

        <div className="border-t bg-white px-4 py-3 sm:rounded-b-xl">
          <div className="flex justify-between text-xs text-gray-600 mb-2">
            <span>Costo {$(totales.costo)}</span>
            <span>Venta {$(totales.venta)}</span>
            <span className={totales.ganancia >= 0 ? "text-green-700 font-semibold" : "text-red-600 font-semibold"}>
              Ganancia {$(totales.ganancia)}
            </span>
          </div>
          <button
            onClick={guardar}
            disabled={guardando}
            className="w-full py-3 rounded-lg bg-[#A47E3B] text-white font-semibold disabled:opacity-50"
          >
            {guardando ? "Guardando…" : "Guardar orden"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function ListaCajas({ cajas, libro, onNueva, onAbrir }) {
  const porCaja = useMemo(() => {
    const m = new Map();
    for (const o of libro) for (const b of o.botellas) if (b.caja_id) m.set(b.caja_id, (m.get(b.caja_id) || 0) + 1);
    return m;
  }, [libro]);
  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={onNueva}
        className="w-full py-2.5 rounded-lg border-2 border-dashed border-[#A47E3B] text-[#A47E3B] font-semibold text-sm flex items-center justify-center gap-2"
      >
        <Package size={18} /> Llegó una caja
      </button>
      {!cajas.length && (
        <p className="bg-white rounded-xl p-6 text-center text-sm text-gray-600">
          Aún no hay cajas. Cuando te llegue un paquete con perfumes de varias órdenes, toca <b>Llegó una caja</b>,
          marca los perfumes que trajo y escribe lo que costó la importación: se reparte parejo entre todos.
        </p>
      )}
      {cajas.map((c, i) => {
        const n = porCaja.get(c.id) || 0;
        return (
          <button
            key={c.id}
            type="button"
            onClick={() => onAbrir(c)}
            className={`w-full text-left rounded-xl border shadow-sm p-3 sm:p-4 ${i % 2 ? AMARILLO_ORDEN : "bg-white border-gray-200"}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold text-gray-900 flex items-center gap-1.5">
                  <Package size={16} className="text-[#A47E3B]" /> Caja del {fechaTexto(c.fecha)}
                </p>
                {c.notas && <p className="text-xs text-gray-600 truncate">{c.notas}</p>}
              </div>
              <div className="text-right shrink-0">
                <p className="font-bold text-gray-900">{$(c.costo)}</p>
                <p className="text-xs text-gray-500">
                  {n} perfume{n === 1 ? "" : "s"}
                  {n ? ` · ${formatPrecioDec(Number(c.costo) / n)} c/u` : ""}
                </p>
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}

// Llegó una caja: marcar los perfumes que trajo y repartir la importación.
function EditorCaja({ inicial, libro, onCerrar, onGuardado }) {
  const nueva = !inicial.id;
  const [fecha, setFecha] = useState(inicial.fecha || hoyISO());
  const [costo, setCosto] = useState(inicial.costo ?? "");
  const [notas, setNotas] = useState(inicial.notas || "");
  const [sel, setSel] = useState(() => {
    const s = new Set();
    if (inicial.id) for (const o of libro) for (const b of o.botellas) if (b.caja_id === inicial.id) s.add(b.id);
    return s;
  });
  const [busqueda, setBusqueda] = useState("");
  const [verLlegadas, setVerLlegadas] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [confirmarBorrar, setConfirmarBorrar] = useState(false);

  // Perfumes que pueden venir en la caja: los que no han llegado (o ya están en
  // esta caja). Con "ver también las que ya marcaste en México", también esas.
  const ordenes = useMemo(() => {
    const q = normalizarTexto(busqueda.trim());
    return libro
      .map((o) => {
        const coincideOrden = q && normalizarTexto(`${o.proveedor} ${o.orden} ${o.guias}`).includes(q);
        const botellas = o.botellas.filter((b) => {
          if (o.por_comprar) return false;
          if (b.caja_id && b.caja_id !== inicial.id) return false;
          const posible = b.caja_id === inicial.id || (!b.finalizada && (verLlegadas || !b.en_mexico));
          if (!posible) return false;
          // Al buscar solo salen los que coinciden (los ya marcados siguen marcados).
          return !q || coincideOrden || normalizarTexto(`${b.perfume} ${b.cliente}`).includes(q);
        });
        return { ...o, botellas };
      })
      .filter((o) => o.botellas.length);
  }, [libro, busqueda, verLlegadas, inicial.id]);
  const visibles = new Set(ordenes.flatMap((o) => o.botellas.map((b) => b.id)));
  const marcadosOcultos = [...sel].filter((id) => !visibles.has(id)).length;

  const n = sel.size;
  const total = aNumero(costo) || 0;
  const porPerfume = n ? total / n : 0;

  const alternar = (ids, marcar) =>
    setSel((s) => {
      const x = new Set(s);
      for (const id of ids) marcar ? x.add(id) : x.delete(id);
      return x;
    });

  const guardar = async () => {
    if (!n) return alert("Marca los perfumes que llegaron en la caja.");
    setGuardando(true);
    try {
      await guardarCaja({ id: inicial.id, fecha, costo: total, notas, botellas: [...sel] });
      await onGuardado();
    } catch (e) {
      console.error(e);
      alert("No se pudo guardar la caja. ¿Ya corriste el SQL de libro-botellas.sql?");
      setGuardando(false);
    }
  };

  const borrar = async () => {
    setGuardando(true);
    try {
      await borrarCaja(inicial.id);
      await onGuardado();
    } catch {
      alert("No se pudo borrar la caja.");
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-black/40 flex sm:items-center sm:justify-center">
      <div className="bg-gray-50 w-full sm:max-w-2xl sm:rounded-xl sm:max-h-[92vh] h-full sm:h-auto flex flex-col">
        <div className="flex items-center justify-between px-4 py-3 border-b bg-white sm:rounded-t-xl">
          <h2 className="font-bold text-gray-900 flex items-center gap-2">
            <Package size={18} className="text-[#A47E3B]" /> {nueva ? "Llegó una caja" : "Editar caja"}
          </h2>
          <button onClick={onCerrar} aria-label="Cerrar" className="p-2 -mr-2">
            <X size={22} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="Fecha en que llegó">
              <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className={INPUT} />
            </Campo>
            <Campo etiqueta="Costo de importación de la caja">
              <input
                inputMode="decimal"
                value={costo}
                onChange={(e) => setCosto(e.target.value)}
                placeholder="Ej. 3000"
                className={INPUT}
              />
            </Campo>
            <Campo etiqueta="Notas (guía del casillero, etc.)" className="col-span-2">
              <input value={notas} onChange={(e) => setNotas(e.target.value)} className={INPUT} />
            </Campo>
          </div>

          <div>
            <p className="font-semibold text-gray-900 mb-2">¿Qué perfumes trajo?</p>
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar perfume, orden, proveedor…"
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-gray-300 text-base sm:text-sm"
              />
            </div>
            <label className="flex items-center gap-2 mt-2 text-xs text-gray-600">
              <input type="checkbox" checked={verLlegadas} onChange={(e) => setVerLlegadas(e.target.checked)} />
              Ver también las que ya marqué "En México"
            </label>
          </div>

          {busqueda.trim() && marcadosOcultos > 0 && (
            <p className="text-xs text-gray-600 bg-white border border-gray-200 rounded-md px-3 py-2">
              Tienes {marcadosOcultos} perfume{marcadosOcultos === 1 ? "" : "s"} marcado{marcadosOcultos === 1 ? "" : "s"} que no
              salen en esta búsqueda; siguen marcados.{" "}
              <button type="button" onClick={() => setBusqueda("")} className="text-[#A47E3B] font-semibold underline">
                Ver todos
              </button>
            </p>
          )}
          {!ordenes.length && (
            <p className="text-sm text-gray-500 text-center py-6">No hay perfumes pendientes de llegar con esa búsqueda.</p>
          )}
          <div className="space-y-2">
            {ordenes.map((o, i) => {
              const ids = o.botellas.map((b) => b.id);
              const todas = ids.every((id) => sel.has(id));
              const algunas = !todas && ids.some((id) => sel.has(id));
              return (
                <div key={o.id} className={`rounded-lg border ${i % 2 ? AMARILLO_ORDEN : "bg-white border-gray-200"}`}>
                  <label className="flex items-center gap-3 px-3 py-2.5 border-b border-black/10 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={todas}
                      ref={(el) => el && (el.indeterminate = algunas)}
                      onChange={() => alternar(ids, !todas)}
                      className="w-5 h-5 accent-[#A47E3B]"
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-gray-900 truncate">
                        {o.proveedor || "Sin proveedor"}
                        {o.orden ? <span className="font-normal text-gray-500"> · #{o.orden}</span> : null}
                      </span>
                      <span className="block text-xs text-gray-500">
                        {fechaTexto(o.fecha)} · {ids.length} perfume{ids.length === 1 ? "" : "s"}
                      </span>
                    </span>
                  </label>
                  <ul className="divide-y divide-black/5">
                    {o.botellas.map((b) => (
                      <li key={b.id}>
                        <label className="flex items-center gap-3 px-3 py-2 pl-6 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={sel.has(b.id)}
                            onChange={() => alternar([b.id], !sel.has(b.id))}
                            className="w-5 h-5 accent-[#A47E3B]"
                          />
                          <span className="min-w-0 text-sm text-gray-900 flex-1">
                            {b.perfume}
                            {b.cliente && <span className="text-xs text-gray-500"> · {b.cliente}</span>}
                          </span>
                          {sel.has(b.id) && n > 0 && (
                            <span className="text-xs text-gray-500 shrink-0">{formatPrecioDec(porPerfume)}</span>
                          )}
                        </label>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>

          {!nueva && (
            <div className="pt-2">
              {confirmarBorrar ? (
                <div className="flex items-center gap-2 text-sm">
                  <span>¿Borrar la caja? Sus perfumes se quedan sin esta importación.</span>
                  <button onClick={borrar} className="px-3 py-1.5 rounded bg-red-600 text-white">
                    Sí
                  </button>
                  <button onClick={() => setConfirmarBorrar(false)} className="px-3 py-1.5 rounded border">
                    No
                  </button>
                </div>
              ) : (
                <button onClick={() => setConfirmarBorrar(true)} className="text-sm text-red-600 underline">
                  Borrar esta caja
                </button>
              )}
            </div>
          )}
        </div>

        <div className="border-t bg-white px-4 py-3 sm:rounded-b-xl">
          <p className="text-sm text-gray-700 mb-2 text-center">
            {n ? (
              <>
                {$(total)} ÷ {n} perfume{n === 1 ? "" : "s"} = <b>{formatPrecioDec(porPerfume)} cada uno</b>
              </>
            ) : (
              "Marca los perfumes que llegaron"
            )}
          </p>
          <button
            onClick={guardar}
            disabled={guardando || !n}
            className="w-full py-3 rounded-lg bg-[#A47E3B] text-white font-semibold disabled:opacity-50"
          >
            {guardando ? "Guardando…" : "Repartir y marcar En México"}
          </button>
        </div>
      </div>
    </div>
  );
}

// Detalle de UNA botella de una orden (se abre al tocar el perfume).
function EditorBotella({ orden, botella, caja, cajaN, onCerrar, onAbrirOrden, onGuardada, onBorrada }) {
  const tc = Number(orden.tipo_cambio) || null;
  const [b, setB] = useState(() => ({
    ...botella,
    costo_usd: botella.costo_usd ?? "",
    costo_mxn: botella.costo_mxn ?? "",
    importacion: botella.importacion ?? "",
    venta: botella.venta ?? "",
    fecha_venta: botella.fecha_venta || "",
    notas: botella.notas || "",
    mxnAuto:
      botella.costo_mxn === null ||
      (tc && botella.costo_usd && Math.abs(botella.costo_usd * tc - botella.costo_mxn) < 0.5),
  }));
  const [guardando, setGuardando] = useState(false);
  const [confirmarBorrar, setConfirmarBorrar] = useState(false);
  const guias = guiasDeOrden(orden);
  const cambiar = (c) =>
    setB((x) => {
      const n = { ...x, ...c };
      if ("costo_usd" in c && n.mxnAuto && tc && aNumero(n.costo_usd) !== null)
        n.costo_mxn = redondear2(aNumero(n.costo_usd) * tc);
      return n;
    });
  const x = { cliente: b.cliente, costo_mxn: aNumero(b.costo_mxn), importacion: aNumero(b.importacion), venta: aNumero(b.venta) };
  const g = ganancia(x);
  const tieneCliente = !!String(b.cliente || "").trim();
  const puedeFinalizar = tieneCliente && b.abierto && b.en_mexico;

  const guardar = async () => {
    if (!String(b.perfume || "").trim()) return alert("Escribe el perfume.");
    setGuardando(true);
    try {
      const limpia = {
        ...b,
        cliente: String(b.cliente || "").trim(),
        costo_usd: aNumero(b.costo_usd),
        costo_mxn: aNumero(b.costo_mxn),
        importacion: aNumero(b.importacion),
        venta: aNumero(b.venta),
        fecha_venta: String(b.cliente || "").trim() ? b.fecha_venta || null : null,
      };
      const nueva = await guardarBotella(limpia, orden);
      onGuardada({ ...limpia, ...(nueva || {}) });
    } catch (e) {
      console.error(e);
      alert("No se pudo guardar. Revisa tu conexión.");
      setGuardando(false);
    }
  };

  const borrar = async () => {
    setGuardando(true);
    try {
      await borrarBotella(b.id);
      onBorrada();
    } catch {
      alert("No se pudo quitar.");
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-black/40 flex sm:items-center sm:justify-center">
      <div className="bg-gray-50 w-full sm:max-w-lg sm:rounded-xl sm:max-h-[92vh] h-full sm:h-auto flex flex-col">
        <div className="flex items-start justify-between gap-3 px-4 py-3 border-b bg-white sm:rounded-t-xl">
          <div className="min-w-0">
            <h2 className="font-bold text-gray-900 truncate">{botella.perfume}</h2>
            <p className="text-xs text-gray-500 truncate">
              {orden.proveedor || "Sin proveedor"}
              {orden.orden ? ` · #${orden.orden}` : ""} · {fechaTexto(orden.fecha)}
            </p>
          </div>
          <button onClick={onCerrar} aria-label="Cerrar" className="p-2 -mr-2 shrink-0">
            <X size={22} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {b.finalizada && (
            <div className="flex items-center gap-2">
              <BadgeFinalizada />
              <button type="button" onClick={() => cambiar({ finalizada: false })} className="text-xs text-gray-600 underline">
                Reabrir
              </button>
            </div>
          )}
          <fieldset disabled={b.finalizada} className="space-y-4 disabled:opacity-70">
            <div className="grid grid-cols-2 gap-2.5">
              <Campo etiqueta="Perfume" className="col-span-2">
                <input
                  list="libro-perfumes"
                  value={b.perfume}
                  onChange={(e) => cambiar({ perfume: e.target.value })}
                  className={INPUT}
                />
              </Campo>
              <SelectorTamano value={b.ml} onChange={(ml) => cambiar({ ml })} />
              <Campo etiqueta="Cliente (vacío = stock)" className="col-span-2">
                <input
                  list="libro-clientes"
                  value={b.cliente}
                  onChange={(e) => {
                    const cliente = e.target.value;
                    cambiar({ cliente, fecha_venta: cliente.trim() ? b.fecha_venta || hoyISO() : "" });
                  }}
                  className={INPUT}
                />
              </Campo>
              {tieneCliente && (
                <Campo etiqueta="Fecha de venta" className="col-span-2">
                  <input
                    type="date"
                    value={b.fecha_venta || ""}
                    onChange={(e) => cambiar({ fecha_venta: e.target.value })}
                    className={INPUT}
                  />
                </Campo>
              )}
              <Campo etiqueta="Costo en dólares">
                <input inputMode="decimal" value={b.costo_usd} onChange={(e) => cambiar({ costo_usd: e.target.value })} className={INPUT} />
              </Campo>
              <Campo etiqueta={b.mxnAuto && tc ? `Pesos (× ${tc})` : "Pesos cobrados"}>
                <input
                  inputMode="decimal"
                  value={b.costo_mxn}
                  onChange={(e) => cambiar({ costo_mxn: e.target.value, mxnAuto: false })}
                  className={INPUT}
                />
              </Campo>
              <Campo etiqueta="Importación">
                <input inputMode="decimal" value={b.importacion} onChange={(e) => cambiar({ importacion: e.target.value })} className={INPUT} />
              </Campo>
              <Campo etiqueta={esPropia(b) ? "Venta (tuya = costo)" : "Venta"}>
                {/* Tuya (Diego): la venta es lo que costó con importación, no se escribe. */}
                {esPropia(b) ? (
                  <input readOnly value={ventaPropia(b)} className={`${INPUT} bg-gray-100 text-gray-600`} />
                ) : (
                  <input inputMode="decimal" value={b.venta} onChange={(e) => cambiar({ venta: e.target.value })} className={INPUT} />
                )}
              </Campo>
              {guias.length > 0 && (
                <Campo etiqueta="Va en la guía" className="col-span-2">
                  <select
                    value={b.guia === "" ? "__pendiente" : b.guia && guias.some((y) => y.guia === b.guia) ? b.guia : "__orden"}
                    onChange={(e) => {
                      const v = e.target.value;
                      const guia = v === "__pendiente" ? "" : v === "__orden" ? null : v;
                      cambiar({ guia, abierto: guia !== "" });
                    }}
                    className={INPUT}
                  >
                    <option value="__orden">
                      {guias.length === 1 ? `La de la orden (${guias[0].guia.slice(-8)})` : "Sin asignar (todas las de la orden)"}
                    </option>
                    {guias.length > 1 &&
                      guias.map((y) => (
                        <option key={y.guia} value={y.guia}>
                          {y.paqueteria.nombre} …{y.guia.slice(-8)}
                        </option>
                      ))}
                    <option value="__pendiente">Aún no se envía</option>
                  </select>
                </Campo>
              )}
              <Campo etiqueta="Notas" className="col-span-2">
                <textarea value={b.notas} onChange={(e) => cambiar({ notas: e.target.value })} rows={2} className={INPUT} />
              </Campo>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Interruptor activo={b.abierto} etiqueta="Con guía" onClick={() => cambiar({ abierto: !b.abierto })} />
              {!b.en_mexico && <Interruptor activo={!!b.en_texas} etiqueta="En Texas" onClick={() => cambiar(cambioTexas(b))} />}
              <Interruptor activo={b.en_mexico} etiqueta="En México" onClick={() => cambiar(b.en_mexico ? { en_mexico: false } : { en_mexico: true, abierto: true })} />
              {puedeFinalizar && !b.finalizada && (
                <button
                  type="button"
                  onClick={() => cambiar({ finalizada: true })}
                  className="px-2 py-1 rounded-md text-xs font-semibold border border-green-600 text-green-700 bg-white"
                >
                  ✓ Pagada y entregada
                </button>
              )}
            </div>
          </fieldset>

          {caja && (
            <p className="text-xs text-gray-600 bg-white border border-gray-200 rounded-md px-3 py-2 flex items-center gap-1.5">
              <Package size={14} className="text-[#A47E3B]" />
              Llegó en la caja del {fechaTexto(caja.fecha)}: {$(caja.costo)} entre {cajaN} perfumes
              {caja.notas ? ` · ${caja.notas}` : ""}
            </p>
          )}
          <GuiasLinks orden={orden} solo={guiasDeBotella(orden, b)} />

          <div className="flex items-center justify-between pt-1">
            <button type="button" onClick={onAbrirOrden} className="text-sm text-[#A47E3B] font-semibold underline">
              Ver orden completa
            </button>
            {confirmarBorrar ? (
              <span className="flex items-center gap-2 text-sm">
                ¿Quitar?
                <button onClick={borrar} className="px-2.5 py-1 rounded bg-red-600 text-white">
                  Sí
                </button>
                <button onClick={() => setConfirmarBorrar(false)} className="px-2.5 py-1 rounded border">
                  No
                </button>
              </span>
            ) : (
              !b.finalizada && (
                <button type="button" onClick={() => setConfirmarBorrar(true)} className="text-sm text-red-600 underline">
                  Quitar de la orden
                </button>
              )
            )}
          </div>
        </div>

        <div className="border-t bg-white px-4 py-3 sm:rounded-b-xl">
          <div className="flex justify-between text-xs text-gray-600 mb-2">
            <span>Costo {x.costo_mxn ? $(costoTotal(x)) : "—"}</span>
            <span>Venta {ventaEfectiva(x) ? $(ventaEfectiva(x)) : "—"}</span>
            <span className={g === null ? "" : g >= 0 ? "text-green-700 font-semibold" : "text-red-600 font-semibold"}>
              Ganancia {g === null ? "—" : `${$(g)} (${Math.round((g / x.costo_mxn) * 100)}%)`}
            </span>
          </div>
          <button
            onClick={guardar}
            disabled={guardando}
            className="w-full py-3 rounded-lg bg-[#A47E3B] text-white font-semibold disabled:opacity-50"
          >
            {guardando ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </div>
    </div>
  );
}

const KEY_MODO_RESUMEN = "libro-resumen-modo";
const MESES_RESUMEN = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

function Resumen({ libro }) {
  // "real": lo vendido en cada mes · "excel": lo comprado en cada mes, con la
  // ganancia como si se vendiera todo (como la hoja del Excel).
  const [modo, setModoEstado] = useState(() => {
    try {
      return localStorage.getItem(KEY_MODO_RESUMEN) === "excel" ? "excel" : "real";
    } catch {
      return "real";
    }
  });
  const setModo = (m) => {
    setModoEstado(m);
    try {
      localStorage.setItem(KEY_MODO_RESUMEN, m);
    } catch {
      // sin almacenamiento
    }
  };
  const excel = modo === "excel";
  // Ventas de decants y parciales por mes (de su ganancia se resta el costo
  // de las botellas asignadas a ti).
  const [decants, setDecants] = useState(null);
  useEffect(() => {
    getDecants()
      .then((v) => setDecants(decantsPorMes(v)))
      .catch(() => setDecants(new Map()));
  }, []);
  const meses = useMemo(() => (excel ? resumenComoExcel(libro) : resumenPorMes(libro)), [libro, excel]);
  const stock = useMemo(() => resumenStock(libro), [libro]);
  // Meses con botellas o con ventas de decants (un mes puede tener solo una).
  const filas = useMemo(() => {
    const porClave = new Map(meses.map((m) => [m.clave, m]));
    for (const clave of decants?.keys() || []) {
      if (porClave.has(clave)) continue;
      const [anio, mes] = clave.split("-").map(Number);
      porClave.set(clave, { clave, anio, mes, etiqueta: `${MESES_RESUMEN[mes - 1]} ${anio}`, botellas: 0, vendidas: 0, costo: 0, venta: 0, ganancia: 0, gananciaLibres: 0, costoPropio: 0 });
    }
    // Decants: venta del mes − costo completo de las botellas que te asignaste
    // ese mes (pueden quedar ml sin vender; igual se resta todo).
    return [...porClave.values()]
      .map((m) => {
        const ventaDecants = decants?.get(m.clave) || 0;
        const costoDecants = m.costoPropio || 0;
        const gananciaDecants = ventaDecants - costoDecants;
        return { ...m, ventaDecants, costoDecants, gananciaDecants, gananciaTotal: m.ganancia + gananciaDecants };
      })
      .sort((x, y) => y.clave.localeCompare(x.clave));
  }, [meses, decants]);
  const anios = [...new Set(filas.map((m) => m.anio))].sort((a, b) => b - a);
  const [anio, setAnio] = useState(anios[0] || new Date().getFullYear());
  const delAnio = filas.filter((m) => m.anio === anio);
  const total = delAnio.reduce(
    (t, m) => ({
      botellas: t.botellas + m.botellas,
      vendidas: t.vendidas + m.vendidas,
      costo: t.costo + m.costo,
      venta: t.venta + m.venta,
      ganancia: t.ganancia + m.ganancia,
      gananciaLibres: t.gananciaLibres + (m.gananciaLibres || 0),
      ventaDecants: t.ventaDecants + m.ventaDecants,
      costoDecants: t.costoDecants + m.costoDecants,
      gananciaDecants: t.gananciaDecants + m.gananciaDecants,
      gananciaTotal: t.gananciaTotal + m.gananciaTotal,
    }),
    {
      botellas: 0,
      vendidas: 0,
      costo: 0,
      venta: 0,
      ganancia: 0,
      gananciaLibres: 0,
      ventaDecants: 0,
      costoDecants: 0,
      gananciaDecants: 0,
      gananciaTotal: 0,
    },
  );
  const pct = (g, c) => (c ? `${Math.round((g / c) * 100)}%` : "—");
  // Con signo menos si es negativo (ej. −$252,391).
  const $s = (n) => (Math.round(n) < 0 ? `−${$(-n)}` : $(n));
  const tono = (n) => (Math.round(n) < 0 ? "text-red-600" : "text-green-700");

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <Dato
          titulo={excel ? `Ganancia ${anio} si vendieras todo` : `Ganancia ${anio}`}
          valor={$s(total.gananciaTotal)}
          verde={total.gananciaTotal >= 0}
          rojo={total.gananciaTotal < 0}
          nota={[
            `Botellas ${$s(total.ganancia)} · decants ${$s(total.gananciaDecants)} (venta ${$(total.ventaDecants)} − costo ${$(total.costoDecants)})`,
            excel && total.gananciaLibres ? `${$(total.gananciaLibres)} es de lo que aún no vendes` : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        />
        <Dato
          titulo={excel ? `Venta ${anio} si vendieras todo` : `Vendido ${anio}`}
          valor={$(total.venta + total.ventaDecants)}
          nota={`Botellas ${$(total.venta)} · decants ${$(total.ventaDecants)}`}
        />
        <Dato
          titulo="En stock"
          valor={`${stock.botellas} botellas`}
          nota={`Costaron ${$(stock.costo)} · si se venden: ${$(stock.venta)} (ganancia ${$(stock.venta - stock.costo)})`}
        />
        <Dato titulo="Sin llegar a México" valor={`${stock.sinLlegar} botellas`} />
        <Dato
          titulo="Vendidas sin finalizar"
          valor={`${stock.porFinalizar} botellas`}
          nota={`Falta cobrar o entregar · ${$(stock.ventaPorFinalizar)}`}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          ["real", "Vendido"],
          ["excel", "Si vendo todo"],
        ].map(([k, t]) => (
          <button
            key={k}
            onClick={() => setModo(k)}
            className={`px-3 py-1.5 rounded-lg text-sm font-semibold border ${
              modo === k ? "bg-[#2C2C2C] text-white border-[#2C2C2C]" : "bg-white text-gray-700 border-gray-300"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="flex gap-2">
        {anios.map((a) => (
          <button
            key={a}
            onClick={() => setAnio(a)}
            className={`px-3 py-1.5 rounded-full text-sm border ${
              anio === a ? "bg-[#A47E3B] text-white border-[#A47E3B]" : "bg-white border-gray-300"
            }`}
          >
            {a}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-xs text-gray-500">
            <tr>
              <th className="text-left px-3 py-2">Mes</th>
              {excel ? (
                <>
                  <th className="text-right px-2 py-2">Compradas</th>
                  <th className="text-right px-2 py-2 hidden sm:table-cell">Ya vendidas</th>
                </>
              ) : (
                <>
                  <th className="text-right px-2 py-2">Vendidas</th>
                  <th className="text-right px-2 py-2 hidden sm:table-cell">Compradas</th>
                </>
              )}
              <th className="text-right px-2 py-2 hidden sm:table-cell">Costo</th>
              <th className="text-right px-2 py-2 hidden sm:table-cell">Venta</th>
              <th className="text-right px-2 py-2 hidden sm:table-cell">Botellas</th>
              <th className="text-right px-2 py-2 hidden sm:table-cell">Venta decants</th>
              <th className="text-right px-2 py-2 hidden sm:table-cell">Costo decants</th>
              <th className="text-right px-2 py-2 hidden sm:table-cell">Ganancia decants</th>
              <th className="text-right px-3 py-2">Ganancia</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {delAnio.map((m) => (
              <tr key={m.clave}>
                <td className="px-3 py-2.5">{m.etiqueta.split(" ")[0]}</td>
                <td className="text-right px-2 text-gray-600">{excel ? m.botellas : m.vendidas}</td>
                <td className="text-right px-2 text-gray-400 hidden sm:table-cell">{excel ? m.vendidas : m.botellas}</td>
                <td className="text-right px-2 hidden sm:table-cell">{$(m.costo)}</td>
                <td className="text-right px-2 hidden sm:table-cell">{$(m.venta)}</td>
                <td className="text-right px-2 hidden sm:table-cell text-gray-700">
                  {$s(m.ganancia)} <span className="text-xs text-gray-400">{pct(m.ganancia, m.costo)}</span>
                  {excel && m.gananciaLibres > 0 && (
                    <span className="block text-[11px] text-gray-400">{$(m.gananciaLibres)} sin vender</span>
                  )}
                </td>
                <td className="text-right px-2 hidden sm:table-cell text-gray-700">{m.ventaDecants ? $(m.ventaDecants) : "—"}</td>
                <td className="text-right px-2 hidden sm:table-cell text-gray-700">{m.costoDecants ? $(m.costoDecants) : "—"}</td>
                <td className={`text-right px-2 hidden sm:table-cell ${tono(m.gananciaDecants)}`}>
                  {m.ventaDecants || m.costoDecants ? $s(m.gananciaDecants) : "—"}
                </td>
                <td className={`text-right px-3 font-semibold ${tono(m.gananciaTotal)}`}>
                  {$s(m.gananciaTotal)}
                  {/* En celular no caben las columnas: el desglose va abajo. */}
                  <span className="sm:hidden block text-[11px] text-gray-500 font-normal">
                    botellas {$s(m.ganancia)}
                  </span>
                  {(m.ventaDecants || m.costoDecants) > 0 && (
                    <span className="sm:hidden block text-[11px] text-gray-500 font-normal">
                      decants <span className={tono(m.gananciaDecants)}>{$s(m.gananciaDecants)}</span>
                      <span className="block">
                        ({$(m.ventaDecants)} − {$(m.costoDecants)})
                      </span>
                    </span>
                  )}
                </td>
              </tr>
            ))}
            <tr className="bg-gray-50 font-bold">
              <td className="px-3 py-2.5">Total {anio}</td>
              <td className="text-right px-2">{excel ? total.botellas : total.vendidas}</td>
              <td className="text-right px-2 hidden sm:table-cell">{excel ? total.vendidas : total.botellas}</td>
              <td className="text-right px-2 hidden sm:table-cell">{$(total.costo)}</td>
              <td className="text-right px-2 hidden sm:table-cell">{$(total.venta)}</td>
              <td className="text-right px-2 hidden sm:table-cell">
                {$s(total.ganancia)} <span className="text-xs text-gray-400 font-normal">{pct(total.ganancia, total.costo)}</span>
              </td>
              <td className="text-right px-2 hidden sm:table-cell">{$(total.ventaDecants)}</td>
              <td className="text-right px-2 hidden sm:table-cell">{$(total.costoDecants)}</td>
              <td className={`text-right px-2 hidden sm:table-cell ${tono(total.gananciaDecants)}`}>{$s(total.gananciaDecants)}</td>
              <td className={`text-right px-3 ${tono(total.gananciaTotal)}`}>{$s(total.gananciaTotal)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="text-xs text-gray-500">
        {excel
          ? "Como tu hoja de Excel: cada botella cuenta en el mes en que la compraste (fecha de la orden) y su ganancia cuenta aunque todavía no la vendas, con el precio de venta que capturaste. Las que no tienen precio de venta no suman."
          : "Cada venta cuenta en el mes en que se vendió: el día que le pusiste cliente a la botella (puedes corregirlo en la orden). Las de stock no suman ganancia hasta que tengan cliente."}{" "}
        Costo, Venta, Botellas y Vendidas son solo botellas vendidas a clientes; Compradas incluye todas. Las botellas
        asignadas a ti (Diego) son para decants: su costo completo (pesos + importación) va en Costo decants y se
        resta de la venta de decants y parciales en {excel ? "el mes de su orden" : "el mes en que te la asignaste"}, aunque
        todavía queden ml sin vender. Por eso la ganancia de decants puede salir negativa en un mes.
      </p>
    </div>
  );
}

function Dato({ titulo, valor, nota, verde, rojo }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-3">
      <p className="text-xs text-gray-500">{titulo}</p>
      <p className={`text-lg font-bold ${verde ? "text-green-700" : rojo ? "text-red-600" : "text-gray-900"}`}>{valor}</p>
      {nota && <p className="text-[11px] text-gray-500">{nota}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
