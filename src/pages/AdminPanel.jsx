import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  LogOut,
  Package,
  MessagesSquare,
  Building2,
  Bell,
  Ticket,
  Newspaper,
  Link2,
  Sparkles,
  Images,
  LayoutGrid,
  Calculator,
  ShoppingBag,
  Gift,
  Star,
  BookOpen,
  Crown,
  Tag,
  Receipt,
  BarChart3,
  ChevronDown,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { getCountAvisosNuevos } from "../functions/getAvisosStock";
import MinDecantControl from "../ui/MinDecantControl";
import ConfigVipControl from "../ui/ConfigVipControl";
import IndexNowControl from "../ui/IndexNowControl";

// Panel de admin acomodado por uso: lo diario arriba; catálogo, clientes y
// contenido después; el calendario de adviento aparte (se quita después de
// Navidad) y los ajustes y el bazar plegados en "Ajustes y bazar".

/** Tarjeta de acceso. `agregar` pone un botón "+ ..." dentro de la misma tarjeta. */
function Acceso({ icono, titulo, texto, onClick, agregar, destacado = false, aviso = 0 }) {
  const Icono = icono;
  return (
    <div
      className={`relative bg-white rounded-xl shadow-sm border hover:shadow-md transition-all ${
        destacado ? "border-2 border-[#A47E3B]" : "border-gray-200 hover:border-[#A47E3B]"
      }`}
    >
      <button type="button" onClick={onClick} className="w-full h-full text-left p-4">
        <Icono className={`${aviso > 0 ? "text-red-600" : "text-[#A47E3B]"} mb-2`} size={22} />
        <h3 className="font-semibold text-gray-900 text-sm sm:text-base leading-tight pr-6">
          {titulo}
          {aviso > 0 && (
            <span className="ml-1.5 text-red-600 text-xs font-bold uppercase whitespace-nowrap">
              · {aviso === 1 ? "1 nuevo" : `${aviso} nuevos`}
            </span>
          )}
        </h3>
        {texto && <p className="text-xs text-gray-500 mt-1 leading-snug">{texto}</p>}
        {/* Espacio para el botón "+ Agregar" de abajo. */}
        {agregar && <span className="block h-7" />}
      </button>
      {aviso > 0 && (
        <span className="absolute top-3 right-3 bg-red-600 text-white text-xs font-bold rounded-full min-w-[22px] h-[22px] flex items-center justify-center px-1.5">
          {aviso}
        </span>
      )}
      {agregar && (
        <button
          type="button"
          onClick={agregar.onClick}
          className="absolute left-4 bottom-3 text-xs font-semibold text-[#A47E3B] border border-[#A47E3B] rounded-md px-2 py-1 hover:bg-[#faf6ef]"
        >
          + {agregar.texto}
        </button>
      )}
    </div>
  );
}

function Seccion({ titulo, children }) {
  return (
    <section className="mb-7">
      <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2.5">{titulo}</h2>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">{children}</div>
    </section>
  );
}

export default function AdminPanel() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [conteoNuevos, setConteoNuevos] = useState(0);

  useEffect(() => {
    getCountAvisosNuevos().then(setConteoNuevos);
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate("/admin/login");
  };

  const ir = (ruta) => () => navigate(ruta);

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-[#2C2C2C] text-white shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold">Panel de Admin</h1>
            <p className="text-xs text-gray-400">Conectado como: {user?.email}</p>
          </div>
          <button
            onClick={handleLogout}
            className="flex items-center gap-2 bg-[#A47E3B] hover:bg-[#D4AF7A] px-4 py-2 rounded-md text-sm font-semibold transition-colors"
          >
            <LogOut size={16} />
            Salir
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        <Seccion titulo="Uso diario">
          <Acceso
            icono={BookOpen}
            titulo="Pedidos de botellas"
            texto="Órdenes, guías, cajas, tandas, proveedores, clientes y resumen"
            onClick={ir("/admin/pedidos-botellas")}
            destacado
          />
          <Acceso
            icono={ShoppingBag}
            titulo="Pedidos de la tienda"
            texto="Pedidos con número que llegaron por la página"
            onClick={ir("/admin/pedidos-web")}
          />
          <Acceso
            icono={Bell}
            titulo="Avisos de stock"
            texto="Quién pidió aviso de un perfume Próximamente"
            onClick={ir("/admin/avisos")}
            aviso={conteoNuevos}
          />
          <Acceso
            icono={Calculator}
            titulo="Cotizador de botellas"
            texto="De dólares a precio final y mensaje para el cliente"
            onClick={ir("/admin/cotizador")}
          />
        </Seccion>

        <Seccion titulo="Catálogo">
          <Acceso
            icono={Package}
            titulo="Perfumes"
            texto="Ver y editar el catálogo"
            onClick={ir("/admin/perfumes")}
            agregar={{ texto: "Agregar", onClick: ir("/admin/perfumes/nuevo") }}
          />
          <Acceso icono={Building2} titulo="Casas" texto="Imagen y descripción de cada casa" onClick={ir("/admin/casas")} />
          <Acceso
            icono={Tag}
            titulo="Ajustar precios por casa"
            texto="Subir o bajar precios de toda una casa"
            onClick={ir("/admin/ajuste-precios")}
          />
          <Acceso
            icono={Sparkles}
            titulo="Colección de temporada"
            texto="Qué perfumes salen en la colección"
            onClick={ir("/admin/temporada")}
          />
          <Acceso
            icono={LayoutGrid}
            titulo="Portada del inicio"
            texto="Tarjetas de arriba: fotos, promos, links y fechas"
            onClick={ir("/admin/portada")}
          />
          <Acceso
            icono={Link2}
            titulo="Vincular decants y botellas"
            texto="Enlaza los que estén escritos distinto"
            onClick={ir("/admin/vincular")}
          />
          <Acceso
            icono={Images}
            titulo="Unificar fotos"
            texto="Una sola foto para decant y botella"
            onClick={ir("/admin/imagenes")}
          />
        </Seccion>

        <Seccion titulo="Clientes y contenido">
          <Acceso icono={Ticket} titulo="Cupones" texto="Códigos de descuento" onClick={ir("/admin/cupones")} />
          <Acceso icono={Crown} titulo="Clientes VIP" texto="Clientes y beneficios VIP" onClick={ir("/admin/vip")} />
          <Acceso
            icono={MessagesSquare}
            titulo="Testimonios"
            texto="Testimonios de clientes"
            onClick={ir("/admin/testimonios")}
            agregar={{ texto: "Agregar", onClick: ir("/admin/testimonios/nuevo") }}
          />
          <Acceso
            icono={Newspaper}
            titulo="Blog"
            texto="Reseñas y artículos"
            onClick={ir("/admin/blog")}
            agregar={{ texto: "Escribir", onClick: ir("/admin/blog/nuevo") }}
          />
        </Seccion>

        {/* Temporada: se puede quitar completa después de Navidad. */}
        <Seccion titulo="Calendario de adviento">
          <Acceso
            icono={Gift}
            titulo="Regalos del calendario"
            texto="Códigos sorpresa: crear, imprimir y ver canjes"
            onClick={ir("/admin/regalos-calendario")}
          />
          <Acceso
            icono={Star}
            titulo="Recomendados del calendario"
            texto="Decants que recomiendas para el calendario"
            onClick={ir("/admin/calendario-recomendados")}
          />
        </Seccion>

        <details className="group mb-8">
          <summary className="cursor-pointer list-none inline-flex items-center gap-1.5 text-xs font-semibold text-gray-500 uppercase tracking-wide">
            Ajustes y bazar
            <ChevronDown size={14} className="transition-transform group-open:rotate-180" />
          </summary>
          <div className="mt-3 space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              <Acceso icono={Receipt} titulo="Pedido rápido (bazar)" onClick={ir("/admin/pedido-rapido")} />
              <Acceso icono={BarChart3} titulo="Ventas del bazar" onClick={ir("/admin/ventas-bazar")} />
            </div>
            <MinDecantControl />
            <ConfigVipControl />
            <IndexNowControl />
          </div>
        </details>
      </main>
    </div>
  );
}
