'use client';

import { useState } from 'react';
import { Currency, FundContribution, GroupMember } from '@/types';
import { CURRENCIES, formatMoney } from '@/lib/settlement';
import { PiggyBank, Trash2 } from 'lucide-react';

interface Props {
  members: GroupMember[];
  contributions: FundContribution[];
  fund: Record<Currency, { contributed: number; spent: number; available: number }>;
  defaultCurrency: Currency;
  onAdd: (memberId: string, amount: number, currency: Currency) => Promise<void>;
  onRemove: (c: FundContribution) => Promise<void>;
}

export default function FundPanel({ members, contributions, fund, defaultCurrency, onAdd, onRemove }: Props) {
  const [memberId, setMemberId] = useState<string>('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<Currency>(defaultCurrency);

  const nameOf = (id: string) => members.find((m) => m.id === id)?.display_name ?? 'Miembro eliminado';
  const activeCurrencies = CURRENCIES.filter((c) => fund[c].contributed > 0 || fund[c].spent > 0);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = parseFloat(amount);
    const chosen = memberId || members[0]?.id;
    if (!chosen || !(value > 0)) return;
    await onAdd(chosen, value, currency);
    setAmount('');
  };

  return (
    <div className="p-5 rounded-3xl bg-amber-400/[0.04] border border-amber-300/20 space-y-4">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
        <PiggyBank className="w-4 h-4" />
        Fondo común
      </div>

      {activeCurrencies.length === 0 ? (
        <p className="text-xs text-slate-400">
          Todavía no hay aportes. Registrá cuánto puso cada uno para poder pagar gastos desde el fondo.
        </p>
      ) : (
        <div className="space-y-1.5">
          {activeCurrencies.map((c) => (
            <div key={c} className="grid grid-cols-3 gap-2 text-xs font-mono">
              <div className="text-slate-400">Aportado {formatMoney(fund[c].contributed, c)}</div>
              <div className="text-slate-400">Gastado {formatMoney(fund[c].spent, c)}</div>
              <div className={fund[c].available < 0 ? 'text-rose-400 font-bold' : 'text-amber-300 font-bold'}>
                Disponible {formatMoney(fund[c].available, c)}
              </div>
            </div>
          ))}
        </div>
      )}

      <form onSubmit={submit} className="flex flex-wrap gap-2">
        <select
          value={memberId || members[0]?.id || ''}
          onChange={(e) => setMemberId(e.target.value)}
          className="px-3 py-2 rounded-xl bg-[#161B26] border border-white/10 text-xs text-white"
        >
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.display_name}
            </option>
          ))}
        </select>
        <input
          type="number"
          step="0.01"
          placeholder="Monto"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="w-28 px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs font-mono text-white focus:outline-none focus:border-amber-300"
        />
        <select
          value={currency}
          onChange={(e) => setCurrency(e.target.value as Currency)}
          className="px-3 py-2 rounded-xl bg-[#161B26] border border-white/10 text-xs font-mono text-white"
        >
          {CURRENCIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <button type="submit" className="px-3 py-2 rounded-xl bg-amber-300 text-slate-950 text-xs font-bold">
          Registrar aporte
        </button>
      </form>

      {contributions.length > 0 && (
        <div className="space-y-1.5">
          {contributions.map((c) => (
            <div key={c.id} className="flex items-center justify-between text-xs p-2 rounded-xl bg-black/30">
              <span className="text-slate-200">
                {nameOf(c.member_id)} aportó <span className="font-mono text-amber-300">{formatMoney(c.amount, c.currency)}</span>
              </span>
              <button
                onClick={() => onRemove(c)}
                className="p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition"
                title="Quitar aporte"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
