import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  LogOut,
  Package,
  Plus,
  MessageSquareQuote,
  MessagesSquare,
  Building2,
  Bell,
  Ticket,
  Newspaper,
  Link2,
  Sparkles,
  PenLine,
  Images,
  LayoutGrid,
  Calculator,
  ShoppingBag,
  Gift,
  Star,
  BookOpen,
  CalendarDays,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { getCountAvisosNuevos } from "../functions/getAvisosStock";
import MinDecantControl from "../ui/MinDecantControl";
import ConfigVipControl from "../ui/ConfigVipControl";
import IndexNowControl from "../ui/IndexNowControl";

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

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-[#2C2C2C] text-white shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold">Panel de Admin</h1>
            <p className="text-xs text-gray-400">
              Conectado como: {user?.email}
            </p>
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

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <div className="bg-white rounded-2xl shadow-md p-8 mb-6">
          <h2 className="text-2xl font-bold text-gray-900 mb-2">
            Bienvenido Diego
          </h2>
          <p className="text-gray-600">
            Desde aquí podrás administrar tu catálogo de perfumes.
          </p>
          <a
            href="/admin/pedidos-botellas"
            className="inline-block mt-4 mr-3 bg-[#2C2C2C] text-white px-5 py-2.5 rounded-lg font-semibold hover:bg-black"
          >
            📦 Pedidos de botellas
          </a>
          <a
            href="/admin/tandas"
            className="inline-block mt-4 mr-3 border border-[#2C2C2C] text-[#2C2C2C] px-5 py-2.5 rounded-lg font-semibold hover:bg-gray-50"
          >
            🗓️ Tandas
          </a>
          <a
            href="/admin/ajuste-precios"
            className="inline-block mt-4 mr-3 border border-gray-300 text-gray-700 px-5 py-2.5 rounded-lg font-semibold hover:bg-gray-50"
          >
            🏷️ Ajustar precios por casa
          </a>
          <a
            href="/admin/vip"
            className="inline-block mt-4 mr-3 border border-[#A47E3B] text-[#A47E3B] px-5 py-2.5 rounded-lg font-semibold hover:bg-[#faf6ef]"
          >
            👑 Clientes VIP
          </a>
        </div>

        {/* Sección Pedidos de botellas (lo que antes era el Excel) */}
        <div className="mb-6">
          <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-3">
            Compras y ventas de botellas
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              onClick={() => navigate("/admin/pedidos-botellas")}
              className="bg-white rounded-xl shadow-sm p-6 border-2 border-[#A47E3B] hover:shadow-md transition-all text-left"
            >
              <BookOpen className="text-[#A47E3B] mb-3" size={28} />
              <h3 className="font-semibold text-gray-900 mb-1">Pedidos de botellas</h3>
              <p className="text-sm text-gray-600">
                Órdenes a proveedores, guías de rastreo, cajas, proveedores, clientes, ganancia y resumen por mes
              </p>
            </button>
            <button
              onClick={() => navigate("/admin/tandas")}
              className="bg-white rounded-xl shadow-sm p-6 border border-gray-200 hover:shadow-md hover:border-[#A47E3B] transition-all text-left"
            >
              <CalendarDays className="text-[#A47E3B] mb-3" size={28} />
              <h3 className="font-semibold text-gray-900 mb-1">Tandas</h3>
              <p className="text-sm text-gray-600">
                Lugares, pagos semanales (toca la semana para marcarla pagada), atrasados y entregas
              </p>
            </button>
          </div>
        </div>

        {/* Sección Avisos de stock */}
        <div className="mb-6">
          <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-3">
            Avisos de stock
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              onClick={() => navigate("/admin/avisos")}
              className="relative bg-white rounded-xl shadow-sm p-6 border border-gray-200 hover:shadow-md hover:border-[#A47E3B] transition-all text-left"
            >
              {conteoNuevos > 0 && (
                <span className="absolute top-3 right-3 bg-red-600 text-white text-xs font-bold rounded-full min-w-[24px] h-6 flex items-center justify-center px-2 shadow-md">
                  {conteoNuevos}
                </span>
              )}
              <Bell
                className={conteoNuevos > 0 ? "text-red-600 mb-3" : "text-[#A47E3B] mb-3"}
                size={28}
              />
              <h3 className="font-semibold text-gray-900 mb-1">
                Avisos pendientes
                {conteoNuevos > 0 && (
                  <span className="ml-2 text-red-600 text-xs font-bold uppercase">
                    · {conteoNuevos === 1 ? "1 nuevo" : `${conteoNuevos} nuevos`}
                  </span>
                )}
              </h3>
              <p className="text-sm text-gray-600">
                Clientes que pidieron aviso cuando llegue un perfume Próximamente
              </p>
            </button>
          </div>
        </div>

        {/* Sección Perfumes */}
        <div className="mb-6">
          <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-3">
            Perfumes
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              onClick={() => navigate("/admin/perfumes")}
              className="bg-white rounded-xl shadow-sm p-6 border border-gray-200 hover:shadow-md hover:border-[#A47E3B] transition-all text-left"
            >
              <Package className="text-[#A47E3B] mb-3" size={28} />
              <h3 className="font-semibold text-gray-900 mb-1">
                Ver y editar perfumes
              </h3>
              <p className="text-sm text-gray-600">
                Lista completa del catálogo con buscador
              </p>
            </button>

            <button
              onClick={() => navigate("/admin/perfumes/nuevo")}
              className="bg-white rounded-xl shadow-sm p-6 border border-gray-200 hover:shadow-md hover:border-[#A47E3B] transition-all text-left"
            >
              <Plus className="text-[#A47E3B] mb-3" size={28} />
              <h3 className="font-semibold text-gray-900 mb-1">
                Agregar perfume
              </h3>
              <p className="text-sm text-gray-600">
                Crear un perfume nuevo en el catálogo
              </p>
            </button>

            <button
              onClick={() => navigate("/admin/temporada")}
              className="bg-white rounded-xl shadow-sm p-6 border border-gray-200 hover:shadow-md hover:border-[#A47E3B] transition-all text-left"
            >
              <Sparkles className="text-[#A47E3B] mb-3" size={28} />
              <h3 className="font-semibold text-gray-900 mb-1">
                Colección de temporada
              </h3>
              <p className="text-sm text-gray-600">
                Elige qué perfumes salen en la colección de Halloween / Día de Muertos
              </p>
            </button>

            <button
              onClick={() => navigate("/admin/vincular")}
              className="bg-white rounded-xl shadow-sm p-6 border border-gray-200 hover:shadow-md hover:border-[#A47E3B] transition-all text-left"
            >
              <Link2 className="text-[#A47E3B] mb-3" size={28} />
              <h3 className="font-semibold text-gray-900 mb-1">
                Vincular decants y botellas
              </h3>
              <p className="text-sm text-gray-600">
                Revisa cuáles están enlazados y vincula los que estén escritos distinto
              </p>
            </button>

            <button
              onClick={() => navigate("/admin/imagenes")}
              className="bg-white rounded-xl shadow-sm p-6 border border-gray-200 hover:shadow-md hover:border-[#A47E3B] transition-all text-left"
            >
              <Images className="text-[#A47E3B] mb-3" size={28} />
              <h3 className="font-semibold text-gray-900 mb-1">
                Unificar fotos
              </h3>
              <p className="text-sm text-gray-600">
                Elige una sola foto para el decant y la botella de cada perfume
              </p>
            </button>

            <button
              onClick={() => navigate("/admin/portada")}
              className="bg-white rounded-xl shadow-sm p-6 border border-gray-200 hover:shadow-md hover:border-[#A47E3B] transition-all text-left"
            >
              <LayoutGrid className="text-[#A47E3B] mb-3" size={28} />
              <h3 className="font-semibold text-gray-900 mb-1">
                Fotos de la portada
              </h3>
              <p className="text-sm text-gray-600">
                Cambia las fotos de las tarjetas Decants, Mejor vendidos y Botellas
              </p>
            </button>

            <button
              onClick={() => navigate("/admin/cotizador")}
              className="bg-white rounded-xl shadow-sm p-6 border border-gray-200 hover:shadow-md hover:border-[#A47E3B] transition-all text-left"
            >
              <Calculator className="text-[#A47E3B] mb-3" size={28} />
              <h3 className="font-semibold text-gray-900 mb-1">
                Cotizador de botellas
              </h3>
              <p className="text-sm text-gray-600">
                De dólares a precio final con IVA, ISR, ganancia y envío, y mensaje para el cliente
              </p>
            </button>

            <button
              onClick={() => navigate("/admin/pedidos-web")}
              className="bg-white rounded-xl shadow-sm p-6 border border-gray-200 hover:shadow-md hover:border-[#A47E3B] transition-all text-left"
            >
              <ShoppingBag className="text-[#A47E3B] mb-3" size={28} />
              <h3 className="font-semibold text-gray-900 mb-1">
                Pedidos de la tienda
              </h3>
              <p className="text-sm text-gray-600">
                Pedidos con número que llegaron por la página, también los que no se enviaron
              </p>
            </button>

            <button
              onClick={() => navigate("/admin/regalos-calendario")}
              className="bg-white rounded-xl shadow-sm p-6 border border-gray-200 hover:shadow-md hover:border-[#A47E3B] transition-all text-left"
            >
              <Gift className="text-[#A47E3B] mb-3" size={28} />
              <h3 className="font-semibold text-gray-900 mb-1">
                Regalos del calendario
              </h3>
              <p className="text-sm text-gray-600">
                Códigos sorpresa de los calendarios de adviento: crea, imprime y ve quién canjeó qué
              </p>
            </button>

            <button
              onClick={() => navigate("/admin/calendario-recomendados")}
              className="bg-white rounded-xl shadow-sm p-6 border border-gray-200 hover:shadow-md hover:border-[#A47E3B] transition-all text-left"
            >
              <Star className="text-[#A47E3B] mb-3" size={28} />
              <h3 className="font-semibold text-gray-900 mb-1">
                Recomendados del calendario
              </h3>
              <p className="text-sm text-gray-600">
                Los decants que recomiendas para el calendario de adviento
              </p>
            </button>
          </div>
        </div>

        {/* Sección Testimonios */}
        <div className="mb-6">
          <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-3">
            Testimonios
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              onClick={() => navigate("/admin/testimonios")}
              className="bg-white rounded-xl shadow-sm p-6 border border-gray-200 hover:shadow-md hover:border-[#A47E3B] transition-all text-left"
            >
              <MessagesSquare className="text-[#A47E3B] mb-3" size={28} />
              <h3 className="font-semibold text-gray-900 mb-1">
                Ver y editar testimonios
              </h3>
              <p className="text-sm text-gray-600">
                Lista de testimonios reales de clientes
              </p>
            </button>

            <button
              onClick={() => navigate("/admin/testimonios/nuevo")}
              className="bg-white rounded-xl shadow-sm p-6 border border-gray-200 hover:shadow-md hover:border-[#A47E3B] transition-all text-left"
            >
              <MessageSquareQuote className="text-[#A47E3B] mb-3" size={28} />
              <h3 className="font-semibold text-gray-900 mb-1">
                Agregar testimonio
              </h3>
              <p className="text-sm text-gray-600">
                Crear un testimonio nuevo
              </p>
            </button>
          </div>
        </div>

        {/* Sección Casas */}
        <div className="mb-6">
          <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-3">
            Casas
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              onClick={() => navigate("/admin/casas")}
              className="bg-white rounded-xl shadow-sm p-6 border border-gray-200 hover:shadow-md hover:border-[#A47E3B] transition-all text-left"
            >
              <Building2 className="text-[#A47E3B] mb-3" size={28} />
              <h3 className="font-semibold text-gray-900 mb-1">
                Editar casas
              </h3>
              <p className="text-sm text-gray-600">
                Subir imagen y descripción de cada casa
              </p>
            </button>
          </div>
        </div>

        {/* Sección Cupones */}
        <div className="mb-6">
          <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-3">
            Cupones
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              onClick={() => navigate("/admin/cupones")}
              className="bg-white rounded-xl shadow-sm p-6 border border-gray-200 hover:shadow-md hover:border-[#A47E3B] transition-all text-left"
            >
              <Ticket className="text-[#A47E3B] mb-3" size={28} />
              <h3 className="font-semibold text-gray-900 mb-1">
                Cupones de descuento
              </h3>
              <p className="text-sm text-gray-600">
                Crear, activar y desactivar códigos de descuento
              </p>
            </button>
          </div>
        </div>

        {/* Sección Blog */}
        <div className="mb-6">
          <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-3">
            Blog
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              onClick={() => navigate("/admin/blog")}
              className="bg-white rounded-xl shadow-sm p-6 border border-gray-200 hover:shadow-md hover:border-[#A47E3B] transition-all text-left"
            >
              <Newspaper className="text-[#A47E3B] mb-3" size={28} />
              <h3 className="font-semibold text-gray-900 mb-1">
                Ver y editar posts
              </h3>
              <p className="text-sm text-gray-600">
                Lista de reseñas y artículos del blog
              </p>
            </button>

            <button
              onClick={() => navigate("/admin/blog/nuevo")}
              className="bg-white rounded-xl shadow-sm p-6 border border-gray-200 hover:shadow-md hover:border-[#A47E3B] transition-all text-left"
            >
              <PenLine className="text-[#A47E3B] mb-3" size={28} />
              <h3 className="font-semibold text-gray-900 mb-1">
                Escribir post
              </h3>
              <p className="text-sm text-gray-600">
                Crear una reseña o artículo nuevo
              </p>
            </button>
          </div>
        </div>

        {/* Bazar — hasta el fondo del panel (se usa poco) */}
        <div className="mt-8">
          <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-3">Bazar</h3>
          <div className="flex flex-wrap gap-3 mb-4">
            <a
              href="/admin/pedido-rapido"
              className="inline-block bg-[#A47E3B] text-white px-5 py-2.5 rounded-lg font-semibold hover:bg-[#8b6d32]"
            >
              🧾 Pedido rápido (bazar)
            </a>
            <a
              href="/admin/ventas-bazar"
              className="inline-block border border-[#A47E3B] text-[#A47E3B] px-5 py-2.5 rounded-lg font-semibold hover:bg-[#faf6ef]"
            >
              📊 Ventas del bazar
            </a>
          </div>
          <MinDecantControl />
        </div>

        <div className="mt-8">
          <ConfigVipControl />
        </div>

        <div className="mt-8">
          <IndexNowControl />
        </div>


      </main>
    </div>
  );
}