'use client';

import { useState } from 'react';
import { Currency, Group, Settlement } from '@/types';
import { formatMoney } from '@/lib/settlement';
import { categoryLabel } from '@/lib/categories';
import { ArrowRightLeft, Copy, Check, Plus, Wallet, BarChart3 } from 'lucide-react';

interface HeaderProps {
  group: Group;
  copied: boolean;
  onCopy: () => void;
  onAddExpense: () => void;
  canDelete: boolean;
  onDelete: () => void;
}

export function GroupHeader({ group, copied, onCopy, onAddExpense, canDelete, onDelete }: HeaderProps) {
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
      <div className="flex items-center gap-2">
        {canDelete && (
          <button
            onClick={onDelete}
            className="px-4 py-3.5 rounded-2xl border border-rose-500/30 text-rose-300 text-xs font-semibold hover:bg-rose-500/10 transition"
          >
            Eliminar grupo
          </button>
        )}
        <button
          onClick={onAddExpense}
          className="px-5 py-3.5 rounded-2xl bg-lime-300 hover:bg-lime-200 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 shadow-[0_0_30px_rgba(190,242,100,0.25)] transition"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          Cargar gasto
        </button>
      </div>
    </div>
  );
}

export interface PersonShare {
  name: string;
  amount: number;
}

interface SummaryProps {
  defaultCurrency: Currency;
  totalsByCurrency: Record<Currency, number>;
  activeCurrencies: Currency[];
  settlements: Settlement[];
  pairwise: Settlement[];
  byCategory: Record<Currency, Record<string, number>>;
  perMember: Record<Currency, PersonShare[]>;
  onSettle: (s: Settlement) => void;
}

export function GroupSummary({
  defaultCurrency,
  totalsByCurrency,
  activeCurrencies,
  settlements,
  pairwise,
  byCategory,
  perMember,
  onSettle,
}: SummaryProps) {
  const [simplified, setSimplified] = useState(true);
  const [chartCurrency, setChartCurrency] = useState<Currency | null>(null);
  const shown = simplified ? settlements : pairwise;
  const currency = chartCurrency ?? activeCurrencies[0] ?? defaultCurrency;

  const categories = Object.entries(byCategory[currency] ?? {}).sort((a, b) => b[1] - a[1]);
  const topCategory = categories[0]?.[1] ?? 0;
  const people = perMember[currency] ?? [];
  const topPerson = people[0]?.amount ?? 0;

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
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
            <ArrowRightLeft className="w-4 h-4" />
            Cómo saldar las cuentas
          </div>
          <div className="flex text-[10px] rounded-lg bg-black/40 p-0.5">
            <button
              onClick={() => setSimplified(true)}
              className={`px-2 py-1 rounded-md ${simplified ? 'bg-emerald-300 text-slate-950 font-bold' : 'text-slate-400'}`}
            >
              Simplificadas
            </button>
            <button
              onClick={() => setSimplified(false)}
              className={`px-2 py-1 rounded-md ${!simplified ? 'bg-emerald-300 text-slate-950 font-bold' : 'text-slate-400'}`}
            >
              Por pares
            </button>
          </div>
        </div>
        {shown.length === 0 ? (
          <p className="text-xs text-slate-400">¡Todo al día! Nadie le debe nada a nadie.</p>
        ) : (
          <div className="space-y-2">
            {shown.map((s, idx) => (
              <div key={idx} className="p-2.5 rounded-2xl bg-black/40 border border-white/5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold text-rose-300">{s.from.display_name}</span>
                  <span className="text-slate-400"> le paga a </span>
                  <span className="font-bold text-emerald-300">{s.to.display_name}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-white">{formatMoney(s.amount, s.currency)}</span>
                  <button
                    onClick={() => onSettle(s)}
                    className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-white font-semibold"
                  >
                    Saldar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {activeCurrencies.length > 0 && (
        <div className="p-5 rounded-3xl bg-white/[0.03] border border-white/10 space-y-4 md:col-span-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
              <BarChart3 className="w-4 h-4 text-lime-300" />
              Gastos por categoría y persona
            </div>
            {activeCurrencies.length > 1 && (
              <div className="flex gap-1">
                {activeCurrencies.map((c) => (
                  <button
                    key={c}
                    onClick={() => setChartCurrency(c)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-mono ${
                      currency === c ? 'bg-lime-300 text-slate-950 font-bold' : 'bg-white/5 text-slate-400'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <div className="text-[11px] text-slate-500 uppercase tracking-wider">Por categoría</div>
              {categories.length === 0 && <p className="text-xs text-slate-500">Sin datos.</p>}
              {categories.map(([cat, amount]) => (
                <Bar key={cat} label={categoryLabel(cat)} value={amount} max={topCategory} money={formatMoney(amount, currency)} />
              ))}
            </div>
            <div className="space-y-2">
              <div className="text-[11px] text-slate-500 uppercase tracking-wider">Lo que le tocó a cada uno</div>
              {people.length === 0 && <p className="text-xs text-slate-500">Sin datos.</p>}
              {people.map((p) => (
                <Bar key={p.name} label={p.name} value={p.amount} max={topPerson} money={formatMoney(p.amount, currency)} />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Bar({ label, value, max, money }: { label: string; value: number; max: number; money: string }) {
  const pct = max > 0 ? Math.max(4, Math.round((value / max) * 100)) : 0;
  return (
    <div>
      <div className="flex justify-between text-xs mb-1">
        <span className="text-slate-300">{label}</span>
        <span className="font-mono text-slate-400">{money}</span>
      </div>
      <div className="h-2 rounded-full bg-black/40 overflow-hidden">
        <div className="h-full rounded-full bg-lime-300" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
