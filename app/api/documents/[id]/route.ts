import { HttpError, handle, ok, readJson, requireAdmin, requireFiles } from '@/lib/server/db';
import { addDocumentFiles, deleteDocument, getDocument, updateDocument, validDocumentType } from '@/lib/server/services/documents';
import type { DocumentType } from '@/lib/types';

type Context = { params: Promise<{ id: string }> };

export const GET = (request: Request, context: Context) => handle(request, async (b) => {
  const { id } = await context.params;
  return Response.json(await getDocument(b.db, id));
});

/** Hängt weitere Seiten an (multipart/form-data mit files…). */
export const POST = (request: Request, context: Context) => handle(request, async (b) => {
  requireAdmin(b);
  const { id } = await context.params;
  const form = await request.formData();
  const uploads = [...form.getAll('files'), ...form.getAll('file')].filter((entry): entry is File => entry instanceof File);
  return Response.json(await addDocumentFiles(b.db, requireFiles(b), id, uploads));
});

export const PATCH = (request: Request, context: Context) => handle(request, async (b) => {
  requireAdmin(b);
  const { id } = await context.params;
  const body = await readJson<{ title?: unknown; documentType?: unknown; sourceUrl?: unknown; fileOrder?: unknown }>(request);
  const patch: { title?: string; documentType?: DocumentType; sourceUrl?: string | null; fileOrder?: string[] } = {};
  if (body.title !== undefined) {
    if (typeof body.title !== 'string') throw new HttpError(400, 'Titel muss Text sein.');
    patch.title = body.title;
  }
  if (body.sourceUrl !== undefined) {
    if (body.sourceUrl !== null && typeof body.sourceUrl !== 'string') throw new HttpError(400, 'Quellenlink muss Text sein.');
    patch.sourceUrl = body.sourceUrl;
  }
  if (body.documentType !== undefined) patch.documentType = validDocumentType(body.documentType);
  if (body.fileOrder !== undefined) {
    if (!Array.isArray(body.fileOrder) || !body.fileOrder.every((entry) => typeof entry === 'string')) throw new HttpError(400, 'fileOrder muss eine Liste von Seiten-IDs sein.');
    patch.fileOrder = body.fileOrder as string[];
  }
  return Response.json(await updateDocument(b.db, id, patch));
});

export const DELETE = (request: Request, context: Context) => handle(request, async (b) => {
  requireAdmin(b);
  const { id } = await context.params;
  await getDocument(b.db, id);
  await deleteDocument(b.db, requireFiles(b), id);
  return ok();
});
