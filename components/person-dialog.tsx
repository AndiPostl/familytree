'use client';

import type { ReactNode, SyntheticEvent } from 'react';
import { AlertTriangle, Heart, Hourglass, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { RecordField, type RecordDraft } from '@/components/record-field';
import { PersonPicker } from '@/components/person-picker';
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';
import { calculateAge, isValidDateInput } from '@/lib/age';
import { GENDER_LABELS, LEGITIMACIES, type Gender, type Legitimacy, type MarriageDraft, type Person, type PersonInput } from '@/lib/types';

export function FieldLabel({ children, required, htmlFor }: { children: ReactNode; required?: boolean; htmlFor: string }) {
  return <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-[#39584d]">{children}{required && <span className="text-[#b24d57]"> *</span>}</label>;
}

const UNKNOWN_LABEL = 'Unbekannt (ausdrücklich vermerkt)';

/**
 * Auswahl eines Elternteils mit drei Zuständen: nicht eingetragen, ausdrücklich unbekannt
 * (etwa bei unehelicher Geburt) oder eine konkrete Person.
 */
type RelationProps = {
  value?: string;
  onChange: (next: { id: string; unknown: boolean }) => void;
  people: Person[];
  editingId: string | null;
  placeholder: string;
  label: string;
  id: string;
  /** Nur für Eltern: Der Zustand „ausdrücklich unbekannt“ steht zur Wahl. */
  allowUnknown?: boolean;
  unknown?: boolean;
};

function RelationSelect({ value, unknown, onChange, people, editingId, placeholder, label, id, allowUnknown }: RelationProps) {
  const shown = people.find((person) => person.id === value);
  const options = people.filter((person) => person.id !== editingId);
  const current = shown ? shown.id : unknown && allowUnknown ? 'unknown' : 'none';
  const choices = [{ value: 'none', label: placeholder }, ...(allowUnknown ? [{ value: 'unknown', label: UNKNOWN_LABEL }] : [])];
  return <PersonPicker
    id={id} label={label} value={current} people={options} choices={choices}
    onChange={(next) => onChange(next === 'none' ? { id: '', unknown: false } : next === 'unknown' ? { id: '', unknown: true } : { id: next, unknown: false })}
  />;
}

const TEXTAREA = 'min-h-20 w-full rounded-xl border border-[#dce7e0] bg-transparent p-3 text-sm outline-none focus:border-[#4d7c6b] focus:ring-3 focus:ring-[#4d7c6b]/15';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  form: PersonInput;
  setField: <K extends keyof PersonInput>(key: K, value: PersonInput[K]) => void;
  people: Person[];
  editingId: string | null;
  onSubmit: (event: SyntheticEvent<HTMLFormElement>) => void;
  marriageDrafts: MarriageDraft[];
  setMarriageDrafts: (update: (current: MarriageDraft[]) => MarriageDraft[]) => void;
  /** Geburts- und Sterbeurkunde direkt im Formular – Link und noch nicht hochgeladene Seiten. */
  records: { geburtsurkunde: RecordDraft; sterbeurkunde: RecordDraft };
  setRecord: (type: 'geburtsurkunde' | 'sterbeurkunde', patch: Partial<RecordDraft>) => void;
  error: string;
  /** Das Speichern läuft – ein zweiter Klick darf es nicht noch einmal auslösen. */
  busy?: boolean;
};

/** Häkchen „unklar" neben einem Datum – gesetzt erscheint das Datum überall als „1961 ?". */
function UncertainBox({ id, checked, onChange }: { id: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <label htmlFor={id} className="mt-1.5 flex w-fit cursor-pointer items-center gap-1.5 text-xs text-[#5f766c]">
    <Checkbox id={id} checked={checked} aria-label="Datum unklar" onCheckedChange={(value) => onChange(value === true)} />
    unklar – wird als „?“ angezeigt
  </label>;
}

export function PersonDialog({ open, onOpenChange, form, setField, people, editingId, onSubmit, marriageDrafts, setMarriageDrafts, records, setRecord, error, busy }: Props) {
  const age = calculateAge(form.birthDate, form.deathDate);
  const updateMarriage = (index: number, patch: Partial<MarriageDraft>) =>
    setMarriageDrafts((current) => current.map((entry, position) => position === index ? { ...entry, ...patch } : entry));
  const dateInput = (id: string, key: 'birthDate' | 'deathDate', placeholder = 'TT.MM.JJJJ oder JJJJ') =>
    <Input id={id} value={form[key] ?? ''} onChange={(event) => setField(key, event.target.value)} placeholder={placeholder} className="h-10" aria-invalid={!isValidDateInput(form[key])} />;
  const textInput = (id: string, key: 'firstName' | 'lastName' | 'birthName' | 'nameSuffix' | 'birthPlace' | 'residence' | 'deathPlace' | 'occupation', placeholder?: string, required?: boolean) =>
    <Input id={id} required={required} value={form[key] ?? ''} onChange={(event) => setField(key, event.target.value)} placeholder={placeholder} className="h-10" />;

  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
    <DialogHeader><DialogTitle className="font-serif text-2xl">{editingId ? 'Person bearbeiten' : 'Person anlegen'}</DialogTitle><DialogDescription>Grunddaten, Ehen und familiäre Beziehungen werden zentral in der lokalen App gespeichert.</DialogDescription></DialogHeader>
    <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
      <div><FieldLabel htmlFor="first-name" required>Vorname</FieldLabel>{textInput('first-name', 'firstName', undefined, true)}</div>
      <div><FieldLabel htmlFor="last-name" required>Nachname</FieldLabel>{textInput('last-name', 'lastName', undefined, true)}</div>
      <div><FieldLabel htmlFor="birth-name">Geburtsname</FieldLabel>{textInput('birth-name', 'birthName', 'Name vor der Eheschließung')}</div>
      <div><FieldLabel htmlFor="gender-select">Geschlecht</FieldLabel>
        <Select value={form.gender} onValueChange={(value) => setField('gender', value as Gender)}>
          <SelectTrigger id="gender-select" aria-label="Geschlecht" className="h-10 w-full"><span>{GENDER_LABELS[form.gender]}</span></SelectTrigger>
          <SelectContent>{(Object.keys(GENDER_LABELS) as Gender[]).map((gender) => <SelectItem key={gender} value={gender}>{GENDER_LABELS[gender]}</SelectItem>)}</SelectContent>
        </Select>
      </div>

      <div><FieldLabel htmlFor="name-suffix">Namenszusatz</FieldLabel>{textInput('name-suffix', 'nameSuffix', 'z. B. sen., jun., vulgo … – nicht im Stammbaum')}</div>
      <div><FieldLabel htmlFor="legitimacy-select">Geburt</FieldLabel>
        <Select value={form.legitimacy ?? 'none'} onValueChange={(value) => setField('legitimacy', value === 'none' ? undefined : value as Legitimacy)}>
          <SelectTrigger id="legitimacy-select" aria-label="Ehelich oder unehelich" className="h-10 w-full"><span className={form.legitimacy ? '' : 'text-muted-foreground'}>{form.legitimacy ?? 'Nicht angegeben'}</span></SelectTrigger>
          <SelectContent><SelectItem value="none">Nicht angegeben</SelectItem>{LEGITIMACIES.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div>
        <FieldLabel htmlFor="birth-date">Geburtsdatum</FieldLabel>{dateInput('birth-date', 'birthDate')}
        <UncertainBox id="birth-date-uncertain" checked={Boolean(form.birthDateUncertain)} onChange={(value) => setField('birthDateUncertain', value || undefined)} />
      </div>
      <div><FieldLabel htmlFor="birth-place">Geburtsort</FieldLabel>{textInput('birth-place', 'birthPlace')}</div>
      <div className="sm:col-span-2"><RecordField id="geburtsurkunde" label="Geburtsurkunde" draft={records.geburtsurkunde} onChange={(patch) => setRecord('geburtsurkunde', patch)} /></div>

      <div><FieldLabel htmlFor="residence">Wohnort</FieldLabel>{textInput('residence', 'residence', 'z. B. Bergweg 12')}</div>

      <div>
        <FieldLabel htmlFor="death-date">Sterbedatum</FieldLabel>{dateInput('death-date', 'deathDate')}
        <UncertainBox id="death-date-uncertain" checked={Boolean(form.deathDateUncertain)} onChange={(value) => setField('deathDateUncertain', value || undefined)} />
      </div>
      <div><FieldLabel htmlFor="death-place">Sterbeort</FieldLabel>{textInput('death-place', 'deathPlace')}</div>
      <div className="sm:col-span-2"><RecordField id="sterbeurkunde" label="Sterbeurkunde" draft={records.sterbeurkunde} onChange={(patch) => setRecord('sterbeurkunde', patch)} /></div>
      <div><FieldLabel htmlFor="occupation">Beruf</FieldLabel>{textInput('occupation', 'occupation')}</div>
      <div className="flex items-center gap-2 rounded-xl bg-[#f3f7f4] px-3 py-2.5 text-sm text-[#39584d] sm:col-span-2"><Hourglass className="size-4 shrink-0 text-[#5c8a78]" /><span>Alter: <strong className="font-semibold">{age.label}</strong>{age.approximate && age.years !== null ? ' · gerundet' : ''}</span></div>

      <div><FieldLabel htmlFor="father-select">Vater</FieldLabel><RelationSelect id="father-select" label="Vater" allowUnknown value={form.fatherId} unknown={form.fatherUnknown} onChange={(next) => { setField('fatherId', next.id); setField('fatherUnknown', next.unknown || undefined); }} people={people} editingId={editingId} placeholder="Nicht eingetragen" /></div>
      <div><FieldLabel htmlFor="mother-select">Mutter</FieldLabel><RelationSelect id="mother-select" label="Mutter" allowUnknown value={form.motherId} unknown={form.motherUnknown} onChange={(next) => { setField('motherId', next.id); setField('motherUnknown', next.unknown || undefined); }} people={people} editingId={editingId} placeholder="Nicht eingetragen" /></div>

      <div className="rounded-2xl border border-[#dce7e0] bg-[#f8faf9] p-4 sm:col-span-2">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-2 text-sm font-medium text-[#39584d]"><Heart className="size-4 text-[#b9787e]" />Ehen und Partnerschaften</span>
          <Button type="button" size="sm" variant="outline" className="border-[#d6e2dc] bg-white" onClick={() => setMarriageDrafts((current) => [...current, { id: crypto.randomUUID(), partnerId: '', marriageDate: '', divorceDate: '', place: '', sourceUrl: '', notes: '' }])}><Plus />Ehe hinzufügen</Button>
        </div>
        {!marriageDrafts.length
          ? <p className="rounded-xl border border-dashed border-[#cdded5] p-3 text-sm text-[#71877e]">Noch keine Ehe eingetragen. Es können beliebig viele Ehen erfasst werden.</p>
          : <div className="grid gap-3">
            {marriageDrafts.map((entry, index) => <div key={entry.id ?? index} className="grid gap-3 rounded-xl border border-[#dce7e0] bg-white p-3 sm:grid-cols-2">
              <div className="flex items-center justify-between sm:col-span-2">
                <span className="text-sm font-semibold text-[#39584d]">{index + 1}. Ehe</span>
                <Button type="button" size="icon-sm" variant="ghost" className="text-[#a2555d] hover:text-[#8f3f47]" aria-label={`${index + 1}. Ehe entfernen`} onClick={() => setMarriageDrafts((current) => current.filter((_, position) => position !== index))}><Trash2 /></Button>
              </div>
              <div className="sm:col-span-2">
                <FieldLabel htmlFor={`marriage-partner-${index}`} required>Ehepartner/in</FieldLabel>
                <RelationSelect id={`marriage-partner-${index}`} label="Ehepartner/in" value={entry.partnerId} onChange={(next) => updateMarriage(index, { partnerId: next.id })} people={people} editingId={editingId} placeholder="Person auswählen" />
              </div>
              <div>
                <FieldLabel htmlFor={`marriage-date-${index}`}>Datum der Eheschließung</FieldLabel>
                <Input id={`marriage-date-${index}`} value={entry.marriageDate ?? ''} onChange={(event) => updateMarriage(index, { marriageDate: event.target.value })} placeholder="TT.MM.JJJJ oder JJJJ" className="h-10" aria-invalid={!isValidDateInput(entry.marriageDate)} />
                <UncertainBox id={`marriage-date-uncertain-${index}`} checked={Boolean(entry.marriageDateUncertain)} onChange={(value) => updateMarriage(index, { marriageDateUncertain: value || undefined })} />
              </div>
              <div>
                <FieldLabel htmlFor={`divorce-date-${index}`}>Ende der Ehe</FieldLabel>
                <Input id={`divorce-date-${index}`} value={entry.divorceDate ?? ''} onChange={(event) => updateMarriage(index, { divorceDate: event.target.value })} placeholder="Scheidung, optional" className="h-10" aria-invalid={!isValidDateInput(entry.divorceDate)} />
              </div>
              <div className="sm:col-span-2">
                <FieldLabel htmlFor={`marriage-place-${index}`}>Ort der Trauung</FieldLabel>
                <Input id={`marriage-place-${index}`} value={entry.place ?? ''} onChange={(event) => updateMarriage(index, { place: event.target.value })} className="h-10" />
              </div>
              <div className="sm:col-span-2">
                <FieldLabel htmlFor={`marriage-source-${index}`}>Link ins Ehebuch</FieldLabel>
                <Input
                  id={`marriage-source-${index}`} type="url" value={entry.sourceUrl ?? ''} className="h-10"
                  onChange={(event) => updateMarriage(index, { sourceUrl: event.target.value })}
                  placeholder="https://data.matricula-online.eu/…"
                />
                <p className="mt-1 text-xs text-[#71877e]">Trauungsmatrik online, z. B. bei Matricula. Der Link öffnet sich im Stammbaum über dem Ehezeichen.</p>
              </div>
            </div>)}
          </div>}
      </div>

      <div className="sm:col-span-2"><FieldLabel htmlFor="notes">Notizen</FieldLabel><textarea id="notes" value={form.notes ?? ''} onChange={(event) => setField('notes', event.target.value)} className={TEXTAREA} /></div>
      <div className="sm:col-span-2"><FieldLabel htmlFor="sources">Quellen</FieldLabel><textarea id="sources" value={form.sources ?? ''} onChange={(event) => setField('sources', event.target.value)} placeholder="z. B. Pfarrmatrik Musterdorf, Taufbuch III, S. 42" className={TEXTAREA} /></div>

      {error && <div className="flex gap-3 rounded-xl border border-[#efc9cc] bg-[#fff4f4] p-3 text-sm text-[#8f3f47] sm:col-span-2"><AlertTriangle className="mt-0.5 size-4 shrink-0" />{error}</div>}
      <DialogFooter className="sm:col-span-2"><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Abbrechen</Button><Button type="submit" disabled={busy} className="bg-[#124a3b] hover:bg-[#0c382d]">{busy ? 'Wird gespeichert …' : editingId ? 'Änderungen speichern' : 'Person anlegen'}</Button></DialogFooter>
    </form>
  </DialogContent></Dialog>;
}
