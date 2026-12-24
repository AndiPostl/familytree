import type { TreeView } from '../types';
import { requestJson } from './api';

const FALLBACK = 'Stammbaumansichten konnten nicht geladen werden.';

export const getTreeViews = () => requestJson<TreeView[]>('/api/trees', {}, FALLBACK);

export const createTreeView = (name: string) => requestJson<TreeView>('/api/trees', { method: 'POST', body: { name } }, FALLBACK);

/** Kopie einer Ansicht unter neuem Namen – Mitglieder, Reihenfolgen und Hauptperson gehen mit. */
export const copyTreeView = (copyFrom: string, name: string) => requestJson<TreeView>('/api/trees', { method: 'POST', body: { name, copyFrom } }, FALLBACK);

export const setTreeMembers = (treeId: string, personIds: string[], mode: 'replace' | 'add' = 'replace') =>
  requestJson<{ ok: true }>('/api/trees', { method: 'PUT', body: { treeId, personIds, mode } }, FALLBACK);

/** Setzt die Position einzelner Karten – ohne Koordinaten wird die Karte wieder automatisch angeordnet. */
export const setTreeCardPositions = (treeId: string, positions: { personId: string; x?: number; y?: number }[]) =>
  requestJson<{ ok: true }>('/api/trees/positions', { method: 'PUT', body: { treeId, positions } }, FALLBACK);

/** Gibt die ganze Ansicht wieder an die automatische Anordnung zurück. */
export const resetTreeCardPositions = (treeId: string) =>
  requestJson<{ ok: true }>('/api/trees/positions', { method: 'PUT', body: { treeId, reset: true } }, FALLBACK);

/** Hauptperson der Ansicht setzen – `null` hebt sie auf. */
export const setTreeRootPerson = (treeId: string, rootPersonId: string | null) =>
  requestJson<{ ok: true }>('/api/trees', { method: 'PATCH', body: { treeId, rootPersonId } }, FALLBACK);

export const renameTreeView = (treeId: string, name: string) => requestJson<{ ok: true }>('/api/trees', { method: 'PATCH', body: { treeId, name } }, FALLBACK);

export const deleteTreeView = (treeId: string) => requestJson<{ ok: true }>(`/api/trees?id=${encodeURIComponent(treeId)}`, { method: 'DELETE' }, FALLBACK);
