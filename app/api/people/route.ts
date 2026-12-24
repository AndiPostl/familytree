import { HttpError, handle, ok, readJson, requireAdmin } from '@/lib/server/db';
import { seedWhenEmpty } from '@/lib/server/seed';
import { deletePerson, listPeople, personFromInput, replacePeople, requirePerson, upsertPeople, validatePeople } from '@/lib/server/services/people';
import { DEFAULT_TREE_ID, addTreeMembers, listTrees } from '@/lib/server/services/trees';

export const GET = (request: Request) => handle(request, async (b) => {
  await seedWhenEmpty(b.db);
  return Response.json(await listPeople(b.db));
});

/** Liste vollständiger Personen (Oberfläche) oder ein einzelnes Objekt mit Eingabefeldern (API). */
export const POST = (request: Request) => handle(request, async (b) => {
  requireAdmin(b);
  const body = await readJson<unknown>(request);
  if (Array.isArray(body)) {
    await upsertPeople(b.db, validatePeople(body));
    return ok();
  }
  if (!body || typeof body !== 'object') throw new HttpError(400, 'Ungültige Personendaten.');
  const person = personFromInput(body as Record<string, unknown>);
  for (const key of ['fatherId', 'motherId'] as const) if (person[key]) await requirePerson(b.db, person[key]!);
  await upsertPeople(b.db, [person]);
  const trees = await listTrees(b.db);
  const target = trees.find((tree) => tree.id === DEFAULT_TREE_ID) ?? trees[0];
  if (target) await addTreeMembers(b.db, target.id, [person.id]);
  return Response.json(person, { status: 201 });
});

export const PUT = (request: Request) => handle(request, async (b) => {
  requireAdmin(b);
  await replacePeople(b.db, validatePeople(await readJson(request)), b.files);
  return ok();
});

export const DELETE = (request: Request) => handle(request, async (b) => {
  requireAdmin(b);
  const id = new URL(request.url).searchParams.get('id');
  if (!id) throw new HttpError(400, 'Personen-ID fehlt.');
  await deletePerson(b.db, id, b.files);
  return ok();
});
