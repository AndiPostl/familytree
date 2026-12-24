import { LAYOUT_ALGORITHM, createTreeLayout, type LayoutOptions, type TreeLayout } from './tree-layout';
import type { Marriage, Person } from './types';

/**
 * Merkt sich je Datenstand die gefundene Reihenfolge der Karten.
 *
 * Die Suche nach einer kreuzungsarmen Anordnung ist der mit Abstand teuerste Schritt der App –
 * bei hundert Personen ein bis zwei Sekunden. Ihr Ergebnis hängt aber nur von der
 * Familienstruktur ab, nicht davon, wie oft die Seite geladen wird. Deshalb wird es aufgehoben:
 * Beim Öffnen, beim Wechsel der Ansicht und nach Änderungen an Notizen oder Orten steht der
 * Stammbaum sofort; gerechnet wird nur, wenn sich an Personen, Eltern, Ehen oder verschobenen
 * Karten wirklich etwas geändert hat. Das Ergebnis ist in beiden Fällen dasselbe.
 */

/** Der Teil von `localStorage`, der gebraucht wird – in Tests genügt ein einfaches Objekt. */
export type KeyValueStore = Pick<Storage, 'getItem' | 'setItem'>;

const STORAGE_KEY = 'familienchronik.anordnung';
const MAX_ENTRIES = 24;

type Entry = [key: string, order: string];

/** Kurzer Fingerabdruck eines Textes (zweimal FNV-1a mit verschiedenen Startwerten). */
function fingerprint(text: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    a = Math.imul(a ^ code, 0x01000193);
    b = Math.imul(b ^ code, 0x85ebca6b) + index;
  }
  return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}-${text.length.toString(36)}`;
}

/** Alles, wovon die Anordnung abhängt – und nichts, was sie kaltlässt (Notizen, Orte, Quellen). */
export function layoutKey(people: Person[], marriages: Marriage[], options: LayoutOptions = {}): string {
  const members = new Set(people.map((person) => person.id));
  return fingerprint(JSON.stringify([
    LAYOUT_ALGORITHM,
    options.orientation ?? '', options.cardWidth ?? 0, options.cardHeight ?? 0, options.rootId ?? '',
    Object.entries(options.positions ?? {}).filter(([id]) => members.has(id)).sort(([x], [y]) => (x < y ? -1 : 1)).map(([id, position]) => [id, position.x, position.y]),
    people.map((person) => [
      person.id, person.firstName, person.lastName, person.gender, person.birthDate ?? '', person.deathDate ?? '',
      person.fatherId ?? '', person.motherId ?? '', person.fatherUnknown ? 1 : 0, person.motherUnknown ? 1 : 0,
    ]),
    marriages.filter((marriage) => members.has(marriage.personAId) || members.has(marriage.personBId))
      .map((marriage) => [marriage.id, marriage.personAId, marriage.personBId, marriage.marriageDate ?? '', marriage.divorceDate ?? '']),
  ]));
}

// Auch ohne nutzbaren Browserspeicher (privater Modus, Tests) bleibt das Ergebnis für die Sitzung da.
const memory = new Map<string, string>();

function read(store?: KeyValueStore | null): Entry[] {
  try {
    const parsed: unknown = JSON.parse(store?.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((entry): entry is Entry => Array.isArray(entry) && typeof entry[0] === 'string' && typeof entry[1] === 'string') : [];
  } catch {
    return [];
  }
}

function write(store: KeyValueStore | null | undefined, entries: Entry[]) {
  try {
    store?.setItem(STORAGE_KEY, JSON.stringify(entries.slice(-MAX_ENTRIES)));
  } catch {
    // Voller oder gesperrter Speicher: Dann wird beim nächsten Laden eben neu gerechnet.
  }
}

/** Wie `createTreeLayout`, aber mit Gedächtnis. */
export function cachedTreeLayout(people: Person[], marriages: Marriage[], options: LayoutOptions = {}, store?: KeyValueStore | null): TreeLayout {
  const key = layoutKey(people, marriages, options);
  const entries = memory.has(key) ? [] : read(store);
  const known = memory.get(key) ?? entries.find((entry) => entry[0] === key)?.[1];
  const layout = createTreeLayout(people, marriages, { ...options, order: known });
  if (memory.get(key) !== layout.orderKey) {
    memory.set(key, layout.orderKey);
    if (memory.size > MAX_ENTRIES * 2) memory.delete(memory.keys().next().value!);
    if (known !== layout.orderKey) write(store, [...read(store).filter((entry) => entry[0] !== key), [key, layout.orderKey]]);
  }
  return layout;
}

/** Nur für Tests: das Sitzungsgedächtnis leeren. */
export const forgetLayouts = () => memory.clear();
