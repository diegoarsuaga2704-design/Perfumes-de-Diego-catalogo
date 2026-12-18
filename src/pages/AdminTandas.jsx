import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Plus, Upload, X, Pencil, Trash2, ChevronRight, Check, Search } from "lucide-react";
import { formatPrecio } from "../functions/formatPrecio";
import { normalizarTexto } from "../functions/normalizarTexto";
import { getContactos } from "../functions/libroBotellas";
import {
  getTandas,
  guardarTanda,
  borrarTanda,
  guardarLugar,
  actualizarLugar,
  borrarLugar,
  leerTandasExcel,
  importarTandas,
  cuentasLugar,
  cuentasTanda,
  semanaActual,
  fechaSemana,
  pagosDe,
  lugarOcupado,
  hoyISO,
} from "../functions/tandas";

// Tandas: lo que antes era la hoja "Tandas" del Excel. Cada lugar paga lo
// mismo cada semana; se toca la semana para marcarla pagada.

const $ = (n) => `$${formatPrecio(Math.round(Number(n) || 0))}`;
const fechaTexto = (iso) =>
  iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" }) : "Sin fecha";
const diaMes = (iso) =>
  iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("es-MX", { day: "numeric", month: "short" }).replace(".", "") : "";
const INPUT =
  "w-full border border-gray-300 rounded-md px-2.5 py-2 text-base sm:text-sm focus:ring-2 focus:ring-[#A47E3B] focus:outline-none";
const AMARILLO = "bg-[#FFF3D1] border-[#EBD597]";

function Campo({ etiqueta, children, className = "" }) {
  return (
    <label className={`block ${className}`}>
      <span className="block text-xs font-medium text-gray-600 mb-1">{etiqueta}</span>
      {children}
    </label>
  );
}

/** ¿El lugar coincide con la búsqueda (nombre o perfume)? q ya normalizado. */
const coincideLugar = (l, q) => !!q && normalizarTexto(`${l.cliente || ""} ${l.perfume || ""}`).includes(q);

// Se usa como pestaña "Tandas" dentro de Pedidos de botellas (incrustado);
// /admin/tandas lleva a esa pestaña.
export default function AdminTandas({ incrustado = false }) {
  const Contenedor = incrustado ? "div" : "main";
  const navigate = useNavigate();
  const [tandas, setTandas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [abierta, setAbierta] = useState(null); // id de la tanda que se ve
  const [editandoTanda, setEditandoTanda] = useState(null);
  const [importar, setImportar] = useState(false);
  const [verTerminadas, setVerTerminadas] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const q = normalizarTexto(busqueda.trim());

  const cargar = () =>
    getTandas()
      .then((t) => {
        setTandas(t);
        setError("");
        return t;
      })
      .catch(() => setError("No se pudieron cargar las tandas. ¿Ya corriste el SQL de scripts/sql/libro-tandas.sql?"))
      .finally(() => setCargando(false));

  useEffect(() => {
    window.scrollTo(0, 0);
    cargar();
  }, []);

  const tanda = tandas.find((t) => t.id === abierta);

  // Cambio rápido en un lugar (pagos, entregado), sin recargar todo.
  const cambiarLugar = async (tandaId, lugarId, cambios) => {
    const aplicar = (c) =>
      setTandas((ts) =>
        ts.map((t) => (t.id !== tandaId ? t : { ...t, lugares: t.lugares.map((l) => (l.id === lugarId ? { ...l, ...c } : l)) })),
      );
    const antes = tandas.find((t) => t.id === tandaId)?.lugares.find((l) => l.id === lugarId);
    aplicar(cambios);
    try {
      await actualizarLugar(lugarId, cambios);
    } catch {
      if (antes) aplicar(Object.fromEntries(Object.keys(cambios).map((k) => [k, antes[k]])));
      alert("No se pudo guardar. Revisa tu conexión.");
    }
  };

  const conCuentas = useMemo(() => tandas.map((t) => ({ t, c: cuentasTanda(t) })), [tandas]);
  const activas = conCuentas.filter(({ c }) => !c.terminada);
  const terminadas = conCuentas.filter(({ c }) => c.terminada);
  // Buscando: todas las tandas (también terminadas) donde salga esa persona o perfume.
  const encontradas = q ? conCuentas.filter(({ t }) => t.lugares.some((l) => coincideLugar(l, q))) : [];

  return (
    <div className={incrustado ? "pb-24" : "min-h-screen bg-gray-100 pb-24"}>
      {incrustado && (
        <div className="max-w-5xl mx-auto px-3 sm:px-6 pt-4 flex items-center gap-2">
          {tanda ? (
            <>
              <button
                type="button"
                onClick={() => setAbierta(null)}
                className="inline-flex items-center gap-1 text-sm font-semibold text-[#A47E3B]"
              >
                <ArrowLeft size={16} /> Todas las tandas
              </button>
              <h2 className="flex-1 text-center font-bold text-gray-900">Tanda {tanda.numero ?? ""}</h2>
              <button
                type="button"
                onClick={() => setEditandoTanda(tanda)}
                className="inline-flex items-center gap-1 text-sm font-semibold text-gray-700 border border-gray-300 rounded-md px-2.5 py-1.5 bg-white"
              >
                <Pencil size={14} /> Editar tanda
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setImportar(true)}
              className="ml-auto inline-flex items-center gap-1 text-sm font-semibold text-gray-700 border border-gray-300 rounded-md px-2.5 py-1.5 bg-white"
            >
              <Upload size={14} /> Importar desde Excel
            </button>
          )}
        </div>
      )}
      {!incrustado && (
      <header className="bg-[#2C2C2C] text-white sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 py-3 flex items-center gap-2">
          <button
            onClick={() => (tanda ? setAbierta(null) : navigate("/admin"))}
            aria-label="Volver"
            className="p-2 -ml-2"
          >
            <ArrowLeft size={20} />
          </button>
          <h1 className="text-lg sm:text-xl font-bold flex-1 truncate">
            {tanda ? `Tanda ${tanda.numero ?? ""}` : "Tandas"}
          </h1>
          {!tanda && (
            <button
              onClick={() => setImportar(true)}
              className="p-2 rounded-md hover:bg-white/10"
              title="Importar desde Excel"
              aria-label="Importar desde Excel"
            >
              <Upload size={20} />
            </button>
          )}
          {tanda && (
            <button
              onClick={() => setEditandoTanda(tanda)}
              className="p-2 rounded-md hover:bg-white/10"
              aria-label="Editar tanda"
            >
              <Pencil size={18} />
            </button>
          )}
        </div>
      </header>
      )}

      {/* Incrustada ya está dentro del <main> de Pedidos de botellas. */}
      <Contenedor className="max-w-5xl mx-auto px-3 sm:px-6 pt-4">
        {cargando && <p className="text-center text-gray-500 py-10">Cargando…</p>}
        {error && <p className="bg-red-50 text-red-700 rounded-md p-3 text-sm">{error}</p>}

        {!cargando && !error && !tanda && (
          <div className="space-y-3">
            {tandas.length > 0 && (
              <div className="relative">
                <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="search"
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder="Buscar persona o perfume"
                  className="w-full border border-gray-300 rounded-lg pl-10 pr-3 py-2.5 text-base bg-white focus:ring-2 focus:ring-[#A47E3B] focus:outline-none"
                />
              </div>
            )}
            {q && (
              <p className="text-xs text-gray-500">
                {encontradas.length ? `${encontradas.length} tanda${encontradas.length === 1 ? "" : "s"}` : "No sale en ninguna tanda."}
              </p>
            )}
            {q &&
              encontradas.map(({ t, c }, i) => (
                <TarjetaTanda key={t.id} tanda={t} c={c} q={q} amarilla={i % 2 === 1} onAbrir={() => setAbierta(t.id)} />
              ))}
            {!q && !tandas.length && (
              <div className="bg-white rounded-xl p-6 text-center text-sm text-gray-600">
                Aún no hay tandas. Toca <b>+</b> para crear una, o importa tu Excel con el botón{" "}
                <Upload size={14} className="inline" /> de arriba.
              </div>
            )}
            {!q && activas.map(({ t, c }, i) => (
              <TarjetaTanda key={t.id} tanda={t} c={c} amarilla={i % 2 === 1} onAbrir={() => setAbierta(t.id)} />
            ))}
            {!q && terminadas.length > 0 && (
              <button
                type="button"
                onClick={() => setVerTerminadas((v) => !v)}
                className="w-full py-2.5 rounded-lg bg-white border border-gray-300 text-sm font-semibold text-gray-700"
              >
                {verTerminadas ? "Ocultar" : "Ver"} tandas terminadas ({terminadas.length})
              </button>
            )}
            {!q && verTerminadas &&
              terminadas.map(({ t, c }, i) => (
                <TarjetaTanda key={t.id} tanda={t} c={c} amarilla={i % 2 === 1} onAbrir={() => setAbierta(t.id)} />
              ))}
          </div>
        )}

        {!cargando && !error && tanda && (
          <DetalleTanda
            tanda={tanda}
            q={q}
            onCambiarLugar={(lugarId, c) => cambiarLugar(tanda.id, lugarId, c)}
            onRecargar={cargar}
          />
        )}
      </Contenedor>

      {!tanda && !error && (
        <button
          onClick={() => setEditandoTanda({})}
          aria-label="Nueva tanda"
          className="fixed bottom-5 right-5 z-30 w-14 h-14 rounded-full bg-[#A47E3B] text-white shadow-lg flex items-center justify-center hover:bg-[#8b6d32]"
        >
          <Plus size={28} />
        </button>
      )}

      {editandoTanda && (
        <EditorTanda
          inicial={editandoTanda}
          siguiente={Math.max(0, ...tandas.map((t) => Number(t.numero) || 0)) + 1}
          onCerrar={() => setEditandoTanda(null)}
          onGuardada={async (id) => {
            setEditandoTanda(null);
            await cargar();
            setAbierta(id);
          }}
          onBorrada={async () => {
            setEditandoTanda(null);
            setAbierta(null);
            await cargar();
          }}
        />
      )}

      {importar && (
        <ImportarTandas
          onCerrar={() => setImportar(false)}
          onListo={async () => {
            setImportar(false);
            setCargando(true);
            await cargar();
          }}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function TarjetaTanda({ tanda, c, amarilla, onAbrir, q = "" }) {
  const semanas = tanda.semanas || 10;
  const actual = semanaActual(tanda);
  const estado =
    actual === null
      ? "Sin fecha de inicio"
      : actual < 0
        ? `Empieza el ${fechaTexto(tanda.fecha_inicio)}`
        : actual >= semanas
          ? "Ya pasaron las 10 semanas"
          : `Semana ${actual + 1} de ${semanas} · ${diaMes(fechaSemana(tanda, actual))}`;
  const pct = c.total ? Math.round((c.pagado / c.total) * 100) : 0;
  // Vista previa de quién está en la tanda (en rojo quien va atrasado), para
  // encontrar a la persona sin abrir cada tanda. Si tiene varios turnos: ×2.
  const personas = [];
  for (const l of tanda.lugares.filter(lugarOcupado)) {
    const nombre = String(l.cliente).trim();
    const atrasado = cuentasLugar(tanda, l).atrasadas > 0;
    const p = personas.find((x) => normalizarTexto(x.nombre) === normalizarTexto(nombre));
    if (p) {
      p.veces++;
      p.atrasado ||= atrasado;
    } else personas.push({ nombre, veces: 1, atrasado });
  }
  return (
    <button
      type="button"
      onClick={onAbrir}
      className={`w-full text-left rounded-xl border shadow-sm p-3 sm:p-4 ${amarilla ? AMARILLO : "bg-white border-gray-200"}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold text-gray-900 flex items-center gap-1">
            Tanda {tanda.numero ?? "—"} <ChevronRight size={16} className="text-[#A47E3B]" />
          </p>
          <p className="text-xs text-gray-500">{estado}</p>
          <div className="flex flex-wrap gap-1.5 mt-1.5">
            {c.terminada && (
              <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-[#D9EAD3] text-green-800">✓ Terminada</span>
            )}
            {c.atrasados > 0 && (
              <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-red-100 text-red-700 border border-red-300">
                {c.atrasados} con pagos atrasados
              </span>
            )}
            {c.lugares > c.ocupados && (
              <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-blue-50 text-blue-800 border border-blue-200">
                {c.lugares - c.ocupados} lugar{c.lugares - c.ocupados === 1 ? "" : "es"} disponible
                {c.lugares - c.ocupados === 1 ? "" : "s"}
              </span>
            )}
            {!c.terminada && c.porEntregar > 0 && c.ocupados > 0 && (
              <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-gray-100 text-gray-700">
                {c.porEntregar} por entregar
              </span>
            )}
          </div>
        </div>
        <div className="text-right shrink-0">
          <p className="font-bold text-gray-900">{$(c.pagado)}</p>
          <p className="text-xs text-gray-500">de {$(c.total)}</p>
          <p className="text-xs text-gray-500">{c.ocupados} lugares</p>
        </div>
      </div>
      {/* Buscando: quién coincide, con su turno y perfume. */}
      {q ? (
        <div className="mt-2 space-y-0.5">
          {tanda.lugares
            .filter((l) => coincideLugar(l, q))
            .map((l) => {
              const atrasado = lugarOcupado(l) && cuentasLugar(tanda, l).atrasadas > 0;
              return (
                <p key={l.id} className="text-xs">
                  <span className="text-gray-500">#{l.numero ?? "—"}</span>{" "}
                  <span className={`font-semibold ${atrasado ? "text-red-600" : "text-gray-900"}`}>
                    {String(l.cliente || "").trim() || "Lugar disponible"}
                  </span>
                  {l.perfume && <span className="text-gray-600"> · {l.perfume}</span>}
                  {atrasado && <span className="text-red-600"> · atrasado</span>}
                </p>
              );
            })}
        </div>
      ) : personas.length > 0 && (
        <p className="mt-2 text-xs text-gray-600 leading-relaxed">
          {personas.map((p, i) => (
            <span key={p.nombre}>
              {i > 0 && <span className="text-gray-300"> · </span>}
              <span className={`whitespace-nowrap ${p.atrasado ? "text-red-600 font-semibold" : ""}`}>
                {p.nombre}
                {p.veces > 1 && ` ×${p.veces}`}
              </span>
            </span>
          ))}
        </p>
      )}
      <div className="mt-2 h-1.5 rounded-full bg-black/10 overflow-hidden">
        <div className="h-full bg-green-600" style={{ width: `${pct}%` }} />
      </div>
    </button>
  );
}

/* ------------------------------------------------------------------ */

function DetalleTanda({ tanda, q = "", onCambiarLugar, onRecargar }) {
  const [editandoLugar, setEditandoLugar] = useState(null);
  // Abierta desde la búsqueda: baja directo a la persona.
  useEffect(() => {
    if (q) document.querySelector("[data-resaltado]")?.scrollIntoView({ block: "center" });
    else window.scrollTo(0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tanda.id]);
  const semanas = tanda.semanas || 10;
  const actual = semanaActual(tanda);
  const c = cuentasTanda(tanda);
  const lugares = [...tanda.lugares].sort(
    (a, b) => (Number(a.numero) || 99) - (Number(b.numero) || 99) || (a.posicion || 0) - (b.posicion || 0),
  );
  // Esta semana: quién no ha pagado la semana en curso.
  const deEstaSemana =
    actual !== null && actual >= 0 && actual < semanas
      ? lugares.filter((l) => lugarOcupado(l) && !pagosDe(l, semanas)[actual])
      : [];

  return (
    <div className="space-y-3">
      <div className="bg-white rounded-xl border border-gray-200 p-3 sm:p-4">
        <p className="text-sm text-gray-700">
          Primer pago: <b>{fechaTexto(tanda.fecha_inicio)}</b> · {semanas} semanas
        </p>
        <p className="text-sm text-gray-700">
          Cobrado <b>{$(c.pagado)}</b> de {$(c.total)} · {c.ocupados} de {c.lugares} lugares ocupados
        </p>
        {deEstaSemana.length > 0 && (
          <p className="mt-2 text-sm rounded-md bg-amber-50 border border-amber-200 px-3 py-2 text-amber-900">
            Semana {actual + 1} ({diaMes(fechaSemana(tanda, actual))}): faltan de pagar{" "}
            <b>{deEstaSemana.map((l) => l.cliente).join(", ")}</b>
          </p>
        )}
        {tanda.notas && <p className="mt-2 text-xs text-gray-600">{tanda.notas}</p>}
      </div>

      {lugares.map((l, i) => (
        <TarjetaLugar
          key={l.id}
          tanda={tanda}
          lugar={l}
          amarilla={i % 2 === 1}
          resaltar={coincideLugar(l, q)}
          onCambiar={(c) => onCambiarLugar(l.id, c)}
          onEditar={() => setEditandoLugar(l)}
        />
      ))}

      <button
        type="button"
        onClick={() =>
          setEditandoLugar({
            tanda_id: tanda.id,
            numero: "",
            cliente: "",
            perfume: "",
            pago: "",
            pagos: [],
            posicion: tanda.lugares.length,
          })
        }
        className="w-full py-2.5 rounded-lg border-2 border-dashed border-[#A47E3B] text-[#A47E3B] font-semibold text-sm"
      >
        + Agregar lugar
      </button>

      {editandoLugar && (
        <EditorLugar
          tanda={tanda}
          inicial={editandoLugar}
          onCerrar={() => setEditandoLugar(null)}
          onGuardado={async () => {
            setEditandoLugar(null);
            await onRecargar();
          }}
        />
      )}
    </div>
  );
}

function TarjetaLugar({ tanda, lugar, amarilla, resaltar = false, onCambiar, onEditar }) {
  const semanas = tanda.semanas || 10;
  const pagos = pagosDe(lugar, semanas);
  const actual = semanaActual(tanda);
  const c = cuentasLugar(tanda, lugar);
  const ocupado = lugarOcupado(lugar);
  const listo = ocupado && c.faltan === 0 && lugar.entregado;

  return (
    <article
      // Viene de una búsqueda: este lugar resaltado.
      data-resaltado={resaltar || undefined}
      className={`rounded-xl border shadow-sm p-3 sm:p-4 ${
        listo ? "bg-[#EEF6EA] border-green-300" : amarilla ? AMARILLO : "bg-white border-gray-200"
      } ${resaltar ? "ring-2 ring-[#A47E3B]" : ""}`}
    >
      <button type="button" onClick={onEditar} className="w-full text-left flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-gray-900">
            <span className="text-gray-500">#{lugar.numero ?? "—"}</span>{" "}
            {ocupado ? lugar.cliente : <i className="text-blue-700 font-normal">Lugar disponible</i>}
          </p>
          {lugar.perfume && <p className="text-xs text-gray-600">{lugar.perfume}</p>}
        </div>
        <div className="text-right shrink-0 text-xs text-gray-600">
          {lugar.pago ? (
            <p>
              <b className="text-sm text-gray-900">{$(lugar.pago)}</b>/sem
            </p>
          ) : null}
          {ocupado && lugar.pago ? <p>total {$(c.total)}</p> : null}
        </div>
      </button>

      {ocupado && (
        <>
          {/* Semanas: verde = pagada, rojo = ya tocaba y no ha pagado, gris = aún no toca. */}
          <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5 mt-2.5">
            {pagos.map((p, i) => {
              const toca = actual !== null && i <= actual;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    const nuevos = [...pagos];
                    nuevos[i] = !nuevos[i];
                    onCambiar({ pagos: nuevos });
                  }}
                  className={`rounded-md border py-1 text-center leading-tight ${
                    p
                      ? "bg-green-600 border-green-700 text-white"
                      : toca
                        ? "bg-red-50 border-red-300 text-red-700"
                        : "bg-white border-gray-300 text-gray-600"
                  } ${actual === i ? "ring-2 ring-[#A47E3B]" : ""}`}
                  aria-label={`Semana ${i + 1} ${p ? "pagada" : "sin pagar"}`}
                >
                  <span className="block text-sm font-bold">{p ? <Check size={14} className="inline" /> : i + 1}</span>
                  <span className="block text-[10px] opacity-80">{diaMes(fechaSemana(tanda, i))}</span>
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-2 mt-2.5 text-xs">
            <span className={c.faltan ? "text-gray-700" : "text-green-700 font-semibold"}>
              {c.faltan ? `Faltan ${c.faltan} (${$(c.porCobrar)})` : "Pagado completo"}
            </span>
            {c.atrasadas > 0 && <span className="text-red-700 font-semibold">· {c.atrasadas} atrasada{c.atrasadas === 1 ? "" : "s"}</span>}
            <button
              type="button"
              onClick={() => onCambiar({ entregado: !lugar.entregado })}
              className={`ml-auto px-2 py-1 rounded-md font-semibold border ${
                lugar.entregado ? "bg-green-100 text-green-800 border-green-300" : "bg-red-100 text-red-700 border-red-300"
              }`}
            >
              Entregado: {lugar.entregado ? "Sí" : "No"}
            </button>
          </div>
        </>
      )}
    </article>
  );
}

/* ------------------------------------------------------------------ */

function EditorTanda({ inicial, siguiente, onCerrar, onGuardada, onBorrada }) {
  const nueva = !inicial.id;
  const [t, setT] = useState({
    id: inicial.id,
    numero: inicial.numero ?? siguiente,
    fecha_inicio: inicial.fecha_inicio || hoyISO(),
    semanas: inicial.semanas || 10,
    notas: inicial.notas || "",
  });
  const [lugaresNuevos, setLugaresNuevos] = useState(10);
  const [guardando, setGuardando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);

  const guardar = async () => {
    setGuardando(true);
    try {
      const id = await guardarTanda(t);
      // Tanda nueva: crea sus lugares vacíos (números 1, 2, 3…).
      if (nueva)
        for (let i = 0; i < (Number(lugaresNuevos) || 0); i++)
          await guardarLugar({ tanda_id: id, numero: i + 1, pagos: [], posicion: i }, Number(t.semanas) || 10);
      await onGuardada(id);
    } catch (e) {
      console.error(e);
      alert("No se pudo guardar. ¿Ya corriste el SQL de libro-tandas.sql?");
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-black/40 flex items-end sm:items-center justify-center">
      <div className="bg-white w-full sm:max-w-md rounded-t-xl sm:rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-gray-900">{nueva ? "Nueva tanda" : `Editar tanda ${inicial.numero ?? ""}`}</h2>
          <button onClick={onCerrar} aria-label="Cerrar" className="p-1">
            <X size={20} />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Campo etiqueta="Número de tanda">
            <input inputMode="numeric" value={t.numero} onChange={(e) => setT({ ...t, numero: e.target.value })} className={INPUT} />
          </Campo>
          <Campo etiqueta="Semanas">
            <input inputMode="numeric" value={t.semanas} onChange={(e) => setT({ ...t, semanas: e.target.value })} className={INPUT} />
          </Campo>
          <Campo etiqueta="Fecha del primer pago" className="col-span-2">
            <input type="date" value={t.fecha_inicio} onChange={(e) => setT({ ...t, fecha_inicio: e.target.value })} className={INPUT} />
          </Campo>
          {nueva && (
            <Campo etiqueta="¿Cuántos lugares?" className="col-span-2">
              <input inputMode="numeric" value={lugaresNuevos} onChange={(e) => setLugaresNuevos(e.target.value)} className={INPUT} />
            </Campo>
          )}
          <Campo etiqueta="Notas" className="col-span-2">
            <input value={t.notas} onChange={(e) => setT({ ...t, notas: e.target.value })} className={INPUT} />
          </Campo>
        </div>
        <button
          onClick={guardar}
          disabled={guardando}
          className="w-full py-3 rounded-lg bg-[#A47E3B] text-white font-semibold disabled:opacity-50"
        >
          {guardando ? "Guardando…" : "Guardar"}
        </button>
        {!nueva &&
          (confirmar ? (
            <div className="flex items-center gap-2 text-sm">
              <span>¿Borrar la tanda y todos sus lugares?</span>
              <button
                onClick={async () => {
                  await borrarTanda(inicial.id);
                  await onBorrada();
                }}
                className="px-3 py-1.5 rounded bg-red-600 text-white"
              >
                Sí
              </button>
              <button onClick={() => setConfirmar(false)} className="px-3 py-1.5 rounded border">
                No
              </button>
            </div>
          ) : (
            <button onClick={() => setConfirmar(true)} className="text-sm text-red-600 underline">
              Borrar esta tanda
            </button>
          ))}
      </div>
    </div>
  );
}

// Clientes y perfumes ya conocidos (los de Pedidos de botellas), para
// sugerirlos al escribir. Se piden una sola vez.
let nombresCache = null;
function useNombresConocidos() {
  const [nombres, setNombres] = useState(nombresCache || { clientes: [], perfumes: [] });
  useEffect(() => {
    if (nombresCache) return;
    getContactos()
      .then((cs) => {
        const de = (tipo) => cs.filter((c) => c.tipo === tipo).map((c) => c.nombre).sort((a, b) => a.localeCompare(b, "es"));
        nombresCache = { clientes: de("cliente"), perfumes: de("perfume") };
        setNombres(nombresCache);
      })
      .catch(() => {});
  }, []);
  return nombres;
}

function EditorLugar({ tanda, inicial, onCerrar, onGuardado }) {
  const semanas = tanda.semanas || 10;
  const { clientes, perfumes } = useNombresConocidos();
  const [l, setL] = useState({
    ...inicial,
    numero: inicial.numero ?? "",
    pago: inicial.pago ?? "",
    pagos: pagosDe(inicial, semanas),
  });
  const [guardando, setGuardando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);

  const guardar = async () => {
    setGuardando(true);
    try {
      await guardarLugar(l, semanas);
      await onGuardado();
    } catch (e) {
      console.error(e);
      alert("No se pudo guardar.");
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-black/40 flex items-end sm:items-center justify-center">
      <div className="bg-white w-full sm:max-w-md rounded-t-xl sm:rounded-xl p-5 space-y-4 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-gray-900">{inicial.id ? "Editar lugar" : "Nuevo lugar"}</h2>
          <button onClick={onCerrar} aria-label="Cerrar" className="p-1">
            <X size={20} />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Campo etiqueta="Número (turno)">
            <input inputMode="numeric" value={l.numero} onChange={(e) => setL({ ...l, numero: e.target.value })} className={INPUT} />
          </Campo>
          <Campo etiqueta="Pago por semana">
            <input inputMode="decimal" value={l.pago} onChange={(e) => setL({ ...l, pago: e.target.value })} className={INPUT} />
          </Campo>
          <Campo etiqueta="Cliente (vacío = lugar disponible)" className="col-span-2">
            <input
              value={l.cliente || ""}
              list="tanda-clientes"
              onChange={(e) => setL({ ...l, cliente: e.target.value })}
              className={INPUT}
            />
            <datalist id="tanda-clientes">
              {clientes.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </Campo>
          <Campo etiqueta="Perfume" className="col-span-2">
            <input
              value={l.perfume || ""}
              list="tanda-perfumes"
              onChange={(e) => setL({ ...l, perfume: e.target.value })}
              className={INPUT}
            />
            <datalist id="tanda-perfumes">
              {perfumes.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </Campo>
          <Campo etiqueta="Notas" className="col-span-2">
            <input value={l.notas || ""} onChange={(e) => setL({ ...l, notas: e.target.value })} className={INPUT} />
          </Campo>
        </div>
        {Number(l.pago) > 0 && (
          <p className="text-sm text-gray-700">
            Total: {semanas} × {$(l.pago)} = <b>{$(semanas * Number(l.pago))}</b>
          </p>
        )}
        <button
          onClick={guardar}
          disabled={guardando}
          className="w-full py-3 rounded-lg bg-[#A47E3B] text-white font-semibold disabled:opacity-50"
        >
          {guardando ? "Guardando…" : "Guardar"}
        </button>
        {inicial.id &&
          (confirmar ? (
            <div className="flex items-center gap-2 text-sm">
              <span>¿Quitar este lugar?</span>
              <button
                onClick={async () => {
                  await borrarLugar(inicial.id);
                  await onGuardado();
                }}
                className="px-3 py-1.5 rounded bg-red-600 text-white"
              >
                Sí
              </button>
              <button onClick={() => setConfirmar(false)} className="px-3 py-1.5 rounded border">
                No
              </button>
            </div>
          ) : (
            <button onClick={() => setConfirmar(true)} className="text-sm text-red-600 underline flex items-center gap-1">
              <Trash2 size={14} /> Quitar este lugar
            </button>
          ))}
      </div>
    </div>
  );
}

function ImportarTandas({ onCerrar, onListo }) {
  const [leido, setLeido] = useState(null);
  const [estado, setEstado] = useState("");
  const [trabajando, setTrabajando] = useState(false);

  const leer = async (archivo) => {
    if (!archivo) return;
    setTrabajando(true);
    setEstado("Leyendo el Excel…");
    try {
      setLeido(await leerTandasExcel(archivo));
      setEstado("");
    } catch (e) {
      setEstado(e.message || "No se pudo leer el archivo.");
    } finally {
      setTrabajando(false);
    }
  };

  const lugares = leido?.reduce((n, t) => n + t.lugares.length, 0) || 0;

  return (
    <div className="fixed inset-0 z-40 bg-black/40 flex items-end sm:items-center justify-center">
      <div className="bg-white w-full sm:max-w-md rounded-t-xl sm:rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-gray-900">Importar tandas desde Excel</h2>
          <button onClick={onCerrar} aria-label="Cerrar" className="p-1">
            <X size={20} />
          </button>
        </div>
        <p className="text-sm text-gray-600">
          Elige tu archivo de Excel. Se lee la hoja <b>Tandas</b>.
        </p>
        <input type="file" accept=".xlsx" onChange={(e) => leer(e.target.files?.[0])} disabled={trabajando} className="block w-full text-sm" />
        {leido && (
          <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-gray-800 space-y-1">
            <p>
              Encontré <b>{leido.length} tandas</b> con <b>{lugares} lugares</b> (de la{" "}
              {Math.min(...leido.map((t) => t.numero))} a la {Math.max(...leido.map((t) => t.numero))}).
            </p>
            <p>Reemplaza las tandas del Excel; las que creaste solo en la página se conservan.</p>
          </div>
        )}
        {estado && <p className="text-sm text-gray-700">{estado}</p>}
        <button
          onClick={async () => {
            setTrabajando(true);
            setEstado("Importando…");
            try {
              await importarTandas(leido);
              await onListo();
            } catch (e) {
              console.error(e);
              setEstado("No se pudo importar. ¿Ya corriste el SQL de libro-tandas.sql?");
              setTrabajando(false);
            }
          }}
          disabled={!leido || trabajando}
          className="w-full py-3 rounded-lg bg-[#A47E3B] text-white font-semibold disabled:opacity-40"
        >
          Importar
        </button>
      </div>
    </div>
  );
}
