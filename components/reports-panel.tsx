'use client';

import { useMemo, useState } from 'react';
import { MapPin, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { fullName, life } from '@/lib/person-format';
import { firstNameFrequency, peopleByPlace } from '@/lib/reports';
import type { Marriage, Person } from '@/lib/types';

type Props = {
  people: Person[];
  marriages: Marriage[];
  /** Klick auf eine Person wählt sie aus und wechselt zum Stammbaum. */
  onSelect: (id: string) => void;
};

const SHOW_FIRST = 15;

/** Zwei Auswertungen: die häufigsten Vornamen und alle Personen je Ort. */
export function ReportsPanel({ people, marriages, onSelect }: Props) {
  const names = useMemo(() => firstNameFrequency(people), [people]);
  const places = useMemo(() => peopleByPlace(people, marriages), [people, marriages]);
  const [allNames, setAllNames] = useState(false);
  const [placeKey, setPlaceKey] = useState('');
  const selectedPlace = places.find((entry) => entry.place === placeKey) ?? places[0];

  return <div className="grid gap-8 p-4 sm:p-6 lg:grid-cols-2">
    <section>
      <h2 className="flex items-center gap-2 font-serif text-2xl font-semibold text-[#123f34]"><Users className="size-5 text-[#5c8a78]" />Häufigste Vornamen</h2>
      <p className="mt-1 text-sm text-[#5f766c]">Gezählt wird der Rufname – das erste Wort im Vornamensfeld. Schreibvarianten mit und ohne Akzent fallen zusammen.</p>
      {names.length === 0
        ? <p className="mt-4 text-sm text-[#71877e]">Noch keine Personen erfasst.</p>
        : <>
          <Table className="mt-4">
            <TableHeader><TableRow><TableHead>Vorname</TableHead><TableHead className="text-right">Personen</TableHead><TableHead className="text-right">Anteil</TableHead></TableRow></TableHeader>
            <TableBody>
              {(allNames ? names : names.slice(0, SHOW_FIRST)).map((entry, index) => <TableRow key={entry.name}>
                <TableCell className="font-medium"><span className="mr-2 inline-block w-6 text-right text-xs text-[#8a9c94]">{index + 1}.</span>{entry.name}</TableCell>
                <TableCell className="text-right">{entry.count}</TableCell>
                <TableCell className="text-right text-[#71877e]">{(entry.share * 100).toFixed(1).replace('.', ',')} %</TableCell>
              </TableRow>)}
            </TableBody>
          </Table>
          {names.length > SHOW_FIRST && <Button variant="outline" className="mt-3 border-[#d6e2dc]" onClick={() => setAllNames((current) => !current)}>
            {allNames ? `Nur die ersten ${SHOW_FIRST} zeigen` : `Alle ${names.length} Vornamen zeigen`}
          </Button>}
        </>}
    </section>

    <section>
      <h2 className="flex items-center gap-2 font-serif text-2xl font-semibold text-[#123f34]"><MapPin className="size-5 text-[#5c8a78]" />Personen je Ort</h2>
      <p className="mt-1 text-sm text-[#5f766c]">Als Geburts-, Wohn-, Sterbe- oder Trauungsort. Ein Klick auf eine Person öffnet sie im Stammbaum.</p>
      {places.length === 0
        ? <p className="mt-4 text-sm text-[#71877e]">Noch keine Orte erfasst.</p>
        : <>
          <div className="mt-4">
            <label htmlFor="report-place" className="mb-1.5 block text-sm font-medium text-[#39584d]">Ort</label>
            <Select value={selectedPlace?.place ?? ''} onValueChange={(value) => setPlaceKey(String(value))}>
              <SelectTrigger id="report-place" aria-label="Ort wählen" className="h-10 w-full"><span>{selectedPlace ? `${selectedPlace.place} (${selectedPlace.people.length})` : 'Ort wählen'}</span></SelectTrigger>
              <SelectContent>{places.map((entry) => <SelectItem key={entry.place} value={entry.place}>{entry.place} ({entry.people.length})</SelectItem>)}</SelectContent>
            </Select>
          </div>
          {selectedPlace && <ul className="mt-4 grid gap-1.5">
            {selectedPlace.people.map(({ person, roles }) => <li key={person.id}>
              <button
                type="button" onClick={() => onSelect(person.id)} aria-label={`${fullName(person)} – ${roles.join(', ')}`}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#dce7e0] px-3 py-2 text-left hover:bg-[#f3f7f4]"
              >
                <span className="min-w-0">
                  <span className="block font-medium">{fullName(person)}</span>
                  <span className="block text-sm text-[#71877e]">{life(person)}</span>
                </span>
                <span className="shrink-0 text-right text-xs text-[#2f6b58]">{roles.join(' · ')}</span>
              </button>
            </li>)}
          </ul>}
        </>}
    </section>
  </div>;
}
