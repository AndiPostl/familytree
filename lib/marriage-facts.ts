// Abgeleitete Angaben zu einer Ehe: Alter der Partner bei der Trauung und Dauer der Ehe.

import { parseDate, yearsBetween, type ParsedDate } from './age';
import { fullName } from './person-format';
import type { Marriage, Person } from './types';

export type MarriageFacts = {
  /** Je Partner: Name und Alter bei der Trauung – leer, wenn Geburts- oder Heiratsdatum fehlt. */
  agesAtWedding: { name: string; years: number; approximate: boolean }[];
  /** Vollendete Ehejahre bis zur Scheidung, zum Tod des zuerst Verstorbenen oder bis heute. */
  duration?: { years: number; approximate: boolean; until: 'scheidung' | 'tod' | 'heute' };
  /** Fertige Zeile für Karte und Detailansicht, z. B. „Ernst 35, Erna 43 · 44 Jahre verheiratet“. */
  label: string;
};

const today = (): ParsedDate => {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate(), precision: 'day' };
};

const rough = (a: ParsedDate, b: ParsedDate) => a.precision !== 'day' || b.precision !== 'day';
const jahre = (years: number, approximate: boolean) => `${approximate ? 'ca. ' : ''}${years} ${years === 1 ? 'Jahr' : 'Jahre'}`;

/**
 * Was sich aus Heiratsdatum, Geburtsdaten und Ende der Ehe ableiten lässt.
 *
 * Das Ende ist die Scheidung, sonst der Tod des zuerst verstorbenen Partners, sonst heute –
 * in dieser Reihenfolge, weil eine Ehe mit dem ersten der beiden Ereignisse endet.
 */
export function marriageFacts(marriage: Marriage, partners: (Person | undefined)[]): MarriageFacts {
  const wedding = parseDate(marriage.marriageDate);
  const known = partners.filter((person): person is Person => Boolean(person));

  const agesAtWedding = wedding ? known.flatMap((person) => {
    const birth = parseDate(person.birthDate);
    if (!birth) return [];
    const years = yearsBetween(birth, wedding);
    return years < 0 ? [] : [{ name: person.firstName || fullName(person), years, approximate: rough(birth, wedding) }];
  }) : [];

  let duration: MarriageFacts['duration'];
  if (wedding) {
    const divorce = parseDate(marriage.divorceDate);
    const deaths = known.map((person) => parseDate(person.deathDate)).filter((date): date is ParsedDate => Boolean(date));
    // Der zuerst verstorbene Partner beendet die Ehe.
    const firstDeath = deaths.length
      ? deaths.reduce((earliest, current) => (current.year * 10000 + (current.month ?? 0) * 100 + (current.day ?? 0))
        < (earliest.year * 10000 + (earliest.month ?? 0) * 100 + (earliest.day ?? 0)) ? current : earliest)
      : undefined;
    const end = divorce ?? firstDeath ?? today();
    const until = divorce ? 'scheidung' as const : firstDeath ? 'tod' as const : 'heute' as const;
    const years = yearsBetween(wedding, end);
    if (years >= 0) duration = { years, approximate: rough(wedding, end), until };
  }

  const parts: string[] = [];
  if (agesAtWedding.length) {
    parts.push(`bei der Trauung ${agesAtWedding.map((entry) => `${entry.name} ${entry.approximate ? 'ca. ' : ''}${entry.years}`).join(', ')}`);
  }
  if (duration) {
    const suffix = duration.until === 'heute' ? 'verheiratet' : duration.until === 'scheidung' ? 'bis zur Scheidung' : 'bis zum Tod';
    parts.push(`${jahre(duration.years, duration.approximate)} ${suffix}`);
  }
  return { agesAtWedding, duration, label: parts.join(' · ') };
}
