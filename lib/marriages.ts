import type { Marriage, MarriageOf } from './types';

/** Ehepaare werden immer sortiert abgelegt, damit jede Ehe nur einmal existiert. */
export function orderPair(a: string, b: string): [string, string] {
  return a <= b ? [a, b] : [b, a];
}

/** Alle Ehen einer Person, chronologisch – Ehen ohne Datum stehen hinten. */
export function marriagesOf(marriages: Marriage[], personId: string): MarriageOf[] {
  return marriages
    .filter((marriage) => marriage.personAId === personId || marriage.personBId === personId)
    .map((marriage) => ({ ...marriage, partnerId: marriage.personAId === personId ? marriage.personBId : marriage.personAId }))
    .sort((a, b) => {
      if (!a.marriageDate && !b.marriageDate) return 0;
      if (!a.marriageDate) return 1;
      if (!b.marriageDate) return -1;
      return a.marriageDate.localeCompare(b.marriageDate);
    });
}
