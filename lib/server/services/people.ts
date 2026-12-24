import { isValidDateInput, toIsoDate } from '../../age';
import { findAncestorCycle } from '../../checks';
import { GENDERS, LEGITIMACIES, PERSON_BOOLEAN_FIELDS, PERSON_TEXT_FIELDS, type Gender, type Legitimacy, type Person, type PersonInput } from '../../types';
import { HttpError } from '../errors';

type PersonRow = {
  id: string; first_name: string; last_name: string; birth_name: string | null; birth_date: string | null;
  death_date: string | null; death_place: string | null;
  gender: Gender; birth_place: string | null; residence: string | null; occupation: string | null; name_suffix: string | null;
  legitimacy: string | null; notes: string | null; sources: string | null;
  father_id: string | null; mother_id: string | null; father_unknown: number | null; mother_unknown: number | null;
  birth_date_uncertain: number | null; death_date_uncertain: number | null;
  created_at: string; updated_at: string;
};

const COLUMNS = `id, first_name, last_name, birth_name, birth_date, death_date, death_place,
  gender, birth_place, residence, occupation, name_suffix, legitimacy, notes, sources,
  father_id, mother_id, father_unknown, mother_unknown, birth_date_uncertain, death_date_uncertain, created_at, updated_at`;

const UPSERT = `
  INSERT INTO people (${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET
    first_name = excluded.first_name, last_name = excluded.last_name, birth_name = excluded.birth_name,
    birth_date = excluded.birth_date, death_date = excluded.death_date,
    death_place = excluded.death_place, gender = excluded.gender,
    birth_place = excluded.birth_place, residence = excluded.residence, occupation = excluded.occupation,
    name_suffix = excluded.name_suffix, legitimacy = excluded.legitimacy, notes = excluded.notes, sources = excluded.sources,
    father_id = excluded.father_id, mother_id = excluded.mother_id,
    father_unknown = excluded.father_unknown, mother_unknown = excluded.mother_unknown,
    birth_date_uncertain = excluded.birth_date_uncertain, death_date_uncertain = excluded.death_date_uncertain,
    created_at = excluded.created_at, updated_at = excluded.updated_at`;

export function personStatement(db: D1Database, person: Person) {
  return db.prepare(UPSERT).bind(
    // Datumsangaben immer in der Speicherform ablegen – egal, in welcher Schreibweise sie ankamen.
    person.id, person.firstName, person.lastName, person.birthName || null, toIsoDate(person.birthDate) || null,
    toIsoDate(person.deathDate) || null, person.deathPlace || null,
    person.gender, person.birthPlace || null, person.residence || null, person.occupation || null, person.nameSuffix || null,
    person.legitimacy || null, person.notes || null, person.sources || null,
    person.fatherId || null, person.motherId || null,
    // Ein eingetragener Elternteil schlägt das Häkchen „unbekannt“ – beides zugleich wäre widersprüchlich.
    person.fatherUnknown && !person.fatherId ? 1 : 0, person.motherUnknown && !person.motherId ? 1 : 0,
    person.birthDateUncertain ? 1 : 0, person.deathDateUncertain ? 1 : 0,
    person.createdAt, person.updatedAt,
  );
}

function toPerson(row: PersonRow): Person {
  return {
    id: row.id, firstName: row.first_name, lastName: row.last_name, birthName: row.birth_name ?? undefined,
    birthDate: row.birth_date ?? undefined, deathDate: row.death_date ?? undefined,
    deathPlace: row.death_place ?? undefined, gender: row.gender,
    birthPlace: row.birth_place ?? undefined, residence: row.residence ?? undefined, occupation: row.occupation ?? undefined,
    nameSuffix: row.name_suffix ?? undefined, legitimacy: LEGITIMACIES.includes(row.legitimacy as Legitimacy) ? row.legitimacy as Legitimacy : undefined,
    notes: row.notes ?? undefined,
    sources: row.sources ?? undefined, fatherId: row.father_id ?? undefined, motherId: row.mother_id ?? undefined,
    fatherUnknown: row.father_unknown ? true : undefined, motherUnknown: row.mother_unknown ? true : undefined,
    birthDateUncertain: row.birth_date_uncertain ? true : undefined, deathDateUncertain: row.death_date_uncertain ? true : undefined,
    createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

/** Prüft eine Liste vollständiger Personen (wie sie die Oberfläche schickt). */
export function validatePeople(value: unknown): Person[] {
  if (!Array.isArray(value)) throw new HttpError(400, 'Ungültige Personendaten.');
  value.forEach((person) => {
    const item = (person ?? {}) as Partial<Person>;
    const valid = typeof item.id === 'string' && item.id.length > 0 && typeof item.firstName === 'string'
      && typeof item.lastName === 'string' && GENDERS.includes(item.gender as Gender)
      && item.fatherId !== item.id && item.motherId !== item.id
      && (item.legitimacy === undefined || LEGITIMACIES.includes(item.legitimacy))
      && typeof item.createdAt === 'string' && typeof item.updatedAt === 'string'
      && PERSON_TEXT_FIELDS.every((field) => item[field] === undefined || item[field] === null || typeof item[field] === 'string')
      && [item.fatherId, item.motherId].every((id) => id === undefined || id === null || typeof id === 'string');
    if (!valid) throw new HttpError(400, 'Ungültige Personendaten.');
    if (!item.firstName!.trim() || !item.lastName!.trim()) throw new HttpError(400, 'Vorname und Nachname sind erforderlich.');
    if (!isValidDateInput(item.birthDate) || !isValidDateInput(item.deathDate)) {
      throw new HttpError(400, `${item.firstName} ${item.lastName}: Datum als TT.MM.JJJJ, MM.JJJJ oder JJJJ angeben.`);
    }
  });
  return value as Person[];
}

/** Niemand darf über Vater- oder Mutterverweise sein eigener Vorfahr werden. */
function assertNoCycle(all: Person[], changedIds?: string[]) {
  const hit = findAncestorCycle(all, changedIds);
  if (hit) throw new HttpError(400, `${hit.firstName} ${hit.lastName} wäre der eigene Vorfahr – bitte die Eltern prüfen.`);
}

/** Baut aus lockeren Eingaben (API, MCP) eine gültige Person – neue oder aktualisierte. */
export function personFromInput(input: Record<string, unknown>, existing?: Person): Person {
  const timestamp = new Date().toISOString();
  const base: PersonInput = existing ? { ...existing } : {
    firstName: '', lastName: '', gender: 'unbekannt',
  };
  PERSON_TEXT_FIELDS.forEach((field) => {
    if (!(field in input)) return;
    const value = input[field];
    if (value !== undefined && value !== null && typeof value !== 'string') throw new HttpError(400, `Feld „${field}“ muss Text sein.`);
    // Vor- und Nachname sind Pflicht; ob sie gesetzt sind, wird unten geprüft.
    (base as unknown as Record<string, string | undefined>)[field] = (value as string | null | undefined)?.trim() || undefined;
  });
  if ('gender' in input) {
    if (!GENDERS.includes(input.gender as Gender)) throw new HttpError(400, `Geschlecht muss eines von ${GENDERS.join(', ')} sein.`);
    base.gender = input.gender as Gender;
  }
  if ('legitimacy' in input) {
    const value = input.legitimacy;
    if (value && !LEGITIMACIES.includes(value as Legitimacy)) throw new HttpError(400, 'Ehelichkeit muss „ehelich“, „unehelich“ oder leer sein.');
    base.legitimacy = value ? value as Legitimacy : undefined;
  }
  PERSON_BOOLEAN_FIELDS.forEach((field) => {
    if (!(field in input)) return;
    const value = input[field];
    if (value !== undefined && value !== null && typeof value !== 'boolean') throw new HttpError(400, `Feld „${field}“ muss true oder false sein.`);
    (base as unknown as Record<string, boolean | undefined>)[field] = value ? true : undefined;
  });
  // Ein benannter Elternteil hat Vorrang vor dem Vermerk „unbekannt“.
  if (base.fatherId) base.fatherUnknown = undefined;
  if (base.motherId) base.motherUnknown = undefined;
  // Datumsangaben prüfen und gleich normalisieren, damit die Antwort dem Gespeicherten entspricht.
  (['birthDate', 'deathDate'] as const).forEach((field) => {
    if (!isValidDateInput(base[field])) throw new HttpError(400, `„${field}“: Datum als TT.MM.JJJJ, MM.JJJJ oder JJJJ angeben.`);
    base[field] = toIsoDate(base[field]) || undefined;
  });
  if (!base.firstName || !base.lastName) throw new HttpError(400, 'Vorname und Nachname sind erforderlich.');
  const id = existing?.id ?? (typeof input.id === 'string' && input.id.trim() ? input.id.trim() : crypto.randomUUID());
  if (base.fatherId === id || base.motherId === id) throw new HttpError(400, 'Eine Person kann nicht ihr eigener Elternteil sein.');
  return { ...base, id, createdAt: existing?.createdAt ?? timestamp, updatedAt: timestamp };
}

export async function listPeople(db: D1Database): Promise<Person[]> {
  const result = await db.prepare(`SELECT ${COLUMNS} FROM people ORDER BY last_name COLLATE NOCASE, first_name COLLATE NOCASE`).all<PersonRow>();
  return result.results.map(toPerson);
}

export async function getPerson(db: D1Database, id: string): Promise<Person | null> {
  const row = await db.prepare(`SELECT ${COLUMNS} FROM people WHERE id = ?`).bind(id).first<PersonRow>();
  return row ? toPerson(row) : null;
}

export async function requirePerson(db: D1Database, id: string): Promise<Person> {
  const person = await getPerson(db, id);
  if (!person) throw new HttpError(404, `Person „${id}“ nicht gefunden.`);
  return person;
}

export async function upsertPeople(db: D1Database, people: Person[]) {
  if (!people.length) return;
  // Gegen den Bestand prüfen, wie er nach dem Speichern aussähe.
  if (people.some((person) => person.fatherId || person.motherId)) {
    const incoming = new Map(people.map((person) => [person.id, person]));
    const merged = [...(await listPeople(db)).filter((person) => !incoming.has(person.id)), ...people];
    assertNoCycle(merged, people.map((person) => person.id));
  }
  await db.batch(people.map((person) => personStatement(db, person)));
}

/** Die gespeicherten Seiten (Bilder, PDFs) aller Urkunden der genannten Personen. */
async function storedPagesOf(db: D1Database, personIds: string[]): Promise<string[]> {
  const keys: string[] = [];
  // In Gruppen, weil eine Abfrage nur eine begrenzte Zahl von Platzhaltern verträgt.
  for (let start = 0; start < personIds.length; start += 50) {
    const group = personIds.slice(start, start + 50);
    const rows = await db.prepare(`SELECT f.object_key FROM document_files f JOIN documents d ON d.id = f.document_id WHERE d.person_id IN (${group.map(() => '?').join(', ')})`)
      .bind(...group).all<{ object_key: string }>();
    keys.push(...rows.results.map((row) => row.object_key));
  }
  return keys;
}

/**
 * Räumt die Dateien gelöschter Urkunden aus dem Dateispeicher. Läuft bewusst erst nach dem
 * Löschen in der Datenbank: Bleibt dabei etwas liegen, ist das nur belegter Platz – umgekehrt
 * stünde eine Urkunde ohne ihre Seiten da.
 */
async function discardPages(bucket: R2Bucket | undefined, keys: string[]) {
  if (!bucket) return;
  for (const key of keys) await bucket.delete(key).catch(() => undefined);
}

/**
 * Ersetzt den Bestand: Personen, die ihre ID behalten, werden nur aktualisiert und bleiben
 * damit ihren Stammbaumansichten und Urkunden zugeordnet; alle anderen fallen weg.
 */
export async function replacePeople(db: D1Database, people: Person[], bucket?: R2Bucket) {
  assertNoCycle(people);
  const keep = new Set(people.map((person) => person.id));
  const existing = await db.prepare('SELECT id FROM people').all<{ id: string }>();
  const removed = existing.results.map((row) => row.id).filter((id) => !keep.has(id));
  const pages = bucket ? await storedPagesOf(db, removed) : [];
  await db.batch([
    ...removed.map((id) => db.prepare('DELETE FROM marriages WHERE person_a_id = ? OR person_b_id = ?').bind(id, id)),
    ...removed.map((id) => db.prepare('DELETE FROM people WHERE id = ?').bind(id)),
    // Verweise auf Entfallene lösen – sonst zeigen Eltern und Hauptpersonen ins Leere.
    ...removed.map((id) => db.prepare('UPDATE tree_views SET root_person_id = NULL WHERE root_person_id = ?').bind(id)),
    ...people.map((person) => personStatement(db, person)),
  ]);
  await discardPages(bucket, pages);
}

/**
 * Löscht eine Person und löst alle Verweise auf sie. Urkunden und Ansichten folgen per Kaskade;
 * mit `bucket` verschwinden auch die Seiten der Urkunden aus dem Dateispeicher.
 */
export async function deletePerson(db: D1Database, id: string, bucket?: R2Bucket) {
  const updatedAt = new Date().toISOString();
  const pages = bucket ? await storedPagesOf(db, [id]) : [];
  await db.batch([
    db.prepare('UPDATE people SET father_id = NULL, updated_at = ? WHERE father_id = ?').bind(updatedAt, id),
    db.prepare('UPDATE people SET mother_id = NULL, updated_at = ? WHERE mother_id = ?').bind(updatedAt, id),
    db.prepare('DELETE FROM marriages WHERE person_a_id = ? OR person_b_id = ?').bind(id, id),
    db.prepare('DELETE FROM tree_members WHERE person_id = ?').bind(id),
    db.prepare('UPDATE tree_views SET root_person_id = NULL WHERE root_person_id = ?').bind(id),
    db.prepare('DELETE FROM people WHERE id = ?').bind(id),
  ]);
  await discardPages(bucket, pages);
}
