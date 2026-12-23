'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Cookie,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import type { SessionPayload } from '@/lib/auth';
import type { SecurityMode } from '@/lib/mode';

interface DoctorNote {
  id: number;
  patient_id: number;
  content: string;
  created_at: string;
  patient_name: string;
  patient_pesel: string;
  patient_email: string;
}

export default function DoctorPanelPage() {
  const [user, setUser] = useState<SessionPayload | null>(null);
  const [mode, setMode] = useState<SecurityMode>('vulnerable');
  const [notes, setNotes] = useState<DoctorNote[]>([]);
  const [visibleCookie, setVisibleCookie] = useState<string>('');
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    setVisibleCookie(typeof document !== 'undefined' ? document.cookie : '');

    const [meRes, modeRes] = await Promise.all([
      fetch('/api/me', { cache: 'no-store' }),
      fetch('/api/mode', { cache: 'no-store' }),
    ]);
    const meData = (await meRes.json()) as { user: SessionPayload | null };
    const modeData = (await modeRes.json()) as { mode: SecurityMode };

    setUser(meData.user);
    setMode(modeData.mode);

    if (meData.user?.role === 'doctor') {
      const notesRes = await fetch('/api/notes?scope=doctor', { cache: 'no-store' });
      if (notesRes.ok) {
        const nData = (await notesRes.json()) as { notes: DoctorNote[] };
        setNotes(nData.notes);
      } else {
        setNotes([]);
      }
    } else {
      setNotes([]);
    }

    setLoading(false);

    // W trybie podatnym po chwili odśwież licznik przechwyconych sesji w SimulationBar
    if (meData.user?.role === 'doctor' && modeData.mode === 'vulnerable') {
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent('medklinika:attacker-log-updated'));
      }, 450);
    }
  }, []);

  useEffect(() => {
    void loadData();
    const onRefresh = () => {
      void loadData();
    };
    window.addEventListener('medklinika:mode-change', onRefresh);
    window.addEventListener('medklinika:reset', onRefresh);
    window.addEventListener('medklinika:auth-change', onRefresh);
    return () => {
      window.removeEventListener('medklinika:mode-change', onRefresh);
      window.removeEventListener('medklinika:reset', onRefresh);
      window.removeEventListener('medklinika:auth-change', onRefresh);
    };
  }, [loadData]);

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Ładowanie Panelu Lekarza...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-center shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">Wymagane logowanie (konto lekarza)</h1>
        <p className="mt-2 text-sm text-slate-700">
          Zaloguj się na stronie głównej jako lekarz (<code>dr.wisniewski@medklinika.pl</code>),
          aby zobaczyć notatki pacjentów.
        </p>
        <Link
          href="/"
          className="mt-4 inline-flex rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
        >
          Przejdź do strony logowania
        </Link>
      </div>
    );
  }

  if (user.role !== 'doctor') {
    return (
      <div
        role="alert"
        className="rounded-xl border border-red-300 bg-red-50 p-8 text-center shadow-sm"
      >
        <ShieldAlert className="mx-auto h-10 w-10 text-red-700" aria-hidden="true" />
        <h1 className="mt-2 text-xl font-bold text-red-950">HTTP 403 — Brak uprawnień (RBAC)</h1>
        <p className="mt-2 text-sm text-red-900">
          Jesteś zalogowany jako <strong>{user.name}</strong> (rola: <code>Pacjent</code>). Panel
          Lekarza jest dostępny wyłącznie dla użytkowników z rolą <code>Lekarz</code>.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2.5">
          <Link
            href="/dashboard"
            className="inline-flex rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
          >
            Wróć do Panelu Pacjenta
          </Link>
          <Link
            href="/"
            className="inline-flex rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            Przejdź do strony logowania
          </Link>
        </div>
      </div>
    );
  }

  const hasSessionExposed = visibleCookie.includes('session=');
  const isSecure = mode === 'secure';

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
          <Stethoscope className="h-6 w-6 text-teal-700" aria-hidden="true" />
          Panel Lekarza — Notatki pacjentów (Stored XSS)
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Widok, w którym lekarz przegląda notatki przesłane przez pacjentów. W trybie podatnym
          notatki renderowane są przez <code>dangerouslySetInnerHTML</code>.
        </p>
      </div>

      {/* Diagnostyka HttpOnly / CSP / Renderowania */}
      <section
        aria-label="Diagnostyka ochrony przed XSS"
        className={`rounded-xl border p-4 text-xs shadow-sm ${
          isSecure
            ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
            : 'border-red-300 bg-red-50 text-red-950'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold">
            {isSecure ? (
              <ShieldCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-red-700" aria-hidden="true" />
            )}
            <span>
              Tryb renderowania notatek:{' '}
              {isSecure
                ? "JSX Auto-Escaping + nagłówek CSP (script-src-attr 'none')"
                : 'dangerouslySetInnerHTML (PODATNY NA STORED XSS!)'}
            </span>
          </div>
          <span className="inline-flex items-center gap-1 font-mono">
            <Cookie className="h-3.5 w-3.5" aria-hidden="true" />
            {hasSessionExposed
              ? 'UWAGA: ciasteczko session widoczne w JS!'
              : 'Ciasteczko session ukryte (flaga HttpOnly)'}
          </span>
        </div>

        <div className="mt-2 break-all rounded-lg bg-white/80 p-2.5 font-mono text-[11px]">
          <span className="font-semibold text-slate-600">document.cookie: </span>
          <span className={hasSessionExposed ? 'text-red-700' : 'text-emerald-700'}>
            {visibleCookie || '(brak ciasteczek widocznych dla JavaScript)'}
          </span>
        </div>
      </section>

      <section aria-labelledby="doctor-notes-heading" className="space-y-3">
        <h2 id="doctor-notes-heading" className="text-base font-semibold text-slate-900">
          Przesłane notatki ({notes.length})
        </h2>

        {notes.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            Brak notatek od pacjentów.
          </div>
        ) : (
          notes.map((note) => (
            <article
              key={`${note.id}-${mode}`}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2 text-xs">
                <div>
                  <span className="font-bold text-slate-900">{note.patient_name}</span>{' '}
                  <span className="font-mono text-slate-500">(PESEL: {note.patient_pesel})</span>
                </div>
                <span className="font-mono text-slate-400">{note.created_at}</span>
              </div>

              <div className="mt-3">
                {isSecure ? (
                  <p className="whitespace-pre-wrap break-all rounded-lg bg-slate-50 p-3 font-mono text-xs text-slate-800">
                    {note.content}
                  </p>
                ) : (
                  <div
                    key={`${note.id}-vuln`}
                    className="rounded-lg border border-dashed border-red-300 bg-red-50/40 p-3 text-sm text-slate-900"
                    dangerouslySetInnerHTML={{ __html: note.content }}
                  />
                )}
              </div>
            </article>
          ))
        )}
      </section>
    </div>
  );
}
