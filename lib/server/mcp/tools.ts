import { isValidDateInput } from '../../age';
import { buildGedcom } from '../../gedcom';
import { DOCUMENT_LABELS, GENDERS, type Person } from '../../types';
import type { Bindings } from '../db';
import { HttpError } from '../errors';
import { listDocuments } from '../services/documents';
import { addMarriage, deleteMarriage, listMarriages } from '../services/marriages';
import { deletePerson, listPeople, personFromInput, requirePerson, upsertPeople } from '../services/people';
import { lineage, relativesOf, searchPeople, statistics, summary } from '../services/relatives';
import { DEFAULT_TREE_ID, addTreeMembers, createTree, listTrees, setTreeMembers } from '../services/trees';
import { seedWhenEmpty } from '../seed';

export type Tool = {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean; idempotentHint?: boolean };
  /** Werkzeuge, die Daten ändern – für Betrachter gesperrt. */
  writes?: true;
  run: (b: Bindings, args: Record<string, unknown>) => Promise<unknown>;
};

const DATE_HINT = 'Datum als TT.MM.JJJJ, MM.JJJJ oder JJJJ (auch JJJJ-MM-TT wird angenommen)';

const personFields = {
  firstName: { type: 'string', description: 'Vorname' },
  lastName: { type: 'string', description: 'Nachname (Familienname zum Zeitpunkt der Erfassung)' },
  birthName: { type: 'string', description: 'Geburtsname, falls abweichend' },
  gender: { type: 'string', enum: GENDERS },
  birthDate: { type: 'string', description: `Geburtsdatum, ${DATE_HINT}` },
  birthPlace: { type: 'string' },
  residence: { type: 'string', description: 'Wohnort' },
  deathDate: { type: 'string', description: `Sterbedatum, ${DATE_HINT}` },
  deathPlace: { type: 'string' },
  occupation: { type: 'string', description: 'Beruf' },
  nameSuffix: { type: 'string', description: 'Namenszusatz wie „sen.“ oder „vulgo …“ (nicht im Stammbaum sichtbar)' },
  legitimacy: { type: 'string', enum: ['ehelich', 'unehelich', ''], description: 'Ehelich oder unehelich geboren; leer = unbekannt' },
  notes: { type: 'string' },
  sources: { type: 'string', description: 'Quellenangaben, z. B. Pfarrmatriken' },
  fatherId: { type: 'string', description: 'ID des Vaters' },
  motherId: { type: 'string', description: 'ID der Mutter' },
  fatherUnknown: { type: 'boolean', description: 'Vater ausdrücklich als unbekannt vermerkt (statt nur nicht erfasst)' },
  motherUnknown: { type: 'boolean', description: 'Mutter ausdrücklich als unbekannt vermerkt' },
} as const;

function str(args: Record<string, unknown>, key: string, required = false): string | undefined {
  const value = args[key];
  if (value === undefined || value === null || value === '') {
    if (required) throw new HttpError(400, `Parameter „${key}“ fehlt.`);
    return undefined;
  }
  if (typeof value !== 'string') throw new HttpError(400, `Parameter „${key}“ muss Text sein.`);
  return value;
}

function checkDates(args: Record<string, unknown>, keys: string[]) {
  keys.forEach((key) => {
    const value = args[key];
    if (typeof value === 'string' && !isValidDateInput(value)) throw new HttpError(400, `„${key}“: ${DATE_HINT}.`);
  });
}

async function loadAll(b: Bindings) {
  await seedWhenEmpty(b.db);
  const [people, marriages] = await Promise.all([listPeople(b.db), listMarriages(b.db)]);
  return { people, marriages };
}

function personDetail(people: Person[], marriages: Awaited<ReturnType<typeof listMarriages>>, person: Person) {
  return { ...summary(person), ...person, relatives: relativesOf(people, marriages, person) };
}

export const TOOLS: Tool[] = [
  {
    name: 'search_people', title: 'Personen suchen',
    description: 'Sucht Personen nach Name, Geburtsname, Ort oder Beruf. Ohne Suchbegriff werden alle Personen geliefert.',
    inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'Suchbegriff (optional)' }, limit: { type: 'integer', minimum: 1, maximum: 500, default: 50 } }, additionalProperties: false },
    annotations: { readOnlyHint: true },
    run: async (b, args) => {
      const { people } = await loadAll(b);
      return { total: people.length, results: searchPeople(people, str(args, 'query') ?? '', typeof args.limit === 'number' ? args.limit : 50) };
    },
  },
  {
    name: 'get_person', title: 'Person mit Angehörigen lesen',
    description: 'Liefert alle gespeicherten Angaben einer Person samt Eltern, Kindern, Geschwistern, Ehen und Urkundenliste.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'], additionalProperties: false },
    annotations: { readOnlyHint: true },
    run: async (b, args) => {
      const { people, marriages } = await loadAll(b);
      const person = await requirePerson(b.db, str(args, 'id', true)!);
      const documents = await listDocuments(b.db, person.id);
      return { ...personDetail(people, marriages, person), documents: documents.map((document) => ({ id: document.id, type: DOCUMENT_LABELS[document.documentType], title: document.title, pages: document.files.length, sourceUrl: document.sourceUrl })) };
    },
  },
  {
    writes: true,
    name: 'create_person', title: 'Person anlegen',
    description: 'Legt eine neue Person an. Vorname und Nachname sind Pflicht. Die Person erscheint automatisch in der Hauptansicht des Stammbaums.',
    inputSchema: { type: 'object', properties: { ...personFields, id: { type: 'string', description: 'Eigene ID (optional, sonst automatisch)' } }, required: ['firstName', 'lastName'], additionalProperties: false },
    run: async (b, args) => {
      checkDates(args, ['birthDate', 'deathDate']);
      const person = personFromInput(args);
      for (const key of ['fatherId', 'motherId'] as const) if (person[key]) await requirePerson(b.db, person[key]!);
      await upsertPeople(b.db, [person]);
      const trees = await listTrees(b.db);
      const target = trees.find((tree) => tree.id === DEFAULT_TREE_ID) ?? trees[0];
      if (target) await addTreeMembers(b.db, target.id, [person.id]);
      return { created: summary(person), id: person.id };
    },
  },
  {
    writes: true,
    name: 'update_person', title: 'Person ändern',
    description: 'Ändert einzelne Felder einer Person. Nur übergebene Felder werden gesetzt; ein leerer Text löscht ein Feld.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' }, ...personFields }, required: ['id'], additionalProperties: false },
    annotations: { idempotentHint: true },
    run: async (b, args) => {
      checkDates(args, ['birthDate', 'deathDate']);
      const existing = await requirePerson(b.db, str(args, 'id', true)!);
      const { id: _id, ...fields } = args;
      const person = personFromInput(fields, existing);
      for (const key of ['fatherId', 'motherId'] as const) if (person[key]) await requirePerson(b.db, person[key]!);
      await upsertPeople(b.db, [person]);
      return { updated: summary(person) };
    },
  },
  {
    writes: true,
    name: 'delete_person', title: 'Person löschen',
    description: 'Löscht eine Person dauerhaft samt Ehen und Urkunden. Verweise bei Angehörigen werden gelöst. Erfordert confirm=true.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' }, confirm: { type: 'boolean' } }, required: ['id', 'confirm'], additionalProperties: false },
    annotations: { destructiveHint: true },
    run: async (b, args) => {
      if (args.confirm !== true) throw new HttpError(400, 'Löschen erfordert confirm=true.');
      const person = await requirePerson(b.db, str(args, 'id', true)!);
      await deletePerson(b.db, person.id, b.files);
      return { deleted: summary(person) };
    },
  },
  {
    writes: true,
    name: 'add_marriage', title: 'Ehe eintragen',
    description: 'Verbindet zwei Personen durch eine Ehe. Eine Person kann mehrere Ehen haben.',
    inputSchema: { type: 'object', properties: { personId: { type: 'string' }, partnerId: { type: 'string' }, marriageDate: { type: 'string', description: DATE_HINT }, divorceDate: { type: 'string', description: `Ende der Ehe, ${DATE_HINT}` }, place: { type: 'string', description: 'Ort der Trauung' }, sourceUrl: { type: 'string', description: 'Link ins Ehebuch, z. B. die Trauungsmatrik bei Matricula' }, notes: { type: 'string' } }, required: ['personId', 'partnerId'], additionalProperties: false },
    run: async (b, args) => {
      checkDates(args, ['marriageDate', 'divorceDate']);
      await requirePerson(b.db, str(args, 'personId', true)!);
      await requirePerson(b.db, str(args, 'partnerId', true)!);
      const marriage = await addMarriage(b.db, str(args, 'personId', true)!, { partnerId: str(args, 'partnerId', true)!, marriageDate: str(args, 'marriageDate'), divorceDate: str(args, 'divorceDate'), place: str(args, 'place'), sourceUrl: str(args, 'sourceUrl'), notes: str(args, 'notes') });
      return { marriage };
    },
  },
  {
    writes: true,
    name: 'remove_marriage', title: 'Ehe entfernen',
    description: 'Entfernt eine Ehe anhand ihrer ID (siehe get_person → relatives.spouses.marriageId).',
    inputSchema: { type: 'object', properties: { marriageId: { type: 'string' } }, required: ['marriageId'], additionalProperties: false },
    annotations: { destructiveHint: true },
    run: async (b, args) => { await deleteMarriage(b.db, str(args, 'marriageId', true)!); return { ok: true }; },
  },
  {
    name: 'get_lineage', title: 'Vorfahren oder Nachkommen',
    description: 'Listet Vorfahren oder Nachkommen einer Person über mehrere Generationen.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' }, direction: { type: 'string', enum: ['ancestors', 'descendants'] }, generations: { type: 'integer', minimum: 1, maximum: 20, default: 10 } }, required: ['id', 'direction'], additionalProperties: false },
    annotations: { readOnlyHint: true },
    run: async (b, args) => {
      const { people } = await loadAll(b);
      const person = await requirePerson(b.db, str(args, 'id', true)!);
      const direction = str(args, 'direction', true) as 'ancestors' | 'descendants';
      if (!['ancestors', 'descendants'].includes(direction)) throw new HttpError(400, 'direction muss ancestors oder descendants sein.');
      return { person: summary(person), direction, entries: lineage(people, person, direction, typeof args.generations === 'number' ? args.generations : 10) };
    },
  },
  {
    name: 'list_tree_views', title: 'Stammbaumansichten auflisten',
    description: 'Liefert alle Stammbaumansichten mit ihren Mitgliedern.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
    run: async (b) => {
      const { people } = await loadAll(b);
      const byId = new Map(people.map((person) => [person.id, person]));
      const trees = await listTrees(b.db);
      return { views: trees.map((tree) => ({ id: tree.id, name: tree.name, members: tree.personIds.map((id) => byId.get(id)).filter((p): p is Person => Boolean(p)).map(summary) })) };
    },
  },
  {
    writes: true,
    name: 'create_tree_view', title: 'Stammbaumansicht anlegen',
    description: 'Legt eine neue, leere Stammbaumansicht an.',
    inputSchema: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'], additionalProperties: false },
    run: async (b, args) => ({ view: await createTree(b.db, str(args, 'name', true)!) }),
  },
  {
    writes: true,
    name: 'set_tree_members', title: 'Mitglieder einer Ansicht setzen',
    description: 'Setzt (mode=replace) oder ergänzt (mode=add) die Personen einer Stammbaumansicht.',
    inputSchema: { type: 'object', properties: { treeId: { type: 'string' }, personIds: { type: 'array', items: { type: 'string' } }, mode: { type: 'string', enum: ['replace', 'add'], default: 'add' } }, required: ['treeId', 'personIds'], additionalProperties: false },
    run: async (b, args) => {
      const ids = Array.isArray(args.personIds) && args.personIds.every((id) => typeof id === 'string') ? args.personIds as string[] : null;
      if (!ids) throw new HttpError(400, 'personIds muss eine Liste von IDs sein.');
      const treeId = str(args, 'treeId', true)!;
      if (!(await listTrees(b.db)).some((tree) => tree.id === treeId)) throw new HttpError(404, `Ansicht „${treeId}“ nicht gefunden.`);
      if (args.mode === 'replace') await setTreeMembers(b.db, treeId, ids); else await addTreeMembers(b.db, treeId, ids);
      return { ok: true };
    },
  },
  {
    name: 'export_gedcom', title: 'GEDCOM exportieren',
    description: 'Liefert den gesamten Datenbestand als GEDCOM 5.5.1-Text.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
    run: async (b) => { const { people, marriages } = await loadAll(b); return buildGedcom(people, marriages); },
  },
  {
    name: 'get_statistics', title: 'Statistik',
    description: 'Kennzahlen: Anzahl Personen und Ehen, Lebende/Verstorbene, durchschnittliches Sterbealter, häufigste Geburtsorte.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
    run: async (b) => { const { people, marriages } = await loadAll(b); return statistics(people, marriages); },
  },
];

export function findTool(name: string): Tool {
  const tool = TOOLS.find((entry) => entry.name === name);
  if (!tool) throw new HttpError(404, `Unbekanntes Tool „${name}“.`);
  return tool;
}
