import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import type { SecurityMode } from '@/lib/mode';

export interface SessionPayload {
  userId: number;
  email: string;
  name: string;
  role: 'patient' | 'doctor';
}

const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET || 'med-klinika-super-secret-jwt-key-2026-bsi'
);

export const SESSION_COOKIE_NAME = 'session';
export const MODE_COOKIE_NAME = 'security_mode';

export async function signJwt(payload: SessionPayload): Promise<string> {
  return new SignJWT({
    userId: payload.userId,
    email: payload.email,
    name: payload.name,
    role: payload.role,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('2h')
    .sign(JWT_SECRET);
}

export async function verifyJwt(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    if (
      typeof payload.userId !== 'number' ||
      typeof payload.email !== 'string' ||
      typeof payload.name !== 'string' ||
      (payload.role !== 'patient' && payload.role !== 'doctor')
    ) {
      return null;
    }
    return {
      userId: payload.userId,
      email: payload.email,
      name: payload.name,
      role: payload.role,
    };
  } catch {
    return null;
  }
}

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifyJwt(token);
}

export function buildSessionCookieOptions(mode: SecurityMode) {
  if (mode === 'secure') {
    return {
      httpOnly: true,
      sameSite: 'lax' as const,
      secure: false, // localhost HTTP demo (w produkcji: true / HTTPS)
      path: '/',
      maxAge: 7200,
    };
  }
  return {
    httpOnly: false, // celowo podatne na odczyt przez document.cookie w Stored XSS
    sameSite: 'lax' as const,
    secure: false,
    path: '/',
    maxAge: 7200,
  };
}
