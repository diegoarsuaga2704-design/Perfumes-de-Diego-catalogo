import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowUp, ArrowDown, Pencil, Plus, Trash2, X } from "lucide-react";
import ImageUploader from "../ui/ImageUploader";
import HeroSlider from "../ui/home/HeroSlider";
import {
  TARJETAS_PORTADA,
  getFotosPortada,
  guardarFotoPortada,
  getSlidesPortada,
  guardarSlide,
  borrarSlide,
  reordenarSlides,
  estadoSlide,
  slidesVisibles,
} from "../functions/portada";
import { getTemporada, TEXTOS_TEMPORADA } from "../functions/temporada";

// Página de inicio: la portada deslizable (tarjetas grandes de arriba, se
// editan completas: foto, textos, link, fechas, orden) y las fotos de las 4
// colecciones.

const INPUT =
  "w-full border border-gray-300 rounded-md px-3 py-2 text-base sm:text-sm bg-white focus:ring-2 focus:ring-[#A47E3B] focus:outline-none";

const ESTADOS = {
  visible: ["Se ve hoy", "bg-green-100 text-green-800"],
  apagada: ["Apagada", "bg-gray-200 text-gray-700"],
  programada: ["Programada", "bg-blue-100 text-blue-800"],
  vencida: ["Vencida", "bg-red-100 text-red-700"],
  "fuera de temporada": ["Fuera de temporada", "bg-amber-100 text-amber-800"],
};

// Links que más se usan (se puede escribir cualquiera, o un link completo).
const LINKS = ["/temporada", "/decants", "/botellas", "/best-sellers", "/recien-llegados", "/casas", "/pedido-especial"];

const fechaCorta = (f) =>
  f ? new Date(`${f}T12:00:00`).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" }) : "";

function Campo({ etiqueta, ayuda, children, className = "" }) {
  return (
    <label className={`block ${className}`}>
      <span className="text-sm font-medium text-gray-700">{etiqueta}</span>
      <div className="mt-1">{children}</div>
      {ayuda && <span className="text-xs text-gray-500">{ayuda}</span>}
    </label>
  );
}

function EditorSlide({ inicial, onCerrar, onGuardado, onBorrado }) {
  const [s, setS] = useState(inicial);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [confirmarBorrar, setConfirmarBorrar] = useState(false);
  const auto = s.automatica === "temporada";
  const cambiar = (c) => setS((x) => ({ ...x, ...c }));

  const guardar = async () => {
    if (!auto && !String(s.titulo || "").trim()) return setError("Escribe el título.");
    if (!s.imagen) return setError("Sube una foto.");
    if (s.desde && s.hasta && s.hasta < s.desde) return setError("La fecha \"hasta\" es antes que \"desde\".");
    setGuardando(true);
    setError("");
    try {
      onGuardado(await guardarSlide(s));
    } catch {
      setError("No se pudo guardar. Revisa la conexión.");
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-black/40 flex sm:items-center sm:justify-center">
      <div className="bg-gray-50 w-full sm:max-w-2xl sm:rounded-xl sm:max-h-[92vh] h-full sm:h-auto flex flex-col">
        <div className="flex items-center justify-between px-4 py-3 border-b bg-white sm:rounded-t-xl">
          <h2 className="font-bold text-gray-900">{s.id ? "Editar tarjeta" : "Nueva tarjeta"}</h2>
          <button onClick={onCerrar} aria-label="Cerrar" className="p-2 -mr-2">
            <X size={22} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {auto && (
            <p className="text-xs rounded-md bg-amber-50 border border-amber-200 text-amber-900 px-3 py-2">
              Tarjeta automática de temporada: sale solo en Navidad, Halloween y Día de Muertos, con el título y el
              texto de la temporada. Aquí cambias la foto, la etiqueta, el botón, el link y si está encendida.
            </p>
          )}

          <div>
            <span className="text-sm font-medium text-gray-700">Foto</span>
            {s.imagen && <img src={s.imagen} alt="" className="mt-1 w-full h-48 object-cover rounded-lg" />}
            <div className="mt-2">
              <ImageUploader value={null} onChange={(url) => url && cambiar({ imagen: url })} bucket="perfumsImages" />
            </div>
            <p className="text-xs text-gray-500 mt-1">
              En computadora la foto va a la derecha; en celular, de fondo en vertical. Deja lo importante al centro.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Campo etiqueta="Etiqueta" ayuda="Texto chico dorado de arriba (ej. PROMO)">
              <input value={s.etiqueta} onChange={(e) => cambiar({ etiqueta: e.target.value })} className={INPUT} />
            </Campo>
            {!auto && (
              <Campo etiqueta="Título">
                <input value={s.titulo} onChange={(e) => cambiar({ titulo: e.target.value })} className={INPUT} />
              </Campo>
            )}
            {!auto && (
              <Campo etiqueta="Texto" className="sm:col-span-2">
                <textarea value={s.texto} onChange={(e) => cambiar({ texto: e.target.value })} rows={2} className={INPUT} />
              </Campo>
            )}
            <Campo etiqueta="Texto del botón">
              <input value={s.boton} onChange={(e) => cambiar({ boton: e.target.value })} className={INPUT} />
            </Campo>
            <Campo etiqueta="Link" ayuda="Una página de la tienda (/casa/…, /product/…) o un link completo (https://…)">
              <input
                value={s.link}
                list="portada-links"
                onChange={(e) => cambiar({ link: e.target.value })}
                className={INPUT}
              />
              <datalist id="portada-links">
                {LINKS.map((l) => (
                  <option key={l} value={l} />
                ))}
              </datalist>
            </Campo>
            <Campo etiqueta="Desde" ayuda="Vacío = desde ya">
              <input type="date" value={s.desde || ""} onChange={(e) => cambiar({ desde: e.target.value || null })} className={INPUT} />
            </Campo>
            <Campo etiqueta="Hasta" ayuda="Vacío = sin fin. Se quita sola al día siguiente.">
              <input type="date" value={s.hasta || ""} onChange={(e) => cambiar({ hasta: e.target.value || null })} className={INPUT} />
            </Campo>
          </div>

          <label className="flex items-center gap-2 text-sm font-medium text-gray-800">
            <input type="checkbox" checked={!!s.activo} onChange={(e) => cambiar({ activo: e.target.checked })} className="w-4 h-4" />
            Encendida (se ve en la tienda)
          </label>

          {error && <p className="text-sm text-red-600">{error}</p>}

          {s.id && !auto && (
            <div className="pt-2">
              {confirmarBorrar ? (
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-gray-700">¿Borrar esta tarjeta?</span>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await borrarSlide(s.id);
                        onBorrado(s.id);
                      } catch {
                        setError("No se pudo borrar.");
                      }
                    }}
                    className="px-2.5 py-1 rounded-md bg-red-600 text-white font-semibold"
                  >
                    Sí, borrar
                  </button>
                  <button type="button" onClick={() => setConfirmarBorrar(false)} className="px-2.5 py-1 rounded-md border">
                    No
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmarBorrar(true)}
                  className="inline-flex items-center gap-1 text-sm text-red-600 underline"
                >
                  <Trash2 size={14} /> Borrar tarjeta
                </button>
              )}
            </div>
          )}
        </div>

        <div className="border-t bg-white px-4 py-3 sm:rounded-b-xl">
          <button
            type="button"
            onClick={guardar}
            disabled={guardando}
            className="w-full py-3 rounded-lg bg-[#A47E3B] text-white font-semibold disabled:opacity-60"
          >
            {guardando ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AdminPortada() {
  const navigate = useNavigate();
  const temporada = getTemporada();
  const [fotos, setFotos] = useState({});
  const [filas, setFilas] = useState(null); // null = sin tabla o error
  const [cargando, setCargando] = useState(true);
  const [editando, setEditando] = useState(null);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([getFotosPortada().then(setFotos), getSlidesPortada().then(setFilas)]).finally(() =>
      setCargando(false),
    );
  }, []);

  const avisar = (m) => {
    setMsg(m);
    setError("");
  };

  const guardarFoto = async (clave, imagen, titulo) => {
    setMsg("");
    setError("");
    try {
      await guardarFotoPortada(clave, imagen);
      setFotos((prev) => ({ ...prev, [clave]: imagen }));
      avisar(imagen ? `Foto de "${titulo}" guardada.` : `"${titulo}" regresó a su foto original.`);
    } catch {
      setError("No se pudo guardar. Revisa la conexión o los permisos.");
    }
  };

  const mover = async (i, d) => {
    const j = i + d;
    if (j < 0 || j >= filas.length) return;
    const nuevas = [...filas];
    [nuevas[i], nuevas[j]] = [nuevas[j], nuevas[i]];
    const antes = filas;
    setFilas(nuevas.map((s, k) => ({ ...s, orden: k })));
    try {
      await reordenarSlides(nuevas.map((s) => s.id));
    } catch {
      setFilas(antes);
      setError("No se pudo cambiar el orden.");
    }
  };

  const alternar = async (s) => {
    try {
      const nueva = await guardarSlide({ ...s, activo: !s.activo });
      setFilas((fs) => fs.map((x) => (x.id === s.id ? nueva : x)));
      avisar(nueva.activo ? `"${nueva.titulo}" encendida.` : `"${nueva.titulo}" apagada.`);
    } catch {
      setError("No se pudo guardar.");
    }
  };

  const vistaPrevia = filas ? slidesVisibles(filas, temporada, TEXTOS_TEMPORADA) : [];

  return (
    <div className="min-h-screen bg-gray-100 pb-16">
      <header className="bg-[#2C2C2C] text-white shadow-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 flex items-center gap-3">
          <button onClick={() => navigate("/admin")} aria-label="Volver" className="p-2 hover:bg-gray-700 rounded-md">
            <ArrowLeft size={20} />
          </button>
          <h1 className="text-lg sm:text-xl font-bold">Portada del inicio</h1>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-8">
        {msg && <p className="text-sm text-green-700">{msg}</p>}
        {error && <p className="text-sm text-red-600">{error}</p>}
        {cargando && <p className="text-sm text-gray-500">Cargando…</p>}

        {!cargando && (
          <section className="space-y-3">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-gray-900">Portada deslizable</h2>
                <p className="text-sm text-gray-500">Las tarjetas grandes de hasta arriba, en este orden.</p>
              </div>
              {filas && (
                <button
                  type="button"
                  onClick={() =>
                    setEditando({
                      orden: filas.length,
                      activo: true,
                      automatica: null,
                      etiqueta: "",
                      titulo: "",
                      texto: "",
                      boton: "Ver más",
                      link: "/",
                      imagen: null,
                      alt: "",
                      desde: null,
                      hasta: null,
                    })
                  }
                  className="shrink-0 inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#A47E3B] text-white text-sm font-semibold"
                >
                  <Plus size={16} /> Nueva tarjeta
                </button>
              )}
            </div>

            {!filas && (
              <p className="text-sm rounded-md bg-amber-50 border border-amber-200 text-amber-900 px-3 py-2">
                Para editar la portada, corre en Supabase el SQL de <b>scripts/sql/portada-slides.sql</b> y recarga.
                Mientras tanto la tienda muestra las tarjetas de siempre.
              </p>
            )}

            {filas && (
              <ul className="space-y-2">
                {filas.map((s, i) => {
                  const [txt, clase] = ESTADOS[estadoSlide(s, temporada)];
                  const auto = s.automatica === "temporada";
                  return (
                    <li key={s.id} className="bg-white rounded-xl border border-gray-200 p-3 flex items-center gap-3">
                      <div className="flex flex-col">
                        <button
                          type="button"
                          onClick={() => mover(i, -1)}
                          disabled={i === 0}
                          aria-label="Subir"
                          className="p-1 rounded hover:bg-gray-100 disabled:opacity-30"
                        >
                          <ArrowUp size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => mover(i, 1)}
                          disabled={i === filas.length - 1}
                          aria-label="Bajar"
                          className="p-1 rounded hover:bg-gray-100 disabled:opacity-30"
                        >
                          <ArrowDown size={16} />
                        </button>
                      </div>
                      {s.imagen ? (
                        <img src={s.imagen} alt="" className="w-20 h-14 sm:w-28 sm:h-16 object-cover rounded-md shrink-0" />
                      ) : (
                        <div className="w-20 h-14 sm:w-28 sm:h-16 rounded-md bg-gray-200 shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-gray-900 truncate">
                          {auto ? "Temporada (automática)" : s.titulo || "Sin título"}
                        </p>
                        <p className="text-xs text-gray-500 truncate">
                          {s.etiqueta && `${s.etiqueta} · `}
                          {s.link}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${clase}`}>{txt}</span>
                          {(s.desde || s.hasta) && (
                            <span className="text-[11px] text-gray-500">
                              {s.desde ? `desde ${fechaCorta(s.desde)}` : ""}
                              {s.desde && s.hasta ? " · " : ""}
                              {s.hasta ? `hasta ${fechaCorta(s.hasta)}` : ""}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-col sm:flex-row items-end sm:items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => alternar(s)}
                          className={`px-2 py-1 rounded-md text-xs font-semibold border ${
                            s.activo ? "border-green-300 bg-green-50 text-green-800" : "border-gray-300 bg-white text-gray-600"
                          }`}
                        >
                          {s.activo ? "Encendida" : "Apagada"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditando(s)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold border border-gray-300 bg-white text-gray-700"
                        >
                          <Pencil size={12} /> Editar
                        </button>
                      </div>
                    </li>
                  );
                })}
                {!filas.length && <li className="text-sm text-gray-500">No hay tarjetas. Agrega una con “Nueva tarjeta”.</li>}
              </ul>
            )}

            {filas && (
              <div className="pt-2">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
                  Vista previa (lo que se ve hoy en la tienda)
                </p>
                {vistaPrevia.length ? (
                  <HeroSlider key={vistaPrevia.map((s) => s.clave + s.image).join()} slides={vistaPrevia} />
                ) : (
                  <p className="text-sm text-gray-500">Hoy no se ve ninguna tarjeta.</p>
                )}
              </div>
            )}
          </section>
        )}

        {!cargando && (
          <section className="space-y-3">
            <div>
              <h2 className="text-lg font-bold text-gray-900">Colecciones</h2>
              <p className="text-sm text-gray-500">
                Las 4 tarjetas de abajo de la portada. Se ven cuadradas y un poco oscurecidas para que se lea el
                título. Al subir una foto se guarda de inmediato.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {TARJETAS_PORTADA.map((t) => {
                const propia = fotos[t.clave];
                return (
                  <div key={t.clave} className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
                    <h3 className="font-semibold text-gray-900">{t.title}</h3>
                    <img src={propia || t.image} alt={t.title} className="w-full h-48 object-cover rounded-lg" />
                    <ImageUploader
                      value={null}
                      onChange={(url) => url && guardarFoto(t.clave, url, t.title)}
                      bucket="perfumsImages"
                    />
                    {propia && (
                      <button
                        onClick={() => guardarFoto(t.clave, null, t.title)}
                        className="text-xs text-gray-500 hover:text-red-600 underline"
                      >
                        Regresar a la foto original
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>

      {editando && (
        <EditorSlide
          inicial={editando}
          onCerrar={() => setEditando(null)}
          onGuardado={(fila) => {
            setFilas((fs) => (fs.some((x) => x.id === fila.id) ? fs.map((x) => (x.id === fila.id ? fila : x)) : [...fs, fila]));
            setEditando(null);
            avisar(`"${fila.titulo || "Temporada"}" guardada.`);
          }}
          onBorrado={(id) => {
            setFilas((fs) => fs.filter((x) => x.id !== id));
            setEditando(null);
            avisar("Tarjeta borrada.");
          }}
        />
      )}
    </div>
  );
}
