import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { cachedTreeLayout, forgetLayouts, layoutKey } from '../lib/layout-cache';
import { createTreeLayout } from '../lib/tree-layout';
import type { Marriage, Person } from '../lib/types';
import { marriage, person } from './fixtures';

/** Drei Generationen mit eingeheirateten Familien – genug, damit der Optimierer etwas zu tun hat. */
function family(): { people: Person[]; marriages: Marriage[] } {
  const people: Person[] = [];
  const marriages: Marriage[] = [];
  const add = (id: string, parents?: [string, string]) => { people.push(person(id, id, 'Muster', parents ? { fatherId: parents[0], motherId: parents[1] } : {})); return id; };
  const wed = (a: string, b: string) => { marriages.push(marriage(a, b)); return [a, b] as [string, string]; };
  const roots = [wed(add('a1'), add('a2')), wed(add('b1'), add('b2')), wed(add('c1'), add('c2'))];
  const kids = roots.flatMap(([father, mother], index) => [0, 1, 2].map((n) => add(`k${index}${n}`, [father, mother])));
  // Kreuz und quer verheiratet, damit Linien kreuzen und umgestellt werden muss.
  const couples = [wed(kids[0], kids[8]), wed(kids[3], kids[2]), wed(kids[6], kids[4])];
  couples.forEach(([father, mother], index) => [0, 1].forEach((n) => add(`e${index}${n}`, [father, mother])));
  return { people, marriages };
}

const positionsOf = (layout: ReturnType<typeof createTreeLayout>) => [...layout.positions.entries()].sort(([a], [b]) => a.localeCompare(b));

function fakeStore() {
  const values = new Map<string, string>();
  let writes = 0;
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { writes += 1; values.set(key, value); },
    get writes() { return writes; },
  };
}

describe('gemerkte Anordnung', () => {
  beforeEach(() => forgetLayouts());

  it('ergibt mit gemerkter Reihenfolge genau dasselbe Bild wie die Suche', () => {
    const { people, marriages } = family();
    const searched = createTreeLayout(people, marriages, {});
    const recalled = createTreeLayout(people, marriages, { order: searched.orderKey });
    assert.deepEqual(positionsOf(recalled), positionsOf(searched));
    assert.deepEqual(recalled.parentLinks, searched.parentLinks);
    assert.equal(recalled.orderKey, searched.orderKey);
  });

  it('übergeht eine Reihenfolge, die nicht zu den Daten passt', () => {
    const { people, marriages } = family();
    const searched = createTreeLayout(people, marriages, {});
    const fewer = people.filter((entry) => entry.id !== 'e00');
    const expected = createTreeLayout(fewer, marriages, {});
    assert.deepEqual(positionsOf(createTreeLayout(fewer, marriages, { order: searched.orderKey })), positionsOf(expected));
    assert.deepEqual(positionsOf(createTreeLayout(people, marriages, { order: 'unsinn|x,y' })), positionsOf(searched));
  });

  it('legt das Ergebnis im Speicher ab und findet es nach einem Neustart wieder', () => {
    const { people, marriages } = family();
    const store = fakeStore();
    const first = cachedTreeLayout(people, marriages, {}, store);
    assert.equal(store.writes, 1);
    forgetLayouts(); // wie ein neu geladenes Browserfenster
    const second = cachedTreeLayout(people, marriages, {}, store);
    assert.deepEqual(positionsOf(second), positionsOf(first));
    assert.equal(store.writes, 1, 'ein Treffer schreibt nicht noch einmal');
  });

  it('kommt ohne Speicher und mit kaputtem Speicher zurecht', () => {
    const { people, marriages } = family();
    const expected = positionsOf(createTreeLayout(people, marriages, {}));
    assert.deepEqual(positionsOf(cachedTreeLayout(people, marriages, {}, null)), expected);
    forgetLayouts();
    const broken = { getItem: () => '{kein json', setItem: () => { throw new Error('voll'); } };
    assert.deepEqual(positionsOf(cachedTreeLayout(people, marriages, {}, broken)), expected);
  });

  it('rechnet neu, wenn sich die Familie ändert – aber nicht bei Notizen', () => {
    const { people, marriages } = family();
    const key = layoutKey(people, marriages, {});
    assert.equal(layoutKey(people.map((entry) => ({ ...entry, notes: 'Bauer in Pernitz', birthPlace: 'Wien' })), marriages, {}), key);
    assert.notEqual(layoutKey(people.map((entry) => entry.id === 'e00' ? { ...entry, fatherId: 'a1' } : entry), marriages, {}), key);
    assert.notEqual(layoutKey(people, marriages.slice(1), {}), key);
    assert.notEqual(layoutKey(people, marriages, { rootId: 'a1' }), key);
    assert.notEqual(layoutKey(people, marriages, { positions: { a1: { x: 10, y: 20 } } }), key);
  });
});
