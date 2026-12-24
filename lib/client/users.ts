import type { AuthMode } from '../server/auth';
import type { AccessUser } from '../server/services/users';
import { requestJson } from './api';

export type { AccessUser };

const FALLBACK = 'Die Zugriffsliste konnte nicht geladen werden.';

export const getUsers = () => requestJson<{ mode: AuthMode; users: AccessUser[] }>('/api/users', {}, FALLBACK);

export const addViewer = (email: string) => requestJson<AccessUser>('/api/users', { method: 'POST', body: { email } }, 'Das Konto konnte nicht hinzugefügt werden.');

/** Die Adresse steht im Body, nicht in der Adresszeile – so landet sie in keinem Protokoll. */
export const removeViewer = (email: string) => requestJson<{ ok: true }>('/api/users', { method: 'DELETE', body: { email } }, 'Das Konto konnte nicht entfernt werden.');
