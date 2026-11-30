-- Agrupa los ítems de un mismo pago (ej. pase libre + Powerade + barrita cargados juntos).
-- Correr una sola vez en el SQL Editor de Supabase. Es aditivo: agrega una columna que puede
-- quedar vacía y NO modifica ninguna fila existente (los pagos viejos quedan con operacion_id null).
-- Hasta que se corra, POST /api/pagos/lote guarda igual, solo que sin agrupar.

alter table public.pagos add column if not exists operacion_id text;

create index if not exists pagos_operacion_id_idx on public.pagos (operacion_id)
  where operacion_id is not null;
