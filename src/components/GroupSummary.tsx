'use client';

import { Currency, Group, Settlement } from '@/types';
import { formatMoney } from '@/lib/settlement';
import { ArrowRightLeft, Copy, Check, Plus, Wallet } from 'lucide-react';

interface HeaderProps {
  group: Group;
  copied: boolean;
  onCopy: () => void;
  onAddExpense: () => void;
}

export function GroupHeader({ group, copied, onCopy, onAddExpense }: HeaderProps) {
  return (
    <div className="p-6 rounded-3xl bg-gradient-to-br from-white/[0.06] to-white/[0.02] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <div className="flex items-center gap-3">
          <span className="text-3xl">{group.emoji}</span>
          <h1 className="text-2xl font-bold text-white">{group.name}</h1>
        </div>
        <div className="mt-2 flex items-center gap-2 text-xs text-slate-400">
          <span>Código para compartir:</span>
          <button
            onClick={onCopy}
            className="px-2.5 py-1 rounded-lg bg-black/50 border border-white/10 font-mono text-lime-300 flex items-center gap-1.5 hover:border-lime-300/40 transition"
          >
            {group.invite_code}
            {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
          </button>
        </div>
      </div>
      <button
        onClick={onAddExpense}
        className="px-5 py-3.5 rounded-2xl bg-lime-300 hover:bg-lime-200 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 shadow-[0_0_30px_rgba(190,242,100,0.25)] transition"
      >
        <Plus className="w-4 h-4 stroke-[2.5]" />
        Cargar gasto
      </button>
    </div>
  );
}

interface SummaryProps {
  defaultCurrency: Currency;
  totalsByCurrency: Record<Currency, number>;
  activeCurrencies: Currency[];
  settlements: Settlement[];
}

export function GroupSummary({ defaultCurrency, totalsByCurrency, activeCurrencies, settlements }: SummaryProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="p-5 rounded-3xl bg-white/[0.03] border border-white/10 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
          <Wallet className="w-4 h-4 text-lime-300" />
          Total gastado en el grupo
        </div>
        {activeCurrencies.length === 0 ? (
          <p className="text-2xl font-mono font-bold text-slate-500">{formatMoney(0, defaultCurrency)}</p>
        ) : (
          <div className="space-y-1.5">
            {activeCurrencies.map((curr) => (
              <div key={curr} className="text-2xl font-mono font-bold text-white">
                {formatMoney(totalsByCurrency[curr], curr)}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="p-5 rounded-3xl bg-emerald-500/[0.05] border border-emerald-400/20 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
          <ArrowRightLeft className="w-4 h-4" />
          Cómo saldar las cuentas
        </div>
        {settlements.length === 0 ? (
          <p className="text-xs text-slate-400">¡Todo al día! Nadie le debe nada a nadie.</p>
        ) : (
          <div className="space-y-2">
            {settlements.map((s, idx) => (
              <div key={idx} className="p-2.5 rounded-2xl bg-black/40 border border-white/5 flex items-center justify-between text-xs">
                <div>
                  <span className="font-bold text-rose-300">{s.from.display_name}</span>
                  <span className="text-slate-400"> le paga a </span>
                  <span className="font-bold text-emerald-300">{s.to.display_name}</span>
                </div>
                <span className="font-mono font-bold text-white">{formatMoney(s.amount, s.currency)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
