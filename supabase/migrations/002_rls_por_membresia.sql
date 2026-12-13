-- Reemplaza las políticas abiertas ("cualquier usuario autenticado") por
-- acceso solo a los miembros de cada grupo.

-- Helper: SECURITY DEFINER evita recursión de RLS sobre group_members.
create or replace function public.is_group_member(p_group_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.group_members
    where group_id = p_group_id and user_id = auth.uid()
  );
$$;

-- Activar RLS (en la base viva estaba DESACTIVADO: cualquiera con la anon key tenía acceso total).
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_splits enable row level security;

-- Quitar las políticas viejas
drop policy if exists "Acceso total grupos" on public.groups;
drop policy if exists "Acceso total miembros" on public.group_members;
drop policy if exists "Acceso total gastos" on public.expenses;
drop policy if exists "Acceso total divisiones" on public.expense_splits;

-- groups
create policy "groups_select" on public.groups for select
  using (created_by = auth.uid() or public.is_group_member(id));
create policy "groups_insert" on public.groups for insert
  with check (created_by = auth.uid());
create policy "groups_update" on public.groups for update
  using (created_by = auth.uid()) with check (created_by = auth.uid());
create policy "groups_delete" on public.groups for delete
  using (created_by = auth.uid());

-- group_members
-- Alta: el creador se agrega a su propio grupo, o un miembro agrega invitados sin cuenta.
-- Unirse por código se hace con join_group_by_code (abajo).
create policy "members_select" on public.group_members for select
  using (public.is_group_member(group_id) or user_id = auth.uid());
create policy "members_insert" on public.group_members for insert
  with check (
    (user_id = auth.uid() and exists (
      select 1 from public.groups g where g.id = group_id and g.created_by = auth.uid()))
    or (is_guest = true and user_id is null and public.is_group_member(group_id))
  );
create policy "members_delete" on public.group_members for delete
  using ((is_guest = true and public.is_group_member(group_id)) or user_id = auth.uid());

-- expenses
create policy "expenses_all" on public.expenses for all
  using (public.is_group_member(group_id))
  with check (public.is_group_member(group_id));

-- expense_splits
create policy "splits_all" on public.expense_splits for all
  using (exists (select 1 from public.expenses e
                 where e.id = expense_id and public.is_group_member(e.group_id)))
  with check (exists (select 1 from public.expenses e
                      where e.id = expense_id and public.is_group_member(e.group_id)));

-- Unirse a un grupo por código (el usuario todavía no es miembro, por eso es SECURITY DEFINER).
create or replace function public.join_group_by_code(p_code text, p_display_name text)
returns public.groups
language plpgsql
security definer
set search_path = public
as $$
declare
  g public.groups;
begin
  if auth.uid() is null then
    raise exception 'Tenés que iniciar sesión';
  end if;

  select * into g from public.groups
  where lower(invite_code) = lower(trim(p_code))
  limit 1;

  if not found then
    raise exception 'Código no encontrado';
  end if;

  insert into public.group_members (group_id, user_id, display_name, email, is_guest)
  select g.id, auth.uid(), p_display_name, auth.jwt()->>'email', false
  where not exists (
    select 1 from public.group_members where group_id = g.id and user_id = auth.uid()
  );

  return g;
end;
$$;

revoke execute on function public.join_group_by_code(text, text) from anon;
grant execute on function public.join_group_by_code(text, text) to authenticated;
