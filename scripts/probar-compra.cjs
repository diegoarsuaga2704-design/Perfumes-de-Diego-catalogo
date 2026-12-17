/*
 * Prueba automática del proceso de compra. Correr antes de publicar cambios
 * que toquen el encabezado, el carrito, el checkout o los cupones:
 *
 *   npm run probar-compra
 *
 * Levanta la tienda en local con datos de prueba (no toca Supabase real ni
 * Mercado Pago) y en 9 anchos de pantalla, de celular a monitor grande, recorre:
 *   1. Abrir un perfume y añadir un decant al carrito.
 *   2. Abrir el carrito desde el ícono del encabezado.
 *   3. Aplicar un cupón desde el carrito.
 *   4. Ir al checkout (Finalizar pedido).
 *   5. Tocar "Siguiente" y revisar el mensaje de WhatsApp.
 * Después revisa las recompensas (envío gratis y decant sorpresa) con varios
 * carritos, en celular y computadora.
 * En cada paso revisa que los botones estén visibles y dentro de la pantalla,
 * que nada se salga a los lados y que no haya errores de JavaScript.
 * Funciona en Windows, Mac y Linux. Usa el Chromium de Playwright si está
 * instalado; si no, el Edge o el Chrome de la computadora (perfil vacío).
 * Si algo falla, termina con error y guarda una captura en
 * scripts/.probar-compra/ (no se sube al repo).
 */
const { spawn, execSync } = require("child_process");
const path = require("path");
const fs = require("fs");

function cargarPlaywright() {
  try {
    return require("playwright");
  } catch {
    const global = execSync("npm root -g").toString().trim();
    return require(path.join(global, "playwright"));
  }
}
const { chromium } = cargarPlaywright();

// Chromium de Playwright o, si no está descargado, Edge o Chrome instalados.
async function abrirNavegador() {
  let primerError;
  for (const opciones of [{}, { channel: "msedge" }, { channel: "chrome" }]) {
    try {
      return await chromium.launch(opciones);
    } catch (e) {
      primerError ??= e;
    }
  }
  throw primerError;
}

const RAIZ = path.join(__dirname, "..");
const SALIDA = path.join(__dirname, ".probar-compra");
const PUERTO = 5299;
const BASE = `http://localhost:${PUERTO}`;
const SB = "http://sb.test";

const PANTALLAS = [
  ["celular chico", 360, 740],
  ["celular", 390, 844],
  ["tablet", 768, 1024],
  ["tablet horizontal", 1024, 768],
  ["laptop", 1280, 800],
  ["laptop", 1366, 768],
  ["laptop", 1440, 900],
  ["laptop grande", 1536, 864],
  ["monitor", 1920, 1080],
];

// ---- Datos de prueba ----
const PARFUMS = [
  {
    id: 1,
    nombre: "Deceneu",
    casa: "Adi Ale Van",
    precio: 290,
    stock: false,
    disponible: "Disponible",
    image: "https://img.test/deceneu.png",
    created_at: "2026-11-01T00:00:00Z",
  },
  {
    id: 2,
    nombre: "Hai Hui",
    casa: "Adi Ale Van",
    precio: 8590,
    stock: true,
    disponible: "Disponible",
    estado_botella: "Sellado",
    mlBotella: 50,
    image: "https://img.test/haihui.png",
    created_at: "2026-11-01T00:00:00Z",
  },
  {
    id: 3,
    nombre: "Oud de Prueba",
    casa: "Ensar Oud",
    precio: 500,
    stock: false,
    disponible: "Disponible",
    image: "https://img.test/oud.png",
    created_at: "2026-11-01T00:00:00Z",
  },
];
// Cupón de prueba: 10% en decants.
const CUPON = { codigo: "PRUEBA10", valido: true, tipo: "percentage", valor: 10, aplica_a: "DECANT", mensaje: null };

function filtrarParfums(url) {
  const q = new URL(url).searchParams;
  let filas = PARFUMS;
  const id = q.get("id");
  if (id?.startsWith("eq.")) filas = filas.filter((p) => String(p.id) === id.slice(3));
  if (id?.startsWith("in.(")) {
    const ids = id.slice(4, -1).split(",");
    filas = filas.filter((p) => ids.includes(String(p.id)));
  }
  const stock = q.get("stock");
  if (stock === "eq.true") filas = filas.filter((p) => p.stock);
  if (stock === "eq.false") filas = filas.filter((p) => !p.stock);
  return filas;
}

async function simularSupabase(page, registro) {
  await page.route(/img\.test|supabase\.co|wsrv\.nl|fonts\.g/, (r) =>
    r.fulfill({
      status: 200,
      contentType: "image/svg+xml",
      body: "<svg xmlns='http://www.w3.org/2000/svg' width='400' height='400'><rect width='400' height='400' fill='#ddd'/></svg>",
    }),
  );
  await page.route(/va\.vercel-scripts\.com|\/_vercel\//, (r) => r.fulfill({ status: 204, body: "" }));
  await page.route(`${SB}/**`, (r) => {
    const req = r.request();
    const url = req.url();
    const json = (body) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    if (url.includes("/rpc/validar_cupon")) {
      const { p_codigo } = JSON.parse(req.postData() || "{}");
      return json([String(p_codigo).toUpperCase() === CUPON.codigo ? CUPON : { valido: false, mensaje: "Código no válido" }]);
    }
    if (url.includes("/rpc/nuevo_numero_pedido")) return json(1942);
    if (url.includes("/rpc/registrar_pedido_web")) {
      registro.pedidos.push(JSON.parse(req.postData() || "{}"));
      return json(null);
    }
    if (url.includes("/rest/v1/parfums")) {
      const filas = filtrarParfums(url);
      const unaFila = (req.headers()["accept"] || "").includes("vnd.pgrst.object");
      return json(unaFila ? filas[0] || null : filas);
    }
    if (req.method() !== "GET") return json(null);
    return json([]);
  });
}

// ---- Revisiones ----
async function dentroDePantalla(page, locator, nombre) {
  await locator.scrollIntoViewIfNeeded();
  const caja = await locator.boundingBox();
  const vw = page.viewportSize().width;
  if (!caja) throw new Error(`"${nombre}" no se ve`);
  if (caja.x < -1 || caja.x + caja.width > vw + 1)
    throw new Error(`"${nombre}" queda fuera de la pantalla (de ${Math.round(caja.x)} a ${Math.round(caja.x + caja.width)} px, pantalla de ${vw} px)`);
}

async function sinDesborde(page, donde) {
  const { ancho, vw } = await page.evaluate(() => ({
    ancho: document.documentElement.scrollWidth,
    vw: window.innerWidth,
  }));
  if (ancho > vw + 1) throw new Error(`${donde}: la página se sale a los lados (${ancho} px en pantalla de ${vw} px)`);
}

const visible = (page, selector) => page.locator(`${selector}:visible`).first();

async function recorrido(browser, [tipo, w, h]) {
  const etiqueta = `${tipo} ${w}x${h}`;
  const registro = { pedidos: [] };
  const errores = [];
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 1024 });
  await ctx.addInitScript(() => {
    // Evita el aviso de "abre en tu navegador" y captura el link de WhatsApp.
    window.__whatsapp = [];
    window.open = (u) => {
      window.__whatsapp.push(String(u));
      return null;
    };
    try {
      localStorage.setItem("newsletter_popup_visto", "1");
      sessionStorage.setItem("temporada_preview", "navidad");
    } catch {
      // sin almacenamiento
    }
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errores.push(e.message));
  await simularSupabase(page, registro);

  let paso = "inicio";
  try {
    // 0. Encabezado: el carrito debe verse en el catálogo.
    paso = "catálogo";
    await page.goto(`${BASE}/home`);
    await page.waitForLoadState("networkidle");
    await sinDesborde(page, "Catálogo");
    await dentroDePantalla(page, visible(page, 'button[aria-label="Abrir carrito"]'), "Ícono del carrito");

    // 1. Perfume → elegir decant → añadir.
    paso = "página del perfume";
    await page.goto(`${BASE}/product/deceneu/1`);
    await page.getByRole("heading", { name: /Deceneu/ }).first().waitFor({ timeout: 8000 });
    await sinDesborde(page, "Página del perfume");
    await dentroDePantalla(page, visible(page, 'button[aria-label="Abrir carrito"]'), "Ícono del carrito");
    const opcionMl = page.locator("button:visible", { hasText: /^\s*2\s*ml/ }).first();
    if (await opcionMl.count()) await opcionMl.click();
    const anadir = page.locator("button:visible", { hasText: "Añadir al carrito" }).first();
    await dentroDePantalla(page, anadir, "Añadir al carrito");
    await anadir.click();

    // 2. Abrir el carrito desde el encabezado.
    paso = "carrito";
    await page.keyboard.press("Escape");
    await page.evaluate(() => window.scrollTo(0, 0));
    const finalizar = page.locator("button:visible, a:visible", { hasText: "Finalizar pedido" }).first();
    if (!(await finalizar.isVisible().catch(() => false))) {
      await visible(page, 'button[aria-label="Abrir carrito"]').click();
    }
    await finalizar.waitFor({ timeout: 5000 });
    await page.getByText("Deceneu").first().waitFor();

    // 3. Cupón desde el carrito.
    paso = "cupón en el carrito";
    await page.getByText("¿Tienes un código de descuento?").first().click();
    const campo = page.locator('input[placeholder="Código de descuento"]:visible').first();
    await dentroDePantalla(page, campo, "Campo del cupón");
    await campo.fill("prueba10");
    await page.locator("button:visible", { hasText: "Aplicar" }).first().click();
    await page.getByText(/Descuento aplicado \(PRUEBA10\)/).first().waitFor({ timeout: 5000 });

    // 4. Checkout.
    paso = "checkout";
    await dentroDePantalla(page, finalizar, "Finalizar pedido");
    await finalizar.click();
    await page.waitForURL(/\/checkout/, { timeout: 5000 });
    await page.getByText(/Descuento aplicado \(PRUEBA10\)/).first().waitFor({ timeout: 5000 });
    await sinDesborde(page, "Checkout");
    const cp = page.locator('input[inputmode="numeric"]:visible, input[placeholder*="ódigo postal"]:visible').first();
    if (await cp.count()) await cp.fill("72000");

    // 5. Siguiente → mensaje de WhatsApp.
    paso = "mensaje de WhatsApp";
    const siguiente = page.locator("button:visible", { hasText: /^Siguiente$/ }).first();
    await dentroDePantalla(page, siguiente, "Siguiente");
    await siguiente.click();
    await page.waitForFunction(() => window.__whatsapp.length > 0, null, { timeout: 5000 });
    const link = (await page.evaluate(() => window.__whatsapp))[0];
    if (!link.startsWith("https://wa.me/5212212034647?text=")) throw new Error(`Link de WhatsApp raro: ${link.slice(0, 60)}`);
    const msg = decodeURIComponent(link.split("text=")[1]);
    const esperado = [
      "pedido #1942",
      "2 ml de Deceneu ($580)",
      "Subtotal: $580",
      "Descuento aplicado (PRUEBA10): −$58",
      "Total a pagar: $672",
      "72000",
    ];
    for (const t of esperado) if (!msg.includes(t)) throw new Error(`Al mensaje de WhatsApp le falta "${t}". Mensaje:\n${msg}`);

    // El pedido debe quedar guardado para el admin, con sus productos.
    paso = "registro del pedido";
    await page.waitForTimeout(1000);
    const guardado = registro.pedidos.at(-1);
    if (!guardado?.p_datos?.items?.some((i) => i.nombre === "Deceneu"))
      throw new Error("El pedido no se guardó con sus productos para el admin");

    if (errores.length) throw new Error(`Errores de JavaScript: ${errores.join(" | ")}`);
    return { etiqueta, ok: true };
  } catch (e) {
    fs.mkdirSync(SALIDA, { recursive: true });
    const archivo = path.join(SALIDA, `falla-${w}x${h}.png`);
    await page.screenshot({ path: archivo, fullPage: false }).catch(() => {});
    return { etiqueta, ok: false, paso, error: e.message.split("\n").slice(0, 12).join("\n"), archivo };
  } finally {
    await ctx.close();
  }
}

// ---- Recompensas: envío gratis ($1,950) y decant sorpresa ($2,850) ----
const decant = (id, mililitros) => {
  const p = PARFUMS.find((x) => x.id === id);
  return { id, nombre: p.nombre, casa: p.casa, image: p.image, tipoVenta: "decant", precioUnitario: p.precio, mililitros, cantidad: null, mlBotella: null, estado_botella: null };
};
const botella = (id) => {
  const p = PARFUMS.find((x) => x.id === id);
  return { id, nombre: p.nombre, casa: p.casa, image: p.image, tipoVenta: "botella", precioUnitario: p.precio, mililitros: null, cantidad: 1, mlBotella: p.mlBotella, estado_botella: p.estado_botella };
};
const REGALO = "Decant sorpresa de regalo";
// barra: texto que debe decir (null = no hay barra).
const CASOS = [
  { nombre: "2 ml ($580)", items: [decant(1, 2)], barra: "Te faltan $1,370 en decants para envío gratis", envio: false, regalo: false },
  { nombre: "7 ml ($2,030)", items: [decant(1, 7)], barra: "Te faltan $820 en decants para tu decant sorpresa", envio: true, regalo: false },
  { nombre: "10 ml ($2,900)", items: [decant(1, 10)], barra: "Ya tienes envío gratis y un decant sorpresa", envio: true, regalo: true },
  { nombre: "10 ml con cupón ($2,610)", items: [decant(1, 10)], cupon: "PRUEBA10", barra: "Te faltan $240 en decants para tu decant sorpresa", envio: true, regalo: false },
  { nombre: "solo botella", items: [botella(2)], barra: null, envio: false, regalo: false },
  { nombre: "7 ml + botella", items: [decant(1, 7), botella(2)], barra: "Te faltan $820", envio: true, regalo: false },
  { nombre: "10 ml + botella", items: [decant(1, 10), botella(2)], barra: "Ya tienes envío gratis y un decant sorpresa", envio: true, regalo: true },
  { nombre: "Ensar Oud + decant ($3,080)", items: [decant(3, 5), decant(1, 2)], barra: "Ya tienes envío gratis y un decant sorpresa", envio: true, regalo: true },
];

async function probarRecompensa(browser, caso, [w, h]) {
  const etiqueta = `recompensas ${w}px: ${caso.nombre}`;
  const registro = { pedidos: [] };
  const errores = [];
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 1024 });
  await ctx.addInitScript(
    ([items, cupon]) => {
      window.__whatsapp = [];
      window.open = (u) => {
        window.__whatsapp.push(String(u));
        return null;
      };
      localStorage.setItem("newsletter_popup_visto", "1");
      if (!sessionStorage.getItem("carrito_listo")) {
        sessionStorage.setItem("carrito_listo", "1");
        localStorage.setItem("perfumes-diego-cart", JSON.stringify({ items, savedAt: Date.now() }));
        if (cupon) localStorage.setItem("perfumes-diego-cupon", cupon);
      }
    },
    [caso.items, caso.cupon || null],
  );
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errores.push(e.message));
  await simularSupabase(page, registro);

  let paso = "carrito";
  const exigir = (ok, msg) => {
    if (!ok) throw new Error(msg);
  };
  const revisarBarra = async () => {
    const barra = page.locator('[role="progressbar"]:visible');
    if (!caso.barra) return exigir((await barra.count()) === 0, "La barra no debería mostrarse");
    await barra.first().waitFor({ timeout: 5000 });
    await page.getByText(caso.barra.split("$")[0].trim()).first().waitFor({ timeout: 5000 });
    const texto = (await page.locator('[role="status"]:visible').allInnerTexts()).join(" ").replace(/\s+/g, " ");
    exigir(texto.includes(caso.barra), `La barra dice "${texto}" y debía decir "${caso.barra}"`);
  };
  try {
    await page.goto(`${BASE}/faqs`);
    await page.waitForLoadState("networkidle");
    await visible(page, 'button[aria-label="Abrir carrito"]').click();
    await page.locator("button:visible", { hasText: "Finalizar pedido" }).first().waitFor({ timeout: 5000 });
    if (caso.cupon) await page.getByText(/Descuento aplicado/).first().waitFor({ timeout: 5000 });
    await revisarBarra();
    exigir((await page.getByText(REGALO, { exact: true }).count()) === (caso.regalo ? 1 : 0), "El renglón del regalo no corresponde");
    await sinDesborde(page, "Carrito");
    if (process.env.CAPTURAS) await page.screenshot({ path: path.join(process.env.CAPTURAS, `carrito-${w}-${CASOS.indexOf(caso)}.png`) });

    // Al bajar de la meta, el regalo se quita de inmediato.
    if (caso.nombre.startsWith("10 ml (")) {
      paso = "bajar de la meta";
      await visible(page, 'button[aria-label="Disminuir"]').click();
      await page.getByText(/Te faltan/).first().waitFor({ timeout: 5000 });
      exigir((await page.getByText(REGALO, { exact: true }).count()) === 0, "El regalo debía quitarse al bajar de $2,850");
      await visible(page, 'button[aria-label="Aumentar"]').click();
      await page.getByText(REGALO, { exact: true }).first().waitFor({ timeout: 5000 });
    }

    paso = "checkout";
    await page.locator("button:visible", { hasText: "Finalizar pedido" }).first().click();
    await page.waitForURL(/\/checkout/, { timeout: 5000 });
    if (caso.cupon) await page.getByText(/Descuento aplicado/).first().waitFor({ timeout: 5000 });
    await revisarBarra();
    await sinDesborde(page, "Checkout");
    if (process.env.CAPTURAS) await page.screenshot({ path: path.join(process.env.CAPTURAS, `checkout-${w}-${CASOS.indexOf(caso)}.png`) });

    paso = "mensaje de WhatsApp";
    await page.locator("button:visible", { hasText: /^Siguiente$/ }).first().click();
    await page.waitForFunction(() => window.__whatsapp.length > 0, null, { timeout: 5000 });
    const msg = decodeURIComponent((await page.evaluate(() => window.__whatsapp))[0].split("text=")[1]);
    exigir(msg.includes(`🎁 ${REGALO}`) === caso.regalo, `Regalo mal en el mensaje:\n${msg}`);
    exigir(!msg.includes(`${REGALO}: gratis`), `El regalo ya no lleva ": gratis":\n${msg}`);
    exigir(msg.includes("Envío (DHL zona regular): gratis") === caso.envio, `Envío mal en el mensaje:\n${msg}`);

    paso = "registro del pedido";
    await page.waitForTimeout(1000);
    const datos = registro.pedidos.at(-1)?.p_datos;
    exigir(datos, "El pedido no se guardó");
    exigir(datos.items.filter((i) => i.tipoVenta === "regalo").length === (caso.regalo ? 1 : 0), "El regalo no quedó bien en el pedido guardado");
    const suma = datos.items.reduce((s, i) => s + Number(i.subtotal), 0);
    exigir(suma === Number(datos.subtotal), `El subtotal guardado (${datos.subtotal}) no cuadra con los productos (${suma})`);
    if (errores.length) throw new Error(`Errores de JavaScript: ${errores.join(" | ")}`);
    return { etiqueta, ok: true };
  } catch (e) {
    fs.mkdirSync(SALIDA, { recursive: true });
    const archivo = path.join(SALIDA, `falla-recompensas-${w}-${CASOS.indexOf(caso)}.png`);
    await page.screenshot({ path: archivo }).catch(() => {});
    return { etiqueta, ok: false, paso, error: e.message.split("\n").slice(0, 20).join("\n"), archivo };
  } finally {
    await ctx.close();
  }
}

async function esperarServidor() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(BASE);
      if (r.ok) return;
    } catch {
      // aún no arranca
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("No arrancó el servidor de prueba");
}

(async () => {
  // Se corre Vite directo con Node (sin npx) para que funcione en Windows.
  const viteBin = path.join(RAIZ, "node_modules", "vite", "bin", "vite.js");
  const vite = spawn(process.execPath, [viteBin, "--port", String(PUERTO), "--strictPort"], {
    cwd: RAIZ,
    env: { ...process.env, VITE_SUPABASE_URL: SB, VITE_SUPABASE_ANON_KEY: "prueba" },
    stdio: "ignore",
  });
  const cerrar = () => vite.kill();
  let fallas = 0;
  try {
    await esperarServidor();
    const browser = await abrirNavegador();
    // Calienta el servidor (la primera carga compila todo).
    const p = await browser.newPage();
    await p.goto(`${BASE}/home`).catch(() => {});
    await p.close();

    const pruebas = [
      ...PANTALLAS.map((pantalla) => () => recorrido(browser, pantalla)),
      ...[[360, 740], [1280, 800]].flatMap((tam) => CASOS.map((caso) => () => probarRecompensa(browser, caso, tam))),
    ];
    for (const prueba of pruebas) {
      const r = await prueba();
      if (r.ok) console.log(`✓ ${r.etiqueta}`);
      else {
        fallas++;
        console.log(`✗ ${r.etiqueta} — falló en: ${r.paso}\n  ${r.error.replace(/\n/g, "\n  ")}\n  Captura: ${r.archivo}`);
      }
    }
    await browser.close();
  } catch (e) {
    fallas++;
    console.error(e);
  } finally {
    cerrar();
  }
  console.log(fallas ? `\n${fallas} prueba(s) con fallas. NO publicar.` : "\nProceso de compra y recompensas OK.");
  process.exit(fallas ? 1 : 0);
})();
