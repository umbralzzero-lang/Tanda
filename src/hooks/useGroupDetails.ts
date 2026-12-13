'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Expense, FundContribution, GroupMember } from '@/types';

/**
 * Carga miembros y gastos de un grupo y se mantiene sincronizado en tiempo real
 * (si otra persona carga o borra un gasto, la vista se actualiza sola).
 */
export function useGroupDetails(groupId: string | null) {
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [contributions, setContributions] = useState<FundContribution[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (id: string) => {
    const [membersRes, expensesRes, fundRes] = await Promise.all([
      supabase.from('group_members').select('*').eq('group_id', id).order('joined_at'),
      supabase
        .from('expenses')
        .select('*, expense_splits(*)')
        .eq('group_id', id)
        .order('created_at', { ascending: false }),
      supabase.from('fund_contributions').select('*').eq('group_id', id).order('contributed_at'),
    ]);

    const failed = membersRes.error || expensesRes.error || fundRes.error;
    if (failed) {
      setError(failed.message ?? 'Error al cargar el grupo');
      return;
    }
    setError(null);
    setMembers(membersRes.data || []);
    setExpenses(expensesRes.data || []);
    setContributions(fundRes.data || []);
  }, []);

  useEffect(() => {
    if (!groupId) {
      setMembers([]);
      setExpenses([]);
      setContributions([]);
      return;
    }

    load(groupId);

    const channel = supabase
      .channel(`group-${groupId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'expenses', filter: `group_id=eq.${groupId}` },
        () => load(groupId)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'group_members', filter: `group_id=eq.${groupId}` },
        () => load(groupId)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'fund_contributions', filter: `group_id=eq.${groupId}` },
        () => load(groupId)
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [groupId, load]);

  const reload = useCallback(() => {
    if (groupId) return load(groupId);
  }, [groupId, load]);

  return { members, expenses, contributions, error, setError, reload };
}
