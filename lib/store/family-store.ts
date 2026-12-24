'use client';

import { useSyncExternalStore } from 'react';
import { getRecordLinks } from '../client/documents';
import { getSession, type Identity, type SessionInfo } from '../client/identity';
import { getMarriages, saveMarriagesFor } from '../client/marriages';
import { getAllPeople, removePerson, replacePeople, savePeople } from '../client/people';
import { copyTreeView, createTreeView, deleteTreeView, getTreeViews, renameTreeView, resetTreeCardPositions, setTreeCardPositions, setTreeMembers, setTreeRootPerson } from '../client/trees';
import type { ImportRow } from '../excel-import';
import { marriagesOf } from '../marriages';
import { fullName } from '../person-format';
import type { Marriage, MarriageDraft, Person, RecordLink, TreeView } from '../types';

/**
 * Zentraler Zustand der Oberfläche. Komponenten lesen über `useFamily(selector)` und
 * ändern ausschließlich über die exportierten Aktionen, die nach jedem Schreibzugriff
 * gezielt nachladen. Kein React-Context nötig, keine zusätzliche Bibliothek.
 */

export type FamilyState = {
  people: Person[];
  marriages: Marriage[];
  trees: TreeView[];
  /** Urkundenverweise aller Personen – für die Links auf den Stammbaumkarten. */
  recordLinks: RecordLink[];
  activeTreeId: string;
  selectedId: string;
  loading: boolean;
  notice: string;
  /** Zähler, der der Stammbaum-Ansicht signalisiert, sich neu einzupassen. */
  treeRevision: number;
  /** Angemeldete Kennung und Rolle – steuert, was die Oberfläche überhaupt anbietet. */
  identity: Identity;
  /** Stand der Anmeldung. `null`, solange er noch geladen wird. */
  session: SessionInfo | null;
  /** Meldung, wenn das Laden gescheitert ist – die Seite zeigt sie mit „Erneut versuchen“. */
  loadError: string;
};

const DEFAULT_PERSON = 'ID1';
const DEFAULT_TREE = 'hauptstammbaum';

let state: FamilyState = {
  people: [], marriages: [], trees: [], recordLinks: [], activeTreeId: '', selectedId: '', loading: true, notice: '', treeRevision: 0,
  // Bis die Antwort da ist, gilt Betrachter: lieber kurz zu wenig anbieten als kurz zu viel.
  identity: { email: '', role: 'viewer' },
  session: null,
  loadError: '',
};

const listeners = new Set<() => void>();

function set(patch: Partial<FamilyState> | ((current: FamilyState) => Partial<FamilyState>)) {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useFamily<T>(selector: (current: FamilyState) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state), () => selector(state));
}

export const getFamilyState = () => state;

// ---------------------------------------------------------------- Laden

const sortPeople = (people: Person[]) => [...people].sort((a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName));

/**
 * Lädt Personen, Ehen und Ansichten gemeinsam und übernimmt sie in einem einzigen Schritt.
 * Der Stammbaum hängt an allen dreien – einzeln gesetzt, würde er dreimal neu berechnet.
 */
async function reloadData(preferred: { personId?: string; treeId?: string } = {}) {
  const [loadedPeople, marriages, trees] = await Promise.all([getAllPeople(), getMarriages(), getTreeViews()]);
  const people = sortPeople(loadedPeople);
  set((current) => ({
    people, marriages, trees,
    selectedId: preferred.personId && people.some((person) => person.id === preferred.personId)
      ? preferred.personId
      : people.some((person) => person.id === current.selectedId) ? current.selectedId : '',
    activeTreeId: preferred.treeId && trees.some((tree) => tree.id === preferred.treeId)
      ? preferred.treeId
      : trees.some((tree) => tree.id === current.activeTreeId) ? current.activeTreeId : trees[0]?.id ?? '',
  }));
}

/** Nach einem fehlgeschlagenen Schreibzugriff: den tatsächlichen Stand holen, ohne den Fehler zu überdecken. */
const reloadQuietly = (preferred?: { personId?: string; treeId?: string }) => reloadData(preferred).catch(() => undefined);

async function reloadTrees(preferredId?: string) {
  const trees = await getTreeViews();
  set((current) => ({
    trees,
    activeTreeId: preferredId && trees.some((tree) => tree.id === preferredId)
      ? preferredId
      : trees.some((tree) => tree.id === current.activeTreeId) ? current.activeTreeId : trees[0]?.id ?? '',
  }));
  return trees;
}

/** Lädt die Urkundenverweise neu – nach jeder Änderung an Urkunden aufrufen. */
export async function reloadRecordLinks() {
  try {
    set({ recordLinks: await getRecordLinks() });
  } catch { /* Verweise sind Komfort – ohne sie funktioniert der Baum trotzdem. */ }
}

export async function loadAll() {
  set({ loading: true });
  try {
    const session = await getSession();
    set({ session, identity: { email: session.email, role: session.role } });
    // Ohne Anmeldung gibt es nichts zu laden – die Seite zeigt dann die Anmeldung.
    if (!session.signedIn) return;
    await Promise.all([reloadData({ personId: DEFAULT_PERSON, treeId: DEFAULT_TREE }), reloadRecordLinks()]);
    set({ loadError: '' });
  } catch (error) {
    set({ loadError: error instanceof Error && error.message ? error.message : 'Die Datenbank ist nicht erreichbar.' });
  } finally {
    set({ loading: false });
  }
}

const bumpTree = () => set((current) => ({ treeRevision: current.treeRevision + 1 }));

// ---------------------------------------------------------------- Auswahl und Hinweise

let noticeTimer: ReturnType<typeof setTimeout> | undefined;

export function notify(message: string) {
  set({ notice: message });
  if (noticeTimer) clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => set({ notice: '' }), 4200);
}

/**
 * Führt eine Aktion aus und meldet ihr Scheitern als Hinweis, statt es zu verschlucken.
 * Für Aufrufe, die niemand abwartet – etwa aus dem Stammbaum oder einem Bestätigungsdialog.
 */
export async function attempt(action: () => Promise<unknown>): Promise<boolean> {
  try {
    await action();
    return true;
  } catch (error) {
    notify(error instanceof Error && error.message ? error.message : 'Die Änderung hat nicht geklappt.');
    return false;
  }
}

export const selectPerson = (id: string) => set({ selectedId: id });

export function setActiveTree(id: string) {
  set({ activeTreeId: id });
  bumpTree();
}

// ---------------------------------------------------------------- Personen

/** Speichert eine Person samt ihrer Ehen; neue Personen kommen in die aktive Ansicht. */
export async function savePersonWithMarriages(person: Person, drafts: MarriageDraft[], isNew: boolean) {
  try {
    await savePeople([person]);
    await saveMarriagesFor(person.id, drafts);
    const tree = state.trees.find((entry) => entry.id === state.activeTreeId);
    if (isNew && tree) await setTreeMembers(tree.id, [person.id], 'add');
  } catch (error) {
    // Bricht es mittendrin ab, ist ein Teil schon gespeichert – die Oberfläche zeigt dann den
    // wirklichen Stand statt des alten.
    await reloadQuietly({ personId: person.id, treeId: state.activeTreeId });
    throw error;
  }
  await reloadData({ personId: person.id, treeId: state.activeTreeId });
  bumpTree();
  notify(isNew ? 'Person wurde hinzugefügt.' : 'Person wurde aktualisiert.');
}

export async function deletePerson(id: string) {
  const person = state.people.find((entry) => entry.id === id);
  await removePerson(id);
  await reloadData({ treeId: state.activeTreeId });
  set({ selectedId: '' });
  bumpTree();
  notify(`${fullName(person)} wurde gelöscht.`);
}

// ---------------------------------------------------------------- Stammbaumansichten

export async function createTree(name: string) {
  const created = await createTreeView(name);
  await reloadTrees(created.id);
  bumpTree();
  return created;
}

export async function copyTree(sourceId: string, name: string) {
  const created = await copyTreeView(sourceId, name);
  await reloadTrees(created.id);
  bumpTree();
  notify(`Die Ansicht wurde als „${created.name}“ kopiert.`);
  return created;
}

/**
 * Merkt sich die von Hand festgelegte Reihenfolge einer Ebene. Es wird die ganze Reihe
 * geschrieben, nicht nur die gezogene Karte – nur so bleibt die Reihenfolge eindeutig.
 */
export async function saveRowOrder(treeId: string, entries: { personId: string; x: number; y: number }[]) {
  await setTreeCardPositions(treeId, entries);
  await reloadTrees(treeId);
}

/** Gibt eine Reihe (die Karten in `personIds`) oder mit `null` die ganze Ansicht an die automatische Anordnung zurück. */
export async function resetCardPositions(treeId: string, personIds: string[] | null) {
  if (personIds) await setTreeCardPositions(treeId, personIds.map((personId) => ({ personId })));
  else await resetTreeCardPositions(treeId);
  await reloadTrees(treeId);
  bumpTree();
  notify(personIds ? 'Die Reihe wird wieder automatisch angeordnet.' : 'Alle Karten werden wieder automatisch angeordnet.');
}

/** Hauptperson der Ansicht: Der Baum wird auf sie zentriert. `null` hebt sie auf. */
export async function setTreeRoot(treeId: string, personId: string | null) {
  await setTreeRootPerson(treeId, personId);
  await reloadTrees(treeId);
  bumpTree();
  notify(personId ? 'Die Hauptperson ist festgelegt – der Stammbaum ist auf sie zentriert.' : 'Die Hauptperson ist aufgehoben.');
}

export async function saveTreeMembers(treeId: string, personIds: string[]) {
  await setTreeMembers(treeId, personIds, 'replace');
  await reloadTrees(treeId);
  bumpTree();
  notify('Die Stammbaumansicht wurde gespeichert.');
}

export async function renameTree(treeId: string, name: string) {
  await renameTreeView(treeId, name);
  await reloadTrees(treeId);
  notify('Die Ansicht wurde umbenannt.');
}

export async function deleteTree(treeId: string) {
  await deleteTreeView(treeId);
  await reloadTrees();
  bumpTree();
  notify('Die Ansicht wurde gelöscht.');
}

// ---------------------------------------------------------------- Excel-Import

/**
 * Bekannte IDs behalten ihre Person (Aktualisierung statt Duplikat), Namen gelten nur als
 * Verweis, wenn sie eindeutig sind. Ehen werden je Person vollständig zusammengestellt, weil
 * der Server beim Speichern alle Ehen einer Person ersetzt.
 */
export async function runImport(rows: ImportRow[], replace: boolean) {
  const { people, marriages, activeTreeId, trees } = state;
  const timestamp = new Date().toISOString();
  const key = (value: string) => value.toLocaleLowerCase('de');
  const byId = new Map(people.map((person) => [person.id, person]));
  const refToId = new Map<string, string>();
  people.forEach((person) => refToId.set(key(person.id), person.id));

  const rowIds = new Map<string, string>();
  rows.forEach((row) => {
    const id = refToId.get(key(row.sourceKey)) ?? crypto.randomUUID();
    rowIds.set(row.sourceKey, id);
    refToId.set(key(row.sourceKey), id);
  });

  const nameCounts = new Map<string, number>();
  const bump = (name: string) => nameCounts.set(key(name), (nameCounts.get(key(name)) ?? 0) + 1);
  people.forEach((person) => bump(fullName(person)));
  rows.forEach((row) => bump(`${row.person.firstName} ${row.person.lastName}`));
  const setName = (name: string, id: string) => {
    if (nameCounts.get(key(name)) === 1 && !refToId.has(key(name))) refToId.set(key(name), id);
  };
  people.forEach((person) => setName(fullName(person), person.id));
  rows.forEach((row) => setName(`${row.person.firstName} ${row.person.lastName}`, rowIds.get(row.sourceKey)!));

  const imported = rows.map((row) => {
    const id = rowIds.get(row.sourceKey)!;
    return {
      ...row.person, id, createdAt: byId.get(id)?.createdAt ?? timestamp, updatedAt: timestamp,
      fatherId: row.fatherRef ? refToId.get(key(row.fatherRef)) : undefined,
      motherId: row.motherRef ? refToId.get(key(row.motherRef)) : undefined,
    } satisfies Person;
  });
  const importedIds = imported.map((person) => person.id);

  const drafts = new Map<string, MarriageDraft[]>();
  const listFor = (personId: string) => {
    if (!drafts.has(personId)) {
      drafts.set(personId, marriagesOf(marriages, personId).map((entry) => ({
        id: entry.id, partnerId: entry.partnerId, marriageDate: entry.marriageDate, marriageDateUncertain: entry.marriageDateUncertain,
        divorceDate: entry.divorceDate, place: entry.place, sourceUrl: entry.sourceUrl, notes: entry.notes,
      })));
    }
    return drafts.get(personId)!;
  };
  rows.forEach((row) => {
    const personId = rowIds.get(row.sourceKey)!;
    row.partnerRefs.forEach(({ ref, date, dateUncertain, divorceDate, place, sourceUrl }) => {
      const partnerId = refToId.get(key(ref));
      if (!partnerId || partnerId === personId) return;
      const marriageDate = date || undefined;
      const draft = { marriageDate, marriageDateUncertain: dateUncertain || undefined, divorceDate: divorceDate || undefined, place: place || undefined, sourceUrl: sourceUrl || undefined };
      [[personId, partnerId], [partnerId, personId]].forEach(([ownerId, otherId]) => {
        const list = listFor(ownerId);
        const index = list.findIndex((entry) => entry.partnerId === otherId && (entry.marriageDate ?? '') === (marriageDate ?? ''));
        if (index === -1) list.push({ partnerId: otherId, ...draft });
        else list[index] = { ...list[index], ...draft };
      });
    });
  });

  try {
    if (replace) {
      await replacePeople(imported);
      if (activeTreeId) await setTreeMembers(activeTreeId, importedIds, 'replace');
    } else {
      await savePeople(imported);
      const tree = trees.find((entry) => entry.id === activeTreeId);
      if (tree) await setTreeMembers(tree.id, importedIds, 'add');
    }
    for (const [personId, entries] of drafts) {
      if (replace && !importedIds.includes(personId)) continue;
      await saveMarriagesFor(personId, entries.filter((entry) => !replace || importedIds.includes(entry.partnerId)));
    }
  } catch (error) {
    // Ein abgebrochener Import hat den Bestand schon teilweise geändert – das muss sichtbar sein.
    await reloadQuietly({ personId: imported[0]?.id, treeId: activeTreeId });
    throw error;
  }
  await reloadData({ personId: imported[0]?.id, treeId: activeTreeId });
  bumpTree();
  notify(`${imported.length} ${imported.length === 1 ? 'Person wurde' : 'Personen wurden'} importiert.`);
}
