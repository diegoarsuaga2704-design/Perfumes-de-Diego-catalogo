import { costoTotal, ganancia, enStock } from "./libroBotellas";

const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

/**
 * Totales por mes, según la FECHA de cada orden (no por rangos de filas, que
 * en el Excel se enciman y cuentan ventas dos veces).
 *   botellas: compradas ese mes
 *   vendidas: con cliente
 *   costo / venta / ganancia: solo de las vendidas (las de stock van aparte)
 */
export function resumenPorMes(ordenes) {
  const meses = new Map();
  for (const o of ordenes) {
    if (!o.fecha) continue;
    const [anio, mes] = o.fecha.split("-").map(Number);
    const clave = `${anio}-${String(mes).padStart(2, "0")}`;
    if (!meses.has(clave))
      meses.set(clave, { clave, anio, mes, etiqueta: `${MESES[mes - 1]} ${anio}`, botellas: 0, vendidas: 0, costo: 0, venta: 0, ganancia: 0 });
    const m = meses.get(clave);
    for (const b of o.botellas) {
      m.botellas++;
      if (enStock(b)) continue;
      const g = ganancia(b);
      if (g === null) continue;
      m.vendidas++;
      m.costo += costoTotal(b);
      m.venta += Number(b.venta) || 0;
      m.ganancia += g;
    }
  }
  return [...meses.values()].sort((a, b) => b.clave.localeCompare(a.clave));
}

/** Botellas sin cliente: cuántas, cuánto costaron y en cuánto se venderían. */
export function resumenStock(ordenes) {
  let botellas = 0;
  let costo = 0;
  let venta = 0;
  let sinLlegar = 0;
  for (const o of ordenes)
    for (const b of o.botellas) {
      if (!b.en_mexico) sinLlegar++;
      if (!enStock(b)) continue;
      botellas++;
      costo += costoTotal(b);
      venta += Number(b.venta) || 0;
    }
  return { botellas, costo, venta, sinLlegar };
}

export { MESES };
