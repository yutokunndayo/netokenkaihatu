import { useState, type FormEvent } from 'react';
import { supabase } from '../../lib/supabase';

type AuthMode = 'sign-in' | 'sign-up' | 'forgot-password';

interface AuthPanelProps {
  configured: boolean;
  onOpenPreview: () => void;
}

export function AuthPanel({ configured, onOpenPreview }: AuthPanelProps) {
  const [mode, setMode] = useState<AuthMode>('sign-in');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);

  function changeMode(nextMode: AuthMode) {
    setMode(nextMode);
    setMessage(null);
    setIsError(false);
    setPassword('');
    setPasswordConfirmation('');
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    setIsError(false);

    if (!supabase) {
      setIsError(true);
      setMessage('Supabaseの接続情報がまだ設定されていません。');
      return;
    }

    if (mode === 'sign-up' && password !== passwordConfirmation) {
      setIsError(true);
      setMessage('確認用パスワードが一致しません。');
      return;
    }

    setIsSubmitting(true);

    try {
      if (mode === 'sign-in') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        return;
      }

      if (mode === 'sign-up') {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { display_name: displayName.trim() || 'Learner' },
            emailRedirectTo: window.location.origin,
          },
        });
        if (error) throw error;

        if (!data.session) {
          setMessage('確認メールを送信しました。メール内のリンクを開いて登録を完了してください。');
        }
        return;
      }

      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin,
      });
      if (error) throw error;
      setMessage('再設定メールを送信しました。メール内のリンクを開いてください。');
    } catch {
      setIsError(true);
      setMessage(
        mode === 'sign-in'
          ? 'メールアドレスまたはパスワードを確認してください。'
          : '処理を完了できませんでした。しばらく待ってから再度お試しください。',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  const title =
    mode === 'sign-in'
      ? '学習環境へログイン'
      : mode === 'sign-up'
        ? 'アカウントを作成'
        : 'パスワードを再設定';

  return (
    <main className="min-h-screen bg-[#070a12] px-5 py-8 text-slate-100">
      <div className="pointer-events-none fixed inset-0 bg-[linear-gradient(rgba(103,232,249,0.035)_1px,transparent_1px),linear-gradient(90deg,rgba(103,232,249,0.035)_1px,transparent_1px)] bg-[size:32px_32px]" />
      <div className="relative mx-auto w-full max-w-md">
        <header className="flex items-center gap-3 border-b border-white/10 pb-5">
          <div className="grid size-10 place-items-center border border-cyan-300/50 bg-cyan-300/10 font-mono text-sm font-bold text-cyan-200">
            &gt;_
          </div>
          <div>
            <p className="font-mono text-[10px] tracking-[0.28em] text-cyan-300">SERVER</p>
            <p className="text-base font-semibold tracking-wide">assistant</p>
          </div>
        </header>

        <section className="mt-10">
          <p className="font-mono text-[10px] tracking-[0.2em] text-cyan-300">SECURE ACCESS</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-3 text-sm leading-6 text-slate-400">
            {mode === 'sign-in'
              ? '保存した進捗と、あなた専用の学習セッションへ接続します。'
              : mode === 'sign-up'
                ? '進捗を保存し、安全に専用VMを利用するためのアカウントです。'
                : '登録済みのメールアドレスへ再設定リンクを送信します。'}
          </p>
        </section>

        <form onSubmit={(event) => void handleSubmit(event)} className="mt-8 border border-white/10 bg-[#0b101c]/95 p-5">
          {mode === 'sign-up' && (
            <AuthField
              id="display-name"
              label="表示名"
              type="text"
              value={displayName}
              onChange={setDisplayName}
              autoComplete="nickname"
              maxLength={50}
            />
          )}

          <AuthField
            id="email"
            label="メールアドレス"
            type="email"
            value={email}
            onChange={setEmail}
            autoComplete="email"
            required
          />

          {mode !== 'forgot-password' && (
            <AuthField
              id="password"
              label="パスワード"
              type="password"
              value={password}
              onChange={setPassword}
              autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'}
              minLength={8}
              required
            />
          )}

          {mode === 'sign-up' && (
            <AuthField
              id="password-confirmation"
              label="パスワード（確認）"
              type="password"
              value={passwordConfirmation}
              onChange={setPasswordConfirmation}
              autoComplete="new-password"
              minLength={8}
              required
            />
          )}

          {message && (
            <p
              className={`mb-4 border px-3 py-2 text-sm ${
                isError
                  ? 'border-rose-400/30 bg-rose-400/5 text-rose-200'
                  : 'border-cyan-300/30 bg-cyan-300/5 text-cyan-100'
              }`}
              role={isError ? 'alert' : 'status'}
            >
              {message}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting || !configured}
            className="flex min-h-12 w-full items-center justify-between border border-cyan-300/50 bg-cyan-300 px-4 py-3 text-sm font-bold text-[#071018] transition-colors hover:bg-cyan-200 disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-slate-700 disabled:text-slate-400"
          >
            <span>
              {isSubmitting
                ? '処理中...'
                : mode === 'sign-in'
                  ? 'ログイン'
                  : mode === 'sign-up'
                    ? '登録する'
                    : '再設定メールを送る'}
            </span>
            <span aria-hidden="true">↗</span>
          </button>

          <div className="mt-5 flex flex-wrap gap-x-5 gap-y-3 font-mono text-[10px] tracking-wider">
            {mode !== 'sign-in' && (
              <button type="button" onClick={() => changeMode('sign-in')} className="text-cyan-300 hover:text-cyan-100">
                ログインへ戻る
              </button>
            )}
            {mode === 'sign-in' && (
              <>
                <button type="button" onClick={() => changeMode('sign-up')} className="text-cyan-300 hover:text-cyan-100">
                  新規登録
                </button>
                <button type="button" onClick={() => changeMode('forgot-password')} className="text-slate-500 hover:text-slate-300">
                  パスワードを忘れた
                </button>
              </>
            )}
          </div>
        </form>

        {!configured && (
          <section className="mt-5 border border-amber-300/25 bg-amber-300/5 p-4">
            <p className="font-mono text-[10px] tracking-wider text-amber-200">DEVELOPMENT MODE</p>
            <p className="mt-2 text-sm leading-6 text-slate-400">
              Supabase未設定のため認証送信は無効です。現在のUIはローカルプレビューできます。
            </p>
            <button
              type="button"
              onClick={onOpenPreview}
              className="mt-4 border border-white/20 px-3 py-2 text-sm font-semibold text-slate-200 hover:border-cyan-300/50 hover:text-cyan-200"
            >
              ダッシュボードをプレビュー
            </button>
          </section>
        )}
      </div>
    </main>
  );
}

function AuthField({
  id,
  label,
  type,
  value,
  onChange,
  autoComplete,
  required = false,
  minLength,
  maxLength,
}: {
  id: string;
  label: string;
  type: 'text' | 'email' | 'password';
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
}) {
  return (
    <label htmlFor={id} className="mb-4 block">
      <span className="mb-2 block font-mono text-[10px] tracking-wider text-slate-500">{label}</span>
      <input
        id={id}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete={autoComplete}
        required={required}
        minLength={minLength}
        maxLength={maxLength}
        className="min-h-12 w-full border border-white/15 bg-[#03050a] px-3 py-2 text-base text-slate-100 outline-none transition-colors focus:border-cyan-300/70"
      />
    </label>
  );
}
