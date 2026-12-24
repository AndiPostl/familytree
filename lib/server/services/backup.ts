import type { Marriage, Person, TreeView } from '../../types';
import { APP_VERSION_LABEL } from '../../version';
import { createZip, readText, readZip, textEntry, type ZipEntry } from '../../zip';
import { HttpError } from '../errors';
import { SCHEMA_VERSION } from '../migrations';
import { listMarriages, marriageStatement } from './marriages';
import { listPeople, personStatement } from './people';
import { listTrees, treeStatements } from './trees';

/**
 * Komplettsicherung als ZIP: `manifest.json`, `data.json` (Personen, Ehen, Ansichten,
 * Urkunden) und `files/…` (alle Seitenbilder/PDFs). Die Wiederherstellung ersetzt den
 * gesamten Bestand – gedacht für Umzug und Cloud-Deployment.
 */

type DocumentRow = { id: string; person_id: string; document_type: string; title: string; source_url?: string | null; created_at: string; updated_at: string };
type FileRow = { id: string; document_id: string; position: number; file_name: string; content_type: string; object_key: string; created_at: string };

type BackupData = {
  people: Person[];
  marriages: Marriage[];
  trees: TreeView[];
  documents: DocumentRow[];
  files: FileRow[];
};

type Manifest = { app: string; version: string; schemaVersion: number; exportedAt: string; counts: Record<string, number> };

export const backupFileName = (now = new Date()) => {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `Familienchronik_${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}.zip`;
};

export async function createBackup(db: D1Database, bucket: R2Bucket): Promise<Uint8Array> {
  const [people, marriages, trees] = await Promise.all([listPeople(db), listMarriages(db), listTrees(db)]);
  const documents = (await db.prepare('SELECT id, person_id, document_type, title, source_url, created_at, updated_at FROM documents ORDER BY created_at').all<DocumentRow>()).results;
  const files = (await db.prepare('SELECT id, document_id, position, file_name, content_type, object_key, created_at FROM document_files ORDER BY document_id, position').all<FileRow>()).results;

  const entries: ZipEntry[] = [];
  for (const file of files) {
    const object = await bucket.get(file.object_key);
    if (!object) continue;
    entries.push({ name: `files/${file.object_key}`, data: new Uint8Array(await object.arrayBuffer()), modified: new Date(file.created_at) });
  }
  const manifest: Manifest = {
    app: 'familienchronik', version: APP_VERSION_LABEL, schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(),
    counts: { people: people.length, marriages: marriages.length, trees: trees.length, documents: documents.length, files: entries.length },
  };
  const data: BackupData = { people, marriages, trees, documents, files };
  return createZip([
    textEntry('manifest.json', JSON.stringify(manifest, null, 2)),
    textEntry('data.json', JSON.stringify(data, null, 2)),
    ...entries,
  ]);
}

function parseBackup(files: Map<string, Uint8Array>): { manifest: Manifest; data: BackupData } {
  const manifestRaw = files.get('manifest.json');
  const dataRaw = files.get('data.json');
  if (!manifestRaw || !dataRaw) throw new HttpError(400, 'Das ZIP enthält keine Familienchronik-Sicherung (manifest.json/data.json fehlen).');
  let manifest: Manifest;
  let data: BackupData;
  try {
    manifest = JSON.parse(readText(manifestRaw)) as Manifest;
    data = JSON.parse(readText(dataRaw)) as BackupData;
  } catch {
    throw new HttpError(400, 'Die Sicherung ist beschädigt (ungültiges JSON).');
  }
  if (manifest.app !== 'familienchronik') throw new HttpError(400, 'Das ist keine Familienchronik-Sicherung.');
  if (manifest.schemaVersion > SCHEMA_VERSION) throw new HttpError(400, `Die Sicherung stammt aus einer neueren Version (Schema ${manifest.schemaVersion}, hier ${SCHEMA_VERSION}).`);
  if (!Array.isArray(data.people) || !Array.isArray(data.marriages) || !Array.isArray(data.trees)) throw new HttpError(400, 'Die Sicherung ist unvollständig.');
  return { manifest, data: { ...data, documents: data.documents ?? [], files: data.files ?? [] } };
}

/** Ersetzt den gesamten Bestand durch die Sicherung. */
export async function restoreBackup(db: D1Database, bucket: R2Bucket, zip: Uint8Array): Promise<Manifest> {
  const files = await readZip(zip);
  const { manifest, data } = parseBackup(files);
  const timestamp = new Date().toISOString();

  // Reihenfolge ist Absicht: erst neue Dateien ablegen, dann die Datenbank umstellen,
  // zuletzt verwaiste alte Dateien löschen – schlägt etwas fehl, bleibt der alte Stand nutzbar.
  const existing = await db.prepare('SELECT object_key FROM document_files').all<{ object_key: string }>();
  // Verweise auf Personen, die in der Sicherung fehlen, würden am Fremdschlüssel scheitern und
  // die ganze Wiederherstellung abbrechen – solche Reste fallen weg.
  const known = new Set(data.people.map((person) => person.id));
  const documentIds = new Set(data.documents.filter((row) => known.has(row.person_id)).map((row) => row.id));
  const storedFiles = data.files.filter((file) => documentIds.has(file.document_id) && files.has(`files/${file.object_key}`));
  for (const file of storedFiles) {
    await bucket.put(file.object_key, files.get(`files/${file.object_key}`)! as unknown as ArrayBuffer, { httpMetadata: { contentType: file.content_type } });
  }

  const statements: D1PreparedStatement[] = [
    db.prepare('DELETE FROM document_files'),
    db.prepare('DELETE FROM documents'),
    db.prepare('DELETE FROM tree_members'),
    db.prepare('DELETE FROM tree_views'),
    db.prepare('DELETE FROM marriages'),
    db.prepare('DELETE FROM people'),
    ...data.people.map((person) => personStatement(db, person)),
    ...data.marriages.filter((marriage) => known.has(marriage.personAId) && known.has(marriage.personBId))
      .map((marriage) => marriageStatement(db, marriage, timestamp)),
    ...data.trees.flatMap((tree) => treeStatements(db, tree, timestamp, known)),
    ...data.documents.filter((row) => documentIds.has(row.id)).map((row) => db.prepare('INSERT INTO documents (id, person_id, document_type, title, source_url, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(row.id, row.person_id, row.document_type, row.title, row.source_url ?? null, row.created_at, row.updated_at)),
    ...storedFiles.map((row) => db.prepare('INSERT INTO document_files (id, document_id, position, file_name, content_type, object_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(row.id, row.document_id, row.position, row.file_name, row.content_type, row.object_key, row.created_at)),
    db.prepare("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('people_seeded', '1')"),
  ];
  await db.batch(statements);

  const kept = new Set(storedFiles.map((file) => file.object_key));
  for (const row of existing.results) if (!kept.has(row.object_key)) await bucket.delete(row.object_key);
  return manifest;
}
