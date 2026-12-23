import { getDb } from '@/lib/db';

export type SecurityMode = 'vulnerable' | 'secure';

export function getSecurityMode(): SecurityMode {
  const db = getDb();
  const row = db
    .prepare('SELECT value FROM settings WHERE key = ?')
    .get('security_mode') as { value: string } | undefined;
  return row?.value === 'secure' ? 'secure' : 'vulnerable';
}

export function setSecurityMode(mode: SecurityMode): void {
  const db = getDb();
  db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run('security_mode', mode);
}
