import { handle, requireAdmin, requireFiles } from '@/lib/server/db';
import { deleteDocumentFile, readDocumentFile } from '@/lib/server/services/documents';

type Context = { params: Promise<{ fileId: string }> };

export const GET = (request: Request, context: Context) => handle(request, async (b) => {
  const { fileId } = await context.params;
  const response = await readDocumentFile(b.db, requireFiles(b), fileId);
  if (new URL(request.url).searchParams.has('download')) {
    response.headers.set('Content-Disposition', response.headers.get('Content-Disposition')!.replace(/^inline/, 'attachment'));
  }
  return response;
});

export const DELETE = (request: Request, context: Context) => handle(request, async (b) => {
  requireAdmin(b);
  const { fileId } = await context.params;
  return Response.json(await deleteDocumentFile(b.db, requireFiles(b), fileId));
});
