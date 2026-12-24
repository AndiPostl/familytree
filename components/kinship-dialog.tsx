'use client';

import { useMemo } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { kinshipOf, type Kin, type KinLine } from '@/lib/kinship';
import { fullName, life } from '@/lib/person-format';
import type { Person } from '@/lib/types';

type Props = {
  /** Person, deren Verwandtschaft gezeigt wird – `null` schließt den Dialog. */
  personId: string | null;
  people: Person[];
  onClose: () => void;
  /** Klick auf eine verwandte Person wählt sie im Stammbaum aus. */
  onSelect: (id: string) => void;
};

const GROUPS: { line: KinLine; title: string }[] = [
  { line: 'vorfahren', title: 'Vorfahren' },
  { line: 'geschwister', title: 'Geschwister' },
  { line: 'nachkommen', title: 'Nachkommen' },
  { line: 'seitenlinie', title: 'Seitenlinie' },
];

const grad = (kin: Kin) => `${kin.degree}. Grad`;

/**
 * Verwandtschaft einer Person: gerade Linie hinauf und hinab, Geschwister, Seitenlinie – mit
 * Bezeichnung und Grad. Angeheiratete stehen nicht darin: Verschwägerung ist keine Verwandtschaft.
 */
export function KinshipDialog({ personId, people, onClose, onSelect }: Props) {
  const person = people.find((entry) => entry.id === personId);
  const kin = useMemo(() => personId ? kinshipOf(people, personId) : [], [people, personId]);

  return <Dialog open={Boolean(person)} onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-xl">
      <DialogHeader>
        <DialogTitle className="font-serif text-2xl">Verwandtschaft von {person ? fullName(person) : ''}</DialogTitle>
        <DialogDescription>
          Der Grad zählt die vermittelnden Geburten: Eltern 1, Großeltern und Geschwister 2, Onkel und Tanten 3, Cousins 4.
          Angeheiratete gehören nicht dazu.
        </DialogDescription>
      </DialogHeader>

      {kin.length === 0
        ? <p className="rounded-xl border border-dashed border-[#cdded5] p-4 text-sm text-[#71877e]">Keine Verwandten über Eltern oder Kinder erfasst.</p>
        : GROUPS.map(({ line, title }) => {
          const entries = kin.filter((entry) => entry.line === line);
          if (!entries.length) return null;
          return <section key={line}>
            <h3 className="mb-2 text-sm font-semibold text-[#39584d]">{title} <span className="font-normal text-[#71877e]">({entries.length})</span></h3>
            <ul className="grid gap-1.5">
              {entries.map((entry) => <li key={entry.person.id}>
                <button
                  type="button" aria-label={`${fullName(entry.person)} – ${entry.label}, ${grad(entry)}`}
                  onClick={() => { onSelect(entry.person.id); onClose(); }}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#dce7e0] px-3 py-2 text-left hover:bg-[#f3f7f4]"
                >
                  <span className="min-w-0">
                    <span className="block font-medium">{fullName(entry.person)}</span>
                    <span className="block text-sm text-[#71877e]">{life(entry.person)}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-sm font-medium text-[#2f6b58]">{entry.label}</span>
                    <span className="block text-xs text-[#71877e]">{grad(entry)}</span>
                  </span>
                </button>
              </li>)}
            </ul>
          </section>;
        })}
    </DialogContent>
  </Dialog>;
}
