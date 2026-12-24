'use client';

import { useState } from 'react';
import { CalendarDays, ExternalLink, FileSearch, Heart, Hourglass, MapPin, Pencil, Trash2, TriangleAlert, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DocumentViewer } from '@/components/document-viewer';
import { DocumentsPanel } from '@/components/documents-panel';
import { formatDate, type AgeInfo } from '@/lib/age';
import type { PersonIssue } from '@/lib/checks';
import { useDocuments } from '@/lib/client/use-documents';
import { marriageFacts } from '@/lib/marriage-facts';
import { fullName } from '@/lib/person-format';
import type { DocumentType, MarriageOf, Person } from '@/lib/types';

type Props = {
  person: Person;
  byId: Map<string, Person>;
  childPeople: Person[];
  marriages: MarriageOf[];
  age?: AgeInfo;
  /** Plausibilitätsbefunde zu dieser Person – rot hervorgehoben, sofern vorhanden. */
  issues?: PersonIssue[];
  /** Ohne Bearbeitungsrecht entfallen Bearbeiten, Löschen und das Urkundenfeld. */
  canEdit: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onClose: () => void;
  onSelect: (id: string) => void;
  onNotice: (message: string) => void;
  /** Nach Änderungen an Urkunden – der Stammbaum lädt dann seine Verweise neu. */
  onDocumentsChanged?: () => void;
};

function Detail({ label, value }: { label: string; value: string }) {
  return <div><dt className="text-[#91afa3]">{label}</dt><dd className="mt-1 whitespace-pre-line text-base leading-relaxed">{value}</dd></div>;
}

/** Ortsangaben sind Freitext („Bergweg 12"); die Kartensuche kommt damit besser zurecht als eine Koordinate. */
const mapsUrl = (place: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`;

function PlaceLink({ place }: { place: string }) {
  return <a href={mapsUrl(place)} target="_blank" rel="noreferrer" title={`${place} auf Google Maps`} className="group inline-flex items-center gap-1 underline decoration-dotted decoration-[#7ea595] underline-offset-4 hover:decoration-solid">
    {place}<MapPin className="size-3.5 shrink-0 text-[#a9d7c4] opacity-70 group-hover:opacity-100" />
  </a>;
}

/** Zeile mit einem Ort, der sich auf der Karte öffnen lässt. */
function PlaceDetail({ label, date, place }: { label: string; date?: string; place?: string }) {
  return <div>
    <dt className="text-[#91afa3]">{label}</dt>
    <dd className="mt-1 text-base leading-relaxed">
      {date}{date && place ? ' · ' : ''}{place ? <PlaceLink place={place} /> : null}
    </dd>
  </div>;
}

/** Name einer verwandten Person als Sprungmarke – oder der Vermerk, dass sie unbekannt ist. */
function PersonLink({ id, unknown, byId, onSelect }: { id?: string; unknown?: boolean; byId: Map<string, Person>; onSelect: (id: string) => void }) {
  const target = id ? byId.get(id) : undefined;
  if (!target) return unknown ? <span className="italic text-[#9fc4b6]">Unbekannt</span> : <>Nicht eingetragen</>;
  return <button type="button" onClick={() => onSelect(target.id)} className="text-left hover:underline">{fullName(target)}</button>;
}

export function PersonDetails({ person, byId, childPeople, marriages, age, issues, canEdit, onEdit, onDelete, onClose, onSelect, onNotice, onDocumentsChanged }: Props) {
  const { documents, setDocuments } = useDocuments(person.id);
  const [viewer, setViewer] = useState<{ documentId: string; fileIndex: number } | null>(null);
  const link = (id?: string, unknown?: boolean) => <PersonLink id={id} unknown={unknown} byId={byId} onSelect={onSelect} />;

  /** Passende Urkunde zu einem Datum: Seiten → Betrachter, sonst Quellenlink im neuen Tab. */
  const recordFor = (...types: DocumentType[]) =>
    types.map((type) => documents.find((entry) => entry.documentType === type && (entry.files.length || entry.sourceUrl))).find(Boolean);
  const openRecord = (...types: DocumentType[]) => {
    const match = recordFor(...types);
    if (!match) return;
    if (match.files.length) setViewer({ documentId: match.id, fileIndex: 0 });
    else if (match.sourceUrl) window.open(match.sourceUrl, '_blank', 'noopener');
  };

  /** Datumsangabe, die bei vorhandener Urkunde den Betrachter oder die Online-Quelle öffnet. */
  const dateLine = (text: string, types: DocumentType[]) => {
    const match = recordFor(...types);
    if (!match) return <span>{text}</span>;
    const online = !match.files.length;
    return <button type="button" onClick={() => openRecord(...types)} title={online ? 'Online-Quelle öffnen' : 'Urkunde ansehen'} className="group inline-flex items-center gap-1.5 rounded px-1 -mx-1 text-left underline decoration-dotted decoration-[#7ea595] underline-offset-4 hover:bg-white/10">
      <span>{text}</span>{online ? <ExternalLink className="size-3.5 text-[#a9d7c4] opacity-70 group-hover:opacity-100" /> : <FileSearch className="size-3.5 text-[#a9d7c4] opacity-70 group-hover:opacity-100" />}
    </button>;
  };

  return <aside className="self-start rounded-[26px] border border-[#dce7e0] bg-[#123f34] p-6 text-white shadow-[0_18px_60px_rgba(18,63,52,.18)] lg:sticky lg:top-24">
    <div className="mb-6 flex items-center justify-between">
      <span className="text-sm font-medium text-[#b9d5ca]">Personendetails</span>
      <div className="flex gap-1">
        {canEdit && <Button size="icon-sm" variant="ghost" className="text-white hover:bg-white/10 hover:text-white" onClick={onEdit} aria-label="Person bearbeiten"><Pencil /></Button>}
        {canEdit && <Button size="icon-sm" variant="ghost" className="text-[#ffc6c9] hover:bg-white/10 hover:text-white" onClick={onDelete} aria-label="Person löschen"><Trash2 /></Button>}
        <Button size="icon-sm" variant="ghost" className="text-white hover:bg-white/10 hover:text-white" onClick={onClose} aria-label="Detailansicht schließen"><X /></Button>
      </div>
    </div>
    <h2 className="font-serif text-3xl font-semibold">{fullName(person)}{person.nameSuffix && <span className="ml-2 text-xl font-normal text-[#b9d5ca]">{person.nameSuffix}</span>}</h2>
    {person.birthName && <p className="mt-1 italic text-[#9fc4b6]">geb. {person.birthName}</p>}
    <p className="mt-2 flex items-center gap-2 text-[#b9d5ca]">
      <CalendarDays className="size-4 shrink-0" />
      <span className="flex flex-wrap items-center gap-x-1">
        {dateLine(formatDate(person.birthDate, undefined, person.birthDateUncertain), ['geburtsurkunde'])}
        {person.deathDate && <><span>–</span>{dateLine(formatDate(person.deathDate, undefined, person.deathDateUncertain), ['sterbeurkunde'])}</>}
      </span>
    </p>
    <p className="mt-2 flex items-center gap-2 text-[#b9d5ca]"><Hourglass className="size-4" />{age?.label ?? 'Nicht berechenbar'}{age?.approximate && age.years !== null ? <span className="text-xs text-[#7ea595]">unvollständiges Datum</span> : null}</p>
    {person.birthPlace && <p className="mt-2 flex items-center gap-2 text-[#b9d5ca]"><MapPin className="size-4 shrink-0" /><PlaceLink place={person.birthPlace} /></p>}

    {issues?.length ? <div className="mt-5 rounded-xl border border-[#f0a9a4] bg-[#5c1f1a] p-3 text-sm">
      <p className="flex items-center gap-2 font-semibold text-[#ffd3cf]"><TriangleAlert className="size-4 shrink-0" />{issues.length === 1 ? 'Angabe prüfen' : 'Angaben prüfen'}</p>
      <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[#ffd3cf]">{issues.map((issue) => <li key={issue.rule + issue.text}>{issue.text}</li>)}</ul>
    </div> : null}

    <dl className="mt-7 space-y-5 border-t border-white/15 pt-6 text-sm">
      <div><dt className="text-[#91afa3]">Mutter</dt><dd className="mt-1 text-base leading-relaxed">{link(person.motherId, person.motherUnknown)}</dd></div>
      <div><dt className="text-[#91afa3]">Vater</dt><dd className="mt-1 text-base leading-relaxed">{link(person.fatherId, person.fatherUnknown)}</dd></div>
      <div><dt className="text-[#91afa3]">Kinder</dt><dd className="mt-1 text-base leading-relaxed">{childPeople.length ? childPeople.map((child, index) => <span key={child.id}>{index > 0 && ', '}{link(child.id)}</span>) : 'Keine eingetragen'}</dd></div>
      {person.legitimacy && <Detail label="Geburt" value={person.legitimacy === 'unehelich' ? 'unehelich' : 'ehelich'} />}
      {person.residence && <PlaceDetail label="Wohnort" place={person.residence} />}
      {(person.deathDate || person.deathPlace) && <PlaceDetail label="Gestorben" date={person.deathDate ? formatDate(person.deathDate, undefined, person.deathDateUncertain) : ''} place={person.deathPlace} />}
      <Detail label="Beruf" value={person.occupation || 'Nicht eingetragen'} />
      {person.notes && <Detail label="Notizen" value={person.notes} />}
      {person.sources && <Detail label="Quellen" value={person.sources} />}
    </dl>

    <div className="mt-7 border-t border-white/15 pt-6">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="flex items-center gap-2 font-medium"><Heart className="size-4 text-[#e8b6b8]" />Ehen</h3>
        <span className="text-xs text-[#91afa3]">{marriages.length || 'keine'}</span>
      </div>
      {marriages.length ? <ol className="space-y-2">
        {marriages.map((marriage, index) => <li key={marriage.id} className="rounded-xl border border-white/15 bg-white/8 p-3">
          <span className="font-medium">{marriages.length > 1 && <span className="mr-1.5 text-[#91afa3]">{index + 1}.</span>}{link(marriage.partnerId)}</span>
          <p className="mt-1 text-sm text-[#b9d5ca]">⚭ {dateLine(marriage.marriageDate ? formatDate(marriage.marriageDate, undefined, marriage.marriageDateUncertain) : 'Datum nicht eingetragen', ['heiratsurkunde'])}{marriage.place ? <> · <PlaceLink place={marriage.place} /></> : null}</p>
          {marriage.divorceDate && <p className="text-sm text-[#e2b9bb]">⚯ geschieden {formatDate(marriage.divorceDate)}</p>}
          {(() => {
            const facts = marriageFacts(marriage, [person, byId.get(marriage.partnerId)]);
            if (!facts.agesAtWedding.length && !facts.duration) return null;
            return <dl className="mt-2 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
              {facts.agesAtWedding.length > 0 && <div>
                <dt className="text-[#91afa3]">Alter bei der Trauung</dt>
                <dd className="text-[#dcece5]">{facts.agesAtWedding.map((entry) => `${entry.name} ${entry.approximate ? 'ca. ' : ''}${entry.years}`).join(', ')}</dd>
              </div>}
              {facts.duration && <div>
                <dt className="text-[#91afa3]">Dauer der Ehe</dt>
                <dd className="text-[#dcece5]">{facts.duration.approximate ? 'ca. ' : ''}{facts.duration.years} {facts.duration.years === 1 ? 'Jahr' : 'Jahre'}{facts.duration.until === 'heute' ? ' (fortlaufend)' : facts.duration.until === 'scheidung' ? ' bis zur Scheidung' : ' bis zum Tod'}</dd>
              </div>}
            </dl>;
          })()}
          {marriage.sourceUrl && <a href={marriage.sourceUrl} target="_blank" rel="noreferrer" className="mt-1 inline-flex min-w-0 max-w-full items-center gap-1 text-sm text-[#a9d7c4] hover:underline">
            <ExternalLink className="size-3.5 shrink-0" /><span className="truncate">Ehebuch: {marriage.sourceUrl.replace(/^https?:\/\/(www\.)?/, '')}</span>
          </a>}
          {marriage.notes && <p className="mt-1 text-sm text-[#9db8ae]">{marriage.notes}</p>}
        </li>)}
      </ol> : <p className="rounded-xl border border-dashed border-white/15 p-3 text-sm text-[#9db8ae]">Keine Ehe hinterlegt.</p>}
    </div>

    <DocumentsPanel canEdit={canEdit} personId={person.id} documents={documents} setDocuments={setDocuments} onOpen={(documentId, fileIndex) => setViewer({ documentId, fileIndex })} onChanged={onDocumentsChanged} onNotice={onNotice} />

    {canEdit && <Button className="mt-8 w-full bg-white text-[#123f34] hover:bg-[#eaf3ee]" onClick={onEdit}><Pencil />Details bearbeiten</Button>}

    {viewer && documents.some((entry) => entry.id === viewer.documentId && entry.files.length) && <DocumentViewer person={person} documents={documents.filter((entry) => entry.files.length)} documentId={viewer.documentId} fileIndex={viewer.fileIndex} onClose={() => setViewer(null)} />}
  </aside>;
}
