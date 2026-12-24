import { HttpError, authMode, handle, ok, readJson, requireAdmin } from '@/lib/server/db';
import { addViewer, listUsers, removeViewer } from '@/lib/server/services/users';

/**
 * Wer Zugriff hat. Nur Administratoren sehen und ändern die Liste; sie können Konten mit
 * Lesezugriff hinzufügen und entfernen. Die Administratoren selbst stehen fest in ADMIN_EMAILS.
 */
export const GET = (request: Request) => handle(request, async (b) => {
  requireAdmin(b);
  return Response.json({ mode: authMode(b), users: await listUsers(b.db, b.adminEmails) }, { headers: { 'Cache-Control': 'no-store' } });
});

export const POST = (request: Request) => handle(request, async (b) => {
  requireAdmin(b);
  const body = await readJson<{ email?: unknown }>(request);
  return Response.json(await addViewer(b.db, b.adminEmails, body.email, b.identity.email), { status: 201 });
});

export const DELETE = (request: Request) => handle(request, async (b) => {
  requireAdmin(b);
  const body = await readJson<{ email?: unknown }>(request);
  if (typeof body.email !== 'string') throw new HttpError(400, 'E-Mail-Adresse fehlt.');
  await removeViewer(b.db, body.email);
  return ok();
});
