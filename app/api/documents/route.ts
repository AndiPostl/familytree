import { HttpError, handle, requireAdmin, requireFiles } from '@/lib/server/db';
import { asText } from '@/lib/text';
import { createDocument, listDocuments, validDocumentType } from '@/lib/server/services/documents';
import { requirePerson } from '@/lib/server/services/people';

export const GET = (request: Request) => handle(request, async (b) => {
  const personId = new URL(request.url).searchParams.get('personId');
  if (!personId) throw new HttpError(400, 'Personen-ID fehlt.');
  return Response.json(await listDocuments(b.db, personId));
});

/** Legt eine Urkunde mit einer oder mehreren Seiten an (multipart/form-data). */
export const POST = (request: Request) => handle(request, async (b) => {
  requireAdmin(b);
  const form = await request.formData();
  const personId = asText(form.get('personId'));
  if (!personId) throw new HttpError(400, 'Personen-ID fehlt.');
  await requirePerson(b.db, personId);
  const documentType = validDocumentType(asText(form.get('documentType')));
  const titleValue = form.get('title');
  const sourceValue = form.get('sourceUrl');
  const uploads = [...form.getAll('files'), ...form.getAll('file')].filter((entry): entry is File => entry instanceof File);
  const document = await createDocument(b.db, requireFiles(b), {
    personId, documentType, uploads,
    title: typeof titleValue === 'string' ? titleValue : undefined,
    sourceUrl: typeof sourceValue === 'string' ? sourceValue : undefined,
  });
  return Response.json(document, { status: 201 });
});
