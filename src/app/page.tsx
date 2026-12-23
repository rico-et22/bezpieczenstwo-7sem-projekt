'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Play,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Zap,
} from 'lucide-react';
import { HttpInspector, type HttpInspection } from '@/components/HttpInspector';

interface BruteForceRow {
  attempt: number;
  password: string;
  status: number;
  statusText: string;
  retryAfter: string | null;
  message: string;
}

const BRUTE_FORCE_DICTIONARY = [
  '123456',
  'haslo123',
  'qwerty',
  'medklinika',
  'admin123',
  'kowalski85',
  'zdrowie2026',
  'pacjent123', // #8 prawdziwe hasło Jana Kowalskiego
  'sekret1',
  'polska123',
  'jesien2026',
  'ostatnie99',
];

const DEMO_ACCOUNTS = [
  {
    label: 'Pacjent 1 (Jan Kowalski — wyniki 101, 102)',
    email: 'jan.kowalski@medklinika.pl',
    password: 'pacjent123',
  },
  {
    label: 'Pacjent 2 (Anna Nowak — wyniki 103, 104)',
    email: 'anna.nowak@medklinika.pl',
    password: 'sekretne456',
  },
  {
    label: 'Lekarz (lek. Marek Wiśniewski — /doctor)',
    email: 'dr.wisniewski@medklinika.pl',
    password: 'lekarz2026!',
  },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [inspection, setInspection] = useState<HttpInspection | null>(null);

  // Brute-Force Simulator state
  const [bfEmail, setBfEmail] = useState('jan.kowalski@medklinika.pl');
  const [bfRunning, setBfRunning] = useState(false);
  const [bfRows, setBfRows] = useState<BruteForceRow[]>([]);
  const [bfSummary, setBfSummary] = useState<{
    type: 'cracked' | 'blocked';
    text: string;
  } | null>(null);

  const handleLoginSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);
    setLoginError(null);
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      setInspection({
        method: 'POST',
        endpoint: '/api/login',
        status: res.status,
        statusText: res.statusText,
        mode: data.mode,
        retryAfter: res.headers.get('Retry-After'),
        executedSql: data.executedSql,
        mechanism: data.mechanism,
        body: data,
      });

      if (!res.ok) {
        setLoginError(data.error || 'Logowanie nie powiodło się.');
        return;
      }

      window.dispatchEvent(new CustomEvent('medklinika:auth-change'));
      if (data.user?.role === 'doctor') {
        router.push('/doctor');
      } else {
        router.push('/dashboard');
      }
      router.refresh();
    } catch {
      setLoginError('Błąd połączenia z serwerem.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const runBruteForce = async () => {
    setBfRunning(true);
    setBfRows([]);
    setBfSummary(null);

    const modeRes = await fetch('/api/mode', { cache: 'no-store' });
    const modeData = (await modeRes.json()) as { mode: 'vulnerable' | 'secure' };
    const isVulnerable = modeData.mode === 'vulnerable';

    let cracked = false;
    let lockedCount = 0;
    let rateLimitedCount = 0;

    for (let i = 0; i < BRUTE_FORCE_DICTIONARY.length; i++) {
      const candidate = BRUTE_FORCE_DICTIONARY[i];
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: bfEmail,
          password: candidate,
          skipCookie: true,
        }),
      });
      const data = await res.json();
      const retryAfter = res.headers.get('Retry-After');

      if (res.status === 423) lockedCount++;
      if (res.status === 429) rateLimitedCount++;

      const row: BruteForceRow = {
        attempt: i + 1,
        password: candidate,
        status: res.status,
        statusText: res.statusText,
        retryAfter,
        message:
          res.status === 200
            ? `SUKCES — zalogowano jako ${data.user?.name}`
            : data.error || data.mechanism || 'Odrzucono',
      };
      setBfRows((prev) => [...prev, row]);

      if (res.status === 200 && isVulnerable) {
        cracked = true;
        setBfSummary({
          type: 'cracked',
          text: `HASŁO ZŁAMANE w ${i + 1}. próbie: "${candidate}" (HTTP 200 OK — brak rate limiting i blokady konta).`,
        });
        break;
      }

      if (res.status === 200 && !isVulnerable) {
        cracked = true;
        setBfSummary({
          type: 'cracked',
          text: `Zalogowano w ${i + 1}. próbie (zresetuj blokady przyciskiem „Resetuj symulację” i powtórz test).`,
        });
        break;
      }
    }

    if (!cracked) {
      setBfSummary({
        type: 'blocked',
        text: `ATAK ZABLOKOWANY! Nawet prawdziwe hasło (próba #8: „pacjent123”) zostało odrzucone. Blokady konta (HTTP 423): ${lockedCount}×, Rate Limit IP (HTTP 429): ${rateLimitedCount}×.`,
      });
    }

    setBfRunning(false);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Portal Pacjenta „Med-Klinika” — Logowanie i symulacja ataków
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Użyj przełącznika w górnym pasku (<strong>TRYB PODATNY</strong> /{' '}
          <strong>TRYB ZABEZPIECZONY</strong>), aby porównać zachowanie aplikacji dla ataków{' '}
          <strong>SQL Injection</strong> oraz <strong>Brute-Force / Rate Limiting</strong>.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* LEWA KOLUMNA: Logowanie + SQL Injection */}
        <section
          aria-labelledby="login-heading"
          className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <KeyRound className="h-5 w-5 text-teal-700" aria-hidden="true" />
            <h2 id="login-heading" className="text-lg font-semibold text-slate-900">
              1. Logowanie (podatność SQL Injection)
            </h2>
          </div>

          <form onSubmit={handleLoginSubmit} noValidate className="mt-4 space-y-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="login-email" className="text-sm font-medium text-slate-800">
                Adres e-mail (lub ładunek SQLi)
              </label>
              <input
                id="login-email"
                name="email"
                type="text"
                inputMode="email"
                autoComplete="username"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="np. jan.kowalski@medklinika.pl"
                className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="login-password" className="text-sm font-medium text-slate-800">
                Hasło
              </label>
              <div className="relative flex items-center">
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Wpisz hasło"
                  className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 pr-11 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                />
                <button
                  type="button"
                  aria-pressed={showPassword}
                  aria-label={showPassword ? 'Ukryj hasło' : 'Pokaż hasło'}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2 rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {loginError && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
              >
                {loginError}
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-60"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              {isSubmitting ? 'Logowanie...' : 'Zaloguj się'}
            </button>
          </form>

          {/* Szybkie scenariusze SQLi */}
          <div className="mt-5 rounded-lg border border-red-200 bg-red-50/70 p-3.5">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-red-800">
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              Szybkie ładunki SQL Injection (1-klik)
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setEmail("' OR 1=1 --");
                  setPassword('cokolwiek');
                }}
                className="rounded-md border border-red-300 bg-white px-2.5 py-1.5 text-left font-mono text-xs text-red-900 hover:bg-red-100"
              >
                Bypass (Pacjent #1): &apos; OR 1=1 --
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmail("' OR role='doctor' --");
                  setPassword('cokolwiek');
                }}
                className="rounded-md border border-red-300 bg-white px-2.5 py-1.5 text-left font-mono text-xs text-red-900 hover:bg-red-100"
              >
                Bypass (Konto Lekarza): &apos; OR role=&apos;doctor&apos; --
              </button>
            </div>
          </div>

          {/* Konta testowe */}
          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
              Fikcyjne konta testowe (kliknij, aby wypełnić)
            </p>
            <div className="space-y-1.5">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword(acc.password);
                  }}
                  className="flex w-full flex-col rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-left text-xs hover:border-teal-400 hover:bg-teal-50/40"
                >
                  <span className="font-medium text-slate-900">{acc.label}</span>
                  <span className="font-mono text-slate-500">
                    {acc.email} / {acc.password}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* PRAWA KOLUMNA: Symulator Brute-Force & Rate Limiting */}
        <section
          aria-labelledby="bf-heading"
          className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Terminal className="h-5 w-5 text-amber-600" aria-hidden="true" />
            <h2 id="bf-heading" className="text-lg font-semibold text-slate-900">
              2. Symulator Brute-Force i Rate Limiting
            </h2>
          </div>

          <p className="mt-3 text-xs text-slate-600">
            Wysyła kolejno <strong>12 haseł ze słownika</strong> na <code>POST /api/login</code>.
            Prawdziwe hasło (<code>pacjent123</code>) znajduje się na pozycji <strong>#8</strong>.
            W trybie zabezpieczonym zadziałają: <strong>Account Lockout (po 5 błędach → HTTP 423)</strong>{' '}
            oraz <strong>IP Rate Limiting (po 10 próbach/min → HTTP 429)</strong>.
          </p>

          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex flex-1 flex-col gap-1">
              <label htmlFor="bf-email" className="text-xs font-medium text-slate-700">
                Cel ataku (e-mail konta)
              </label>
              <input
                id="bf-email"
                type="text"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={bfEmail}
                onChange={(e) => setBfEmail(e.target.value)}
                className="min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono text-slate-900"
              />
            </div>
            <button
              type="button"
              disabled={bfRunning}
              onClick={runBruteForce}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-amber-700 disabled:opacity-60"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              {bfRunning ? 'Atak trwa...' : 'Uruchom atak Brute-Force (12 prób)'}
            </button>
          </div>

          {bfSummary && (
            <div
              role="status"
              aria-live="polite"
              className={`mt-4 flex items-start gap-2 rounded-lg border p-3 text-xs font-medium ${
                bfSummary.type === 'cracked'
                  ? 'border-red-300 bg-red-50 text-red-900'
                  : 'border-emerald-300 bg-emerald-50 text-emerald-900'
              }`}
            >
              {bfSummary.type === 'cracked' ? (
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
              ) : (
                <ShieldCheck
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />
              )}
              <span>{bfSummary.text}</span>
            </div>
          )}

          <div
            tabIndex={0}
            role="region"
            aria-labelledby="bf-table-caption"
            className="table-wrapper mt-4 max-h-80 overflow-y-auto rounded-lg border border-slate-200"
          >
            <table className="min-w-full border-collapse text-left text-xs">
              <caption id="bf-table-caption" className="sr-only">
                Wyniki kolejnych prób ataku słownikowego brute-force
              </caption>
              <thead className="sticky top-0 bg-slate-100 text-slate-700">
                <tr>
                  <th className="px-2.5 py-2 font-semibold">#</th>
                  <th className="px-2.5 py-2 font-semibold">Hasło</th>
                  <th className="px-2.5 py-2 font-semibold">Status HTTP</th>
                  <th className="px-2.5 py-2 font-semibold">Komunikat serwera</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bfRows.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3 py-6 text-center text-slate-400">
                      Kliknij „Uruchom atak Brute-Force”, aby rozpocząć test.
                    </td>
                  </tr>
                ) : (
                  bfRows.map((row) => {
                    const statusClass =
                      row.status === 200
                        ? 'bg-red-100 text-red-800 font-bold'
                        : row.status === 423
                          ? 'bg-amber-100 text-amber-900 font-bold'
                          : row.status === 429
                            ? 'bg-orange-100 text-orange-900 font-bold'
                            : 'bg-slate-100 text-slate-700';

                    return (
                      <tr
                        key={row.attempt}
                        className={row.password === 'pacjent123' ? 'bg-amber-50/60' : ''}
                      >
                        <td className="px-2.5 py-1.5 font-mono text-slate-500">{row.attempt}</td>
                        <td className="px-2.5 py-1.5 font-mono text-slate-900">
                          {row.password}
                          {row.password === 'pacjent123' && (
                            <span className="ml-1 rounded bg-slate-200 px-1 text-[10px]">
                              real
                            </span>
                          )}
                        </td>
                        <td className="px-2.5 py-1.5">
                          <span className={`rounded px-1.5 py-0.5 font-mono ${statusClass}`}>
                            {row.status}
                            {row.retryAfter ? ` (${row.retryAfter}s)` : ''}
                          </span>
                        </td>
                        <td className="px-2.5 py-1.5 text-slate-600">{row.message}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <p className="mt-3 text-[11px] text-slate-500">
            Odpowiednik w terminalu: <code className="rounded bg-slate-100 px-1.5 py-0.5">npm run attack:bruteforce</code>
          </p>
        </section>
      </div>

      <HttpInspector inspection={inspection} title="Inspektor odpowiedzi logowania (POST /api/login)" />
    </div>
  );
}
