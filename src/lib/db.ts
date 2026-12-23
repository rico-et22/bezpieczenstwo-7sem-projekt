import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';

export interface UserRow {
  id: number;
  email: string;
  password: string;
  password_hash: string;
  name: string;
  pesel: string;
  role: 'patient' | 'doctor';
  failed_attempts: number;
  locked_until: number;
}

export interface PublicUser {
  id: number;
  email: string;
  name: string;
  pesel: string;
  role: 'patient' | 'doctor';
}

export interface ResultRow {
  id: number;
  patient_id: number;
  exam_name: string;
  result_value: string;
  reference_range: string;
  unit: string;
  exam_date: string;
  doctor_notes: string;
}

export interface VisitRow {
  id: number;
  patient_id: number;
  doctor_name: string;
  specialty: string;
  visit_date: string;
  summary: string;
}

export interface NoteRow {
  id: number;
  patient_id: number;
  content: string;
  created_at: string;
}

export interface AttackerLogRow {
  id: number;
  payload: string;
  user_agent: string;
  created_at: string;
}

const DB_DIR = path.join(process.cwd(), 'data');
const DB_PATH = path.join(DB_DIR, 'medklinika.db');

declare global {
  // eslint-disable-next-line no-var
  var __medKlinikaDb: Database.Database | undefined;
}

const INITIAL_USERS = [
  {
    id: 1,
    email: 'jan.kowalski@medklinika.pl',
    password: 'pacjent123',
    name: 'Jan Kowalski',
    pesel: '85041201234',
    role: 'patient' as const,
  },
  {
    id: 2,
    email: 'anna.nowak@medklinika.pl',
    password: 'sekretne456',
    name: 'Anna Nowak',
    pesel: '92072305678',
    role: 'patient' as const,
  },
  {
    id: 3,
    email: 'piotr.zielinski@medklinika.pl',
    password: 'zielony789',
    name: 'Piotr Zieliński',
    pesel: '78110509876',
    role: 'patient' as const,
  },
  {
    id: 4,
    email: 'dr.wisniewski@medklinika.pl',
    password: 'lekarz2026!',
    name: 'lek. Marek Wiśniewski',
    pesel: '74021804321',
    role: 'doctor' as const,
  },
];

const INITIAL_RESULTS = [
  {
    id: 101,
    patient_id: 1,
    exam_name: 'Morfologia krwi (CBC)',
    result_value: 'HGB 14.6',
    reference_range: '13.5 - 17.5',
    unit: 'g/dL',
    exam_date: '2026-10-12',
    doctor_notes: 'Wynik w granicach normy.',
  },
  {
    id: 102,
    patient_id: 1,
    exam_name: 'Glukoza na czczo',
    result_value: '108',
    reference_range: '70 - 99',
    unit: 'mg/dL',
    exam_date: '2026-10-15',
    doctor_notes: 'Nieznacznie podwyższona glikemia — kontrola za 4 tygodnie.',
  },
  {
    id: 103,
    patient_id: 2,
    exam_name: 'Test przesiewowy HIV Ag/Ab',
    result_value: 'Reaktywny (do weryfikacji)',
    reference_range: 'Niereaktywny',
    unit: '-',
    exam_date: '2026-10-18',
    doctor_notes: 'DANE SZCZEGÓLNEJ KATEGORII (Art. 9 RODO): Pilna konsultacja specjalistyczna.',
  },
  {
    id: 104,
    patient_id: 2,
    exam_name: 'Panel tarczycowy TSH',
    result_value: '6.84',
    reference_range: '0.27 - 4.20',
    unit: 'µIU/mL',
    exam_date: '2026-10-18',
    doctor_notes: 'Niedoczynność tarczycy — włączono Euthyrox N 50.',
  },
  {
    id: 105,
    patient_id: 3,
    exam_name: 'Marker nowotworowy PSA całkowity',
    result_value: '9.40',
    reference_range: '0.00 - 4.00',
    unit: 'ng/mL',
    exam_date: '2026-10-20',
    doctor_notes: 'DANE WRAŻLIWE: Skierowanie na pilną diagnostykę urologiczną.',
  },
];

const INITIAL_VISITS = [
  {
    patient_id: 1,
    doctor_name: 'lek. Marek Wiśniewski',
    specialty: 'Medycyna rodzinna (POZ)',
    visit_date: '2026-10-10',
    summary: 'Wizyta kontrolna. Zlecono morfologię krwi oraz poziom glukozy na czczo.',
  },
  {
    patient_id: 1,
    doctor_name: 'lek. Katarzyna Maj',
    specialty: 'Diabetologia',
    visit_date: '2026-09-18',
    summary: 'Omówienie diety o niskim indeksie glikemicznym. Zalecenie pomiaru glikemii rano.',
  },
  {
    patient_id: 2,
    doctor_name: 'lek. Marek Wiśniewski',
    specialty: 'Endokrynologia',
    visit_date: '2026-10-18',
    summary: 'Rozpoznano niedoczynność tarczycy, kontrola TSH za 6 tygodni.',
  },
];

const INITIAL_NOTE = {
  patient_id: 1,
  content: 'Od trzech dni odczuwam poranne zawroty głowy i wzmożone pragnienie.',
  created_at: '2026-10-22 09:15:00',
};

function ensureSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      pesel TEXT NOT NULL,
      role TEXT NOT NULL,
      failed_attempts INTEGER NOT NULL DEFAULT 0,
      locked_until INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS results (
      id INTEGER PRIMARY KEY,
      patient_id INTEGER NOT NULL,
      exam_name TEXT NOT NULL,
      result_value TEXT NOT NULL,
      reference_range TEXT NOT NULL,
      unit TEXT NOT NULL,
      exam_date TEXT NOT NULL,
      doctor_notes TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS visits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      doctor_name TEXT NOT NULL,
      specialty TEXT NOT NULL,
      visit_date TEXT NOT NULL,
      summary TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS attacker_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      payload TEXT NOT NULL,
      user_agent TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
}

export function getDb(): Database.Database {
  if (!globalThis.__medKlinikaDb) {
    fs.mkdirSync(DB_DIR, { recursive: true });
    const db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    ensureSchema(db);
    globalThis.__medKlinikaDb = db;
    seedDatabase(false);
  }
  return globalThis.__medKlinikaDb;
}

export function seedDatabase(forceReset = false): void {
  const db = globalThis.__medKlinikaDb ?? getDb();

  const existingMode = db
    .prepare('SELECT value FROM settings WHERE key = ?')
    .get('security_mode') as { value: string } | undefined;

  if (!existingMode) {
    const defaultMode = process.env.SECURITY_MODE === 'secure' ? 'secure' : 'vulnerable';
    db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run(
      'security_mode',
      defaultMode
    );
  }

  const userCount = (db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number }).cnt;
  if (userCount > 0 && !forceReset) {
    return;
  }

  const transaction = db.transaction(() => {
    if (forceReset) {
      db.exec('DELETE FROM users; DELETE FROM results; DELETE FROM visits; DELETE FROM notes; DELETE FROM attacker_logs;');
    }

    const insertUser = db.prepare(`
      INSERT INTO users (id, email, password, password_hash, name, pesel, role, failed_attempts, locked_until)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0)
    `);
    for (const u of INITIAL_USERS) {
      const hash = bcrypt.hashSync(u.password, 10);
      insertUser.run(u.id, u.email, u.password, hash, u.name, u.pesel, u.role);
    }

    const insertResult = db.prepare(`
      INSERT INTO results (id, patient_id, exam_name, result_value, reference_range, unit, exam_date, doctor_notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of INITIAL_RESULTS) {
      insertResult.run(
        r.id,
        r.patient_id,
        r.exam_name,
        r.result_value,
        r.reference_range,
        r.unit,
        r.exam_date,
        r.doctor_notes
      );
    }

    const insertVisit = db.prepare(`
      INSERT INTO visits (patient_id, doctor_name, specialty, visit_date, summary)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const v of INITIAL_VISITS) {
      insertVisit.run(v.patient_id, v.doctor_name, v.specialty, v.visit_date, v.summary);
    }

    db.prepare('INSERT INTO notes (patient_id, content, created_at) VALUES (?, ?, ?)').run(
      INITIAL_NOTE.patient_id,
      INITIAL_NOTE.content,
      INITIAL_NOTE.created_at
    );
  });

  transaction();
}

export function resetSimulationState(fullDbReset = false): void {
  const db = getDb();
  const transaction = db.transaction(() => {
    db.prepare('UPDATE users SET failed_attempts = 0, locked_until = 0').run();
    db.prepare('DELETE FROM attacker_logs').run();
    if (fullDbReset) {
      db.prepare('DELETE FROM notes').run();
      db.prepare('INSERT INTO notes (patient_id, content, created_at) VALUES (?, ?, ?)').run(
        INITIAL_NOTE.patient_id,
        INITIAL_NOTE.content,
        INITIAL_NOTE.created_at
      );
    }
  });
  transaction();
}
