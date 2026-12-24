'use client';

// Das Suchfeld erscheint erst durch das Öffnen der Liste; der Fokus gehört dann hinein.
// oxlint-disable jsx-a11y/no-autofocus

import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { fullName, life } from '@/lib/person-format';
import { foldText } from '@/lib/text';
import type { Person } from '@/lib/types';

/** Ein Eintrag über der Personenliste, etwa „Nicht eingetragen" oder „Unbekannt". */
export type PickerChoice = { value: string; label: string };

type Props = {
  id: string;
  label: string;
  /** Personen-ID oder der `value` einer der `choices`. */
  value: string;
  people: Person[];
  choices: PickerChoice[];
  onChange: (value: string) => void;
};

/** Name mit Lebensdaten, damit Namensvettern unterscheidbar sind – z. B. „Anna Muster (1826–1858)". */
export function personOption(person: Person): string {
  const span = life(person);
  return span === '?' ? fullName(person) : `${fullName(person)} (${span})`;
}

/** Nachname, dann Vorname – so wie man einen Namen in einem Verzeichnis sucht. */
function byName(a: Person, b: Person): number {
  const collate = (x: string, y: string) => x.localeCompare(y, 'de', { sensitivity: 'base' });
  return collate(a.lastName, b.lastName) || collate(a.firstName, b.firstName);
}

/**
 * Auswahlfeld für eine Person mit Suche über Vor-, Nach- und Geburtsnamen.
 *
 * Ein einfaches `select` wird ab ein paar Dutzend Personen unbrauchbar: Die Liste ist nach
 * Nachnamen sortiert, aber ohne Tippen findet man darin niemanden mehr.
 */
export function PersonPicker({ id, label, value, people, choices, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);

  const sorted = useMemo(() => [...people].sort(byName), [people]);
  const matches = useMemo(() => {
    const needle = foldText(query);
    if (!needle) return sorted;
    // Jedes Wort der Eingabe muss irgendwo vorkommen – „muster jo" findet „Josef Muster".
    const words = needle.split(/\s+/);
    return sorted.filter((person) => {
      const haystack = foldText(`${person.firstName} ${person.lastName} ${person.birthName ?? ''}`);
      return words.every((word) => haystack.includes(word));
    });
  }, [sorted, query]);

  const entries: PickerChoice[] = [
    ...(query.trim() ? [] : choices),
    ...matches.map((person) => ({ value: person.id, label: personOption(person) })),
  ];
  const selected = people.find((person) => person.id === value);
  const shown = selected ? personOption(selected) : choices.find((choice) => choice.value === value)?.label ?? '';

  // Klick außerhalb schließt die Liste – ohne das bliebe sie beim Wechsel in ein anderes Feld offen.
  useEffect(() => {
    if (!open) return;
    const onDown = (event: globalThis.MouseEvent) => {
      if (!boxRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  const choose = (next: string) => { onChange(next); setOpen(false); setQuery(''); };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      // Ohne das schlösse Escape den ganzen Bearbeitungsdialog samt Eingaben – gemeint ist
      // aber nur die Auswahlliste.
      event.stopPropagation();
      setOpen(false);
      setQuery('');
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((current) => Math.max(0, Math.min(entries.length - 1, current + step)));
      return;
    }
    if (event.key === 'Enter' && entries[active]) { event.preventDefault(); choose(entries[active].value); }
  };

  return <div ref={boxRef} className="relative">
    <button
      type="button" id={id} aria-label={label} aria-expanded={open}
      onClick={() => { setOpen((current) => !current); setQuery(''); setActive(0); }}
      className="flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-[#dce7e0] bg-transparent px-3 text-left text-sm outline-none focus:border-[#4d7c6b] focus:ring-3 focus:ring-[#4d7c6b]/15"
    >
      <span className={`truncate ${shown ? '' : 'text-muted-foreground'}`}>{shown || choices[0]?.label}</span>
      <ChevronDown className="size-4 shrink-0 text-[#7d918a]" />
    </button>

    {open && <div className="absolute z-50 mt-1 w-full rounded-xl border border-[#dce7e0] bg-white p-1 shadow-lg">
      <div className="relative mb-1">
        <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-[#80928a]" />
        <input
          autoFocus value={query} onKeyDown={onKeyDown}
          onChange={(event) => { setQuery(event.target.value); setActive(0); }}
          placeholder="Vor-, Nach- oder Geburtsname …" aria-label={`${label} suchen`}
          className="h-9 w-full rounded-lg border border-[#e7eee9] bg-[#f8faf9] pl-8 pr-2 text-sm outline-none focus:border-[#4d7c6b]"
        />
      </div>
      <div className="max-h-64 overflow-y-auto">
        {entries.length
          ? entries.map((entry, index) => <button
            key={entry.value} type="button" onMouseEnter={() => setActive(index)} onClick={() => choose(entry.value)}
            className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm ${index === active ? 'bg-[#eef4f0]' : ''}`}
          >
            <Check className={`size-4 shrink-0 ${entry.value === value ? 'text-[#2f6b58]' : 'invisible'}`} />
            <span className="truncate">{entry.label}</span>
          </button>)
          : <p className="px-2.5 py-3 text-sm text-[#71877e]">Keine Person gefunden.</p>}
      </div>
    </div>}
  </div>;
}
