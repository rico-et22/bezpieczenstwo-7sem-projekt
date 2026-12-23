'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  AlertTriangle,
  LogOut,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Terminal,
  User,
  X,
} from 'lucide-react';
import type { SecurityMode } from '@/lib/mode';
import type { SessionPayload } from '@/lib/auth';

interface AttackerLog {
  id: number;
  payload: string;
  user_agent: string;
  created_at: string;
}

interface SimulationBarProps {
  initialMode: SecurityMode;
  initialUser: SessionPayload | null;
  initialLogsCount: number;
}

export function SimulationBar({
  initialMode,
  initialUser,
  initialLogsCount,
}: SimulationBarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [mode, setMode] = useState<SecurityMode>(initialMode);
  const [user, setUser] = useState<SessionPayload | null>(initialUser);
  const [logsCount, setLogsCount] = useState<number>(initialLogsCount);
  const [logs, setLogs] = useState<AttackerLog[]>([]);
  const [showLogsModal, setShowLogsModal] = useState(false);
  const [isToggling, setIsToggling] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const syncState = useCallback(async () => {
    try {
      const [modeRes, meRes] = await Promise.all([
        fetch('/api/mode', { cache: 'no-store' }),
        fetch('/api/me', { cache: 'no-store' }),
      ]);
      if (modeRes.ok) {
        const modeData = (await modeRes.json()) as {
          mode: SecurityMode;
          attackerLogsCount: number;
        };
        setMode(modeData.mode);
        setLogsCount(modeData.attackerLogsCount);
      }
      if (meRes.ok) {
        const meData = (await meRes.json()) as { user: SessionPayload | null };
        setUser(meData.user);
      }
    } catch {
      // ignore transient network errors
    }
  }, []);

  useEffect(() => {
    setUser(initialUser);
  }, [initialUser]);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    // synchronizuj ciasteczko security_mode po starcie i na zdarzenia customowe
    void syncState();

    const onRefresh = () => {
      void syncState();
    };
    window.addEventListener('medklinika:mode-change', onRefresh);
    window.addEventListener('medklinika:auth-change', onRefresh);
    window.addEventListener('medklinika:attacker-log-updated', onRefresh);
    return () => {
      window.removeEventListener('medklinika:mode-change', onRefresh);
      window.removeEventListener('medklinika:auth-change', onRefresh);
      window.removeEventListener('medklinika:attacker-log-updated', onRefresh);
    };
  }, [syncState]);

  const handleToggleMode = async () => {
    const nextMode: SecurityMode = mode === 'vulnerable' ? 'secure' : 'vulnerable';
    setIsToggling(true);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/mode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: nextMode }),
      });
      if (res.ok) {
        const data = (await res.json()) as { mode: SecurityMode; message: string };
        setMode(data.mode);
        setStatusMessage(data.message);
        window.dispatchEvent(new CustomEvent('medklinika:mode-change', { detail: data.mode }));
        router.refresh();
      }
    } finally {
      setIsToggling(false);
    }
  };

  const handleReset = async () => {
    setStatusMessage(null);
    const res = await fetch('/api/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullReset: true }),
    });
    if (res.ok) {
      setLogsCount(0);
      setLogs([]);
      setStatusMessage('Zresetowano blokady, rate-limit, notatki XSS i logi atakującego.');
      window.dispatchEvent(new CustomEvent('medklinika:reset'));
      window.dispatchEvent(new CustomEvent('medklinika:attacker-log-updated'));
      router.refresh();
    }
  };

  const handleLogout = async () => {
    await fetch('/api/logout', { method: 'POST' });
    setUser(null);
    window.dispatchEvent(new CustomEvent('medklinika:auth-change'));
    router.push('/');
    router.refresh();
  };

  const openAttackerLogs = async () => {
    const res = await fetch('/api/attacker-log', { cache: 'no-store' });
    if (res.ok) {
      const data = (await res.json()) as { logs: AttackerLog[] };
      setLogs(data.logs);
      setLogsCount(data.logs.length);
    }
    setShowLogsModal(true);
  };

  const isSecure = mode === 'secure';

  return (
    <header
      className={`sticky top-0 z-40 border-b shadow-sm transition-colors ${
        isSecure
          ? 'border-emerald-700 bg-emerald-950 text-emerald-50'
          : 'border-red-700 bg-red-950 text-red-50'
      }`}
    >
      <div className="mx-auto max-w-7xl px-4 py-2.5 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Logo i nazwa */}
          <div className="flex items-center gap-3">
            <Link
              href={user ? (user.role === 'doctor' ? '/doctor' : '/dashboard') : '/'}
              className="flex items-center gap-2 rounded-lg font-semibold tracking-tight hover:opacity-90"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15">
                <Stethoscope className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="text-sm sm:text-base">Med-Klinika</span>
            </Link>

            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide ${
                isSecure
                  ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/50'
                  : 'bg-red-500/25 text-red-200 ring-1 ring-red-400/60'
              }`}
            >
              {isSecure ? (
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {isSecure ? 'Tryb zabezpieczony' : 'Tryb podatny'}
            </span>
          </div>

          {/* Przełącznik trybu i akcje */}
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex cursor-pointer items-center gap-2 rounded-lg bg-black/25 px-3 py-1.5 text-xs font-medium">
              <span>{isSecure ? 'SECURE' : 'VULNERABLE'}</span>
              <input
                type="checkbox"
                role="switch"
                checked={isSecure}
                disabled={isToggling}
                onChange={handleToggleMode}
                aria-label="Przełącz tryb bezpieczeństwa między podatnym a zabezpieczonym"
                className="h-4 w-4 cursor-pointer accent-emerald-500"
                {...({ switch: '' } as Record<string, string>)}
              />
            </label>

            {logsCount > 0 && (
              <button
                type="button"
                onClick={openAttackerLogs}
                className="inline-flex animate-pulse items-center gap-1.5 rounded-lg bg-amber-500 px-2.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                Serwer atakującego (XSS): {logsCount}
              </button>
            )}

            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-medium hover:bg-white/20"
              title="Resetuje liczniki brute-force, blokady kont, notatki XSS i logi atakującego"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Resetuj symulację
            </button>
          </div>
        </div>

        {/* Nawigacja + status użytkownika */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2 text-xs">
          <nav aria-label="Nawigacja główna" className="flex flex-wrap items-center gap-1.5">
            <Link
              href="/"
              aria-current={pathname === '/' ? 'page' : undefined}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                pathname === '/' ? 'bg-white text-slate-900' : 'bg-white/10 hover:bg-white/20'
              }`}
            >
              Logowanie / Brute-Force
            </Link>
            {user?.role === 'patient' && (
              <>
                <Link
                  href="/dashboard"
                  aria-current={pathname === '/dashboard' ? 'page' : undefined}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    pathname === '/dashboard'
                      ? 'bg-white text-slate-900'
                      : 'bg-white/10 hover:bg-white/20'
                  }`}
                >
                  Panel Pacjenta
                </Link>
                <Link
                  href="/results/101"
                  aria-current={pathname.startsWith('/results') ? 'page' : undefined}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    pathname.startsWith('/results')
                      ? 'bg-white text-slate-900'
                      : 'bg-white/10 hover:bg-white/20'
                  }`}
                >
                  Wyniki (IDOR)
                </Link>
              </>
            )}
            {user?.role === 'doctor' && (
              <Link
                href="/doctor"
                aria-current={pathname === '/doctor' ? 'page' : undefined}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  pathname === '/doctor' ? 'bg-white text-slate-900' : 'bg-white/10 hover:bg-white/20'
                }`}
              >
                Panel Lekarza (XSS)
              </Link>
            )}
          </nav>

          <div className="flex flex-wrap items-center gap-2">
            {isSecure ? (
              <span className="hidden text-emerald-200/90 lg:inline">
                Aktywne: Prepared Statements · JWT HttpOnly + BOLA · Lockout 5× + Rate Limit 10/min ·
                JSX Escaping + CSP
              </span>
            ) : (
              <span className="hidden text-red-200/90 lg:inline">
                Wyłączone zabezpieczenia: sklejanie SQL · brak kontroli właściciela · brak limitu
                prób · dangerouslySetInnerHTML
              </span>
            )}

            {user ? (
              <div className="flex items-center gap-2 rounded-md bg-black/25 px-2.5 py-1">
                <User className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {user.name}{' '}
                  <span className="opacity-75">
                    ({user.role === 'doctor' ? 'Lekarz' : 'Pacjent'}, #{user.userId})
                  </span>
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="ml-1 inline-flex items-center gap-1 rounded bg-white/15 px-1.5 py-0.5 hover:bg-white/25"
                >
                  <LogOut className="h-3 w-3" aria-hidden="true" />
                  Wyloguj
                </button>
              </div>
            ) : (
              <span className="rounded-md bg-black/25 px-2.5 py-1 opacity-80">
                Niezalogowany
              </span>
            )}
          </div>
        </div>

        {statusMessage && (
          <div
            role="status"
            aria-live="polite"
            className="mt-2 flex items-center justify-between rounded-md bg-black/30 px-3 py-1.5 text-xs"
          >
            <span>{statusMessage}</span>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              aria-label="Zamknij komunikat"
              className="rounded p-0.5 hover:bg-white/15"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Modal podglądu przechwyconych sesji XSS */}
      {showLogsModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="attacker-logs-title"
        >
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-700 bg-slate-900 p-5 text-slate-100 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-700 pb-3">
              <div className="flex items-center gap-2">
                <Terminal className="h-5 w-5 text-amber-400" aria-hidden="true" />
                <h2 id="attacker-logs-title" className="text-base font-bold">
                  Symulowany serwer atakującego (/api/attacker-log)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowLogsModal(false)}
                aria-label="Zamknij okno logów"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <p className="mt-3 text-xs text-slate-300">
              Dane wysłane przez złośliwy skrypt Stored XSS uruchomiony w przeglądarce lekarza:
            </p>
            <div className="mt-3 space-y-2.5">
              {logs.length === 0 ? (
                <p className="text-xs text-slate-400">Brak przechwyconych żądań.</p>
              ) : (
                logs.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-lg border border-amber-500/40 bg-slate-950 p-3 text-xs"
                  >
                    <div className="mb-1 flex items-center justify-between text-slate-400">
                      <span>Log #{entry.id}</span>
                      <span>{entry.created_at}</span>
                    </div>
                    <pre className="overflow-x-auto whitespace-pre-wrap break-all font-mono text-amber-300">
                      <code>{entry.payload}</code>
                    </pre>
                  </div>
                ))
              )}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={async () => {
                  await fetch('/api/attacker-log', { method: 'DELETE' });
                  setLogs([]);
                  setLogsCount(0);
                  setShowLogsModal(false);
                }}
                className="rounded-lg border border-slate-600 px-3 py-1.5 text-xs font-medium hover:bg-slate-800"
              >
                Wyczyść logi
              </button>
              <button
                type="button"
                onClick={() => setShowLogsModal(false)}
                className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                Zamknij
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
