import { parseDate } from './age';
import type { Marriage, Person } from './types';

// GEDCOM 5.5.1 – das Austauschformat der Genealogie-Programme. Reine Funktion, läuft im Browser und auf dem Server.

const GEDCOM_MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export function gedcomDate(value?: string): string | undefined {
  const parsed = parseDate(value);
  if (!parsed) return value?.trim() || undefined;
  if (parsed.precision === 'year') return String(parsed.year);
  if (parsed.precision === 'month') return `${GEDCOM_MONTHS[parsed.month! - 1]} ${parsed.year}`;
  return `${parsed.day} ${GEDCOM_MONTHS[parsed.month! - 1]} ${parsed.year}`;
}

const LINE_LIMIT = 200;

/** Eine GEDCOM-Zeile; lange Werte werden mit CONC, Zeilenumbrüche mit CONT fortgesetzt. */
function line(level: number, tag: string, value?: string): string[] {
  if (value === undefined || value === '') return [`${level} ${tag}`];
  const parts = value.replace(/\r\n?/g, '\n').split('\n');
  const output: string[] = [];
  parts.forEach((part, partIndex) => {
    const chunks = part.match(new RegExp(`.{1,${LINE_LIMIT}}`, 'g')) ?? [''];
    chunks.forEach((chunk, chunkIndex) => {
      if (partIndex === 0 && chunkIndex === 0) output.push(`${level} ${tag} ${chunk}`);
      else output.push(`${level + 1} ${chunkIndex === 0 ? 'CONT' : 'CONC'} ${chunk}`);
    });
  });
  return output;
}

type Family = { id: string; husband?: string; wife?: string; marriage?: Marriage; children: string[] };

export function buildGedcom(people: Person[], marriages: Marriage[], now = new Date()): string {
  const byId = new Map(people.map((person) => [person.id, person]));
  const indiId = new Map(people.map((person, index) => [person.id, `@I${index + 1}@`]));
  const pairKey = (a?: string, b?: string) => [a ?? '', b ?? ''].sort().join('|');
  const spouseRoles = (aId: string, bId: string): { husband?: string; wife?: string } => {
    const a = byId.get(aId); const b = byId.get(bId);
    if (a?.gender === 'weiblich' && b?.gender !== 'weiblich') return { husband: bId, wife: aId };
    if (b?.gender === 'männlich' && a?.gender !== 'männlich') return { husband: bId, wife: aId };
    return { husband: aId, wife: bId };
  };

  const families: Family[] = [];
  const byPair = new Map<string, Family[]>();
  const register = (family: Family, key: string) => {
    families.push(family);
    byPair.set(key, [...(byPair.get(key) ?? []), family]);
  };
  marriages.forEach((marriage) => {
    if (!byId.has(marriage.personAId) || !byId.has(marriage.personBId)) return;
    register({ id: `@F${families.length + 1}@`, ...spouseRoles(marriage.personAId, marriage.personBId), marriage, children: [] }, pairKey(marriage.personAId, marriage.personBId));
  });
  people.forEach((child) => {
    const father = child.fatherId && byId.has(child.fatherId) ? child.fatherId : undefined;
    const mother = child.motherId && byId.has(child.motherId) ? child.motherId : undefined;
    if (!father && !mother) return;
    const key = pairKey(father, mother);
    let family = byPair.get(key)?.[0];
    if (!family) {
      family = { id: `@F${families.length + 1}@`, husband: father, wife: mother, children: [] };
      register(family, key);
    }
    family.children.push(child.id);
  });

  const output: string[] = [
    '0 HEAD', '1 SOUR Familienchronik', '2 NAME Familienchronik', '1 GEDC', '2 VERS 5.5.1', '2 FORM LINEAGE-LINKED',
    '1 CHAR UTF-8', `1 DATE ${now.getDate()} ${GEDCOM_MONTHS[now.getMonth()]} ${now.getFullYear()}`, '1 LANG German',
  ];

  people.forEach((person) => {
    output.push(`0 ${indiId.get(person.id)} INDI`);
    output.push(...line(1, 'NAME', `${person.firstName} /${person.lastName}/`));
    output.push(...line(2, 'GIVN', person.firstName));
    output.push(...line(2, 'SURN', person.lastName));
    if (person.nameSuffix) output.push(...line(2, 'NSFX', person.nameSuffix));
    if (person.birthName) {
      output.push('2 TYPE married');
      output.push(...line(1, 'NAME', `${person.firstName} /${person.birthName}/`));
      output.push('2 TYPE birth');
    }
    output.push(`1 SEX ${person.gender === 'weiblich' ? 'F' : person.gender === 'männlich' ? 'M' : 'U'}`);
    const event = (tag: string, date?: string, place?: string) => {
      if (!date && !place) return;
      output.push(`1 ${tag}`);
      const formatted = gedcomDate(date);
      if (formatted) output.push(...line(2, 'DATE', formatted));
      if (place) output.push(...line(2, 'PLAC', place));
    };
    event('BIRT', person.birthDate, person.birthPlace);
    if (person.legitimacy) {
      // GEDCOM kennt kein eigenes Feld – die Angabe wandert als Notiz zum Geburtsereignis.
      if (!person.birthDate && !person.birthPlace) output.push('1 BIRT');
      output.push(...line(2, 'NOTE', person.legitimacy));
    }
    event('DEAT', person.deathDate, person.deathPlace);
    event('RESI', undefined, person.residence);
    if (person.occupation) output.push(...line(1, 'OCCU', person.occupation));
    // GEDCOM kennt keinen Tag für „Elternteil ausdrücklich unbekannt“ – als Notiz festhalten.
    if (person.fatherUnknown) output.push(...line(1, 'NOTE', 'Vater unbekannt'));
    if (person.motherUnknown) output.push(...line(1, 'NOTE', 'Mutter unbekannt'));
    if (person.notes) output.push(...line(1, 'NOTE', person.notes));
    if (person.sources) output.push(...line(1, 'SOUR', person.sources));
    families.filter((family) => family.husband === person.id || family.wife === person.id).forEach((family) => output.push(`1 FAMS ${family.id}`));
    families.filter((family) => family.children.includes(person.id)).forEach((family) => output.push(`1 FAMC ${family.id}`));
  });

  families.forEach((family) => {
    output.push(`0 ${family.id} FAM`);
    if (family.husband) output.push(`1 HUSB ${indiId.get(family.husband)}`);
    if (family.wife) output.push(`1 WIFE ${indiId.get(family.wife)}`);
    family.children.forEach((childId) => output.push(`1 CHIL ${indiId.get(childId)}`));
    if (family.marriage) {
      output.push('1 MARR');
      const date = gedcomDate(family.marriage.marriageDate);
      if (date) output.push(...line(2, 'DATE', date));
      if (family.marriage.place) output.push(...line(2, 'PLAC', family.marriage.place));
      if (family.marriage.divorceDate) {
        output.push('1 DIV');
        const divorce = gedcomDate(family.marriage.divorceDate);
        if (divorce) output.push(...line(2, 'DATE', divorce));
      }
      if (family.marriage.notes) output.push(...line(1, 'NOTE', family.marriage.notes));
    }
  });

  output.push('0 TRLR');
  return `${output.join('\r\n')}\r\n`;
}
