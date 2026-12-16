import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { useTasa } from '../hooks/useTasa'
import { useToast } from '../context/ToastContext'
import PageHeader from '../components/PageHeader'
import { hoyVE } from '../lib/fecha'
import {
  saldo, porCliente, totalPendienteUsd, abonoEnMonedaDeuda, formatoMonto,
} from '../lib/deudas'
import { Plus, MessageCircle, ChevronRight, ChevronDown, ChevronUp, Trash2, AlertCircle, HandCoins } from 'lucide-react'

const METODOS_USD = ['Efectivo USD', 'Zelle', 'PayPal', 'Binance / Cripto', 'Otro']
const METODOS_BS  = ['Pago Móvil', 'Efectivo Bs', 'Transferencia bancaria', 'Otro']
const fechaCorta = (iso) => iso ? iso.split('-').reverse().slice(0, 2).join('/') : ''

/* Mensaje de WhatsApp para recordarle la deuda al cliente */
function linkRecordatorio(cliente, grupo) {
  const tel = (cliente?.telefono || '').replace(/\D/g, '').replace(/^0/, '58')
  if (tel.length < 11) return null
  const nombre = grupo.cliente_nombre.split(' ')[0]
  const detalle = grupo.deudas
    .map(d => `${formatoMonto(saldo(d), d.moneda)} del ${d.concepto || 'servicio'} del ${fechaCorta(d.fecha)}`)
    .join(', ')
  const msg = `Hola ${nombre}! Te escribe Samuel de S7yle 💈 Te recuerdo que quedó pendiente ${detalle}. Cuando puedas me avisas, gracias 🙏`
  return `https://wa.me/${tel}?text=${encodeURIComponent(msg)}`
}

/* ── Formulario para cobrar una deuda (todo o un abono) ── */
function FormCobro({ deuda, tasaHoy, onCobrar, onCancelar }) {
  const falta = saldo(deuda)
  const [monto, setMonto] = useState(String(falta))
  const [moneda, setMoneda] = useState(deuda.moneda)
  const [metodo, setMetodo] = useState(deuda.moneda === 'Bs' ? 'Pago Móvil' : 'Efectivo USD')
  const [fecha, setFecha] = useState(hoyVE())
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  const cambiarMoneda = (m) => {
    setMoneda(m)
    setMetodo(m === 'Bs' ? 'Pago Móvil' : 'Efectivo USD')
    // Sugerir el equivalente de lo que falta en la otra moneda
    if (m !== deuda.moneda && tasaHoy) setMonto(String((deuda.moneda === 'USD' ? falta * tasaHoy : falta / tasaHoy).toFixed(2)))
    else if (m === deuda.moneda) setMonto(String(falta))
    setError('')
  }

  const abono = abonoEnMonedaDeuda(deuda, Number(monto), moneda, tasaHoy)

  const cobrar = async (e) => {
    e.preventDefault()
    const n = Number(monto)
    if (!n || n <= 0) { setError('Pon cuánto te pagó'); return }
    if (abono === null) { setError('No hay tasa de Binance para convertir; cobra en la misma moneda de la deuda'); return }
    if (abono > falta + 0.01) { setError(`Eso es más de lo que debe (${formatoMonto(falta, deuda.moneda)})`); return }
    setGuardando(true)
    try {
      await onCobrar({
        abono: Math.min(abono, falta),
        fecha,
        pago: { monto: n, moneda, metodo_pago: metodo, tasa_bcv: moneda === 'Bs' || deuda.moneda === 'Bs' ? tasaHoy : null },
      })
    } catch {
      setError('No se pudo registrar el pago. Revisa la conexión.')
      setGuardando(false)
    }
  }

  return (
    <form onSubmit={cobrar} className="mt-2 rounded-[12px] p-3 space-y-3"
          style={{ background: 'rgba(255,244,222,0.04)', border: '1px solid var(--line-strong)' }}>
      <p className="text-white text-sm font-bold">¿Cuánto te pagó?</p>
      <div className="flex gap-2">
        <div className="flex rounded-[12px] overflow-hidden flex-shrink-0" style={{ border: '1px solid var(--line-strong)' }}>
          {['USD', 'Bs'].map(m => (
            <button key={m} type="button" onClick={() => cambiarMoneda(m)}
                    className="px-3.5 py-2.5 text-sm font-bold transition-colors"
                    style={{
                      background: moneda === m ? 'rgba(201,162,74,0.22)' : 'rgba(255,244,222,0.04)',
                      color: moneda === m ? '#e2c98a' : 'rgba(247,242,232,0.60)',
                    }}>
              {m}
            </button>
          ))}
        </div>
        <input type="number" inputMode="decimal" step="0.01" min="0" className={`glass-input flex-1${error ? ' error' : ''}`}
               value={monto} onChange={e => { setMonto(e.target.value); setError('') }} aria-label="Monto pagado" />
      </div>
      {moneda !== deuda.moneda && abono !== null && Number(monto) > 0 && (
        <p className="text-white/55 text-xs">Descuenta {formatoMonto(abono, deuda.moneda)} de la deuda (tasa de hoy)</p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <select className="glass-input" value={metodo} onChange={e => setMetodo(e.target.value)} aria-label="Método de pago">
          {(moneda === 'Bs' ? METODOS_BS : METODOS_USD).map(m => <option key={m} value={m}>{m}</option>)}
        </select>
        <input type="date" className="glass-input" value={fecha} max={hoyVE()} onChange={e => setFecha(e.target.value)} aria-label="Fecha del pago" />
      </div>
      {error && <p className="text-red-300 text-[13px] flex items-center gap-1.5" role="alert"><AlertCircle size={14} /> {error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={onCancelar}
                className="flex-1 rounded-[12px] min-h-[46px] text-sm font-bold text-white/70"
                style={{ background: 'rgba(255,244,222,0.05)', border: '1px solid var(--line-strong)' }}>
          Cancelar
        </button>
        <button type="submit" disabled={guardando} className="glass-btn-primary flex-[2]" style={{ minHeight: 46 }}>
          {guardando ? 'Guardando…' : abono !== null && abono < falta - 0.01 ? 'Registrar abono' : 'Registrar pago completo'}
        </button>
      </div>
    </form>
  )
}

/* ── Página ── */
export default function Deudas() {
  const navigate = useNavigate()
  const toast = useToast()
  const [params] = useSearchParams()
  const { deudas, deudasDisponible, clientes, pagarDeuda, eliminarDeuda } = useApp()
  const { tasa } = useTasa()
  const tasaHoy = tasa?.dolar ?? null
  const soloCliente = params.get('cliente')
  const [cobrando, setCobrando] = useState(null)   // id de la deuda que se está cobrando
  const [borrando, setBorrando] = useState(null)   // id de la deuda que pide confirmación
  const [verPagadas, setVerPagadas] = useState(false)

  const lista = soloCliente ? deudas.filter(d => d.cliente_id === soloCliente) : deudas
  const grupos = porCliente(lista, tasaHoy)
  const total = totalPendienteUsd(lista, tasaHoy)
  const pagadas = lista.filter(d => d.pagada).sort((a, b) => (b.fecha_pago || '').localeCompare(a.fecha_pago || '')).slice(0, 30)

  const cobrar = async (deuda, datos) => {
    const actualizada = await pagarDeuda(deuda, datos)
    setCobrando(null)
    toast(actualizada.pagada
      ? `${deuda.cliente_nombre.split(' ')[0]} saldó la deuda ✓`
      : `Abono registrado · falta ${formatoMonto(saldo(actualizada), deuda.moneda)}`, 'success')
  }

  const borrar = async (deuda) => {
    try {
      await eliminarDeuda(deuda.id)
      toast('Deuda borrada', 'success')
    } catch {
      toast('No se pudo borrar. Revisa la conexión.', 'error')
    }
    setBorrando(null)
  }

  if (!deudasDisponible) {
    return (
      <div className="min-h-screen">
        <PageHeader title="Por cobrar" back />
        <div className="px-4 pt-4">
          <div className="glass-card text-center py-10 space-y-2">
            <HandCoins size={30} className="text-white/30 mx-auto" />
            <p className="text-white font-bold">Falta activar las deudas</p>
            <p className="text-white/55 text-sm px-4">Hay que correr el archivo SUPABASE_DEUDAS.sql en Supabase una sola vez.</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen">
      <PageHeader
        title="Por cobrar"
        back
        action={
          <button onClick={() => navigate('/ingresos/nuevo?debe=1')} aria-label="Anotar deuda"
                  className="glass-btn-icon w-10 h-10 flex items-center justify-center">
            <Plus size={19} className="text-white" />
          </button>
        }
      />

      <div className="px-4 pt-4 pb-8 space-y-4">
        {/* Total */}
        <section className="glass-card" style={{ padding: 18 }}>
          <p className="text-white/55 text-[12px] font-semibold">{soloCliente ? `Lo que debe ${grupos[0]?.cliente_nombre || 'este cliente'}` : 'Te deben en total'}</p>
          <p className="text-amber-200 text-[32px] font-extrabold leading-none mt-1" style={{ letterSpacing: '-0.03em' }}>${total.toFixed(2)}</p>
          <p className="text-white/50 text-xs mt-1.5">
            {grupos.length === 0 ? 'Nadie te debe nada' : `${grupos.length} ${grupos.length === 1 ? 'cliente' : 'clientes'} · los Bs a la tasa de cada día`}
          </p>
          {soloCliente && (
            <button onClick={() => navigate('/deudas', { replace: true })} className="mt-2 text-amber-300 text-xs font-semibold underline underline-offset-2">
              Ver todos los clientes
            </button>
          )}
        </section>

        {grupos.length === 0 && (
          <div className="glass-card text-center py-8 space-y-3">
            <p className="text-white/60 text-sm">Cuando un cliente no te pague, anótalo al registrar el cobro con "Quedó debiendo".</p>
            <button onClick={() => navigate('/ingresos/nuevo?debe=1')} className="glass-btn-primary mx-auto" style={{ width: 'auto', padding: '10px 22px' }}>
              Anotar una deuda
            </button>
          </div>
        )}

        {/* Por cliente */}
        {grupos.map(g => {
          const cliente = clientes.find(c => c.id === g.cliente_id)
          const recordar = linkRecordatorio(cliente, g)
          return (
            <section key={g.cliente_id || g.cliente_nombre} className="glass-card">
              <div className="flex items-center justify-between gap-3">
                <button onClick={() => g.cliente_id && navigate(`/clientes/${g.cliente_id}`)} className="min-w-0 text-left flex items-center gap-1">
                  <span className="text-white text-[15px] font-bold truncate">{g.cliente_nombre}</span>
                  {g.cliente_id && <ChevronRight size={15} className="text-white/35 flex-shrink-0" />}
                </button>
                <span className="text-red-300 text-base font-extrabold flex-shrink-0">${g.totalUsd.toFixed(2)}</span>
              </div>

              <ul className="mt-2">
                {g.deudas.map((d, idx) => {
                  const falta = saldo(d)
                  return (
                    <li key={d.id} className="py-2.5" style={idx ? { borderTop: '1px solid var(--line)' } : undefined}>
                      <div className="flex items-start gap-3">
                        <div className="flex-1 min-w-0">
                          <p className="text-white/85 text-sm truncate">{d.concepto || 'Servicio'}</p>
                          <p className="text-white/50 text-xs mt-0.5">
                            {fechaCorta(d.fecha)}
                            {Number(d.abonado) > 0 && ` · abonó ${formatoMonto(d.abonado, d.moneda)} de ${formatoMonto(d.monto, d.moneda)}`}
                          </p>
                        </div>
                        <div className="text-right flex-shrink-0">
                          <p className="text-red-300 text-sm font-bold">{formatoMonto(falta, d.moneda)}</p>
                          {cobrando !== d.id && borrando !== d.id && (
                            <div className="flex justify-end items-center gap-1 mt-1 -mr-1.5">
                              <button onClick={() => { setCobrando(d.id); setBorrando(null) }}
                                      className="rounded-full px-3 min-h-[34px] text-xs font-bold"
                                      style={{ background: 'rgba(124,192,147,0.12)', color: '#9fd3ae', border: '1px solid rgba(124,192,147,0.28)' }}>
                                Cobrar
                              </button>
                              <button onClick={() => { setBorrando(d.id); setCobrando(null) }} aria-label="Borrar deuda"
                                      className="w-9 h-9 flex items-center justify-center text-red-400/60 active:text-red-400">
                                <Trash2 size={15} />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {cobrando === d.id && (
                        <FormCobro deuda={d} tasaHoy={tasaHoy} onCobrar={(datos) => cobrar(d, datos)} onCancelar={() => setCobrando(null)} />
                      )}
                      {borrando === d.id && (
                        <div className="mt-2 rounded-[12px] p-3 space-y-2" style={{ background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.25)' }}>
                          <p className="text-white text-sm font-bold">¿Borrar esta deuda?</p>
                          <p className="text-white/55 text-xs">Úsalo solo si fue un error. Si el cliente pagó, mejor toca Cobrar para que quede el ingreso.</p>
                          <div className="flex gap-2">
                            <button onClick={() => setBorrando(null)} className="flex-1 rounded-[10px] min-h-[42px] text-sm font-bold text-white/75"
                                    style={{ background: 'rgba(255,244,222,0.05)', border: '1px solid var(--line-strong)' }}>Cancelar</button>
                            <button onClick={() => borrar(d)} className="flex-1 rounded-[10px] min-h-[42px] text-sm font-bold text-white"
                                    style={{ background: 'rgba(239,68,68,0.55)' }}>Sí, borrar</button>
                          </div>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>

              {recordar && (
                <a href={recordar} target="_blank" rel="noopener noreferrer"
                   className="mt-2 w-full flex items-center justify-center gap-2 rounded-[12px] min-h-[42px] text-[13px] font-bold text-emerald-300"
                   style={{ background: 'rgba(37,211,102,0.08)', border: '1px solid rgba(37,211,102,0.25)' }}>
                  <MessageCircle size={15} /> Recordarle por WhatsApp
                </a>
              )}
            </section>
          )
        })}

        {/* Pagadas */}
        {pagadas.length > 0 && (
          <section className="glass-card">
            <button onClick={() => setVerPagadas(v => !v)} className="w-full flex items-center justify-between">
              <span className="text-white text-[15px] font-bold">Pagadas</span>
              {verPagadas ? <ChevronUp size={16} className="text-white/45" /> : <ChevronDown size={16} className="text-white/45" />}
            </button>
            {verPagadas && (
              <ul className="mt-2">
                {pagadas.map((d, idx) => (
                  <li key={d.id} className="flex items-center gap-3 py-2.5" style={idx ? { borderTop: '1px solid var(--line)' } : undefined}>
                    <div className="flex-1 min-w-0">
                      <p className="text-white/85 text-sm truncate">{d.cliente_nombre}</p>
                      <p className="text-white/50 text-xs">{d.concepto || 'Servicio'} · del {fechaCorta(d.fecha)}, pagó el {fechaCorta(d.fecha_pago)}</p>
                    </div>
                    <span className="text-emerald-300 text-sm font-bold flex-shrink-0">{formatoMonto(d.monto, d.moneda)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </div>
  )
}
