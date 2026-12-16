import { useState, useEffect, useCallback } from 'react'

// Tasa Binance (P2P), compartida por todas las pantallas. La consulta /api/tasa.
// Si falla, se usa la última que se pudo leer en este teléfono, marcada como `guardada`.

const CLAVE = 's7yle:tasa-binance'
const VIGENCIA_MS = 10 * 60 * 1000

let actual = null      // última tasa leída de internet en esta sesión
let leidaEn = 0
let pendiente = null   // consulta en curso, para no repetirla

/* { dolar: Bs por USDT, euro: Bs por euro (o null), hora: ISO } */
export function leerRespuesta(json) {
  const dolar = Number(json?.bsPorUsdt)
  if (!(dolar > 0)) throw new Error('No se pudo consultar la tasa de Binance')
  const eurUsdt = Number(json.eurUsdt)
  return { dolar, euro: eurUsdt > 0 ? Math.round(dolar * eurUsdt * 100) / 100 : null, hora: json.hora }
}

function leerGuardada() {
  try {
    const t = JSON.parse(localStorage.getItem(CLAVE) ?? 'null')
    return t?.dolar > 0 ? { ...t, guardada: true } : null
  } catch {
    return null
  }
}

function consultar() {
  pendiente ??= fetch('/api/tasa')
    .then(async res => {
      if (!res.ok) throw new Error('No se pudo consultar la tasa de Binance')
      actual = leerRespuesta(await res.json())
      leidaEn = Date.now()
      try { localStorage.setItem(CLAVE, JSON.stringify(actual)) } catch { /* sin almacenamiento: igual sirve la de ahora */ }
      return actual
    })
    .finally(() => { pendiente = null })
  return pendiente
}

const vigente = () => actual && Date.now() - leidaEn < VIGENCIA_MS

export function useTasa() {
  const [tasa, setTasa] = useState(() => actual ?? leerGuardada())
  const [loading, setLoading] = useState(() => !vigente())
  const [error, setError] = useState(null)

  const cargar = useCallback(() => consultar()
    .then(t => { setTasa(t); setError(null) })
    .catch(err => { setTasa(leerGuardada()); setError(err.message) })
    .finally(() => setLoading(false)), [])

  useEffect(() => { if (!vigente()) cargar() }, [cargar])

  const refetch = () => { setLoading(true); cargar() }

  return { tasa, loading, error, refetch }
}

/* "hoy 4:02 p. m." o "15 dic, 4:02 p. m." */
export function horaTasa(tasa) {
  if (!tasa?.hora) return ''
  const d = new Date(tasa.hora)
  const dia = (x) => x.toLocaleDateString('en-CA', { timeZone: 'America/Caracas' })
  const hora = d.toLocaleTimeString('es-VE', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'America/Caracas' })
  if (dia(d) === dia(new Date())) return `hoy ${hora}`
  return `${d.toLocaleDateString('es-VE', { day: 'numeric', month: 'short', timeZone: 'America/Caracas' })}, ${hora}`
}
