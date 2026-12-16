// Tasa Binance: precio del USDT en el P2P de Binance (Bs por USDT) y el euro en USDT.
// Corre en el servidor porque Binance no deja consultarlo desde el navegador.
// La respuesta queda guardada 5 minutos en Vercel para no consultar a Binance en cada visita.

const P2P = 'https://p2p.binance.com/bapi/c2c/v2/friendly/c2c/adv/search'
// Espejo público de precios de Binance (sin la restricción por región de api.binance.com)
const PRECIO_EUR = 'https://data-api.binance.vision/api/v3/ticker/price?symbol=EURUSDT'
// Solo anuncios que aceptan un monto normal, para no tomar ofertas de montos enormes
const MONTO_TIPICO_BS = '60000'

function mediana(ns) {
  const o = [...ns].sort((a, b) => a - b)
  const m = Math.floor(o.length / 2)
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2
}

/* Bs por USDT: mediana de los primeros anuncios (lo que cuesta comprar un USDT con bolívares) */
async function bolivaresPorUsdt() {
  const r = await fetch(P2P, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fiat: 'VES', asset: 'USDT', tradeType: 'BUY', page: 1, rows: 10,
      payTypes: [], publisherType: null, transAmount: MONTO_TIPICO_BS,
    }),
    signal: AbortSignal.timeout(8000),
  })
  if (!r.ok) throw new Error(`Binance P2P respondió ${r.status}`)
  const j = await r.json()
  const precios = (j.data ?? []).map(a => Number(a.adv.price)).filter(n => Number.isFinite(n) && n > 0)
  if (precios.length === 0) throw new Error('Binance P2P no devolvió anuncios')
  return Math.round(mediana(precios) * 100) / 100
}

/* El euro es solo informativo: si falla, la tasa del dólar igual sirve */
async function usdtPorEuro() {
  try {
    const r = await fetch(PRECIO_EUR, { signal: AbortSignal.timeout(5000) })
    if (!r.ok) return null
    const n = Number((await r.json()).price)
    return Number.isFinite(n) && n > 0 ? n : null
  } catch {
    return null
  }
}

export default async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  try {
    const [bsPorUsdt, eurUsdt] = await Promise.all([bolivaresPorUsdt(), usdtPorEuro()])
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=900')
    res.status(200).json({ bsPorUsdt, eurUsdt, hora: new Date().toISOString(), fuente: 'Binance P2P (USDT/VES)' })
  } catch (err) {
    console.error('[Tasa]', err.message)
    res.setHeader('Cache-Control', 'no-store')
    res.status(502).json({ error: 'No se pudo consultar la tasa de Binance' })
  }
}
