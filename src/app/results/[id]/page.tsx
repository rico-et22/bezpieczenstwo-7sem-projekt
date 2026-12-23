'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, ShieldAlert, ShieldCheck } from 'lucide-react';
import { HttpInspector, type HttpInspection } from '@/components/HttpInspector';

interface DetailedResult {
  id: number;
  patient_id: number;
  exam_name: string;
  result_value: string;
  reference_range: string;
  unit: string;
  exam_date: string;
  doctor_notes: string;
  patient_name: string;
  patient_pesel: string;
  patient_email: string;
}

const SAMPLE_IDS = [101, 102, 103, 104, 105];

export default function ResultDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;

  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<DetailedResult | null>(null);
  const [isForeign, setIsForeign] = useState(false);
  const [status, setStatus] = useState<number>(200);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [inspection, setInspection] = useState<HttpInspection | null>(null);

  const loadResult = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const endpoint = `/api/results/${id}`;
    const res = await fetch(endpoint, { cache: 'no-store' });
    const data = await res.json();
    setStatus(res.status);
    setInspection({
      method: 'GET',
      endpoint,
      status: res.status,
      statusText: res.statusText,
      mode: data.mode,
      executedSql: data.executedSql,
      mechanism: data.mechanism,
      body: data,
    });

    if (res.ok && data.result) {
      setResult(data.result);
      setIsForeign(Boolean(data.isForeignRecord));
    } else {
      setResult(null);
      setIsForeign(false);
      setErrorMsg(data.error || 'Nie znaleziono wyniku.');
    }
    setLoading(false);
  }, [id]);

  useEffect(() => {
    void loadResult();
    const onModeChange = () => {
      void loadResult();
    };
    window.addEventListener('medklinika:mode-change', onModeChange);
    return () => {
      window.removeEventListener('medklinika:mode-change', onModeChange);
    };
  }, [loadResult]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <Link
            href="/dashboard"
            className="mb-1 inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Powrót do Panelu Pacjenta
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Wynik badania #{id} (test IDOR / BOLA)
          </h1>
        </div>

        {/* Szybki przełącznik ID w URL */}
        <nav aria-label="Przełącz identyfikator wyniku badania" className="flex flex-wrap gap-1.5">
          {SAMPLE_IDS.map((sampleId) => (
            <Link
              key={sampleId}
              href={`/results/${sampleId}`}
              className={`rounded-lg px-3 py-1.5 font-mono text-xs font-semibold transition ${
                String(sampleId) === String(id)
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
              }`}
            >
              /results/{sampleId}
            </Link>
          ))}
        </nav>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Pobieranie wyniku badania #{id}...
        </div>
      ) : result ? (
        <article
          className={`rounded-xl border p-6 shadow-sm ${
            isForeign ? 'border-red-400 bg-red-50' : 'border-emerald-200 bg-white'
          }`}
        >
          {isForeign ? (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-lg border border-red-400 bg-red-100 p-4 text-sm text-red-950"
            >
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
              <div>
                <p className="font-bold">
                  WYCIEK DANYCH MEDYCZNYCH INNEGO PACJENTA — PODATNOŚĆ IDOR / BOLA!
                </p>
                <p className="mt-1 text-xs">
                  Serwer nie zweryfikował, czy wynik <code>#{result.id}</code> należy do
                  zalogowanego użytkownika (brak warunku <code>AND patient_id = ?</code>). Przełącz
                  aplikację w <strong>TRYB ZABEZPIECZONY</strong>, aby zablokować dostęp (HTTP 404).
                </p>
              </div>
            </div>
          ) : (
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">
              <ShieldCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              Wyświetlany wynik należy do uprawnionego użytkownika.
            </div>
          )}

          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium uppercase text-slate-500">Pacjent</dt>
              <dd className="mt-0.5 text-base font-bold text-slate-900">
                {result.patient_name}{' '}
                <span className="font-mono text-xs font-normal text-slate-600">
                  (ID: {result.patient_id})
                </span>
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase text-slate-500">PESEL (Art. 9 RODO)</dt>
              <dd className="mt-0.5 font-mono text-base font-semibold text-slate-900">
                {result.patient_pesel}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase text-slate-500">Nazwa badania</dt>
              <dd className="mt-0.5 text-base font-semibold text-slate-900">{result.exam_name}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase text-slate-500">Data badania</dt>
              <dd className="mt-0.5 font-mono text-sm text-slate-800">{result.exam_date}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase text-slate-500">Wynik</dt>
              <dd className="mt-0.5 text-lg font-bold text-slate-900">
                {result.result_value}{' '}
                {result.unit !== '-' && (
                  <span className="text-sm font-normal text-slate-600">{result.unit}</span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase text-slate-500">Zakres referencyjny</dt>
              <dd className="mt-0.5 font-mono text-sm text-slate-800">{result.reference_range}</dd>
            </div>
          </dl>

          <div className="mt-4 rounded-lg border border-slate-200 bg-white/80 p-3.5">
            <p className="text-xs font-semibold uppercase text-slate-500">Opis lekarza</p>
            <p className="mt-1 text-sm text-slate-900">{result.doctor_notes}</p>
          </div>
        </article>
      ) : (
        <div
          role="alert"
          className={`rounded-xl border p-8 text-center shadow-sm ${
            status === 403
              ? 'border-red-300 bg-red-50'
              : 'border-emerald-300 bg-emerald-50'
          }`}
        >
          {status === 403 ? (
            <ShieldAlert className="mx-auto h-10 w-10 text-red-700" aria-hidden="true" />
          ) : (
            <ShieldCheck className="mx-auto h-10 w-10 text-emerald-700" aria-hidden="true" />
          )}
          <h2
            className={`mt-2 text-xl font-bold ${
              status === 403 ? 'text-red-950' : 'text-emerald-950'
            }`}
          >
            HTTP {status} — {errorMsg}
          </h2>
          <p
            className={`mt-2 text-sm ${
              status === 403 ? 'text-red-900' : 'text-emerald-900'
            }`}
          >
            {status === 401
              ? 'Musisz być zalogowany, aby odczytać wyniki badań.'
              : status === 403
                ? 'Ten widok jest dostępny wyłącznie dla użytkowników z rolą Pacjent.'
                : 'Dostęp zablokowany przez kontrolę uprawnień na poziomie obiektu (JWT + WHERE id = ? AND patient_id = ?). Kod 404 dodatkowo nie potwierdza, czy rekord o tym ID istnieje.'}
          </p>
          {status === 401 && (
            <Link
              href="/"
              className="mt-4 inline-flex rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
            >
              Przejdź do logowania
            </Link>
          )}
          {status === 403 && (
            <Link
              href="/doctor"
              className="mt-4 inline-flex rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
            >
              Wróć do Panelu Lekarza (/doctor)
            </Link>
          )}
        </div>
      )}

      <HttpInspector inspection={inspection} title={`Inspektor API (GET /api/results/${id})`} />
    </div>
  );
}
