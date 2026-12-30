-- Realtime en vivo para grupos: que los cambios de otros miembros se vean sin recargar.

-- 1. Tablas que faltaban en la publicación de realtime.
alter publication supabase_realtime add table public.group_members;
alter publication supabase_realtime add table public.recurring_expenses;

-- 2. Sin replica identity full, los DELETE no traen group_id y el filtro
--    group_id=eq.X no los entrega: los borrados no se reflejaban en la app.
alter table public.expenses replica identity full;
alter table public.group_members replica identity full;
alter table public.payments replica identity full;
alter table public.fund_contributions replica identity full;
alter table public.recurring_expenses replica identity full;
