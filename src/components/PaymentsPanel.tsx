'use client';

import { useEffect, useState } from 'react';
import { Currency, GroupMember, Payment } from '@/types';
import { CURRENCIES, formatMoney } from '@/lib/settlement';
import { Banknote, Trash2 } from 'lucide-react';

export interface PaymentPrefill {
  from: string;
  to: string;
  amount: number;
  currency: Currency;
}

interface Props {
  members: GroupMember[];
  payments: Payment[];
  defaultCurrency: Currency;
  prefill: PaymentPrefill | null;
  onAdd: (p: Omit<Payment, 'id' | 'group_id' | 'created_at' | 'paid_at'>) => Promise<void>;
  onRemove: (p: Payment) => Promise<void>;
}

export default function PaymentsPanel({ members, payments, defaultCurrency, prefill, onAdd, onRemove }: Props) {
  const [from, setFrom] = useState(members[0]?.id ?? '');
  const [to, setTo] = useState(members[1]?.id ?? members[0]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<Currency>(defaultCurrency);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nameOf = (id: string) => members.find((m) => m.id === id)?.display_name ?? 'Miembro eliminado';

  // Los miembros pueden llegar después de montar el panel: si los campos quedaron vacíos,
  // se completan con las dos primeras personas (lo que muestra el selector).
  useEffect(() => {
    if (!from && members[0]) setFrom(members[0].id);
    if (!to && (members[1] ?? members[0])) setTo((members[1] ?? members[0]).id);
  }, [members, from, to]);

  // Al tocar "Saldar" en una deuda, el formulario se llena con esos datos.
  useEffect(() => {
    if (!prefill) return;
    setFrom(prefill.from);
    setTo(prefill.to);
    setAmount(String(prefill.amount));
    setCurrency(prefill.currency);
    setError(null);
  }, [prefill]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = parseFloat(amount);
    if (!from || !to || from === to) return setError('Elegí dos personas distintas.');
    if (!Number.isFinite(value) || value <= 0) return setError('Ingresá un monto válido.');
    setSaving(true);
    setError(null);
    await onAdd({
      from_member_id: from,
      to_member_id: to,
      amount: Math.round(value * 100) / 100,
      currency,
      note: note.trim() || null,
    }).catch((err: unknown) => setError(err instanceof Error ? err.message : 'No se pudo registrar el pago'));
    setSaving(false);
    setAmount('');
    setNote('');
  };

  return (
    <div className="p-5 rounded-3xl bg-white/[0.03] border border-white/10 space-y-4">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
        <Banknote className="w-4 h-4 text-lime-300" />
        Pagos entre miembros
      </div>

      <form onSubmit={submit} className="grid grid-cols-2 gap-2">
        <select value={from} onChange={(e) => setFrom(e.target.value)} className="px-3 py-2 rounded-xl bg-[#161B26] border border-white/10 text-xs text-white" aria-label="Quién paga">
          {members.map((m) => <option key={m.id} value={m.id}>{m.display_name}</option>)}
        </select>
        <select value={to} onChange={(e) => setTo(e.target.value)} className="px-3 py-2 rounded-xl bg-[#161B26] border border-white/10 text-xs text-white" aria-label="A quién le paga">
          {members.map((m) => <option key={m.id} value={m.id}>{m.display_name}</option>)}
        </select>
        <div className="flex gap-2">
          <select value={currency} onChange={(e) => setCurrency(e.target.value as Currency)} className="px-2 py-2 rounded-xl bg-[#161B26] border border-white/10 text-xs font-mono text-white" aria-label="Moneda">
            {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <input
            type="number"
            step="0.01"
            min="0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Monto"
            className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs font-mono text-white focus:outline-none focus:border-lime-300"
          />
        </div>
        <input
          type="text"
          maxLength={200}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Nota (opcional)"
          className="px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-lime-300"
        />
        <button
          type="submit"
          disabled={saving}
          className="col-span-2 py-2.5 rounded-xl bg-lime-300 hover:bg-lime-200 text-slate-950 text-xs font-bold disabled:opacity-50 transition"
        >
          Registrar pago
        </button>
        {error && <p className="col-span-2 text-[11px] text-rose-300">{error}</p>}
      </form>

      {payments.length > 0 && (
        <ul className="space-y-2 pt-2 border-t border-white/5">
          {payments.slice(0, 10).map((p) => (
            <li key={p.id} className="text-xs text-slate-300 flex items-center justify-between gap-2">
              <span>
                <span className="font-semibold text-white">{nameOf(p.from_member_id)}</span> le pagó a{' '}
                <span className="font-semibold text-white">{nameOf(p.to_member_id)}</span>{' '}
                <span className="font-mono text-emerald-300">{formatMoney(Number(p.amount), p.currency)}</span>
                {p.note && <span className="text-slate-500"> · {p.note}</span>}
              </span>
              <button
                onClick={() => onRemove(p)}
                className="p-1 rounded text-slate-600 hover:text-rose-400 transition shrink-0"
                title="Quitar pago"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
