-- Endurecimiento de funciones (avisos del advisor de seguridad de Supabase).

-- search_path fijo en la función de gastos.
alter function public.create_expense_with_splits(uuid, text, numeric, text, uuid, text, jsonb)
  set search_path = public;

-- Las funciones SECURITY DEFINER no deben ser ejecutables por anon ni por PUBLIC.
-- is_group_member sigue disponible para usuarios logueados (la usan las políticas).
revoke execute on function public.is_group_member(uuid) from public, anon;
grant execute on function public.is_group_member(uuid) to authenticated;

revoke execute on function public.join_group_by_code(text, text) from public, anon;
grant execute on function public.join_group_by_code(text, text) to authenticated;
