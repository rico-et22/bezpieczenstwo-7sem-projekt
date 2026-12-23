import { NextResponse } from 'next/server';
import { getDb, type VisitRow } from '@/lib/db';
import { getSession } from '@/lib/auth';

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Brak uwierzytelnienia.' }, { status: 401 });
  }
  if (session.role !== 'patient') {
    return NextResponse.json(
      { error: 'Brak uprawnień — historia wizyt dostępna wyłącznie dla pacjentów.' },
      { status: 403 }
    );
  }

  const db = getDb();
  const visits = db
    .prepare('SELECT * FROM visits WHERE patient_id = ? ORDER BY visit_date DESC')
    .all(session.userId) as VisitRow[];

  return NextResponse.json({ visits });
}
