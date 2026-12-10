import type { HealthResponse } from '@server-assistant/shared';
import type { Session } from '@supabase/supabase-js';
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';
import { AuthPanel } from './features/auth/AuthPanel';
import { PasswordRecoveryPanel } from './features/auth/PasswordRecoveryPanel';
import { isSupabaseConfigured, supabase } from './lib/supabase';

type ApiState =
  | { status: 'checking' }
  | { status: 'online'; health: HealthResponse }
  | { status: 'offline' };

const terminalLines = [
  { prompt: '$', command: 'systemctl is-active nginx' },
  { prompt: '›', command: 'active', success: true },
];

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isPreview, setIsPreview] = useState(false);
  const [isRecoveringPassword, setIsRecoveringPassword] = useState(false);

  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      return;
    }

    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      setAuthReady(true);
      if (event === 'PASSWORD_RECOVERY') {
        setIsRecoveringPassword(true);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  async function handleSignOut() {
    if (isPreview) {
      setIsPreview(false);
      return;
    }

    await supabase?.auth.signOut();
  }

  if (!authReady) {
    return <LoadingScreen />;
  }

  if (isRecoveringPassword) {
    return <PasswordRecoveryPanel onComplete={() => setIsRecoveringPassword(false)} />;
  }

  if (!session && !isPreview) {
    return (
      <AuthPanel
        configured={isSupabaseConfigured}
        onOpenPreview={() => setIsPreview(true)}
      />
    );
  }

  return (
    <Dashboard
      session={session}
      isPreview={isPreview}
      onSignOut={() => void handleSignOut()}
    />
  );
}

function LoadingScreen() {
  return (
    <main className="grid min-h-screen place-items-center bg-[#070a12] text-slate-100">
      <p className="font-mono text-xs tracking-[0.2em] text-cyan-300">AUTH / INITIALIZING</p>
    </main>
  );
}

function Dashboard({
  session,
  isPreview,
  onSignOut,
}: {
  session: Session | null;
  isPreview: boolean;
  onSignOut: () => void;
}) {
  const prefersReducedMotion = useReducedMotion();
  const [apiState, setApiState] = useState<ApiState>({ status: 'checking' });

  useEffect(() => {
    const controller = new AbortController();

    async function checkApi() {
      try {
        const response = await fetch('/api/health', { signal: controller.signal });
        if (!response.ok) throw new Error('API unavailable');
        const health = (await response.json()) as HealthResponse;
        setApiState({ status: 'online', health });
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setApiState({ status: 'offline' });
      }
    }

    void checkApi();
    return () => controller.abort();
  }, []);

  const transition = prefersReducedMotion
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 240, damping: 26 };

  return (
    <main className="min-h-screen overflow-hidden bg-[#070a12] text-slate-100">
      <div className="pointer-events-none fixed inset-0 bg-[linear-gradient(rgba(103,232,249,0.035)_1px,transparent_1px),linear-gradient(90deg,rgba(103,232,249,0.035)_1px,transparent_1px)] bg-[size:32px_32px]" />
      <div className="pointer-events-none fixed inset-x-0 top-0 h-72 bg-[radial-gradient(circle_at_70%_0%,rgba(34,211,238,0.11),transparent_64%)]" />

      <div className="relative mx-auto flex min-h-screen w-full max-w-md flex-col px-5 pb-20 pt-5 sm:max-w-2xl sm:px-8">
        <header className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="grid size-10 place-items-center border border-cyan-300/50 bg-cyan-300/10 font-mono text-sm font-bold text-cyan-200">
              &gt;_
            </div>
            <div>
              <p className="font-mono text-[10px] tracking-[0.28em] text-cyan-300">SERVER</p>
              <h1 className="text-base font-semibold tracking-wide">assistant</h1>
            </div>
          </div>

          <div
            className="flex items-center gap-2 border border-white/10 bg-[#0b101c]/80 px-3 py-2 font-mono text-[10px] tracking-wider text-slate-400"
            aria-live="polite"
          >
            <span
              className={`size-1.5 ${
                apiState.status === 'online'
                  ? 'bg-cyan-300 shadow-[0_0_10px_rgba(103,232,249,0.85)]'
                  : apiState.status === 'offline'
                    ? 'bg-rose-400'
                    : 'animate-pulse bg-amber-300'
              }`}
            />
            {apiState.status === 'online'
              ? 'SYSTEM READY'
              : apiState.status === 'offline'
                ? 'SYSTEM DOWN'
                : 'CONNECTING'}
          </div>
        </header>

        <div className="mt-3 flex items-center justify-between gap-3 border border-white/10 bg-[#0b101c]/70 px-3 py-2">
          <p className="min-w-0 truncate font-mono text-[10px] tracking-wider text-slate-500">
            {isPreview ? 'LOCAL PREVIEW / AUTH BYPASSED' : session?.user.email}
          </p>
          <button
            type="button"
            onClick={onSignOut}
            className="shrink-0 font-mono text-[10px] tracking-wider text-cyan-300 hover:text-cyan-100"
          >
            {isPreview ? 'ログイン画面へ' : 'ログアウト'}
          </button>
        </div>

        <section className="mt-9">
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={transition}
          >
            <p className="font-mono text-[11px] tracking-[0.2em] text-cyan-300">
              LAB CONSOLE / SESSION 001
            </p>
            <h2 className="mt-3 text-3xl font-semibold leading-[1.24] tracking-tight sm:text-4xl">
              サーバー構築を、
              <br />
              <span className="text-cyan-300">実機で学ぶ。</span>
            </h2>
            <p className="mt-4 max-w-md text-sm leading-7 text-slate-400">
              コマンドを入力し、Ubuntuの変化を確かめながらWebサーバーを立ち上げます。
            </p>
          </motion.div>

          <div className="mt-7 border-y border-white/10 bg-[#0b101c]/70">
            <div className="grid grid-cols-3 divide-x divide-white/10">
              <Stat label="PROGRESS" value="00%" detail="未開始" />
              <Stat label="TOTAL XP" value="000" detail="初回セッション" />
              <Stat label="LAB STATE" value="READY" detail="接続可能" accent />
            </div>
          </div>
        </section>

        <section className="mt-9">
          <div className="mb-3 flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-[10px] tracking-[0.2em] text-slate-500">ACTIVE RUNBOOK</p>
              <h2 className="mt-1.5 text-lg font-semibold sm:text-xl">はじめてのWebサーバー</h2>
            </div>
            <span className="shrink-0 border border-amber-300/30 bg-amber-300/5 px-2 py-1 font-mono text-[10px] tracking-wider text-amber-200">
              05 MIN
            </span>
          </div>

          <motion.article
            initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...transition, delay: prefersReducedMotion ? 0 : 0.08 }}
            className="overflow-hidden border border-cyan-300/20 bg-[#0b101c]/95 shadow-[0_24px_80px_rgba(0,0,0,0.35)]"
          >
            <div className="border-b border-white/10 p-5">
              <div className="flex items-start gap-4">
                <div className="grid size-12 shrink-0 place-items-center border border-cyan-300/40 bg-cyan-300/10 font-mono text-sm font-bold text-cyan-200">
                  01
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-[10px] tracking-[0.18em] text-cyan-300">SERVICE CONTROL</p>
                  <p className="mt-1.5 text-lg font-semibold">nginxを起動する</p>
                  <p className="mt-1 text-sm leading-6 text-slate-400">
                    Ubuntu上でサービスを起動し、HTTP応答まで確認します。
                  </p>
                </div>
              </div>
            </div>

            <div className="p-5">
              <div className="border border-white/10 bg-[#03050a] font-mono text-sm">
                <div className="flex items-center justify-between border-b border-white/10 px-3 py-2 font-mono text-[9px] tracking-wider text-slate-600">
                  <span>ubuntu@lab-01:~</span>
                  <span>SSH / CONNECTED</span>
                </div>
                <div className="p-4">
                  {terminalLines.map((line) => (
                    <p key={line.command} className={line.success ? 'mt-1 text-cyan-300' : 'text-slate-300'}>
                      <span className="mr-2 text-slate-600">{line.prompt}</span>
                      {line.command}
                    </p>
                  ))}
                </div>
              </div>

              <div className="mt-5 flex items-center gap-2" aria-label="全5ステップ中0ステップ完了">
                {[0, 1, 2, 3, 4].map((step) => (
                  <span
                    key={step}
                    className={`h-1.5 flex-1 ${step === 0 ? 'bg-cyan-300' : 'bg-white/10'}`}
                  />
                ))}
                <span className="ml-1 font-mono text-[10px] text-slate-500">0/5</span>
              </div>

              <button
                type="button"
                className="mt-5 flex min-h-12 w-full items-center justify-between border border-cyan-300/50 bg-cyan-300 px-4 py-3 text-left text-sm font-bold text-[#071018] transition-colors hover:bg-cyan-200 active:bg-cyan-100"
              >
                <span>演習環境を開く</span>
                <span className="font-mono" aria-hidden="true">↗</span>
              </button>
            </div>
          </motion.article>
        </section>
      </div>
    </main>
  );
}

function Stat({
  label,
  value,
  detail,
  accent = false,
}: {
  label: string;
  value: string;
  detail: string;
  accent?: boolean;
}) {
  return (
    <div className="min-w-0 px-3 py-4 sm:px-4">
      <p className="truncate font-mono text-[8px] tracking-[0.14em] text-slate-600">{label}</p>
      <p className={`mt-1.5 font-mono text-sm font-semibold ${accent ? 'text-cyan-300' : 'text-slate-100'}`}>
        {value}
      </p>
      <p className="mt-1 truncate text-[9px] text-slate-600">{detail}</p>
    </div>
  );
}
