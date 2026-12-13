'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { KeyRound, Loader2, X } from 'lucide-react';

interface Props {
  title: string;
  description: string;
  submitLabel: string;
  onDone: () => void;
  onCancel?: () => void;
}

/**
 * Elige una contraseña nueva para la sesión actual.
 * Se usa al volver del enlace de "olvidé mi contraseña" y desde "Cambiar contraseña".
 */
export default function PasswordForm({ title, description, submitLabel, onDone, onCancel }: Props) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 6) return setError('La contraseña tiene que tener al menos 6 caracteres.');
    if (password !== confirm) return setError('Las contraseñas no coinciden.');

    setLoading(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (updateError) return setError(updateError.message);

    setSaved(true);
    setPassword('');
    setConfirm('');
    setTimeout(onDone, 1200);
  };

  const inputClass =
    'w-full px-4 py-3 rounded-2xl bg-white/[0.04] border border-white/10 text-white placeholder:text-slate-500 focus:outline-none focus:border-lime-300 transition';

  return (
    <div className="w-full max-w-md bg-[#0E121B] border border-white/10 rounded-3xl p-7 shadow-2xl relative">
      {onCancel && (
        <button
          onClick={onCancel}
          className="absolute top-4 right-4 p-2 rounded-full bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition"
          aria-label="Cerrar"
        >
          <X className="w-4 h-4" />
        </button>
      )}
      <div className="w-11 h-11 rounded-2xl bg-lime-300/15 border border-lime-300/30 flex items-center justify-center mb-4">
        <KeyRound className="w-5 h-5 text-lime-300" />
      </div>
      <h2 className="text-xl font-bold text-white mb-1.5">{title}</h2>
      <p className="text-sm text-slate-400 mb-6">{description}</p>

      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">Nueva contraseña</label>
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Mínimo 6 caracteres"
            className={inputClass}
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">Repetila</label>
          <input
            type="password"
            required
            minLength={6}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            className={inputClass}
          />
        </div>

        {error && (
          <div className="p-3.5 rounded-2xl text-xs border bg-rose-500/10 border-rose-500/30 text-rose-300">{error}</div>
        )}
        {saved && (
          <div className="p-3.5 rounded-2xl text-xs border bg-emerald-500/10 border-emerald-500/30 text-emerald-300">
            Listo, la contraseña quedó actualizada.
          </div>
        )}

        <button
          type="submit"
          disabled={loading || saved}
          className="w-full py-3.5 rounded-2xl bg-lime-300 hover:bg-lime-200 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition disabled:opacity-50"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : submitLabel}
        </button>
      </form>
    </div>
  );
}
