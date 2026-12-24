import type { Person } from '../types';
import { requestJson } from './api';

export const getAllPeople = () => requestJson<Person[]>('/api/people');

export const savePeople = (people: Person[]) => requestJson<{ ok: true }>('/api/people', { method: 'POST', body: people });

/** Ersetzt den Bestand; Personen mit gleicher ID bleiben ihren Ansichten und Urkunden zugeordnet. */
export const replacePeople = (people: Person[]) => requestJson<{ ok: true }>('/api/people', { method: 'PUT', body: people });

export const removePerson = (id: string) => requestJson<{ ok: true }>(`/api/people?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
