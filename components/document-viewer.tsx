'use client';

// Urkundenseiten kommen als Blob aus der eigenen API (/api/documents/files/…): Größe, Format und
// Seitenverhältnis sind erst zur Laufzeit bekannt, und der Bildoptimierer von Next steht in dieser
// Umgebung nicht zur Verfügung – ein einfaches <img> ist hier richtig.
// oxlint-disable nextjs/no-img-element
// Der Betrachter liegt in einem Portal und regelt Zoom, Blättern und Vollbild selbst; <dialog> würde
// mit seiner eigenen Top-Layer-Verwaltung dazwischenfunken.
// oxlint-disable jsx-a11y/prefer-tag-over-role

import { PointerEvent, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Download, ExternalLink, FileText, Maximize2, Minimize2, Minus, Plus, RotateCcw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';
import { formatDate } from '@/lib/age';
import { fullName } from '@/lib/person-format';
import { DOCUMENT_LABELS, type Person, type PersonDocument } from '@/lib/types';

type Props = {
  person: Person;
  documents: PersonDocument[];
  documentId: string;
  fileIndex: number;
  onClose: () => void;
};

type View = { k: number; x: number; y: number };
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 8;

/**
 * Vollbild-Betrachter für Urkunden: Seiten blättern, hineinzoomen (Mausrad, Tasten),
 * verschieben, Browser-Vollbild und Download der Originaldatei.
 */
export function DocumentViewer({ person, documents, documentId, fileIndex, onClose }: Props) {
  const [current, setCurrent] = useState({ documentId, page: fileIndex });
  const [view, setView] = useState<View>({ k: 1, x: 0, y: 0 });
  const [fullscreen, setFullscreen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const drag = useRef({ active: false, startX: 0, startY: 0, x: 0, y: 0 });

  const document_ = documents.find((entry) => entry.id === current.documentId) ?? documents[0];
  const pages = document_?.files ?? [];
  const page = pages[Math.min(current.page, Math.max(0, pages.length - 1))];
  const isImage = page?.contentType.startsWith('image/');

  const reset = () => setView({ k: 1, x: 0, y: 0 });
  const goTo = (index: number) => { if (pages.length) { setCurrent((state) => ({ ...state, page: (index + pages.length) % pages.length })); reset(); } };
  const zoomBy = (factor: number, pivot?: { x: number; y: number }) => setView((state) => {
    const k = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, state.k * factor));
    if (!pivot) return { ...state, k };
    const ratio = k / state.k;
    return { k, x: pivot.x - (pivot.x - state.x) * ratio, y: pivot.y - (pivot.y - state.y) * ratio };
  });

  // Tastatur: Pfeile blättern, +/- zoomen, 0 zurücksetzen, Esc schließt.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      else if (event.key === 'ArrowRight') goTo(current.page + 1);
      else if (event.key === 'ArrowLeft') goTo(current.page - 1);
      else if (event.key === '+' || event.key === '=') zoomBy(1.25);
      else if (event.key === '-') zoomBy(1 / 1.25);
      else if (event.key === '0') reset();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  // Mausrad zoomt um den Zeiger (nicht-passiv, damit die Seite nicht scrollt).
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = stage.getBoundingClientRect();
      zoomBy(Math.exp(-event.deltaY * 0.002), { x: event.clientX - rect.left - rect.width / 2, y: event.clientY - rect.top - rect.height / 2 });
    };
    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, []);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void containerRef.current?.requestFullscreen();
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    // Die Blätter-Buttons liegen auf der Fläche – für sie keinen Zeiger abgreifen,
    // sonst käme ihr Klick nie an.
    if (event.button !== 0 || (event.target as Element).closest('button')) return;
    drag.current = { active: true, startX: event.clientX, startY: event.clientY, x: view.x, y: view.y };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* nicht kritisch */ }
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current.active) return;
    setView((state) => ({ ...state, x: drag.current.x + event.clientX - drag.current.startX, y: drag.current.y + event.clientY - drag.current.startY }));
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    drag.current.active = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  if (!document_ || !page) return null;

  // Portal in den Body: Das Detailpanel ist `position: sticky` und bildet damit einen eigenen
  // Stapelkontext – ein darin liegendes Overlay könnte die Kopfzeile der App nicht überdecken.
  return createPortal(<div ref={containerRef} role="dialog" aria-modal="true" aria-label={`Urkunde: ${document_.title}`} className="fixed inset-0 z-[100] flex flex-col bg-[#0b1f1a] text-white">
    <header className="flex flex-wrap items-center gap-3 border-b border-white/10 px-4 py-2">
      <div className="min-w-0">
        <div className="truncate font-serif text-lg font-semibold leading-tight">{fullName(person)}</div>
        <div className="text-xs text-[#b9d5ca]">* {formatDate(person.birthDate)}{person.deathDate ? ` · † ${formatDate(person.deathDate)}` : ''}</div>
      </div>
      <Select value={document_.id} onValueChange={(value) => { setCurrent({ documentId: String(value), page: 0 }); reset(); }}>
        <SelectTrigger aria-label="Urkunde wählen" className="h-9 max-w-xs border-white/20 bg-white/10 text-white"><span className="truncate">{DOCUMENT_LABELS[document_.documentType]}{document_.title !== document_.files[0]?.fileName ? ` · ${document_.title}` : ''}</span></SelectTrigger>
        <SelectContent>{documents.map((entry) => <SelectItem key={entry.id} value={entry.id}>{DOCUMENT_LABELS[entry.documentType]} · {entry.title} ({entry.files.length} {entry.files.length === 1 ? 'Seite' : 'Seiten'})</SelectItem>)}</SelectContent>
      </Select>
      <span className="text-sm text-[#b9d5ca]">Seite {current.page + 1} von {pages.length}</span>
      <div className="ml-auto flex items-center gap-1">
        {isImage && <>
          <Button size="icon-sm" variant="ghost" className="text-white hover:bg-white/10 hover:text-white" onClick={() => zoomBy(1 / 1.25)} aria-label="Verkleinern"><Minus /></Button>
          <span className="min-w-12 text-center text-xs font-semibold text-[#b9d5ca]">{Math.round(view.k * 100)}%</span>
          <Button size="icon-sm" variant="ghost" className="text-white hover:bg-white/10 hover:text-white" onClick={() => zoomBy(1.25)} aria-label="Vergrößern"><Plus /></Button>
          <Button size="icon-sm" variant="ghost" className="text-white hover:bg-white/10 hover:text-white" onClick={reset} aria-label="Einpassen" title="Einpassen (0)"><RotateCcw /></Button>
        </>}
        <Button size="icon-sm" variant="ghost" className="text-white hover:bg-white/10 hover:text-white" onClick={toggleFullscreen} aria-label={fullscreen ? 'Vollbild beenden' : 'Vollbild'}>{fullscreen ? <Minimize2 /> : <Maximize2 />}</Button>
        {document_.sourceUrl && <a href={document_.sourceUrl} target="_blank" rel="noreferrer" className="grid size-7 place-items-center rounded-lg text-white hover:bg-white/10" aria-label="Online-Quelle öffnen" title="Online-Quelle (z. B. Matricula) öffnen"><ExternalLink className="size-4" /></a>}
        <a href={`${page.url}?download`} download={page.fileName} className="grid size-7 place-items-center rounded-lg text-white hover:bg-white/10" aria-label="Datei herunterladen" title="Herunterladen"><Download className="size-4" /></a>
        <Button size="icon-sm" variant="ghost" className="text-white hover:bg-white/10 hover:text-white" onClick={onClose} aria-label="Schließen"><X /></Button>
      </div>
    </header>

    <div ref={stageRef} className="relative min-h-0 flex-1 overflow-hidden select-none" style={{ touchAction: 'none' }}
      onPointerDown={isImage ? onPointerDown : undefined} onPointerMove={isImage ? onPointerMove : undefined} onPointerUp={isImage ? onPointerUp : undefined} onPointerCancel={isImage ? onPointerUp : undefined}>
      {isImage
        ? <img src={page.url} alt={`${document_.title}, Seite ${current.page + 1}`} draggable={false} className="absolute left-1/2 top-1/2 max-h-full max-w-full cursor-grab active:cursor-grabbing" style={{ transform: `translate(calc(-50% + ${view.x}px), calc(-50% + ${view.y}px)) scale(${view.k})`, transformOrigin: 'center center' }} />
        : <iframe src={page.url} title={page.fileName} className="h-full w-full bg-white" />}
      {pages.length > 1 && <>
        <button type="button" onClick={() => goTo(current.page - 1)} aria-label="Vorherige Seite" className="absolute left-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-black/40 text-white hover:bg-black/60"><ChevronLeft /></button>
        <button type="button" onClick={() => goTo(current.page + 1)} aria-label="Nächste Seite" className="absolute right-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-black/40 text-white hover:bg-black/60"><ChevronRight /></button>
      </>}
    </div>

    {pages.length > 1 && <footer className="flex gap-2 overflow-x-auto border-t border-white/10 px-4 py-2">
      {pages.map((file, index) => <button key={file.id} type="button" onClick={() => goTo(index)} aria-label={`Seite ${index + 1}`} aria-current={index === current.page} className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 ${index === current.page ? 'border-[#a9d7c4]' : 'border-transparent opacity-70 hover:opacity-100'}`}>
        {file.contentType.startsWith('image/') ? <img src={file.url} alt="" className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center bg-white/10"><FileText className="size-6" /></span>}
      </button>)}
    </footer>}
  </div>, document.body);
}
