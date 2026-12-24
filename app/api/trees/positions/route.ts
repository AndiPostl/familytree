import { HttpError, handle, ok, readJson, requireAdmin } from '@/lib/server/db';
import { setTreePositions, type CardPosition } from '@/lib/server/services/trees';

/**
 * Von Hand gesetzte Kartenpositionen einer Stammbaumansicht.
 *
 * `positions` setzt einzelne Karten, `reset: true` gibt die ganze Ansicht wieder an die
 * automatische Anordnung zurück.
 */
export const PUT = (request: Request) => handle(request, async (b) => {
  requireAdmin(b);
  const body = await readJson<{ treeId?: unknown; positions?: unknown; reset?: unknown }>(request);
  if (typeof body.treeId !== 'string' || !body.treeId) throw new HttpError(400, 'Ansichts-ID fehlt.');
  if (body.reset === true) {
    await setTreePositions(b.db, body.treeId, [], true);
    return ok();
  }
  if (!Array.isArray(body.positions)) throw new HttpError(400, 'Ungültige Positionsangaben.');
  const positions = body.positions.map((entry) => {
    const value = (entry ?? {}) as Partial<CardPosition>;
    if (typeof value.personId !== 'string' || !value.personId) throw new HttpError(400, 'Ungültige Positionsangaben: Personen-ID fehlt.');
    // Ohne Zahlen wird die Karte wieder automatisch angeordnet – das ist ausdrücklich erlaubt.
    const x = typeof value.x === 'number' ? value.x : Number.NaN;
    const y = typeof value.y === 'number' ? value.y : Number.NaN;
    return { personId: value.personId, x, y };
  });
  await setTreePositions(b.db, body.treeId, positions);
  return ok();
});
