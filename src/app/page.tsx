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
