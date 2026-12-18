import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { imagenThumb } from "../../functions/imagenThumb";

const PAUSA_MS = 6000;

// Portada deslizable. Se mueve con el dedo, arrastrando con el mouse, con los
// puntos o sola; en cuanto el cliente la toca, deja de moverse sola.
export default function HeroSlider({ slides = [] }) {
  const ref = useRef(null);
  const [actual, setActual] = useState(0);
  const [detenido, setDetenido] = useState(false);
  const [encima, setEncima] = useState(false);
  // Las demás fotos se bajan en cuanto termina la primera, para que ya estén
  // listas al deslizar.
  const [primeraLista, setPrimeraLista] = useState(false);
  // Arrastre con el mouse (en celular ya se desliza con el dedo).
  const arrastre = useRef(null);
  const recienArrastrado = useRef(false);

  const ir = (i, suave = true) => {
    const el = ref.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: suave ? "smooth" : "instant" });
  };

  useEffect(() => {
    if (detenido || encima || slides.length < 2) return undefined;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    const t = setTimeout(() => {
      if (!document.hidden) ir((actual + 1) % slides.length);
    }, PAUSA_MS);
    return () => clearTimeout(t);
  }, [actual, detenido, encima, slides.length]);

  // Al girar el celular o cambiar el tamaño, la foto actual queda centrada.
  useEffect(() => {
    const ajustar = () => ir(actual, false);
    window.addEventListener("resize", ajustar);
    return () => window.removeEventListener("resize", ajustar);
  }, [actual]);

  if (!slides.length) return null;

  const empezarArrastre = (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0 || slides.length < 2) return;
    e.preventDefault(); // sin seleccionar texto ni arrastrar la imagen
    arrastre.current = { x: e.clientX, left: ref.current.scrollLeft, movio: false, id: e.pointerId };
  };
  const moverArrastre = (e) => {
    const a = arrastre.current;
    const el = ref.current;
    if (!a || !el) return;
    const dx = e.clientX - a.x;
    if (!a.movio && Math.abs(dx) < 6) return; // un clic normal abre la colección
    if (!a.movio) {
      a.movio = true;
      setDetenido(true);
      el.style.scrollSnapType = "none";
      el.setPointerCapture?.(a.id);
    }
    el.scrollLeft = a.left - dx;
  };
  const soltarArrastre = (e) => {
    const a = arrastre.current;
    const el = ref.current;
    arrastre.current = null;
    if (!a?.movio || !el) return;
    recienArrastrado.current = true;
    el.releasePointerCapture?.(a.id);
    // Basta con arrastrar un poco (60 px) para pasar a la siguiente o anterior.
    const dx = e.clientX - a.x;
    const desde = Math.round(a.left / el.clientWidth);
    const destino = Math.max(0, Math.min(slides.length - 1, desde + (dx < -60 ? 1 : dx > 60 ? -1 : 0)));
    ir(destino);
    setTimeout(() => {
      if (ref.current) ref.current.style.scrollSnapType = "";
    }, 450);
  };

  return (
    <section
      aria-roledescription="carrusel"
      aria-label="Destacados"
      className="relative"
      onMouseEnter={() => setEncima(true)}
      onMouseLeave={() => setEncima(false)}
      onFocus={() => setEncima(true)}
      onBlur={() => setEncima(false)}
    >
      <div
        ref={ref}
        onScroll={(e) => {
          const el = e.currentTarget;
          if (el.clientWidth) setActual(Math.round(el.scrollLeft / el.clientWidth));
        }}
        onTouchStart={() => setDetenido(true)}
        onPointerDown={empezarArrastre}
        onPointerMove={moverArrastre}
        onPointerUp={soltarArrastre}
        onPointerCancel={soltarArrastre}
        // Después de arrastrar, soltar no abre la colección.
        onClickCapture={(e) => {
          if (recienArrastrado.current) {
            e.preventDefault();
            e.stopPropagation();
            recienArrastrado.current = false;
          }
        }}
        onWheel={(e) => Math.abs(e.deltaX) > Math.abs(e.deltaY) && setDetenido(true)}
        className="flex overflow-x-auto snap-x snap-mandatory shadow-sm md:rounded-lg bg-[#141014] md:cursor-grab md:active:cursor-grabbing select-none"
        style={{ scrollbarWidth: "none" }}
      >
        {slides.map((s, i) => {
          // Link a otra página (http…): se abre en otra pestaña.
          const externo = /^https?:\/\//i.test(s.to || "");
          const Enlace = externo ? "a" : Link;
          const destino = externo ? { href: s.to, target: "_blank", rel: "noopener noreferrer" } : { to: s.to };
          return (
          <Enlace
            key={s.clave}
            {...destino}
            draggable={false}
            tabIndex={i === actual ? 0 : -1}
            className="group relative shrink-0 w-full snap-center overflow-hidden aspect-[4/5] sm:aspect-[16/10] md:aspect-[16/7] bg-[#141014] text-white md:flex"
          >
            <div className="absolute inset-0 md:relative md:order-2 md:w-1/2 md:h-full">
              {s.image && (
                <img
                  src={imagenThumb(s.image, 900)}
                  alt={s.alt || s.title}
                  loading={i === 0 || primeraLista ? "eager" : "lazy"}
                  fetchPriority={i === 0 ? "high" : "auto"}
                  decoding="async"
                  draggable={false}
                  onLoad={() => i === 0 && setPrimeraLista(true)}
                  onError={(e) => {
                    if (e.currentTarget.src !== s.image) e.currentTarget.src = s.image;
                  }}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              )}
              {/* En celular el texto va sobre la foto; en computadora, a un lado. */}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent md:bg-gradient-to-r md:from-[#141014] md:via-transparent" />
            </div>
            <div className="absolute inset-x-0 bottom-0 px-6 pb-12 text-center md:static md:w-1/2 md:order-1 md:flex md:flex-col md:justify-center md:items-start md:text-left md:px-14 md:pb-0">
              {s.etiqueta && (
                <p className="text-xs uppercase tracking-[0.2em] text-[#D4AF7A] mb-2">{s.etiqueta}</p>
              )}
              <h2 className="pdd-serif text-4xl md:text-5xl lg:text-6xl leading-none mb-3">{s.title}</h2>
              <p className="text-sm md:text-base text-gray-200 max-w-sm mx-auto md:mx-0">{s.texto}</p>
              <span className="inline-block mt-5 border border-white/80 px-5 py-2.5 text-sm font-semibold group-hover:bg-white group-hover:text-black transition-colors">
                {s.boton}
              </span>
            </div>
          </Enlace>
          );
        })}
      </div>

      {slides.length > 1 && (
        <div className="absolute bottom-1 inset-x-0 flex justify-center">
          {slides.map((s, i) => (
            <button
              key={s.clave}
              type="button"
              aria-label={`Ver ${s.title}`}
              aria-current={i === actual}
              onClick={() => {
                setDetenido(true);
                ir(i);
              }}
              className="px-1.5 py-3"
            >
              <span
                className={`block h-2 rounded-full transition-all duration-300 ${
                  i === actual ? "w-6 bg-white" : "w-2 bg-gray-400"
                }`}
              />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
