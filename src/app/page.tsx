'use client';

import { useEffect, useMemo, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { User } from '@supabase/supabase-js';
import AuthView from '@/components/AuthView';
import AddExpenseModal from '@/components/AddExpenseModal';
import GroupsSidebar from '@/components/GroupsSidebar';
import MembersPanel from '@/components/MembersPanel';
import ExpenseList from '@/components/ExpenseList';
import FundPanel from '@/components/FundPanel';
import { GroupHeader, GroupSummary } from '@/components/GroupSummary';
import { useUserGroups } from '@/hooks/useUserGroups';
import { useGroupDetails } from '@/hooks/useGroupDetails';
import { CURRENCIES, calculateBalancesAndSettlements } from '@/lib/settlement';
import { Currency, Expense, FundContribution, GroupMember } from '@/types';
import { LogOut, Sparkles, X } from 'lucide-react';

export default function HomePage() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [copied, setCopied] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);

  const { groups, selectedGroup, setSelectedId, reload: reloadGroups, error: groupsError } =
    useUserGroups(user);
  const { members, expenses, contributions, error: detailsError, reload: reloadDetails } = useGroupDetails(
    selectedGroup?.id ?? null
  );

  const showError = useCallback((msg: string) => setFlash(msg), []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      setAuthLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 5000);
    return () => clearTimeout(t);
  }, [flash]);

  // Los saldos solo se recalculan cuando cambian miembros o gastos.
  const accounts = useMemo(
    () => calculateBalancesAndSettlements(members, expenses, contributions),
    [members, expenses, contributions]
  );
  const fundCurrencies = useMemo(
    () => CURRENCIES.filter((c) => accounts.fundByCurrency[c].contributed > 0),
    [accounts.fundByCurrency]
  );
  const activeCurrencies = useMemo(
    () => CURRENCIES.filter((c) => accounts.totalsByCurrency[c] > 0),
    [accounts.totalsByCurrency]
  );

  const handleCreateGroup = async (name: string, emoji: string, currency: Currency) => {
    if (!user) return;
    const { data: created, error } = await supabase
      .from('groups')
      .insert({ name, emoji, default_currency: currency, created_by: user.id })
      .select()
      .single();
    if (error || !created) return showError(error?.message ?? 'No se pudo crear el grupo');

    const userName = user.user_metadata?.full_name || user.email?.split('@')[0] || 'Yo';
    const { error: memberError } = await supabase.from('group_members').insert({
      group_id: created.id,
      user_id: user.id,
      display_name: userName,
      email: user.email,
      is_guest: false,
    });
    if (memberError) return showError(memberError.message);

    await reloadGroups();
    setSelectedId(created.id);
  };

  const handleJoin = async (code: string) => {
    if (!user) return;
    const userName = user.user_metadata?.full_name || user.email?.split('@')[0] || 'Nuevo miembro';
    // La función valida el código y agrega al usuario, sin exponer el grupo antes de unirse.
    const { data: joined, error } = await supabase.rpc('join_group_by_code', {
      p_code: code,
      p_display_name: userName,
    });
    if (error) return showError(error.message);
    await reloadGroups();
    if (joined) setSelectedId(joined.id);
  };

  const handleAddGuest = async (name: string) => {
    if (!selectedGroup) return;
    const { error } = await supabase.from('group_members').insert({
      group_id: selectedGroup.id,
      user_id: null,
      display_name: name,
      is_guest: true,
    });
    if (error) return showError(error.message);
    await reloadDetails();
  };

  const handleRemoveGuest = async (member: GroupMember) => {
    // La base borra en cascada gastos y splits que dependan del miembro.
    // Para no perder datos, no permitimos quitarlo si tiene movimientos.
    const [
      { count: paidCount, error: e1 },
      { count: splitCount, error: e2 },
      { count: fundCount, error: e3 },
    ] = await Promise.all([
      supabase.from('expenses').select('id', { count: 'exact', head: true }).eq('paid_by_member_id', member.id),
      supabase.from('expense_splits').select('id', { count: 'exact', head: true }).eq('member_id', member.id),
      supabase.from('fund_contributions').select('id', { count: 'exact', head: true }).eq('member_id', member.id),
    ]);
    const checkError = e1 || e2 || e3;
    if (checkError) return showError(checkError.message ?? 'Error al verificar movimientos');
    if ((paidCount ?? 0) > 0 || (splitCount ?? 0) > 0 || (fundCount ?? 0) > 0) {
      return showError(
        `No se puede quitar a ${member.display_name} porque tiene gastos o aportes al fondo cargados. Borralos antes.`
      );
    }
    if (!window.confirm(`¿Quitar a ${member.display_name} del grupo?`)) return;
    const { error } = await supabase.from('group_members').delete().eq('id', member.id);
    if (error) return showError(error.message);
    await reloadDetails();
  };

  const handleAddContribution = async (memberId: string, amount: number, currency: Currency) => {
    if (!selectedGroup) return;
    const { error } = await supabase.from('fund_contributions').insert({
      group_id: selectedGroup.id,
      member_id: memberId,
      amount,
      currency,
    });
    if (error) return showError(error.message);
    await reloadDetails();
  };

  const handleRemoveContribution = async (c: FundContribution) => {
    if (!window.confirm('¿Quitar este aporte del fondo? Cambian los saldos del grupo.')) return;
    const { error } = await supabase.from('fund_contributions').delete().eq('id', c.id);
    if (error) return showError(error.message);
    await reloadDetails();
  };

  const handleDeleteExpense = async (expense: Expense) => {
    if (!window.confirm(`¿Eliminar el gasto "${expense.title}"? No se puede deshacer.`)) return;
    const { error } = await supabase.from('expenses').delete().eq('id', expense.id);
    if (error) return showError(error.message);
    await reloadDetails();
  };

  const copyInviteCode = () => {
    if (!selectedGroup) return;
    navigator.clipboard.writeText(selectedGroup.invite_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#07090E] text-lime-300 font-mono text-sm">
        Cargando Tanda...
      </div>
    );
  }

  if (!user) return <AuthView />;

  const errorMessage = flash ?? groupsError ?? detailsError;

  return (
    <div className="min-h-screen bg-[#07090E] text-slate-100 pb-20">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#07090E]/80 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-lime-300 text-slate-950 flex items-center justify-center font-black text-lg">
              T
            </div>
            <span className="font-bold text-lg tracking-tight">Tanda</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-xs text-slate-400">{user.email}</span>
            <button
              onClick={() => supabase.auth.signOut()}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 transition"
              title="Cerrar sesión"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {errorMessage && (
        <div className="max-w-6xl mx-auto px-4 pt-4">
          <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center justify-between gap-3">
            <span>{errorMessage}</span>
            <button onClick={() => setFlash(null)} className="text-rose-300 hover:text-white">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <main className="max-w-6xl mx-auto px-4 pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <GroupsSidebar
          groups={groups}
          selectedId={selectedGroup?.id ?? null}
          onSelect={setSelectedId}
          onCreate={handleCreateGroup}
          onJoin={handleJoin}
        />

        <section className="lg:col-span-8 space-y-6">
          {!selectedGroup ? (
            <div className="p-12 rounded-3xl bg-white/[0.02] border border-white/10 text-center space-y-3">
              <Sparkles className="w-10 h-10 text-lime-300 mx-auto" />
              <h3 className="text-lg font-bold">Armá tu primer grupo</h3>
              <p className="text-sm text-slate-400 max-w-md mx-auto">
                Creá un grupo para tus vacaciones, el asado del finde o la cena de hoy y sumá amigos (con cuenta o como invitados sin registro).
              </p>
            </div>
          ) : (
            <>
              <GroupHeader
                group={selectedGroup}
                copied={copied}
                onCopy={copyInviteCode}
                onAddExpense={() => setShowExpenseModal(true)}
              />
              <GroupSummary
                defaultCurrency={selectedGroup.default_currency}
                totalsByCurrency={accounts.totalsByCurrency}
                activeCurrencies={activeCurrencies}
                settlements={accounts.settlements}
              />
              <FundPanel
                members={members}
                contributions={contributions}
                fund={accounts.fundByCurrency}
                defaultCurrency={selectedGroup.default_currency}
                onAdd={handleAddContribution}
                onRemove={handleRemoveContribution}
              />
              <MembersPanel
                members={members}
                balancesByCurrency={accounts.balancesByCurrency}
                activeCurrencies={activeCurrencies}
                onAddGuest={handleAddGuest}
                onRemoveGuest={handleRemoveGuest}
              />
              <ExpenseList expenses={expenses} members={members} onDelete={handleDeleteExpense} />
            </>
          )}
        </section>
      </main>

      {showExpenseModal && selectedGroup && (
        <AddExpenseModal
          groupId={selectedGroup.id}
          defaultCurrency={selectedGroup.default_currency}
          members={members}
          fundCurrencies={fundCurrencies}
          onClose={() => setShowExpenseModal(false)}
          onSuccess={() => reloadDetails()}
        />
      )}
    </div>
  );
}
