import { useState, Suspense, useEffect } from "react";
import { Outlet, useSearchParams, useLocation } from "react-router-dom";
import Header from "./Header";
import Footer from "./Footer";
import NewsletterSignup from "./NewsletterSignup";
import NewsletterPopup from "./NewsletterPopup";
import WhatsAppFlotante from "./WhatsAppFlotante";
import ShoppingCart from "./ShoppingCart";
import TopBanner from "./TopBanner";
import ScrollToTop from "./ScrollToTop";
import InAppBrowserModal from "./InAppBrowserModal";
import LoadingSpinner from "./LoadingSpinner";
import GrupoWhatsApp from "./GrupoWhatsApp";
import { useToast } from "../context/ToastContext";
import { guardarCupon } from "../functions/cuponBienvenida";
import { getTemporada } from "../functions/temporada";
import { Nieve, Guirnalda } from "./Navidad";

function AppLayout() {
  const [searchResult, setSearchResult] = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const { showToast } = useToast();

  // Checkout sin distracciones: ocultamos banner, menú, newsletter, footer, etc.
  const { pathname } = useLocation();
  const esCheckout = pathname === "/checkout";
  // Navidad: nieve en toda la tienda y guirnalda con foquitos bajo el menú
  // (en el checkout no, para no distraer al pagar).
  const navidad = getTemporada() === "navidad" && !esCheckout;

  // Cupón por link de correo: ?cupon=BIENVENIDAXXXX -> lo guarda para que se
  // auto-aplique en el carrito al haber decants, limpia la URL y avisa.
  useEffect(() => {
    const cupon = searchParams.get("cupon");
    if (!cupon) return;
    // El rastreo de clics del correo a veces ensucia/duplica el parámetro.
    // Extraemos el código limpio (BIENVENIDA + 6 caracteres). Si no aparece,
    // usamos lo que llegó tal cual.
    const m = cupon.toUpperCase().match(/BIENVENIDA[0-9A-F]{6}/);
    const limpio = m ? m[0] : cupon.trim().toUpperCase();
    guardarCupon(limpio);
    const next = new URLSearchParams(searchParams);
    next.delete("cupon");
    setSearchParams(next, { replace: true });
    showToast(`Cupón ${limpio} listo: 10% en decants 🎉`, "success");
  }, [searchParams, setSearchParams, showToast]);

  return (
    <div className="flex flex-col min-h-screen bg-gray-50 overflow-x-clip">
      <InAppBrowserModal />
      <ScrollToTop />
      {!esCheckout && <TopBanner />}
      <div className="sticky top-0 z-30 shadow-sm">
        <Header onSearchResult={setSearchResult} sinMenu={esCheckout} />
        {navidad && <Guirnalda />}
      </div>
      {navidad && <Nieve />}
      {/* En la portada ya está la tarjeta grande del grupo. */}
      {!esCheckout && pathname !== "/" && <GrupoWhatsApp />}
      <main className="flex-1">
        {/* Alto de pantalla mientras carga: así el pie de página no aparece
            arriba y brinca hacia abajo. */}
        <Suspense fallback={<div className="relative min-h-screen"><LoadingSpinner /></div>}>
          <Outlet context={{ searchResult }} />
        </Suspense>
      </main>
      <ShoppingCart />
      {!esCheckout && (
        <>
          <NewsletterSignup />
          <Footer />
          <WhatsAppFlotante />
          <NewsletterPopup />
        </>
      )}
    </div>
  );
}

export default AppLayout;
