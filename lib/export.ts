import * as XLSX from 'xlsx';
import { formatDate } from './age';
import { TEMPLATE_COLUMNS } from './excel-import';
import { buildGedcom } from './gedcom';
import { marriagesOf } from './marriages';
import type { Marriage, Person } from './types';

// Browser-Downloads: Excel (Roundtrip-fähig) und GEDCOM.

const stamp = () => new Date().toISOString().slice(0, 10);

function downloadText(fileName: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

const BASE_COLUMNS = TEMPLATE_COLUMNS.filter((column) => !/^(PartnerID|Heiratsdatum|Scheidungsdatum|Trauungsort|Ehebuchlink)/.test(column));

/** Zeilen für den Excel-Export – auch als reine Funktion testbar. */
export function excelRows(people: Person[], marriages: Marriage[]): { header: string[]; rows: Record<string, string>[] } {
  const perPerson = new Map(people.map((person) => [person.id, marriagesOf(marriages, person.id)]));
  const slots = Math.max(1, ...[...perPerson.values()].map((list) => list.length));
  const marriageColumns = Array.from({ length: slots }, (_, index) => {
    const suffix = index === 0 ? '' : String(index + 1);
    return [`PartnerID${suffix}`, `Heiratsdatum${suffix}`, `Scheidungsdatum${suffix}`, `Trauungsort${suffix}`, `Ehebuchlink${suffix}`];
  }).flat();
  const rows = people.map((person) => {
    const row: Record<string, string> = {
      ID: person.id, Vorname: person.firstName, Nachname: person.lastName, Geburtsname: person.birthName ?? '', Namenszusatz: person.nameSuffix ?? '',
      Geschlecht: person.gender, Ehelich: person.legitimacy ?? '', Geburtsdatum: formatDate(person.birthDate, '', person.birthDateUncertain), Geburtsort: person.birthPlace ?? '', Wohnort: person.residence ?? '',
      Sterbedatum: formatDate(person.deathDate, '', person.deathDateUncertain), Sterbeort: person.deathPlace ?? '',
      Beruf: person.occupation ?? '', Notizen: person.notes ?? '',
      Quellen: person.sources ?? '',
      VaterID: person.fatherId ?? (person.fatherUnknown ? 'unbekannt' : ''),
      MutterID: person.motherId ?? (person.motherUnknown ? 'unbekannt' : ''),
    };
    perPerson.get(person.id)!.forEach((marriage, index) => {
      const suffix = index === 0 ? '' : String(index + 1);
      row[`PartnerID${suffix}`] = marriage.partnerId;
      row[`Heiratsdatum${suffix}`] = formatDate(marriage.marriageDate, '', marriage.marriageDateUncertain);
      row[`Scheidungsdatum${suffix}`] = formatDate(marriage.divorceDate, '');
      row[`Trauungsort${suffix}`] = marriage.place ?? '';
      row[`Ehebuchlink${suffix}`] = marriage.sourceUrl ?? '';
    });
    marriageColumns.forEach((column) => { row[column] ??= ''; });
    return row;
  });
  return { header: [...BASE_COLUMNS, ...marriageColumns], rows };
}

export function exportExcel(people: Person[], marriages: Marriage[]) {
  const { header, rows } = excelRows(people, marriages);
  const sheet = XLSX.utils.json_to_sheet(rows, { header });
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, 'Personen');
  XLSX.writeFile(workbook, `Familienchronik_${stamp()}.xlsx`);
}

export function exportGedcom(people: Person[], marriages: Marriage[]) {
  downloadText(`Familienchronik_${stamp()}.ged`, `﻿${buildGedcom(people, marriages)}`, 'text/plain;charset=utf-8');
}
