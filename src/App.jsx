import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { lazy, Suspense } from "react";
import AppLayout from "./ui/AppLayout";
import ProtectedAdminRoute from "./ui/ProtectedAdminRoute";
import RouterErrorElement from "./ui/RouterErrorElement";
import LoadingSpinner from "./ui/LoadingSpinner";

// Páginas cargadas bajo demanda (code-splitting). Así el visitante de TikTok
// no descarga el panel de admin ni páginas que no va a ver en la primera carga.
const Home = lazy(() => import("./pages/Home"));
const FAQs = lazy(() => import("./pages/FAQs"));
const Testimonios = lazy(() => import("./pages/Testimonios"));
const PedidoEspecial = lazy(() => import("./pages/PedidoEspecial"));
const ExperienciaPrivada = lazy(() => import("./pages/ExperienciaPrivada"));
const CalendarioAdviento = lazy(() => import("./pages/CalendarioAdviento"));
const BestSellers = lazy(() => import("./pages/BestSellers"));
const Temporada = lazy(() => import("./pages/Temporada"));
const VistoEnTikTok = lazy(() => import("./pages/VistoEnTikTok"));
const NotFound = lazy(() => import("./pages/NotFound"));
const ProductDetail = lazy(() => import("./pages/ProductDetail"));
const Prehome = lazy(() => import("./pages/Prehome"));
const CheckoutPage = lazy(() => import("./pages/CheckoutPage"));
const Pago = lazy(() => import("./pages/Pago"));
const Casas = lazy(() => import("./pages/Casas"));
const SobreMi = lazy(() => import("./pages/SobreMi"));
const Terminos = lazy(() => import("./pages/Terminos"));
const Privacidad = lazy(() => import("./pages/Privacidad"));
const Blog = lazy(() => import("./pages/Blog"));
const BlogPost = lazy(() => import("./pages/BlogPost"));

const AdminLogin = lazy(() => import("./pages/AdminLogin"));
const AdminPanel = lazy(() => import("./pages/AdminPanel"));
const AdminPedidoRapido = lazy(() => import("./pages/AdminPedidoRapido"));
const AdminVentasBazar = lazy(() => import("./pages/AdminVentasBazar"));
const AdminAjustePrecios = lazy(() => import("./pages/AdminAjustePrecios"));
const AdminVipClientes = lazy(() => import("./pages/AdminVipClientes"));
const AdminVipCliente = lazy(() => import("./pages/AdminVipCliente"));
const AdminPerfumesList = lazy(() => import("./pages/AdminPerfumesList"));
const AdminPerfumeEdit = lazy(() => import("./pages/AdminPerfumeEdit"));
const AdminPerfumeCreate = lazy(() => import("./pages/AdminPerfumeCreate"));
const AdminVincular = lazy(() => import("./pages/AdminVincular"));
const AdminImagenes = lazy(() => import("./pages/AdminImagenes"));
const AdminPortada = lazy(() => import("./pages/AdminPortada"));
const AdminCotizador = lazy(() => import("./pages/AdminCotizador"));
const AdminPedidosWeb = lazy(() => import("./pages/AdminPedidosWeb"));
const AdminLibroBotellas = lazy(() => import("./pages/AdminLibroBotellas"));
const AdminTandas = lazy(() => import("./pages/AdminTandas"));
const AdminRegalosCalendario = lazy(() => import("./pages/AdminRegalosCalendario"));
const AdminCalendarioRecomendados = lazy(() => import("./pages/AdminCalendarioRecomendados"));
const AdminTemporada = lazy(() => import("./pages/AdminTemporada"));
const AdminTestimoniosList = lazy(() => import("./pages/AdminTestimoniosList"));
const AdminTestimonioCreate = lazy(() =>
  import("./pages/AdminTestimonioCreate"),
);
const AdminTestimonioEdit = lazy(() => import("./pages/AdminTestimonioEdit"));
const AdminCasasList = lazy(() => import("./pages/AdminCasasList"));
const AdminCasaEdit = lazy(() => import("./pages/AdminCasaEdit"));
const AdminAvisos = lazy(() => import("./pages/AdminAvisos"));
const AdminCodigosList = lazy(() => import("./pages/AdminCodigosList"));
const AdminBlogList = lazy(() => import("./pages/AdminBlogList"));
const AdminBlogForm = lazy(() => import("./pages/AdminBlogForm"));

const router = createBrowserRouter([
  // Rutas públicas con AppLayout
  {
    element: <AppLayout />,
    errorElement: <RouterErrorElement />,
    children: [
      { path: "/", element: <Prehome /> },
      { path: "/home", element: <Home /> },
      { path: "/checkout", element: <CheckoutPage /> },
      { path: "/pago", element: <Pago /> },
      { path: "/botellas", element: <Home forcedMode="stock" /> },
      { path: "/decants", element: <Home forcedMode="decants" /> },
      { path: "/casa/:slug", element: <Home /> },
      { path: "/faqs", element: <FAQs /> },
      { path: "/testimonios", element: <Testimonios /> },
      { path: "/casas", element: <Casas /> },
      { path: "/best-sellers", element: <BestSellers /> },
      { path: "/temporada", element: <Temporada /> },
      { path: "/tiktok", element: <VistoEnTikTok /> },
      { path: "/recien-llegados", element: <Home forcedMode="recientes" /> },
      { path: "/sobre-mi", element: <SobreMi /> },
      { path: "/pedido-especial", element: <PedidoEspecial /> },
      { path: "/terminos", element: <Terminos /> },
      { path: "/privacidad", element: <Privacidad /> },
      { path: "/blog", element: <Blog /> },
      { path: "/blog/:slug", element: <BlogPost /> },
      { path: "/product/:nombre/:id", element: <ProductDetail /> },
      { path: "*", element: <NotFound /> },
    ],
  },

  // Experiencia privada (VIP) — sin AppLayout, pantalla completa inmersiva
  {
    path: "/experiencia-privada",
    element: <ExperienciaPrivada />,
  },

  // Calendario de adviento — link privado, sin AppLayout
  {
    path: "/calendario-adviento",
    element: <CalendarioAdviento />,
  },

  // Rutas de admin (sin AppLayout)
  {
    path: "/admin/login",
    element: <AdminLogin />,
    errorElement: <RouterErrorElement />,
  },
  {
    path: "/admin",
    element: (
      <ProtectedAdminRoute>
        <AdminPanel />
      </ProtectedAdminRoute>
    ),
    errorElement: <RouterErrorElement />,
  },

  // Pedidos de botellas (libro de compras y ventas; antes en Excel)
  {
    path: "/admin/pedidos-botellas",
    element: (
      <ProtectedAdminRoute>
        <AdminLibroBotellas />
      </ProtectedAdminRoute>
    ),
    errorElement: <RouterErrorElement />,
  },

  // Tandas (antes en la hoja "Tandas" del Excel)
  {
    path: "/admin/tandas",
    element: (
      <ProtectedAdminRoute>
        <AdminTandas />
      </ProtectedAdminRoute>
    ),
    errorElement: <RouterErrorElement />,
  },

  // Pedido rápido (mostrador de bazar)
  {
    path: "/admin/pedido-rapido",
    element: (
      <ProtectedAdminRoute>
        <AdminPedidoRapido />
      </ProtectedAdminRoute>
    ),
    errorElement: <RouterErrorElement />,
  },

  // Ventas del bazar (historial)
  {
    path: "/admin/ventas-bazar",
    element: (
      <ProtectedAdminRoute>
        <AdminVentasBazar />
      </ProtectedAdminRoute>
    ),
    errorElement: <RouterErrorElement />,
  },

  // Ajuste de precios por casa
  {
    path: "/admin/ajuste-precios",
    element: (
      <ProtectedAdminRoute>
        <AdminAjustePrecios />
      </ProtectedAdminRoute>
    ),
    errorElement: <RouterErrorElement />,
  },

  // Clientes VIP
  {
    path: "/admin/vip",
    element: (
      <ProtectedAdminRoute>
        <AdminVipClientes />
      </ProtectedAdminRoute>
    ),
    errorElement: <RouterErrorElement />,
  },

  // Perfil de un cliente VIP
  {
    path: "/admin/vip/:id",
    element: (
      <ProtectedAdminRoute>
        <AdminVipCliente />
      </ProtectedAdminRoute>
    ),
    errorElement: <RouterErrorElement />,
  },

  // Perfumes admin
  {
    path: "/admin/perfumes",
    element: (
      <ProtectedAdminRoute>
        <AdminPerfumesList />
      </ProtectedAdminRoute>
    ),
    errorElement: <RouterErrorElement />,
  },
  {
    path: "/admin/temporada",
    element: (
      <ProtectedAdminRoute>
        <AdminTemporada />
      </ProtectedAdminRoute>
    ),
    errorElement: <RouterErrorElement />,
  },
  {
    path: "/admin/vincular",
    element: (
      <ProtectedAdminRoute>
        <AdminVincular />
      </ProtectedAdminRoute>
    ),
    errorElement: <RouterErrorElement />,
  },
  {
    path: "/admin/imagenes",
    element: (
      <ProtectedAdminRoute>
        <AdminImagenes />
      </ProtectedAdminRoute>
    ),
    errorElement: <RouterErrorElement />,
  },
  {
    path: "/admin/portada",
    element: (
      <ProtectedAdminRoute>
        <AdminPortada />
      </ProtectedAdminRoute>
    ),
    errorElement: <RouterErrorElement />,
  },
  {
    path: "/admin/cotizador",
    element: (
      <ProtectedAdminRoute>
        <AdminCotizador />
      </ProtectedAdminRoute>
    ),
    errorElement: <RouterErrorElement />,
  },
  {
    path: "/admin/pedidos-web",
    element: (
      <ProtectedAdminRoute>
        <AdminPedidosWeb />
      </ProtectedAdminRoute>
    ),
    errorElement: <RouterErrorElement />,
  },
  {
    path: "/admin/calendario-recomendados",
    element: (
      <ProtectedAdminRoute>
        <AdminCalendarioRecomendados />
      </ProtectedAdminRoute>
    ),
    errorElement: <RouterErrorElement />,
  },
  {
    path: "/admin/regalos-calendario",
    element: (
      <ProtectedAdminRoute>
        <AdminRegalosCalendario />
      </ProtectedAdminRoute>
    ),
    errorElement: <RouterErrorElement />,
  },
  {
    path: "/admin/perfumes/nuevo",
    element: (
      <ProtectedAdminRoute>
        <AdminPerfumeCreate />
      </ProtectedAdminRoute>
    ),
    errorElement: <RouterErrorElement />,
  },
  {
    path: "/admin/perfumes/:id",
    element: (
      <ProtectedAdminRoute>
        <AdminPerfumeEdit />
      </ProtectedAdminRoute>
    ),
    errorElement: <RouterErrorElement />,
  },

  // Testimonios admin
  {
    path: "/admin/testimonios",
    element: (
      <ProtectedAdminRoute>
        <AdminTestimoniosList />
      </ProtectedAdminRoute>
    ),
    errorElement: <RouterErrorElement />,
  },
  {
    path: "/admin/testimonios/nuevo",
    element: (
      <ProtectedAdminRoute>
        <AdminTestimonioCreate />
      </ProtectedAdminRoute>
    ),
    errorElement: <RouterErrorElement />,
  },
  {
    path: "/admin/testimonios/:id",
    element: (
      <ProtectedAdminRoute>
        <AdminTestimonioEdit />
      </ProtectedAdminRoute>
    ),
    errorElement: <RouterErrorElement />,
  },

  // Casas admin
  {
    path: "/admin/casas",
    element: (
      <ProtectedAdminRoute>
        <AdminCasasList />
      </ProtectedAdminRoute>
    ),
    errorElement: <RouterErrorElement />,
  },
  {
    path: "/admin/casas/:id",
    element: (
      <ProtectedAdminRoute>
        <AdminCasaEdit />
      </ProtectedAdminRoute>
    ),
    errorElement: <RouterErrorElement />,
  },

  // Avisos de stock admin
  {
    path: "/admin/avisos",
    element: (
      <ProtectedAdminRoute>
        <AdminAvisos />
      </ProtectedAdminRoute>
    ),
    errorElement: <RouterErrorElement />,
  },

  // Cupones admin
  {
    path: "/admin/cupones",
    element: (
      <ProtectedAdminRoute>
        <AdminCodigosList />
      </ProtectedAdminRoute>
    ),
    errorElement: <RouterErrorElement />,
  },

  // Blog admin
  {
    path: "/admin/blog",
    element: (
      <ProtectedAdminRoute>
        <AdminBlogList />
      </ProtectedAdminRoute>
    ),
    errorElement: <RouterErrorElement />,
  },
  {
    path: "/admin/blog/nuevo",
    element: (
      <ProtectedAdminRoute>
        <AdminBlogForm />
      </ProtectedAdminRoute>
    ),
    errorElement: <RouterErrorElement />,
  },
  {
    path: "/admin/blog/:id",
    element: (
      <ProtectedAdminRoute>
        <AdminBlogForm />
      </ProtectedAdminRoute>
    ),
    errorElement: <RouterErrorElement />,
  },
]);

function App() {
  // Suspense de respaldo para las rutas que no pasan por AppLayout (admin).
  // Las páginas públicas tienen su propio Suspense alrededor del <Outlet/>.
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <RouterProvider router={router} />
    </Suspense>
  );
}

export default App;