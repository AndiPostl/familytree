import { HttpError, handle, requireAdmin, requireFiles } from '@/lib/server/db';
import { backupFileName, createBackup, restoreBackup } from '@/lib/server/services/backup';

/** Komplettsicherung als ZIP mit Zeitstempel im Dateinamen. */
export const GET = (request: Request) => handle(request, async (b) => {
  requireAdmin(b);
  const zip = await createBackup(b.db, requireFiles(b));
  return new Response(zip as unknown as ArrayBuffer, {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${backupFileName()}"`,
      'Cache-Control': 'no-store',
    },
  });
});

/** Stellt eine Sicherung wieder her und ersetzt dabei den gesamten Bestand (multipart: file). */
export const POST = (request: Request) => handle(request, async (b) => {
  requireAdmin(b);
  const form = await request.formData();
  const file = form.get('file');
  if (!(file instanceof File)) throw new HttpError(400, 'ZIP-Datei fehlt.');
  const manifest = await restoreBackup(b.db, requireFiles(b), new Uint8Array(await file.arrayBuffer()));
  return Response.json({ ok: true, manifest });
});
