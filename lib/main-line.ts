import type { Marriage, Person } from './types';

/**
 * Hauptlinie einer Stammbaumansicht und das Ein- und Ausklappen der übrigen Verwandtschaft.
 *
 * Ein Stammbaum mit hundert Personen ist auf einen Blick nicht zu lesen. Mit einer Hauptperson
 * zeigt die Ansicht deshalb zunächst nur deren direkte Linie: sie selbst, ihre Vorfahren und
 * ihre Nachkommen. Geschwister, Ehepartner und deren Familien blendet man an der Karte ein, an
 * der sie hängen – und von dort aus Schritt für Schritt weiter.
 */

type Index = {
  byId: Map<string, Person>;
  childrenOf: Map<string, string[]>;
  partnersOf: Map<string, string[]>;
};

function indexOf(people: Person[], marriages: Marriage[]): Index {
  const byId = new Map(people.map((person) => [person.id, person]));
  const childrenOf = new Map<string, string[]>();
  const partnersOf = new Map<string, string[]>();
  const push = (map: Map<string, string[]>, key: string, value: string) => {
    const list = map.get(key);
    if (list) { if (!list.includes(value)) list.push(value); } else map.set(key, [value]);
  };
  people.forEach((person) => {
    [person.fatherId, person.motherId].forEach((parentId) => {
      if (parentId && byId.has(parentId)) push(childrenOf, parentId, person.id);
    });
    // Eltern eines gemeinsamen Kindes gehören zusammen – auch ohne Eheeintrag.
    if (person.fatherId && person.motherId && byId.has(person.fatherId) && byId.has(person.motherId)) {
      push(partnersOf, person.fatherId, person.motherId);
      push(partnersOf, person.motherId, person.fatherId);
    }
  });
  marriages.forEach((marriage) => {
    if (!byId.has(marriage.personAId) || !byId.has(marriage.personBId)) return;
    push(partnersOf, marriage.personAId, marriage.personBId);
    push(partnersOf, marriage.personBId, marriage.personAId);
  });
  return { byId, childrenOf, partnersOf };
}

const parentsOf = (index: Index, id: string) => {
  const person = index.byId.get(id);
  return [person?.fatherId, person?.motherId].filter((parentId): parentId is string => Boolean(parentId) && index.byId.has(parentId!));
};

/** Die nächsten Angehörigen: Eltern, Ehepartner, Geschwister (auch Halbgeschwister) und Kinder. */
function closeRelatives(index: Index, id: string): string[] {
  const parents = parentsOf(index, id);
  const siblings = parents.flatMap((parentId) => index.childrenOf.get(parentId) ?? []);
  return [...new Set([...parents, ...(index.partnersOf.get(id) ?? []), ...siblings, ...(index.childrenOf.get(id) ?? [])])].filter((other) => other !== id);
}

/** Die direkte Linie der Hauptperson: sie selbst, alle Vorfahren und alle Nachkommen. */
export function mainLine(people: Person[], rootId: string): Set<string> {
  const index = indexOf(people, []);
  const line = new Set<string>();
  if (!index.byId.has(rootId)) return line;
  const walk = (start: string, next: (id: string) => string[]) => {
    const queue = [start];
    const seen = new Set([start]);
    while (queue.length) {
      const id = queue.shift()!;
      line.add(id);
      next(id).forEach((other) => { if (!seen.has(other)) { seen.add(other); queue.push(other); } });
    }
  };
  walk(rootId, (id) => parentsOf(index, id));
  walk(rootId, (id) => index.childrenOf.get(id) ?? []);
  return line;
}

export type Unfolded = {
  /** Wer zu sehen ist: die Hauptlinie und alles, was von dort aus aufgeklappt wurde. */
  visible: Set<string>;
  /** Je sichtbarer Person: wie viele ihrer nächsten Angehörigen gerade ausgeblendet sind. */
  hidden: Map<string, number>;
  /** Sichtbare Personen, die aufgeklappt sind – ihr Symbol klappt wieder ein. */
  open: Set<string>;
};

/**
 * Bestimmt, wer zu sehen ist. Ausgangspunkt ist die Hauptlinie; jede aufgeklappte Person, die
 * selbst zu sehen ist, bringt ihre nächsten Angehörigen mit. Klappt man eine Person wieder ein,
 * verschwindet damit von selbst auch alles, was nur über sie erreichbar war.
 */
export function unfold(people: Person[], marriages: Marriage[], rootId: string, expanded: Iterable<string>): Unfolded {
  const index = indexOf(people, marriages);
  const wanted = new Set(expanded);
  const visible = mainLine(people, rootId);
  const open = new Set<string>();
  const queue = [...visible];
  while (queue.length) {
    const id = queue.shift()!;
    if (!wanted.has(id)) continue;
    open.add(id);
    closeRelatives(index, id).forEach((other) => { if (!visible.has(other)) { visible.add(other); queue.push(other); } });
  }
  const hidden = new Map<string, number>();
  visible.forEach((id) => {
    const count = closeRelatives(index, id).filter((other) => !visible.has(other)).length;
    if (count) hidden.set(id, count);
  });
  return { visible, hidden, open };
}
