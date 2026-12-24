import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calculateAge, formatDate, isValidDateInput, parseDate, toIsoDate, year } from '../lib/age';

describe('parseDate', () => {
  it('erkennt Jahr, Monat und vollständiges Datum in ISO-Form', () => {
    assert.deepEqual(parseDate('1884'), { year: 1884, month: undefined, day: undefined, precision: 'year' });
    assert.equal(parseDate('1884-08')?.precision, 'month');
    assert.equal(parseDate('1884-08-07')?.precision, 'day');
    assert.equal(parseDate('1884-8-7')?.day, 7);
  });
  it('versteht die deutsche Schreibweise', () => {
    assert.deepEqual(parseDate('07.08.1884'), { year: 1884, month: 8, day: 7, precision: 'day' });
    assert.deepEqual(parseDate('7.8.1884'), { year: 1884, month: 8, day: 7, precision: 'day' });
    assert.deepEqual(parseDate('08.1884'), { year: 1884, month: 8, day: undefined, precision: 'month' });
  });
  it('lehnt Unsinn ab', () => {
    assert.equal(parseDate('32.08.1884'), null);
    assert.equal(parseDate('07.13.1884'), null);
    assert.equal(parseDate('1884-13'), null);
    assert.equal(parseDate('1884-02-40'), null);
    assert.equal(parseDate('7.8.84'), null);
    assert.equal(parseDate(''), null);
  });
  it('isValidDateInput erlaubt leere Felder', () => {
    assert.equal(isValidDateInput(''), true);
    assert.equal(isValidDateInput(undefined), true);
    assert.equal(isValidDateInput('abc'), false);
  });
});

describe('calculateAge', () => {
  it('berechnet das erreichte Alter exakt', () => {
    const age = calculateAge('1884-08-07', '1979-09-12');
    assert.equal(age.years, 95);
    assert.equal(age.approximate, false);
    assert.equal(age.deceased, true);
    assert.equal(age.short, '95 J.');
  });
  it('berücksichtigt, ob der Geburtstag im Sterbejahr schon war', () => {
    assert.equal(calculateAge('1880-12-01', '1913-03-02').years, 32);
    assert.equal(calculateAge('1880-03-01', '1913-03-02').years, 33);
    assert.equal(calculateAge('1880-03-02', '1913-03-02').years, 33);
    assert.equal(calculateAge('1880-03-03', '1913-03-02').years, 32);
  });
  it('markiert unvollständige Daten als ungefähr', () => {
    const age = calculateAge('1826', '1858-07-17');
    assert.equal(age.years, 32);
    assert.equal(age.approximate, true);
    assert.equal(age.short, 'ca. 32 J.');
  });
  it('erkennt fehlende Sterbedaten bei unrealistischem Alter', () => {
    const age = calculateAge('1850-01-01');
    assert.equal(age.implausible, true);
    assert.equal(age.short, '†?');
  });
  it('meldet Sterbedatum vor Geburt', () => {
    assert.equal(calculateAge('1900-01-01', '1890-01-01').invalid, true);
  });
  it('gibt ohne Geburtsdatum nichts zurück', () => {
    assert.equal(calculateAge(undefined, '1900').years, null);
  });
});

describe('formatDate', () => {
  it('zeigt TT.MM.JJJJ, so genau wie hinterlegt', () => {
    assert.equal(formatDate('1884'), '1884');
    assert.equal(formatDate('1884-08'), '08.1884');
    assert.equal(formatDate('1884-08-07'), '07.08.1884');
    assert.equal(formatDate(undefined), 'Nicht eingetragen');
    assert.equal(formatDate('', ''), '');
    assert.equal(formatDate('um 1884'), 'um 1884', 'Unlesbares bleibt stehen');
  });
});

describe('toIsoDate', () => {
  it('bringt jede Schreibweise in die Speicherform', () => {
    assert.equal(toIsoDate('07.08.1884'), '1884-08-07');
    assert.equal(toIsoDate('7.8.1884'), '1884-08-07');
    assert.equal(toIsoDate('08.1884'), '1884-08');
    assert.equal(toIsoDate('1884'), '1884');
    assert.equal(toIsoDate('1884-08-07'), '1884-08-07');
    assert.equal(toIsoDate(''), '');
    assert.equal(toIsoDate('um 1884'), 'um 1884');
  });
  it('ist mit formatDate umkehrbar', () => {
    ['1884', '1884-08', '1884-08-07', '1900-01-01'].forEach((iso) => {
      assert.equal(toIsoDate(formatDate(iso)), iso);
    });
  });
  it('behält die ISO-Sortierung bei', () => {
    const eingaben = ['31.12.1899', '01.01.1900', '15.06.1850'];
    const sortiert = eingaben.map(toIsoDate).sort();
    assert.deepEqual(sortiert, ['1850-06-15', '1899-12-31', '1900-01-01']);
  });
});

describe('formatDate mit unsicherem Datum', () => {
  it('hängt ein Fragezeichen an, wenn das Datum ausdrücklich unklar ist', () => {
    assert.equal(formatDate('1961', '', true), '1961 ?');
    assert.equal(formatDate('1884-08-07', '', true), '07.08.1884 ?');
    assert.equal(formatDate('1884-08', '', true), '08.1884 ?');
  });

  it('lässt sichere Datumsangaben unverändert', () => {
    assert.equal(formatDate('1961', '', false), '1961');
    assert.equal(formatDate('1961', ''), '1961');
  });

  it('kennzeichnet auch die Kurzform mit der Jahreszahl', () => {
    assert.equal(year('1961-05-02', true), '1961 ?');
    assert.equal(year('1961-05-02'), '1961');
    assert.equal(year('', true), '', 'ohne Datum gibt es nichts zu kennzeichnen');
  });
});
