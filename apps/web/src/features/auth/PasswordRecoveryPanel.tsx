import { useState, type FormEvent } from 'react';
import { supabase } from '../../lib/supabase';

export function PasswordRecoveryPanel({ onComplete }: { onComplete: () => void }) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);

    if (!supabase || password !== confirmation) {
      setMessage('確認用パスワードが一致しません。');
      return;
    }

    setIsSubmitting(true);
    const { error } = await supabase.auth.updateUser({ password });
    setIsSubmitting(false);

    if (error) {
      setMessage('パスワードを更新できませんでした。再設定リンクをもう一度取得してください。');
      return;
    }

    onComplete();
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#070a12] px-5 text-slate-100">
      <form onSubmit={(event) => void handleSubmit(event)} className="w-full max-w-md border border-white/10 bg-[#0b101c] p-5">
        <p className="font-mono text-[10px] tracking-[0.2em] text-cyan-300">PASSWORD RECOVERY</p>
        <h1 className="mt-3 text-2xl font-semibold">新しいパスワードを設定</h1>
        <p className="mt-2 text-sm leading-6 text-slate-400">8文字以上の新しいパスワードを入力してください。</p>

        <label className="mt-6 block">
          <span className="mb-2 block font-mono text-[10px] tracking-wider text-slate-500">新しいパスワード</span>
          <input
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="min-h-12 w-full border border-white/15 bg-[#03050a] px-3 py-2 text-base outline-none focus:border-cyan-300/70"
          />
        </label>

        <label className="mt-4 block">
          <span className="mb-2 block font-mono text-[10px] tracking-wider text-slate-500">確認</span>
          <input
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            className="min-h-12 w-full border border-white/15 bg-[#03050a] px-3 py-2 text-base outline-none focus:border-cyan-300/70"
          />
        </label>

        {message && <p role="alert" className="mt-4 text-sm text-rose-200">{message}</p>}

        <button
          type="submit"
          disabled={isSubmitting}
          className="mt-5 min-h-12 w-full bg-cyan-300 px-4 py-3 text-sm font-bold text-[#071018] disabled:bg-slate-700 disabled:text-slate-400"
        >
          {isSubmitting ? '更新中...' : 'パスワードを更新'}
        </button>
      </form>
    </main>
  );
}
