import { HttpError, handle, ok, readJson, requireAdmin } from '@/lib/server/db';
import { addMarriage, deleteMarriage, listMarriages, replaceMarriagesFor, validateDrafts } from '@/lib/server/services/marriages';
import { requirePerson } from '@/lib/server/services/people';

export const GET = (request: Request) => handle(request, async (b) => Response.json(await listMarriages(b.db)));

/** Ersetzt sämtliche Ehen einer Person. */
export const PUT = (request: Request) => handle(request, async (b) => {
  requireAdmin(b);
  const body = await readJson<{ personId?: unknown; entries?: unknown }>(request);
  if (typeof body.personId !== 'string' || !body.personId) throw new HttpError(400, 'Personen-ID fehlt.');
  await replaceMarriagesFor(b.db, body.personId, validateDrafts(body.entries));
  return ok();
});

/** Fügt eine einzelne Ehe hinzu. */
export const POST = (request: Request) => handle(request, async (b) => {
  requireAdmin(b);
  const body = await readJson<Record<string, unknown>>(request);
  const personId = typeof body.personId === 'string' ? body.personId : '';
  const partnerId = typeof body.partnerId === 'string' ? body.partnerId : '';
  if (!personId || !partnerId) throw new HttpError(400, 'personId und partnerId sind erforderlich.');
  await requirePerson(b.db, personId);
  await requirePerson(b.db, partnerId);
  const text = (key: string) => typeof body[key] === 'string' ? body[key] as string : undefined;
  const marriage = await addMarriage(b.db, personId, { partnerId, marriageDate: text('marriageDate'), marriageDateUncertain: body.marriageDateUncertain === true, divorceDate: text('divorceDate'), place: text('place'), sourceUrl: text('sourceUrl'), notes: text('notes') });
  return Response.json(marriage, { status: 201 });
});

export const DELETE = (request: Request) => handle(request, async (b) => {
  requireAdmin(b);
  const id = new URL(request.url).searchParams.get('id');
  if (!id) throw new HttpError(400, 'Ehe-ID fehlt.');
  await deleteMarriage(b.db, id);
  return ok();
});
