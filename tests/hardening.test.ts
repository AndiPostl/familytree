import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { findAncestorCycle } from '../lib/checks';
import { validatePeople } from '../lib/server/services/people';
import { isForeignWrite } from '../lib/server/session';
import { person } from './fixtures';

const request = (method: string, headers: Record<string, string> = {}, url = 'http://localhost:3000/api/people') => new Request(url, { method, headers });

describe('schreibende Aufrufe von fremden Seiten', () => {
  it('lässt Lesen immer durch', () => {
    assert.equal(isForeignWrite(request('GET', { Origin: 'https://boese.example', 'Sec-Fetch-Site': 'cross-site' })), false);
  });

  it('lässt die eigene Oberfläche, Skripte und MCP-Clients schreiben', () => {
    assert.equal(isForeignWrite(request('POST', { Origin: 'http://localhost:3000', 'Sec-Fetch-Site': 'same-origin' })), false);
    assert.equal(isForeignWrite(request('PATCH', { Origin: 'http://localhost:3000' })), false);
    assert.equal(isForeignWrite(request('POST')), false, 'ohne Herkunftsangabe: kein Browser');
    assert.equal(isForeignWrite(request('DELETE', { 'Sec-Fetch-Site': 'none' })), false);
  });

  it('weist Formulare und Aufrufe anderer Webseiten ab', () => {
    assert.equal(isForeignWrite(request('POST', { Origin: 'https://boese.example' })), true);
    assert.equal(isForeignWrite(request('POST', { 'Sec-Fetch-Site': 'cross-site' })), true);
    assert.equal(isForeignWrite(request('DELETE', { 'Sec-Fetch-Site': 'same-site' })), true);
    assert.equal(isForeignWrite(request('PUT', { Origin: 'http://localhost:8080' })), true, 'anderer Port ist eine andere Herkunft');
    assert.equal(isForeignWrite(request('POST', { Origin: 'null' })), true);
  });
});

describe('Kreise in der Abstammung', () => {
  it('findet nichts in einer gewöhnlichen Familie', () => {
    const people = [person('g', 'Opa', 'M'), person('v', 'Vater', 'M', { fatherId: 'g' }), person('k', 'Kind', 'M', { fatherId: 'v', motherId: 'fehlt' })];
    assert.equal(findAncestorCycle(people), null);
  });

  it('findet den eigenen Vorfahren über mehrere Generationen', () => {
    const people = [person('g', 'Opa', 'M', { fatherId: 'k' }), person('v', 'Vater', 'M', { fatherId: 'g' }), person('k', 'Kind', 'M', { motherId: 'v' })];
    assert.ok(findAncestorCycle(people));
    assert.ok(findAncestorCycle(people, ['k']));
  });

  it('prüft nur die genannten Ketten', () => {
    const people = [person('a', 'A', 'M', { fatherId: 'b' }), person('b', 'B', 'M', { fatherId: 'a' }), person('x', 'X', 'M')];
    assert.equal(findAncestorCycle(people, ['x']), null);
    assert.ok(findAncestorCycle(people, ['a']));
  });
});

describe('Sammeleingabe von Personen', () => {
  it('nimmt gültige Personen an', () => {
    assert.equal(validatePeople([person('a', 'Anna', 'Muster', { birthDate: '12.04.1950', notes: 'aus dem Taufbuch' })]).length, 1);
  });

  it('weist leere Namen, falsche Datumsangaben und falsche Feldarten ab', () => {
    assert.throws(() => validatePeople([person('a', '  ', 'Muster')]), /Vorname und Nachname/);
    assert.throws(() => validatePeople([person('a', 'Anna', 'Muster', { birthDate: 'irgendwann' })]), /Datum/);
    assert.throws(() => validatePeople([{ ...person('a', 'Anna', 'Muster'), notes: 42 }]), /Ungültige Personendaten/);
    assert.throws(() => validatePeople([{ ...person('a', 'Anna', 'Muster'), fatherId: { $ne: '' } }]), /Ungültige Personendaten/);
  });
});
