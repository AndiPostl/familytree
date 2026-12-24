import type { TreeView } from '../../types';
import { HttpError } from '../errors';

type TreeRow = { id: string; name: string; root_person_id: string | null; created_at: string; updated_at: string; person_id: string | null; pos_x: number | null; pos_y: number | null };

export const DEFAULT_TREE_ID = 'hauptstammbaum';

async function seedDefaultTree(db: D1Database) {
  const count = await db.prepare('SELECT COUNT(*) AS total FROM tree_views').first<{ total: number }>();
  if (Number(count?.total ?? 0) > 0) return;
  const timestamp = new Date().toISOString();
  const people = await db.prepare('SELECT id FROM people').all<{ id: string }>();
  await db.batch([
    db.prepare('INSERT INTO tree_views (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)').bind(DEFAULT_TREE_ID, 'Hauptstammbaum', timestamp, timestamp),
    ...people.results.map((person) => db.prepare('INSERT INTO tree_members (tree_id, person_id) VALUES (?, ?)').bind(DEFAULT_TREE_ID, person.id)),
  ]);
}

export async function listTrees(db: D1Database): Promise<TreeView[]> {
  await seedDefaultTree(db);
  const result = await db.prepare(`
    SELECT t.id, t.name, t.root_person_id, t.created_at, t.updated_at, m.person_id, m.pos_x, m.pos_y
    FROM tree_views t LEFT JOIN tree_members m ON m.tree_id = t.id
    ORDER BY t.created_at, t.name COLLATE NOCASE`).all<TreeRow>();
  const views = new Map<string, TreeView>();
  result.results.forEach((row) => {
    const view = views.get(row.id) ?? { id: row.id, name: row.name, personIds: [], positions: {}, rootPersonId: row.root_person_id ?? undefined, createdAt: row.created_at, updatedAt: row.updated_at };
    if (row.person_id) {
      view.personIds.push(row.person_id);
      if (row.pos_x !== null && row.pos_y !== null) view.positions[row.person_id] = { x: row.pos_x, y: row.pos_y };
    }
    views.set(row.id, view);
  });
  return [...views.values()];
}

/**
 * Schreibt eine vollständige Ansicht zurück – samt Hauptperson und von Hand gesetzten
 * Kartenpositionen. `known` sind die vorhandenen Personen; Mitglieder ohne Person fallen weg,
 * sonst scheitert das Schreiben am Fremdschlüssel.
 */
export function treeStatements(db: D1Database, tree: TreeView, timestamp: string, known: Set<string>) {
  const root = tree.rootPersonId && known.has(tree.rootPersonId) ? tree.rootPersonId : null;
  return [
    db.prepare('INSERT INTO tree_views (id, name, root_person_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
      .bind(tree.id, tree.name, root, tree.createdAt ?? timestamp, tree.updatedAt ?? timestamp),
    ...[...new Set(tree.personIds ?? [])].filter((personId) => known.has(personId)).map((personId) => {
      const position = tree.positions?.[personId];
      const placed = position && Number.isFinite(position.x) && Number.isFinite(position.y);
      return db.prepare('INSERT OR IGNORE INTO tree_members (tree_id, person_id, pos_x, pos_y) VALUES (?, ?, ?, ?)')
        .bind(tree.id, personId, placed ? position.x : null, placed ? position.y : null);
    }),
  ];
}

export async function createTree(db: D1Database, name: string): Promise<TreeView> {
  const trimmed = name.trim();
  if (!trimmed) throw new HttpError(400, 'Bitte einen Namen eingeben.');
  const id = crypto.randomUUID();
  const timestamp = new Date().toISOString();
  await db.prepare('INSERT INTO tree_views (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)').bind(id, trimmed, timestamp, timestamp).run();
  return { id, name: trimmed, personIds: [], positions: {}, createdAt: timestamp, updatedAt: timestamp };
}

/** Kopiert eine Ansicht samt Mitgliedern, Reihenfolgen und Hauptperson unter neuem Namen. */
export async function copyTree(db: D1Database, sourceId: string, name: string): Promise<TreeView> {
  const trimmed = name.trim();
  if (!trimmed) throw new HttpError(400, 'Bitte einen Namen für die Kopie eingeben.');
  const source = (await listTrees(db)).find((tree) => tree.id === sourceId);
  if (!source) throw new HttpError(404, `Stammbaumansicht „${sourceId}“ nicht gefunden.`);
  const id = crypto.randomUUID();
  const timestamp = new Date().toISOString();
  await db.batch([
    db.prepare('INSERT INTO tree_views (id, name, root_person_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').bind(id, trimmed, source.rootPersonId ?? null, timestamp, timestamp),
    ...source.personIds.map((personId) => {
      const position = source.positions[personId];
      return db.prepare('INSERT INTO tree_members (tree_id, person_id, pos_x, pos_y) VALUES (?, ?, ?, ?)').bind(id, personId, position?.x ?? null, position?.y ?? null);
    }),
  ]);
  return { ...source, id, name: trimmed, createdAt: timestamp, updatedAt: timestamp };
}

export async function setTreeMembers(db: D1Database, treeId: string, personIds: string[]) {
  const timestamp = new Date().toISOString();
  const unique = [...new Set(personIds)];
  // Nur die tatsächlich entfallenden Zeilen löschen – ein vollständiges Neuschreiben würde die
  // von Hand gesetzten Positionen der bleibenden Mitglieder mitnehmen.
  const existing = await db.prepare('SELECT person_id FROM tree_members WHERE tree_id = ?').bind(treeId).all<{ person_id: string }>();
  const keep = new Set(unique);
  const removed = existing.results.map((row) => row.person_id).filter((id) => !keep.has(id));
  await db.batch([
    ...removed.map((personId) => db.prepare('DELETE FROM tree_members WHERE tree_id = ? AND person_id = ?').bind(treeId, personId)),
    ...unique.map((personId) => db.prepare('INSERT OR IGNORE INTO tree_members (tree_id, person_id) VALUES (?, ?)').bind(treeId, personId)),
    // Wer nicht mehr zur Ansicht gehört, kann nicht ihre Hauptperson bleiben.
    db.prepare('UPDATE tree_views SET root_person_id = NULL WHERE id = ? AND root_person_id IS NOT NULL AND root_person_id NOT IN (SELECT person_id FROM tree_members WHERE tree_id = ?)').bind(treeId, treeId),
    db.prepare('UPDATE tree_views SET updated_at = ? WHERE id = ?').bind(timestamp, treeId),
  ]);
}

/** Legt die Hauptperson fest oder hebt sie mit `null` auf. Sie muss Mitglied der Ansicht sein. */
export async function setTreeRoot(db: D1Database, treeId: string, personId: string | null) {
  if (personId) {
    const member = await db.prepare('SELECT 1 AS ok FROM tree_members WHERE tree_id = ? AND person_id = ?').bind(treeId, personId).first<{ ok: number }>();
    if (!member) throw new HttpError(400, 'Die Hauptperson muss zur Ansicht gehören.');
  }
  const result = await db.prepare('UPDATE tree_views SET root_person_id = ?, updated_at = ? WHERE id = ?').bind(personId, new Date().toISOString(), treeId).run();
  if (!result.meta.changes) throw new HttpError(404, `Stammbaumansicht „${treeId}“ nicht gefunden.`);
}

export type CardPosition = { personId: string; x: number; y: number };

/**
 * Legt die Position einzelner Karten fest. Ein Eintrag ohne Koordinaten (oder `reset`) gibt die
 * Person wieder an die automatische Anordnung zurück.
 */
export async function setTreePositions(db: D1Database, treeId: string, positions: CardPosition[], resetAll = false) {
  const timestamp = new Date().toISOString();
  const statements = resetAll
    ? [db.prepare('UPDATE tree_members SET pos_x = NULL, pos_y = NULL WHERE tree_id = ?').bind(treeId)]
    : positions.map((entry) => Number.isFinite(entry.x) && Number.isFinite(entry.y)
      ? db.prepare('UPDATE tree_members SET pos_x = ?, pos_y = ? WHERE tree_id = ? AND person_id = ?').bind(entry.x, entry.y, treeId, entry.personId)
      : db.prepare('UPDATE tree_members SET pos_x = NULL, pos_y = NULL WHERE tree_id = ? AND person_id = ?').bind(treeId, entry.personId));
  if (!statements.length) return;
  await db.batch([...statements, db.prepare('UPDATE tree_views SET updated_at = ? WHERE id = ?').bind(timestamp, treeId)]);
}

/** Fügt Personen einer Ansicht hinzu, ohne bestehende Mitglieder zu entfernen. */
export async function addTreeMembers(db: D1Database, treeId: string, personIds: string[]) {
  const timestamp = new Date().toISOString();
  await db.batch([
    ...[...new Set(personIds)].map((personId) => db.prepare('INSERT OR IGNORE INTO tree_members (tree_id, person_id) VALUES (?, ?)').bind(treeId, personId)),
    db.prepare('UPDATE tree_views SET updated_at = ? WHERE id = ?').bind(timestamp, treeId),
  ]);
}

export async function renameTree(db: D1Database, treeId: string, name: string) {
  const trimmed = name.trim();
  if (!trimmed) throw new HttpError(400, 'Bitte einen Namen eingeben.');
  await db.prepare('UPDATE tree_views SET name = ?, updated_at = ? WHERE id = ?').bind(trimmed, new Date().toISOString(), treeId).run();
}

export async function deleteTree(db: D1Database, treeId: string) {
  const count = await db.prepare('SELECT COUNT(*) AS total FROM tree_views').first<{ total: number }>();
  if (Number(count?.total ?? 0) <= 1) throw new HttpError(400, 'Die letzte Stammbaumansicht kann nicht gelöscht werden.');
  await db.batch([
    db.prepare('DELETE FROM tree_members WHERE tree_id = ?').bind(treeId),
    db.prepare('DELETE FROM tree_views WHERE id = ?').bind(treeId),
  ]);
}
