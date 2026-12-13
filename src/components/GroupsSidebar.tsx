'use client';

import { useState } from 'react';
import { Currency, Group } from '@/types';
import { Plus } from 'lucide-react';

interface Props {
  groups: Group[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onCreate: (name: string, emoji: string, currency: Currency) => Promise<void>;
  onJoin: (code: string) => Promise<void>;
}

export default function GroupsSidebar({ groups, selectedId, onSelect, onCreate, onJoin }: Props) {
  const [showNew, setShowNew] = useState(false);
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('🔥');
  const [currency, setCurrency] = useState<Currency>('UYU');
  const [code, setCode] = useState('');

  const submitCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await onCreate(name.trim(), emoji, currency);
    setName('');
    setShowNew(false);
  };

  const submitJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    await onJoin(code.trim());
    setCode('');
  };

  return (
    <aside className="lg:col-span-4 space-y-4">
      <div className="p-5 rounded-3xl bg-white/[0.03] border border-white/10">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">Tus Grupos</h2>
          <button
            onClick={() => setShowNew(!showNew)}
            className="px-3 py-1.5 rounded-xl bg-lime-300 text-slate-950 text-xs font-bold flex items-center gap-1 hover:bg-lime-200 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            Nuevo
          </button>
        </div>

        {showNew && (
          <form onSubmit={submitCreate} className="mb-4 p-4 rounded-2xl bg-black/40 border border-lime-300/30 space-y-3">
            <div className="flex gap-2">
              <input
                type="text"
                value={emoji}
                onChange={(e) => setEmoji(e.target.value)}
                className="w-12 text-center rounded-xl bg-white/5 border border-white/10 text-lg"
                maxLength={2}
              />
              <input
                type="text"
                required
                placeholder="Ej. Viaje a Rocha, Asado..."
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="flex-1 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-sm text-white focus:outline-none focus:border-lime-300"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as Currency)}
                className="px-3 py-2 rounded-xl bg-[#161B26] border border-white/10 text-xs font-mono text-white"
              >
                <option value="UYU">UYU ($)</option>
                <option value="USD">USD (US$)</option>
                <option value="ARS">ARS (AR$)</option>
                <option value="EUR">EUR (€)</option>
              </select>
              <button type="submit" className="px-4 py-2 rounded-xl bg-lime-300 text-slate-950 text-xs font-bold">
                Crear grupo
              </button>
            </div>
          </form>
        )}

        <div className="space-y-2">
          {groups.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              Todavía no tenés grupos. Creá uno arriba o unite con un código.
            </p>
          ) : (
            groups.map((g) => (
              <button
                key={g.id}
                onClick={() => onSelect(g.id)}
                className={`w-full p-3.5 rounded-2xl flex items-center justify-between text-left transition border ${
                  selectedId === g.id
                    ? 'bg-lime-300/10 border-lime-300/40 text-white'
                    : 'bg-white/[0.02] border-transparent hover:bg-white/[0.05] text-slate-300'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="text-2xl">{g.emoji}</span>
                  <div>
                    <div className="font-semibold text-sm">{g.name}</div>
                    <div className="text-[11px] font-mono text-slate-400">Base: {g.default_currency}</div>
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      <form onSubmit={submitJoin} className="p-4 rounded-3xl bg-white/[0.03] border border-white/10 flex gap-2">
        <input
          type="text"
          placeholder="Código de invitación..."
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="flex-1 px-3.5 py-2.5 rounded-2xl bg-black/40 border border-white/10 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-lime-300"
        />
        <button type="submit" className="px-4 py-2.5 rounded-2xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition">
          Unirme
        </button>
      </form>
    </aside>
  );
}
