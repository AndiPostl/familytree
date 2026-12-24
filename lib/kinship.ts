// Verwandtschaft einer Person zu allen anderen: Art, Linie und Grad.
//
// Der Grad folgt dem bürgerlichen Recht (§ 1589 BGB, § 41 ABGB): Er zählt die vermittelnden
// Geburten. In gerader Linie ist das die Zahl der Generationen (Eltern 1, Großeltern 2), in der
// Seitenlinie die Summe beider Wege zum nächsten gemeinsamen Vorfahren (Geschwister 2,
// Onkel/Tante 3, Cousin 4).

import type { Person } from './types';

export type KinLine = 'vorfahren' | 'nachkommen' | 'geschwister' | 'seitenlinie';

export type Kin = {
  person: Person;
  /** Generationen von der Ausgangsperson hinauf zum gemeinsamen Vorfahren. */
  up: number;
  /** Generationen vom gemeinsamen Vorfahren hinab zur verwandten Person. */
  down: number;
  degree: number;
  line: KinLine;
  /** Bezeichnung aus Sicht der Ausgangsperson, z. B. „Großmutter“ oder „Halbbruder“. */
  label: string;
  /** Geschwister mit nur einem gemeinsamen Elternteil. */
  half?: boolean;
};

/** Alle Vorfahren mit kürzestem Abstand – die Person selbst steht mit Abstand 0 darin. */
function ancestorsOf(byId: Map<string, Person>, startId: string): Map<string, number> {
  const result = new Map<string, number>([[startId, 0]]);
  const queue = [startId];
  while (queue.length) {
    const id = queue.shift()!;
    const distance = result.get(id)!;
    const person = byId.get(id);
    [person?.fatherId, person?.motherId].forEach((parentId) => {
      if (!parentId || !byId.has(parentId) || result.has(parentId)) return;
      result.set(parentId, distance + 1);
      queue.push(parentId);
    });
  }
  return result;
}

const pick = (person: Person, female: string, male: string, neutral: string) =>
  person.gender === 'weiblich' ? female : person.gender === 'männlich' ? male : neutral;

/**
 * „Ur“, „Urur“ – und ab drei wird gezählt: „3×Ur“, „4×Ur“. Ein „Urururur“ liest niemand mehr
 * zuverlässig ab; die Zahl schon.
 */
const ur = (count: number) => (count <= 0 ? '' : count === 1 ? 'Ur' : count === 2 ? 'Urur' : `${count}×Ur`);

/** Bezeichnung nach Zahl der Schritte hinauf und hinab, aus Sicht der Ausgangsperson. */
export function kinLabel(person: Person, up: number, down: number, half = false): string {
  if (down === 0) {
    if (up === 1) return pick(person, 'Mutter', 'Vater', 'Elternteil');
    if (up === 2) return pick(person, 'Großmutter', 'Großvater', 'Großelternteil');
    const prefix = ur(up - 2);
    return pick(person, `${prefix}großmutter`, `${prefix}großvater`, `${prefix}großelternteil`);
  }
  if (up === 0) {
    if (down === 1) return pick(person, 'Tochter', 'Sohn', 'Kind');
    if (down === 2) return pick(person, 'Enkelin', 'Enkel', 'Enkelkind');
    const prefix = ur(down - 2);
    return pick(person, `${prefix}enkelin`, `${prefix}enkel`, `${prefix}enkelkind`);
  }
  if (up === 1 && down === 1) {
    return half ? pick(person, 'Halbschwester', 'Halbbruder', 'Halbgeschwister') : pick(person, 'Schwester', 'Bruder', 'Geschwister');
  }
  // Ohne Vorsilbe steht das Wort allein und beginnt groß: „Tante“, mit Vorsilbe „Großtante“.
  const cap = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
  if (down === 1) {
    // Geschwister der Eltern: Onkel/Tante, der Großeltern: Großonkel, davor je Generation ein „Ur“.
    const prefix = up === 2 ? '' : up === 3 ? 'Groß' : `${ur(up - 3)}groß`;
    return cap(pick(person, `${prefix}tante`, `${prefix}onkel`, `${prefix}onkel/-tante`));
  }
  if (up === 1) {
    const prefix = down === 2 ? '' : down === 3 ? 'Groß' : `${ur(down - 3)}groß`;
    return cap(pick(person, `${prefix}nichte`, `${prefix}neffe`, `${prefix}neffe/-nichte`));
  }
  if (up === down) {
    const grade = up - 1;
    const base = pick(person, 'Cousine', 'Cousin', 'Cousin/Cousine');
    return grade === 1 ? base : `${base} ${grade}. Grades`;
  }
  return 'Verwandtschaft in der Seitenlinie';
}

/**
 * Alle Verwandten einer Person, die über gemeinsame Vorfahren erreichbar sind.
 * Angeheiratete gehören nicht dazu – Verschwägerung ist keine Verwandtschaft.
 */
export function kinshipOf(people: Person[], personId: string): Kin[] {
  const byId = new Map(people.map((person) => [person.id, person]));
  const self = byId.get(personId);
  if (!self) return [];
  const mine = ancestorsOf(byId, personId);
  const result: Kin[] = [];

  people.forEach((other) => {
    if (other.id === personId) return;
    const theirs = ancestorsOf(byId, other.id);
    // Nächster gemeinsamer Vorfahr: der mit der kleinsten Summe beider Wege.
    let best: { up: number; down: number } | null = null;
    let commonParents = 0;
    theirs.forEach((down, ancestorId) => {
      const up = mine.get(ancestorId);
      if (up === undefined) return;
      if (up === 1 && down === 1) commonParents += 1;
      if (!best || up + down < best.up + best.down) best = { up, down };
    });
    if (!best) return;
    const { up, down } = best as { up: number; down: number };
    const line: KinLine = down === 0 ? 'vorfahren' : up === 0 ? 'nachkommen' : up === 1 && down === 1 ? 'geschwister' : 'seitenlinie';
    const half = line === 'geschwister' && commonParents === 1;
    result.push({ person: other, up, down, degree: up + down, line, label: kinLabel(other, up, down, half), half: half || undefined });
  });

  // Gerade Linie nach Nähe, dann Seitenlinie nach Grad; innerhalb gleicher Nähe nach Geburtsjahr.
  const rank: Record<KinLine, number> = { vorfahren: 0, geschwister: 1, nachkommen: 2, seitenlinie: 3 };
  return result.sort((a, b) => rank[a.line] - rank[b.line] || a.degree - b.degree
    || (a.person.birthDate ?? '9999').localeCompare(b.person.birthDate ?? '9999'));
}
