// Plausibilitätsprüfungen über den gesamten Bestand.
//
// Historische Daten sind oft nur jahresgenau. Eine Prüfung, die dabei Fehlalarm schlägt, macht
// die Markierung wertlos – deshalb wird hier nur gemeldet, was auch bei ungünstigster Auslegung
// der unvollständigen Angaben noch zutrifft. Bei zwei taggenauen Daten ist die Jahresdifferenz
// exakt; sobald Tag oder Monat fehlt, kann das wahre Alter ein Jahr darunter liegen.

import { parseDate, yearsBetween, type ParsedDate } from './age';
import { fullName } from './person-format';
import type { Marriage, Person } from './types';

/** Grenzwerte der Prüfregeln – in den Einstellungen anpassbar, weil sie Ermessenssache sind. */
export type CheckLimits = {
  /** Mindestalter bei erster Eheschließung und beim ersten Kind. */
  minAdultAge: number;
  /** Ab diesem Alter gilt eine Lebensspanne als prüfenswert. */
  maxAge: number;
  /** Ab diesem Alter gilt eine Geburt als prüfenswert. */
  maxMotherAge: number;
};

export const DEFAULT_CHECK_LIMITS: CheckLimits = { minAdultAge: 17, maxAge: 100, maxMotherAge: 45 };

/** Sinnvolle Spannen für die Eingabe – außerhalb davon wird die Regel unbrauchbar. */
export const CHECK_LIMIT_RANGES: Record<keyof CheckLimits, { min: number; max: number; label: string; hint: string }> = {
  minAdultAge: { min: 10, max: 30, label: 'Mindestalter bei Ehe und erstem Kind', hint: 'Darunter wird die Person rot markiert.' },
  maxAge: { min: 80, max: 120, label: 'Auffälliges Lebensalter ab', hint: 'Gilt nur, wenn ein Sterbedatum hinterlegt ist.' },
  maxMotherAge: { min: 35, max: 60, label: 'Auffälliges Alter der Mutter bei einer Geburt ab', hint: 'Zählt nur, wo die Person als Mutter eingetragen ist.' },
};

export type IssueRule = 'ehe-zu-jung' | 'kind-zu-jung' | 'sehr-alt' | 'spaete-mutter';

export type PersonIssue = { rule: IssueRule; text: string };

const approximate = (from: ParsedDate, to: ParsedDate) => from.precision !== 'day' || to.precision !== 'day';

/** Obergrenze des möglichen Alters – bei unvollständigen Angaben kann es niedriger sein. */
const atMost = (from: ParsedDate, to: ParsedDate) => yearsBetween(from, to);

/** Untergrenze des möglichen Alters. */
const atLeast = (from: ParsedDate, to: ParsedDate) => yearsBetween(from, to) - (approximate(from, to) ? 1 : 0);

const jahre = (count: number) => `${count} Jahre`;

/** Frühestes von mehreren Daten – unvollständige Angaben zählen mit. */
function earliest(values: (string | undefined)[]): ParsedDate | null {
  const parsed = values.map((value) => parseDate(value)).filter((value): value is ParsedDate => value !== null);
  if (!parsed.length) return null;
  return parsed.reduce((best, current) => {
    const key = (date: ParsedDate) => date.year * 10000 + (date.month ?? 0) * 100 + (date.day ?? 0);
    return key(current) < key(best) ? current : best;
  });
}

/**
 * Prüft alle Personen und liefert je Person die gefundenen Auffälligkeiten.
 * Personen ohne Befund fehlen in der Map.
 */
export function findIssues(people: Person[], marriages: Marriage[], limits: CheckLimits = DEFAULT_CHECK_LIMITS): Map<string, PersonIssue[]> {
  const byId = new Map(people.map((person) => [person.id, person]));
  const childrenOf = new Map<string, Person[]>();
  const add = (parentId: string | undefined, child: Person) => {
    if (!parentId) return;
    const list = childrenOf.get(parentId) ?? [];
    list.push(child);
    childrenOf.set(parentId, list);
  };
  people.forEach((child) => { add(child.fatherId, child); add(child.motherId, child); });

  const marriageDates = new Map<string, (string | undefined)[]>();
  marriages.forEach((entry) => {
    [entry.personAId, entry.personBId].forEach((id) => {
      marriageDates.set(id, [...(marriageDates.get(id) ?? []), entry.marriageDate]);
    });
  });

  const result = new Map<string, PersonIssue[]>();
  people.forEach((person) => {
    const birth = parseDate(person.birthDate);
    const issues: PersonIssue[] = [];
    const children = childrenOf.get(person.id) ?? [];

    if (birth) {
      // Lebensspanne: nur bei hinterlegtem Sterbedatum. Ohne Sterbedatum wäre jede alte Person
      // auffällig, obwohl dort schlicht die Angabe fehlt – dafür gibt es bereits „†?“ auf der Karte.
      const death = parseDate(person.deathDate);
      if (death && atLeast(birth, death) > limits.maxAge) {
        issues.push({ rule: 'sehr-alt', text: `Wird ${jahre(atLeast(birth, death))} alt` });
      }

      const firstMarriage = earliest(marriageDates.get(person.id) ?? []);
      if (firstMarriage && atMost(birth, firstMarriage) < limits.minAdultAge) {
        issues.push({ rule: 'ehe-zu-jung', text: `Bei der Eheschließung ${firstMarriage.year} erst ${jahre(Math.max(0, atMost(birth, firstMarriage)))} alt` });
      }

      const firstChild = earliest(children.map((child) => child.birthDate));
      if (firstChild && atMost(birth, firstChild) < limits.minAdultAge) {
        issues.push({ rule: 'kind-zu-jung', text: `Beim ersten Kind ${firstChild.year} erst ${jahre(Math.max(0, atMost(birth, firstChild)))} alt` });
      }

      // Späte Mutterschaft zählt nur, wo die Person als Mutter eingetragen ist.
      children
        .filter((child) => child.motherId === person.id)
        .forEach((child) => {
          const childBirth = parseDate(child.birthDate);
          if (!childBirth || atLeast(birth, childBirth) <= limits.maxMotherAge) return;
          issues.push({ rule: 'spaete-mutter', text: `Bekommt mit ${atLeast(birth, childBirth)} Jahren noch ein Kind (${fullName(byId.get(child.id) ?? child)}, ${childBirth.year})` });
        });
    }

    if (issues.length) result.set(person.id, issues);
  });
  return result;
}

/**
 * Sucht einen Kreis in der Abstammung – jemand, der über Vater- oder Mutterverweise sein
 * eigener Vorfahr wäre. Liefert die erste betroffene Person oder `null`. Geprüft werden nur
 * die Ketten ab `startIds` (Standard: alle), damit eine einzelne Änderung nicht den ganzen
 * Bestand durchlaufen muss.
 */
export function findAncestorCycle(people: Person[], startIds?: string[]): Person | null {
  const byId = new Map(people.map((person) => [person.id, person]));
  const clean = new Set<string>();
  for (const startId of startIds ?? people.map((person) => person.id)) {
    const path = new Set<string>();
    const walk = (id: string): Person | null => {
      const person = byId.get(id);
      if (!person || clean.has(id)) return null;
      if (path.has(id)) return person;
      path.add(id);
      const found = [person.fatherId, person.motherId].reduce<Person | null>((hit, parentId) => hit ?? (parentId ? walk(parentId) : null), null);
      path.delete(id);
      if (!found) clean.add(id);
      return found;
    };
    const hit = walk(startId);
    if (hit) return hit;
  }
  return null;
}
