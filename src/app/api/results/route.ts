import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { getSecurityMode } from '@/lib/mode';

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Brak uwierzytelnienia (zaloguj się).' }, { status: 401 });
  }
  if (session.role !== 'patient') {
    return NextResponse.json(
      { error: 'Brak uprawnień — panel wyników dostępny wyłącznie dla pacjentów.' },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(req.url);
  const q = searchParams.get('q') ?? '';
  const mode = getSecurityMode();
  const db = getDb();

  if (mode === 'vulnerable') {
    const sql =
      q.trim().length === 0
        ? `SELECT id, exam_name, result_value, reference_range, exam_date FROM results WHERE patient_id = ${session.userId} ORDER BY exam_date DESC`
        : "SELECT id, exam_name, result_value, reference_range, exam_date FROM results WHERE patient_id = " +
          session.userId +
          " AND exam_name LIKE '%" +
          q +
          "%'";

    try {
      const results = db.prepare(sql).all();
      return NextResponse.json({
        results,
        executedSql: sql,
        mode,
        mechanism: 'Brak ochrony: sklejanie parametru q bezpośrednio z zapytaniem SQL (UNION SQLi)',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return NextResponse.json(
        {
          error: 'Błąd bazy danych SQLite: ' + message,
          executedSql: sql,
          mode,
          mechanism: 'Ujawnienie błędu SQLite (Information Disclosure)',
        },
        { status: 500 }
      );
    }
  }

  // Tryb zabezpieczony — zapytanie parametryzowane
  const sqlTemplate =
    'SELECT id, exam_name, result_value, reference_range, exam_date FROM results WHERE patient_id = ? AND exam_name LIKE ? ORDER BY exam_date DESC';
  const results = db.prepare(sqlTemplate).all(session.userId, `%${q}%`);

  return NextResponse.json({
    results,
    executedSql: `${sqlTemplate}  [params: userId=${session.userId}, like="%${q}%"]`,
    mode,
    mechanism: 'Zapytanie parametryzowane (Prepared Statement) — znak apostrofu traktowany jako tekst',
  });
}
