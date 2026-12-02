import { useState, useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { supabase } from '../lib/supabase'
import { useToast } from '../context/ToastContext'
import { Edit2, Trash2, Plus, Phone, Calendar, Clock, Copy, Check, MessageCircle, CalendarPlus, Camera, X, Gift, Star } from 'lucide-react'
import PageHeader from '../components/PageHeader'
import { pendientes, saldo, formatoMonto } from '../lib/deudas'
import { etiquetaParentesco, parentescoCorto } from '../lib/parentesco'
import { hoyVE } from '../lib/fecha'

function formatFecha(isoStr) {
  if (!isoStr) return ''
  const [y, m, d] = isoStr.split('-')
  return `${d}/${m}/${y}`
}

function formatHora(hora) {
  if (!hora) return ''
  const [h, m] = hora.split(':')
  const hNum = parseInt(h)
  return `${hNum % 12 || 12}:${m} ${hNum >= 12 ? 'PM' : 'AM'}`
}

const ESTADO_CFG = {
  pendiente:  { label: 'Pendiente',  bg: 'rgba(255,255,255,0.12)', color: 'rgba(255,255,255,0.55)' },
  atendida:   { label: 'Atendida',   bg: 'rgba(124,192,147,0.18)',  color: '#9fd3ae' },
  cancelada:  { label: 'Cancelada',  bg: 'rgba(239,68,68,0.18)',   color: '#fca5a5' },
  no_asistio: { label: 'No asistió', bg: 'rgba(251,146,60,0.18)',  color: '#fdba74' },
}

export default function DetalleCliente() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { clientes, ingresos, citas, deudas, eliminarCliente, eliminarIngreso } = useApp()
  const [confirmar, setConfirmar] = useState(false)
  const [confirmarIngreso, setConfirmarIngreso] = useState(null)
  const [eliminando, setEliminando] = useState(false)
  const [tabActivo, setTabActivo] = useState('pagos')
  const [copiado, setCopiado] = useState(false)
  const [fotos, setFotos] = useState([])
  const [cargandoFotos, setCargandoFotos] = useState(false)
  const [fotoGrande, setFotoGrande] = useState(null)
  const toast = useToast()

  useEffect(() => {
    const cargarFotos = async () => {
      setCargandoFotos(true)
      const { data, error } = await supabase.storage
        .from('fotos-cortes')
        .list(id, { sortBy: { column: 'created_at', order: 'desc' } })
      if (error || !data) { setCargandoFotos(false); return }
      const con = await Promise.all(
        data.filter(f => f.name !== '.emptyFolderPlaceholder').map(async (file) => {
          const { data: sd } = await supabase.storage
            .from('fotos-cortes')
            .createSignedUrl(`${id}/${file.name}`, 3600)
          return { id: file.name, url: sd?.signedUrl || '', fecha: (file.created_at || '').slice(0, 10) }
        })
      )
      setFotos(con.filter(f => f.url))
      setCargandoFotos(false)
    }
    cargarFotos()
  }, [id])

  const formatTel = (tel) => {
    if (!tel) return ''
    const d = tel.replace(/\D/g, '')
    return d.startsWith('0') && d.length === 11 ? `+58 ${d.slice(1, 4)}-${d.slice(4)}` : tel
  }

  const agregarFoto = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    e.target.value = ''
    const ext = file.name.split('.').pop() || 'jpg'
    const nombre = `${Date.now()}.${ext}`
    const path = `${id}/${nombre}`
    const { error } = await supabase.storage.from('fotos-cortes').upload(path, file)
    if (error) { toast('Error al subir foto', 'error'); return }
    const { data: sd } = await supabase.storage.from('fotos-cortes').createSignedUrl(path, 3600)
    if (sd?.signedUrl) {
      setFotos(prev => [{ id: nombre, url: sd.signedUrl, fecha: hoyVE() }, ...prev])
    }
  }

  const eliminarFoto = async (fotoId) => {
    await supabase.storage.from('fotos-cortes').remove([`${id}/${fotoId}`])
    setFotos(prev => prev.filter(f => f.id !== fotoId))
  }

  const copiarTelefono = () => {
    if (!cliente?.telefono) return
    navigator.clipboard.writeText(cliente.telefono)
    setCopiado(true)
    setTimeout(() => setCopiado(false), 2000)
  }

  const cliente = clientes.find(c => c.id === id)

  if (!cliente) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="glass-card text-center py-10">
          <p className="text-white/60 mb-4">Cliente no encontrado</p>
          <div className="flex justify-center">
            <button onClick={() => navigate('/clientes')} className="glass-btn-primary" style={{width:'auto', padding:'10px 24px'}}>
              Volver
            </button>
          </div>
        </div>
      </div>
    )
  }

  const historial = ingresos
    .filter(i => i.cliente_id === id)
    .sort((a, b) => new Date(b.fecha) - new Date(a.fecha))

  const citasCliente = citas
    .filter(c => c.cliente_id === id)
    .sort((a, b) => new Date(b.fecha) - new Date(a.fecha) || (b.hora||'').localeCompare(a.hora||''))

  const hoyStr = hoyVE()

  const totalVisitas = historial.length
  const esCumpleHoy = cliente.fecha_nacimiento && cliente.fecha_nacimiento.slice(5) === hoyStr.slice(5)
  const edad = cliente.fecha_nacimiento ? (() => {
    const [ay, am, ad] = cliente.fecha_nacimiento.split('-').map(Number)
    const [hy, hm, hd] = hoyStr.split('-').map(Number)
    let e = hy - ay
    if (hm < am || (hm === am && hd < ad)) e--
    return e
  })() : null
  const fecNacLabel = cliente.fecha_nacimiento ? (() => {
    const [, m, d] = cliente.fecha_nacimiento.split('-')
    return `${d}/${m}`
  })() : null
  const proximaCita = citas
    .filter(c => c.cliente_id === id && c.fecha >= hoyStr && (c.estado === 'pendiente' || !c.estado))
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.hora||'').localeCompare(b.hora||''))[0] || null

  const debeCliente = pendientes(deudas).filter(d => d.cliente_id === cliente.id)
  const digitos = (t) => (t || '').replace(/\D/g, '').replace(/^58(?=4)/, '0')
  const familia = cliente.telefono
    ? clientes.filter(c => c.id !== cliente.id && digitos(c.telefono) === digitos(cliente.telefono))
    : []
  // El titular del número es el primero que se registró sin parentesco. Los demás sin
  // parentesco (registros de antes de que existiera) quedan "sin definir".
  const dueno = [cliente, ...familia]
    .filter(c => !c.parentesco)
    .sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''))[0] || null
  const sinDefinir = (c) => !c.parentesco && dueno && c.id !== dueno.id
  const papelEnFamilia = (c) => {
    const corto = parentescoCorto(c)
    if (corto) return corto.charAt(0).toUpperCase() + corto.slice(1)
    return sinDefinir(c) ? 'Sin definir' : 'Titular'
  }

  const totalUSD = historial.filter(i => i.moneda === 'USD').reduce((a, i) => a + Number(i.monto), 0)
  const totalBs  = historial.filter(i => i.moneda === 'Bs').reduce((a, i) => a + Number(i.monto), 0)

  return (
    <div className="min-h-screen">
      <PageHeader
        title={`${cliente.nombre} ${cliente.apellido}`}
        back
        action={
          <div className="flex gap-2 justify-end">
            <button onClick={() => navigate(`/clientes/${id}/editar`)} className="glass-btn-icon w-10 h-10 flex items-center justify-center">
              <Edit2 size={17} className="text-white" />
            </button>
            <button onClick={() => setConfirmar(true)} className="glass-btn-icon danger w-10 h-10 flex items-center justify-center">
              <Trash2 size={17} className="text-red-300" />
            </button>
          </div>
        }
      />

      <div className="px-4 pt-4 pb-6 space-y-4">

        {/* Perfil */}
        <div className="glass-card flex flex-col items-center gap-3 py-6">
          <div className="w-20 h-20 rounded-full flex items-center justify-center"
               style={{background:'rgba(201,162,74,0.20)', border:'1px solid rgba(201,162,74,0.40)', boxShadow:'inset 0 1px 0 rgba(255,255,255,0.30)'}}>
            <span className="text-amber-300 text-2xl font-bold">
              {(cliente.nombre||' ')[0].toUpperCase()}{(cliente.apellido||' ')[0].toUpperCase()}
            </span>
          </div>
          <div className="text-center">
            <h2 className="text-white text-lg font-bold">{cliente.nombre} {cliente.apellido}</h2>
            {sinDefinir(cliente) && (
              <div className="mt-3 rounded-[12px] px-3 py-2.5 text-left"
                   style={{ background: 'rgba(201,162,74,0.10)', border: '1px solid rgba(201,162,74,0.30)' }}>
                <p className="text-white/80 text-xs leading-relaxed">
                  Este número ya es de <span className="text-white font-semibold">{dueno.nombre} {dueno.apellido}</span>.
                  ¿{cliente.nombre} es su hijo, hija o familiar?
                </p>
                <button onClick={() => navigate(`/clientes/${id}/editar`)}
                        className="mt-1 text-amber-300 text-xs font-bold underline underline-offset-2 min-h-[32px]">
                  Indicarlo
                </button>
              </div>
            )}
            {etiquetaParentesco(cliente) && (
              <p className="text-amber-300 text-sm font-semibold mt-0.5">{etiquetaParentesco(cliente)}</p>
            )}

            {esCumpleHoy && (
              <div className="inline-flex items-center gap-1.5 mt-2 px-3 py-1 rounded-2xl"
                   style={{background:'rgba(201,162,74,0.16)', border:'1px solid rgba(201,162,74,0.40)'}}>
                <Gift size={12} className="text-amber-300" />
                <span className="text-amber-200 text-xs font-semibold">Cumpleaños hoy · Servicio gratis</span>
              </div>
            )}
            {cliente.telefono && (
              <div className="flex items-center justify-center gap-3 mt-2">
                <a href={`https://wa.me/${cliente.telefono.replace(/\D/g, '').replace(/^0/, '58')}`}
                   target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5">
                  <MessageCircle size={14} className="text-emerald-400" />
                  <span className="text-emerald-400 text-sm font-medium">WhatsApp</span>
                </a>
                <span className="text-white/20 text-xs">·</span>
                <a href={`tel:+58${cliente.telefono.replace(/\D/g, '').slice(1)}`} className="flex items-center gap-1.5">
                  <Phone size={13} className="text-amber-300" />
                  <span className="text-amber-300 text-sm font-medium">{formatTel(cliente.telefono)}</span>
                </a>
                <button onClick={copiarTelefono} className="text-white/30 active:text-white/70 transition-colors">
                  {copiado ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                </button>
              </div>
            )}
            <div className="flex items-center justify-center gap-4 mt-3">
              {fecNacLabel && (
                <div className="flex items-center gap-1.5">
                  <Gift size={12} className="text-amber-300" />
                  <span className="text-white/50 text-xs">{fecNacLabel}{edad !== null ? ` · ${edad} años` : ''}</span>
                </div>
              )}
              <div className="flex items-center gap-1.5">
                <Star size={12} className="text-amber-300" />
                <span className="text-white/50 text-xs">{totalVisitas} {totalVisitas === 1 ? 'visita' : 'visitas'}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Lo que debe */}
        {debeCliente.length > 0 && (
          <section className="glass-card" style={{ borderColor: 'rgba(248,113,113,0.30)' }}>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-white text-[15px] font-bold">Debe</p>
                <p className="text-white/55 text-xs truncate">
                  {debeCliente.map(d => `${formatoMonto(saldo(d), d.moneda)} del ${d.fecha.split('-').reverse().slice(0, 2).join('/')}`).join(' · ')}
                </p>
              </div>
              <button onClick={() => navigate(`/deudas?cliente=${id}`)}
                      className="rounded-full px-4 min-h-[38px] text-sm font-bold flex-shrink-0"
                      style={{ background: 'rgba(124,192,147,0.12)', color: '#9fd3ae', border: '1px solid rgba(124,192,147,0.28)' }}>
                Cobrar
              </button>
            </div>
          </section>
        )}

        {/* Familia: otros clientes con el mismo número */}
        {familia.length > 0 && (
          <section className="glass-card">
            <h3 className="text-white text-[15px] font-bold">Familia</h3>
            <p className="text-white/50 text-xs mt-0.5">Comparten el número {formatTel(cliente.telefono)}</p>
            <ul className="mt-2">
              {familia.map((f, idx) => (
                <li key={f.id} style={idx ? { borderTop: '1px solid var(--line)' } : undefined}>
                  <button onClick={() => navigate(`/clientes/${f.id}`)} className="w-full flex items-center gap-3 py-2.5 text-left active:opacity-70">
                    <span className="flex-1 min-w-0 text-white text-sm font-semibold truncate">{f.nombre} {f.apellido}</span>
                    <span className={`${sinDefinir(f) ? 'text-white/45' : 'text-amber-300/90'} text-xs font-semibold flex-shrink-0`}>
                      {papelEnFamilia(f)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Próxima cita */}
        {proximaCita ? (
          <div className="glass-card flex items-center gap-3"
               style={{background:'rgba(201,162,74,0.12)', border:'1px solid rgba(201,162,74,0.30)'}}>
            <div className="w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0"
                 style={{background:'rgba(201,162,74,0.20)', border:'1px solid rgba(201,162,74,0.35)'}}>
              <Calendar size={19} className="text-amber-300" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-amber-200 text-xs font-semibold mb-0.5">Próxima cita</p>
              <p className="text-white font-semibold truncate">{proximaCita.motivo}</p>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-white/55 text-xs">{formatFecha(proximaCita.fecha)}</span>
                {proximaCita.hora && (
                  <span className="flex items-center gap-0.5 text-white/55 text-xs">
                    <Clock size={10} /> {formatHora(proximaCita.hora)}
                  </span>
                )}
              </div>
            </div>
            <button onClick={() => navigate(`/citas/${proximaCita.id}/editar`)}
                    className="text-white/35 active:text-white/70 flex-shrink-0">
              <Edit2 size={14} />
            </button>
          </div>
        ) : (
          <button onClick={() => navigate(`/citas/nueva?cliente=${id}`)}
                  className="glass-card flex items-center gap-3 w-full text-left"
                  style={{border:'1px dashed rgba(201,162,74,0.30)'}}>
            <div className="w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0"
                 style={{background:'rgba(201,162,74,0.10)'}}>
              <CalendarPlus size={19} className="text-amber-400/60" />
            </div>
            <div>
              <p className="text-white/40 text-sm font-semibold">Sin próxima cita</p>
              <p className="text-amber-400/60 text-xs">Toca para agendar</p>
            </div>
          </button>
        )}

        {/* Totales */}
        <section className="glass-card grid grid-cols-2" style={{ padding: 0 }} aria-label="Total pagado">
          <div className="px-4 py-3.5">
            <p className="text-white/55 text-[12px] font-semibold">Pagado en USD</p>
            <p className="text-emerald-300 text-xl font-extrabold mt-0.5">${totalUSD.toFixed(2)}</p>
          </div>
          <div className="px-4 py-3.5" style={{ borderLeft: '1px solid var(--line)' }}>
            <p className="text-white/55 text-[12px] font-semibold">Pagado en Bs.</p>
            <p className="text-sky-300 text-xl font-extrabold mt-0.5">{totalBs.toFixed(2)}</p>
          </div>
        </section>

        {/* Tabs */}
        <div className="flex rounded-[12px] p-1" role="tablist" aria-label="Historial del cliente"
             style={{ background: 'rgba(255,244,222,0.04)', border: '1px solid var(--line)' }}>
          {[
            { key: 'pagos', label: `Pagos (${historial.length})` },
            { key: 'citas', label: `Citas (${citasCliente.length})` },
            { key: 'fotos', label: `Fotos (${fotos.length})` },
          ].map(t => (
            <button key={t.key} role="tab" aria-selected={tabActivo === t.key} onClick={() => setTabActivo(t.key)}
                    className="flex-1 py-2 rounded-[9px] text-sm font-bold transition-colors duration-150"
                    style={{
                      background: tabActivo === t.key ? 'rgba(201,162,74,0.20)' : 'transparent',
                      color: tabActivo === t.key ? '#e2c98a' : 'rgba(247,242,232,0.55)',
                    }}>
              {t.label}
            </button>
          ))}
        </div>

        {tabActivo === 'pagos' && (
          <div className="glass-card space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-white font-semibold text-sm">Historial de pagos</span>
              <button onClick={() => navigate(`/ingresos/nuevo?cliente=${id}`)} className="glass-btn-icon" style={{padding:'6px'}}>
                <Plus size={15} className="text-white" />
              </button>
            </div>
            {historial.length === 0 ? (
              <p className="text-white/50 text-sm py-3">Todavía no tiene pagos. Toca + para registrar uno.</p>
            ) : (
              <ul>
                {historial.map((i, idx) => (
                  <li key={i.id} className="flex items-start gap-3 py-3" style={idx ? { borderTop: '1px solid var(--line)' } : undefined}>
                    <div className="flex-1 min-w-0">
                      <p className="text-white text-sm font-semibold truncate">{i.concepto}</p>
                      <p className="text-white/50 text-xs mt-0.5">{formatFecha(i.fecha)}{i.metodo_pago ? ` · ${i.metodo_pago}` : ''}</p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className={`text-sm font-bold ${i.moneda === 'USD' ? 'text-emerald-300' : 'text-sky-300'}`}>
                        {i.moneda === 'USD' ? '$' : 'Bs. '}{Number(i.monto).toFixed(2)}
                      </p>
                      {confirmarIngreso?.id === i.id ? (
                        <div className="flex gap-1 items-center justify-end mt-1">
                          <span className="text-white/60 text-xs mr-1">¿Eliminar?</span>
                          <button onClick={() => setConfirmarIngreso(null)} className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white/75" style={{background:'rgba(255,244,222,0.08)'}}>No</button>
                          <button disabled={eliminando} onClick={async () => {
                            setEliminando(true)
                            try { await eliminarIngreso(i.id) } catch { toast('No se pudo eliminar el pago', 'error') }
                            setEliminando(false)
                            setConfirmarIngreso(null)
                          }} className="px-2.5 py-1.5 rounded-lg text-xs text-white font-bold" style={{background:'rgba(239,68,68,0.55)'}}>
                            {eliminando ? '…' : 'Sí'}
                          </button>
                        </div>
                      ) : (
                        <div className="flex justify-end -mr-1.5">
                          <button onClick={() => navigate(`/ingresos/${i.id}/editar`)} aria-label="Editar pago"
                                  className="w-9 h-9 flex items-center justify-center text-white/50 active:text-white/80">
                            <Edit2 size={15} />
                          </button>
                          <button onClick={() => setConfirmarIngreso(i)} aria-label="Eliminar pago"
                                  className="w-9 h-9 flex items-center justify-center text-red-400/65 active:text-red-400">
                            <Trash2 size={15} />
                          </button>
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {tabActivo === 'citas' && (
          <div className="glass-card space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-white font-semibold text-sm">Historial de citas</span>
              <button onClick={() => navigate(`/citas/nueva?cliente=${id}`)} className="glass-btn-icon" style={{padding:'6px'}}>
                <Plus size={15} className="text-white" />
              </button>
            </div>
            {citasCliente.length === 0 ? (
              <p className="text-white/50 text-sm py-3">Todavía no tiene citas. Toca + para agendar una.</p>
            ) : (
              <ul>
                {citasCliente.map((c, idx) => {
                  const cfg = ESTADO_CFG[c.estado || 'pendiente'] || ESTADO_CFG.pendiente
                  return (
                    <li key={c.id} className="flex items-center gap-3 py-3" style={idx ? { borderTop: '1px solid var(--line)' } : undefined}>
                      <div className="flex-1 min-w-0">
                        <p className="text-white text-sm font-semibold truncate">{c.motivo}</p>
                        <div className="flex items-center gap-2 mt-0.5">
                          <p className="text-white/40 text-xs">{formatFecha(c.fecha)}</p>
                          {c.hora && (
                            <span className="flex items-center gap-0.5 text-white/35 text-xs">
                              <Clock size={10} /> {formatHora(c.hora)}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="text-xs font-bold px-2.5 py-1 rounded-full flex-shrink-0"
                            style={{background: cfg.bg, color: cfg.color}}>
                        {cfg.label}
                      </span>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        )}
        {tabActivo === 'fotos' && (
          <div className="glass-card space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-white font-semibold text-sm">Fotos de cortes</span>
              <label className="glass-btn-icon cursor-pointer" style={{padding:'6px'}}>
                <Camera size={15} className="text-white" />
                <input type="file" accept="image/*" capture="environment" className="hidden" onChange={agregarFoto} />
              </label>
            </div>
            {cargandoFotos ? (
              <p className="text-white/30 text-sm text-center py-6">Cargando fotos…</p>
            ) : fotos.length === 0 ? (
              <label className="flex flex-col items-center justify-center py-10 rounded-2xl cursor-pointer"
                     style={{border:'1px dashed rgba(255,255,255,0.15)', background:'rgba(255,255,255,0.03)'}}>
                <Camera size={28} className="text-white/25 mb-2" />
                <p className="text-white/35 text-sm">Toca para agregar foto</p>
                <input type="file" accept="image/*" className="hidden" onChange={agregarFoto} />
              </label>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {fotos.map(f => (
                  <div key={f.id} className="relative rounded-2xl overflow-hidden aspect-square">
                    <img src={f.url} alt="" className="w-full h-full object-cover"
                         onClick={() => setFotoGrande(f)} />
                    <button onClick={() => eliminarFoto(f.id)}
                            className="absolute top-1 right-1 w-6 h-6 rounded-full flex items-center justify-center"
                            style={{background:'rgba(0,0,0,0.65)'}}>
                      <X size={11} className="text-white" />
                    </button>
                    <span className="absolute bottom-1 left-1 text-[9px] text-white/60 px-1.5 py-0.5 rounded-lg"
                          style={{background:'rgba(0,0,0,0.50)'}}>{formatFecha(f.fecha)}</span>
                  </div>
                ))}
                <label className="rounded-2xl aspect-square flex items-center justify-center cursor-pointer"
                       style={{border:'1px dashed rgba(255,255,255,0.15)', background:'rgba(255,255,255,0.03)'}}>
                  <Camera size={20} className="text-white/25" />
                  <input type="file" accept="image/*" capture="environment" className="hidden" onChange={agregarFoto} />
                </label>
              </div>
            )}
          </div>
        )}

      </div>

      {/* Foto grande */}
      {fotoGrande && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4"
             style={{background:'rgba(0,0,0,0.85)'}}
             onClick={() => setFotoGrande(null)}>
          <img src={fotoGrande.url} alt="" className="max-w-full max-h-full rounded-2xl object-contain" />
          <button className="absolute top-5 right-5 w-10 h-10 rounded-full flex items-center justify-center"
                  style={{background:'rgba(255,255,255,0.15)'}}>
            <X size={18} className="text-white" />
          </button>
        </div>
      )}

      {/* Modal eliminar cliente */}
      {confirmar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-6" style={{background:'rgba(0,0,0,0.65)'}}>
          <div className="glass-strong w-full max-w-sm rounded-3xl p-6 space-y-4">
            <h3 className="text-white font-bold text-lg text-center">¿Eliminar cliente?</h3>
            <p className="text-white/60 text-sm text-center">
              Se eliminará a <strong className="text-white">{cliente.nombre} {cliente.apellido}</strong> y todo su historial. Esta acción no se puede deshacer.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button onClick={() => setConfirmar(false)} className="py-3 rounded-2xl text-white/80 font-semibold text-sm"
                      style={{background:'rgba(255,255,255,0.10)', border:'1px solid rgba(255,255,255,0.18)'}}>
                Cancelar
              </button>
              <button
                disabled={eliminando}
                onClick={async () => {
                  setEliminando(true)
                  try {
                    await eliminarCliente(id)
                    navigate('/clientes', { replace: true })
                  } catch {
                    setEliminando(false)
                    toast('No se pudo eliminar el cliente. Revisa la conexión.', 'error')
                  }
                }}
                className="py-3 rounded-2xl text-white font-semibold text-sm transition-opacity"
                style={{background:'rgba(239,68,68,0.55)', border:'1px solid rgba(239,68,68,0.50)', opacity: eliminando ? 0.6 : 1}}>
                {eliminando ? 'Eliminando…' : 'Eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
