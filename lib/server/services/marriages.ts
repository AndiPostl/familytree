import { isValidDateInput, toIsoDate } from '../../age';
import { orderPair } from '../../marriages';
import type { Marriage, MarriageDraft } from '../../types';
import { HttpError } from '../errors';
import { validSourceUrl } from '../validate';

type MarriageRow = {
  id: string; person_a_id: string; person_b_id: string; marriage_date: string | null; marriage_date_uncertain: number | null; divorce_date: string | null;
  place: string | null; source_url: string | null; notes: string | null; created_at: string; updated_at: string;
};

const COLUMNS = 'id, person_a_id, person_b_id, marriage_date, marriage_date_uncertain, divorce_date, place, source_url, notes, created_at, updated_at';

function toMarriage(row: MarriageRow): Marriage {
  return {
    id: row.id, personAId: row.person_a_id, personBId: row.person_b_id, marriageDate: row.marriage_date ?? undefined,
    marriageDateUncertain: row.marriage_date_uncertain ? true : undefined,
    divorceDate: row.divorce_date ?? undefined, place: row.place ?? undefined, sourceUrl: row.source_url ?? undefined, notes: row.notes ?? undefined,
    createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

export function validateDrafts(value: unknown): MarriageDraft[] {
  if (!Array.isArray(value)) throw new HttpError(400, 'Ungültige Ehedaten.');
  value.forEach((entry) => {
    const draft = (entry ?? {}) as Partial<MarriageDraft>;
    if (typeof draft.partnerId !== 'string' || !draft.partnerId) throw new HttpError(400, 'Ungültige Ehedaten: Ehepartner fehlt.');
    if (!isValidDateInput(draft.marriageDate) || !isValidDateInput(draft.divorceDate)) {
      throw new HttpError(400, 'Ungültige Ehedaten: Datum als TT.MM.JJJJ, MM.JJJJ oder JJJJ angeben.');
    }
    validSourceUrl(draft.sourceUrl);
  });
  return value as MarriageDraft[];
}

export async function listMarriages(db: D1Database): Promise<Marriage[]> {
  const result = await db.prepare(`SELECT ${COLUMNS} FROM marriages ORDER BY marriage_date IS NULL, marriage_date`).all<MarriageRow>();
  return result.results.map(toMarriage);
}

function insertStatement(db: D1Database, personId: string, draft: MarriageDraft, timestamp: string) {
  const [a, b] = orderPair(personId, draft.partnerId);
  return db.prepare(`INSERT INTO marriages (${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(
    // Wie bei Personen: Datumsangaben werden in der Speicherform abgelegt.
    draft.id || crypto.randomUUID(), a, b, toIsoDate(draft.marriageDate) || null, draft.marriageDateUncertain ? 1 : 0, toIsoDate(draft.divorceDate) || null,
    draft.place?.trim() || null, validSourceUrl(draft.sourceUrl), draft.notes?.trim() || null, timestamp, timestamp,
  );
}

/**
 * Schreibt eine vollständige Ehe unverändert zurück – für die Wiederherstellung einer Sicherung.
 * Nutzt dieselbe Spaltenliste wie alle anderen Zugriffe: Kommt eine Spalte dazu, kann die
 * Wiederherstellung sie nicht mehr stillschweigend verlieren.
 */
export function marriageStatement(db: D1Database, marriage: Marriage, timestamp: string) {
  const [a, b] = orderPair(marriage.personAId, marriage.personBId);
  return db.prepare(`INSERT INTO marriages (${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(
    marriage.id, a, b, marriage.marriageDate ?? null, marriage.marriageDateUncertain ? 1 : 0, marriage.divorceDate ?? null,
    marriage.place ?? null, marriage.sourceUrl ?? null, marriage.notes ?? null, marriage.createdAt ?? timestamp, marriage.updatedAt ?? timestamp,
  );
}

/** Ersetzt sämtliche Ehen einer Person durch die übergebene Liste. */
export async function replaceMarriagesFor(db: D1Database, personId: string, drafts: MarriageDraft[]) {
  if (drafts.some((entry) => entry.partnerId === personId)) throw new HttpError(400, 'Eine Person kann nicht mit sich selbst verheiratet sein.');
  const timestamp = new Date().toISOString();
  const seen = new Set<string>();
  const entries = drafts.filter((entry) => {
    const key = `${entry.partnerId}|${entry.marriageDate ?? ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  await db.batch([
    db.prepare('DELETE FROM marriages WHERE person_a_id = ? OR person_b_id = ?').bind(personId, personId),
    ...entries.map((entry) => insertStatement(db, personId, entry, timestamp)),
  ]);
}

/** Fügt eine einzelne Ehe hinzu, ohne bestehende anzutasten. */
export async function addMarriage(db: D1Database, personId: string, draft: MarriageDraft): Promise<Marriage> {
  if (draft.partnerId === personId) throw new HttpError(400, 'Eine Person kann nicht mit sich selbst verheiratet sein.');
  const timestamp = new Date().toISOString();
  const id = draft.id || crypto.randomUUID();
  const [a, b] = orderPair(personId, draft.partnerId);
  const twin = await db.prepare("SELECT id FROM marriages WHERE person_a_id = ? AND person_b_id = ? AND IFNULL(marriage_date, '') = ?")
    .bind(a, b, toIsoDate(draft.marriageDate) || '').first<{ id: string }>();
  if (twin) throw new HttpError(400, 'Diese Ehe ist bereits eingetragen.');
  await insertStatement(db, personId, { ...draft, id }, timestamp).run();
  return { id, personAId: a, personBId: b, marriageDate: toIsoDate(draft.marriageDate) || undefined, marriageDateUncertain: draft.marriageDateUncertain || undefined, divorceDate: toIsoDate(draft.divorceDate) || undefined, place: draft.place || undefined, sourceUrl: validSourceUrl(draft.sourceUrl) ?? undefined, notes: draft.notes || undefined, createdAt: timestamp, updatedAt: timestamp };
}

export async function deleteMarriage(db: D1Database, id: string) {
  const result = await db.prepare('DELETE FROM marriages WHERE id = ?').bind(id).run();
  if (!result.meta.changes) throw new HttpError(404, `Ehe „${id}“ nicht gefunden.`);
}
