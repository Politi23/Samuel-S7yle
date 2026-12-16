-- BarberShop Samuel S7tyle — SQL Setup
-- Ejecutar en: Supabase Dashboard → SQL Editor

-- 1. Tabla de clientes
CREATE TABLE IF NOT EXISTS clientes (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID REFERENCES auth.users(id),
  nombre            TEXT NOT NULL,
  apellido          TEXT NOT NULL DEFAULT '',
  telefono          TEXT,
  fecha_nacimiento  DATE,
  notas             TEXT,
  created_at        TIMESTAMPTZ DEFAULT now()
);

-- 2. Tabla de ingresos
CREATE TABLE IF NOT EXISTS ingresos (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID REFERENCES auth.users(id),
  cliente_id      UUID REFERENCES clientes(id) ON DELETE CASCADE,
  cliente_nombre  TEXT NOT NULL,
  fecha           DATE NOT NULL,
  concepto        TEXT,
  monto           NUMERIC NOT NULL,
  moneda          TEXT NOT NULL DEFAULT 'USD',
  metodo_pago     TEXT,
  tasa_bcv        NUMERIC,
  notas           TEXT,
  created_at      TIMESTAMPTZ DEFAULT now()
);

-- 3. Tabla de citas
CREATE TABLE IF NOT EXISTS citas (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID REFERENCES auth.users(id),
  cliente_id      UUID REFERENCES clientes(id) ON DELETE CASCADE,
  cliente_nombre  TEXT NOT NULL,
  fecha           DATE NOT NULL,
  hora            TEXT,
  motivo          TEXT,
  estado          TEXT DEFAULT 'pendiente',
  notas           TEXT,
  created_at      TIMESTAMPTZ DEFAULT now()
);

-- 4. Tabla de egresos
CREATE TABLE IF NOT EXISTS egresos (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID REFERENCES auth.users(id),
  fecha       DATE NOT NULL,
  categoria   TEXT NOT NULL,
  descripcion TEXT,
  monto       NUMERIC NOT NULL,
  moneda      TEXT NOT NULL DEFAULT 'USD',
  tasa_bcv    NUMERIC,
  notas       TEXT,
  created_at  TIMESTAMPTZ DEFAULT now()
);

-- 5. Habilitar Row Level Security en todas las tablas
ALTER TABLE clientes  ENABLE ROW LEVEL SECURITY;
ALTER TABLE ingresos  ENABLE ROW LEVEL SECURITY;
ALTER TABLE citas     ENABLE ROW LEVEL SECURITY;
ALTER TABLE egresos   ENABLE ROW LEVEL SECURITY;

-- 6. Políticas: cada usuario solo ve y modifica sus propios datos
CREATE POLICY "user_clientes" ON clientes FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "user_ingresos" ON ingresos FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "user_citas"    ON citas    FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "user_egresos"  ON egresos  FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- 7. Bucket para fotos de cortes
INSERT INTO storage.buckets (id, name, public)
VALUES ('fotos-cortes', 'fotos-cortes', false)
ON CONFLICT (id) DO NOTHING;

-- 8. Políticas de storage (solo usuarios autenticados)
CREATE POLICY "auth_insert_fotos" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'fotos-cortes' AND auth.role() = 'authenticated');

CREATE POLICY "auth_select_fotos" ON storage.objects
  FOR SELECT USING (bucket_id = 'fotos-cortes' AND auth.role() = 'authenticated');

CREATE POLICY "auth_delete_fotos" ON storage.objects
  FOR DELETE USING (bucket_id = 'fotos-cortes' AND auth.role() = 'authenticated');
