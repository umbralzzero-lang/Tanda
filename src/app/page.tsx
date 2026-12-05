'use client';

import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { User } from '@supabase/supabase-js';
import AuthView from '@/components/AuthView';
import AddExpenseModal from '@/components/AddExpenseModal';
import { Currency, Expense, Group, GroupMember } from '@/types';
import { calculateBalancesAndSettlements, formatMoney } from '@/lib/settlement';
import {
  Plus,
  LogOut,
  Users,
  Receipt,
  ArrowRightLeft,
  UserPlus,
  Copy,
  Check,
  Trash2,
  Sparkles,
  Wallet,
} from 'lucide-react';

export default function HomePage() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [groups, setGroups] = useState<Group[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<Group | null>(null);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);

  const [showNewGroup, setShowNewGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupEmoji, setNewGroupEmoji] = useState('🔥');
  const [newGroupCurrency, setNewGroupCurrency] = useState<Currency>('UYU');

  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [guestNameInput, setGuestNameInput] = useState('');
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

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

  const loadGroups = useCallback(async () => {
    if (!user) return;
    const { data: memberRows } = await supabase
      .from('group_members')
      .select('group_id')
      .eq('user_id', user.id);

    const groupIds = memberRows?.map((r) => r.group_id) || [];
    if (groupIds.length === 0) {
      setGroups([]);
      setSelectedGroup(null);
      return;
    }

    const { data: groupRows } = await supabase
      .from('groups')
      .select('*')
      .in('id', groupIds)
      .order('created_at', { ascending: false });

    if (groupRows) {
      setGroups(groupRows);
      setSelectedGroup((prev) =>
        prev && groupRows.some((g) => g.id === prev.id) ? prev : groupRows[0] || null
      );
    }
  }, [user]);

  const loadGroupDetails = useCallback(async (groupId: string) => {
    const [{ data: membersData }, { data: expensesData }] = await Promise.all([
      supabase.from('group_members').select('*').eq('group_id', groupId).order('joined_at'),
      supabase
        .from('expenses')
        .select('*, expense_splits(*)')
        .eq('group_id', groupId)
        .order('created_at', { ascending: false }),
    ]);

    setMembers(membersData || []);
    setExpenses(expensesData || []);
  }, []);

  useEffect(() => {
    if (user) loadGroups();
  }, [user, loadGroups]);

  useEffect(() => {
    if (selectedGroup) loadGroupDetails(selectedGroup.id);
  }, [selectedGroup, loadGroupDetails]);

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newGroupName.trim()) return;

    const { data: createdGroup, error } = await supabase
      .from('groups')
      .insert({
        name: newGroupName.trim(),
        emoji: newGroupEmoji,
        default_currency: newGroupCurrency,
        created_by: user.id,
      })
      .select()
      .single();

    if (!error && createdGroup) {
      const userName = user.user_metadata?.full_name || user.email?.split('@')[0] || 'Yo';
      await supabase.from('group_members').insert({
        group_id: createdGroup.id,
        user_id: user.id,
        display_name: userName,
        email: user.email,
        is_guest: false,
      });

      setNewGroupName('');
      setShowNewGroup(false);
      await loadGroups();
      setSelectedGroup(createdGroup);
    }
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !inviteCodeInput.trim()) return;

    const { data: targetGroup } = await supabase
      .from('groups')
      .select('*')
      .eq('invite_code', inviteCodeInput.trim().toLowerCase())
      .single();

    if (!targetGroup) {
      alert('Código no encontrado');
      return;
    }

    const { data: existing } = await supabase
      .from('group_members')
      .select('id')
      .eq('group_id', targetGroup.id)
      .eq('user_id', user.id)
      .maybeSingle();

    if (!existing) {
      const userName = user.user_metadata?.full_name || user.email?.split('@')[0] || 'Nuevo miembro';
      await supabase.from('group_members').insert({
        group_id: targetGroup.id,
        user_id: user.id,
        display_name: userName,
        email: user.email,
        is_guest: false,
      });
    }

    setInviteCodeInput('');
    await loadGroups();
    setSelectedGroup(targetGroup);
  };

  const handleAddGuest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroup || !guestNameInput.trim()) return;

    await supabase.from('group_members').insert({
      group_id: selectedGroup.id,
      user_id: null,
      display_name: guestNameInput.trim(),
      is_guest: true,
    });

    setGuestNameInput('');
    loadGroupDetails(selectedGroup.id);
  };

  const handleDeleteExpense = async (expenseId: string) => {
    if (!selectedGroup) return;
    await supabase.from('expenses').delete().eq('id', expenseId);
    loadGroupDetails(selectedGroup.id);
  };

  const copyInviteCode = () => {
    if (!selectedGroup) return;
    navigator.clipboard.writeText(selectedGroup.invite_code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#07090E] text-lime-300 font-mono text-sm">
        Cargando Tanda...
      </div>
    );
  }

  if (!user) return <AuthView />;

  const { balancesByCurrency, settlements, totalsByCurrency } = calculateBalancesAndSettlements(
    members,
    expenses
  );
  const activeCurrencies = (Object.keys(totalsByCurrency) as Currency[]).filter(
    (c) => totalsByCurrency[c] > 0
  );
  const memberMap = new Map(members.map((m) => [m.id, m]));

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

      <main className="max-w-6xl mx-auto px-4 pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <aside className="lg:col-span-4 space-y-4">
          <div className="p-5 rounded-3xl bg-white/[0.03] border border-white/10">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">
                Tus Grupos
              </h2>
              <button
                onClick={() => setShowNewGroup(!showNewGroup)}
                className="px-3 py-1.5 rounded-xl bg-lime-300 text-slate-950 text-xs font-bold flex items-center gap-1 hover:bg-lime-200 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Nuevo
              </button>
            </div>

            {showNewGroup && (
              <form
                onSubmit={handleCreateGroup}
                className="mb-4 p-4 rounded-2xl bg-black/40 border border-lime-300/30 space-y-3"
              >
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newGroupEmoji}
                    onChange={(e) => setNewGroupEmoji(e.target.value)}
                    className="w-12 text-center rounded-xl bg-white/5 border border-white/10 text-lg"
                    maxLength={2}
                  />
                  <input
                    type="text"
                    required
                    placeholder="Ej. Viaje a Rocha, Asado..."
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-sm text-white focus:outline-none focus:border-lime-300"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <select
                    value={newGroupCurrency}
                    onChange={(e) => setNewGroupCurrency(e.target.value as Currency)}
                    className="px-3 py-2 rounded-xl bg-[#161B26] border border-white/10 text-xs font-mono text-white"
                  >
                    <option value="UYU">UYU ($)</option>
                    <option value="USD">USD (US$)</option>
                    <option value="ARS">ARS ($)</option>
                    <option value="EUR">EUR (€)</option>
                  </select>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-lime-300 text-slate-950 text-xs font-bold"
                  >
                    Crear grupo
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2">
              {groups.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  Todavía no tenés grupos. Creá uno arriba o unite con un código.
                </p>
              ) : (
                groups.map((g) => (
                  <button
                    key={g.id}
                    onClick={() => setSelectedGroup(g)}
                    className={`w-full p-3.5 rounded-2xl flex items-center justify-between text-left transition border ${
                      selectedGroup?.id === g.id
                        ? 'bg-lime-300/10 border-lime-300/40 text-white'
                        : 'bg-white/[0.02] border-transparent hover:bg-white/[0.05] text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-2xl">{g.emoji}</span>
                      <div>
                        <div className="font-semibold text-sm">{g.name}</div>
                        <div className="text-[11px] font-mono text-slate-400">
                          Base: {g.default_currency}
                        </div>
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          <form
            onSubmit={handleJoinByCode}
            className="p-4 rounded-3xl bg-white/[0.03] border border-white/10 flex gap-2"
          >
            <input
              type="text"
              placeholder="Código de invitación..."
              value={inviteCodeInput}
              onChange={(e) => setInviteCodeInput(e.target.value)}
              className="flex-1 px-3.5 py-2.5 rounded-2xl bg-black/40 border border-white/10 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-lime-300"
            />
            <button
              type="submit"
              className="px-4 py-2.5 rounded-2xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition"
            >
              Unirme
            </button>
          </form>
        </aside>

        <section className="lg:col-span-8 space-y-6">
          {!selectedGroup ? (
            <div className="p-12 rounded-3xl bg-white/[0.02] border border-white/10 text-center space-y-3">
              <Sparkles className="w-10 h-10 text-lime-300 mx-auto" />
              <h3 className="text-lg font-bold">Armá tu primer grupo</h3>
              <p className="text-sm text-slate-400 max-w-md mx-auto">
                Creá un grupo para tus vacaciones, el asado del finde o la cena de hoy y sumá amigos
                (con cuenta o como invitados sin registro).
              </p>
            </div>
          ) : (
            <>
              <div className="p-6 rounded-3xl bg-gradient-to-br from-white/[0.06] to-white/[0.02] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-3">
                    <span className="text-3xl">{selectedGroup.emoji}</span>
                    <h1 className="text-2xl font-bold text-white">{selectedGroup.name}</h1>
                  </div>
                  <div className="mt-2 flex items-center gap-2 text-xs text-slate-400">
                    <span>Código para compartir:</span>
                    <button
                      onClick={copyInviteCode}
                      className="px-2.5 py-1 rounded-lg bg-black/50 border border-white/10 font-mono text-lime-300 flex items-center gap-1.5 hover:border-lime-300/40 transition"
                    >
                      {selectedGroup.invite_code}
                      {copiedCode ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  onClick={() => setShowExpenseModal(true)}
                  className="px-5 py-3.5 rounded-2xl bg-lime-300 hover:bg-lime-200 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 shadow-[0_0_30px_rgba(190,242,100,0.25)] transition"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  Cargar gasto
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-5 rounded-3xl bg-white/[0.03] border border-white/10 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                    <Wallet className="w-4 h-4 text-lime-300" />
                    Total gastado en el grupo
                  </div>
                  {activeCurrencies.length === 0 ? (
                    <p className="text-2xl font-mono font-bold text-slate-500">
                      {formatMoney(0, selectedGroup.default_currency)}
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {activeCurrencies.map((curr) => (
                        <div key={curr} className="text-2xl font-mono font-bold text-white">
                          {formatMoney(totalsByCurrency[curr], curr)}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-5 rounded-3xl bg-emerald-500/[0.05] border border-emerald-400/20 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
                    <ArrowRightLeft className="w-4 h-4" />
                    Cómo saldar las cuentas
                  </div>
                  {settlements.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      ¡Todo al día! Nadie le debe nada a nadie.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {settlements.map((s, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 rounded-2xl bg-black/40 border border-white/5 flex items-center justify-between text-xs"
                        >
                          <div>
                            <span className="font-bold text-rose-300">{s.from.display_name}</span>
                            <span className="text-slate-400"> le paga a </span>
                            <span className="font-bold text-emerald-300">{s.to.display_name}</span>
                          </div>
                          <span className="font-mono font-bold text-white">
                            {formatMoney(s.amount, s.currency)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="p-5 rounded-3xl bg-white/[0.03] border border-white/10 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                    <Users className="w-4 h-4 text-lime-300" />
                    Participantes ({members.length})
                  </div>

                  <form onSubmit={handleAddGuest} className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Agregar invitado sin cuenta..."
                      value={guestNameInput}
                      onChange={(e) => setGuestNameInput(e.target.value)}
                      className="px-3 py-1.5 rounded-xl bg-black/40 border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-lime-300"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-lime-300 flex items-center gap-1 transition"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      Sumar
                    </button>
                  </form>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                  {members.map((m) => (
                    <div
                      key={m.id}
                      className="p-3 rounded-2xl bg-black/30 border border-white/5 flex flex-col justify-between"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm text-white">{m.display_name}</span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full ${
                            m.is_guest
                              ? 'bg-white/10 text-slate-400'
                              : 'bg-lime-300/15 text-lime-300'
                          }`}
                        >
                          {m.is_guest ? 'Invitado' : 'Cuenta'}
                        </span>
                      </div>

                      <div className="mt-2 space-y-0.5">
                        {activeCurrencies.map((curr) => {
                          const net = balancesByCurrency[curr][m.id] || 0;
                          if (Math.abs(net) < 0.01) return null;
                          return (
                            <div
                              key={curr}
                              className={`text-xs font-mono font-semibold ${
                                net > 0 ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {net > 0
                                ? `Le deben ${formatMoney(net, curr)}`
                                : `Debe ${formatMoney(Math.abs(net), curr)}`}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-5 rounded-3xl bg-white/[0.03] border border-white/10 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                  <Receipt className="w-4 h-4 text-lime-300" />
                  Movimientos ({expenses.length})
                </div>

                {expenses.length === 0 ? (
                  <p className="text-xs text-slate-500 py-6 text-center">
                    Aún no cargaron ningún gasto en este grupo.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {expenses.map((exp) => {
                      const payer = memberMap.get(exp.paid_by_member_id);
                      return (
                        <div
                          key={exp.id}
                          className="p-4 rounded-2xl bg-black/30 border border-white/5 flex items-center justify-between gap-4 hover:border-white/15 transition"
                        >
                          <div>
                            <div className="font-semibold text-sm text-white">{exp.title}</div>
                            <div className="text-xs text-slate-400 mt-0.5">
                              Pagó <span className="text-slate-200 font-medium">{payer?.display_name || 'Alguien'}</span> ·{' '}
                              <span className="capitalize">
                                {exp.split_type === 'equal'
                                  ? 'Partes iguales'
                                  : exp.split_type === 'exact'
                                  ? 'Montos exactos'
                                  : 'Porcentajes'}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-3">
                            <span className="font-mono font-bold text-sm text-lime-300">
                              {formatMoney(Number(exp.amount), exp.currency)}
                            </span>
                            <button
                              onClick={() => handleDeleteExpense(exp.id)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition"
                              title="Eliminar gasto"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </main>

      {showExpenseModal && selectedGroup && (
        <AddExpenseModal
          groupId={selectedGroup.id}
          defaultCurrency={selectedGroup.default_currency}
          members={members}
          onClose={() => setShowExpenseModal(false)}
          onSuccess={() => loadGroupDetails(selectedGroup.id)}
        />
      )}
    </div>
  );
}
```[cite: 8]

---

## 2: authview (`src/components/AuthView.tsx`)

```tsx
'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Sparkles, ArrowRight, Loader2, ShieldCheck } from 'lucide-react';

export default function AuthView() {
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage(null);

    try {
      if (isSignUp) {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: fullName || email.split('@')[0] },
          },
        });
        if (error) throw error;
        setMessage({
          type: 'success',
          text: '¡Cuenta creada! Revisá tu correo si tenés confirmación activa o iniciá sesión.',
        });
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
      }
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : 'Error de autenticación';
      setMessage({ type: 'error', text: errorMessage });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute top-[-15%] left-[-10%] w-[420px] h-[420px] bg-lime-400/10 rounded-full blur-[130px] pointer-events-none" />
      <div className="absolute bottom-[-15%] right-[-10%] w-[420px] h-[420px] bg-emerald-400/10 rounded-full blur-[130px] pointer-events-none" />

      <div className="w-full max-w-md bg-white/[0.03] border border-white/10 backdrop-blur-2xl rounded-3xl p-8 shadow-2xl relative z-10">
        <div className="flex items-center gap-2.5 mb-6">
          <div className="w-10 h-10 rounded-2xl bg-lime-300 text-slate-950 flex items-center justify-center font-black text-xl shadow-[0_0_25px_rgba(190,242,100,0.4)]">
            T
          </div>
          <div>
            <span className="text-xl font-bold tracking-tight text-white">Tanda</span>
            <span className="ml-2 text-[10px] uppercase tracking-widest px-2 py-0.5 rounded-full bg-lime-300/15 text-lime-300 border border-lime-300/30">
              2027
            </span>
          </div>
        </div>

        <h1 className="text-2xl font-bold text-white mb-1.5">
          {isSignUp ? 'Creá tu cuenta gratis' : 'Bienvenido de nuevo'}
        </h1>
        <p className="text-sm text-slate-400 mb-6">
          Dividí viajes, asados y juntadas sin planillas ni discusiones.
        </p>

        <form onSubmit={handleAuth} className="space-y-4">
          {isSignUp && (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Tu nombre o apodo</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ej. Matías"
                className="w-full px-4 py-3 rounded-2xl bg-white/[0.04] border border-white/10 text-white placeholder:text-slate-500 focus:outline-none focus:border-lime-300 transition"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="vos@ejemplo.com"
              className="w-full px-4 py-3 rounded-2xl bg-white/[0.04] border border-white/10 text-white placeholder:text-slate-500 focus:outline-none focus:border-lime-300 transition"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Contraseña</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mínimo 6 caracteres"
              className="w-full px-4 py-3 rounded-2xl bg-white/[0.04] border border-white/10 text-white placeholder:text-slate-500 focus:outline-none focus:border-lime-300 transition"
            />
          </div>

          {message && (
            <div
              className={`p-3.5 rounded-2xl text-xs border ${
                message.type === 'error'
                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                  : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              }`}
            >
              {message.text}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 px-5 rounded-2xl bg-lime-300 hover:bg-lime-200 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition shadow-[0_0_30px_rgba(190,242,100,0.25)] disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <span>{isSignUp ? 'Registrarme' : 'Entrar a mis grupos'}</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-white/10 flex items-center justify-between text-xs text-slate-400">
          <span>{isSignUp ? '¿Ya tenés cuenta?' : '¿Primera vez acá?'}</span>
          <button
            type="button"
            onClick={() => {
              setIsSignUp(!isSignUp);
              setMessage(null);
            }}
            className="text-lime-300 font-semibold hover:underline flex items-center gap-1"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {isSignUp ? 'Iniciar sesión' : 'Crear cuenta'}
          </button>
        </div>

        <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          <span>Autenticación segura con Supabase</span>
        </div>
      </div>
    </div>
  );
}
```[cite: 10]
