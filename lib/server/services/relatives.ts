import { calculateAge } from '../../age';
import { marriagesOf } from '../../marriages';
import type { Marriage, Person } from '../../types';

/** Kompakte Darstellung einer Person für API- und MCP-Antworten. */
export function summary(person: Person) {
  const age = calculateAge(person.birthDate, person.deathDate);
  return {
    id: person.id,
    name: `${person.firstName} ${person.lastName}`.trim(),
    birthName: person.birthName,
    gender: person.gender,
    birthDate: person.birthDate,
    birthPlace: person.birthPlace,
    deathDate: person.deathDate,
    deathPlace: person.deathPlace,
    age: age.years ?? undefined,
    ageLabel: age.label,
  };
}

/** Familiäres Umfeld einer Person: Eltern, Kinder, Geschwister und Ehen. */
export function relativesOf(people: Person[], marriages: Marriage[], person: Person) {
  const byId = new Map(people.map((entry) => [entry.id, entry]));
  const parents = [person.fatherId, person.motherId].map((id) => id && byId.get(id)).filter((entry): entry is Person => Boolean(entry));
  const children = people.filter((entry) => entry.fatherId === person.id || entry.motherId === person.id);
  const siblings = people.filter((entry) => entry.id !== person.id && (
    (person.fatherId && entry.fatherId === person.fatherId) || (person.motherId && entry.motherId === person.motherId)));
  const spouses = marriagesOf(marriages, person.id).map((marriage) => ({
    marriageId: marriage.id,
    partner: byId.get(marriage.partnerId) ? summary(byId.get(marriage.partnerId)!) : { id: marriage.partnerId, name: 'Unbekannt' },
    marriageDate: marriage.marriageDate, divorceDate: marriage.divorceDate, place: marriage.place, notes: marriage.notes,
  }));
  return {
    father: person.fatherId && byId.get(person.fatherId) ? summary(byId.get(person.fatherId)!) : undefined,
    mother: person.motherId && byId.get(person.motherId) ? summary(byId.get(person.motherId)!) : undefined,
    fatherUnknown: person.fatherUnknown || undefined,
    motherUnknown: person.motherUnknown || undefined,
    parents: parents.map(summary),
    children: children.map(summary),
    siblings: siblings.map(summary),
    spouses,
  };
}

type Lineage = { person: ReturnType<typeof summary>; generation: number; via?: string };

/** Vorfahren oder Nachkommen bis zu einer bestimmten Generation, Breitensuche. */
export function lineage(people: Person[], person: Person, direction: 'ancestors' | 'descendants', generations = 10): Lineage[] {
  const byId = new Map(people.map((entry) => [entry.id, entry]));
  const result: Lineage[] = [];
  const seen = new Set([person.id]);
  let frontier: { person: Person; generation: number }[] = [{ person, generation: 0 }];
  while (frontier.length && frontier[0].generation < generations) {
    const next: typeof frontier = [];
    frontier.forEach((entry) => {
      const related = direction === 'ancestors'
        ? [entry.person.fatherId, entry.person.motherId].map((id) => id && byId.get(id)).filter((p): p is Person => Boolean(p))
        : people.filter((p) => p.fatherId === entry.person.id || p.motherId === entry.person.id);
      related.forEach((relative) => {
        if (seen.has(relative.id)) return;
        seen.add(relative.id);
        result.push({ person: summary(relative), generation: entry.generation + 1, via: `${entry.person.firstName} ${entry.person.lastName}` });
        next.push({ person: relative, generation: entry.generation + 1 });
      });
    });
    frontier = next;
  }
  return result;
}

/** Trefferliste für eine freie Textsuche über Namen, Orte und Beruf. */
export function searchPeople(people: Person[], query: string, limit = 50) {
  const term = query.trim().toLocaleLowerCase('de');
  const matches = term
    ? people.filter((person) => [person.firstName, person.lastName, person.birthName, person.birthPlace, person.deathPlace, person.occupation, person.notes]
      .some((value) => value?.toLocaleLowerCase('de').includes(term)))
    : people;
  return matches.slice(0, limit).map(summary);
}

export function statistics(people: Person[], marriages: Marriage[]) {
  const withBirth = people.filter((person) => person.birthDate);
  const ages = people.map((person) => calculateAge(person.birthDate, person.deathDate)).filter((age) => age.deceased && age.years !== null);
  const places = new Map<string, number>();
  people.forEach((person) => { if (person.birthPlace) places.set(person.birthPlace, (places.get(person.birthPlace) ?? 0) + 1); });
  const oldest = [...withBirth].sort((a, b) => a.birthDate!.localeCompare(b.birthDate!))[0];
  const youngest = [...withBirth].sort((a, b) => b.birthDate!.localeCompare(a.birthDate!))[0];
  return {
    people: people.length,
    marriages: marriages.length,
    living: people.filter((person) => !person.deathDate).length,
    deceased: people.filter((person) => person.deathDate).length,
    averageAgeAtDeath: ages.length ? Math.round(ages.reduce((sum, age) => sum + age.years!, 0) / ages.length) : undefined,
    oldestBorn: oldest ? summary(oldest) : undefined,
    youngestBorn: youngest ? summary(youngest) : undefined,
    birthPlaces: [...places.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([place, count]) => ({ place, count })),
  };
}
