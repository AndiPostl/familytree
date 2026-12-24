// Auswertungen über den gesamten Bestand – reine Funktionen für den Reiter „Berichte“.

import { foldText } from './text';
import type { Marriage, Person } from './types';

export type NameCount = { name: string; count: number; share: number };

/**
 * Häufigkeit der Vornamen. Gezählt wird der Rufname, also das erste Wort des Vornamensfelds:
 * „Johann Max Stephan“ zählt als „Johann“. Schreibvarianten mit und ohne Akzent fallen zusammen,
 * angezeigt wird die häufigste Schreibweise.
 */
export function firstNameFrequency(people: Person[]): NameCount[] {
  const buckets = new Map<string, { spellings: Map<string, number>; count: number }>();
  people.forEach((person) => {
    const first = person.firstName.trim().split(/\s+/)[0];
    if (!first) return;
    const key = foldText(first);
    const bucket = buckets.get(key) ?? { spellings: new Map(), count: 0 };
    bucket.count += 1;
    bucket.spellings.set(first, (bucket.spellings.get(first) ?? 0) + 1);
    buckets.set(key, bucket);
  });
  const total = [...buckets.values()].reduce((sum, bucket) => sum + bucket.count, 0);
  return [...buckets.values()]
    .map((bucket) => {
      const name = [...bucket.spellings.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'de'))[0][0];
      return { name, count: bucket.count, share: total ? bucket.count / total : 0 };
    })
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'de'));
}

export type PlaceRole = 'Geburtsort' | 'Wohnort' | 'Sterbeort' | 'Trauungsort';

export type PlacePerson = { person: Person; roles: PlaceRole[] };

export type PlaceReport = { place: string; people: PlacePerson[] };

/**
 * Alle Personen je Ort – als Geburts-, Wohn-, Sterbe- oder Trauungsort. Orte werden ohne
 * Rücksicht auf Groß-/Kleinschreibung und Akzente zusammengefasst; angezeigt wird die
 * häufigste Schreibweise. Sortiert nach Zahl der Personen.
 */
export function peopleByPlace(people: Person[], marriages: Marriage[]): PlaceReport[] {
  const byId = new Map(people.map((person) => [person.id, person]));
  const buckets = new Map<string, { spellings: Map<string, number>; people: Map<string, PlacePerson> }>();
  const add = (rawPlace: string | undefined, person: Person, role: PlaceRole) => {
    const place = rawPlace?.trim();
    if (!place) return;
    const key = foldText(place);
    const bucket = buckets.get(key) ?? { spellings: new Map(), people: new Map() };
    bucket.spellings.set(place, (bucket.spellings.get(place) ?? 0) + 1);
    const entry = bucket.people.get(person.id) ?? { person, roles: [] };
    if (!entry.roles.includes(role)) entry.roles.push(role);
    bucket.people.set(person.id, entry);
    buckets.set(key, bucket);
  };
  people.forEach((person) => {
    add(person.birthPlace, person, 'Geburtsort');
    add(person.residence, person, 'Wohnort');
    add(person.deathPlace, person, 'Sterbeort');
  });
  marriages.forEach((marriage) => {
    [marriage.personAId, marriage.personBId].forEach((id) => {
      const person = byId.get(id);
      if (person) add(marriage.place, person, 'Trauungsort');
    });
  });
  const byName = (a: Person, b: Person) => a.lastName.localeCompare(b.lastName, 'de') || a.firstName.localeCompare(b.firstName, 'de');
  return [...buckets.values()]
    .map((bucket) => ({
      place: [...bucket.spellings.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'de'))[0][0],
      people: [...bucket.people.values()].sort((a, b) => byName(a.person, b.person)),
    }))
    .sort((a, b) => b.people.length - a.people.length || a.place.localeCompare(b.place, 'de'));
}
