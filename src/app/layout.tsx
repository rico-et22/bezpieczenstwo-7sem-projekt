import type { Metadata } from 'next';
import './globals.css';
import { SimulationBar } from '@/components/SimulationBar';
import { getSecurityMode } from '@/lib/mode';
import { getSession } from '@/lib/auth';
import { getDb } from '@/lib/db';

export const metadata: Metadata = {
  title: 'Portal Pacjenta — Med-Klinika (Model symulacyjny BSI)',
  description:
    'Model symulacyjny ochrony aplikacji internetowej placówki medycznej przed zagrożeniami OWASP: SQL Injection, IDOR/BOLA, Brute-Force & Rate Limiting, Stored XSS.',
};

export const dynamic = 'force-dynamic';

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const mode = getSecurityMode();
  const user = await getSession();
  const db = getDb();
  const initialLogsCount = (
    db.prepare('SELECT COUNT(*) AS cnt FROM attacker_logs').get() as { cnt: number }
  ).cnt;

  return (
    <html lang="pl">
      <body className="flex min-h-screen flex-col">
        <SimulationBar
          initialMode={mode}
          initialUser={user}
          initialLogsCount={initialLogsCount}
        />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
        <footer className="mt-10 border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500">
          Przychodnia „Med-Klinika” — lokalny model symulacyjny (Next.js + SQLite) na dane
          fikcyjne. Projekt z przedmiotu Bezpieczeństwo systemów informatycznych (2026).
        </footer>
      </body>
    </html>
  );
}
