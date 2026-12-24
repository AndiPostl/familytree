import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { findIssues } from '../lib/checks';
import type { Marriage, Person } from '../lib/types';
import { marriage, person, sampleFamily } from './fixtures';

const rules = (result: Map<string, { rule: string }[]>, id: string) => (result.get(id) ?? []).map((issue) => issue.rule).sort();
const texts = (result: Map<string, { text: string }[]>, id: string) => (result.get(id) ?? []).map((issue) => issue.text);

describe('findIssues', () => {
  it('meldet nichts bei einer unauffälligen Familie', () => {
    const { people, marriages } = sampleFamily();
    assert.deepEqual([...findIssues(people, marriages).keys()], []);
  });

  it('erkennt eine Eheschließung vor dem 17. Geburtstag', () => {
    const people = [
      person('A', 'Anna', 'Jung', { gender: 'weiblich', birthDate: '1900-05-10' }),
      person('B', 'Bernd', 'Jung', { gender: 'männlich', birthDate: '1895-01-01' }),
    ];
    const result = findIssues(people, [marriage('A', 'B', { marriageDate: '1915-06-01' })]);
    assert.deepEqual(rules(result, 'A'), ['ehe-zu-jung']);
    assert.match(texts(result, 'A')[0], /Eheschließung 1915 erst 15 Jahre/);
    assert.deepEqual(rules(result, 'B'), [], 'der 20-jährige Bräutigam ist unauffällig');
  });

  it('nimmt die früheste Ehe, nicht die zuletzt eingetragene', () => {
    const people = [
      person('A', 'Anna', 'Jung', { gender: 'weiblich', birthDate: '1900' }),
      person('B', 'Bernd', 'Jung', { gender: 'männlich', birthDate: '1895' }),
      person('C', 'Carl', 'Jung', { gender: 'männlich', birthDate: '1896' }),
    ];
    const marriages: Marriage[] = [marriage('A', 'C', { marriageDate: '1930' }), marriage('A', 'B', { marriageDate: '1914' })];
    assert.deepEqual(rules(findIssues(people, marriages), 'A'), ['ehe-zu-jung']);
  });

  it('erkennt ein erstes Kind vor dem 17. Geburtstag', () => {
    const people = [
      person('M', 'Maria', 'Jung', { gender: 'weiblich', birthDate: '1900' }),
      person('K', 'Kind', 'Jung', { gender: 'männlich', birthDate: '1915', motherId: 'M' }),
      person('K2', 'Kind', 'Zwei', { gender: 'weiblich', birthDate: '1925', motherId: 'M' }),
    ];
    assert.deepEqual(rules(findIssues(people, []), 'M'), ['kind-zu-jung']);
  });

  it('erkennt ein Lebensalter über 100', () => {
    const people = [
      person('A', 'Alt', 'Person', { birthDate: '1850-03-02', deathDate: '1953-04-01' }),
      person('B', 'Knapp', 'Darunter', { birthDate: '1850-03-02', deathDate: '1949-04-01' }),
    ];
    const result = findIssues(people, []);
    assert.deepEqual(rules(result, 'A'), ['sehr-alt']);
    assert.match(texts(result, 'A')[0], /103 Jahre/);
    assert.deepEqual(rules(result, 'B'), []);
  });

  it('meldet ein hohes Alter nur mit Sterbedatum – sonst fehlt es schlicht', () => {
    const lebt = [person('A', 'Ohne', 'Sterbedatum', { birthDate: '1850' })];
    assert.deepEqual(rules(findIssues(lebt, []), 'A'), [], 'ohne Sterbedatum ist das eine Lücke, keine Auffälligkeit');
  });

  it('erkennt eine Mutter über 45 – und zählt nur Mütter', () => {
    const people = [
      person('M', 'Maria', 'Spaet', { gender: 'weiblich', birthDate: '1900-01-10' }),
      person('V', 'Vater', 'Spaet', { gender: 'männlich', birthDate: '1900-01-10' }),
      person('K', 'Kind', 'Spaet', { birthDate: '1947-06-01', motherId: 'M', fatherId: 'V' }),
    ];
    const result = findIssues(people, []);
    assert.deepEqual(rules(result, 'M'), ['spaete-mutter']);
    assert.match(texts(result, 'M')[0], /Bekommt mit 47 Jahren noch ein Kind \(Kind Spaet, 1947\)/);
    assert.deepEqual(rules(result, 'V'), [], 'für den Vater gilt die Regel nicht');
  });

  it('meldet mehrere Auffälligkeiten derselben Person einzeln', () => {
    const people = [
      person('M', 'Maria', 'Viel', { gender: 'weiblich', birthDate: '1900-01-10', deathDate: '2005-02-01' }),
      person('K', 'Frueh', 'Viel', { birthDate: '1915-06-01', motherId: 'M' }),
      person('S', 'Spaet', 'Viel', { birthDate: '1950-06-01', motherId: 'M' }),
    ];
    assert.deepEqual(rules(findIssues(people, []), 'M'), ['kind-zu-jung', 'sehr-alt', 'spaete-mutter']);
  });

  it('schlägt bei unvollständigen Daten nur an, wenn der Befund sicher ist', () => {
    // Nur Jahreszahlen: Das wahre Alter kann ein Jahr unter der Jahresdifferenz liegen.
    const grenzfall = [
      person('M', 'Maria', 'Grenz', { gender: 'weiblich', birthDate: '1900' }),
      person('K', 'Kind', 'Grenz', { birthDate: '1946', motherId: 'M' }),
    ];
    assert.deepEqual(rules(findIssues(grenzfall, []), 'M'), [], '46 könnten auch 45 sein');

    const sicher = [
      person('M', 'Maria', 'Sicher', { gender: 'weiblich', birthDate: '1900' }),
      person('K', 'Kind', 'Sicher', { birthDate: '1947', motherId: 'M' }),
    ];
    assert.deepEqual(rules(findIssues(sicher, []), 'M'), ['spaete-mutter'], '47 sind mindestens 46');
  });

  it('kommt ohne Geburtsdatum und ohne Verwandte zurecht', () => {
    const people: Person[] = [person('A', 'Ohne', 'Daten'), person('B', 'Nur', 'Ehe', { birthDate: '1900' })];
    assert.deepEqual([...findIssues(people, [marriage('A', 'B')]).keys()], [], 'ohne Datum gibt es nichts zu prüfen');
  });
});
