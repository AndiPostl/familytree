import { HttpError, handle, ok, readJson, requireAdmin } from '@/lib/server/db';
import { listDocuments } from '@/lib/server/services/documents';
import { listMarriages } from '@/lib/server/services/marriages';
import { deletePerson, listPeople, personFromInput, requirePerson, upsertPeople } from '@/lib/server/services/people';
import { relativesOf } from '@/lib/server/services/relatives';

type Context = { params: Promise<{ id: string }> };

export const GET = (request: Request, context: Context) => handle(request, async (b) => {
  const { id } = await context.params;
  const person = await requirePerson(b.db, id);
  const [people, marriages, documents] = await Promise.all([listPeople(b.db), listMarriages(b.db), listDocuments(b.db, id)]);
  return Response.json({ ...person, relatives: relativesOf(people, marriages, person), documents });
});

export const PATCH = (request: Request, context: Context) => handle(request, async (b) => {
  requireAdmin(b);
  const { id } = await context.params;
  const existing = await requirePerson(b.db, id);
  const body = await readJson<unknown>(request);
  if (!body || typeof body !== 'object') throw new HttpError(400, 'Ungültige Personendaten.');
  const person = personFromInput(body as Record<string, unknown>, existing);
  for (const key of ['fatherId', 'motherId'] as const) if (person[key]) await requirePerson(b.db, person[key]!);
  await upsertPeople(b.db, [person]);
  return Response.json(person);
});

export const DELETE = (request: Request, context: Context) => handle(request, async (b) => {
  requireAdmin(b);
  const { id } = await context.params;
  await requirePerson(b.db, id);
  await deletePerson(b.db, id, b.files);
  return ok();
});
