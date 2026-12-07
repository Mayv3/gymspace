-- Rewind anual ya calculado de cada alumno (una fila por alumno y año).
-- Correr una sola vez en el SQL Editor de Supabase. Es aditivo: crea una tabla nueva y no toca
-- ninguna existente. El backend la llena solo (POST /api/rewind/generar o el primer GET del año).
-- Son datos derivados: se pueden regenerar en cualquier momento a partir de asistencias, pagos, etc.

create table if not exists public.rewinds (
  anio         integer     not null,
  dni          text        not null,
  datos        jsonb       not null,
  calculado_en timestamptz not null default now(),
  primary key (anio, dni)
);

-- Solo el backend (service role) la lee y escribe: sin políticas, nadie más tiene acceso.
alter table public.rewinds enable row level security;
