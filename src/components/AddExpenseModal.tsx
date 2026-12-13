'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { splitEqually, splitByPercentage, splitByShares } from '@/lib/split';
import { CATEGORIES } from '@/lib/categories';
import { Currency, Expense, GroupMember, RecurrenceFrequency, SplitType } from '@/types';
import { CURRENCY_SYMBOLS } from '@/lib/settlement';
import { X, Check, Percent, DollarSign, Users, Layers, Loader2, Repeat } from 'lucide-react';

interface Props {
  groupId: string;
  defaultCurrency: Currency;
  members: GroupMember[];
  fundCurrencies: Currency[];
  /** Si viene, el formulario edita este gasto en lugar de crear uno nuevo. */
  expense?: Expense | null;
  onClose: () => void;
  onSuccess: () => void;
}

/** Valores iniciales del formulario a partir de un gasto existente. */
function initialCustomValues(expense: Expense): Record<string, string> {
  const out: Record<string, string> = {};
  (expense.expense_splits ?? []).forEach((s) => {
    if (expense.split_type === 'percentage') out[s.member_id] = String(s.percentage ?? '');
    else if (expense.split_type === 'shares') out[s.member_id] = String(s.shares ?? '');
    else if (expense.split_type === 'exact') out[s.member_id] = String(s.amount_owed);
  });
  return out;
}

/** Fecha de la próxima ejecución según la frecuencia, en formato YYYY-MM-DD. */
function nextRunDate(frequency: RecurrenceFrequency): string {
  const d = new Date();
  if (frequency === 'semanal') d.setDate(d.getDate() + 7);
  else d.setMonth(d.getMonth() + 1);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const SPLIT_OPTIONS: { value: SplitType; label: string; icon: typeof Users }[] = [
  { value: 'equal', label: 'Iguales', icon: Users },
  { value: 'exact', label: 'Exactos', icon: DollarSign },
  { value: 'percentage', label: 'Porcentaje', icon: Percent },
  { value: 'shares', label: 'Partes', icon: Layers },
];

export default function AddExpenseModal({
  groupId,
  defaultCurrency,
  members,
  fundCurrencies,
  expense,
  onClose,
  onSuccess,
}: Props) {
  const editing = Boolean(expense);
  const [fromFund, setFromFund] = useState(expense?.paid_from_fund ?? false);
  const [title, setTitle] = useState(expense?.title ?? '');
  const [amount, setAmount] = useState(expense ? String(expense.amount) : '');
  const [currency, setCurrency] = useState<Currency>(expense?.currency ?? defaultCurrency);
  const [category, setCategory] = useState(expense?.category ?? 'general');
  const [paidBy, setPaidBy] = useState<string>(expense?.paid_by_member_id ?? (members[0]?.id || ''));
  const [splitType, setSplitType] = useState<SplitType>(expense?.split_type ?? 'equal');
  const [selectedMembers, setSelectedMembers] = useState<string[]>(
    expense ? (expense.expense_splits ?? []).map((s) => s.member_id) : members.map((m) => m.id)
  );
  const [customValues, setCustomValues] = useState<Record<string, string>>(
    expense ? initialCustomValues(expense) : {}
  );
  const [repeat, setRepeat] = useState<'' | RecurrenceFrequency>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!paidBy && members.length > 0) setPaidBy(members[0].id);
  }, [members, paidBy]);

  const numericAmount = parseFloat(amount) || 0;

  const toggleMember = (id: string) => {
    setSelectedMembers((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!title.trim() || numericAmount <= 0 || (!fromFund && !paidBy)) {
      setError('Completá descripción, monto válido y quién pagó.');
      return;
    }
    if (!Number.isFinite(numericAmount)) {
      setError('El monto no es válido.');
      return;
    }
    if (fromFund && !fundCurrencies.includes(currency)) {
      setError(`No hay aportes al fondo común en ${currency}. Registrá un aporte primero.`);
      return;
    }
    if (repeat && fromFund) {
      setError('Un gasto recurrente tiene que tener un pagador. Desmarcá "Pagado desde el fondo común".');
      return;
    }

    let splitsPayload: {
      member_id: string;
      amount_owed: number;
      percentage?: number | null;
      shares?: number | null;
    }[] = [];

    if (splitType === 'equal') {
      if (selectedMembers.length === 0) {
        setError('Seleccioná al menos un participante.');
        return;
      }
      splitsPayload = splitEqually(numericAmount, selectedMembers);
    } else if (splitType === 'exact') {
      const entries = members
        .map((m) => ({ member_id: m.id, value: parseFloat(customValues[m.id] || '0') || 0 }))
        .filter((e) => e.value > 0);
      if (entries.length === 0) {
        setError('Asigná un monto a al menos un participante.');
        return;
      }
      const sumCents = entries.reduce((acc, e) => acc + Math.round(e.value * 100), 0);
      if (sumCents !== Math.round(numericAmount * 100)) {
        setError(
          `La suma de los montos (${CURRENCY_SYMBOLS[currency]} ${(sumCents / 100).toFixed(2)}) no coincide con el total (${CURRENCY_SYMBOLS[currency]} ${numericAmount.toFixed(2)}).`
        );
        return;
      }
      splitsPayload = entries.map((e) => ({
        member_id: e.member_id,
        amount_owed: Math.round(e.value * 100) / 100,
      }));
    } else if (splitType === 'percentage') {
      const entries = members
        .map((m) => ({ member_id: m.id, percentage: parseFloat(customValues[m.id] || '0') || 0 }))
        .filter((e) => e.percentage > 0);
      const pctSumHundredths = entries.reduce((acc, e) => acc + Math.round(e.percentage * 100), 0);
      if (pctSumHundredths !== 10000) {
        setError(
          `Los porcentajes suman ${(pctSumHundredths / 100).toFixed(2)}%. Deben sumar exactamente 100%.`
        );
        return;
      }
      splitsPayload = splitByPercentage(numericAmount, entries);
    } else {
      // Partes: cada persona con partes > 0 paga proporcional a sus partes.
      const entries = members
        .map((m) => ({ member_id: m.id, shares: parseFloat(customValues[m.id] || '0') || 0 }))
        .filter((e) => e.shares > 0);
      if (entries.length === 0) {
        setError('Asigná al menos una parte a alguien.');
        return;
      }
      splitsPayload = splitByShares(numericAmount, entries);
    }

    setLoading(true);
    try {
      if (expense) {
        // Editar: actualiza el gasto y reemplaza sus partes en una sola transacción.
        const { error: updateError } = await supabase.rpc('update_expense_with_splits', {
          p_expense_id: expense.id,
          p_title: title.trim(),
          p_amount: numericAmount,
          p_currency: currency,
          p_paid_by_member_id: fromFund ? null : paidBy,
          p_split_type: splitType,
          p_splits: splitsPayload,
          p_paid_from_fund: fromFund,
          p_category: category,
        });
        if (updateError) throw updateError;
        onSuccess();
        onClose();
        return;
      }

      // Una sola llamada: el gasto y sus splits se guardan en una transacción.
      const { error: rpcError } = await supabase.rpc('create_expense_with_splits', {
        p_group_id: groupId,
        p_title: title.trim(),
        p_amount: numericAmount,
        p_currency: currency,
        p_paid_by_member_id: fromFund ? null : paidBy,
        p_split_type: splitType,
        p_splits: splitsPayload,
        p_paid_from_fund: fromFund,
        p_category: category,
      });
      if (rpcError) throw rpcError;

      // Si es recurrente, se guarda la plantilla para las próximas fechas.
      if (repeat) {
        const { error: recError } = await supabase.from('recurring_expenses').insert({
          group_id: groupId,
          title: title.trim(),
          amount: numericAmount,
          currency,
          paid_by_member_id: paidBy,
          category,
          split_type: splitType,
          splits: splitsPayload,
          frequency: repeat,
          next_run: nextRunDate(repeat),
        });
        if (recError) throw recError;
      }

      onSuccess();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al guardar el gasto');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-[#0E121B] border border-white/10 rounded-3xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-bold text-white">{editing ? 'Editar gasto' : 'Nuevo gasto'}</h2>
          <button
            onClick={onClose}
            className="p-2 rounded-full bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">¿Qué se pagó?</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Carne y carbón, Nafta, Cena..."
              className="w-full px-4 py-3 rounded-2xl bg-white/[0.04] border border-white/10 text-white placeholder:text-slate-500 focus:outline-none focus:border-lime-300"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Moneda</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as Currency)}
                className="w-full px-3 py-3 rounded-2xl bg-[#161B26] border border-white/10 text-white font-mono text-sm focus:outline-none focus:border-lime-300"
              >
                <option value="UYU">UYU ($)</option>
                <option value="USD">USD (US$)</option>
                <option value="ARS">ARS ($)</option>
                <option value="EUR">EUR (€)</option>
              </select>
            </div>
            <div className="col-span-2">
              <label className="block text-xs text-slate-400 mb-1.5">Monto total</label>
              <input
                type="number"
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full px-4 py-3 rounded-2xl bg-white/[0.04] border border-white/10 text-white font-mono text-lg font-bold focus:outline-none focus:border-lime-300"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Categoría</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-3 rounded-2xl bg-[#161B26] border border-white/10 text-white text-sm focus:outline-none focus:border-lime-300"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </div>
            {!editing && (
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Repetir</label>
                <select
                  value={repeat}
                  onChange={(e) => setRepeat(e.target.value as '' | RecurrenceFrequency)}
                  className="w-full px-3 py-3 rounded-2xl bg-[#161B26] border border-white/10 text-white text-sm focus:outline-none focus:border-lime-300"
                >
                  <option value="">No se repite</option>
                  <option value="semanal">Cada semana</option>
                  <option value="mensual">Cada mes</option>
                </select>
              </div>
            )}
          </div>

          <div>
            <label className="flex items-center gap-2 text-xs text-amber-300 mb-2 cursor-pointer">
              <input
                type="checkbox"
                checked={fromFund}
                onChange={(e) => setFromFund(e.target.checked)}
                className="accent-amber-300"
              />
              Pagado desde el fondo común
            </label>
            <label className="block text-xs text-slate-400 mb-1.5">Pagado por</label>
            <select
              value={paidBy}
              disabled={fromFund}
              onChange={(e) => setPaidBy(e.target.value)}
              className="w-full px-4 py-3 rounded-2xl bg-[#161B26] border border-white/10 text-white text-sm focus:outline-none focus:border-lime-300 disabled:opacity-40"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.display_name} {m.is_guest ? '(Invitado)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Cómo se divide</label>
            <div className="grid grid-cols-4 gap-1.5 p-1 rounded-2xl bg-white/[0.03] border border-white/10">
              {SPLIT_OPTIONS.map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setSplitType(value)}
                  className={`py-2 px-2 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1 transition ${
                    splitType === value ? 'bg-lime-300 text-slate-950' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
            {members.map((m) => {
              const isSelected = selectedMembers.includes(m.id);
              const equalShare =
                splitType === 'equal' && isSelected && selectedMembers.length > 0
                  ? numericAmount / selectedMembers.length
                  : 0;

              return (
                <div
                  key={m.id}
                  className="flex items-center justify-between p-3 rounded-2xl bg-white/[0.03] border border-white/5"
                >
                  <div className="flex items-center gap-2.5">
                    {splitType === 'equal' && (
                      <button
                        type="button"
                        onClick={() => toggleMember(m.id)}
                        className={`w-5 h-5 rounded-md flex items-center justify-center border transition ${
                          isSelected
                            ? 'bg-lime-300 border-lime-300 text-slate-950'
                            : 'border-white/20 bg-transparent'
                        }`}
                      >
                        {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </button>
                    )}
                    <span className="text-sm font-medium text-white">{m.display_name}</span>
                    {m.is_guest && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-slate-400">
                        Invitado
                      </span>
                    )}
                  </div>

                  {splitType === 'equal' ? (
                    <span className="font-mono text-xs text-slate-300">
                      {CURRENCY_SYMBOLS[currency]} {equalShare.toFixed(2)}
                    </span>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        step={splitType === 'shares' ? '1' : '0.01'}
                        placeholder="0"
                        value={customValues[m.id] || ''}
                        onChange={(e) =>
                          setCustomValues({ ...customValues, [m.id]: e.target.value })
                        }
                        className="w-24 px-2.5 py-1.5 rounded-xl bg-black/40 border border-white/10 text-right font-mono text-xs text-white focus:outline-none focus:border-lime-300"
                      />
                      <span className="text-xs text-slate-400 font-mono">
                        {splitType === 'percentage' ? '%' : splitType === 'shares' ? 'partes' : CURRENCY_SYMBOLS[currency]}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {error && (
            <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-2xl bg-lime-300 hover:bg-lime-200 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                {repeat && <Repeat className="w-4 h-4" />}
                {editing ? 'Guardar cambios' : 'Guardar gasto'}
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
