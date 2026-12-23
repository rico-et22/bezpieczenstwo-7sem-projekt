'use client';

import { ShieldCheck, ShieldAlert, Terminal } from 'lucide-react';

export interface HttpInspection {
  method: string;
  endpoint: string;
  status: number;
  statusText: string;
  mode?: string;
  retryAfter?: string | null;
  executedSql?: string;
  mechanism?: string;
  body: unknown;
}

function statusBadgeClass(status: number): string {
  if (status >= 200 && status < 300) return 'bg-emerald-100 text-emerald-800 border-emerald-300';
  if (status === 423 || status === 429) return 'bg-amber-100 text-amber-900 border-amber-300';
  if (status === 404 || status === 401) return 'bg-slate-200 text-slate-800 border-slate-300';
  return 'bg-red-100 text-red-800 border-red-300';
}

export function HttpInspector({
  inspection,
  title = 'Inspektor ostatniego żądania HTTP',
}: {
  inspection: HttpInspection | null;
  title?: string;
}) {
  if (!inspection) return null;

  const isSecure = inspection.mode === 'secure';

  return (
    <section
      aria-label={title}
      className="rounded-xl border border-slate-200 bg-slate-900 p-4 text-slate-100 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 pb-2.5">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Terminal className="h-4 w-4 text-teal-400" aria-hidden="true" />
          <span>{title}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <code className="rounded bg-slate-800 px-2 py-0.5 font-mono text-sky-300">
            {inspection.method} {inspection.endpoint}
          </code>
          <span
            className={`rounded border px-2 py-0.5 font-mono font-bold ${statusBadgeClass(
              inspection.status
            )}`}
          >
            HTTP {inspection.status} {inspection.statusText}
          </span>
          {inspection.retryAfter && (
            <span className="rounded bg-amber-500/20 px-2 py-0.5 font-mono text-amber-300 ring-1 ring-amber-400/40">
              Retry-After: {inspection.retryAfter}s
            </span>
          )}
        </div>
      </div>

      {inspection.mechanism && (
        <div className="mt-2.5 flex items-start gap-2 rounded-lg bg-slate-800/80 p-2.5 text-xs">
          {isSecure ? (
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
          ) : (
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
          )}
          <div>
            <span className="font-semibold text-slate-200">Mechanizm: </span>
            <span className="text-slate-300">{inspection.mechanism}</span>
          </div>
        </div>
      )}

      {inspection.executedSql && (
        <div className="mt-2.5">
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Wykonane zapytanie SQL
          </p>
          <pre
            tabIndex={0}
            role="region"
            aria-label="Wykonane zapytanie SQL"
            className="overflow-x-auto rounded-lg bg-slate-950 p-2.5 font-mono text-xs text-amber-300"
          >
            <code>{inspection.executedSql}</code>
          </pre>
        </div>
      )}

      <div className="mt-2.5">
        <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
          Odpowiedź JSON
        </p>
        <pre
          tabIndex={0}
          role="region"
          aria-label="Odpowiedź serwera JSON"
          className="max-h-56 overflow-auto rounded-lg bg-slate-950 p-2.5 font-mono text-xs text-emerald-300"
        >
          <code>{JSON.stringify(inspection.body, null, 2)}</code>
        </pre>
      </div>
    </section>
  );
}
