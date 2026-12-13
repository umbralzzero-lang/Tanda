'use client';

import { useMemo, useState } from 'react';
import { Expense, GroupMember } from '@/types';
import { formatMoney } from '@/lib/settlement';
import { CATEGORIES, categoryLabel } from '@/lib/categories';
import { EMPTY_FILTERS, ExpenseFilters, filterExpenses, isFiltering } from '@/lib/filters';
import { buildExpensesCsv } from '@/lib/csv';
import ExpenseComments from '@/components/ExpenseComments';
import { Download, MessageSquare, Pencil, Receipt, Repeat, Search, Trash2 } from 'lucide-react';

const SPLIT_LABELS = {
  equal: 'Partes iguales',
  exact: 'Montos exactos',
  percentage: 'Porcentajes',
  shares: 'Por partes',
} as const;

interface Props {
  groupName: string;
  expenses: Expense[];
  members: GroupMember[];
  currentUserId: string;
  authorName: string;
  onDelete: (expense: Expense) => Promise<void>;
  onEdit: (expense: Expense) => void;
}

export default function ExpenseList({
  groupName,
  expenses,
  members,
  currentUserId,
  authorName,
  onDelete,
  onEdit,
}: Props) {
  const [filters, setFilters] = useState<ExpenseFilters>(EMPTY_FILTERS);
  const [openComments, setOpenComments] = useState<string | null>(null);
  const memberMap = new Map(members.map((m) => [m.id, m]));

  const visible = useMemo(() => filterExpenses(expenses, filters), [expenses, filters]);
  const filtering = isFiltering(filters);

  const update = (patch: Partial<ExpenseFilters>) => setFilters((f) => ({ ...f, ...patch }));

  const exportCsv = () => {
    const csv = buildExpensesCsv(visible, members);
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `${groupName.replace(/[\\/:*?"<>|]/g, '')}-gastos-${stamp}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-5 rounded-3xl bg-white/[0.03] border border-white/10 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
          <Receipt className="w-4 h-4 text-lime-300" />
          Movimientos ({filtering ? `${visible.length} de ${expenses.length}` : expenses.length})
        </div>
        <button
          onClick={exportCsv}
          disabled={visible.length === 0}
          className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-300 flex items-center gap-1.5 disabled:opacity-40 transition"
        >
          <Download className="w-3.5 h-3.5" />
          Exportar CSV
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div className="relative sm:col-span-2">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={filters.text}
            onChange={(e) => update({ text: e.target.value })}
            placeholder="Buscar por descripción..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-lime-300"
          />
        </div>
        <select
          value={filters.category}
          onChange={(e) => update({ category: e.target.value })}
          className="px-3 py-2 rounded-xl bg-[#161B26] border border-white/10 text-xs text-white"
        >
          <option value="">Todas las categorías</option>
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>{c.label}</option>
          ))}
        </select>
        <select
          value={filters.memberId}
          onChange={(e) => update({ memberId: e.target.value })}
          className="px-3 py-2 rounded-xl bg-[#161B26] border border-white/10 text-xs text-white"
        >
          <option value="">Todas las personas</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>{m.display_name}</option>
          ))}
        </select>
        <div className="flex gap-2 sm:col-span-2">
          <input
            type="date"
            value={filters.from}
            onChange={(e) => update({ from: e.target.value })}
            className="flex-1 px-3 py-2 rounded-xl bg-[#161B26] border border-white/10 text-xs text-white"
            aria-label="Desde"
          />
          <input
            type="date"
            value={filters.to}
            onChange={(e) => update({ to: e.target.value })}
            className="flex-1 px-3 py-2 rounded-xl bg-[#161B26] border border-white/10 text-xs text-white"
            aria-label="Hasta"
          />
          {filtering && (
            <button
              onClick={() => setFilters(EMPTY_FILTERS)}
              className="px-3 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-slate-300"
            >
              Limpiar
            </button>
          )}
        </div>
      </div>

      {expenses.length === 0 ? (
        <p className="text-xs text-slate-500 py-6 text-center">Aún no cargaron ningún gasto en este grupo.</p>
      ) : visible.length === 0 ? (
        <p className="text-xs text-slate-500 py-6 text-center">Ningún gasto coincide con los filtros.</p>
      ) : (
        <div className="space-y-2.5">
          {visible.map((exp) => {
            const payer = exp.paid_by_member_id ? memberMap.get(exp.paid_by_member_id) : undefined;
            const creator = exp.created_by_member_id ? memberMap.get(exp.created_by_member_id) : undefined;
            const splitLabel = SPLIT_LABELS[exp.split_type as keyof typeof SPLIT_LABELS] ?? exp.split_type;
            const commentsOpen = openComments === exp.id;
            return (
              <div
                key={exp.id}
                className="p-4 rounded-2xl bg-black/30 border border-white/5 hover:border-white/15 transition"
              >
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="font-semibold text-sm text-white flex items-center gap-2">
                      {exp.title}
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-slate-300 font-normal">
                        {categoryLabel(exp.category)}
                      </span>
                      {exp.recurring_id && <Repeat className="w-3 h-3 text-lime-300" aria-label="Recurrente" />}
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {creator && creator.id !== exp.paid_by_member_id && (
                        <>Cargado por <span className="text-slate-200 font-medium">{creator.display_name}</span> · </>
                      )}
                      {exp.paid_from_fund ? (
                        <span className="text-amber-300 font-medium">Pagado desde el fondo común</span>
                      ) : (
                        <>Pagó <span className="text-slate-200 font-medium">{payer?.display_name || 'Alguien'}</span></>
                      )}{' '}
                      · <span>{splitLabel}</span> · <span>{exp.expense_date}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-sm text-lime-300 mr-1">
                      {formatMoney(Number(exp.amount), exp.currency)}
                    </span>
                    <button
                      onClick={() => onEdit(exp)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-white hover:bg-white/5 transition"
                      title="Editar gasto"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setOpenComments(commentsOpen ? null : exp.id)}
                      className={`p-1.5 rounded-lg transition ${
                        commentsOpen ? 'text-lime-300 bg-lime-300/10' : 'text-slate-500 hover:text-white hover:bg-white/5'
                      }`}
                      title="Comentarios"
                    >
                      <MessageSquare className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => onDelete(exp)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition"
                      title="Eliminar gasto"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {commentsOpen && (
                  <ExpenseComments
                    expenseId={exp.id}
                    groupId={exp.group_id}
                    currentUserId={currentUserId}
                    authorName={authorName}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
