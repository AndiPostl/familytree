import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { splitBirthName } from '../lib/server/migrations';
import { lineage, relativesOf, searchPeople, statistics } from '../lib/server/services/relatives';
import { sampleFamily } from './fixtures';

describe('relativesOf', () => {
  const { people, marriages } = sampleFamily();
  it('findet Eltern, Kinder, Geschwister und Ehen', () => {
    const peter = people.find((p) => p.id === 'K1')!;
    const relatives = relativesOf(people, marriages, peter);
    assert.equal(relatives.father?.name, 'Josef Beispiel');
    assert.equal(relatives.mother?.name, 'Anna Beispiel');
    assert.deepEqual(relatives.siblings.map((s) => s.id), ['K2']);
    assert.equal(relatives.children.length, 0);
    const anna = people.find((p) => p.id === 'M')!;
    const annaRelatives = relativesOf(people, marriages, anna);
    assert.equal(annaRelatives.spouses[0].partner.name, 'Josef Beispiel');
    assert.equal(annaRelatives.spouses[0].marriageDate, '1935-05-20');
    assert.deepEqual(annaRelatives.children.map((c) => c.id), ['K1', 'K2']);
  });

  it('meldet einen ausdrücklich unbekannten Elternteil', () => {
    const peter = { ...people.find((p) => p.id === 'K1')!, fatherId: undefined, fatherUnknown: true };
    const relatives = relativesOf([peter, ...people.filter((p) => p.id !== 'K1')], marriages, peter);
    assert.equal(relatives.father, undefined);
    assert.equal(relatives.fatherUnknown, true);
    assert.equal(relatives.motherUnknown, undefined);
    assert.equal(relatives.mother?.name, 'Anna Beispiel', 'die Mutter bleibt unberührt');
  });
});

describe('lineage', () => {
  const { people } = sampleFamily();
  it('liefert Vorfahren generationsweise', () => {
    const peter = people.find((p) => p.id === 'K1')!;
    const ancestors = lineage(people, peter, 'ancestors');
    assert.deepEqual(ancestors.filter((a) => a.generation === 1).map((a) => a.person.id), ['V', 'M']);
    assert.equal(ancestors.filter((a) => a.generation === 2).length, 4);
    assert.equal(lineage(people, peter, 'ancestors', 1).length, 2);
  });
  it('liefert Nachkommen', () => {
    const franz = people.find((p) => p.id === 'G1')!;
    const descendants = lineage(people, franz, 'descendants');
    assert.deepEqual(descendants.map((d) => d.person.id), ['V', 'K1', 'K2']);
  });
});

describe('searchPeople und statistics', () => {
  const { people, marriages } = sampleFamily();
  it('sucht über Namen und Geburtsnamen', () => {
    assert.deepEqual(searchPeople(people, 'steiner').map((p) => p.id), ['G4']);
    assert.equal(searchPeople(people, '').length, people.length);
    assert.equal(searchPeople(people, 'beispiel', 2).length, 2);
  });
  it('zählt richtig', () => {
    const stats = statistics(people, marriages);
    assert.equal(stats.people, 9);
    assert.equal(stats.marriages, 2);
    assert.equal(stats.deceased, 5);
    assert.equal(stats.oldestBorn?.id, 'G1');
  });
});

describe('splitBirthName', () => {
  it('holt den Geburtsnamen aus dem Notizfeld', () => {
    assert.deepEqual(splitBirthName('Ehefrau · Ehefrau von ID1 | Geburtsname: Wieser'), { birthName: 'Wieser', notes: 'Ehefrau · Ehefrau von ID1' });
    assert.deepEqual(splitBirthName('Geburtsname: Huber'), { birthName: 'Huber', notes: null });
    assert.deepEqual(splitBirthName('nur Notiz'), { birthName: null, notes: 'nur Notiz' });
  });
});
