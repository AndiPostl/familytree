import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as XLSX from 'xlsx';
import { excelDate, genderValue, parseWorkbook } from '../lib/excel-import';

function workbook(rows: Record<string, unknown>[]): ArrayBuffer {
  const sheet = XLSX.utils.json_to_sheet(rows);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Personen');
  const array = XLSX.write(book, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return array;
}

describe('excelDate', () => {
  it('normalisiert die üblichen Schreibweisen', () => {
    assert.equal(excelDate('7.8.1884'), '1884-08-07');
    assert.equal(excelDate('1884-8-7'), '1884-08-07');
    assert.equal(excelDate('1884'), '1884');
    assert.equal(excelDate('08/1884'), '1884-08');
    assert.equal(excelDate(''), '');
    assert.equal(excelDate('irgendwas'), '');
  });

  it('liest echte Datumszellen auf den Tag genau – nicht einen Tag zu früh', () => {
    assert.equal(excelDate(new Date(1950, 3, 12)), '1950-04-12');
    assert.equal(excelDate(new Date(1950, 3, 11, 23, 0)), '1950-04-12', 'eine Stunde vor Mitternacht meint noch denselben Tag');
    assert.equal(excelDate(new Date(1884, 7, 7, 1, 0)), '1884-08-07', 'eine Stunde nach Mitternacht ebenso');

    // Derselbe Weg wie beim Import: Datumszelle schreiben, Datei lesen, Zelle auswerten.
    const sheet = XLSX.utils.aoa_to_sheet([[new Date(1950, 3, 12)], [new Date(1921, 11, 12)], [new Date(1988, 6, 1)]], { cellDates: true });
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, 'Personen');
    const read = XLSX.read(XLSX.write(book, { type: 'array', bookType: 'xlsx' }), { type: 'array', cellDates: true });
    const cells = XLSX.utils.sheet_to_json<unknown[]>(read.Sheets.Personen, { header: 1, raw: true }).map((row) => excelDate(row[0]));
    assert.deepEqual(cells, ['1950-04-12', '1921-12-12', '1988-07-01']);
  });

  it('nimmt eine nackte Zahl als Jahreszahl', () => {
    assert.equal(excelDate(1884), '1884');
    assert.equal(excelDate(2001), '2001');
  });
});

describe('genderValue', () => {
  it('versteht Kürzel und Wörter', () => {
    assert.equal(genderValue('w'), 'weiblich');
    assert.equal(genderValue('Männlich'), 'männlich');
    assert.equal(genderValue('?'), 'unbekannt');
  });
});

describe('parseWorkbook', () => {
  it('liest Personen mit Geburtsname und mehreren Ehen', () => {
    const rows = parseWorkbook(workbook([
      { ID: 'P1', Vorname: 'Anna', Nachname: 'Muster', Geburtsname: 'Berger', Namenszusatz: 'jun.', Ehelich: 'nein', Geschlecht: 'w', Geburtsdatum: '12.03.1988', Wohnort: 'Hallein', PartnerID: 'P2', 'Eheschließung': '2012-06-09', Trauungsort: 'Wien', Ehebuchlink: 'https://data.matricula-online.eu/de/trauung/1', PartnerID2: 'P3', Heiratsdatum2: '2020 ?', Scheidungsdatum2: '2024-01-01' },
      { ID: 'P2', Vorname: 'Bert', Nachname: 'Muster', VaterID: 'P4' },
      { ID: 'P3', Vorname: 'Cilli', Nachname: 'Muster', VaterID: 'unbekannt', MutterID: 'P1' },
    ]));
    assert.equal(rows.length, 3);
    assert.equal(rows[0].person.birthName, 'Berger');
    assert.equal(rows[0].person.gender, 'weiblich');
    assert.equal(rows[0].person.birthDate, '1988-03-12');
    assert.equal(rows[0].person.residence, 'Hallein');
    assert.equal(rows[0].person.nameSuffix, 'jun.');
    assert.equal(rows[0].person.legitimacy, 'unehelich');
    assert.equal(rows[1].person.legitimacy, undefined);
    assert.deepEqual(rows[0].partnerRefs, [
      { ref: 'P2', date: '2012-06-09', dateUncertain: undefined, divorceDate: '', place: 'Wien', sourceUrl: 'https://data.matricula-online.eu/de/trauung/1' },
      { ref: 'P3', date: '2020', dateUncertain: true, divorceDate: '2024-01-01', place: '', sourceUrl: '' },
    ]);
    assert.equal(rows[1].fatherRef, 'P4');
    assert.equal(rows[1].partnerRefs.length, 0);
    // „unbekannt“ ist kein Verweis, sondern der ausdrückliche Vermerk.
    assert.equal(rows[2].fatherRef, '');
    assert.equal(rows[2].person.fatherUnknown, true);
    assert.equal(rows[2].motherRef, 'P1');
    assert.equal(rows[2].person.motherUnknown, undefined);
  });

  it('meldet fehlende Pflichtfelder mit Zeilennummer', () => {
    assert.throws(() => parseWorkbook(workbook([{ ID: 'P1', Vorname: 'Anna' }])), /Zeile 2/);
  });

  it('lehnt doppelte IDs ab', () => {
    assert.throws(() => parseWorkbook(workbook([
      { ID: 'P1', Vorname: 'Anna', Nachname: 'A' }, { ID: 'p1', Vorname: 'Bert', Nachname: 'B' },
    ])), /doppelte Werte/);
  });
});
