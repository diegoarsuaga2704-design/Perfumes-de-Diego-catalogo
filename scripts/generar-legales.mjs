// Genera src/seo/legales.js: el texto completo de /terminos y /privacidad en
// HTML simple, para la versión que ven Google y los asistentes de IA
// (src/seo/paginasBot.js). Sin esto, esa versión solo tenía una línea y
// Google la marcaba como "Soft 404".
//
// Correr después de cambiar src/pages/Terminos.jsx o src/pages/Privacidad.jsx:
//   npm run generar-legales
import { createServer } from "vite";
import { writeFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";

const vite = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "error" });
try {
  const h = React.createElement;

  const render = async (archivo) => {
    const { default: Pagina } = await vite.ssrLoadModule(archivo);
    const html = renderToStaticMarkup(h(HelmetProvider, null, h(MemoryRouter, null, h(Pagina))));
    return (
      html
        // Solo el contenido (sin <main>), sin clases ni estilos.
        .replace(/^.*?<main[^>]*>/s, "")
        .replace(/<\/main>.*$/s, "")
        .replace(/\s(class|style)="[^"]*"/g, "")
        .replace(/<(section|div|span)>/g, "")
        .replace(/<\/(section|div|span)>/g, "")
        // Links internos completos (la versión para buscadores no corre en el sitio).
        .replace(/href="\//g, 'href="https://perfumesdediego.com/')
        .trim()
    );
  };

  const terminos = await render("/src/pages/Terminos.jsx");
  const privacidad = await render("/src/pages/Privacidad.jsx");
  if (terminos.length < 2000 || privacidad.length < 1000) throw new Error("El texto salió demasiado corto");

  writeFileSync(
    "src/seo/legales.js",
    `// GENERADO por scripts/generar-legales.mjs (npm run generar-legales).\n` +
      `// No editar a mano: cambia src/pages/Terminos.jsx o Privacidad.jsx y vuelve a generarlo.\n\n` +
      `export const terminosHtml = ${JSON.stringify(terminos)};\n\n` +
      `export const privacidadHtml = ${JSON.stringify(privacidad)};\n`,
  );
  console.log(`src/seo/legales.js listo (términos ${terminos.length} caracteres, privacidad ${privacidad.length}).`);
} finally {
  await vite.close();
}
