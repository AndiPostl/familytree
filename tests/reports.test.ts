import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { firstNameFrequency, peopleByPlace } from '../lib/reports';
import { marriage, person } from './fixtures';

describe('firstNameFrequency', () => {
  it('zählt den Rufnamen und sortiert nach Häufigkeit', () => {
    const people = [
      person('1', 'Johann', 'A'), person('2', 'Johann Max Stephan', 'B'), person('3', 'Maria', 'C'),
      person('4', 'Anna', 'D'), person('5', 'Maria', 'E'), person('6', 'Johann', 'F'),
    ];
    const result = firstNameFrequency(people);
    assert.deepEqual(result.map((entry) => [entry.name, entry.count]), [['Johann', 3], ['Maria', 2], ['Anna', 1]]);
    assert.equal(result[0].share, 0.5);
  });

  it('fasst Schreibvarianten zusammen und zeigt die häufigste', () => {
    const people = [person('1', 'Jozef', 'A'), person('2', 'Jozef', 'B'), person('3', 'Jözef', 'C')];
    const result = firstNameFrequency(people);
    assert.deepEqual(result.map((entry) => [entry.name, entry.count]), [['Jozef', 3]]);
  });

  it('übergeht leere Vornamen', () => {
    assert.deepEqual(firstNameFrequency([person('1', '  ', 'A')]), []);
  });
});

describe('peopleByPlace', () => {
  it('sammelt Personen je Ort mit allen Rollen', () => {
    const people = [
      person('1', 'Anna', 'A', { birthPlace: 'Wien', residence: 'Wien' }),
      person('2', 'Bert', 'B', { deathPlace: 'Wien' }),
      person('3', 'Carl', 'C', { birthPlace: 'Graz' }),
    ];
    const marriages = [marriage('1', '2', { place: 'Graz' })];
    const result = peopleByPlace(people, marriages);
    assert.deepEqual(result.map((entry) => entry.place), ['Graz', 'Wien']);
    const wien = result.find((entry) => entry.place === 'Wien')!;
    assert.deepEqual(wien.people.map((entry) => [entry.person.id, entry.roles]), [['1', ['Geburtsort', 'Wohnort']], ['2', ['Sterbeort']]]);
    const graz = result.find((entry) => entry.place === 'Graz')!;
    assert.deepEqual(graz.people.map((entry) => [entry.person.id, entry.roles]), [['1', ['Trauungsort']], ['2', ['Trauungsort']], ['3', ['Geburtsort']]]);
  });

  it('fasst Schreibweisen desselben Orts zusammen', () => {
    const people = [person('1', 'Anna', 'A', { birthPlace: 'Bergweg 12' }), person('2', 'Bert', 'B', { birthPlace: 'bergweg 12 ' })];
    const result = peopleByPlace(people, []);
    assert.equal(result.length, 1);
    assert.equal(result[0].people.length, 2);
  });

  it('bleibt leer ohne Ortsangaben', () => {
    assert.deepEqual(peopleByPlace([person('1', 'Anna', 'A')], []), []);
  });
});
