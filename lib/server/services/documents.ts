import { DOCUMENT_TYPES, type DocumentFile, type DocumentType, type PersonDocument, type RecordLink } from '../../types';
import { HttpError } from '../errors';
import { validSourceUrl } from '../validate';

export { validSourceUrl };

type DocumentRow = { id: string; person_id: string; document_type: DocumentType; title: string; source_url: string | null; created_at: string; updated_at: string };

type FileRow = { id: string; document_id: string; position: number; file_name: string; content_type: string; object_key: string; created_at: string };

const MAX_FILE_BYTES = 25 * 1024 * 1024;

/**
 * Was hochgeladen und im Browser angezeigt werden darf. Bewusst eine feste Liste und nicht
 * „alles mit image/“: Eine SVG-Datei ist ein Bild, kann aber Skripte enthalten – direkt von
 * der Adresse der App geöffnet, liefen sie mit den Rechten des angemeldeten Kontos.
 */
export const UPLOAD_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/bmp', 'image/tiff', 'application/pdf'] as const;
const isUploadType = (type: string) => (UPLOAD_TYPES as readonly string[]).includes(type);

export function fileUrl(fileId: string) {
  return `/api/documents/files/${fileId}`;
}

function toFile(row: FileRow): DocumentFile {
  return { id: row.id, documentId: row.document_id, position: row.position, fileName: row.file_name, contentType: row.content_type, createdAt: row.created_at, url: fileUrl(row.id) };
}

export function validDocumentType(value: unknown): DocumentType {
  if (!DOCUMENT_TYPES.includes(value as DocumentType)) throw new HttpError(400, `Urkundenart muss eine von ${DOCUMENT_TYPES.join(', ')} sein.`);
  return value as DocumentType;
}

function validFile(file: unknown): File {
  if (!(file instanceof File)) throw new HttpError(400, 'Ungültige Datei.');
  if (!isUploadType(file.type)) throw new HttpError(400, `„${file.name}“: Nur Bilder (JPEG, PNG, WebP, GIF, AVIF, BMP, TIFF) und PDF-Dateien werden unterstützt.`);
  if (file.size > MAX_FILE_BYTES) throw new HttpError(400, `„${file.name}“ ist größer als 25 MB.`);
  return file;
}

export async function listDocuments(db: D1Database, personId: string): Promise<PersonDocument[]> {
  const documents = await db.prepare('SELECT id, person_id, document_type, title, source_url, created_at, updated_at FROM documents WHERE person_id = ? ORDER BY created_at DESC').bind(personId).all<DocumentRow>();
  if (!documents.results.length) return [];
  const files = await db.prepare(`
    SELECT f.id, f.document_id, f.position, f.file_name, f.content_type, f.object_key, f.created_at
    FROM document_files f JOIN documents d ON d.id = f.document_id
    WHERE d.person_id = ? ORDER BY f.position, f.created_at`).bind(personId).all<FileRow>();
  const byDocument = new Map<string, DocumentFile[]>();
  files.results.forEach((row) => byDocument.set(row.document_id, [...(byDocument.get(row.document_id) ?? []), toFile(row)]));
  return documents.results.map((row) => ({
    id: row.id, personId: row.person_id, documentType: row.document_type, title: row.title, sourceUrl: row.source_url ?? undefined,
    createdAt: row.created_at, updatedAt: row.updated_at, files: byDocument.get(row.id) ?? [],
  }));
}

export async function getDocument(db: D1Database, id: string): Promise<PersonDocument> {
  const row = await db.prepare('SELECT id, person_id, document_type, title, source_url, created_at, updated_at FROM documents WHERE id = ?').bind(id).first<DocumentRow>();
  if (!row) throw new HttpError(404, 'Urkunde nicht gefunden.');
  const files = await db.prepare('SELECT id, document_id, position, file_name, content_type, object_key, created_at FROM document_files WHERE document_id = ? ORDER BY position, created_at').bind(id).all<FileRow>();
  return { id: row.id, personId: row.person_id, documentType: row.document_type, title: row.title, sourceUrl: row.source_url ?? undefined, createdAt: row.created_at, updatedAt: row.updated_at, files: files.results.map(toFile) };
}

/** Alle Urkunden aller Personen in Kurzform – für die Verweise auf den Stammbaumkarten. */
export async function listRecordLinks(db: D1Database): Promise<RecordLink[]> {
  const rows = await db.prepare(`
    SELECT d.person_id, d.document_type, d.source_url, (SELECT COUNT(*) FROM document_files f WHERE f.document_id = d.id) AS pages
    FROM documents d ORDER BY d.created_at`).all<{ person_id: string; document_type: DocumentType; source_url: string | null; pages: number }>();
  return rows.results.map((row) => ({ personId: row.person_id, documentType: row.document_type, sourceUrl: row.source_url ?? undefined, pages: Number(row.pages) }));
}

async function storeFiles(db: D1Database, bucket: R2Bucket, document: { id: string; personId: string }, uploads: File[], startPosition: number) {
  const timestamp = new Date().toISOString();
  const statements: D1PreparedStatement[] = [];
  const stored: string[] = [];
  try {
    for (const [index, upload] of uploads.entries()) {
      const file = validFile(upload);
      const fileId = crypto.randomUUID();
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const objectKey = `${document.personId}/${document.id}/${fileId}-${safeName}`;
      await bucket.put(objectKey, await file.arrayBuffer(), { httpMetadata: { contentType: file.type } });
      stored.push(objectKey);
      statements.push(db.prepare('INSERT INTO document_files (id, document_id, position, file_name, content_type, object_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(fileId, document.id, startPosition + index, file.name, file.type, objectKey, timestamp));
    }
    statements.push(db.prepare('UPDATE documents SET updated_at = ? WHERE id = ?').bind(timestamp, document.id));
    await db.batch(statements);
  } catch (error) {
    // Bricht es mittendrin ab, kennt die Datenbank keine der Seiten – was schon abgelegt wurde,
    // wäre sonst für immer verwaister Platz.
    for (const key of stored) await bucket.delete(key).catch(() => undefined);
    throw error;
  }
}

/** Legt eine Urkunde an – mit Seiten, mit Quellenlink oder mit beidem. */
export async function createDocument(db: D1Database, bucket: R2Bucket, input: { personId: string; documentType: DocumentType; title?: string; sourceUrl?: string; uploads: File[] }): Promise<PersonDocument> {
  const sourceUrl = validSourceUrl(input.sourceUrl);
  if (!input.uploads.length && !sourceUrl) throw new HttpError(400, 'Mindestens eine Datei oder ein Quellenlink ist erforderlich.');
  input.uploads.forEach(validFile);
  const id = crypto.randomUUID();
  const timestamp = new Date().toISOString();
  const title = input.title?.trim()
    || (input.uploads.length === 1 ? input.uploads[0].name : input.uploads.length > 1 ? `${input.uploads.length} Seiten` : 'Online-Quelle');
  await db.prepare('INSERT INTO documents (id, person_id, document_type, title, source_url, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(id, input.personId, input.documentType, title, sourceUrl, timestamp, timestamp).run();
  if (input.uploads.length) {
    try {
      await storeFiles(db, bucket, { id, personId: input.personId }, input.uploads, 0);
    } catch (error) {
      // Ohne Seiten und ohne Link bliebe eine leere Urkunde zurück.
      if (!sourceUrl) await db.prepare('DELETE FROM documents WHERE id = ?').bind(id).run().catch(() => undefined);
      throw error;
    }
  }
  return getDocument(db, id);
}

/** Hängt weitere Seiten an eine bestehende Urkunde an. */
export async function addDocumentFiles(db: D1Database, bucket: R2Bucket, documentId: string, uploads: File[]): Promise<PersonDocument> {
  const document = await getDocument(db, documentId);
  if (!uploads.length) throw new HttpError(400, 'Mindestens eine Datei ist erforderlich.');
  const next = document.files.reduce((max, file) => Math.max(max, file.position + 1), 0);
  await storeFiles(db, bucket, { id: document.id, personId: document.personId }, uploads, next);
  return getDocument(db, documentId);
}

/** Ändert Titel, Art, Quellenlink oder Seitenreihenfolge. */
export async function updateDocument(db: D1Database, documentId: string, patch: { title?: string; documentType?: DocumentType; sourceUrl?: string | null; fileOrder?: string[] }): Promise<PersonDocument> {
  const document = await getDocument(db, documentId);
  const timestamp = new Date().toISOString();
  const statements: D1PreparedStatement[] = [];
  if (patch.title !== undefined) statements.push(db.prepare('UPDATE documents SET title = ? WHERE id = ?').bind(patch.title.trim() || document.title, documentId));
  if (patch.sourceUrl !== undefined) {
    const sourceUrl = validSourceUrl(patch.sourceUrl);
    if (!sourceUrl && !document.files.length) throw new HttpError(400, 'Eine Urkunde ohne Seiten braucht einen Quellenlink – sonst die Urkunde löschen.');
    statements.push(db.prepare('UPDATE documents SET source_url = ? WHERE id = ?').bind(sourceUrl, documentId));
  }
  if (patch.documentType !== undefined) statements.push(db.prepare('UPDATE documents SET document_type = ? WHERE id = ?').bind(validDocumentType(patch.documentType), documentId));
  if (patch.fileOrder) {
    const known = new Set(document.files.map((file) => file.id));
    const order = patch.fileOrder.filter((fileId) => known.has(fileId));
    document.files.filter((file) => !order.includes(file.id)).forEach((file) => order.push(file.id));
    order.forEach((fileId, position) => statements.push(db.prepare('UPDATE document_files SET position = ? WHERE id = ?').bind(position, fileId)));
  }
  statements.push(db.prepare('UPDATE documents SET updated_at = ? WHERE id = ?').bind(timestamp, documentId));
  await db.batch(statements);
  return getDocument(db, documentId);
}

export async function deleteDocument(db: D1Database, bucket: R2Bucket, documentId: string) {
  const files = await db.prepare('SELECT object_key FROM document_files WHERE document_id = ?').bind(documentId).all<{ object_key: string }>();
  // Erst die Datenbank, dann die Dateien: Scheitert der zweite Schritt, bleibt nur belegter
  // Platz zurück – nie eine Urkunde, deren Seiten fehlen.
  await db.batch([
    db.prepare('DELETE FROM document_files WHERE document_id = ?').bind(documentId),
    db.prepare('DELETE FROM documents WHERE id = ?').bind(documentId),
  ]);
  for (const file of files.results) await bucket.delete(file.object_key).catch(() => undefined);
}

/** Löscht eine Seite; eine leer gewordene Urkunde ohne Quellenlink verschwindet mit. */
export async function deleteDocumentFile(db: D1Database, bucket: R2Bucket, fileId: string): Promise<{ documentId: string; documentDeleted: boolean }> {
  const row = await db.prepare('SELECT document_id, object_key FROM document_files WHERE id = ?').bind(fileId).first<{ document_id: string; object_key: string }>();
  if (!row) throw new HttpError(404, 'Seite nicht gefunden.');
  const rest = await db.prepare('SELECT COUNT(*) AS total FROM document_files WHERE document_id = ? AND id <> ?').bind(row.document_id, fileId).first<{ total: number }>();
  const link = await db.prepare('SELECT source_url FROM documents WHERE id = ?').bind(row.document_id).first<{ source_url: string | null }>();
  const documentDeleted = Number(rest?.total ?? 0) === 0 && !link?.source_url;
  // Seite und – falls sie die letzte war – Urkunde in einem Schritt; die Datei erst danach.
  await db.batch([
    db.prepare('DELETE FROM document_files WHERE id = ?').bind(fileId),
    documentDeleted
      ? db.prepare('DELETE FROM documents WHERE id = ?').bind(row.document_id)
      : db.prepare('UPDATE documents SET updated_at = ? WHERE id = ?').bind(new Date().toISOString(), row.document_id),
  ]);
  await bucket.delete(row.object_key).catch(() => undefined);
  return { documentId: row.document_id, documentDeleted };
}

export async function readDocumentFile(db: D1Database, bucket: R2Bucket, fileId: string): Promise<Response> {
  const row = await db.prepare('SELECT object_key, file_name, content_type FROM document_files WHERE id = ?').bind(fileId).first<{ object_key: string; file_name: string; content_type: string }>();
  if (!row) throw new HttpError(404, 'Seite nicht gefunden.');
  const object = await bucket.get(row.object_key);
  if (!object) throw new HttpError(404, 'Datei nicht gefunden.');
  const headers = new Headers();
  // Nur die erlaubten Arten werden im Browser angezeigt. Alles andere – etwa aus einer alten
  // Sicherung – kommt als Download ohne erkennbare Art an und wird nie als Seite ausgeführt.
  const shown = isUploadType(row.content_type);
  headers.set('Content-Type', shown ? row.content_type : 'application/octet-stream');
  headers.set('Content-Disposition', `${shown ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(row.file_name)}`);
  headers.set('X-Content-Type-Options', 'nosniff');
  // Bilder brauchen nichts nachzuladen. Für PDFs gilt das nicht: Deren Anzeige im Browser
  // verträgt keine Sandbox.
  if (row.content_type !== 'application/pdf') headers.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
  headers.set('Cache-Control', 'private, max-age=60');
  return new Response(object.body, { headers });
}
