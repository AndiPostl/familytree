'use client';

import { DragEvent, useRef, useState } from 'react';
import { FileText, Link2, Upload, X } from 'lucide-react';
import { Input } from '@/components/ui/input';

/** Was im Bearbeitungsformular zu einer Urkunde erfasst wird, bevor die Person gespeichert ist. */
export type RecordDraft = {
  /** Quellenlink, z. B. auf die Matricula-Seite. */
  url: string;
  /** Noch nicht hochgeladene Seiten – sie gehen erst mit dem Speichern zur Person. */
  files: File[];
  /** Stand beim Öffnen des Formulars, damit nur echte Änderungen geschrieben werden. */
  initialUrl: string;
  /** Bereits gespeicherte Seiten dieser Urkunde. */
  storedPages: number;
};

export const EMPTY_RECORD: RecordDraft = { url: '', files: [], initialUrl: '', storedPages: 0 };

type Props = {
  id: string;
  label: string;
  draft: RecordDraft;
  onChange: (patch: Partial<RecordDraft>) => void;
};

/**
 * Quellenlink und Seiten einer Urkunde direkt neben dem zugehörigen Datum.
 *
 * Die Dateien werden hier nur gesammelt; hochgeladen wird erst beim Speichern – bei einer neu
 * angelegten Person gibt es vorher noch keine ID, an der eine Urkunde hängen könnte.
 */
export function RecordField({ id, label, draft, onChange }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const depth = useRef(0);

  const add = (list: FileList | null) => {
    const files = [...(list ?? [])];
    if (files.length) onChange({ files: [...draft.files, ...files] });
  };

  return <div className="rounded-xl border border-[#e7eee9] bg-[#f8faf9] p-3">
    <p className="mb-2 flex items-center gap-1.5 text-sm font-medium text-[#39584d]"><FileText className="size-4 text-[#5c8a78]" />{label}</p>

    <div className="relative">
      <Link2 className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-[#80928a]" />
      <Input
        id={`${id}-url`} type="url" value={draft.url} className="h-9 bg-white pl-8" aria-label={`${label}: Quellenlink`}
        onChange={(event) => onChange({ url: event.target.value })}
        placeholder="https://data.matricula-online.eu/…"
      />
    </div>

    <div
      onDragEnter={(event: DragEvent) => { event.preventDefault(); depth.current += 1; setOver(true); }}
      onDragOver={(event: DragEvent) => { event.preventDefault(); }}
      onDragLeave={(event: DragEvent) => { event.preventDefault(); depth.current = Math.max(0, depth.current - 1); if (!depth.current) setOver(false); }}
      onDrop={(event: DragEvent) => { event.preventDefault(); depth.current = 0; setOver(false); add(event.dataTransfer.files); }}
      className={`mt-2 rounded-lg border border-dashed p-2 text-center text-xs transition ${over ? 'border-[#4d7c6b] bg-[#eef4f0]' : 'border-[#cdded5]'}`}
    >
      <button type="button" onClick={() => inputRef.current?.click()} className="inline-flex items-center gap-1.5 text-[#39584d] hover:underline">
        <Upload className="size-3.5" />Bilder oder PDF hierher ziehen oder auswählen
      </button>
      <input ref={inputRef} type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif,image/avif,image/bmp,image/tiff,application/pdf" className="hidden" aria-label={`${label}: Seiten auswählen`} onChange={(event) => { add(event.target.files); event.target.value = ''; }} />
    </div>

    {(draft.files.length > 0 || draft.storedPages > 0) && <ul className="mt-2 space-y-1 text-xs text-[#5f766c]">
      {draft.storedPages > 0 && <li>{draft.storedPages} bereits gespeicherte {draft.storedPages === 1 ? 'Seite' : 'Seiten'}</li>}
      {draft.files.map((file, index) => <li key={`${file.name}-${index}`} className="flex items-center justify-between gap-2 rounded bg-white px-2 py-1">
        <span className="truncate">{file.name}</span>
        <button
          type="button" aria-label={`${file.name} entfernen`} className="shrink-0 text-[#a2555d] hover:text-[#8f3f47]"
          onClick={() => onChange({ files: draft.files.filter((_, position) => position !== index) })}
        ><X className="size-3.5" /></button>
      </li>)}
    </ul>}
  </div>;
}
