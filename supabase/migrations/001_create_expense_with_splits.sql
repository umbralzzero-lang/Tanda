-- Crea un gasto y sus splits en UNA sola transacción.
-- Si algún split falla, se revierte todo y no quedan gastos huérfanos.
-- security invoker: respeta las políticas RLS del usuario que llama.
create or replace function public.create_expense_with_splits(
  p_group_id uuid,
  p_title text,
  p_amount numeric,
  p_currency text,
  p_paid_by_member_id uuid,
  p_split_type text,
  p_splits jsonb  -- [{ "member_id": uuid, "amount_owed": numeric, "percentage": numeric|null }]
)
returns uuid
language plpgsql
security invoker
as $$
declare
  v_expense_id uuid;
  v_sum numeric := 0;
  s jsonb;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'El monto debe ser mayor a cero';
  end if;

  if jsonb_array_length(p_splits) = 0 then
    raise exception 'Tiene que haber al menos un participante';
  end if;

  -- Validación del servidor: la suma de los splits debe coincidir con el total.
  for s in select * from jsonb_array_elements(p_splits) loop
    v_sum := v_sum + (s->>'amount_owed')::numeric;
  end loop;

  if abs(v_sum - p_amount) > 0.01 then
    raise exception 'La suma de los montos (%) no coincide con el total (%)', v_sum, p_amount;
  end if;

  insert into public.expenses (group_id, title, amount, currency, paid_by_member_id, split_type)
  values (p_group_id, p_title, p_amount, p_currency, p_paid_by_member_id, p_split_type)
  returning id into v_expense_id;

  insert into public.expense_splits (expense_id, member_id, amount_owed, percentage)
  select v_expense_id,
         (x->>'member_id')::uuid,
         (x->>'amount_owed')::numeric,
         nullif(x->>'percentage', '')::numeric
  from jsonb_array_elements(p_splits) as x;

  return v_expense_id;
end;
$$;

-- Permite que los usuarios autenticados llamen la función.
grant execute on function public.create_expense_with_splits(uuid, text, numeric, text, uuid, text, jsonb)
  to authenticated;
