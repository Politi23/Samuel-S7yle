-- ================================================================
-- Deudas: clientes que no pagaron (o pagaron una parte)
-- Ejecutar en: Supabase Dashboard → SQL Editor (todo de una vez)
-- ================================================================
-- Una deuda NO es un ingreso: los totales de ingresos solo cuentan lo
-- que de verdad se cobró. Cuando el cliente paga (todo o un abono), la
-- app crea el ingreso ese día y suma el abono a la deuda.

CREATE TABLE IF NOT EXISTS deudas (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID REFERENCES auth.users(id),
  cliente_id      UUID REFERENCES clientes(id) ON DELETE CASCADE,
  cliente_nombre  TEXT NOT NULL,
  fecha           DATE NOT NULL,                 -- día del servicio
  concepto        TEXT,
  monto           NUMERIC NOT NULL CHECK (monto > 0),
  moneda          TEXT NOT NULL DEFAULT 'USD',   -- 'USD' o 'Bs'
  abonado         NUMERIC NOT NULL DEFAULT 0,    -- lo que ya pagó, en la moneda de la deuda
  tasa_bcv        NUMERIC,
  notas           TEXT,
  pagada          BOOLEAN NOT NULL DEFAULT false,
  fecha_pago      DATE,                          -- día en que quedó saldada
  created_at      TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS deudas_user_pendientes ON deudas (user_id, pagada);

-- Cada barbero solo ve y modifica sus propias deudas
ALTER TABLE deudas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "user_deudas" ON deudas;
CREATE POLICY "user_deudas" ON deudas FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
