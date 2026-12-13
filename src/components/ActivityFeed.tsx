'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { ActivityEntry } from '@/types';
import { History } from 'lucide-react';

const ACTION_LABELS: Record<string, string> = {
  gasto_creado: 'cargó un gasto',
  gasto_editado: 'editó un gasto',
  gasto_eliminado: 'eliminó un gasto',
  pago_registrado: 'registró un pago',
  pago_eliminado: 'eliminó un pago',
  aporte_creado: 'registró un aporte al fondo',
  aporte_eliminado: 'quitó un aporte del fondo',
  comentario_creado: 'comentó',
  recurrente_creado: 'creó un gasto recurrente',
};

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.round(diff / 60000);
  if (min < 1) return 'recién';
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  return new Date(iso).toLocaleDateString('es-UY');
}

export default function ActivityFeed({ groupId }: { groupId: string }) {
  const [entries, setEntries] = useState<ActivityEntry[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error: loadError } = await supabase
      .from('activity_log')
      .select('*')
      .eq('group_id', groupId)
      .order('created_at', { ascending: false })
      .limit(30);
    if (loadError) return setError(loadError.message);
    setError(null);
    setEntries(data || []);
  }, [groupId]);

  useEffect(() => {
    load();
    const channel = supabase
      .channel(`actividad-${groupId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'activity_log', filter: `group_id=eq.${groupId}` },
        () => load()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [groupId, load]);

  return (
    <div className="p-5 rounded-3xl bg-white/[0.03] border border-white/10 space-y-3">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
        <History className="w-4 h-4 text-lime-300" />
        Actividad reciente
      </div>
      {error && <p className="text-xs text-rose-300">{error}</p>}
      {entries.length === 0 ? (
        <p className="text-xs text-slate-500 py-3 text-center">Todavía no hay actividad.</p>
      ) : (
        <ul className="space-y-2">
          {entries.map((e) => (
            <li key={e.id} className="text-xs text-slate-300 flex justify-between gap-3">
              <span>
                <span className="font-semibold text-white">{e.actor_name}</span>{' '}
                {ACTION_LABELS[e.action] ?? e.action}: <span className="text-slate-400">{e.detail}</span>
              </span>
              <span className="text-slate-500 shrink-0">{timeAgo(e.created_at)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
