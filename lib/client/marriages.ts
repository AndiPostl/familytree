import type { Marriage, MarriageDraft } from '../types';
import { requestJson } from './api';

export const getMarriages = () => requestJson<Marriage[]>('/api/marriages', {}, 'Die Ehedaten konnten nicht geladen werden.');

/** Ersetzt sämtliche Ehen der Person durch die übergebene Liste. */
export const saveMarriagesFor = (personId: string, entries: MarriageDraft[]) =>
  requestJson<{ ok: true }>('/api/marriages', { method: 'PUT', body: { personId, entries } }, 'Die Ehen konnten nicht gespeichert werden.');
