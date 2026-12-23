import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getSecurityMode, setSecurityMode, type SecurityMode } from '@/lib/mode';
import {
  buildSessionCookieOptions,
  getSession,
  MODE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  signJwt,
} from '@/lib/auth';

export async function GET() {
  const db = getDb();
  const mode = getSecurityMode();
  const logsCount = (
    db.prepare('SELECT COUNT(*) AS cnt FROM attacker_logs').get() as { cnt: number }
  ).cnt;

  const response = NextResponse.json({
    mode,
    attackerLogsCount: logsCount,
  });

  response.cookies.set(MODE_COOKIE_NAME, mode, {
    httpOnly: false,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24,
  });

  return response;
}

export async function POST(req: Request) {
  let body: { mode?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Nieprawidłowy JSON' }, { status: 400 });
  }

  const nextMode: SecurityMode = body.mode === 'secure' ? 'secure' : 'vulnerable';
  setSecurityMode(nextMode);

  const response = NextResponse.json({
    mode: nextMode,
    message:
      nextMode === 'secure'
        ? 'Włączono tryb ZABEZPIECZONY (ochrona aktywna).'
        : 'Włączono tryb PODATNY (symulacja podatności aktywna).',
  });

  response.cookies.set(MODE_COOKIE_NAME, nextMode, {
    httpOnly: false,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24,
  });

  // Natychmiastowa aktualizacja flagi HttpOnly na aktywnej sesji bez konieczności przelogowania
  const session = await getSession();
  if (session) {
    const token = await signJwt(session);
    response.cookies.set(SESSION_COOKIE_NAME, token, buildSessionCookieOptions(nextMode));
  }

  return response;
}
