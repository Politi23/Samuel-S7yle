-- ================================================================
-- Cada egreso guarda su propia tasa (Bs por dólar), como los cobros
-- Ejecutar en: Supabase Dashboard → SQL Editor (todo de una vez)
-- ================================================================
-- Se puede correr más de una vez: solo llena los egresos sin tasa.
-- No cambia montos, fechas ni ningún otro dato.

-- 1. Columna nueva
ALTER TABLE egresos ADD COLUMN IF NOT EXISTS tasa_bcv NUMERIC;

-- 2. Egresos viejos en bolívares: la tasa del cobro más cercano en fecha
--    de la misma cuenta (si hay empate, el cobro anterior al egreso)
UPDATE egresos e
SET tasa_bcv = (
  SELECT i.tasa_bcv
  FROM ingresos i
  WHERE i.user_id = e.user_id AND i.tasa_bcv > 0
  ORDER BY abs(i.fecha::date - e.fecha::date), i.fecha, i.created_at
  LIMIT 1
)
WHERE e.moneda = 'Bs' AND e.tasa_bcv IS NULL;

-- 3. Avisar a la API que hay una columna nueva
NOTIFY pgrst, 'reload schema';

-- 4. Resultado
SELECT count(*)                                   AS egresos_en_bs,
       count(tasa_bcv)                            AS con_tasa,
       count(*) - count(tasa_bcv)                 AS sin_tasa
FROM egresos WHERE moneda = 'Bs';
