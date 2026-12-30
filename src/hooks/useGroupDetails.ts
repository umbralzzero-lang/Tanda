'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Expense, FundContribution, GroupMember, Payment, RecurringExpense } from '@/types';

/**
 * Carga miembros, gastos, aportes, pagos y recurrentes de un grupo y se mantiene
 * sincronizado en tiempo real (si otra persona carga o borra algo, la vista se actualiza sola).
 */
export function useGroupDetails(groupId: string | null) {
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [contributions, setContributions] = useState<FundContribution[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [recurring, setRecurring] = useState<RecurringExpense[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (id: string) => {
    const [membersRes, expensesRes, fundRes, paymentsRes, recurringRes] = await Promise.all([
      supabase.from('group_members').select('*').eq('group_id', id).order('joined_at'),
      supabase
        .from('expenses')
        .select('*, expense_splits(*)')
        .eq('group_id', id)
        .order('expense_date', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase.from('fund_contributions').select('*').eq('group_id', id).order('contributed_at'),
      supabase.from('payments').select('*').eq('group_id', id).order('paid_at', { ascending: false }),
      supabase.from('recurring_expenses').select('*').eq('group_id', id).order('created_at'),
    ]);

    const failed =
      membersRes.error || expensesRes.error || fundRes.error || paymentsRes.error || recurringRes.error;
    if (failed) {
      setError(failed.message ?? 'Error al cargar el grupo');
      return;
    }
    setError(null);
    setMembers(membersRes.data || []);
    setExpenses(expensesRes.data || []);
    setContributions(fundRes.data || []);
    setPayments(paymentsRes.data || []);
    setRecurring(recurringRes.data || []);
  }, []);

  useEffect(() => {
    if (!groupId) {
      setMembers([]);
      setExpenses([]);
      setContributions([]);
      setPayments([]);
      setRecurring([]);
      return;
    }

    load(groupId);

    const channel = supabase.channel(`group-${groupId}`);
    ['expenses', 'group_members', 'fund_contributions', 'payments', 'recurring_expenses'].forEach((table) => {
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table, filter: `group_id=eq.${groupId}` },
        () => load(groupId)
      );
    });
    channel.subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [groupId, load]);

  const reload = useCallback(() => {
    if (groupId) return load(groupId);
  }, [groupId, load]);

  return { members, expenses, contributions, payments, recurring, error, setError, reload };
}
