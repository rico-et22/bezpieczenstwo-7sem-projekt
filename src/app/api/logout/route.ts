import { NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME } from '@/lib/auth';
import { getSecurityMode } from '@/lib/mode';

export async function POST() {
  const mode = getSecurityMode();
  const response = NextResponse.json({ ok: true, mode });

  response.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: mode === 'secure',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });

  if (mode === 'secure') {
    response.headers.set('Clear-Site-Data', '"cookies", "storage"');
  }

  return response;
}
