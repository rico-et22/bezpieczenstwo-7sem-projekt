import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { getSecurityMode } from '@/lib/mode';

interface ResultWithPatient {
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

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json(
      { error: 'Brak uwierzytelnienia (zaloguj się).' },
      { status: 401 }
    );
  }
  if (session.role !== 'patient') {
    return NextResponse.json(
      { error: 'Brak uprawnień — panel wyników dostępny wyłącznie dla pacjentów.' },
      { status: 403 }
    );
  }

  const { id } = await params;
  const numericId = Number(id);
  const mode = getSecurityMode();
  const db = getDb();

  if (!Number.isFinite(numericId)) {
    return NextResponse.json({ error: 'Not found', mode }, { status: 404 });
  }

  // ================= TRYB PODATNY (IDOR / BOLA) =================
  if (mode === 'vulnerable') {
    const result = db
      .prepare(
        `SELECT r.*, u.name AS patient_name, u.pesel AS patient_pesel, u.email AS patient_email
         FROM results r
         JOIN users u ON u.id = r.patient_id
         WHERE r.id = ?`
      )
      .get(numericId) as ResultWithPatient | undefined;

    if (!result) {
      return NextResponse.json(
        {
          error: 'Not found',
          mode,
          executedSql: `SELECT * FROM results WHERE id = ${numericId}`,
        },
        { status: 404 }
      );
    }

    const isForeignRecord = result.patient_id !== session.userId;

    return NextResponse.json({
      result,
      isForeignRecord,
      mode,
      executedSql: `SELECT * FROM results WHERE id = ${numericId}  -- BRAK warunku patient_id!`,
      mechanism: isForeignRecord
        ? `WYCIEK IDOR/BOLA: Serwer zwrócił wynik pacjenta #${result.patient_id} (${result.patient_name}) użytkownikowi #${session.userId} (${session.name}).`
        : 'Odczyt własnego wyniku (ale brak sprawdzania właściciela w zapytaniu SQL).',
    });
  }

  // ================= TRYB ZABEZPIECZONY (Listing 2.3 LaTeX) =================
  const result = db
    .prepare(
      `SELECT r.*, u.name AS patient_name, u.pesel AS patient_pesel, u.email AS patient_email
       FROM results r
       JOIN users u ON u.id = r.patient_id
       WHERE r.id = ? AND r.patient_id = ?`
    )
    .get(numericId, session.userId) as ResultWithPatient | undefined;

  if (!result) {
    return NextResponse.json(
      {
        error: 'Not found',
        mode,
        executedSql: `SELECT * FROM results WHERE id = ? AND patient_id = ?  [params: id=${numericId}, userId=${session.userId}]`,
        mechanism:
          'Weryfikacja właściciela z podpisanego JWT (WHERE id = ? AND patient_id = ?) -> HTTP 404 (nie ujawnia istnienia zasobu).',
      },
      { status: 404 }
    );
  }

  return NextResponse.json({
    result,
    isForeignRecord: false,
    mode,
    executedSql: `SELECT * FROM results WHERE id = ? AND patient_id = ?  [params: id=${numericId}, userId=${session.userId}]`,
    mechanism: 'Zweryfikowano właściciela zasobu na podstawie podpisanego tokenu JWT.',
  });
}
