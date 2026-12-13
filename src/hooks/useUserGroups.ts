'use client';

import { useCallback, useEffect, useState } from 'react';
import { User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { Group } from '@/types';

/** Grupos a los que pertenece el usuario, en una sola consulta (join). */
export function useUserGroups(user: User | null) {
  const [groups, setGroups] = useState<Group[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!user) return;
    const { data, error: err } = await supabase
      .from('group_members')
      .select('groups(*)')
      .eq('user_id', user.id);

    if (err) {
      setError(err.message);
      return;
    }

    const rows = (data || [])
      .map((r: { groups: Group | Group[] | null }) => (Array.isArray(r.groups) ? r.groups[0] : r.groups))
      .filter((g): g is Group => !!g)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));

    setGroups(rows);
    setSelectedId((prev) => (prev && rows.some((g) => g.id === prev) ? prev : rows[0]?.id ?? null));
  }, [user]);

  useEffect(() => {
    reload();
  }, [reload]);

  const selectedGroup = groups.find((g) => g.id === selectedId) ?? null;

  return { groups, selectedGroup, setSelectedId, reload, error, setError };
}
