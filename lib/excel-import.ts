import * as XLSX from 'xlsx';
import { asText } from './text';
import { EMPTY_PERSON, type Gender, type Legitimacy, type PersonInput } from './types';

export type ImportMarriageRef = { ref: string; date?: string; dateUncertain?: boolean; divorceDate?: string; place?: string; sourceUrl?: string };

export type ImportRow = {
  sourceKey: string;
  person: PersonInput;
  fatherRef?: string;
  motherRef?: string;
  /** PartnerID/Heiratsdatum, PartnerID2/Heiratsdatum2, … – beliebig viele Ehen je Zeile. */
  partnerRefs: ImportMarriageRef[];
};

const MAX_MARRIAGE_COLUMNS = 9;

function normalHeader(value: string) {
  // NFD zerlegt Umlaute in Grundbuchstabe + Akzent; die Akzente (U+0300–U+036F) fallen weg.
  return value.toLowerCase().trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
}

/** Ein nachgestelltes „?" in der Zelle heißt: Das Datum ist ausdrücklich unsicher. */
export function excelDateUncertain(value: unknown): boolean {
  return /\?\s*$/.test(asText(value));
}

export function excelDate(value: unknown): string {
  if (!value) return '';
  if (value instanceof Date) {
    // Echte Datumszellen liefert die Bibliothek als Ortszeit um Mitternacht – je nach Zeitzone
    // und Sommerzeit auch eine Stunde davor oder danach. In Weltzeit umgerechnet (toISOString)
    // wäre das der Vortag. Zwölf Stunden Zugabe landen sicher mitten im gemeinten Tag.
    const day = new Date(value.getTime() + 12 * 60 * 60 * 1000);
    return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
  }
  if (typeof value === 'number') {
    // Eine nackte Zahl wie 1884 ist eine Jahreszahl, kein Excel-Tageszähler (der wäre 1905).
    if (Number.isInteger(value) && value >= 1000 && value <= 2100) return String(value);
    const parsed = XLSX.SSF.parse_date_code(value);
    return parsed ? `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}` : '';
  }
  // Ein angehängtes „?" ist das Kennzeichen für „unsicher" und gehört nicht zum Datum.
  const text = asText(value).replace(/\?\s*$/, '').trim();
  if (/^\d{4}$/.test(text)) return text;
  if (/^\d{4}-\d{2}$/.test(text)) return text;
  const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  const european = text.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (european) return `${european[3]}-${european[2].padStart(2, '0')}-${european[1].padStart(2, '0')}`;
  const monthYear = text.match(/^(\d{1,2})[./-](\d{4})$/);
  if (monthYear) return `${monthYear[2]}-${monthYear[1].padStart(2, '0')}`;
  return '';
}

/** Steht in der Elternspalte „unbekannt“, ist der Elternteil ausdrücklich als unbekannt vermerkt. */
export function unknownRef(value: string): boolean {
  return ['unbekannt', 'unknown', 'n.n.', 'nn'].includes(value.toLowerCase().trim());
}

/** „ehelich“/„ja“ → ehelich, „unehelich“/„nein“ → unehelich, sonst unbekannt. */
export function legitimacyValue(value: unknown): Legitimacy | undefined {
  const text = asText(value).toLowerCase().trim();
  if (['ehelich', 'ja', 'j', 'legitim', 'legitimate'].includes(text)) return 'ehelich';
  if (['unehelich', 'nein', 'n', 'illegitim', 'illegitimate'].includes(text)) return 'unehelich';
  return undefined;
}

export function genderValue(value: unknown): Gender {
  const text = asText(value).toLowerCase().trim();
  if (['w', 'weiblich', 'female', 'frau', 'f'].includes(text)) return 'weiblich';
  if (['m', 'männlich', 'mannlich', 'male', 'mann'].includes(text)) return 'männlich';
  if (['d', 'divers', 'nonbinary'].includes(text)) return 'divers';
  return 'unbekannt';
}

/** Liest das erste Tabellenblatt und wirft bei fehlenden Pflichtangaben eine verständliche Meldung. */
export function parseWorkbook(buffer: ArrayBuffer): ImportRow[] {
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '', raw: true });
  if (!raw.length) throw new Error('Das erste Tabellenblatt enthält keine Daten.');

  const rows = raw.map((source, index) => {
    const row = Object.fromEntries(Object.entries(source).map(([key, value]) => [normalHeader(key), value]));
    const read = (...keys: string[]) => keys.map((key) => row[key]).find((value) => value !== '' && value != null);
    const text = (...keys: string[]) => asText(read(...keys)).trim();
    const firstName = text('vorname', 'firstname', 'givenname');
    const lastName = text('nachname', 'lastname', 'surname', 'familienname');
    if (!firstName || !lastName) throw new Error(`Zeile ${index + 2}: Vorname oder Nachname fehlt.`);

    const partnerRefs: ImportMarriageRef[] = [];
    for (let slot = 1; slot <= MAX_MARRIAGE_COLUMNS; slot += 1) {
      const suffix = slot === 1 ? '' : String(slot);
      const ref = text(`partnerid${suffix}`, `partner${suffix}`, `ehepartnerid${suffix}`, `ehepartner${suffix}`);
      if (!ref) continue;
      partnerRefs.push({
        ref,
        // „Eheschließung“ verliert das ß bei der Normalisierung der Spaltenüberschrift.
        date: excelDate(read(`heiratsdatum${suffix}`, `ehedatum${suffix}`, `eheschlieung${suffix}`, `eheschliessung${suffix}`, `hochzeitsdatum${suffix}`, `marriagedate${suffix}`)),
        dateUncertain: excelDateUncertain(read(`heiratsdatum${suffix}`, `ehedatum${suffix}`, `eheschlieung${suffix}`, `eheschliessung${suffix}`, `hochzeitsdatum${suffix}`, `marriagedate${suffix}`)) || undefined,
        divorceDate: excelDate(read(`scheidungsdatum${suffix}`, `eheende${suffix}`, `divorcedate${suffix}`)),
        place: text(`trauungsort${suffix}`, `heiratsort${suffix}`, `marriageplace${suffix}`),
        sourceUrl: text(`ehebuchlink${suffix}`, `ehebuch${suffix}`, `trauungslink${suffix}`, `marriagelink${suffix}`),
      });
    }

    return {
      sourceKey: text('id', 'personid', 'personenid') || `${firstName} ${lastName}`,
      person: {
        ...EMPTY_PERSON, firstName, lastName,
        birthName: text('geburtsname', 'ledigname', 'maidenname', 'birthname'),
        birthDate: excelDate(read('geburtsdatum', 'birthdate', 'geboren')),
        birthDateUncertain: excelDateUncertain(read('geburtsdatum', 'birthdate', 'geboren')) || undefined,
        deathDate: excelDate(read('sterbedatum', 'deathdate', 'gestorben')),
        deathDateUncertain: excelDateUncertain(read('sterbedatum', 'deathdate', 'gestorben')) || undefined,
        deathPlace: text('sterbeort', 'deathplace'),
        gender: genderValue(read('geschlecht', 'gender')),
        birthPlace: text('geburtsort', 'birthplace', 'ort'),
        residence: text('wohnort', 'wohnsitz', 'residence'),
        occupation: text('beruf', 'occupation'),
        nameSuffix: text('namenszusatz', 'zusatz', 'suffix'),
        legitimacy: legitimacyValue(read('ehelich', 'ehelichkeit', 'legitim', 'legitimacy')),
        fatherUnknown: unknownRef(text('vaterid', 'fatherid', 'vater')) || undefined,
        motherUnknown: unknownRef(text('mutterid', 'motherid', 'mutter')) || undefined,
        notes: text('notizen', 'notes', 'bemerkung'),
        sources: text('quellen', 'quelle', 'sources'),
      },
      // „unbekannt“ in der Elternspalte ist kein Verweis, sondern der ausdrückliche Vermerk.
      fatherRef: unknownRef(text('vaterid', 'fatherid', 'vater')) ? '' : text('vaterid', 'fatherid', 'vater'),
      motherRef: unknownRef(text('mutterid', 'motherid', 'mutter')) ? '' : text('mutterid', 'motherid', 'mutter'),
      partnerRefs,
    } satisfies ImportRow;
  });

  const keys = rows.map((row) => row.sourceKey.toLocaleLowerCase('de'));
  if (new Set(keys).size !== keys.length) throw new Error('Die Spalte ID enthält doppelte Werte. Jede Person benötigt eine eindeutige ID.');
  return rows;
}

/** Spaltenreihenfolge der Vorlage – identisch zum Excel-Export, damit Dateien im Kreis laufen können. */
export const TEMPLATE_COLUMNS = [
  'ID', 'Vorname', 'Nachname', 'Geburtsname', 'Namenszusatz', 'Geschlecht', 'Ehelich',
  'Geburtsdatum', 'Geburtsort', 'Wohnort', 'Sterbedatum', 'Sterbeort',
  'Beruf', 'Notizen', 'Quellen', 'VaterID', 'MutterID',
  'PartnerID', 'Heiratsdatum', 'Scheidungsdatum', 'Trauungsort', 'Ehebuchlink',
  'PartnerID2', 'Heiratsdatum2', 'Scheidungsdatum2', 'Trauungsort2', 'Ehebuchlink2',
] as const;

export function downloadTemplate() {
  const example: Record<string, string> = Object.fromEntries(TEMPLATE_COLUMNS.map((column) => [column, '']));
  Object.assign(example, {
    ID: 'P001', Vorname: 'Anna', Nachname: 'Muster', Geburtsname: 'Berger', Geschlecht: 'weiblich',
    Geburtsdatum: '12.03.1988', Geburtsort: 'Salzburg', Beruf: 'Architektin',
    VaterID: 'P002', MutterID: 'P003', PartnerID: 'P004', Heiratsdatum: '09.06.2012', Trauungsort: 'Salzburg',
  });
  const sheet = XLSX.utils.json_to_sheet([example], { header: [...TEMPLATE_COLUMNS] });
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, 'Personen');
  XLSX.writeFile(workbook, 'Familienchronik_Importvorlage.xlsx');
}
