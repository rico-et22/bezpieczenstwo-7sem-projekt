import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { getSecurityMode } from '@/lib/mode';

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Brak uwierzytelnienia.' }, { status: 401 });
  }

  const scope = new URL(req.url).searchParams.get('scope');
  const db = getDb();
  const mode = getSecurityMode();

  if (scope === 'doctor') {
    if (session.role !== 'doctor') {
      return NextResponse.json(
        { error: 'Brak uprawnień — Panel Lekarza dostępny wyłącznie dla lekarzy.' },
        { status: 403 }
      );
    }

    const notes = db
      .prepare(
        `SELECT n.id, n.patient_id, n.content, n.created_at,
                u.name AS patient_name, u.pesel AS patient_pesel, u.email AS patient_email
         FROM notes n
         JOIN users u ON u.id = n.patient_id
         ORDER BY n.id DESC`
      )
      .all();

    return NextResponse.json({ notes, mode });
  }

  if (session.role !== 'patient') {
    return NextResponse.json(
      { error: 'Brak uprawnień — widok dostępny wyłącznie dla pacjentów.' },
      { status: 403 }
    );
  }

  const notes = db
    .prepare(
      `SELECT n.id, n.patient_id, n.content, n.created_at,
              u.name AS patient_name, u.pesel AS patient_pesel, u.email AS patient_email
       FROM notes n
       JOIN users u ON u.id = n.patient_id
       WHERE n.patient_id = ?
       ORDER BY n.id DESC`
    )
    .all(session.userId);

  return NextResponse.json({ notes, mode });
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Brak uwierzytelnienia.' }, { status: 401 });
  }

  if (session.role !== 'patient') {
    return NextResponse.json(
      { error: 'Tylko pacjent może wysłać notatkę do lekarza.' },
      { status: 403 }
    );
  }

  let body: { content?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Nieprawidłowy JSON' }, { status: 400 });
  }

  const content = typeof body.content === 'string' ? body.content.trim() : '';
  if (!content) {
    return NextResponse.json({ error: 'Treść notatki nie może być pusta.' }, { status: 400 });
  }

  const db = getDb();
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const info = db
    .prepare('INSERT INTO notes (patient_id, content, created_at) VALUES (?, ?, ?)')
    .run(session.userId, content, now);

  const mode = getSecurityMode();

  return NextResponse.json(
    {
      ok: true,
      id: Number(info.lastInsertRowid),
      mode,
      message:
        mode === 'vulnerable'
          ? 'Notatka zapisana w bazie SQLite bez sanitacji — wyloguj się, zaloguj jako lekarz i otwórz Panel Lekarza (/doctor), aby zobaczyć wykonanie skryptu Stored XSS.'
          : 'Notatka zapisana w bazie SQLite — w trybie zabezpieczonym Panel Lekarza wyświetli ją wyłącznie jako bezpieczny tekst (JSX Escaping + CSP).',
    },
    { status: 201 }
  );
}
