import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as XLSX from 'xlsx';
import { parseWorkbook } from '../lib/excel-import';
import { excelRows } from '../lib/export';
import { marriage, person } from './fixtures';

/**
 * Der Excel-Export schreibt Datumsangaben in der deutschen Schreibweise. Dieser Test hält
 * fest, dass eine exportierte Datei unverändert wieder eingelesen werden kann.
 */
describe('Excel-Rundlauf', () => {
  const people = [
    person('P1', 'Anna', 'Muster', { birthName: 'Berger', gender: 'weiblich', birthDate: '1988-03-12', birthDateUncertain: true, birthPlace: 'Salzburg', residence: 'Hallein', nameSuffix: 'jun.', legitimacy: 'unehelich', fatherUnknown: true, motherId: 'P3' }),
    person('P2', 'Bert', 'Muster', { gender: 'männlich', birthDate: '1985', deathDate: '2020-07' }),
    person('P3', 'Cilli', 'Berger', { gender: 'weiblich', birthDate: '1960-11-30' }),
  ];
  const marriages = [marriage('P1', 'P2', { marriageDate: '2012-06-09', divorceDate: '2020', place: 'Wien', marriageDateUncertain: true, sourceUrl: 'https://data.matricula-online.eu/de/trauung/1' })];

  function roundtrip() {
    const { header, rows } = excelRows(people, marriages);
    const sheet = XLSX.utils.json_to_sheet(rows, { header });
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, 'Personen');
    return parseWorkbook(XLSX.write(book, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
  }

  it('schreibt Datumsangaben als TT.MM.JJJJ', () => {
    const { rows } = excelRows(people, marriages);
    const anna = rows.find((row) => row.ID === 'P1')!;
    assert.equal(anna.Geburtsdatum, '12.03.1988 ?', 'das Fragezeichen kennzeichnet das unsichere Datum');
    assert.equal(anna.Heiratsdatum, '09.06.2012 ?');
    assert.equal(anna.Scheidungsdatum, '2020');
    assert.equal(rows.find((row) => row.ID === 'P2')!.Sterbedatum, '07.2020', 'nur Monat bekannt');
  });

  it('liest die eigene Datei mit unveränderten Werten zurück', () => {
    const back = roundtrip();
    const anna = back.find((row) => row.sourceKey === 'P1')!;
    // Nach dem Einlesen stehen die Daten wieder in der Speicherform.
    assert.equal(anna.person.birthDate, '1988-03-12');
    assert.equal(anna.person.birthName, 'Berger');
    assert.equal(anna.person.residence, 'Hallein');
    assert.equal(anna.person.nameSuffix, 'jun.');
    assert.equal(anna.person.birthDateUncertain, true, 'das „?" hinter dem Datum überlebt den Rundlauf');
    assert.equal(anna.person.legitimacy, 'unehelich');
    assert.equal(anna.person.fatherUnknown, true);
    assert.equal(anna.motherRef, 'P3');
    assert.deepEqual(anna.partnerRefs, [{ ref: 'P2', date: '2012-06-09', dateUncertain: true, divorceDate: '2020', place: 'Wien', sourceUrl: 'https://data.matricula-online.eu/de/trauung/1' }]);
    assert.equal(back.find((row) => row.sourceKey === 'P2')!.person.deathDate, '2020-07');
  });
});
