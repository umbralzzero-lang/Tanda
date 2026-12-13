'use client';

import { GroupMember, RecurringExpense } from '@/types';
import { formatMoney } from '@/lib/settlement';
import { categoryLabel } from '@/lib/categories';
import { Repeat, Trash2 } from 'lucide-react';

interface Props {
  members: GroupMember[];
  recurring: RecurringExpense[];
  onToggle: (r: RecurringExpense) => Promise<void>;
  onRemove: (r: RecurringExpense) => Promise<void>;
}

export default function RecurringPanel({ members, recurring, onToggle, onRemove }: Props) {
  if (recurring.length === 0) return null;
  const nameOf = (id: string) => members.find((m) => m.id === id)?.display_name ?? 'Miembro eliminado';

  return (
    <div className="p-5 rounded-3xl bg-white/[0.03] border border-white/10 space-y-3">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
        <Repeat className="w-4 h-4 text-lime-300" />
        Gastos recurrentes
      </div>
      <ul className="space-y-2">
        {recurring.map((r) => (
          <li
            key={r.id}
            className={`p-3 rounded-2xl bg-black/30 border border-white/5 flex items-center justify-between gap-3 text-xs ${
              r.active ? '' : 'opacity-50'
            }`}
          >
            <div>
              <div className="font-semibold text-white">{r.title}</div>
              <div className="text-slate-400 mt-0.5">
                {formatMoney(Number(r.amount), r.currency)} · {r.frequency} · pagó {nameOf(r.paid_by_member_id)} ·{' '}
                {categoryLabel(r.category)} · próximo {r.next_run}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => onToggle(r)}
                className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300"
              >
                {r.active ? 'Pausar' : 'Reanudar'}
              </button>
              <button
                onClick={() => onRemove(r)}
                className="p-1 rounded text-slate-600 hover:text-rose-400 transition"
                title="Quitar recurrente (los gastos ya cargados se mantienen)"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
