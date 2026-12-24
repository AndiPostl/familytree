import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { personFromInput, validatePeople } from '../lib/server/services/people';
import { person } from './fixtures';

describe('personFromInput', () => {
  it('legt aus lockeren Eingaben eine gültige Person an', () => {
    const created = personFromInput({ firstName: ' Anna ', lastName: 'Muster', birthDate: '1950-04-12', gender: 'weiblich', notes: '' });
    assert.equal(created.firstName, 'Anna');
    assert.equal(created.gender, 'weiblich');
    assert.equal(created.notes, undefined);
    assert.ok(created.id.length > 10);
    assert.equal(created.createdAt, created.updatedAt);
  });

  it('übernimmt bei Änderungen nur die übergebenen Felder', () => {
    const existing = person('P1', 'Anna', 'Muster', { birthPlace: 'Salzburg', occupation: 'Lehrerin' });
    const updated = personFromInput({ occupation: 'Ärztin', birthPlace: '' }, existing);
    assert.equal(updated.id, 'P1');
    assert.equal(updated.firstName, 'Anna');
    assert.equal(updated.occupation, 'Ärztin');
    assert.equal(updated.birthPlace, undefined, 'leerer Text löscht das Feld');
    assert.equal(updated.createdAt, existing.createdAt);
  });

  it('merkt sich „Elternteil ausdrücklich unbekannt“', () => {
    const created = personFromInput({ firstName: 'Anna', lastName: 'Muster', fatherUnknown: true });
    assert.equal(created.fatherUnknown, true);
    assert.equal(created.fatherId, undefined);
    assert.equal(created.motherUnknown, undefined);
  });

  it('lässt einen benannten Elternteil den Vermerk „unbekannt“ überschreiben', () => {
    const existing = person('P1', 'Anna', 'Muster', { fatherUnknown: true });
    const updated = personFromInput({ fatherId: 'P2' }, existing);
    assert.equal(updated.fatherId, 'P2');
    assert.equal(updated.fatherUnknown, undefined, 'beides zugleich wäre widersprüchlich');
  });

  it('nimmt den Vermerk auf Wunsch wieder zurück', () => {
    const existing = person('P1', 'Anna', 'Muster', { fatherUnknown: true });
    assert.equal(personFromInput({ fatherUnknown: false }, existing).fatherUnknown, undefined);
  });

  it('bringt Datumsangaben in die Speicherform', () => {
    const created = personFromInput({ firstName: 'Anna', lastName: 'Muster', birthDate: '7.8.1884', deathDate: '12.1960' });
    assert.equal(created.birthDate, '1884-08-07');
    assert.equal(created.deathDate, '1960-12');
  });

  it('weist ungültige Eingaben ab', () => {
    assert.throws(() => personFromInput({ firstName: 'Anna', lastName: 'M', birthDate: 'irgendwann' }), /TT\.MM\.JJJJ/);
    assert.throws(() => personFromInput({ firstName: 'Anna' }), /Vorname und Nachname/);
    assert.throws(() => personFromInput({ firstName: 'Anna', lastName: 'M', gender: 'x' }), /Geschlecht/);
    assert.throws(() => personFromInput({ firstName: 'Anna', lastName: 'M', birthDate: 1950 }), /muss Text sein/);
    assert.throws(() => personFromInput({ id: 'P1', firstName: 'Anna', lastName: 'M', fatherId: 'P1' }), /eigener Elternteil/);
    assert.throws(() => personFromInput({ firstName: 'Anna', lastName: 'M', fatherUnknown: 'ja' }), /true oder false/);
  });
});

describe('validatePeople', () => {
  it('akzeptiert vollständige Personen und lehnt Unvollständiges ab', () => {
    assert.equal(validatePeople([person('P1', 'A', 'B')]).length, 1);
    assert.throws(() => validatePeople('nix'), /Ungültige/);
    assert.throws(() => validatePeople([{ id: 'P1', firstName: 'A' }]), /Ungültige/);
    assert.throws(() => validatePeople([person('P1', 'A', 'B', { motherId: 'P1' })]), /Ungültige/);
  });
});
