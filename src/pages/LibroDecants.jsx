import { useEffect, useMemo, useState } from "react";
import { Search, X, Pencil, Trash2 } from "lucide-react";
import { formatPrecio } from "../functions/formatPrecio";
import { normalizarTexto } from "../functions/normalizarTexto";
import { getContactos } from "../functions/libroBotellas";
import {
  getDecants,
  guardarDecant,
  borrarDecant,
} from "../functions/libroDecants";

// Pestaña "Decants y parciales" de Pedidos de botellas: ventas de decants y
// parciales (antes la hoja "DecantsParciales" del Excel). Cada venta suma
// completa a la ganancia del mes.

const $ = (n) => `$${formatPrecio(Math.round(Number(n) || 0))}`;
const INPUT =
  "w-full border border-gray-300 rounded-md px-3 py-2 text-base sm:text-sm bg-white focus:ring-2 focus:ring-[#A47E3B] focus:outline-none";
const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];
const CONCEPTOS = ["Decants", "Parciales", "Bazar", "Ajuste"];

const hoy = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};
const fechaCorta = (f) =>
  f ? new Date(`${f}T12:00:00`).toLocaleDateString("es-MX", { day: "numeric", month: "short" }) : "Sin fecha";

const nueva = () => ({ fecha: hoy(), cliente: "", monto: "", notas: "" });

export default function LibroDecants() {
  const [ventas, setVentas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [clientes, setClientes] = useState([]);
  const [form, setForm] = useState(nueva);
  const [guardando, setGuardando] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const [aviso, setAviso] = useState("");

  const cargar = () =>
    getDecants()
      .then((v) => {
        setVentas(v);
        setError("");
      })
      .catch(() => setError("No se pudieron cargar. ¿Ya corriste el SQL de scripts/sql/libro-decants.sql en Supabase?"))
      .finally(() => setCargando(false));

  useEffect(() => {
    cargar();
    getContactos()
      .then((cs) => setClientes(cs.filter((c) => c.tipo === "cliente").map((c) => c.nombre)))
      .catch(() => {});
  }, []);

  const guardar = async (e) => {
    e?.preventDefault();
    if (!(Number(form.monto) > 0)) return setAviso("Escribe el monto.");
    setGuardando(true);
    setAviso("");
    try {
      const v = await guardarDecant(form);
      setVentas((vs) =>
        (form.id ? vs.map((x) => (x.id === v.id ? v : x)) : [v, ...vs]).sort(
          (a, b) => (b.fecha || "").localeCompare(a.fecha || "") || b.id - a.id,
        ),
      );
      setAviso(`${form.id ? "Guardada" : "Agregada"}: ${v.cliente || "venta"} ${$(v.monto)}.`);
      setForm({ ...nueva(), fecha: form.id ? hoy() : form.fecha });
    } catch {
      setAviso("No se pudo guardar. Revisa la conexión.");
    } finally {
      setGuardando(false);
    }
  };

  const borrar = async (v) => {
    if (!window.confirm(`¿Borrar la venta de ${v.cliente || "sin nombre"} por ${$(v.monto)}?`)) return;
    try {
      await borrarDecant(v.id);
      setVentas((vs) => vs.filter((x) => x.id !== v.id));
    } catch {
      alert("No se pudo borrar.");
    }
  };

  const q = normalizarTexto(busqueda.trim());
  const meses = useMemo(() => {
    const m = new Map();
    for (const v of ventas) {
      if (q && !normalizarTexto(`${v.cliente} ${v.notas}`).includes(q)) continue;
      const k = v.fecha ? v.fecha.slice(0, 7) : "sin-fecha";
      if (!m.has(k)) m.set(k, { k, total: 0, ventas: [] });
      const g = m.get(k);
      g.total += Number(v.monto) || 0;
      g.ventas.push(v);
    }
    return [...m.values()];
  }, [ventas, q]);
  const sugerencias = useMemo(() => [...new Set([...CONCEPTOS, ...clientes])], [clientes]);

  return (
    <div className="space-y-4">
      <form onSubmit={guardar} className="bg-white rounded-xl border border-gray-200 p-3 sm:p-4 space-y-3">
        <h2 className="font-semibold text-gray-900">{form.id ? "Editar venta" : "Nueva venta de decants o parcial"}</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <label className="block">
            <span className="text-xs font-medium text-gray-600">Fecha</span>
            <input type="date" value={form.fecha || ""} onChange={(e) => setForm({ ...form, fecha: e.target.value })} className={INPUT} />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-gray-600">Monto (sin envío)</span>
            <input
              inputMode="decimal"
              value={form.monto}
              onChange={(e) => setForm({ ...form, monto: e.target.value.replace(/[^\d.]/g, "") })}
              placeholder="0"
              className={INPUT}
            />
          </label>
          <label className="block col-span-2">
            <span className="text-xs font-medium text-gray-600">Cliente o concepto</span>
            <input
              value={form.cliente}
              list="decants-clientes"
              onChange={(e) => setForm({ ...form, cliente: e.target.value })}
              placeholder="Ej. Kadder, Bazar, Ajuste"
              className={INPUT}
            />
            <datalist id="decants-clientes">
              {sugerencias.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </label>
          <label className="block col-span-2 sm:col-span-4">
            <span className="text-xs font-medium text-gray-600">Notas</span>
            <input value={form.notas} onChange={(e) => setForm({ ...form, notas: e.target.value })} className={INPUT} />
          </label>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="submit"
            disabled={guardando}
            className="px-4 py-2 rounded-lg bg-[#A47E3B] text-white text-sm font-semibold disabled:opacity-50"
          >
            {guardando ? "Guardando…" : form.id ? "Guardar cambios" : "Agregar"}
          </button>
          {form.id && (
            <button type="button" onClick={() => setForm(nueva())} className="px-3 py-2 rounded-lg border text-sm">
              Cancelar
            </button>
          )}
          {aviso && <span className="text-xs text-gray-600">{aviso}</span>}
        </div>
      </form>

      {cargando && <p className="text-center text-gray-500 py-6">Cargando…</p>}
      {error && <p className="bg-red-50 text-red-700 rounded-md p-3 text-sm">{error}</p>}

      {!cargando && !error && (
        <>
          <div className="relative">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar cliente o concepto…"
              className="w-full pl-10 pr-10 py-2.5 rounded-lg border border-gray-300 text-base sm:text-sm bg-white"
            />
            {busqueda && (
              <button
                type="button"
                onClick={() => setBusqueda("")}
                aria-label="Borrar búsqueda"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-full text-gray-500"
              >
                <X size={18} />
              </button>
            )}
          </div>

          {!meses.length && (
            <p className="bg-white rounded-xl p-6 text-center text-sm text-gray-600">
              {ventas.length ? "Nada coincide con la búsqueda." : "Aún no hay ventas. Agrega una arriba."}
            </p>
          )}

          {meses.map((m) => {
            const [anio, mes] = m.k.split("-").map(Number);
            return (
              <section key={m.k} className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                <div className="flex items-center justify-between px-3 sm:px-4 py-2.5 bg-gray-50 border-b">
                  <h3 className="font-semibold text-gray-900">{m.k === "sin-fecha" ? "Sin fecha" : `${MESES[mes - 1]} ${anio}`}</h3>
                  <p className="text-sm">
                    <span className="text-gray-500">{m.ventas.length} · </span>
                    <b className="text-green-700">{$(m.total)}</b>
                  </p>
                </div>
                <ul className="divide-y divide-gray-100">
                  {m.ventas.map((v) => (
                    <li key={v.id} className="px-3 sm:px-4 py-2 flex items-center gap-3 text-sm">
                      <span className="w-14 shrink-0 text-xs text-gray-500">{fechaCorta(v.fecha)}</span>
                      <span className="flex-1 min-w-0">
                        <span className="block font-medium text-gray-900 truncate">{v.cliente || "—"}</span>
                        {v.notas && <span className="block text-xs text-gray-500 truncate">{v.notas}</span>}
                      </span>
                      <span className="font-semibold text-gray-900 shrink-0">{$(v.monto)}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setForm({ id: v.id, fecha: v.fecha || "", cliente: v.cliente, monto: String(v.monto), notas: v.notas || "" });
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        aria-label="Editar"
                        className="p-1.5 text-gray-500 hover:text-gray-900"
                      >
                        <Pencil size={15} />
                      </button>
                      <button type="button" onClick={() => borrar(v)} aria-label="Borrar" className="p-1.5 text-gray-400 hover:text-red-600">
                        <Trash2 size={15} />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}
