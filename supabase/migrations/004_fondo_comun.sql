-- Fondo común: aportes de los miembros y gastos pagados desde el fondo.

create table public.fund_contributions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  member_id uuid not null references public.group_members(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  currency text not null default 'UYU' check (currency in ('UYU', 'USD', 'ARS', 'EUR')),
  contributed_at timestamptz not null default timezone('utc'::text, now()),
  created_at timestamptz not null default timezone('utc'::text, now())
);

create index fund_contributions_group_idx on public.fund_contributions(group_id);

alter table public.fund_contributions enable row level security;

create policy "fund_contributions_all" on public.fund_contributions for all
  using (public.is_group_member(group_id))
  with check (public.is_group_member(group_id));

-- Un gasto puede pagarse desde el fondo (sin pagador individual).
alter table public.expenses add column paid_from_fund boolean not null default false;
alter table public.expenses alter column paid_by_member_id drop not null;
alter table public.expenses add constraint expenses_payer_check
  check (paid_from_fund or paid_by_member_id is not null);

-- Nueva versión de la función de alta de gastos (agrega p_paid_from_fund).
drop function if exists public.create_expense_with_splits(uuid, text, numeric, text, uuid, text, jsonb);

create or replace function public.create_expense_with_splits(
  p_group_id uuid,
  p_title text,
  p_amount numeric,
  p_currency text,
  p_paid_by_member_id uuid,
  p_split_type text,
  p_splits jsonb,
  p_paid_from_fund boolean default false
)
returns uuid
language plpgsql
security invoker
set search_path = public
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

  insert into public.expenses
    (group_id, title, amount, currency, paid_by_member_id, split_type, paid_from_fund)
  values
    (p_group_id, p_title, p_amount, p_currency, p_paid_by_member_id, p_split_type, p_paid_from_fund)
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

grant execute on function public.create_expense_with_splits(uuid, text, numeric, text, uuid, text, jsonb, boolean)
  to authenticated;

-- Aplicada en producción junto con 004: agrega la tabla a realtime.
alter publication supabase_realtime add table public.fund_contributions;

-- Permisos para el rol de la app (la tabla nueva no los hereda por defecto).
grant select, insert, update, delete on public.fund_contributions to authenticated;
