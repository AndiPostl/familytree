import type { Marriage, Person } from '../lib/types';

const at = '2026-01-01T00:00:00.000Z';

export function person(id: string, firstName: string, lastName: string, extra: Partial<Person> = {}): Person {
  return { id, firstName, lastName, gender: 'unbekannt', createdAt: at, updatedAt: at, ...extra };
}

export function marriage(a: string, b: string, extra: Partial<Marriage> = {}): Marriage {
  const [personAId, personBId] = a <= b ? [a, b] : [b, a];
  return { id: `${a}-${b}`, personAId, personBId, createdAt: at, updatedAt: at, ...extra };
}

/**
 * Erfundene Familie über drei Generationen:
 * Großeltern G1 ⚭? G2 → Vater V; Großeltern G3 ⚭ G4 → Mutter M; V ⚭ M → Kinder K1, K2.
 * Dazu eine unverbundene Person X.
 */
export function sampleFamily() {
  const people: Person[] = [
    person('G1', 'Franz', 'Beispiel', { gender: 'männlich', birthDate: '1852' }),
    person('G2', 'Theresia', 'Beispiel', { gender: 'weiblich', birthDate: '1858', deathDate: '1921-07-17' }),
    person('G3', 'Johann', 'Berger', { gender: 'männlich', birthDate: '1873-11-30', deathDate: '1935-10-01' }),
    person('G4', 'Rosa', 'Berger', { gender: 'weiblich', birthName: 'Steiner', birthDate: '1880-12-01', deathDate: '1913-03-02' }),
    person('V', 'Josef', 'Beispiel', { gender: 'männlich', birthDate: '1884-08-07', deathDate: '1979-09-12', fatherId: 'G1', motherId: 'G2' }),
    person('M', 'Anna', 'Beispiel', { gender: 'weiblich', birthName: 'Berger', birthDate: '1909-01-29', deathDate: '1994-06-25', fatherId: 'G3', motherId: 'G4' }),
    person('K1', 'Peter', 'Beispiel', { gender: 'männlich', birthDate: '1947-06-03', fatherId: 'V', motherId: 'M' }),
    person('K2', 'Eva', 'Beispiel', { gender: 'weiblich', birthDate: '1950-02-10', fatherId: 'V', motherId: 'M' }),
    person('X', 'Fremd', 'Person', { birthDate: '1900' }),
  ];
  const marriages: Marriage[] = [
    marriage('V', 'M', { marriageDate: '1935-05-20', place: 'Beispielstadt' }),
    marriage('G3', 'G4'),
  ];
  return { people, marriages };
}
