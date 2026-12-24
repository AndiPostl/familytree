'use client';

// Das Suchfeld ist das Erste, was man in diesem Dialog tut – der Fokus gehört dorthin.
// oxlint-disable jsx-a11y/no-autofocus

import { useMemo, useState } from 'react';
import { Search, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { fullName, life } from '@/lib/person-format';
import { foldText } from '@/lib/text';
import type { Person } from '@/lib/types';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  treeName: string;
  people: Person[];
  selectedIds: string[];
  onChange: (update: (current: string[]) => string[]) => void;
  onSubmit: () => void;
};

/** Elternnamen als Zusatz zur Unterscheidung – „Susanne Apfler" gibt es womöglich mehrfach. */
function parentLine(person: Person, byId: Map<string, Person>): string {
  const names = [person.fatherId, person.motherId]
    .map((id) => id && byId.get(id))
    .filter((parent): parent is Person => Boolean(parent))
    .map((parent) => fullName(parent));
  return names.length ? `Eltern: ${names.join(' und ')}` : '';
}

export function TreeMembersDialog({ open, onOpenChange, treeName, people, selectedIds, onChange, onSubmit }: Props) {
  const [query, setQuery] = useState('');
  const byId = useMemo(() => new Map(people.map((person) => [person.id, person])), [people]);

  const shown = useMemo(() => {
    const needle = foldText(query);
    if (!needle) return people;
    const words = needle.split(/\s+/);
    return people.filter((person) => {
      const haystack = foldText([
        person.firstName, person.lastName, person.birthName ?? '', person.birthPlace ?? '', person.residence ?? '',
        parentLine(person, byId),
      ].join(' '));
      return words.every((word) => haystack.includes(word));
    });
  }, [people, query, byId]);

  const selected = new Set(selectedIds);
  /** Eltern der bereits gewählten Personen dazunehmen – eine Generation je Klick. */
  const missingParents = [...new Set(selectedIds.flatMap((id) => {
    const person = byId.get(id);
    return [person?.fatherId, person?.motherId].filter((parentId): parentId is string => Boolean(parentId) && byId.has(parentId!));
  }))].filter((id) => !selected.has(id));

  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-xl">
    <DialogHeader>
      <DialogTitle className="font-serif text-2xl">Personen für „{treeName}“</DialogTitle>
      <DialogDescription>Wähle alle Personen aus der zentralen Personendatenbank aus, die in dieser Stammbaumansicht erscheinen sollen.</DialogDescription>
    </DialogHeader>

    <div className="relative">
      <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#80928a]" />
      <input
        autoFocus value={query} onChange={(event) => setQuery(event.target.value)}
        placeholder="Name, Geburtsname, Ort oder Elternteil suchen …" aria-label="Personen filtern"
        className="h-10 w-full rounded-xl border border-[#dce7e0] bg-[#f8faf9] pl-9 pr-3 text-sm outline-none focus:border-[#4d7c6b] focus:ring-3 focus:ring-[#4d7c6b]/15"
      />
    </div>

    <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[#71877e]">
      <span>{shown.length === people.length ? `${people.length} Personen` : `${shown.length} von ${people.length} Personen`} · {selectedIds.length} ausgewählt</span>
      {missingParents.length > 0 && <Button
        type="button" size="sm" variant="outline" className="border-[#d6e2dc] bg-white"
        onClick={() => onChange((current) => [...new Set([...current, ...missingParents])])}
      >
        <Users />Eltern ergänzen ({missingParents.length})
      </Button>}
    </div>

    <div className="grid max-h-[48vh] gap-2 overflow-y-auto pr-1">
      {shown.length ? shown.map((person) => {
        const checked = selected.has(person.id);
        const parents = parentLine(person, byId);
        return <label key={person.id} htmlFor={`mitglied-${person.id}`} className="flex cursor-pointer items-center gap-3 rounded-xl border border-[#dce7e0] p-3 hover:bg-[#f3f7f4]">
          <Checkbox
            id={`mitglied-${person.id}`} aria-label={fullName(person)} checked={checked}
            onCheckedChange={(value) => onChange((current) => value === true ? [...new Set([...current, person.id])] : current.filter((id) => id !== person.id))}
          />
          <span className="min-w-0">
            <span className="block font-medium">{fullName(person)}{person.birthName ? <span className="ml-1.5 text-sm font-normal italic text-[#7d918a]">geb. {person.birthName}</span> : null}</span>
            <span className="block text-sm text-[#71877e]">{life(person)}{person.birthPlace ? ` · ${person.birthPlace}` : ''}</span>
            {parents && <span className="block text-sm text-[#8a9c94]">{parents}</span>}
          </span>
        </label>;
      }) : <p className="rounded-xl border border-dashed border-[#cdded5] p-4 text-sm text-[#71877e]">Keine Person passt zur Suche.</p>}
    </div>

    <DialogFooter className="flex-row justify-between sm:justify-between">
      <Button variant="outline" onClick={() => onChange((current) => [...new Set([...current, ...shown.map((person) => person.id)])])}>
        {query.trim() ? `${shown.length} Treffer auswählen` : 'Alle auswählen'}
      </Button>
      <div className="flex gap-2">
        <Button variant="outline" onClick={() => onOpenChange(false)}>Abbrechen</Button>
        <Button className="bg-[#124a3b] hover:bg-[#0c382d]" onClick={onSubmit}>{selectedIds.length} Personen übernehmen</Button>
      </div>
    </DialogFooter>
  </DialogContent></Dialog>;
}
