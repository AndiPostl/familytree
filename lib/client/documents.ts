import type { DocumentType, PersonDocument, RecordLink } from '../types';
import { requestForm, requestJson } from './api';

export const getDocuments = (personId: string) =>
  requestJson<PersonDocument[]>(`/api/documents?personId=${encodeURIComponent(personId)}`, {}, 'Urkunden konnten nicht geladen werden.');

/** Kurzliste aller Urkunden aller Personen – für die Verweise auf den Stammbaumkarten. */
export const getRecordLinks = () => requestJson<RecordLink[]>('/api/documents/links', {}, 'Urkundenverweise konnten nicht geladen werden.');

/** Legt eine Urkunde an – mit Seiten, mit Quellenlink (z. B. Matricula) oder beidem. */
export function createDocument(personId: string, documentType: DocumentType, files: File[], title?: string, sourceUrl?: string) {
  const form = new FormData();
  form.set('personId', personId);
  form.set('documentType', documentType);
  if (title) form.set('title', title);
  if (sourceUrl) form.set('sourceUrl', sourceUrl);
  files.forEach((file) => form.append('files', file));
  return requestForm<PersonDocument>('/api/documents', form);
}

/** Hängt Seiten an eine bestehende Urkunde an. */
export function addDocumentFiles(documentId: string, files: File[]) {
  const form = new FormData();
  files.forEach((file) => form.append('files', file));
  return requestForm<PersonDocument>(`/api/documents/${encodeURIComponent(documentId)}`, form);
}

export const updateDocument = (documentId: string, patch: { title?: string; documentType?: DocumentType; sourceUrl?: string | null; fileOrder?: string[] }) =>
  requestJson<PersonDocument>(`/api/documents/${encodeURIComponent(documentId)}`, { method: 'PATCH', body: patch }, 'Die Urkunde konnte nicht geändert werden.');

export const deleteDocument = (documentId: string) =>
  requestJson<{ ok: true }>(`/api/documents/${encodeURIComponent(documentId)}`, { method: 'DELETE' }, 'Die Urkunde konnte nicht gelöscht werden.');

export const deleteDocumentFile = (fileId: string) =>
  requestJson<{ documentId: string; documentDeleted: boolean }>(`/api/documents/files/${encodeURIComponent(fileId)}`, { method: 'DELETE' }, 'Die Seite konnte nicht gelöscht werden.');
