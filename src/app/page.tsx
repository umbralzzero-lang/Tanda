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
import PaymentsPanel, { PaymentPrefill } from '@/components/PaymentsPanel';
import RecurringPanel from '@/components/RecurringPanel';
import ActivityFeed from '@/components/ActivityFeed';
import { GroupHeader, GroupSummary } from '@/components/GroupSummary';
import { useUserGroups } from '@/hooks/useUserGroups';
import { useGroupDetails } from '@/hooks/useGroupDetails';
import {
  CURRENCIES,
  calculateBalancesAndSettlements,
  calculatePairwiseDebts,
  spendingBreakdown,
} from '@/lib/settlement';
import { Currency, Expense, FundContribution, GroupMember, Payment, RecurringExpense, Settlement } from '@/types';
import PasswordForm from '@/components/PasswordForm';
import { KeyRound, LogOut, Sparkles, X } from 'lucide-react';

export default function HomePage() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [copied, setCopied] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const [prefill, setPrefill] = useState<PaymentPrefill | null>(null);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [recovering, setRecovering] = useState(false);
  const [showAccount, setShowAccount] = useState(false);

  const { groups, selectedGroup, setSelectedId, reload: reloadGroups, error: groupsError } =
    useUserGroups(user);
  const {
    members,
    expenses,
    contributions,
    payments,
    recurring,
    error: detailsError,
    reload: reloadDetails,
  } = useGroupDetails(selectedGroup?.id ?? null);

  const showError = useCallback((msg: string) => setFlash(msg), []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      setAuthLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
      // Al abrir el enlace del correo de "olvidé mi contraseña", pedimos una contraseña nueva.
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 5000);
    return () => clearTimeout(t);
  }, [flash]);

  // Al abrir un grupo, genera los gastos recurrentes que ya vencieron.
  useEffect(() => {
    const groupId = selectedGroup?.id;
    if (!groupId) return;
    supabase.rpc('procesar_recurrentes', { p_group_id: groupId }).then(({ data, error }) => {
      if (error) return showError(error.message);
      if (typeof data === 'number' && data > 0) reloadDetails();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedGroup?.id]);

  // Los saldos solo se recalculan cuando cambian miembros, gastos, aportes o pagos.
  const accounts = useMemo(
    () => calculateBalancesAndSettlements(members, expenses, contributions, payments),
    [members, expenses, contributions, payments]
  );
  const pairwise = useMemo(
    () => calculatePairwiseDebts(members, expenses, contributions, payments),
    [members, expenses, contributions, payments]
  );
  const breakdown = useMemo(() => spendingBreakdown(expenses, members), [expenses, members]);
  const fundCurrencies = useMemo(
    () => CURRENCIES.filter((c) => accounts.fundByCurrency[c].contributed > 0),
    [accounts.fundByCurrency]
  );
  const activeCurrencies = useMemo(
    () => CURRENCIES.filter((c) => accounts.totalsByCurrency[c] > 0),
    [accounts.totalsByCurrency]
  );

  const currentMember = members.find((m) => m.user_id === user?.id);
  const authorName =
    currentMember?.display_name || user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Yo';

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
    // La base borra en cascada los movimientos que dependen del miembro.
    // Para no perder datos, no permitimos quitarlo si tiene movimientos.
    const [
      { count: paidCount, error: e1 },
      { count: splitCount, error: e2 },
      { count: fundCount, error: e3 },
      { count: paymentCount, error: e4 },
      { count: recurringCount, error: e5 },
    ] = await Promise.all([
      supabase.from('expenses').select('id', { count: 'exact', head: true }).eq('paid_by_member_id', member.id),
      supabase.from('expense_splits').select('id', { count: 'exact', head: true }).eq('member_id', member.id),
      supabase.from('fund_contributions').select('id', { count: 'exact', head: true }).eq('member_id', member.id),
      supabase
        .from('payments')
        .select('id', { count: 'exact', head: true })
        .or(`from_member_id.eq.${member.id},to_member_id.eq.${member.id}`),
      supabase.from('recurring_expenses').select('id', { count: 'exact', head: true }).eq('paid_by_member_id', member.id),
    ]);
    const checkError = e1 || e2 || e3 || e4 || e5;
    if (checkError) return showError(checkError.message ?? 'Error al verificar movimientos');
    if ((paidCount ?? 0) + (splitCount ?? 0) + (fundCount ?? 0) + (paymentCount ?? 0) + (recurringCount ?? 0) > 0) {
      return showError(
        `No se puede quitar a ${member.display_name} porque tiene movimientos cargados. Borralos antes.`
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

  const handleAddPayment = async (p: Omit<Payment, 'id' | 'group_id' | 'created_at' | 'paid_at'>) => {
    if (!selectedGroup) return;
    const { error } = await supabase.from('payments').insert({ ...p, group_id: selectedGroup.id });
    if (error) throw new Error(error.message);
    setPrefill(null);
    await reloadDetails();
  };

  const handleRemovePayment = async (p: Payment) => {
    if (!window.confirm('¿Quitar este pago? Vuelven a cambiar los saldos.')) return;
    const { error } = await supabase.from('payments').delete().eq('id', p.id);
    if (error) return showError(error.message);
    await reloadDetails();
  };

  const handleSettle = (s: Settlement) => {
    setPrefill({ from: s.from.id, to: s.to.id, amount: s.amount, currency: s.currency });
    document.getElementById('pagos')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleToggleRecurring = async (r: RecurringExpense) => {
    const { error } = await supabase.from('recurring_expenses').update({ active: !r.active }).eq('id', r.id);
    if (error) return showError(error.message);
    await reloadDetails();
  };

  const handleRemoveRecurring = async (r: RecurringExpense) => {
    if (!window.confirm(`¿Dejar de repetir "${r.title}"? Los gastos ya cargados se mantienen.`)) return;
    const { error } = await supabase.from('recurring_expenses').delete().eq('id', r.id);
    if (error) return showError(error.message);
    await reloadDetails();
  };

  const handleDeleteExpense = async (expense: Expense) => {
    if (!window.confirm(`¿Eliminar el gasto "${expense.title}"? No se puede deshacer.`)) return;
    const { error } = await supabase.from('expenses').delete().eq('id', expense.id);
    if (error) return showError(error.message);
    await reloadDetails();
  };

  const handleDeleteGroup = async () => {
    if (!selectedGroup) return;
    if (
      !window.confirm(
        `¿Eliminar el grupo "${selectedGroup.name}"? Se borran todos sus gastos, pagos y aportes. No se puede deshacer.`
      )
    )
      return;
    const { error } = await supabase.from('groups').delete().eq('id', selectedGroup.id);
    if (error) return showError(error.message);
    await reloadGroups();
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

  if (recovering) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-[#07090E]">
        <PasswordForm
          title="Elegí tu nueva contraseña"
          description="Vas a usarla la próxima vez que inicies sesión."
          submitLabel="Guardar contraseña"
          onDone={() => setRecovering(false)}
        />
      </div>
    );
  }

  const errorMessage = flash ?? groupsError ?? detailsError;

  return (
    <div className="min-h-screen bg-[#07090E] text-slate-100 pb-20">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#07090E]/80 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.svg" alt="Logo de Tanda" className="w-9 h-9 rounded-xl" />
            <span className="font-bold text-lg tracking-tight">Tanda</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-xs text-slate-400">{user.email}</span>
            <button
              onClick={() => setShowAccount(true)}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 transition"
              title="Cambiar contraseña"
            >
              <KeyRound className="w-4 h-4" />
            </button>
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
                canDelete={selectedGroup.created_by === user.id}
                onDelete={handleDeleteGroup}
              />
              <GroupSummary
                defaultCurrency={selectedGroup.default_currency}
                totalsByCurrency={accounts.totalsByCurrency}
                activeCurrencies={activeCurrencies}
                settlements={accounts.settlements}
                pairwise={pairwise}
                byCategory={breakdown.byCategory}
                perMember={breakdown.perMember}
                onSettle={handleSettle}
              />
              <div id="pagos">
                <PaymentsPanel
                  members={members}
                  payments={payments}
                  defaultCurrency={selectedGroup.default_currency}
                  prefill={prefill}
                  onAdd={handleAddPayment}
                  onRemove={handleRemovePayment}
                />
              </div>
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
              <RecurringPanel
                members={members}
                recurring={recurring}
                onToggle={handleToggleRecurring}
                onRemove={handleRemoveRecurring}
              />
              <ExpenseList
                groupName={selectedGroup.name}
                expenses={expenses}
                members={members}
                currentUserId={user.id}
                authorName={authorName}
                onDelete={handleDeleteExpense}
                onEdit={(e) => setEditingExpense(e)}
              />
              <ActivityFeed groupId={selectedGroup.id} />
            </>
          )}
        </section>
      </main>

      {showAccount && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <PasswordForm
            title="Cambiar contraseña"
            description={`Cuenta: ${user.email ?? ''}. Usá una contraseña que no uses en otros sitios.`}
            submitLabel="Guardar contraseña"
            onDone={() => setShowAccount(false)}
            onCancel={() => setShowAccount(false)}
          />
        </div>
      )}

      {(showExpenseModal || editingExpense) && selectedGroup && (
        <AddExpenseModal
          groupId={selectedGroup.id}
          defaultCurrency={selectedGroup.default_currency}
          members={members}
          fundCurrencies={fundCurrencies}
          expense={editingExpense}
          onClose={() => {
            setShowExpenseModal(false);
            setEditingExpense(null);
          }}
          onSuccess={() => reloadDetails()}
        />
      )}
    </div>
  );
}
