import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildGedcom, gedcomDate } from '../lib/gedcom';
import { sampleFamily } from './fixtures';

describe('gedcomDate', () => {
  it('schreibt GEDCOM-Datumsformate', () => {
    assert.equal(gedcomDate('1884-08-07'), '7 AUG 1884');
    assert.equal(gedcomDate('1884-08'), 'AUG 1884');
    assert.equal(gedcomDate('1884'), '1884');
    assert.equal(gedcomDate(undefined), undefined);
  });
});

describe('buildGedcom', () => {
  const { people, marriages } = sampleFamily();
  const text = buildGedcom(people, marriages, new Date(2026, 8, 3));
  const lines = text.split('\r\n');

  it('hat Kopf und Abschluss', () => {
    assert.equal(lines[0], '0 HEAD');
    assert.ok(lines.includes('2 VERS 5.5.1'));
    assert.ok(lines.includes('1 DATE 3 SEP 2026'));
    assert.equal(lines[lines.length - 2], '0 TRLR');
  });

  it('führt Geburts- und Ehenamen', () => {
    const start = lines.indexOf('1 NAME Anna /Beispiel/');
    assert.ok(start > 0);
    assert.deepEqual(lines.slice(start + 3, start + 6), ['2 TYPE married', '1 NAME Anna /Berger/', '2 TYPE birth']);
  });

  it('bildet Familien mit Ehe, Eltern und Kindern', () => {
    const familyStart = lines.findIndex((line) => / FAM$/.test(line));
    const family = lines.slice(familyStart, familyStart + 9);
    assert.ok(family.some((line) => line.startsWith('1 HUSB ')));
    assert.ok(family.some((line) => line.startsWith('1 WIFE ')));
    assert.equal(family.filter((line) => line.startsWith('1 CHIL ')).length, 2);
    assert.ok(family.includes('2 DATE 20 MAY 1935'));
    assert.ok(family.includes('2 PLAC Beispielstadt'));
  });

  it('schreibt Wohnort, Namenszusatz und Ehelichkeit', () => {
    const [josef] = people.filter((p) => p.id === 'V');
    const output = buildGedcom([{ ...josef, residence: 'Beispieldorf 5', nameSuffix: 'sen.', legitimacy: 'unehelich' }], []);
    assert.ok(output.includes('1 RESI\r\n2 PLAC Beispieldorf 5'));
    assert.ok(output.includes('2 NSFX sen.'));
    assert.ok(output.includes('1 BIRT\r\n2 DATE 7 AUG 1884\r\n2 NOTE unehelich'));
  });

  it('vermerkt einen ausdrücklich unbekannten Elternteil', () => {
    const [josef] = people.filter((p) => p.id === 'V');
    const output = buildGedcom([{ ...josef, fatherId: undefined, motherId: undefined, fatherUnknown: true }], []);
    assert.ok(output.includes('1 NOTE Vater unbekannt'));
    assert.equal(output.includes('Mutter unbekannt'), false);
  });

  it('legt für unverheiratete Eltern eine Familie ohne MARR an', () => {
    const families = lines.filter((line) => / FAM$/.test(line)).length;
    assert.equal(families, 3); // V⚭M, G3⚭G4, G1+G2 ohne Ehe
  });
});
