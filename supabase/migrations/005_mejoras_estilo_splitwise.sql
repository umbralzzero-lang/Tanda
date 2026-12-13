-- 005: mejoras estilo Splitwise.
-- Partes por cantidad (shares), pagos registrados, comentarios por gasto,
-- historial de actividad del grupo y gastos recurrentes.
-- La columna expenses.category ya existe (default 'general'); se reutiliza.

-- 1. Partes por cantidad: amplía los tipos de división permitidos.
alter table public.expenses drop constraint if exists expenses_split_type_check;
alter table public.expenses add constraint expenses_split_type_check
  check (split_type in ('equal', 'exact', 'percentage', 'shares'));

alter table public.expense_splits add column if not exists shares numeric(10,2);

-- 2. Pagos registrados (saldar deudas).
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  from_member_id uuid not null references public.group_members(id) on delete cascade,
  to_member_id uuid not null references public.group_members(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  currency text not null check (currency in ('UYU', 'USD', 'ARS', 'EUR')),
  note text check (note is null or length(note) <= 200),
  paid_at date not null default current_date,
  created_at timestamptz not null default timezone('utc'::text, now()),
  constraint payments_distinct_members check (from_member_id <> to_member_id)
);

create index payments_group_idx on public.payments(group_id);

alter table public.payments enable row level security;

create policy "payments_all" on public.payments for all
  using (public.is_group_member(group_id))
  with check (public.is_group_member(group_id));

grant select, insert, update, delete on public.payments to authenticated;

-- Ambos miembros tienen que pertenecer al mismo grupo que el pago.
create or replace function public.validar_pago_miembros()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.group_members where id = new.from_member_id and group_id = new.group_id
  ) or not exists (
    select 1 from public.group_members where id = new.to_member_id and group_id = new.group_id
  ) then
    raise exception 'Los miembros del pago deben pertenecer al grupo';
  end if;
  return new;
end;
$$;

create trigger payments_validar
  before insert or update on public.payments
  for each row execute function public.validar_pago_miembros();

-- 3. Gastos recurrentes (plantillas que generan gastos cada semana o mes).
create table public.recurring_expenses (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  amount numeric(12,2) not null check (amount > 0),
  currency text not null check (currency in ('UYU', 'USD', 'ARS', 'EUR')),
  paid_by_member_id uuid not null references public.group_members(id) on delete cascade,
  category text not null default 'general',
  split_type text not null check (split_type in ('equal', 'exact', 'percentage', 'shares')),
  splits jsonb not null,
  frequency text not null check (frequency in ('semanal', 'mensual')),
  next_run date not null,
  active boolean not null default true,
  created_at timestamptz not null default timezone('utc'::text, now())
);

create index recurring_expenses_group_idx on public.recurring_expenses(group_id);

alter table public.recurring_expenses enable row level security;

create policy "recurring_all" on public.recurring_expenses for all
  using (public.is_group_member(group_id))
  with check (public.is_group_member(group_id));

grant select, insert, update, delete on public.recurring_expenses to authenticated;

alter table public.expenses
  add column if not exists recurring_id uuid references public.recurring_expenses(id) on delete set null;

-- 4. Comentarios por gasto.
create table public.expense_comments (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses(id) on delete cascade,
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null default auth.uid(),
  author_name text not null check (length(author_name) between 1 and 60),
  body text not null check (length(trim(body)) between 1 and 500),
  created_at timestamptz not null default timezone('utc'::text, now())
);

create index expense_comments_expense_idx on public.expense_comments(expense_id);

alter table public.expense_comments enable row level security;

create policy "comments_select" on public.expense_comments for select
  using (public.is_group_member(group_id));

create policy "comments_insert" on public.expense_comments for insert
  with check (
    public.is_group_member(group_id)
    and user_id = auth.uid()
    and exists (
      select 1 from public.expenses e
      where e.id = expense_id and e.group_id = expense_comments.group_id
    )
  );

create policy "comments_delete" on public.expense_comments for delete
  using (user_id = auth.uid());

grant select, insert, delete on public.expense_comments to authenticated;

-- 5. Historial de actividad del grupo. Lo escribe un trigger (no el cliente).
create table public.activity_log (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  actor_name text not null default 'Alguien',
  action text not null,
  detail text not null,
  created_at timestamptz not null default timezone('utc'::text, now())
);

create index activity_log_group_idx on public.activity_log(group_id, created_at desc);

alter table public.activity_log enable row level security;

create policy "activity_select" on public.activity_log for select
  using (public.is_group_member(group_id));

grant select on public.activity_log to authenticated;

create or replace function public.registrar_actividad()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_group uuid;
  v_actor text;
  v_accion text;
  v_detalle text;
begin
  -- Un UPDATE que solo toca recurring_id (p. ej. al borrar la plantilla) no es una edición.
  if tg_table_name = 'expenses' and tg_op = 'UPDATE' then
    if (
      new.title, new.amount, new.currency, new.category, new.paid_by_member_id,
      new.split_type, new.paid_from_fund, new.expense_date
    ) is not distinct from (
      old.title, old.amount, old.currency, old.category, old.paid_by_member_id,
      old.split_type, old.paid_from_fund, old.expense_date
    ) then
      return null;
    end if;
  end if;

  v_group := case when tg_op = 'DELETE' then old.group_id else new.group_id end;

  -- Si el grupo se está borrando, sus filas caen en cascada: no registramos nada.
  if not exists (select 1 from public.groups where id = v_group) then
    return null;
  end if;

  select gm.display_name into v_actor
  from public.group_members gm
  where gm.group_id = v_group and gm.user_id = auth.uid()
  limit 1;
  v_actor := coalesce(v_actor, 'Alguien');

  if tg_table_name = 'expenses' then
    if tg_op = 'INSERT' then
      v_accion := 'gasto_creado';
      v_detalle := new.title || ' (' || new.currency || ' ' || new.amount::text || ')';
    elsif tg_op = 'UPDATE' then
      v_accion := 'gasto_editado';
      v_detalle := new.title || ' (' || new.currency || ' ' || new.amount::text || ')';
    else
      v_accion := 'gasto_eliminado';
      v_detalle := old.title || ' (' || old.currency || ' ' || old.amount::text || ')';
    end if;

  elsif tg_table_name = 'payments' then
    if tg_op = 'INSERT' then
      v_accion := 'pago_registrado';
      v_detalle := coalesce((select display_name from public.group_members where id = new.from_member_id), 'Alguien')
        || ' le pagó a '
        || coalesce((select display_name from public.group_members where id = new.to_member_id), 'Alguien')
        || ' ' || new.currency || ' ' || new.amount::text;
    else
      v_accion := 'pago_eliminado';
      v_detalle := coalesce((select display_name from public.group_members where id = old.from_member_id), 'Alguien')
        || ' le pagó a '
        || coalesce((select display_name from public.group_members where id = old.to_member_id), 'Alguien')
        || ' ' || old.currency || ' ' || old.amount::text;
    end if;

  elsif tg_table_name = 'fund_contributions' then
    if tg_op = 'INSERT' then
      v_accion := 'aporte_creado';
      v_detalle := coalesce((select display_name from public.group_members where id = new.member_id), 'Alguien')
        || ' aportó ' || new.currency || ' ' || new.amount::text;
    else
      v_accion := 'aporte_eliminado';
      v_detalle := coalesce((select display_name from public.group_members where id = old.member_id), 'Alguien')
        || ' quitó un aporte de ' || old.currency || ' ' || old.amount::text;
    end if;

  elsif tg_table_name = 'expense_comments' then
    v_accion := 'comentario_creado';
    v_detalle := left(new.body, 80);

  elsif tg_table_name = 'recurring_expenses' then
    v_accion := 'recurrente_creado';
    v_detalle := new.title || ' (' || new.frequency || ')';
  end if;

  insert into public.activity_log (group_id, actor_name, action, detail)
  values (v_group, v_actor, v_accion, v_detalle);

  return null;
end;
$$;

create trigger actividad_gastos
  after insert or update or delete on public.expenses
  for each row execute function public.registrar_actividad();

create trigger actividad_pagos
  after insert or delete on public.payments
  for each row execute function public.registrar_actividad();

create trigger actividad_aportes
  after insert or delete on public.fund_contributions
  for each row execute function public.registrar_actividad();

create trigger actividad_comentarios
  after insert on public.expense_comments
  for each row execute function public.registrar_actividad();

create trigger actividad_recurrentes
  after insert on public.recurring_expenses
  for each row execute function public.registrar_actividad();

-- 6. Alta de gastos: agrega categoría y partes por cantidad.
drop function if exists public.create_expense_with_splits(uuid, text, numeric, text, uuid, text, jsonb, boolean);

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
    (group_id, title, amount, currency, paid_by_member_id, split_type, paid_from_fund, category)
  values
    (p_group_id, p_title, p_amount, p_currency, p_paid_by_member_id, p_split_type, p_paid_from_fund,
     coalesce(nullif(p_category, ''), 'general'))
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

grant execute on function public.create_expense_with_splits(uuid, text, numeric, text, uuid, text, jsonb, boolean, text)
  to authenticated;

-- 7. Genera los gastos recurrentes vencidos de un grupo.
-- security definer: crea gastos aunque cada miembro tenga permisos de solo su propio alcance.
-- Se valida membresía al inicio. skip locked evita duplicados si dos personas abren el grupo a la vez.
create or replace function public.procesar_recurrentes(p_group_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.recurring_expenses%rowtype;
  v_expense_id uuid;
  v_creados integer := 0;
  v_vueltas integer;
begin
  if not public.is_group_member(p_group_id) then
    raise exception 'No sos miembro de este grupo';
  end if;

  for r in
    select * from public.recurring_expenses
    where group_id = p_group_id and active and next_run <= current_date
    for update skip locked
  loop
    v_vueltas := 0;
    while r.next_run <= current_date and v_vueltas < 24 loop
      insert into public.expenses
        (group_id, title, amount, currency, paid_by_member_id, split_type, category, expense_date, recurring_id)
      values
        (r.group_id, r.title, r.amount, r.currency, r.paid_by_member_id, r.split_type, r.category,
         r.next_run, r.id)
      returning id into v_expense_id;

      insert into public.expense_splits (expense_id, member_id, amount_owed, percentage, shares)
      select v_expense_id,
             (x->>'member_id')::uuid,
             (x->>'amount_owed')::numeric,
             nullif(x->>'percentage', '')::numeric,
             nullif(x->>'shares', '')::numeric
      from jsonb_array_elements(r.splits) as x;

      r.next_run := case
        when r.frequency = 'semanal' then r.next_run + 7
        else (r.next_run + interval '1 month')::date
      end;
      v_creados := v_creados + 1;
      v_vueltas := v_vueltas + 1;
    end loop;

    update public.recurring_expenses set next_run = r.next_run where id = r.id;
  end loop;

  return v_creados;
end;
$$;

grant execute on function public.procesar_recurrentes(uuid) to authenticated;

-- 8. Edición de gastos: actualiza el gasto y reemplaza sus partes en una sola transacción.
create or replace function public.update_expense_with_splits(
  p_expense_id uuid,
  p_title text,
  p_amount numeric,
  p_currency text,
  p_paid_by_member_id uuid,
  p_split_type text,
  p_splits jsonb,
  p_paid_from_fund boolean default false,
  p_category text default 'general'
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_group uuid;
  v_sum numeric := 0;
  s jsonb;
begin
  select group_id into v_group from public.expenses where id = p_expense_id;
  if v_group is null then
    raise exception 'El gasto no existe o no tenés acceso';
  end if;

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
      where group_id = v_group and currency = p_currency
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

  update public.expenses set
    title = p_title,
    amount = p_amount,
    currency = p_currency,
    paid_by_member_id = p_paid_by_member_id,
    split_type = p_split_type,
    paid_from_fund = p_paid_from_fund,
    category = coalesce(nullif(p_category, ''), 'general')
  where id = p_expense_id;

  delete from public.expense_splits where expense_id = p_expense_id;

  insert into public.expense_splits (expense_id, member_id, amount_owed, percentage, shares)
  select p_expense_id,
         (x->>'member_id')::uuid,
         (x->>'amount_owed')::numeric,
         nullif(x->>'percentage', '')::numeric,
         nullif(x->>'shares', '')::numeric
  from jsonb_array_elements(p_splits) as x;
end;
$$;

grant execute on function public.update_expense_with_splits(uuid, text, numeric, text, uuid, text, jsonb, boolean, text)
  to authenticated;

-- 9. Realtime para pagos y actividad (fund_contributions ya está en la publicación).
alter publication supabase_realtime add table public.payments;
alter publication supabase_realtime add table public.activity_log;
