'use client';

import { useState } from 'react';
import { Currency, GroupMember } from '@/types';
import { formatMoney } from '@/lib/settlement';
import { Users, UserPlus, Trash2 } from 'lucide-react';

interface Props {
  members: GroupMember[];
  balancesByCurrency: Record<Currency, Record<string, number>>;
  activeCurrencies: Currency[];
  onAddGuest: (name: string) => Promise<void>;
  onRemoveGuest: (member: GroupMember) => Promise<void>;
}

export default function MembersPanel({
  members,
  balancesByCurrency,
  activeCurrencies,
  onAddGuest,
  onRemoveGuest,
}: Props) {
  const [guestName, setGuestName] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestName.trim()) return;
    await onAddGuest(guestName.trim());
    setGuestName('');
  };

  return (
    <div className="p-5 rounded-3xl bg-white/[0.03] border border-white/10 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
          <Users className="w-4 h-4 text-lime-300" />
          Participantes ({members.length})
        </div>

        <form onSubmit={submit} className="flex gap-2">
          <input
            type="text"
            placeholder="Agregar invitado sin cuenta..."
            value={guestName}
            onChange={(e) => setGuestName(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-black/40 border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-lime-300"
          />
          <button
            type="submit"
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-lime-300 flex items-center gap-1 transition"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Sumar
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
        {members.map((m) => (
          <div key={m.id} className="p-3 rounded-2xl bg-black/30 border border-white/5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-sm text-white truncate">{m.display_name}</span>
              <div className="flex items-center gap-1.5">
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full ${
                    m.is_guest ? 'bg-white/10 text-slate-400' : 'bg-lime-300/15 text-lime-300'
                  }`}
                >
                  {m.is_guest ? 'Invitado' : 'Cuenta'}
                </span>
                {m.is_guest && (
                  <button
                    onClick={() => onRemoveGuest(m)}
                    className="p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition"
                    title="Quitar invitado"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="mt-2 space-y-0.5">
              {activeCurrencies.map((curr) => {
                const net = balancesByCurrency[curr][m.id] || 0;
                if (Math.abs(net) < 0.005) return null;
                return (
                  <div
                    key={curr}
                    className={`text-xs font-mono font-semibold ${net > 0 ? 'text-emerald-400' : 'text-rose-400'}`}
                  >
                    {net > 0 ? `Le deben ${formatMoney(net, curr)}` : `Debe ${formatMoney(Math.abs(net), curr)}`}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
