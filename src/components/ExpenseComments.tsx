'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { ExpenseComment } from '@/types';
import { MessageSquare, Send, Trash2 } from 'lucide-react';

interface Props {
  expenseId: string;
  groupId: string;
  currentUserId: string;
  authorName: string;
}

export default function ExpenseComments({ expenseId, groupId, currentUserId, authorName }: Props) {
  const [comments, setComments] = useState<ExpenseComment[]>([]);
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const load = async () => {
    const { data, error: loadError } = await supabase
      .from('expense_comments')
      .select('*')
      .eq('expense_id', expenseId)
      .order('created_at');
    if (loadError) return setError(loadError.message);
    setComments(data || []);
  };

  useEffect(() => {
    load();
    // Cuando otra persona comenta, se ve sin recargar.
    const channel = supabase
      .channel(`comments-${expenseId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'expense_comments', filter: `expense_id=eq.${expenseId}` },
        () => load()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expenseId]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = body.trim();
    if (!text) return;
    setSending(true);
    setError(null);
    const { error: insertError } = await supabase.from('expense_comments').insert({
      expense_id: expenseId,
      group_id: groupId,
      user_id: currentUserId,
      author_name: authorName,
      body: text,
    });
    setSending(false);
    if (insertError) return setError(insertError.message);
    setBody('');
    load();
  };

  const remove = async (c: ExpenseComment) => {
    const { error: deleteError } = await supabase.from('expense_comments').delete().eq('id', c.id);
    if (deleteError) return setError(deleteError.message);
    load();
  };

  return (
    <div className="mt-3 space-y-2.5 pt-3 border-t border-white/5">
      <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
        <MessageSquare className="w-3.5 h-3.5" />
        Comentarios ({comments.length})
      </div>

      {comments.map((c) => (
        <div key={c.id} className="text-xs flex items-start justify-between gap-2">
          <div>
            <span className="font-semibold text-slate-200">{c.author_name}</span>
            <span className="text-slate-500"> · {new Date(c.created_at).toLocaleDateString('es-UY')}</span>
            <p className="text-slate-300 mt-0.5 whitespace-pre-wrap break-words">{c.body}</p>
          </div>
          {c.user_id === currentUserId && (
            <button
              onClick={() => remove(c)}
              className="p-1 rounded text-slate-600 hover:text-rose-400 transition shrink-0"
              title="Borrar mi comentario"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ))}

      <form onSubmit={send} className="flex gap-2">
        <input
          type="text"
          value={body}
          maxLength={500}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Escribí un comentario..."
          className="flex-1 px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-lime-300"
        />
        <button
          type="submit"
          disabled={sending || !body.trim()}
          className="px-3 rounded-xl bg-white/10 hover:bg-white/15 text-white disabled:opacity-40 transition"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
      {error && <p className="text-[11px] text-rose-300">{error}</p>}
    </div>
  );
}
