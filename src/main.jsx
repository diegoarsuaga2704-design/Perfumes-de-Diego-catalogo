import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { HelmetProvider } from "react-helmet-async";
import "./index.css";
import App from "./App.jsx";
import { OrderProvider } from "./context/OrderContext.jsx";
import { CartProvider } from "./context/CartContext.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import { ParfumsProvider } from "./context/ParfumsContext.jsx";
import { ToastProvider } from "./context/ToastContext.jsx";
import ErrorBoundary from "./ui/ErrorBoundary.jsx";
import { recargarUnaVez } from "./functions/recargaVersionNueva.js";

// Se publicó una versión nueva mientras la página estaba abierta: recargar.
window.addEventListener("vite:preloadError", () => recargarUnaVez());

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <ErrorBoundary>
      <HelmetProvider>
        <ToastProvider>
          <AuthProvider>
            <OrderProvider>
              <CartProvider>
                <ParfumsProvider>
                  <App />
                  <Analytics />
                  <SpeedInsights />
                </ParfumsProvider>
              </CartProvider>
            </OrderProvider>
          </AuthProvider>
        </ToastProvider>
      </HelmetProvider>
    </ErrorBoundary>
  </StrictMode>,
);