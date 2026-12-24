import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { kinLabel, kinshipOf } from '../lib/kinship';
import { person, sampleFamily } from './fixtures';

const find = (list: ReturnType<typeof kinshipOf>, id: string) => list.find((kin) => kin.person.id === id);

describe('kinshipOf', () => {
  it('findet Vorfahren, Nachkommen und Geschwister mit Grad', () => {
    const { people } = sampleFamily();
    const kin = kinshipOf(people, 'K1');
    assert.equal(find(kin, 'V')?.label, 'Vater');
    assert.equal(find(kin, 'V')?.degree, 1);
    assert.equal(find(kin, 'G2')?.label, 'Großmutter');
    assert.equal(find(kin, 'G2')?.degree, 2);
    assert.equal(find(kin, 'K2')?.label, 'Schwester');
    assert.equal(find(kin, 'K2')?.degree, 2);
    assert.equal(find(kin, 'K2')?.line, 'geschwister');
    assert.equal(find(kin, 'X'), undefined, 'Unverbundene sind nicht verwandt');
  });

  it('sieht die Verwandtschaft von der anderen Seite spiegelbildlich', () => {
    const { people } = sampleFamily();
    const kin = kinshipOf(people, 'G1');
    assert.equal(find(kin, 'V')?.label, 'Sohn');
    assert.equal(find(kin, 'K2')?.label, 'Enkelin');
    assert.equal(find(kin, 'K2')?.degree, 2);
    assert.equal(find(kin, 'G3'), undefined, 'die anderen Großeltern sind nur verschwägert');
  });

  it('unterscheidet Halbgeschwister', () => {
    const people = [
      person('M', 'Maria', 'A', { gender: 'weiblich' }),
      person('V1', 'Vater', 'Eins', { gender: 'männlich' }),
      person('V2', 'Vater', 'Zwei', { gender: 'männlich' }),
      person('K1', 'Kind', 'Eins', { gender: 'männlich', motherId: 'M', fatherId: 'V1' }),
      person('K2', 'Kind', 'Zwei', { gender: 'weiblich', motherId: 'M', fatherId: 'V2' }),
      person('K3', 'Kind', 'Drei', { gender: 'weiblich', motherId: 'M', fatherId: 'V1' }),
    ];
    const kin = kinshipOf(people, 'K1');
    assert.equal(find(kin, 'K2')?.label, 'Halbschwester');
    assert.equal(find(kin, 'K2')?.half, true);
    assert.equal(find(kin, 'K3')?.label, 'Schwester');
    assert.equal(find(kin, 'K3')?.half, undefined);
  });

  it('kennt Onkel, Nichte und Cousine mit dem richtigen Grad', () => {
    const people = [
      person('O', 'Oma', 'A', { gender: 'weiblich' }),
      person('P', 'Papa', 'A', { gender: 'männlich', motherId: 'O' }),
      person('T', 'Tante', 'A', { gender: 'weiblich', motherId: 'O' }),
      person('ICH', 'Ich', 'A', { gender: 'männlich', fatherId: 'P' }),
      person('C', 'Cousine', 'A', { gender: 'weiblich', motherId: 'T' }),
      person('N', 'Nichte', 'A', { gender: 'weiblich', motherId: 'C' }),
    ];
    const kin = kinshipOf(people, 'ICH');
    assert.equal(find(kin, 'T')?.label, 'Tante');
    assert.equal(find(kin, 'T')?.degree, 3);
    assert.equal(find(kin, 'C')?.label, 'Cousine');
    assert.equal(find(kin, 'C')?.degree, 4);
    assert.equal(find(kin, 'N')?.label, 'Verwandtschaft in der Seitenlinie', 'Tochter der Cousine: 5. Grad, ohne eigenen Namen');
    assert.equal(find(kin, 'N')?.degree, 5);
    // Aus Sicht der Tante ist „Ich“ der Neffe.
    assert.equal(find(kinshipOf(people, 'T'), 'ICH')?.label, 'Neffe');
  });

  it('bildet lange gerade Linien mit „Ur“', () => {
    const uroma = person('U', 'Ur', 'Oma', { gender: 'weiblich' });
    assert.equal(kinLabel(uroma, 3, 0), 'Urgroßmutter');
    assert.equal(kinLabel(uroma, 4, 0), 'Ururgroßmutter', 'nur das erste „Ur“ ist groß');
    assert.equal(kinLabel(uroma, 5, 0), '3×Urgroßmutter', 'ab drei wird gezählt');
    assert.equal(kinLabel(uroma, 6, 0), '4×Urgroßmutter');
    assert.equal(kinLabel(person('E', 'Ur', 'Enkel', { gender: 'männlich' }), 0, 5), '3×Urenkel');
    assert.equal(kinLabel(person('T', 'Ur', 'Tante', { gender: 'weiblich' }), 6, 1), '3×Urgroßtante');
    assert.equal(kinLabel(person('E', 'Ur', 'Enkel', { gender: 'männlich' }), 0, 3), 'Urenkel');
    assert.equal(kinLabel(person('N', 'Neutral', 'X'), 1, 0), 'Elternteil');
  });

  it('sortiert: Vorfahren, Geschwister, Nachkommen, Seitenlinie – jeweils nach Grad', () => {
    const { people } = sampleFamily();
    const lines = kinshipOf(people, 'K1').map((kin) => kin.line);
    const order = ['vorfahren', 'geschwister', 'nachkommen', 'seitenlinie'];
    const ranks = lines.map((line) => order.indexOf(line));
    assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b));
  });

  it('liefert für Unbekannte nichts', () => {
    const { people } = sampleFamily();
    assert.deepEqual(kinshipOf(people, 'GIBTESNICHT'), []);
  });
});
