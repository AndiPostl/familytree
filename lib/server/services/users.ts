import { HttpError } from '../errors';
import { canonicalEmail, isEmail, sameEmail } from '../session';

/**
 * Zugelassene Konten. Administratoren stehen fest in der Konfiguration (`ADMIN_EMAILS`) und
 * lassen sich in der App nicht ändern – so kann sich niemand selbst hochstufen oder die
 * Administratoren aussperren. Hier liegen nur die Konten, die lesen dürfen.
 */

export type AccessUser = { email: string; role: 'admin' | 'viewer'; addedBy?: string; createdAt?: string };

type UserRow = { email: string; added_by: string | null; created_at: string };

export async function listViewers(db: D1Database): Promise<AccessUser[]> {
  const result = await db.prepare('SELECT email, added_by, created_at FROM app_users ORDER BY email').all<UserRow>();
  return result.results.map((row) => ({ email: row.email, role: 'viewer' as const, addedBy: row.added_by ?? undefined, createdAt: row.created_at }));
}

/** Alle Konten mit Zugriff: zuerst die festen Administratoren, dann die Lesekonten. */
export async function listUsers(db: D1Database, adminEmails: string[]): Promise<AccessUser[]> {
  return [...adminEmails.map((email) => ({ email, role: 'admin' as const })), ...await listViewers(db)];
}

/** Rolle einer angemeldeten Adresse – `null` heißt: kein Zugriff. */
export async function roleOf(db: D1Database, adminEmails: string[], email: string): Promise<'admin' | 'viewer' | null> {
  if (adminEmails.some((admin) => sameEmail(admin, email))) return 'admin';
  const viewers = await listViewers(db);
  return viewers.some((viewer) => sameEmail(viewer.email, email)) ? 'viewer' : null;
}

export async function addViewer(db: D1Database, adminEmails: string[], value: unknown, addedBy: string): Promise<AccessUser> {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!isEmail(email)) throw new HttpError(400, 'Bitte eine gültige E-Mail-Adresse eintragen.');
  if (adminEmails.some((admin) => sameEmail(admin, email))) throw new HttpError(400, 'Diese Adresse ist bereits Administrator.');
  const viewers = await listViewers(db);
  if (viewers.some((viewer) => sameEmail(viewer.email, email))) throw new HttpError(400, 'Diese Adresse hat bereits Lesezugriff.');
  const createdAt = new Date().toISOString();
  await db.prepare('INSERT INTO app_users (email, role, added_by, created_at) VALUES (?, ?, ?, ?)').bind(email, 'viewer', addedBy, createdAt).run();
  return { email, role: 'viewer', addedBy, createdAt };
}

export async function removeViewer(db: D1Database, value: unknown): Promise<void> {
  const email = typeof value === 'string' ? value : '';
  const viewers = await listViewers(db);
  const matches = viewers.filter((viewer) => canonicalEmail(viewer.email) === canonicalEmail(email));
  if (!matches.length) throw new HttpError(404, 'Diese Adresse hat keinen Lesezugriff.');
  await db.batch(matches.map((viewer) => db.prepare('DELETE FROM app_users WHERE email = ?').bind(viewer.email)));
}
