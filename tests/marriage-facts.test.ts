import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { marriageFacts } from '../lib/marriage-facts';
import { marriage, person } from './fixtures';

describe('marriageFacts', () => {
  it('rechnet das Alter beider Partner bei der Trauung', () => {
    const facts = marriageFacts(marriage('A', 'B', { marriageDate: '1925-01-25' }), [
      person('A', 'Josef', 'Muster', { birthDate: '1884-08-07', deathDate: '1979-09-12' }),
      person('B', 'Anna', 'Muster', { birthDate: '1900-04-01', deathDate: '1994-06-25' }),
    ]);
    assert.deepEqual(facts.agesAtWedding.map((entry) => `${entry.name} ${entry.years}`), ['Josef 40', 'Anna 24']);
  });

  it('endet die Ehe mit dem zuerst verstorbenen Partner', () => {
    const facts = marriageFacts(marriage('A', 'B', { marriageDate: '1925' }), [
      person('A', 'Josef', 'Muster', { birthDate: '1884', deathDate: '1979' }),
      person('B', 'Anna', 'Muster', { birthDate: '1900', deathDate: '1950' }),
    ]);
    assert.equal(facts.duration?.until, 'tod');
    assert.equal(facts.duration?.years, 25);
  });

  it('nimmt die Scheidung vor dem Tod', () => {
    const facts = marriageFacts(marriage('A', 'B', { marriageDate: '1925', divorceDate: '1931' }), [
      person('A', 'Josef', 'Muster', { birthDate: '1884', deathDate: '1979' }),
      person('B', 'Anna', 'Muster', { birthDate: '1900', deathDate: '1950' }),
    ]);
    assert.equal(facts.duration?.until, 'scheidung');
    assert.equal(facts.duration?.years, 6);
  });

  it('zählt eine bestehende Ehe bis heute', () => {
    const facts = marriageFacts(marriage('A', 'B', { marriageDate: '2000' }), [
      person('A', 'Anna', 'Muster', { birthDate: '1975' }),
      person('B', 'Bert', 'Muster', { birthDate: '1973' }),
    ]);
    assert.equal(facts.duration?.until, 'heute');
    assert.ok((facts.duration?.years ?? 0) >= 25, 'die Ehe läuft seit dem Jahr 2000');
  });

  it('markiert das Ergebnis als ungefähr, sobald ein Datum unvollständig ist', () => {
    const genau = marriageFacts(marriage('A', 'B', { marriageDate: '1925-01-25', divorceDate: '1931-03-02' }), [
      person('A', 'Anna', 'Muster', { birthDate: '1900-04-01' }),
    ]);
    assert.equal(genau.duration?.approximate, false);
    assert.equal(genau.agesAtWedding[0].approximate, false);

    const grob = marriageFacts(marriage('A', 'B', { marriageDate: '1925' }), [person('A', 'Anna', 'Muster', { birthDate: '1900' })]);
    assert.equal(grob.duration?.approximate, true);
    assert.equal(grob.agesAtWedding[0].approximate, true);
  });

  it('bleibt still, wenn die nötigen Datumsangaben fehlen', () => {
    const ohneDatum = marriageFacts(marriage('A', 'B'), [person('A', 'Anna', 'Muster', { birthDate: '1900' })]);
    assert.deepEqual(ohneDatum.agesAtWedding, []);
    assert.equal(ohneDatum.duration, undefined);
    assert.equal(ohneDatum.label, '');

    const ohneGeburt = marriageFacts(marriage('A', 'B', { marriageDate: '1925' }), [person('A', 'Anna', 'Muster')]);
    assert.deepEqual(ohneGeburt.agesAtWedding, []);
    assert.equal(ohneGeburt.duration?.until, 'heute', 'die Dauer hängt nicht am Geburtsdatum');
  });

  it('fasst alles in einer Zeile für Karte und Detailansicht zusammen', () => {
    const facts = marriageFacts(marriage('A', 'B', { marriageDate: '1863-11-16' }), [
      person('A', 'Johanna', 'Berger', { birthDate: '1848-12-23', deathDate: '1924-09-25' }),
      person('B', 'Stefan', 'Berger', { birthDate: '1842-10-23', deathDate: '1911-10-01' }),
    ]);
    assert.equal(facts.label, 'bei der Trauung Johanna 14, Stefan 21 · 47 Jahre bis zum Tod');
  });
});
