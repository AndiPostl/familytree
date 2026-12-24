import { orderPair } from '../marriages';
import type { Person } from '../types';
import { personStatement } from './services/people';

/**
 * Beispieldaten für eine leere Datenbank – eine erfundene Familie „Muster“ über drei
 * Generationen, damit die App beim ersten Start etwas zeigt. Sobald Daten vorhanden
 * sind (Import, Sicherung, eigene Eingaben), wird nichts mehr eingespielt.
 */

const importedAt = '2026-01-01T00:00:00.000Z';
const at = { createdAt: importedAt, updatedAt: importedAt };

export const SEED_PEOPLE: Person[] = [
  { id: 'M1', firstName: 'Anna', lastName: 'Muster', birthName: 'Berger', birthDate: '1950-04-12', gender: 'weiblich', birthPlace: 'Salzburg', occupation: 'Lehrerin', notes: 'Hauptperson der Beispieldaten', fatherId: 'M3', motherId: 'M4', ...at },
  { id: 'M2', firstName: 'Karl', lastName: 'Muster', birthDate: '1948-09-30', gender: 'männlich', birthPlace: 'Hallein', occupation: 'Tischler', ...at },
  { id: 'M3', firstName: 'Josef', lastName: 'Berger', birthDate: '1920-02-03', deathDate: '1995-11-20', deathPlace: 'Salzburg', gender: 'männlich', birthPlace: 'Golling', occupation: 'Landwirt', fatherId: 'M5', motherId: 'M6', ...at },
  { id: 'M4', firstName: 'Maria', lastName: 'Berger', birthName: 'Huber', birthDate: '1924-07-15', deathDate: '2010-01-08', gender: 'weiblich', birthPlace: 'Kuchl', ...at },
  { id: 'M5', firstName: 'Franz', lastName: 'Berger', birthDate: '1890', deathDate: '1960-03-01', gender: 'männlich', birthPlace: 'Golling', occupation: 'Landwirt', sources: 'Pfarrmatrik Golling, Taufbuch VII', ...at },
  { id: 'M6', firstName: 'Theresia', lastName: 'Berger', birthName: 'Wieser', birthDate: '1895-12-24', deathDate: '1970-05-05', gender: 'weiblich', birthPlace: 'Abtenau', ...at },
  { id: 'M7', firstName: 'Lisa', lastName: 'Muster', birthDate: '1975-03-03', gender: 'weiblich', birthPlace: 'Salzburg', fatherId: 'M2', motherId: 'M1', ...at },
];

export const SEED_MARRIAGES: { personAId: string; personBId: string; marriageDate?: string; place?: string }[] = [
  { personAId: 'M1', personBId: 'M2', marriageDate: '1972-06-10', place: 'Salzburg' },
  { personAId: 'M3', personBId: 'M4', marriageDate: '1947-05-03', place: 'Golling' },
  { personAId: 'M5', personBId: 'M6', marriageDate: '1919' },
];

/** Füllt eine leere Datenbank einmalig mit den Beispieldaten. Die Hauptansicht legt `listTrees` an. */
export async function seedWhenEmpty(db: D1Database) {
  const seeded = await db.prepare("SELECT value FROM app_meta WHERE key = 'people_seeded'").first<{ value: string }>();
  if (seeded) return;
  const count = await db.prepare('SELECT COUNT(*) AS total FROM people').first<{ total: number }>();
  const statements: D1PreparedStatement[] = [];
  if (Number(count?.total ?? 0) === 0) {
    SEED_PEOPLE.forEach((person) => statements.push(personStatement(db, person)));
    SEED_MARRIAGES.forEach((marriage) => {
      const [a, b] = orderPair(marriage.personAId, marriage.personBId);
      statements.push(db.prepare('INSERT INTO marriages (id, person_a_id, person_b_id, marriage_date, place, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(crypto.randomUUID(), a, b, marriage.marriageDate ?? null, marriage.place ?? null, importedAt, importedAt));
    });
  }
  statements.push(db.prepare("INSERT INTO app_meta (key, value) VALUES ('people_seeded', '1')"));
  await db.batch(statements);
}
