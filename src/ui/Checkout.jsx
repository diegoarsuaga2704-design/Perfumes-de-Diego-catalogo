import { useCart } from "../context/CartContext";
import { useNavigate } from "react-router-dom";
import { useEffect, useState, useMemo, useRef } from "react";
import { calcularPrecioDecantCarrito } from "../functions/pricingDecant";
import { detectInAppBrowser } from "../functions/detectInAppBrowser";
import { formatPrecio } from "../functions/formatPrecio";
import { getEstadoEnvioGratis, lineaRegalo, NOMBRE_REGALO } from "../functions/envioGratis";
import { track } from "@vercel/analytics";
import { CheckCircle } from "lucide-react";
import supabase from "../services/supabase";
import { borrarCupon } from "../functions/cuponBienvenida";
import {
  numeroPedidoActual,
  olvidarNumeroActual,
  registrarPedidoWeb,
  marcarPedidoWeb,
} from "../functions/pedidosWeb";

const KEY_PREGUNTAR = "pedido_preguntar_enviado";
const KEY_TEL = "perfumes-diego-whatsapp";

// WhatsApp a 10 dígitos (acepta que lo escriban con +52, 52 o 521 al inicio).
function telefonoMx(v) {
  let d = String(v || "").replace(/\D/g, "");
  if (d.length === 13 && d.startsWith("521")) d = d.slice(3);
  else if (d.length === 12 && d.startsWith("52")) d = d.slice(2);
  return d.length === 10 ? d : null;
}

function Checkout({ totalCartPrice = 0, postalCode = "", costoEnvio = 0 }) {
  const {
    cartItems = [],
    isDiscountApplied = false,
    subtotal = 0,
    totalWithDiscount = 0,
    discountCode = "",
    discountType = null,
    discountValue = 0,
    discountTarget = "ALL",
    vaciarCarrito = () => {},
    closeCart = () => {},
  } = useCart() || {};

  const [inAppInfo, setInAppInfo] = useState({ isInApp: false, source: null });
  const [copiado, setCopiado] = useState(false);
  // Tras intentar mandar el pedido (abrir WhatsApp o copiarlo) se pregunta si
  // ya lo envió. Solo al confirmar se vacía el carrito y se usa el cupón.
  // Se guarda en sessionStorage: si WhatsApp abre su página web y el cliente
  // regresa con "atrás", la página se recarga y la pregunta debe seguir ahí.
  const [preguntarEnviado, setPreguntarEnviadoState] = useState(() => {
    try {
      return sessionStorage.getItem(KEY_PREGUNTAR) === "1";
    } catch {
      return false;
    }
  });
  const setPreguntarEnviado = (v) => {
    setPreguntarEnviadoState(v);
    try {
      if (v) sessionStorage.setItem(KEY_PREGUNTAR, "1");
      else sessionStorage.removeItem(KEY_PREGUNTAR);
    } catch {
      // sin sessionStorage
    }
  };
  const [noSeAbrio, setNoSeAbrio] = useState(false);

  useEffect(() => {
    setInAppInfo(detectInAppBrowser());
  }, []);

  // ¿Ya ganó el decant sorpresa? Va en el mensaje y en el pedido guardado.
  const { ganaRegalo } = getEstadoEnvioGratis({
    cartItems,
    isDiscountApplied,
    discountType,
    discountValue,
    discountTarget,
  });

  const safeSubtotal = Number(subtotal) || 0;
  const safeTotalWithDiscount = Number(totalWithDiscount) || 0;
  const safeTotalCartPrice = Number(totalCartPrice) || 0;

  // Número de pedido (1777, 1778, ...): el mismo mientras el cliente arma y
  // manda este pedido; se renueva al confirmar que lo envió.
  const [numeroPedido, setNumeroPedido] = useState(null);
  useEffect(() => {
    if (!cartItems.length || numeroPedido) return;
    let vivo = true;
    numeroPedidoActual().then((n) => vivo && setNumeroPedido(n));
    return () => {
      vivo = false;
    };
  }, [cartItems.length, numeroPedido]);

  // Rescate: si WhatsApp no se abre (o entró desde TikTok/Instagram), el
  // cliente puede dejar su WhatsApp y Diego le escribe. El pedido queda en el
  // admin como "Pide que le escriba".
  const [telefono, setTelefono] = useState(() => {
    try {
      return localStorage.getItem(KEY_TEL) || "";
    } catch {
      return "";
    }
  });
  const [errorTel, setErrorTel] = useState(false);
  const telValido = telefonoMx(telefono);
  const telRef = useRef(null);
  const cambiarTelefono = (e) => {
    const v = e.target.value.replace(/[^\d+\s-]/g, "").slice(0, 18);
    setTelefono(v);
    if (errorTel) setErrorTel(false);
    try {
      if (telefonoMx(v)) localStorage.setItem(KEY_TEL, v);
    } catch {
      // sin localStorage
    }
  };
  const [pidioContacto, setPidioContacto] = useState(false);

  // Datos del pedido para guardarlo en Supabase.
  const datosPedido = useMemo(() => {
    const envio = Number(costoEnvio) || 0;
    const totalProductos = isDiscountApplied ? safeTotalWithDiscount : safeTotalCartPrice;
    return {
      items: cartItems.map((item) => ({
        id: item.id,
        nombre: item.nombre,
        casa: item.casa || null,
        image: item.image || null,
        tipoVenta: item.tipoVenta,
        mililitros: item.tipoVenta === "decant" ? item.mililitros : null,
        cantidad: item.tipoVenta === "botella" ? item.cantidad : null,
        mlBotella: item.mlBotella || null,
        estado_botella: item.estado_botella || null,
        proximamente: Boolean(item.proximamente),
        precioUnitario: item.precioUnitario,
        subtotal:
          item.tipoVenta === "botella"
            ? Number(item.precioUnitario) * Number(item.cantidad)
            : calcularPrecioDecantCarrito(item),
      })).concat(ganaRegalo ? [lineaRegalo()] : []),
      subtotal: isDiscountApplied ? safeSubtotal : safeTotalCartPrice,
      descuento: isDiscountApplied ? safeSubtotal - safeTotalWithDiscount : 0,
      codigo_descuento: isDiscountApplied ? discountCode : null,
      envio,
      total: totalProductos + envio,
      codigo_postal: String(postalCode).trim().length === 5 ? String(postalCode).trim() : null,
    };
  }, [
    cartItems,
    isDiscountApplied,
    safeSubtotal,
    safeTotalWithDiscount,
    safeTotalCartPrice,
    discountCode,
    postalCode,
    costoEnvio,
    ganaRegalo,
  ]);

  // Se guarda (y actualiza) mientras el cliente está en el checkout, así ya
  // existe cuando toca "Siguiente" y también quedan los que no lo envían.
  useEffect(() => {
    if (!cartItems.length || !numeroPedido) return;
    const t = setTimeout(() => registrarPedidoWeb(numeroPedido, datosPedido), 800);
    return () => clearTimeout(t);
  }, [numeroPedido, datosPedido, cartItems.length]);

  const mensajePedido = useMemo(() => {
    if (!cartItems.length) return "";

    const productos = cartItems
      .map((item) => {
        const nombre = item?.nombre ?? "Producto";

        if (item.tipoVenta === "botella") {
          const precioTotalItem =
            Number(item.precioUnitario) * Number(item.cantidad);
          return `${nombre} x${item.cantidad} ($${formatPrecio(precioTotalItem)})${item.proximamente ? " · Preventa (viene en camino)" : ""}`;
        }

        if (item.tipoVenta === "decant") {
          const precioTotalItem = calcularPrecioDecantCarrito(item);
          return `${item.mililitros} ml de ${nombre} ($${formatPrecio(
            precioTotalItem,
          )})${item.proximamente ? " · Preventa (viene en camino)" : ""}`;
        }

        return "";
      })
      .filter(Boolean)
      .join("\n");

    const envio = Number(costoEnvio) || 0;
    const totalProductos = isDiscountApplied ? safeTotalWithDiscount : safeTotalCartPrice;
    const lineaEnvio = `Envío (DHL zona regular): ${envio > 0 ? `$${formatPrecio(envio)}` : "gratis"}`;
    const resumenPrecio = isDiscountApplied
      ? `Subtotal: $${formatPrecio(safeSubtotal)}
Descuento aplicado (${discountCode}): −$${formatPrecio(
          safeSubtotal - safeTotalWithDiscount,
        )}
${lineaEnvio}
Total a pagar: $${formatPrecio(totalProductos + envio)}`
      : `Productos: $${formatPrecio(totalProductos)}
${lineaEnvio}
Total a pagar: $${formatPrecio(totalProductos + envio)}`;

    const cpValido = String(postalCode).trim().length === 5;
    const lineaCP = cpValido
      ? `Mi código postal: ${postalCode}`
      : `Te paso mi código postal por aquí para revisar la zona de envío.`;

    return `Hola Diego, me gustaría realizar mi pedido${numeroPedido ? ` #${numeroPedido}` : ""}:

${productos}${ganaRegalo ? `\n🎁 ${NOMBRE_REGALO}` : ""}

${resumenPrecio}

${lineaCP}
Gracias!`;
  }, [
    cartItems,
    isDiscountApplied,
    safeSubtotal,
    safeTotalWithDiscount,
    safeTotalCartPrice,
    discountCode,
    postalCode,
    costoEnvio,
    numeroPedido,
    ganaRegalo,
  ]);

  const enlaceWhatsApp = `https://wa.me/5212212034647?text=${encodeURIComponent(
    mensajePedido,
  )}`;

  // Lo único que impide pedir es un carrito vacío. El código postal es
  // opcional: si no lo ponen, se acuerda por WhatsApp.
  const noListo = !cartItems.length;

  const copiarTexto = async (texto) => {
    // 1) API moderna (necesita contexto seguro; a veces bloqueada en in-app)
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(texto);
        return true;
      }
    } catch {
      // cae al método de respaldo
    }
    // 2) Respaldo: textarea + execCommand (funciona en más navegadores in-app)
    try {
      const ta = document.createElement("textarea");
      ta.value = texto;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "0";
      ta.style.left = "0";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, texto.length);
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  };

  const handleCopiar = async () => {
    const ok = await copiarTexto(mensajePedido);
    if (!ok) return;
    track("pedido_copiar", { total: safeTotalCartPrice });
    if (numeroPedido) marcarPedidoWeb(numeroPedido, "enviado", datosPedido);
    setCopiado(true);
    setNoSeAbrio(false);
    setPreguntarEnviado(true);
    setTimeout(() => setCopiado(false), 2500);
  };

  const navigate = useNavigate();

  // Marca el cupón de bienvenida como usado al enviar el pedido por WhatsApp
  // (sin importar si paga). Solo aplica a los códigos de bienvenida (BIENVENIDA).
  // OJO: supabase.rpc() no es una Promise real y NO tiene .catch(); hay que
  // esperarlo con await dentro de try/catch, o la llamada nunca se ejecuta.
  const marcarCuponUsado = async () => {
    if (!isDiscountApplied || !discountCode) return;
    if (!discountCode.toUpperCase().startsWith("BIENVENIDA")) return;
    try {
      await supabase.rpc("marcar_cupon_usado", { p_codigo: discountCode });
    } catch (e) {
      console.error("No se pudo marcar el cupón como usado:", e);
    }
    borrarCupon();
  };

  // Cuando el cliente confirma que ya envió el pedido: marca el cupón como
  // usado, vacía el carrito y regresa al catálogo.
  const [confirmando, setConfirmando] = useState(false);
  const confirmarEnviado = async () => {
    if (confirmando) return;
    setConfirmando(true);
    track("pedido_confirmado", { total: safeTotalCartPrice });
    await marcarCuponUsado();
    if (numeroPedido) marcarPedidoWeb(numeroPedido, "confirmado", datosPedido);
    olvidarNumeroActual();
    setNumeroPedido(null);
    setPreguntarEnviado(false);
    vaciarCarrito();
    closeCart();
    navigate("/home");
  };

  // Abrir WhatsApp NO vacía el carrito: si la app (TikTok/Instagram) o el
  // navegador lo bloquea, el cliente no pierde su pedido ni su cupón.
  const intentarAbrirWhatsApp = () => {
    track("pedido_whatsapp_intento", { total: safeTotalCartPrice });
    setNoSeAbrio(false);
    setPreguntarEnviado(true);
    if (numeroPedido) marcarPedidoWeb(numeroPedido, "enviado", datosPedido);
    // location.href abre WhatsApp en más casos que window.open dentro de apps.
    window.location.href = enlaceWhatsApp;
  };

  const preguntaEnviado = preguntarEnviado && (
    <div className="mt-3 rounded-md border border-[#A47E3B] bg-white p-3 text-sm">
      <p className="font-semibold text-gray-900 mb-2">
        ¿Ya enviaste tu pedido por WhatsApp?
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={confirmarEnviado}
          disabled={confirmando}
          className="flex-1 py-2 rounded-md font-semibold bg-[#A47E3B] text-white hover:bg-[#D4AF7A] active:bg-[#8B6A30] disabled:opacity-60"
        >
          Sí, ya lo envié
        </button>
        <button
          type="button"
          onClick={() => {
            track("pedido_no_se_abrio");
            setPreguntarEnviado(false);
            setNoSeAbrio(true);
          }}
          className="flex-1 py-2 rounded-md font-medium border border-gray-300 text-gray-700 hover:bg-gray-50"
        >
          No se abrió
        </button>
      </div>
    </div>
  );

  const pedirQueLeEscriba = (e) => {
    e.preventDefault();
    if (!telValido) {
      setErrorTel(true);
      telRef.current?.focus();
      return;
    }
    track("pedido_pide_que_le_escriba", { total: safeTotalCartPrice });
    if (numeroPedido) {
      marcarPedidoWeb(numeroPedido, "pide_que_le_escriba", { ...datosPedido, telefono: telValido });
    }
    setPidioContacto(true);
  };

  const rescate = pidioContacto ? (
    <div className="mt-3 rounded-md border border-green-300 bg-green-50 p-3 text-sm text-green-800">
      Listo, te escribo en breve al <span className="font-semibold whitespace-nowrap">{telValido}</span>
      {numeroPedido ? ` con tu pedido #${numeroPedido}` : " con tu pedido"}. Tu carrito sigue guardado.
    </div>
  ) : (
    <form onSubmit={pedirQueLeEscriba} className="mt-3 rounded-md border border-[#A47E3B] bg-white p-3 text-sm">
      <p className="font-semibold text-gray-900">¿No se abrió WhatsApp?</p>
      <p className="text-gray-600 mb-2">Déjame tu número y yo te escribo con tu pedido.</p>
      <input
        ref={telRef}
        value={telefono}
        onChange={cambiarTelefono}
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        placeholder="Tu WhatsApp (10 dígitos)"
        aria-invalid={errorTel}
        className={`w-full border rounded-md px-3 py-2.5 text-base bg-white focus:ring-2 focus:ring-[#A47E3B] focus:outline-none ${
          errorTel ? "border-red-500" : "border-gray-300"
        }`}
      />
      {errorTel && <p className="mt-1 text-xs text-red-600">Escribe tu WhatsApp a 10 dígitos.</p>}
      <button
        type="submit"
        className="mt-2 w-full py-2.5 rounded-md font-semibold bg-[#A47E3B] text-white hover:bg-[#D4AF7A] active:bg-[#8B6A30]"
      >
        Que me escriba Diego
      </button>
      <p className="mt-1.5 text-xs text-gray-500">Solo lo uso para tu pedido.</p>
    </form>
  );

  const trustLine = (
    <p className="mt-3 text-center text-xs leading-relaxed text-gray-500">
      Productos 100% originales · Envío por DHL · Pago seguro
    </p>
  );

  // Navegador interno de TikTok/Instagram/Facebook: window.open y a veces los
  // deep-links de WhatsApp fallan. En vez de dejar el botón gris y mudo, le
  // damos al usuario un camino claro: enlace directo, copiar pedido e
  // instrucción para abrir en el navegador real.
  if (inAppInfo.isInApp) {
    const navTarget = inAppInfo.platform === "ios" ? "Safari" : "Chrome";
    const puntos = inAppInfo.platform === "ios" ? "(···)" : "(⋮)";

    return (
      <div className="rounded-md border border-[#A47E3B]/40 bg-[#FBF7F0] p-4 text-sm text-gray-700">
        <>
          <p className="font-semibold text-gray-900 mb-3">
            Envía tu pedido por WhatsApp:
          </p>

            <button
              type="button"
              onClick={intentarAbrirWhatsApp}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-md font-semibold bg-[#A47E3B] text-white hover:bg-[#D4AF7A] active:bg-[#8B6A30] transition-colors mb-3"
            >
              Abrir WhatsApp
            </button>

            {preguntaEnviado && <div className="mb-3">{preguntaEnviado}</div>}

            <div className="mb-4">{rescate}</div>

            <p className="text-gray-700 mb-3">
              A veces {inAppInfo.source || "el navegador de la app"} bloquea
              WhatsApp. También puedes:
            </p>

            <p className="font-medium text-gray-900">
              Opción 1 (recomendada): ábrela en {navTarget}
            </p>
            <p className="mb-3">
              Toca los 3 puntitos {puntos} arriba a la derecha → “Abrir en{" "}
              {navTarget}”. Ahí el botón de pedido funciona normal.
            </p>

            <p className="font-medium text-gray-900">Opción 2: copia tu pedido</p>
            <p className="mb-2">
              Cópialo y mándamelo por WhatsApp al{" "}
              <span className="font-semibold whitespace-nowrap">
                +52 221 203 4647
              </span>
              .
            </p>

            <button
              type="button"
              onClick={handleCopiar}
              className={`w-full flex items-center justify-center gap-2 py-2 rounded-md font-medium transition-colors ${
                copiado
                  ? "bg-green-600 text-white animate-[copiadoPop_0.4s_ease]"
                  : "border border-[#A47E3B] text-[#A47E3B] hover:bg-[#A47E3B]/10"
              }`}
            >
              {copiado ? (
                <>
                  <CheckCircle size={18} />
                  ¡Pedido copiado!
                </>
              ) : (
                "Copiar mi pedido"
              )}
            </button>

            {copiado && (
              <p className="mt-2 text-xs text-green-700">
                Listo. Abre WhatsApp y pega tu pedido en el chat con Diego.
              </p>
            )}

            {noSeAbrio && (
              <p className="mt-2 text-xs text-gray-600">
                Tu carrito sigue aquí. Usa la opción 1 o 2 de arriba.
              </p>
            )}

            {trustLine}
          </>

        <style>{`
          @keyframes copiadoPop {
            0% { transform: scale(0.96); }
            50% { transform: scale(1.04); }
            100% { transform: scale(1); }
          }
        `}</style>
      </div>
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => {
          if (noListo) return;
          track("pedido_whatsapp", { total: safeTotalCartPrice });
          if (numeroPedido) marcarPedidoWeb(numeroPedido, "enviado", datosPedido);
          window.open(enlaceWhatsApp, "_blank", "noopener,noreferrer");
          setNoSeAbrio(false);
          setPreguntarEnviado(true);
        }}
        disabled={noListo}
        className="w-full bg-[#A47E3B] hover:bg-[#D4AF7A] active:bg-[#8B6A30] text-white py-3 rounded-md font-semibold transition-colors disabled:bg-gray-300 disabled:text-gray-500 disabled:cursor-not-allowed"
      >
        Siguiente
      </button>
      {preguntaEnviado}
      {noSeAbrio && rescate}
      {trustLine}
    </div>
  );
}

export default Checkout;
