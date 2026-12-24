import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CARD_HEIGHT, CARD_WIDTH, COLUMN_WIDTH, createTreeLayout } from '../lib/tree-layout';
import { sampleFamily } from './fixtures';

const center = (layout: ReturnType<typeof createTreeLayout>, id: string) => {
  const position = layout.positions.get(id)!;
  return { x: position.x + CARD_WIDTH / 2, y: position.y };
};

describe('createTreeLayout', () => {
  const { people, marriages } = sampleFamily();

  it('legt Eltern genau eine Ebene über ihre Kinder, Partner auf dieselbe', () => {
    const layout = createTreeLayout(people, marriages);
    assert.equal(layout.levelCount, 3);
    assert.equal(layout.levels.get('G1'), 0);
    assert.equal(layout.levels.get('G3'), 0);
    assert.equal(layout.levels.get('V'), 1);
    assert.equal(layout.levels.get('M'), 1);
    assert.equal(layout.levels.get('K1'), 2);
  });

  it('zeigt standardmäßig die Jüngsten oben und kann umgedreht werden', () => {
    const youngestTop = createTreeLayout(people, marriages);
    assert.ok(center(youngestTop, 'K1').y < center(youngestTop, 'V').y);
    assert.ok(center(youngestTop, 'V').y < center(youngestTop, 'G1').y);
    const oldestTop = createTreeLayout(people, marriages, { orientation: 'oldest-top' });
    assert.ok(center(oldestTop, 'G1').y < center(oldestTop, 'V').y);
    assert.ok(center(oldestTop, 'V').y < center(oldestTop, 'K1').y);
  });

  it('stellt Ehepaare und Eltern gemeinsamer Kinder direkt nebeneinander', () => {
    const layout = createTreeLayout(people, marriages);
    assert.equal(Math.abs(center(layout, 'V').x - center(layout, 'M').x), COLUMN_WIDTH);
    assert.equal(Math.abs(center(layout, 'G1').x - center(layout, 'G2').x), COLUMN_WIDTH);
    assert.equal(layout.couples.length, 3);
    assert.ok(layout.couples.some((couple) => couple.marriage?.marriageDate === '1935-05-20'));
  });

  it('setzt Kinder mittig unter das Elternpaar', () => {
    const layout = createTreeLayout(people, marriages);
    const parentsMiddle = (center(layout, 'V').x + center(layout, 'M').x) / 2;
    const childrenMiddle = (center(layout, 'K1').x + center(layout, 'K2').x) / 2;
    assert.ok(Math.abs(parentsMiddle - childrenMiddle) < 1, `Versatz ${parentsMiddle - childrenMiddle}`);
  });

  it('lässt keine Karten überlappen', () => {
    const layout = createTreeLayout(people, marriages);
    const cards = [...layout.positions.entries()];
    cards.forEach(([a, pa], i) => cards.slice(i + 1).forEach(([b, pb]) => {
      const overlap = Math.abs(pa.y - pb.y) < CARD_HEIGHT && Math.abs(pa.x - pb.x) < CARD_WIDTH;
      assert.equal(overlap, false, `${a} überlappt ${b}`);
    }));
  });

  it('stellt unverbundene Personen in eine eigene Spalte', () => {
    const layout = createTreeLayout(people, marriages);
    assert.ok(layout.unassignedIds.has('X'));
    assert.ok(center(layout, 'X').x < Math.min(...people.filter((p) => p.id !== 'X').map((p) => center(layout, p.id).x)));
  });

  it('beginnt Eltern-Kind-Linien auf der dem Kind zugewandten Seite', () => {
    const youngestTop = createTreeLayout(people, marriages);
    const link = youngestTop.parentLinks.find((entry) => entry.childId === 'K1')!;
    assert.ok(link.from.y > link.to.y, 'Jüngste oben: Linie geht nach oben');
    const oldestTop = createTreeLayout(people, marriages, { orientation: 'oldest-top' });
    const link2 = oldestTop.parentLinks.find((entry) => entry.childId === 'K1')!;
    assert.ok(link2.from.y < link2.to.y, 'Älteste oben: Linie geht nach unten');
  });

  it('zeichnet für ausdrücklich unbekannte Eltern eine eigene Karte', () => {
    const child = people.find((p) => p.id === 'K1')!;
    const withUnknown = [{ ...child, fatherId: undefined, fatherUnknown: true }, ...people.filter((p) => p.id !== 'K1')];
    const layout = createTreeLayout(withUnknown, marriages);
    assert.equal(layout.placeholders.length, 1);
    const [placeholder] = layout.placeholders;
    assert.equal(`${placeholder.firstName} ${placeholder.lastName}`, 'Vater unbekannt');
    // Steht wie ein echter Elternteil eine Ebene über dem Kind und ist verbunden.
    assert.equal(layout.levels.get(placeholder.id), layout.levels.get('K1')! - 1);
    assert.ok(layout.positions.has(placeholder.id));
    assert.ok(layout.parentLinks.some((link) => link.childId === 'K1' && link.parentIds.includes(placeholder.id)));
  });

  it('legt je Kind einen eigenen Platzhalter an und lässt die Eingabe unberührt', () => {
    const input = people.map((p) => ['K1', 'K2'].includes(p.id) ? { ...p, fatherId: undefined, fatherUnknown: true } : p);
    const layout = createTreeLayout(input, marriages);
    assert.equal(layout.placeholders.length, 2, 'zwei Geschwister → zwei Karten');
    assert.equal(new Set(layout.placeholders.map((p) => p.id)).size, 2);
    assert.equal(input.length, people.length, 'die übergebene Liste wächst nicht');
  });

  it('kommt mit leerer Eingabe zurecht', () => {
    const layout = createTreeLayout([], []);
    assert.equal(layout.levelCount, 0);
    assert.equal(layout.positions.size, 0);
  });
});
