'use client';

import { Expense, GroupMember } from '@/types';
import { formatMoney } from '@/lib/settlement';
import { Receipt, Trash2 } from 'lucide-react';

const SPLIT_LABELS = {
  equal: 'Partes iguales',
  exact: 'Montos exactos',
  percentage: 'Porcentajes',
} as const;

interface Props {
  expenses: Expense[];
  members: GroupMember[];
  onDelete: (expense: Expense) => Promise<void>;
}

export default function ExpenseList({ expenses, members, onDelete }: Props) {
  const memberMap = new Map(members.map((m) => [m.id, m]));

  return (
    <div className="p-5 rounded-3xl bg-white/[0.03] border border-white/10 space-y-3">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
        <Receipt className="w-4 h-4 text-lime-300" />
        Movimientos ({expenses.length})
      </div>

      {expenses.length === 0 ? (
        <p className="text-xs text-slate-500 py-6 text-center">Aún no cargaron ningún gasto en este grupo.</p>
      ) : (
        <div className="space-y-2.5">
          {expenses.map((exp) => {
            const payer = exp.paid_by_member_id ? memberMap.get(exp.paid_by_member_id) : undefined;
            return (
              <div
                key={exp.id}
                className="p-4 rounded-2xl bg-black/30 border border-white/5 flex items-center justify-between gap-4 hover:border-white/15 transition"
              >
                <div>
                  <div className="font-semibold text-sm text-white">{exp.title}</div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {exp.paid_from_fund ? (
                      <span className="text-amber-300 font-medium">Pagado desde el fondo común</span>
                    ) : (
                      <>Pagó <span className="text-slate-200 font-medium">{payer?.display_name || 'Alguien'}</span></>
                    )} ·{' '}
                    <span>{SPLIT_LABELS[exp.split_type] ?? exp.split_type}</span>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="font-mono font-bold text-sm text-lime-300">
                    {formatMoney(Number(exp.amount), exp.currency)}
                  </span>
                  <button
                    onClick={() => onDelete(exp)}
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
  );
}
