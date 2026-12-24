import { HttpError, handle, ok, readJson, requireAdmin } from '@/lib/server/db';
import { addTreeMembers, copyTree, createTree, deleteTree, listTrees, renameTree, setTreeMembers, setTreeRoot } from '@/lib/server/services/trees';

export const GET = (request: Request) => handle(request, async (b) => Response.json(await listTrees(b.db)));

/** Neue Ansicht anlegen – mit `copyFrom` als Kopie einer bestehenden. */
export const POST = (request: Request) => handle(request, async (b) => {
  requireAdmin(b);
  const body = await readJson<{ name?: unknown; copyFrom?: unknown }>(request);
  const name = typeof body.name === 'string' ? body.name : '';
  const created = typeof body.copyFrom === 'string' && body.copyFrom ? await copyTree(b.db, body.copyFrom, name) : await createTree(b.db, name);
  return Response.json(created, { status: 201 });
});

export const PUT = (request: Request) => handle(request, async (b) => {
  requireAdmin(b);
  const body = await readJson<{ treeId?: unknown; personIds?: unknown; mode?: unknown }>(request);
  if (typeof body.treeId !== 'string' || !Array.isArray(body.personIds) || !body.personIds.every((id) => typeof id === 'string')) {
    throw new HttpError(400, 'Ungültige Stammbaumdaten.');
  }
  if (body.mode === 'add') await addTreeMembers(b.db, body.treeId, body.personIds as string[]);
  else await setTreeMembers(b.db, body.treeId, body.personIds as string[]);
  return ok();
});

/** Umbenennen (`name`) oder Hauptperson setzen (`rootPersonId`, `null` hebt sie auf). */
export const PATCH = (request: Request) => handle(request, async (b) => {
  requireAdmin(b);
  const body = await readJson<{ treeId?: unknown; name?: unknown; rootPersonId?: unknown }>(request);
  if (typeof body.treeId !== 'string') throw new HttpError(400, 'Ansichts-ID fehlt.');
  if ('rootPersonId' in body) {
    if (body.rootPersonId !== null && typeof body.rootPersonId !== 'string') throw new HttpError(400, 'Ungültige Hauptperson.');
    await setTreeRoot(b.db, body.treeId, body.rootPersonId);
    return ok();
  }
  await renameTree(b.db, body.treeId, typeof body.name === 'string' ? body.name : '');
  return ok();
});

export const DELETE = (request: Request) => handle(request, async (b) => {
  requireAdmin(b);
  const id = new URL(request.url).searchParams.get('id');
  if (!id) throw new HttpError(400, 'Ansichts-ID fehlt.');
  await deleteTree(b.db, id);
  return ok();
});
