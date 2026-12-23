import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { getDb, type PublicUser, type UserRow } from '@/lib/db';
import { getSecurityMode } from '@/lib/mode';
import {
  buildSessionCookieOptions,
  MODE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  signJwt,
} from '@/lib/auth';
import { checkIpRateLimit, getClientIp } from '@/lib/rate-limit';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 60_000;
const DUMMY_HASH = '$2b$10$CwTycUXWue0Thq9StjUM0uJ8p4rN9bF6.u7r0K4Z7r5H8zV6G1W2e';

export async function POST(req: Request) {
  let body: { email?: string; password?: string; skipCookie?: boolean };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Nieprawidłowy format JSON' }, { status: 400 });
  }

  const email = typeof body.email === 'string' ? body.email : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const skipCookie = Boolean(body.skipCookie);
  const mode = getSecurityMode();
  const db = getDb();

  // ================= TRYB PODATNY =================
  if (mode === 'vulnerable') {
    // Celowo podatne sklejanie łańcuchów (Listing 2.1 w dokumentacji LaTeX)
    const sql =
      "SELECT id, email, name, pesel, role FROM users WHERE email = '" +
      email +
      "' AND password = '" +
      password +
      "'";

    try {
      const user = db.prepare(sql).get() as PublicUser | undefined;

      if (!user) {
        return NextResponse.json(
          {
            error: 'Nieprawidłowy e-mail lub hasło',
            executedSql: sql,
            mode,
            mechanism: 'Brak ochrony: sklejanie SQL, brak limitu prób, brak blokady konta',
          },
          { status: 401 }
        );
      }

      const response = NextResponse.json({
        user,
        executedSql: sql,
        mode,
        mechanism: 'Brak zabezpieczeń (sklejanie SQL, ciasteczko JWT bez flagi HttpOnly)',
      });

      if (!skipCookie) {
        const token = await signJwt({
          userId: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
        });
        response.cookies.set(SESSION_COOKIE_NAME, token, buildSessionCookieOptions('vulnerable'));
        response.cookies.set(MODE_COOKIE_NAME, 'vulnerable', {
          httpOnly: false,
          sameSite: 'lax',
          path: '/',
          maxAge: 60 * 60 * 24,
        });
      }

      return response;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return NextResponse.json(
        {
          error: 'Błąd bazy danych SQLite: ' + message,
          executedSql: sql,
          mode,
          mechanism: 'Ujawnienie szczegółowego błędu SQLite (Information Disclosure)',
        },
        { status: 500 }
      );
    }
  }

  // ================= TRYB ZABEZPIECZONY =================
  // 1. IP Rate Limiting (10 prób / 60s -> HTTP 429)
  const ip = getClientIp(req);
  const rl = checkIpRateLimit(ip);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: `Przekroczono limit prób logowania z adresu IP (${rl.limit}/min). Spróbuj ponownie za ${rl.retryAfterSeconds} s.`,
        retryAfter: rl.retryAfterSeconds,
        rateLimitCount: rl.count,
        rateLimitMax: rl.limit,
        mode,
        mechanism: 'IP Rate Limiting (HTTP 429 Too Many Requests + Retry-After)',
      },
      {
        status: 429,
        headers: {
          'Retry-After': String(rl.retryAfterSeconds),
        },
      }
    );
  }

  // 2. Zapytanie parametryzowane (Listing 2.2 w dokumentacji LaTeX)
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as UserRow | undefined;

  // 3. Czasowa blokada konta (Account Lockout po 5 nieudanych próbach -> HTTP 423)
  const now = Date.now();
  if (user && user.locked_until > now) {
    const lockedSeconds = Math.max(1, Math.ceil((user.locked_until - now) / 1000));
    return NextResponse.json(
      {
        error: `Konto tymczasowo zablokowane po ${MAX_FAILED_ATTEMPTS} nieudanych próbach (pozostało ${lockedSeconds} s).`,
        retryAfter: lockedSeconds,
        rateLimitCount: rl.count,
        rateLimitMax: rl.limit,
        mode,
        mechanism: `Account Lockout (HTTP 423 Locked po ${MAX_FAILED_ATTEMPTS} błędnych próbach)`,
      },
      {
        status: 423,
        headers: {
          'Retry-After': String(lockedSeconds),
        },
      }
    );
  }

  // 4. Weryfikacja hasła przez bcrypt + jednolity komunikat błędu
  if (!user) {
    await bcrypt.compare(password, DUMMY_HASH);
    return NextResponse.json(
      {
        error: 'Nieprawidłowy e-mail lub hasło',
        executedSql: 'SELECT * FROM users WHERE email = ? [parametryzowane]',
        rateLimitCount: rl.count,
        rateLimitMax: rl.limit,
        mode,
        mechanism: 'Zapytanie parametryzowane + bcrypt + jednolity komunikat błędu',
      },
      { status: 401 }
    );
  }

  const isPasswordValid = await bcrypt.compare(password, user.password_hash);
  if (!isPasswordValid) {
    const nextFailed = user.failed_attempts + 1;
    const lockedUntil = nextFailed >= MAX_FAILED_ATTEMPTS ? now + LOCKOUT_MS : 0;

    db.prepare('UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?').run(
      nextFailed,
      lockedUntil,
      user.id
    );

    const remaining = Math.max(0, MAX_FAILED_ATTEMPTS - nextFailed);
    return NextResponse.json(
      {
        error: 'Nieprawidłowy e-mail lub hasło',
        executedSql: 'SELECT * FROM users WHERE email = ? [parametryzowane]',
        failedAttempts: nextFailed,
        remainingAttemptsBeforeLock: remaining,
        lockedNow: lockedUntil > 0,
        rateLimitCount: rl.count,
        rateLimitMax: rl.limit,
        mode,
        mechanism:
          lockedUntil > 0
            ? `Błędne hasło #${nextFailed} — konto zostało zablokowane na 60 s`
            : `Zapytanie parametryzowane + bcrypt (błędne próby: ${nextFailed}/${MAX_FAILED_ATTEMPTS})`,
      },
      { status: 401 }
    );
  }

  // 5. Poprawne logowanie -> wyzeruj licznik błędów, wydaj JWT w HttpOnly
  db.prepare('UPDATE users SET failed_attempts = 0, locked_until = 0 WHERE id = ?').run(user.id);

  const publicUser: PublicUser = {
    id: user.id,
    email: user.email,
    name: user.name,
    pesel: user.pesel,
    role: user.role,
  };

  const response = NextResponse.json({
    user: publicUser,
    executedSql: 'SELECT * FROM users WHERE email = ? [parametryzowane]',
    rateLimitCount: rl.count,
    rateLimitMax: rl.limit,
    mode,
    mechanism: 'Prepared Statement + bcrypt + JWT w ciasteczku HttpOnly + SameSite=Lax',
  });

  if (!skipCookie) {
    const token = await signJwt({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });
    response.cookies.set(SESSION_COOKIE_NAME, token, buildSessionCookieOptions('secure'));
    response.cookies.set(MODE_COOKIE_NAME, 'secure', {
      httpOnly: false,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24,
    });
  }

  return response;
}
