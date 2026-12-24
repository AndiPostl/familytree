import { year } from './age';
import type { Person } from './types';

export { DOCUMENT_LABELS, GENDER_LABELS } from './types';

export const fullName = (person?: Person) => person ? `${person.firstName} ${person.lastName}`.trim() : '—';


/** Lebensspanne als Jahreszahlen, z. B. „1884–1979“. */
export const life = (person: Person) =>
  `${year(person.birthDate) || '?'}${person.deathDate ? `–${year(person.deathDate)}` : ''}`;
