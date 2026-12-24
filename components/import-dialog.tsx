'use client';

import type { ChangeEvent } from 'react';
import { AlertTriangle, FileSpreadsheet, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { ImportRow } from '@/lib/excel-import';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rows: ImportRow[];
  fileName: string;
  error: string;
  replace: boolean;
  setReplace: (value: boolean) => void;
  onFile: (event: ChangeEvent<HTMLInputElement>) => void;
  onTemplate: () => void;
  onImport: () => void;
  /** Wie viele Personen bereits gespeichert sind – für die Warnung beim Ersetzen. */
  existingCount: number;
  /** Der Import läuft – ein zweiter Klick darf ihn nicht noch einmal starten. */
  busy?: boolean;
};

export function ImportDialog({ open, onOpenChange, rows, fileName, error, replace, setReplace, onFile, onTemplate, onImport, existingCount, busy }: Props) {
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
    <DialogHeader><DialogTitle className="font-serif text-2xl">Personen aus Excel importieren</DialogTitle><DialogDescription>Unterstützt werden .xlsx, .xls und .csv. Pflichtspalten: Vorname und Nachname. Personen mit einer bereits vorhandenen ID werden aktualisiert.</DialogDescription></DialogHeader>
    <div className="grid gap-4">
      <label className="grid min-h-36 cursor-pointer place-items-center rounded-2xl border-2 border-dashed border-[#cdded5] bg-[#f7faf8] p-6 text-center transition hover:border-[#5c8a78] hover:bg-[#f0f6f2]"><input type="file" accept=".xlsx,.xls,.csv" className="sr-only" onChange={onFile} /><span><FileSpreadsheet className="mx-auto mb-3 size-8 text-[#39725f]" /><span className="block font-medium">{fileName || 'Excel-Datei auswählen'}</span><span className="mt-1 block text-sm text-[#71877e]">Datei hier anklicken und auswählen</span></span></label>
      <button type="button" onClick={onTemplate} className="text-left text-sm font-medium text-[#28604e] underline underline-offset-4">Excel-Vorlage herunterladen</button>
      {error && <div className="flex gap-3 rounded-xl border border-[#efc9cc] bg-[#fff4f4] p-3 text-sm text-[#8f3f47]"><AlertTriangle className="mt-0.5 size-4 shrink-0" />{error}</div>}
      {rows.length > 0 && <>
        <div className="flex items-center justify-between"><p className="font-medium">Vorschau</p><span className="rounded-full bg-[#eaf3ee] px-3 py-1 text-sm text-[#28604e]">{rows.length} {rows.length === 1 ? 'Person' : 'Personen'} erkannt</span></div>
        <div className="max-h-64 overflow-auto rounded-xl border">
          <Table>
            <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Geburtsdatum</TableHead><TableHead>Ort</TableHead><TableHead>Beziehungen</TableHead></TableRow></TableHeader>
            <TableBody>{rows.slice(0, 8).map((row) => <TableRow key={row.sourceKey}>
              <TableCell className="font-medium">{row.person.firstName} {row.person.lastName}{row.person.birthName ? <span className="block text-xs font-normal italic text-[#7d918a]">geb. {row.person.birthName}</span> : null}</TableCell>
              <TableCell>{row.person.birthDate || '—'}</TableCell>
              <TableCell>{row.person.birthPlace || '—'}</TableCell>
              <TableCell>{[row.fatherRef, row.motherRef].filter(Boolean).length + row.partnerRefs.length || '—'}</TableCell>
            </TableRow>)}</TableBody>
          </Table>
        </div>
        <label htmlFor="import-replace" className="flex cursor-pointer items-start gap-3 rounded-xl bg-[#f3f7f4] p-3"><input id="import-replace" type="checkbox" aria-label="Bestehende Daten ersetzen" checked={replace} onChange={(event) => setReplace(event.target.checked)} className="mt-1 size-4 accent-[#124a3b]" /><span><span className="block text-sm font-medium">Bestehende Daten ersetzen</span><span className="block text-sm text-[#71877e]">Ohne Auswahl werden die importierten Personen ergänzt und der aktiven Stammbaumansicht hinzugefügt.</span></span></label>
        {replace && existingCount > 0 && <div className="flex gap-3 rounded-xl border border-[#efd9b8] bg-[#fff8ec] p-3 text-sm text-[#7a5a1f]"><AlertTriangle className="mt-0.5 size-4 shrink-0" /><span>Alle {existingCount} gespeicherten Personen, deren ID nicht in der Datei vorkommt, werden dauerhaft gelöscht – samt Ehen, Urkunden und Zuordnung zu Stammbaumansichten. Personen mit gleicher ID bleiben erhalten und werden aktualisiert.</span></div>}
      </>}
    </div>
    <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Abbrechen</Button><Button disabled={!rows.length || busy} className="bg-[#124a3b] hover:bg-[#0c382d]" onClick={onImport}><Upload />{busy ? 'Wird importiert …' : `${rows.length || 0} importieren`}</Button></DialogFooter>
  </DialogContent></Dialog>;
}
