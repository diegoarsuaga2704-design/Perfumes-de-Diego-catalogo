import { costoTotal, ganancia, enStock, fechaVentaDe, ventaEfectiva, esPropia } from "./libroBotellas";

const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

/**
 * Totales por mes.
 *   botellas: compradas ese mes (por la fecha de la orden)
 *   vendidas / costo / venta / ganancia: por la FECHA DE VENTA de cada
 *   botella (el día que se le puso cliente), no por la de compra. Una botella
 *   comprada en octubre y vendida en diciembre cuenta en diciembre.
 *   Solo botellas vendidas a clientes. Las tuyas (Diego, para decants) van
 *   aparte en costoPropio: su costo se resta de la ganancia de decants.
 */
export function resumenPorMes(ordenes) {
  const meses = new Map();
  const mesDe = (iso) => {
    const [anio, mes] = iso.split("-").map(Number);
    const clave = `${anio}-${String(mes).padStart(2, "0")}`;
    if (!meses.has(clave))
      meses.set(clave, { clave, anio, mes, etiqueta: `${MESES[mes - 1]} ${anio}`, botellas: 0, vendidas: 0, costo: 0, venta: 0, ganancia: 0, costoPropio: 0 });
    return meses.get(clave);
  };
  for (const o of ordenes) {
    if (o.por_comprar) continue; // aún no se compra: no cuenta
    for (const b of o.botellas) {
      if (o.fecha) mesDe(o.fecha).botellas++;
      if (enStock(b)) continue;
      const fv = fechaVentaDe(b, o);
      if (esPropia(b)) {
        // Para decants: su costo completo, en el mes en que se te asignó.
        if (fv) mesDe(fv).costoPropio += costoTotal(b);
        continue;
      }
      const g = ganancia(b);
      if (g === null || !fv) continue;
      const m = mesDe(fv);
      m.vendidas++;
      m.costo += costoTotal(b);
      m.venta += ventaEfectiva(b);
      m.ganancia += g;
    }
  }
  return [...meses.values()].sort((a, b) => b.clave.localeCompare(a.clave));
}

/**
 * Totales por mes como la hoja del Excel: cada botella cuenta en el mes en que
 * se COMPRÓ (fecha de la orden) y su ganancia cuenta aunque aún no se venda
 * ("si vendiera todo"), con el precio de venta capturado.
 *   botellas: compradas ese mes · vendidas: de esas, las que ya tienen cliente
 *   costo / venta / ganancia: de todas las que tienen costo y venta
 *   gananciaLibres: la parte de la ganancia que es de las aún sin vender
 *   costoPropio: costo de las tuyas (Diego, para decants); no entran en
 *   vendidas / costo / venta / ganancia.
 */
export function resumenComoExcel(ordenes) {
  const meses = new Map();
  for (const o of ordenes) {
    if (o.por_comprar || !o.fecha) continue;
    const [anio, mes] = o.fecha.split("-").map(Number);
    const clave = `${anio}-${String(mes).padStart(2, "0")}`;
    if (!meses.has(clave))
      meses.set(clave, {
        clave,
        anio,
        mes,
        etiqueta: `${MESES[mes - 1]} ${anio}`,
        botellas: 0,
        vendidas: 0,
        costo: 0,
        venta: 0,
        ganancia: 0,
        gananciaLibres: 0,
        costoPropio: 0,
      });
    const m = meses.get(clave);
    for (const b of o.botellas) {
      m.botellas++;
      if (esPropia(b)) {
        m.costoPropio += costoTotal(b);
        continue;
      }
      if (!enStock(b)) m.vendidas++;
      const g = ganancia(b);
      if (g === null) continue;
      m.costo += costoTotal(b);
      m.venta += ventaEfectiva(b);
      m.ganancia += g;
      if (enStock(b)) m.gananciaLibres += g;
    }
  }
  return [...meses.values()].sort((a, b) => b.clave.localeCompare(a.clave));
}

/**
 * Botellas sin cliente (stock): cuántas, cuánto costaron y en cuánto se
 * venderían. También las vendidas que aún no se finalizan (falta cobrar o
 * entregar) y las que no han llegado a México.
 */
export function resumenStock(ordenes) {
  let botellas = 0;
  let costo = 0;
  let venta = 0;
  let sinLlegar = 0;
  let porFinalizar = 0;
  let ventaPorFinalizar = 0;
  for (const o of ordenes)
    for (const b of o.por_comprar ? [] : o.botellas) {
      if (!b.en_mexico && !b.finalizada) sinLlegar++;
      if (enStock(b)) {
        botellas++;
        costo += costoTotal(b);
        venta += Number(b.venta) || 0;
      } else if (!b.finalizada) {
        porFinalizar++;
        ventaPorFinalizar += ventaEfectiva(b);
      }
    }
  return { botellas, costo, venta, sinLlegar, porFinalizar, ventaPorFinalizar };
}

export { MESES };
