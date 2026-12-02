// Cálculos de deudas (lo que los clientes quedaron debiendo).
// Una deuda tiene `monto` y `abonado` en su propia moneda ('USD' o 'Bs').

const redondear = (n) => Math.round(n * 100) / 100

/* Lo que todavía debe, en la moneda de la deuda */
export const saldo = (d) => redondear(Math.max(0, Number(d.monto) - Number(d.abonado || 0)))

/* Un monto pasado a USD (los Bs a la tasa EUR guardada o, si no hay, a la de hoy) */
export function enUsd(monto, moneda, tasa, tasaHoy) {
  if (moneda === 'USD') return Number(monto)
  const t = Number(tasa) || tasaHoy
  return t ? Number(monto) / t : 0
}

export const saldoUsd = (d, tasaHoy) => enUsd(saldo(d), d.moneda, d.tasa_bcv, tasaHoy)

export const pendientes = (deudas) => deudas.filter(d => !d.pagada && saldo(d) > 0)

/* Deudas pendientes agrupadas por cliente, de la que más debe a la que menos */
export function porCliente(deudas, tasaHoy) {
  const grupos = {}
  for (const d of pendientes(deudas)) {
    const k = d.cliente_id || d.cliente_nombre
    if (!grupos[k]) grupos[k] = { cliente_id: d.cliente_id, cliente_nombre: d.cliente_nombre, deudas: [], totalUsd: 0 }
    grupos[k].deudas.push(d)
    grupos[k].totalUsd += saldoUsd(d, tasaHoy)
  }
  return Object.values(grupos)
    .map(g => ({ ...g, deudas: g.deudas.sort((a, b) => (a.fecha || '').localeCompare(b.fecha || '')) }))
    .sort((a, b) => b.totalUsd - a.totalUsd)
}

export const totalPendienteUsd = (deudas, tasaHoy) =>
  pendientes(deudas).reduce((t, d) => t + saldoUsd(d, tasaHoy), 0)

/* Cuánto descuenta de la deuda un pago hecho en otra moneda (a la tasa de hoy) */
export function abonoEnMonedaDeuda(deuda, montoPago, monedaPago, tasaHoy) {
  if (monedaPago === deuda.moneda) return Number(montoPago)
  if (!tasaHoy) return null
  return deuda.moneda === 'USD' ? Number(montoPago) / tasaHoy : Number(montoPago) * tasaHoy
}

export const formatoMonto = (monto, moneda) =>
  moneda === 'USD' ? `$${Number(monto).toFixed(2)}` : `Bs. ${Number(monto).toFixed(2)}`
