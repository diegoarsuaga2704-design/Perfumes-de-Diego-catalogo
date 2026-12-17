import { Link } from "react-router-dom";

// Encabezado y márgenes iguales para todas las secciones del inicio.
export default function Seccion({ titulo, to, verTodo = "Ver todo", children }) {
  return (
    <section className="border-t border-gray-200 py-10 sm:py-14">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-6 sm:mb-8">
          <h2 className="pdd-serif text-3xl sm:text-4xl text-gray-900">{titulo}</h2>
          {to && (
            <Link to={to} className="inline-block mt-1 text-sm text-[#A47E3B] font-semibold hover:underline">
              {verTodo} →
            </Link>
          )}
        </div>
        {children}
      </div>
    </section>
  );
}
