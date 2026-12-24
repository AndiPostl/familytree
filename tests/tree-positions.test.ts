import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { COLUMN_WIDTH, createTreeLayout, layoutWithPositions } from '../lib/tree-layout';
import { marriage, person, sampleFamily } from './fixtures';

const center = (layout: ReturnType<typeof createTreeLayout>, id: string) => layout.positions.get(id)!.x + layout.cardWidth / 2;
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/**
 * Anordnung: Kinder mittig unter ihren Eltern, Eltern mittig über ihren Kindern; die Reihenfolge
 * einer Reihe lässt sich von Hand festlegen – nicht aber die Ebene und nicht der Abstand.
 */
describe('Ausrichtung an Eltern und Kindern', () => {
  const { people, marriages } = sampleFamily();

  it('stellt die Kinder mittig unter das Elternpaar', () => {
    const layout = createTreeLayout(people, marriages);
    assert.ok(Math.abs(mean([center(layout, 'V'), center(layout, 'M')]) - mean([center(layout, 'K1'), center(layout, 'K2')])) < 1);
  });

  it('stellt das Elternpaar mittig zwischen beide Großelternpaare', () => {
    const layout = createTreeLayout(people, marriages);
    const grosseltern = mean(['G1', 'G2', 'G3', 'G4'].map((id) => center(layout, id)));
    assert.ok(Math.abs(grosseltern - mean([center(layout, 'V'), center(layout, 'M')])) < 1);
  });

  it('lässt Nachbarn ohne eigene Ausrichtung genau eine Spaltenbreite auseinander', () => {
    const layout = createTreeLayout(people, marriages);
    assert.equal(Math.abs(center(layout, 'K1') - center(layout, 'K2')), COLUMN_WIDTH, 'Geschwister stehen dicht beieinander');
    assert.equal(Math.abs(center(layout, 'V') - center(layout, 'M')), COLUMN_WIDTH, 'ein Ehepaar ebenso');
  });
});

describe('Hauptperson', () => {
  it('merkt sich die Hauptperson, wenn sie in der Ansicht ist', () => {
    const { people, marriages } = sampleFamily();
    assert.equal(createTreeLayout(people, marriages, { rootId: 'K1' }).rootId, 'K1');
  });

  it('stellt das Elternpaar mittig unter die Hauptperson – auch wenn es weitere Kinder hat', () => {
    const { people, marriages } = sampleFamily();
    const layout = createTreeLayout(people, marriages, { rootId: 'K1' });
    assert.ok(Math.abs(mean([center(layout, 'V'), center(layout, 'M')]) - center(layout, 'K1')) < 1, 'V+M mittig unter K1, nicht unter K1+K2');
    assert.equal(Math.abs(center(layout, 'K1') - center(layout, 'K2')), COLUMN_WIDTH, 'die Schwester rückt daneben');
  });

  it('zentriert die Eltern selbst, auch wenn der Vater eine zweite Ehefrau im Block hat', () => {
    const people = [
      person('V', 'Rupert', 'A', { gender: 'männlich', birthDate: '1884' }),
      person('F1', 'Erste', 'A', { gender: 'weiblich', birthDate: '1890' }),
      person('F2', 'Zweite', 'A', { gender: 'weiblich', birthDate: '1909' }),
      person('K0', 'Rosa', 'A', { gender: 'weiblich', birthDate: '1915', fatherId: 'V', motherId: 'F1' }),
      person('K1', 'Ernst', 'A', { gender: 'männlich', birthDate: '1947', fatherId: 'V', motherId: 'F2' }),
    ];
    const marriages = [marriage('V', 'F1', { marriageDate: '1912' }), marriage('V', 'F2', { marriageDate: '1933' })];
    const layout = createTreeLayout(people, marriages, { rootId: 'K1' });
    assert.deepEqual(layout.unitOf.get('V')?.length, 3, 'Vater mit beiden Frauen in einem Block');
    assert.ok(Math.abs(mean([center(layout, 'V'), center(layout, 'F2')]) - center(layout, 'K1')) < 1, 'Vater und Mutter mittig unter Ernst – nicht der ganze Block');
  });

  it('stellt die Kinder der Hauptperson mittig über ihr Paar', () => {
    const { people, marriages } = sampleFamily();
    // V ist Hauptperson; seine Kinder K1 und K2 sollen als Gruppe über V+M stehen.
    const layout = createTreeLayout(people, marriages, { rootId: 'V' });
    assert.ok(Math.abs(mean([center(layout, 'K1'), center(layout, 'K2')]) - mean([center(layout, 'V'), center(layout, 'M')])) < 1);
    // Und die Eltern von V (G1+G2) stehen mittig unter V selbst.
    assert.ok(Math.abs(mean([center(layout, 'G1'), center(layout, 'G2')]) - center(layout, 'V')) < 1);
  });

  it('ignoriert eine Hauptperson, die nicht in der Ansicht ist', () => {
    const { people, marriages } = sampleFamily();
    assert.equal(createTreeLayout(people, marriages, { rootId: 'GIBTESNICHT' }).rootId, undefined);
  });
});

describe('Reihenfolge von Hand', () => {
  const { people, marriages } = sampleFamily();

  it('sortiert die Reihe nach der gespeicherten x-Position', () => {
    const automatisch = createTreeLayout(people, marriages);
    assert.ok(center(automatisch, 'K1') < center(automatisch, 'K2'), 'automatisch: K1 links von K2');
    const layout = createTreeLayout(people, marriages, { positions: { K2: { x: 0, y: 0 }, K1: { x: 999, y: 0 } } });
    assert.ok(center(layout, 'K2') < center(layout, 'K1'), 'von Hand: K2 links von K1');
    assert.ok(layout.lockedLevels.has(layout.levels.get('K1')!));
  });

  it('lässt die Karte auf ihrer Ebene – die gespeicherte Höhe zählt nicht', () => {
    const automatisch = createTreeLayout(people, marriages);
    const layout = createTreeLayout(people, marriages, { positions: { K1: { x: 999, y: 3000 } } });
    assert.equal(layout.positions.get('K1')!.y, automatisch.positions.get('K1')!.y);
    assert.equal(layout.levels.get('K1'), automatisch.levels.get('K1'));
  });

  it('richtet auch eine umsortierte Reihe an den Eltern aus', () => {
    const layout = createTreeLayout(people, marriages, { positions: { K2: { x: 0, y: 0 }, K1: { x: 999, y: 0 } } });
    assert.equal(Math.abs(center(layout, 'K1') - center(layout, 'K2')), COLUMN_WIDTH);
    assert.ok(Math.abs(mean([center(layout, 'V'), center(layout, 'M')]) - mean([center(layout, 'K1'), center(layout, 'K2')])) < 1);
  });

  it('reiht Blöcke ohne gespeicherte Position dort ein, wo sie automatisch stünden', () => {
    const layout = createTreeLayout(people, marriages, { positions: { K2: { x: 5000, y: 0 } } });
    assert.ok(center(layout, 'K1') < center(layout, 'K2'));
  });

  it('verschiebt ein Ehepaar als Block', () => {
    const family = [
      person('P1', 'Anna', 'A', { gender: 'weiblich', birthDate: '1900' }),
      person('P2', 'Bert', 'A', { gender: 'männlich', birthDate: '1900' }),
      person('P3', 'Carl', 'C', { gender: 'männlich', birthDate: '1901' }),
    ];
    const layout = createTreeLayout(family, [marriage('P1', 'P2')], { positions: { P3: { x: 0, y: 0 }, P1: { x: 500, y: 0 }, P2: { x: 700, y: 0 } } });
    assert.ok(center(layout, 'P3') < center(layout, 'P1'));
    assert.equal(Math.abs(center(layout, 'P1') - center(layout, 'P2')), COLUMN_WIDTH, 'das Paar bleibt zusammen');
    assert.deepEqual(layout.unitOf.get('P1'), layout.unitOf.get('P2'));
  });

  it('ignoriert Positionen zu Personen, die gar nicht in der Ansicht sind', () => {
    const layout = createTreeLayout(people, marriages, { positions: { GIBTESNICHT: { x: 10, y: 10 } } });
    assert.equal(layout.positions.has('GIBTESNICHT'), false);
    assert.equal(layout.lockedLevels.size, 0);
  });
});

describe('Vorschau während des Ziehens', () => {
  it('bewegt nur die gezogene Karte und zieht die Linien nach', () => {
    const { people, marriages } = sampleFamily();
    const base = createTreeLayout(people, marriages);
    const y = base.positions.get('K1')!.y;
    const vorschau = layoutWithPositions(base, { K1: { x: 4000, y } });
    assert.deepEqual(vorschau.positions.get('K1'), { x: 4000, y });
    assert.deepEqual(vorschau.positions.get('K2'), base.positions.get('K2'));
    const link = vorschau.parentLinks.find((entry) => entry.childId === 'K1')!;
    assert.equal(link.to.x, 4000 + base.cardWidth / 2);
  });
});
