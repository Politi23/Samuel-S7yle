import { createContext, useContext, useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import { sincronizarHorario } from '../lib/sincronizarHorario'

const AppContext = createContext()

// Guarda un egreso con su tasa. Si todavía no existe la columna (falta correr
// SUPABASE_EGRESOS_TASA.sql), lo guarda sin ella para no perder el registro.
async function guardarEgreso(datos, consulta) {
  const res = await consulta(datos)
  if (res.error?.code !== 'PGRST204' || !('tasa_bcv' in datos)) return res
  const sinTasa = { ...datos }
  delete sinTasa.tasa_bcv
  return consulta(sinTasa)
}

export function AppProvider({ children }) {
  const [clientes,  setClientes]  = useState([])
  const [ingresos,  setIngresos]  = useState([])
  const [citas,     setCitas]     = useState([])
  const [egresos,   setEgresos]   = useState([])
  const [deudas,    setDeudas]    = useState([])
  // false mientras no exista la tabla de deudas (falta correr SUPABASE_DEUDAS.sql)
  const [deudasDisponible, setDeudasDisponible] = useState(false)
  const [loading,   setLoading]   = useState(true)
  const [error,     setError]     = useState(null)
  const [userId,    setUserId]    = useState(null)

  useEffect(() => {
    let cancelled = false

    async function cargarDatos() {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session || cancelled) {
        if (!cancelled) setLoading(false)
        return
      }
      if (!cancelled) setUserId(session.user.id)
      try {
        const [resClientes, resIngresos, resCitas, resEgresos, resDeudas] = await Promise.all([
          supabase.from('clientes').select('*').order('created_at', { ascending: false }).limit(5000),
          supabase.from('ingresos').select('*').order('created_at', { ascending: false }).limit(5000),
          supabase.from('citas').select('*').order('created_at',    { ascending: false }).limit(5000),
          supabase.from('egresos').select('*').order('created_at',  { ascending: false }).limit(5000),
          supabase.from('deudas').select('*').order('fecha',        { ascending: false }).limit(5000),
        ])

        if (cancelled) return

        if (resClientes.error) throw resClientes.error
        if (resIngresos.error) throw resIngresos.error
        if (resCitas.error)    throw resCitas.error
        if (resEgresos.error)  throw resEgresos.error

        setClientes(resClientes.data || [])
        setIngresos(resIngresos.data || [])
        setCitas(resCitas.data       || [])
        setEgresos(resEgresos.data   || [])
        // Las deudas son opcionales: si la tabla no existe todavía, la app sigue igual
        setDeudas(resDeudas.error ? [] : (resDeudas.data || []))
        setDeudasDisponible(!resDeudas.error)
      } catch (err) {
        if (!cancelled) {
          console.error('[Supabase] Error al cargar datos:', err.message)
          setError(err.message)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    cargarDatos()

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN') {
        setLoading(true)
        setError(null)
        cargarDatos()
      } else if (event === 'SIGNED_OUT') {
        setUserId(null)
        setClientes([])
        setIngresos([])
        setCitas([])
        setEgresos([])
        setDeudas([])
        setLoading(false)
      }
    })

    return () => {
      cancelled = true
      subscription.unsubscribe()
    }
  }, [])

  // Cada cambio en las citas (al cargar, crear, editar, borrar o cambiar estado)
  // ocupa o libera los cupos del horario público automáticamente
  useEffect(() => {
    if (!userId || loading) return
    sincronizarHorario(userId, citas)
  }, [citas, userId, loading])

  // ── Clientes ───────────────────────────────────────────────
  const agregarCliente = async (datos) => {
    const { data, error } = await supabase.from('clientes').insert({ ...datos, user_id: userId }).select().single()
    if (error) throw error
    setClientes(prev => [data, ...prev])
    return data
  }

  const actualizarCliente = async (id, datos) => {
    const { data, error } = await supabase.from('clientes').update(datos).eq('id', id).select().single()
    if (error) throw error
    setClientes(prev => prev.map(c => c.id === id ? data : c))
  }

  const eliminarCliente = async (id) => {
    const { error } = await supabase.from('clientes').delete().eq('id', id)
    if (error) throw error
    setClientes(prev => prev.filter(c => c.id !== id))
    setIngresos(prev => prev.filter(i => i.cliente_id !== id))
    setCitas(prev    => prev.filter(c => c.cliente_id !== id))
  }

  // ── Ingresos ───────────────────────────────────────────────
  const agregarIngreso = async (datos) => {
    const { data, error } = await supabase.from('ingresos').insert({ ...datos, user_id: userId }).select().single()
    if (error) throw error
    setIngresos(prev => [data, ...prev])
    return data
  }

  const actualizarIngreso = async (id, datos) => {
    const { data, error } = await supabase.from('ingresos').update(datos).eq('id', id).select().single()
    if (error) throw error
    setIngresos(prev => prev.map(i => i.id === id ? data : i))
  }

  const eliminarIngreso = async (id) => {
    const { error } = await supabase.from('ingresos').delete().eq('id', id)
    if (error) throw error
    setIngresos(prev => prev.filter(i => i.id !== id))
  }

  // ── Deudas ─────────────────────────────────────────────────
  const agregarDeuda = async (datos) => {
    const { data, error } = await supabase.from('deudas').insert({ ...datos, user_id: userId }).select().single()
    if (error) throw error
    setDeudas(prev => [data, ...prev])
    return data
  }

  const actualizarDeuda = async (id, datos) => {
    const { data, error } = await supabase.from('deudas').update(datos).eq('id', id).select().single()
    if (error) throw error
    setDeudas(prev => prev.map(d => d.id === id ? data : d))
    return data
  }

  const eliminarDeuda = async (id) => {
    const { error } = await supabase.from('deudas').delete().eq('id', id)
    if (error) throw error
    setDeudas(prev => prev.filter(d => d.id !== id))
  }

  /* Cobrar una deuda (todo o un abono): crea el ingreso ese día y suma el abono.
     `abono` va en la moneda de la deuda; `pago` es lo que entró (monto, moneda, método, tasa). */
  const pagarDeuda = async (deuda, { abono, pago, fecha }) => {
    await agregarIngreso({
      cliente_id: deuda.cliente_id, cliente_nombre: deuda.cliente_nombre,
      fecha, concepto: `Pago de deuda · ${deuda.concepto || 'Servicio'}`,
      monto: pago.monto, moneda: pago.moneda, metodo_pago: pago.metodo_pago,
      tasa_bcv: pago.tasa_bcv || null,
      notas: `Deuda del ${deuda.fecha.split('-').reverse().join('/')}`,
    })
    const abonado = Math.round((Number(deuda.abonado || 0) + Number(abono)) * 100) / 100
    const saldada = abonado >= Number(deuda.monto) - 0.009
    return actualizarDeuda(deuda.id, { abonado: Math.min(abonado, Number(deuda.monto)), pagada: saldada, fecha_pago: saldada ? fecha : null })
  }

  // ── Citas ──────────────────────────────────────────────────
  const agregarCita = async (datos) => {
    const { data, error } = await supabase.from('citas').insert({ ...datos, user_id: userId }).select().single()
    if (error) throw error
    setCitas(prev => [data, ...prev])
    return data
  }

  const actualizarCita = async (id, datos) => {
    const { data, error } = await supabase.from('citas').update(datos).eq('id', id).select().single()
    if (error) throw error
    setCitas(prev => prev.map(c => c.id === id ? data : c))
  }

  const eliminarCita = async (id) => {
    const { error } = await supabase.from('citas').delete().eq('id', id)
    if (error) throw error
    setCitas(prev => prev.filter(c => c.id !== id))
  }

  // ── Egresos ────────────────────────────────────────────────
  const agregarEgreso = async (datos) => {
    const { data, error } = await guardarEgreso(datos, d => supabase.from('egresos').insert({ ...d, user_id: userId }).select().single())
    if (error) throw error
    setEgresos(prev => [data, ...prev])
    return data
  }

  const actualizarEgreso = async (id, datos) => {
    const { data, error } = await guardarEgreso(datos, d => supabase.from('egresos').update(d).eq('id', id).select().single())
    if (error) throw error
    setEgresos(prev => prev.map(e => e.id === id ? data : e))
  }

  const eliminarEgreso = async (id) => {
    const { error } = await supabase.from('egresos').delete().eq('id', id)
    if (error) throw error
    setEgresos(prev => prev.filter(e => e.id !== id))
  }

  return (
    <AppContext.Provider value={{
      clientes, ingresos, citas, egresos, deudas, deudasDisponible,
      loading, error,
      agregarDeuda, actualizarDeuda, eliminarDeuda, pagarDeuda,
      agregarCliente, actualizarCliente, eliminarCliente,
      agregarIngreso, actualizarIngreso, eliminarIngreso,
      agregarCita, actualizarCita, eliminarCita,
      agregarEgreso, actualizarEgreso, eliminarEgreso,
    }}>
      {children}
    </AppContext.Provider>
  )
}

export const useApp = () => useContext(AppContext)
