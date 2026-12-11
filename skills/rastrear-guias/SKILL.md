---
name: "rastrear-guias"
description: "Sacar de shop.com/orders las guías de las órdenes pendientes de Perfumes de Diego que aún no están en /admin/pedidos-botellas, agregarlas, revisar el rastreo (shop.com, USPS, UPS, FedEx, DHL) de las guías pendientes y anotar en cada orden la entrega estimada de cada guía, o la fecha de entrega con 'Ya llegó' cuando la paquetería ya la marca como entregada. Usar cuando Diego pida revisar, rastrear o actualizar sus guías."
---

# Rastrear guías — Pedidos de botellas

Diego compra botellas a proveedores en EE. UU. Los paquetes llegan a su bodega de Laredo, Texas. Esta skill revisa el rastreo de cada guía pendiente y lo anota en su página.

Funciona con **Claude en Chrome** (herramientas claude-in-chrome), en el Chrome de Diego, con su sesión de admin ya iniciada en perfumesdediego.com. Usa o crea una pestaña del grupo con `tabs_context_mcp`.

## Reglas fijas

- En shop.com solo se **lee**: nunca cancelar, devolver, recomprar ni cambiar nada ahí.
- En la página de Diego solo se **agregan** guías que falten (Paso 0), nunca se borran ni se cambian las que ya están.
- Fuera de eso, solo se tocan dos cosas por guía, dentro de **Editar orden → "Entrega estimada de cada guía"**:
  - la **fecha** de esa guía;
  - la casilla **"Ya llegó"** de esa guía.
- **NUNCA** tocar los botones de las botellas: Con guía, **En Texas**, En México, Cliente ni Finalizar. Tampoco precios, clientes, notas ni la lista de guías. "En Texas" lo marca Diego a mano y significa otra cosa.
- **"Ya llegó"** solo se marca cuando la paquetería dice **entregado** (Delivered / Entregado). En ese caso, la fecha que se anota es la **fecha de entrega**.
- Si no está entregado y la paquetería da fecha estimada (Expected Delivery, Estimated Delivery, Scheduled Delivery), se anota esa fecha y "Ya llegó" queda sin marcar.
  - Si da un rango ("Dec 12 – Dec 14"), se anota la **última** fecha del rango.
- Si la paquetería no da fecha (Label Created, Pre-Shipment, sin información, captcha, error), **no se cambia nada** en esa guía y se reporta.
- Si la fecha ya escrita es igual a la que marca el rastreo, no se guarda esa orden.
- El año: si el rastreo no lo trae, es el año de hoy. Si con eso la fecha queda más de 2 meses en el pasado, usar el año siguiente.
- No dar clic en "Guardar orden" si se cambió algo distinto de esas fechas y casillas. Si pasa por error, cerrar con la X sin guardar y volver a empezar esa orden.

## Paso 0 — Guías nuevas desde shop.com

En https://shop.com/orders se ven todas las compras de Diego con su estado y sus guías (shop.com no es un proveedor: es la página donde se juntan las órdenes de todas las tiendas).

1. Abre https://shop.com/orders en otra pestaña del grupo. Si pide iniciar sesión, detente y avisa a Diego.
2. Lee la página con `get_page_text`. Baja (scroll) o toca "Ver más"/"Load more" hasta llegar a órdenes que ya estén todas entregadas desde hace más de 2 meses; las de antes no se revisan.
3. Toma solo las órdenes **pendientes**: las que no dicen entregado (Delivered/Entregado) en todos sus paquetes. Por cada una anota:
   - tienda;
   - número de orden;
   - fecha de compra;
   - por paquete: guía, paquetería, estado y fecha estimada o de entrega.
   Si la lista no muestra la guía, abre el detalle de la orden ("Ver orden", "Track", etc.) y léela ahí.
4. Por cada orden pendiente con guía, búscala en la página de Diego:
   - en `/admin/pedidos-botellas`, filtro **"Todas"**;
   - escribe el número de orden (sin "#") en el buscador;
   - toma la tarjeta cuyo `data-orden` contenga ese número. Compara sin "#", espacios ni mayúsculas.
5. Según lo que encuentres:
   - **Una sola tarjeta y le falta alguna guía:** ábrela con su encabezado (Editar orden). En **"Guías de rastreo"** agrega cada guía que falte en un renglón nuevo, sin borrar las que ya están:

```js
(() => {
  const nuevas = [/* "1Z999AA10123456784" */];
  const t = document.querySelector('textarea[placeholder="Ej. 1Z999AA10123456784"]');
  const ya = t.value.split(/\n/).map(x => x.trim()).filter(Boolean);
  const faltan = nuevas.filter(g => !ya.some(y => y.replace(/\s/g, '') === g.replace(/\s/g, '')));
  if (!faltan.length) return 'sin cambios';
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(t, [...ya, ...faltan].join('\n'));
  t.dispatchEvent(new Event('input', { bubbles: true }));
  return 'agregadas: ' + faltan.join(', ');
})()
```

     Al agregar la guía, la página marca sola "Con guía: Sí" en esas botellas; eso es correcto (Diego ya tiene la guía).
     En ese mismo editor, si shop.com ya da fecha o entregado para esa guía, llénala con el script del Paso 3 y luego toca **"Guardar orden"**.
   - **Ninguna tarjeta:** NO la crees (no hay perfumes ni costos). Repórtala en "Órdenes de shop.com que no están en tu página".
   - **Varias tarjetas:** no toques nada y repórtala.
   - **La orden está "por comprar"** (sin número): no la toques y repórtala. Diego decide si es la misma compra.
6. Guarda lo que shop.com dijo de cada guía (fecha, entregado). En el Paso 2 esas guías ya no se abren en la paquetería, salvo que shop.com no traiga ni fecha ni estado.

## Paso 1 — Lista de guías por revisar

1. Abre `https://perfumesdediego.com/admin/pedidos-botellas`. Si pide iniciar sesión, detente y avisa a Diego.
2. Toca el filtro **"Por rastrear"**. Solo aparecen órdenes ya compradas con guías que:
   - no están marcadas "Ya llegó";
   - tienen botellas que todavía no están En Texas, En México ni finalizadas.
3. Mientras haya un botón **"Ver más (N restantes)"**, tócalo.
4. Lee la lista con JavaScript. Cada tarjeta trae en `data-por-rastrear` las guías a revisar con su link:

```js
JSON.stringify([...document.querySelectorAll('article[data-por-rastrear]')].map(a => ({
  orden: a.dataset.orden,
  guias: JSON.parse(a.dataset.porRastrear)
})))
```

Si la lista sale vacía, dile a Diego que no hay guías pendientes por rastrear y termina.

## Paso 2 — Leer cada rastreo

Si la guía ya se leyó en shop.com (Paso 0) y trae fecha o "entregado", usa eso y no abras la paquetería. Si no, abre su `url` en otra pestaña del grupo y lee la página con `get_page_text`. Si la página tarda en cargar, espera y vuelve a leer, hasta 3 intentos.

| Paquetería | Entregado | Fecha estimada |
|---|---|---|
| USPS | "Delivered" (con fecha y hora) | "Expected Delivery by / on …" |
| UPS | "Delivered On …" | "Estimated Delivery", "Scheduled Delivery" |
| FedEx | "Delivered …" | "Estimated delivery", "Scheduled delivery" |
| DHL | "Delivered" / "Entregado" | "Estimated delivery" |

- Anota por guía: `entregado` (sí/no), `fecha` (AAAA-MM-DD) y el estado en pocas palabras ("In Transit", "Out for Delivery", "Delayed"…).
- Si sale captcha o "acceso denegado", no insistas más de una vez. Marca la guía como "no se pudo leer" y sigue con la siguiente.
- Cierra la pestaña del rastreo al terminar.

## Paso 3 — Anotar en la página

Haz esto orden por orden, en la pestaña de la página:

1. Ubica la tarjeta por su `data-orden` y toca su encabezado (el botón con el proveedor y el número). Se abre **"Editar orden"**.
2. Escribe la fecha y marca "Ya llegó" con JavaScript. Las fechas en React necesitan el setter nativo:

```js
(() => {
  const cambios = [/* { guia: "9400…", fecha: "2026-12-09", entregado: true } */];
  const setFecha = (el, v) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const r = [];
  for (const c of cambios) {
    const f = document.querySelector(`input[aria-label="Entrega estimada de ${c.guia}"]`);
    const k = document.querySelector(`input[aria-label="Ya llegó ${c.guia}"]`);
    if (!f || !k) { r.push(c.guia + ': NO ENCONTRADA'); continue; }
    if (f.value !== c.fecha) setFecha(f, c.fecha);
    if (k.checked !== !!c.entregado) k.click();
    r.push(c.guia + ': ' + f.value + (k.checked ? ' · Ya llegó' : ''));
  }
  return r.join('\n');
})()
```

3. Verifica (candado): vuelve a leer cada `input[aria-label="Entrega estimada de …"]` y `input[aria-label="Ya llegó …"]`. Deben coincidir con lo leído del rastreo.
   - Si alguno no coincide o dice NO ENCONTRADA, cierra con la X sin guardar y repórtalo.
4. Toca **"Guardar orden"** y espera a que el editor se cierre.
   - Si sale un aviso de error, repórtalo y sigue con la siguiente orden.

## Paso 4 — Reporte a Diego

Al final, manda una tabla corta:

| Orden | Guía | Paquetería | Antes | Ahora |
|---|---|---|---|---|

- **Antes / Ahora**: la fecha anterior y la nueva, con "Ya llegó" cuando aplique.

Debajo, en listas separadas:
- **Guías nuevas agregadas desde shop.com:** orden y guía.
- **Órdenes de shop.com que no están en tu página:** tienda, número, fecha y guía, para que Diego las capture.
- **Ya llegaron:** las guías que quedaron marcadas "Ya llegó", para que Diego revise la caja en Laredo y marque "En Texas" él mismo.
- **Atrasadas:** las guías cuya fecha nueva es más tarde que la anterior.
- **No se pudieron leer:** la guía, su link y el motivo (captcha, sin información, etc.).

No repitas lo que no cambió, salvo el total: "Revisé N guías, cambié M".
