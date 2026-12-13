-- Guarda quién cargó cada gasto (distinto de quién lo pagó).
-- Los gastos anteriores quedan con created_by_member_id null.

alter table public.expenses
  add column if not exists created_by_member_id uuid
  references public.group_members(id) on delete set null;

create or replace function public.create_expense_with_splits(
  p_group_id uuid,
  p_title text,
  p_amount numeric,
  p_currency text,
  p_paid_by_member_id uuid,
  p_split_type text,
  p_splits jsonb,
  p_paid_from_fund boolean default false,
  p_category text default 'general'
)
returns uuid
language plpgsql
set search_path = public
as $$
declare
  v_expense_id uuid;
  v_creator uuid;
  v_sum numeric := 0;
  s jsonb;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'El monto debe ser mayor a cero';
  end if;

  if jsonb_array_length(p_splits) = 0 then
    raise exception 'Tiene que haber al menos un participante';
  end if;

  if p_paid_from_fund then
    if p_paid_by_member_id is not null then
      raise exception 'Un gasto pagado desde el fondo no tiene pagador individual';
    end if;
    if not exists (
      select 1 from public.fund_contributions
      where group_id = p_group_id and currency = p_currency
    ) then
      raise exception 'No hay aportes al fondo en %', p_currency;
    end if;
  end if;

  for s in select * from jsonb_array_elements(p_splits) loop
    v_sum := v_sum + (s->>'amount_owed')::numeric;
  end loop;

  if abs(v_sum - p_amount) > 0.01 then
    raise exception 'La suma de los montos (%) no coincide con el total (%)', v_sum, p_amount;
  end if;

  -- Quien está logueado es quien carga el gasto (puede no ser quien lo pagó).
  select gm.id into v_creator
  from public.group_members gm
  where gm.group_id = p_group_id and gm.user_id = auth.uid()
  limit 1;

  insert into public.expenses
    (group_id, title, amount, currency, paid_by_member_id, split_type, paid_from_fund, category, created_by_member_id)
  values
    (p_group_id, p_title, p_amount, p_currency, p_paid_by_member_id, p_split_type, p_paid_from_fund,
     coalesce(nullif(p_category, ''), 'general'), v_creator)
  returning id into v_expense_id;

  insert into public.expense_splits (expense_id, member_id, amount_owed, percentage, shares)
  select v_expense_id,
         (x->>'member_id')::uuid,
         (x->>'amount_owed')::numeric,
         nullif(x->>'percentage', '')::numeric,
         nullif(x->>'shares', '')::numeric
  from jsonb_array_elements(p_splits) as x;

  return v_expense_id;
end;
$$;
