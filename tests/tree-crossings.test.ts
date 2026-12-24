import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createTreeLayout, findCrossings } from '../lib/tree-layout';
import type { TreeOrientation } from '../lib/types';
import { marriage, person, sampleFamily } from './fixtures';

/**
 * Regressionstest für die Darstellung: Verbindungslinien verschiedener Familien
 * dürfen sich nicht kreuzen – in beiden Orientierungen.
 */

/** Nachbau des Falls aus der Praxis: Ehepaar, dessen Eltern auf entgegengesetzten Seiten stehen. */
function inLawFamily() {
  const people = [
    person('R', 'Rupert', 'A', { gender: 'männlich', birthDate: '1884' }),
    person('M', 'Maria', 'A', { gender: 'weiblich', birthDate: '1909' }),
    person('J', 'Johanna', 'B', { gender: 'weiblich', birthDate: '1910' }),
    person('H', 'Herbert', 'A', { gender: 'männlich', birthDate: '1940', fatherId: 'R', motherId: 'M' }),
    person('MJ', 'Maria', 'A', { gender: 'weiblich', birthDate: '1944', fatherId: 'R', motherId: 'M' }),
    person('E', 'Ernst', 'A', { gender: 'männlich', birthDate: '1947', fatherId: 'R', motherId: 'M' }),
    person('ER', 'Erna', 'A', { gender: 'weiblich', birthDate: '1939', motherId: 'J' }),
    person('MK', 'Markus', 'A', { gender: 'männlich', birthDate: '1970', fatherId: 'H' }),
    person('I', 'Ingrid', 'C', { gender: 'weiblich', birthDate: '1961', motherId: 'ER' }),
    person('AN', 'Andreas', 'A', { gender: 'männlich', birthDate: '1978', fatherId: 'E', motherId: 'ER' }),
    person('D', 'Daniela', 'A', { gender: 'weiblich', birthDate: '1981' }),
  ];
  const marriages = [marriage('R', 'M'), marriage('E', 'ER', { marriageDate: '1982' }), marriage('AN', 'D')];
  return { people, marriages };
}

describe('findCrossings', () => {
  it('erkennt Einmündungen, die sich wie eine durchgehende Linie lesen', () => {
    // Familie A: senkrechte Linie bei x=100 von y=300 hinauf zu y=200.
    // Familie B: Sammellinie auf y=250 endet genau bei x=100 – sieht aus, als gehöre das Kind zu B.
    const layout = {
      width: 0, height: 0, orientation: 'youngest-top' as const, cardWidth: 200, cardHeight: 104, placeholders: [],
      positions: new Map(), levels: new Map(), levelCount: 2, unassignedIds: new Set<string>(), couples: [],
      geometryContext: { cardWidth: 200, cardHeight: 104, columnWidth: 236, partners: new Map(), marriageByPair: new Map(), assigned: [], parentsOf: () => [] },
      unitOf: new Map(), lockedLevels: new Set<number>(), orderKey: '',
      parentLinks: [
        { childId: 'K1', parentIds: ['A'], from: { x: 100, y: 300 }, busY: 280, to: { x: 100, y: 200 }, hops: [] },
        { childId: 'K2', parentIds: ['B'], from: { x: 300, y: 300 }, busY: 250, to: { x: 100, y: 200 }, hops: [] },
      ],
    };
    assert.deepEqual(findCrossings(layout), ['A ⊢ B', 'A ⊢ B']);
  });
});

describe('Stammbaum ohne Linienkreuzungen', () => {
  const orientations: TreeOrientation[] = ['youngest-top', 'oldest-top'];

  orientations.forEach((orientation) => {
    it(`Beispielfamilie (${orientation})`, () => {
      const { people, marriages } = sampleFamily();
      assert.deepEqual(findCrossings(createTreeLayout(people, marriages, { orientation })), []);
    });

    it(`Schwiegereltern auf verschiedenen Seiten (${orientation})`, () => {
      const { people, marriages } = inLawFamily();
      const layout = createTreeLayout(people, marriages, { orientation });
      assert.deepEqual(findCrossings(layout), []);
      const x = (id: string) => layout.positions.get(id)!.x;
      assert.ok(x('E') < x('ER'), 'Ernst steht links, auf der Seite seiner Eltern');
      assert.ok(x('J') > x('M'), 'Johanna steht rechts von Rupert/Maria');
    });
  });

  it('markiert unvermeidbare Kreuzungen mit einem Bogen', () => {
    // Nicht jeder Familiengraph lässt sich kreuzungsfrei zeichnen. Wo eine Sammellinie eine
    // fremde Linie überquert, muss die Stelle vermerkt sein – sonst sieht es aus wie ein Knoten.
    const people = [
      person('M', 'Mutter', 'Weit', { gender: 'weiblich', birthDate: '1900' }),
      person('V1', 'Vater', 'Eins', { gender: 'männlich', birthDate: '1900' }),
      person('V2', 'Vater', 'Zwei', { gender: 'männlich', birthDate: '1902' }),
      // Zwei Kinder der Mutter, dazwischen ein Kind eines anderen Paares.
      person('K1', 'Kind', 'Links', { gender: 'weiblich', birthDate: '1930', motherId: 'M', fatherId: 'V1' }),
      person('KM', 'Kind', 'Mitte', { gender: 'männlich', birthDate: '1931', fatherId: 'V2' }),
      person('K2', 'Kind', 'Rechts', { gender: 'weiblich', birthDate: '1932', motherId: 'M', fatherId: 'V1' }),
    ];
    const layout = createTreeLayout(people, [marriage('K1', 'KM', { marriageDate: '1955' })]);
    const mitHops = layout.parentLinks.filter((link) => link.hops.length > 0);
    const kreuzungen = findCrossings(layout);
    // Entweder ist die Aufstellung kreuzungsfrei – oder jede Kreuzung ist als Bogen vermerkt.
    assert.equal(kreuzungen.length === 0 || mitHops.length > 0, true);
    layout.parentLinks.forEach((link) => {
      link.hops.forEach((x) => {
        assert.ok(x > Math.min(link.from.x, link.to.x) && x < Math.max(link.from.x, link.to.x), 'Bogen liegt auf der Sammellinie');
      });
    });
  });

  it('legt Sammellinien in die Lücke zwischen den Reihen', () => {
    const { people, marriages } = inLawFamily();
    orientations.forEach((orientation) => {
      const layout = createTreeLayout(people, marriages, { orientation });
      layout.parentLinks.forEach((link) => {
        const low = Math.min(link.from.y, link.to.y);
        const high = Math.max(link.from.y, link.to.y);
        assert.ok(link.busY > low && link.busY < high, `${link.childId}: Sammellinie ${link.busY} liegt nicht zwischen ${low} und ${high}`);
      });
    });
  });

  it('bleibt auch mit Platzhaltern für unbekannte Eltern kreuzungsfrei', () => {
    const { people, marriages } = inLawFamily();
    // Ernst und Erna bekommen je ein uneheliches Kind mit ausdrücklich unbekanntem Vater.
    const extended = [
      ...people.map((p) => p.id === 'I' ? { ...p, fatherUnknown: true } : p),
      person('U1', 'Uneh', 'A', { gender: 'weiblich', birthDate: '1965', motherId: 'MJ', fatherUnknown: true }),
    ];
    orientations.forEach((orientation) => {
      const layout = createTreeLayout(extended, marriages, { orientation });
      assert.equal(layout.placeholders.length, 2);
      assert.deepEqual(findCrossings(layout), []);
    });
  });

  it('nutzt getrennte Spuren, wenn sich Familien waagrecht überschneiden', () => {
    // Zwei Elternpaare, deren Kinder sich in der Reihenfolge abwechseln müssen, weil das
    // mittlere Kind mit einem Kind des anderen Paares verheiratet ist.
    const people = [
      person('A1', 'Adam', 'A', { gender: 'männlich', birthDate: '1900' }), person('A2', 'Alma', 'A', { gender: 'weiblich', birthDate: '1902' }),
      person('B1', 'Bert', 'B', { gender: 'männlich', birthDate: '1901' }), person('B2', 'Berta', 'B', { gender: 'weiblich', birthDate: '1903' }),
      person('AK1', 'Anton', 'A', { gender: 'männlich', birthDate: '1925', fatherId: 'A1', motherId: 'A2' }),
      person('AK2', 'Anna', 'A', { gender: 'weiblich', birthDate: '1927', fatherId: 'A1', motherId: 'A2' }),
      person('BK1', 'Bruno', 'B', { gender: 'männlich', birthDate: '1926', fatherId: 'B1', motherId: 'B2' }),
      person('BK2', 'Britta', 'B', { gender: 'weiblich', birthDate: '1928', fatherId: 'B1', motherId: 'B2' }),
    ];
    const marriages = [marriage('A1', 'A2'), marriage('B1', 'B2'), marriage('AK2', 'BK1')];
    const layout = createTreeLayout(people, marriages);
    assert.deepEqual(findCrossings(layout), []);
  });
});
