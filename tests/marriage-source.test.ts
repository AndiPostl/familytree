import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createTreeLayout } from '../lib/tree-layout';
import { marriage, person } from './fixtures';

/**
 * Der Link ins Ehebuch hängt an der Ehe, nicht an einer Person – nur so lässt er sich bei
 * mehreren Ehen der richtigen zuordnen.
 */
describe('Ehe mit Link ins Ehebuch', () => {
  const people = [
    person('M', 'Max', 'Muster', { gender: 'männlich', birthDate: '1900' }),
    person('E1', 'Erste', 'Muster', { gender: 'weiblich', birthDate: '1902' }),
    person('E2', 'Zweite', 'Muster', { gender: 'weiblich', birthDate: '1912' }),
  ];
  const marriages = [
    marriage('M', 'E1', { marriageDate: '1925', sourceUrl: 'https://data.matricula-online.eu/de/eins' }),
    marriage('M', 'E2', { marriageDate: '1945' }),
  ];

  it('trägt den Link an genau der Ehe, zu der er gehört', () => {
    const layout = createTreeLayout(people, marriages);
    const links = layout.couples.map((couple) => couple.marriage?.sourceUrl);
    assert.deepEqual(links.filter(Boolean), ['https://data.matricula-online.eu/de/eins']);
    const zweite = layout.couples.find((couple) => couple.aId === 'E2' || couple.bId === 'E2');
    assert.equal(zweite?.marriage?.sourceUrl, undefined, 'die zweite Ehe hat keinen Link');
  });
});
