'use client';

// Vorschaubilder sind hochgeladene Scans aus der eigenen API – siehe document-viewer.tsx.
// oxlint-disable nextjs/no-img-element
// Die Eingabefelder entstehen erst durch den Klick auf „Umbenennen“ bzw. „Link bearbeiten“;
// ohne autoFocus müsste man ein zweites Mal klicken.
// oxlint-disable jsx-a11y/no-autofocus

import { DragEvent, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, FileText, ImagePlus, Link2, LoaderCircle, Pencil, Trash2, Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';
import { addDocumentFiles, createDocument, deleteDocument, deleteDocumentFile, updateDocument } from '@/lib/client/documents';
import { DOCUMENT_LABELS, DOCUMENT_TYPES, type DocumentType, type PersonDocument } from '@/lib/types';

type Props = {
  personId: string;
  documents: PersonDocument[];
  setDocuments: (update: (current: PersonDocument[]) => PersonDocument[]) => void;
  /** Öffnet den Betrachter bei einer bestimmten Seite. */
  onOpen: (documentId: string, fileIndex: number) => void;
  /** Wird nach jeder Änderung aufgerufen, damit die Stammbaumkarten ihre Verweise aktualisieren. */
  onChanged?: () => void;
  onNotice: (message: string) => void;
  /** Ohne Bearbeitungsrecht bleiben Ablagefeld, Umbenennen und Löschen aus – Ansehen geht weiter. */
  canEdit: boolean;
};

const ACCEPTED = (file: File) => file.type.startsWith('image/') || file.type === 'application/pdf';
const MATRICULA = 'https://data.matricula-online.eu/';

/** Urkunden einer Person – jede kann aus Seiten (Fotos/PDF), einem Quellenlink oder beidem bestehen. */
export function DocumentsPanel({ personId, documents, setDocuments, onOpen, onChanged, onNotice, canEdit }: Props) {
  const [documentType, setDocumentType] = useState<DocumentType>('geburtsurkunde');
  const [title, setTitle] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [dropTarget, setDropTarget] = useState<string | null>(null); // 'new' oder Urkunden-ID
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);
  const [editingLink, setEditingLink] = useState<{ id: string; url: string } | null>(null);
  const dragDepth = useRef(0);

  const run = async (work: () => Promise<string>) => {
    setBusy(true);
    try {
      onNotice(await work());
      onChanged?.();
    } catch (error) {
      onNotice(error instanceof Error ? error.message : 'Die Urkunde konnte nicht gespeichert werden.');
    } finally {
      setBusy(false);
    }
  };

  const filesFrom = (list: FileList | File[] | null | undefined) => {
    const files = [...(list ?? [])].filter(ACCEPTED);
    if (!files.length) onNotice('Nur Bilder und PDF-Dateien werden unterstützt.');
    return files;
  };

  const replaceDocument = (updated: PersonDocument) => setDocuments((current) => current.map((entry) => entry.id === updated.id ? updated : entry));

  const createNew = (files: File[]) => run(async () => {
    const created = await createDocument(personId, documentType, files, title.trim() || undefined, sourceUrl.trim() || undefined);
    setDocuments((current) => [created, ...current]);
    setTitle(''); setSourceUrl('');
    if (!files.length) return 'Der Quellenlink wurde gespeichert.';
    return files.length === 1 ? 'Die Urkunde wurde gespeichert.' : `Urkunde mit ${files.length} Seiten gespeichert.`;
  });

  const appendTo = (documentId: string, files: File[]) => run(async () => {
    replaceDocument(await addDocumentFiles(documentId, files));
    return `${files.length} ${files.length === 1 ? 'Seite' : 'Seiten'} hinzugefügt.`;
  });

  const removeDocument = (document: PersonDocument) => {
    const what = document.files.length ? `mit ${document.files.length} ${document.files.length === 1 ? 'Seite' : 'Seiten'}` : '(nur Quellenlink)';
    if (!window.confirm(`„${document.title}“ ${what} wirklich löschen?`)) return;
    void run(async () => {
      await deleteDocument(document.id);
      setDocuments((current) => current.filter((entry) => entry.id !== document.id));
      return 'Die Urkunde wurde gelöscht.';
    });
  };

  const removeFile = (document: PersonDocument, fileId: string) => {
    if (!window.confirm('Diese Seite wirklich löschen?')) return;
    void run(async () => {
      const result = await deleteDocumentFile(fileId);
      setDocuments((current) => result.documentDeleted
        ? current.filter((entry) => entry.id !== document.id)
        : current.map((entry) => entry.id === document.id ? { ...entry, files: entry.files.filter((file) => file.id !== fileId) } : entry));
      return result.documentDeleted ? 'Die letzte Seite wurde gelöscht – die Urkunde ist damit entfernt.' : 'Die Seite wurde gelöscht.';
    });
  };

  /** Verschiebt eine Seite um eine Position nach links oder rechts. */
  const moveFile = (document: PersonDocument, index: number, direction: -1 | 1) => {
    const order = document.files.map((file) => file.id);
    const target = index + direction;
    if (target < 0 || target >= order.length) return;
    [order[index], order[target]] = [order[target], order[index]];
    void run(async () => {
      replaceDocument(await updateDocument(document.id, { fileOrder: order }));
      return 'Die Reihenfolge wurde gespeichert.';
    });
  };

  const saveTitle = () => {
    if (!renaming) return;
    const { id, title: next } = renaming;
    setRenaming(null);
    void run(async () => { replaceDocument(await updateDocument(id, { title: next })); return 'Der Titel wurde gespeichert.'; });
  };

  const saveLink = () => {
    if (!editingLink) return;
    const { id, url } = editingLink;
    setEditingLink(null);
    void run(async () => { replaceDocument(await updateDocument(id, { sourceUrl: url.trim() || null })); return url.trim() ? 'Der Quellenlink wurde gespeichert.' : 'Der Quellenlink wurde entfernt.'; });
  };

  const changeType = (id: string, type: DocumentType) => run(async () => {
    replaceDocument(await updateDocument(id, { documentType: type }));
    return 'Die Urkundenart wurde geändert.';
  });

  // Drag & Drop: ganze Zone für neue Urkunden, jede Urkundenkarte für zusätzliche Seiten.
  const dragHandlers = (target: string) => ({
    onDragEnter: (event: DragEvent) => { event.preventDefault(); event.stopPropagation(); dragDepth.current += 1; setDropTarget(target); },
    onDragOver: (event: DragEvent) => { event.preventDefault(); event.stopPropagation(); if (dropTarget !== target) setDropTarget(target); },
    onDragLeave: (event: DragEvent) => { event.preventDefault(); event.stopPropagation(); dragDepth.current = Math.max(0, dragDepth.current - 1); if (dragDepth.current === 0) setDropTarget(null); },
    onDrop: (event: DragEvent) => {
      event.preventDefault(); event.stopPropagation();
      dragDepth.current = 0; setDropTarget(null);
      const files = filesFrom(event.dataTransfer.files);
      if (!files.length) return;
      if (target === 'new') void createNew(files); else void appendTo(target, files);
    },
  });

  const inputClass = 'h-9 border-white/20 bg-white/8 text-white placeholder:text-[#8aa89c]';

  return <div className="mt-7 border-t border-white/15 pt-6">
    <div className="mb-3 flex items-center justify-between">
      <h3 className="font-medium">Urkunden</h3>
      <span className="text-xs text-[#91afa3]">{documents.length ? `${documents.length} · ${documents.reduce((sum, entry) => sum + entry.files.length, 0)} Seiten` : 'keine'}</span>
    </div>

    {/* Neue Urkunde: Art, Titel, Quellenlink – dann Dateien ablegen, auswählen oder nur den Link speichern.
        Betrachter sehen dieses Feld nicht; für sie ist der ganze Bereich reines Ansehen. */}
    {canEdit && <div {...dragHandlers('new')} className={`rounded-2xl border-2 border-dashed p-3 transition ${dropTarget === 'new' ? 'border-[#a9d7c4] bg-white/15' : 'border-white/25 bg-white/5'}`}>
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <Select value={documentType} onValueChange={(value) => setDocumentType(value as DocumentType)}>
          <SelectTrigger aria-label="Urkundenart" className={`w-full ${inputClass}`}><span>{DOCUMENT_LABELS[documentType]}</span></SelectTrigger>
          <SelectContent>{DOCUMENT_TYPES.map((type) => <SelectItem key={type} value={type}>{DOCUMENT_LABELS[type]}</SelectItem>)}</SelectContent>
        </Select>
        <label className="flex h-9 cursor-pointer items-center gap-2 rounded-lg bg-white px-3 text-sm font-medium text-[#123f34] hover:bg-[#eaf3ee]">
          <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif,image/bmp,image/tiff,application/pdf" multiple className="sr-only" disabled={busy} onChange={(event) => { const files = filesFrom(event.target.files); if (files.length) void createNew(files); event.target.value = ''; }} />
          {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Upload className="size-4" />}Auswählen
        </label>
      </div>
      <Input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Titel (optional), z. B. Taufschein 1909" className={`mt-2 ${inputClass}`} />
      <div className="mt-2 flex gap-2">
        <Input value={sourceUrl} onChange={(event) => setSourceUrl(event.target.value)} placeholder="Quellenlink, z. B. Matricula (optional)" aria-label="Quellenlink" className={inputClass} />
        <Button type="button" size="sm" variant="outline" className="h-9 shrink-0 border-white/25 bg-transparent text-white hover:bg-white/10 hover:text-white" disabled={busy || !sourceUrl.trim()} onClick={() => void createNew([])} title="Urkunde nur mit Link anlegen"><Link2 />Nur Link</Button>
      </div>
      <p className="mt-2 text-xs text-[#8aa89c]">Kirchenbücher online: <a href={MATRICULA} target="_blank" rel="noreferrer" className="underline hover:text-white">data.matricula-online.eu</a> – Seite dort suchen, Adresse hier einfügen.</p>
      <p className="mt-3 flex items-center justify-center gap-2 text-center text-sm text-[#b9d5ca]"><ImagePlus className="size-4" />{dropTarget === 'new' ? `Loslassen → neue ${DOCUMENT_LABELS[documentType]}` : 'Fotos oder PDF hierher ziehen – mehrere Dateien ergeben eine Urkunde mit mehreren Seiten'}</p>
    </div>}

    {/* Vorhandene Urkunden */}
    <ul className="mt-3 space-y-2">
      {documents.map((document) => <li key={document.id} {...(canEdit ? dragHandlers(document.id) : {})} className={`rounded-xl border p-3 transition ${dropTarget === document.id ? 'border-[#a9d7c4] bg-white/15' : 'border-white/15 bg-white/8'}`}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            {!canEdit
              ? <span className="block truncate font-medium">{document.title}</span>
              : renaming?.id === document.id
                ? <Input autoFocus value={renaming.title} onChange={(event) => setRenaming({ id: document.id, title: event.target.value })} onBlur={saveTitle} onKeyDown={(event) => { if (event.key === 'Enter') saveTitle(); if (event.key === 'Escape') setRenaming(null); }} className="h-8 border-white/20 bg-white/10 text-white" />
                : <button type="button" onClick={() => setRenaming({ id: document.id, title: document.title })} className="group flex max-w-full items-center gap-1.5 text-left font-medium hover:underline" title="Titel bearbeiten"><span className="truncate">{document.title}</span><Pencil className="size-3 shrink-0 text-[#91afa3] opacity-0 group-hover:opacity-100" /></button>}
            {canEdit
              ? <select value={document.documentType} onChange={(event) => void changeType(document.id, event.target.value as DocumentType)} aria-label="Urkundenart" className="mt-1 rounded bg-transparent text-xs text-[#9db8ae] outline-none hover:text-white">
                {DOCUMENT_TYPES.map((type) => <option key={type} value={type} className="text-[#123f34]">{DOCUMENT_LABELS[type]}</option>)}
              </select>
              : <span className="mt-1 block text-xs text-[#9db8ae]">{DOCUMENT_LABELS[document.documentType]}</span>}
          </div>
          {canEdit && <Button size="icon-sm" variant="ghost" className="shrink-0 text-[#ffc6c9] hover:bg-white/10 hover:text-white" onClick={() => removeDocument(document)} aria-label={`${document.title} löschen`}><Trash2 /></Button>}
        </div>

        {/* Quellenlink anzeigen und – mit Bearbeitungsrecht – ändern */}
        {canEdit && editingLink?.id === document.id
          ? <div className="mt-2 flex gap-2"><Input autoFocus value={editingLink.url} onChange={(event) => setEditingLink({ id: document.id, url: event.target.value })} onKeyDown={(event) => { if (event.key === 'Enter') saveLink(); if (event.key === 'Escape') setEditingLink(null); }} placeholder="https://data.matricula-online.eu/…" className="h-8 border-white/20 bg-white/10 text-white" /><Button size="sm" className="h-8 bg-white text-[#123f34] hover:bg-[#eaf3ee]" onClick={saveLink}>OK</Button></div>
          : (document.sourceUrl || canEdit) && <div className="mt-2 flex items-center gap-2 text-xs">
            {document.sourceUrl
              ? <a href={document.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex min-w-0 items-center gap-1 text-[#a9d7c4] hover:underline"><ExternalLink className="size-3 shrink-0" /><span className="truncate">{document.sourceUrl.replace(/^https?:\/\//, '')}</span></a>
              : <span className="text-[#8aa89c]">kein Quellenlink</span>}
            {canEdit && <button type="button" onClick={() => setEditingLink({ id: document.id, url: document.sourceUrl ?? '' })} className="text-[#91afa3] hover:text-white" title="Quellenlink bearbeiten"><Pencil className="size-3" /></button>}
          </div>}

        <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {document.files.map((file, index) => <div key={file.id} className="group relative shrink-0">
            <button type="button" onClick={() => onOpen(document.id, index)} title={`${file.fileName} – ansehen`} className="block h-20 w-20 overflow-hidden rounded-lg border border-white/15 bg-white/10 hover:border-[#a9d7c4]">
              {file.contentType.startsWith('image/') ? <img src={file.url} alt={`${document.title}, Seite ${index + 1}`} className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center"><FileText className="size-7 text-[#b9d5ca]" /></span>}
            </button>
            <span className="absolute bottom-1 left-1 rounded bg-[#102f27]/80 px-1.5 text-[10px] font-medium">{index + 1}</span>
            {canEdit && <div className="absolute bottom-1 right-1 flex gap-0.5 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
              <button type="button" disabled={busy || index === 0} onClick={() => moveFile(document, index, -1)} aria-label={`Seite ${index + 1} nach vorne`} className="grid size-5 place-items-center rounded bg-[#102f27]/85 text-white hover:bg-[#2f6b58] disabled:opacity-30"><ChevronLeft className="size-3" /></button>
              <button type="button" disabled={busy || index === document.files.length - 1} onClick={() => moveFile(document, index, 1)} aria-label={`Seite ${index + 1} nach hinten`} className="grid size-5 place-items-center rounded bg-[#102f27]/85 text-white hover:bg-[#2f6b58] disabled:opacity-30"><ChevronRight className="size-3" /></button>
            </div>}
            {canEdit && <button type="button" onClick={() => removeFile(document, file.id)} aria-label={`Seite ${index + 1} löschen`} className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-[#102f27] text-[#ffc6c9] opacity-0 transition group-hover:opacity-100 focus:opacity-100 hover:bg-[#8f3f47] hover:text-white"><X className="size-3" /></button>}
          </div>)}
          {canEdit && <label className="grid h-20 w-14 shrink-0 cursor-pointer place-items-center rounded-lg border border-dashed border-white/30 text-[#b9d5ca] hover:bg-white/10" title="Seiten hinzufügen">
            <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif,image/bmp,image/tiff,application/pdf" multiple className="sr-only" disabled={busy} onChange={(event) => { const files = filesFrom(event.target.files); if (files.length) void appendTo(document.id, files); event.target.value = ''; }} />
            <ImagePlus className="size-5" />
          </label>}
        </div>
        {canEdit && dropTarget === document.id && <p className="mt-2 text-center text-xs text-[#a9d7c4]">Loslassen → Seiten an „{document.title}“ anhängen</p>}
      </li>)}
    </ul>
    {!documents.length && !canEdit && <p className="rounded-xl border border-dashed border-white/15 p-3 text-sm text-[#9db8ae]">Keine Urkunden hinterlegt.</p>}
  </div>;
}
