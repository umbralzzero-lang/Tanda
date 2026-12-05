'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Sparkles, ArrowRight, Loader2, ShieldCheck } from 'lucide-react';

export default function AuthView() {
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage(null);

    try {
      if (isSignUp) {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: fullName || email.split('@')[0] },
          },
        });
        if (error) throw error;
        setMessage({
          type: 'success',
          text: '¡Cuenta creada! Revisá tu correo si tenés confirmación activa o iniciá sesión.',
        });
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
      }
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : 'Error de autenticación';
      setMessage({ type: 'error', text: errorMessage });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute top-[-15%] left-[-10%] w-[420px] h-[420px] bg-lime-400/10 rounded-full blur-[130px] pointer-events-none" />
      <div className="absolute bottom-[-15%] right-[-10%] w-[420px] h-[420px] bg-emerald-400/10 rounded-full blur-[130px] pointer-events-none" />

      <div className="w-full max-w-md bg-white/[0.03] border border-white/10 backdrop-blur-2xl rounded-3xl p-8 shadow-2xl relative z-10">
        <div className="flex items-center gap-2.5 mb-6">
          <div className="w-10 h-10 rounded-2xl bg-lime-300 text-slate-950 flex items-center justify-center font-black text-xl shadow-[0_0_25px_rgba(190,242,100,0.4)]">
            V
          </div>
          <div>
            <span className="text-xl font-bold tracking-tight text-white">VeloPay</span>
            <span className="ml-2 text-[10px] uppercase tracking-widest px-2 py-0.5 rounded-full bg-lime-300/15 text-lime-300 border border-lime-300/30">
              2027
            </span>
          </div>
        </div>

        <h1 className="text-2xl font-bold text-white mb-1.5">
          {isSignUp ? 'Creá tu cuenta gratis' : 'Bienvenido de nuevo'}
        </h1>
        <p className="text-sm text-slate-400 mb-6">
          Dividí viajes, asados y juntadas sin planillas ni discusiones.
        </p>

        <form onSubmit={handleAuth} className="space-y-4">
          {isSignUp && (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Tu nombre o apodo</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ej. Matías"
                className="w-full px-4 py-3 rounded-2xl bg-white/[0.04] border border-white/10 text-white placeholder:text-slate-500 focus:outline-none focus:border-lime-300 transition"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="vos@ejemplo.com"
              className="w-full px-4 py-3 rounded-2xl bg-white/[0.04] border border-white/10 text-white placeholder:text-slate-500 focus:outline-none focus:border-lime-300 transition"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Contraseña</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mínimo 6 caracteres"
              className="w-full px-4 py-3 rounded-2xl bg-white/[0.04] border border-white/10 text-white placeholder:text-slate-500 focus:outline-none focus:border-lime-300 transition"
            />
          </div>

          {message && (
            <div
              className={`p-3.5 rounded-2xl text-xs border ${
                message.type === 'error'
                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                  : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              }`}
            >
              {message.text}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 px-5 rounded-2xl bg-lime-300 hover:bg-lime-200 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition shadow-[0_0_30px_rgba(190,242,100,0.25)] disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <span>{isSignUp ? 'Registrarme' : 'Entrar a mis grupos'}</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-white/10 flex items-center justify-between text-xs text-slate-400">
          <span>{isSignUp ? '¿Ya tenés cuenta?' : '¿Primera vez acá?'}</span>
          <button
            type="button"
            onClick={() => {
              setIsSignUp(!isSignUp);
              setMessage(null);
            }}
            className="text-lime-300 font-semibold hover:underline flex items-center gap-1"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {isSignUp ? 'Iniciar sesión' : 'Crear cuenta'}
          </button>
        </div>

        <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          <span>Autenticación segura con Supabase</span>
        </div>
      </div>
    </div>
  );
}
