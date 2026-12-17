import { PAGO_LINEA } from "../functions/pagoLinea.js";
/**
 * Preguntas frecuentes. Las usan la página /faqs y la versión para
 * buscadores y asistentes de IA (api/og.mjs). Edita aquí y cambian las dos.
 */
export const faqs = [
  {
    pregunta: "¿Qué es un decant?",
    respuesta:
      "Un decant es una porción de perfume transferida desde un frasco original a un envase más pequeño. Te permite probar perfumes exclusivos sin invertir en un frasco completo, o llevar tu perfume favorito de forma práctica.",
  },
  {
    pregunta: "¿Los perfumes son 100% originales?",
    respuesta:
      "Sí. Todos mis perfumes son originales, adquiridos directamente de distribuidores autorizados. Puedes comprar con total confianza.",
  },
  {
    pregunta: "¿Cómo realizo mi pedido?",
    respuesta:
      PAGO_LINEA
        ? 'Agrega los perfumes a tu carrito y presiona "Finalizar pedido". Ahí eliges cómo pagar: en línea con Mercado Pago (pones tu dirección y pagas con tarjeta, OXXO o saldo) o por WhatsApp (tocas "Siguiente", se abre WhatsApp con el detalle de tu compra y coordinamos el pago). El envío a zona regular de DHL cuesta $150; si tu zona es extendida te aviso el costo adicional por WhatsApp.'
        : 'Agrega los perfumes a tu carrito, presiona "Finalizar pedido" y luego "Siguiente": se abrirá WhatsApp con el detalle de tu compra. Por ahí te confirmo la disponibilidad y el total (el envío a zona regular de DHL cuesta $150; si tu zona es extendida te aviso el costo adicional), y coordinamos el pago.',
  },
  {
    pregunta: "¿Qué métodos de pago aceptan?",
    respuesta:
      PAGO_LINEA
        ? "Puedes pagar en línea desde el checkout con Mercado Pago (tarjeta de crédito o débito, OXXO o saldo de Mercado Pago), o pedir por WhatsApp y pagar por transferencia (SPEI) o depósito en efectivo; en ese caso te comparto los datos de pago al confirmar tu pedido. El pedido se procesa una vez confirmado el pago."
        : "Transferencia (SPEI), depósito en efectivo y tarjeta de crédito o débito a través de Mercado Pago. El pago con tarjeta tiene una comisión adicional que se suma al total. Los datos de pago te los comparto por WhatsApp al confirmar tu pedido, y el pedido se procesa una vez confirmado el pago.",
  },
  {
    pregunta: "¿Cuánto tarda el envío?",
    respuesta:
      "Envío a todo México por DHL Express (o FedEx cuando sea necesario), con número de guía para rastrearlo. Normalmente entrego tu pedido a la paquetería el mismo día o al día hábil siguiente de confirmar tu pago. El tiempo de entrega depende de la paquetería y de tu zona, y a veces puede tardar más; no es un plazo garantizado.",
  },
  {
    pregunta: "¿Cuánto cuesta el envío?",
    respuesta:
      "Depende de tu código postal y del peso del paquete; te lo cotizo por WhatsApp antes de confirmar tu pedido. Es gratis en pedidos de decants desde $1,950 MXN enviados a zonas regulares de DHL (no aplica en botellas ni en zonas extendidas).",
  },
  {
    pregunta: "¿Cómo funciona el decant sorpresa de regalo?",
    respuesta:
      "Si tu pedido llega a $2,850 MXN en decants, ya con descuento aplicado, agrego un decant sorpresa que yo elijo. Las botellas no suman para llegar al monto. Es uno por pedido y no aplica en el calendario de adviento.",
  },
  {
    pregunta: "¿Puedo pedir una muestra antes de comprar un frasco completo?",
    respuesta:
      "Sí, para eso existen los decants. Prueba desde 1 ml el perfume que te interese antes de invertir en una botella completa.",
  },
  {
    pregunta: "¿Qué pasa si mi pedido llega dañado?",
    respuesta:
      "Todos los pedidos viajan bien empacados. Si un producto llega roto, escríbeme por WhatsApp con el video completo del desempaquetado: debe mostrar la caja sellada antes de abrirla y grabarse de forma continua, sin cortes. Sin ese video no procede reembolso ni compensación. Los derrames menores durante el transporte y los daños en zonas extendidas no aplican. Los detalles están en los Términos y condiciones, sección 7.",
  },
];
