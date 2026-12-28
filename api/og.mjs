import { createClient } from "@supabase/supabase-js";
import { filaPrincipal, reemplazoPorNombre } from "../src/seo/principal.js";
import { getOpcionesMililitros, calcularPrecioDecant } from "../src/functions/pricingDecant.js";
import { COSTO_ENVIO_REGULAR } from "../src/functions/envioGratis.js";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import {
  tituloSeoProducto,
  metaDescripcionProducto,
  parrafosDescripcion,
} from "../src/functions/seoProducto.js";
import {
  paginaBot,
  otrosDeLaCasaHtml,
  perfumesDeCasaHtml,
  garantiasHtml,
} from "../src/seo/paginasBot.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

let spaHtml;
try {
  spaHtml = readFileSync(join(__dirname, "..", "dist", "index.html"), "utf-8");
} catch {
  spaHtml = "<!DOCTYPE html><html><head><meta charset=UTF-8/></head><body></body></html>";
}

const BOT_PATTERN =
  /bot|crawl|spider|slurp|WhatsApp|facebookexternalhit|Twitterbot|TelegramBot|Discordbot|Slackbot|LinkedInBot|Applebot|Googlebot|Bingbot|DuckDuckBot|Pinterest|Snapchat|metatag|opengraph|iframely|embedly|preview|MetaInspector|curl|wget|python-requests|perplexity|claude|anthropic|chatgpt|gpt|oai-search|cohere|google-extended|google-inspectiontool|meta-external|duckassist|mistral/i;

function slugify(text) {
  if (!text) return "";
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function esc(s) {
  return (s || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function disponibilidadSchema(disponible) {
  if (disponible === "Agotado") return "https://schema.org/OutOfStock";
  if (disponible === "Próximamente" || disponible === "Preventa") return "https://schema.org/PreOrder";
  return "https://schema.org/InStock";
}

// Markdown → HTML mínimo para el prerender (encabezados, negritas, listas,
// enlaces, párrafos). Suficiente para que Google lea el contenido real.
function mdToHtml(md) {
  const inline = (s) =>
    s
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>');
  return (md || "")
    .split(/\n{2,}/)
    .map((raw) => {
      const block = raw.trim();
      if (!block) return "";
      if (/^### /.test(block)) return `<h3>${inline(esc(block.slice(4)))}</h3>`;
      if (/^## /.test(block)) return `<h2>${inline(esc(block.slice(3)))}</h2>`;
      if (/^# /.test(block)) return `<h2>${inline(esc(block.slice(2)))}</h2>`;
      const lines = block.split("\n");
      if (lines.every((l) => /^[-*] /.test(l.trim()))) {
        return `<ul>${lines
          .map((l) => `<li>${inline(esc(l.trim().slice(2)))}</li>`)
          .join("")}</ul>`;
      }
      return `<p>${inline(esc(block)).replace(/\n/g, "<br>")}</p>`;
    })
    .filter(Boolean)
    .join("\n");
}

const SITE_URL = "https://perfumesdediego.com";
const DEFAULT_IMAGE =
  "https://xpxfacujdaiugphvpili.supabase.co/storage/v1/object/public/perfumsImages/foto%20portada.jpeg";
const SITE_NAME = "Perfumes de Diego";

// WhatsApp/Facebook rechazan imágenes muy pesadas (PNG de varios MB) para el
// preview. Servimos una versión JPEG redimensionada por wsrv.nl (~1200px),
// ligera y aceptada por todos los bots.
function ogImage(url) {
  if (!url || typeof url !== "string" || !/^https?:\/\//.test(url)) return url;
  const sinProtocolo = url.replace(/^https?:\/\//, "");
  return `https://wsrv.nl/?url=${encodeURIComponent(
    sinProtocolo,
  )}&w=1200&output=jpg&q=80`;
}

function buildOgHtml({ title, description, image, url, bodyHtml = "", jsonLd = [], noindex = false }) {
  const img = ogImage(image);
  const ldScripts = jsonLd
    .map(
      (obj) =>
        `  <script type="application/ld+json">${JSON.stringify(obj).replace(/</g, "\\u003c")}</script>`,
    )
    .join("\n");
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
${noindex ? '  <meta name="robots" content="noindex" />' : `  <link rel="canonical" href="${esc(url)}" />`}
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:image" content="${esc(img)}" />
  <meta property="og:image:type" content="image/jpeg" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:url" content="${esc(url)}" />
  <meta property="og:site_name" content="${esc(SITE_NAME)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(title)}" />
  <meta name="twitter:description" content="${esc(description)}" />
  <meta name="twitter:image" content="${esc(img)}" />
${ldScripts}
</head>
<body>${bodyHtml}</body>
</html>`;
}

export default async function handler(req, res) {
  const ua = req.headers["user-agent"] || "";
  const isBot = BOT_PATTERN.test(ua);

  if (!isBot) {
    // Visitante humano: traer SIEMPRE el shell actual del sitio estático por
    // HTTP, sin depender de que el archivo del bundle se haya leído bien
    // (esa dependencia causaba pantallas en blanco intermitentes).
    let html = "";
    try {
      const r = await fetch(`${SITE_URL}/index.html`);
      if (r.ok) html = await r.text();
    } catch (e) {
      console.error("No se pudo obtener el shell del SPA:", e);
    }
    if (!html || html.length < 200) html = spaHtml; // último recurso
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.status(200).send(html);
    return;
  }

  const { type, id, slug } = req.query;

  // Calendario de adviento: link privado. Vista previa bonita en WhatsApp,
  // pero fuera de Google (noindex).
  if (type === "calendario") {
    res.setHeader("Cache-Control", "s-maxage=3600");
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    res.status(200).send(
      buildOgHtml({
        title: `Calendario de adviento | ${SITE_NAME}`,
        description:
          "Arma tu calendario de adviento de 12 o 24 días con los decants que tú elijas.",
        image: `${SITE_URL}/calendario-compartir.jpg?v=1`,
        url: `${SITE_URL}/calendario-adviento`,
        bodyHtml: `<h1>Calendario de adviento</h1><p>Arma tu calendario de 12 o 24 días con los decants que tú elijas.</p>`,
        noindex: true,
      }),
    );
    return;
  }

  let title = SITE_NAME;
  let description = "Decants y botellas de perfumes de nicho en Mexico.";
  let image = DEFAULT_IMAGE;
  let url = SITE_URL;
  let bodyHtml = `<h1>${esc(SITE_NAME)}</h1><p>${esc(description)}</p>`;
  let jsonLd = [];
  let encontrado = false; // la URL corresponde a algo que existe
  let fallo = false; // error temporal (Supabase)
  let redirigirA = null; // perfume borrado que hoy existe con otro id

  try {
    const supabase = createClient(
      process.env.VITE_SUPABASE_URL,
      process.env.VITE_SUPABASE_ANON_KEY,
    );

    if (type === "product" && id) {
      const { data: perfume, error: errPerfume } = await supabase
        .from("parfums")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      // 22P02 = id inválido (no numérico): es un "no existe", no una falla.
      if (errPerfume && errPerfume.code !== "22P02") throw errPerfume;

      // Perfume borrado: si hoy existe uno con el mismo nombre (se volvió a
      // dar de alta con otro id), redirige ahí con 301 para que Google pase
      // lo ganado a la página nueva. Si no, sigue siendo 404.
      if (!perfume && req.query.nombre) {
        const { data: todos, error: errTodos } = await supabase
          .from("parfums")
          .select("id, nombre, casa, concentracion");
        if (errTodos) throw errTodos;
        const nuevo = reemplazoPorNombre(req.query.nombre, todos || []);
        if (nuevo && String(nuevo.id) !== String(id)) {
          redirigirA = `${SITE_URL}/product/${slugify(nuevo.nombre)}/${nuevo.id}`;
        }
      }

      if (perfume) {
        encontrado = true;
        const h1 = `${perfume.nombre}${perfume.casa ? ` de ${perfume.casa}` : ""}`;
        title = tituloSeoProducto(perfume);
        description = metaDescripcionProducto(perfume);
        image = perfume.image || DEFAULT_IMAGE;
        // Decant y botella comparten página: la canónica es la principal.
        let principal = perfume;
        if (perfume.casa) {
          const { data: hermanos } = await supabase
            .from("parfums")
            .select("id, nombre, casa, concentracion")
            .ilike("casa", perfume.casa.replace(/[%_\\]/g, ""));
          principal = filaPrincipal(perfume, hermanos || []);
        }
        url = `${SITE_URL}/product/${slugify(principal.nombre)}/${principal.id}`;
        const parrafos = parrafosDescripcion(perfume.descripcion);
        const { data: posts } = await supabase
          .from("posts")
          .select("slug, titulo, parfums:perfume_id!inner(nombre)")
          .eq("publicado", true)
          .eq("parfums.nombre", perfume.nombre)
          .order("creado_en", { ascending: false })
          .limit(1);
        const postResena = posts?.[0] || null;
        bodyHtml =
          `<h1>${esc(h1)}</h1>` +
          (perfume.concentracion
            ? `<p>Concentración: ${esc(perfume.concentracion)}</p>`
            : "") +
          (Number(perfume.precio) > 0
            ? perfume.stock === true
              ? `<p>Precio de la botella: $${esc(Number(perfume.precio).toLocaleString("es-MX"))} MXN${perfume.disponible && perfume.disponible !== "Disponible" ? ` (${esc(perfume.disponible.toLowerCase())})` : ""}</p>`
              : `<p>Precio del decant: $${esc(Number(perfume.precio).toLocaleString("es-MX"))} MXN por ml${perfume.disponible && perfume.disponible !== "Disponible" ? ` (${esc(perfume.disponible.toLowerCase())})` : ""}</p>`
            : "") +
          (parrafos.length
            ? `<h2>Reseña de ${esc(perfume.nombre)}</h2>` +
              parrafos.map((p) => `<p>${esc(p)}</p>`).join("")
            : "") +
          (perfume.notas
            ? `<p>Notas olfativas: ${esc(perfume.notas)}</p>`
            : "") +
          `<p>Disponible en decant para probar o en botella completa. Envíos a todo México.</p>` +
          (postResena
            ? `<p><a href="${SITE_URL}/blog/${esc(postResena.slug)}">${esc(postResena.titulo)}</a></p>`
            : "") +
          (perfume.tiktokLink
            ? `<p><a href="${esc(perfume.tiktokLink)}">Reseña en video de ${esc(perfume.nombre)} en TikTok</a></p>`
            : "") +
          `<p><a href="${esc(url)}">Ver ${esc(perfume.nombre)} en ${esc(SITE_NAME)}</a></p>` +
          garantiasHtml() +
          (await otrosDeLaCasaHtml(supabase, perfume));

        // Migas de pan: Inicio › Casa › Producto
        const migas = [
          { "@type": "ListItem", position: 1, name: "Inicio", item: SITE_URL },
        ];
        if (perfume.casa) {
          migas.push({
            "@type": "ListItem",
            position: 2,
            name: perfume.casa,
            item: `${SITE_URL}/casa/${slugify(perfume.casa)}`,
          });
        }
        migas.push({
          "@type": "ListItem",
          position: migas.length + 1,
          name: perfume.nombre,
          item: url,
        });
        jsonLd.push({
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: migas,
        });

        // Producto + oferta (solo con precio válido, para no emitir schema vacío)
        const precioNum = Number(perfume.precio);
        // Precio para Google: el de lo más chico que de verdad se puede comprar.
        // Decant: el precio por ml × los ml mínimos (respeta el mínimo del admin
        // y las promos), no el precio de 1 ml a secas. Botella: su precio.
        let precioOferta = precioNum;
        let nombreOferta = null;
        if (precioNum > 0 && perfume.stock !== true) {
          const { data: cfg } = await supabase
            .from("config_bazar")
            .select("min_decant_siempre")
            .eq("id", 1)
            .maybeSingle();
          const opciones = getOpcionesMililitros(perfume, {
            minSiempre: Number(cfg?.min_decant_siempre) || 0,
            tienda: true,
          });
          const minMl = opciones[0]?.value;
          if (minMl) {
            precioOferta = Math.round(calcularPrecioDecant(perfume, minMl) * 100) / 100;
            nombreOferta = `Decant de ${minMl} ml`;
          }
        } else if (precioNum > 0) {
          nombreOferta = `Botella${perfume.mlBotella ? ` de ${perfume.mlBotella} ml` : ""}`;
        }
        if (precioNum > 0) {
          jsonLd.unshift({
            "@context": "https://schema.org",
            "@type": "Product",
            name: h1,
            description: perfume.descripcion?.trim() || description,
            image: [image],
            sku: String(perfume.id ?? id),
            brand: { "@type": "Brand", name: perfume.casa || SITE_NAME },
            offers: {
              "@type": "Offer",
              ...(nombreOferta ? { name: nombreOferta } : {}),
              price: String(precioOferta),
              priceCurrency: "MXN",
              availability: disponibilidadSchema(perfume.disponible),
              itemCondition: "https://schema.org/NewCondition",
              url,
              shippingDetails: {
                "@type": "OfferShippingDetails",
                // Costo de envío a zona regular de DHL (el envío gratis depende
                // del carrito, no se puede declarar por producto).
                shippingRate: {
                  "@type": "MonetaryAmount",
                  value: String(COSTO_ENVIO_REGULAR),
                  currency: "MXN",
                },
                shippingDestination: {
                  "@type": "DefinedRegion",
                  addressCountry: "MX",
                },
                deliveryTime: {
                  "@type": "ShippingDeliveryTime",
                  handlingTime: {
                    "@type": "QuantitativeValue",
                    minValue: 0,
                    maxValue: 2,
                    unitCode: "DAY",
                  },
                  transitTime: {
                    "@type": "QuantitativeValue",
                    minValue: 1,
                    maxValue: 3,
                    unitCode: "DAY",
                  },
                },
              },
              hasMerchantReturnPolicy: {
                "@type": "MerchantReturnPolicy",
                applicableCountry: "MX",
                returnPolicyCategory:
                  "https://schema.org/MerchantReturnNotPermitted",
              },
            },
          });
        }
      }
    } else if (type === "casa" && slug) {
      const { data: casas, error: errCasas } = await supabase
        .from("casas")
        .select("nombre, imagen_hero, descripcion");
      if (errCasas) throw errCasas;

      let casa = (casas || []).find((c) => slugify(c.nombre) === slug);

      // Casa que existe en los perfumes pero no tiene ficha en "casas":
      // la página sí existe en el sitio, así que no es 404.
      if (!casa) {
        const { data: nombres, error: errNombres } = await supabase
          .from("parfums")
          .select("casa");
        if (errNombres) throw errNombres;
        const nombre = (nombres || [])
          .map((p) => p.casa)
          .find((c) => c && slugify(c) === slug);
        if (nombre) casa = { nombre, imagen_hero: null, descripcion: null };
      }

      if (casa) {
        encontrado = true;
        // Título y descripción con lo que la gente busca ("benneviento
        // perfume", "perfumes benneviento"): perfumes + casa + México.
        title = `Perfumes ${casa.nombre} en México: decants y botellas | ${SITE_NAME}`;
        description = `Compra perfumes ${casa.nombre} en México: decants desde 1 ml y botellas, con precio, notas y disponibilidad de cada uno. Envíos a todo México.`;
        image = casa.imagen_hero || DEFAULT_IMAGE;
        url = `${SITE_URL}/casa/${slug}`;
        bodyHtml =
          `<h1>${esc(casa.nombre)}</h1>` +
          parrafosDescripcion(casa.descripcion).map((p) => `<p>${esc(p)}</p>`).join("") +
          `<p>Explora los decants y botellas de ${esc(casa.nombre)} disponibles en ${esc(SITE_NAME)}.</p>` +
          `<p><a href="${esc(url)}">Ver perfumes de ${esc(casa.nombre)}</a></p>` +
          (await perfumesDeCasaHtml(supabase, casa.nombre)) +
          garantiasHtml();

        jsonLd.push({
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Inicio", item: SITE_URL },
            {
              "@type": "ListItem",
              position: 2,
              name: "Casas",
              item: `${SITE_URL}/casas`,
            },
            { "@type": "ListItem", position: 3, name: casa.nombre, item: url },
          ],
        });
      }
    } else if (type === "pagina") {
      const pagina = await paginaBot(supabase, req.query.ruta || "inicio");
      if (pagina) {
        encontrado = true;
        ({ title, description, url, bodyHtml, jsonLd } = pagina);
      }
    } else if (type === "post" && slug) {
      const { data: post, error: errPost } = await supabase
        .from("posts")
        .select(
          "slug, titulo, extracto, contenido, imagen, creado_en, actualizado_en, perfume:perfume_id(id, nombre, casa)",
        )
        .eq("slug", slug)
        .eq("publicado", true)
        .maybeSingle();
      if (errPost) throw errPost;

      if (post) {
        encontrado = true;
        title = `${post.titulo} | ${SITE_NAME}`;
        description =
          post.extracto ||
          `${post.titulo}. Reseña de perfume de nicho en ${SITE_NAME}.`;
        image = post.imagen || DEFAULT_IMAGE;
        url = `${SITE_URL}/blog/${post.slug}`;
        bodyHtml =
          `<h1>${esc(post.titulo)}</h1>` + mdToHtml(post.contenido) +
          // La reseña apunta a la página del producto como la principal
          // de ese perfume (para que no compitan entre sí en Google).
          (post.perfume?.id
            ? `<p><a href="${SITE_URL}/product/${slugify(post.perfume.nombre)}/${post.perfume.id}">Comprar ${esc(post.perfume.nombre)}${post.perfume.casa ? ` de ${esc(post.perfume.casa)}` : ""} en decant o botella</a></p>`
            : "");

        jsonLd.push({
          "@context": "https://schema.org",
          "@type": "BlogPosting",
          headline: post.titulo,
          description: post.extracto || undefined,
          image: post.imagen ? [post.imagen] : undefined,
          datePublished: post.creado_en,
          dateModified: post.actualizado_en || post.creado_en,
          author: { "@type": "Person", name: "Diego" },
          publisher: {
            "@type": "Organization",
            name: SITE_NAME,
            logo: {
              "@type": "ImageObject",
              url: "https://xpxfacujdaiugphvpili.supabase.co/storage/v1/object/public/perfumsImages/perfumes-de-diego-letras-horizontal.png",
            },
          },
          mainEntityOfPage: url,
        });
        jsonLd.push({
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Inicio", item: SITE_URL },
            {
              "@type": "ListItem",
              position: 2,
              name: "Blog",
              item: `${SITE_URL}/blog`,
            },
            { "@type": "ListItem", position: 3, name: post.titulo, item: url },
          ],
        });
      }
    }
  } catch (err) {
    console.error("OG error:", err);
    fallo = true;
  }

  res.setHeader("Content-Type", "text/html; charset=utf-8");

  // Falla temporal (p. ej. Supabase caído): 503 para que Google reintente
  // después y NO saque la página del índice.
  if (fallo) {
    res.setHeader("Retry-After", "600");
    res.setHeader("Cache-Control", "no-store");
    res
      .status(503)
      .send(buildOgHtml({ title, description, image, url, bodyHtml, jsonLd }));
    return;
  }

  if (redirigirA) {
    res.setHeader("Location", redirigirA);
    res.setHeader("Cache-Control", "s-maxage=3600");
    res.status(301).send(`<a href="${esc(redirigirA)}">${esc(redirigirA)}</a>`);
    return;
  }

  // URL que no existe (perfume borrado, ruta inventada): 404 real, para que
  // Google no la cuente como "Soft 404".
  if (!encontrado) {
    res.setHeader("Cache-Control", "s-maxage=600");
    res.status(404).send(
      buildOgHtml({
        title: `Página no encontrada | ${SITE_NAME}`,
        description: "Esta página no existe.",
        image: DEFAULT_IMAGE,
        url: SITE_URL,
        bodyHtml: `<h1>Página no encontrada</h1><p><a href="${SITE_URL}/home">Ver el catálogo de ${esc(SITE_NAME)}</a></p>`,
        noindex: true,
      }),
    );
    return;
  }

  res.setHeader("Cache-Control", "s-maxage=3600, stale-while-revalidate");
  res
    .status(200)
    .send(buildOgHtml({ title, description, image, url, bodyHtml, jsonLd }));
}
