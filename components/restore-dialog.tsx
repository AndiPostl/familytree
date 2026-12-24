'use client';

import { useState } from 'react';
import { AlertTriangle, Archive, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { restoreBackup } from '@/lib/client/backup';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Wird nach erfolgreicher Wiederherstellung aufgerufen, um alles neu zu laden. */
  onRestored: (summary: string) => Promise<void> | void;
};

/** Spielt eine ZIP-Komplettsicherung ein – ersetzt den gesamten Bestand. */
export function RestoreDialog({ open, onOpenChange, onRestored }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const close = (next: boolean) => { if (!busy) { onOpenChange(next); setFile(null); setConfirmed(false); setError(''); } };

  const restore = async () => {
    if (!file) return;
    setBusy(true); setError('');
    try {
      const result = await restoreBackup(file);
      const counts = result.manifest.counts;
      await onRestored(`Sicherung vom ${new Date(result.manifest.exportedAt).toLocaleString('de-AT')} eingespielt: ${counts.people} Personen, ${counts.marriages} Ehen, ${counts.documents} Urkunden.`);
      close(false);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Die Sicherung konnte nicht eingespielt werden.');
    } finally {
      setBusy(false);
    }
  };

  return <Dialog open={open} onOpenChange={close}><DialogContent className="sm:max-w-md">
    <DialogHeader><DialogTitle className="font-serif text-2xl">Sicherung wiederherstellen</DialogTitle><DialogDescription>Eine ZIP-Datei aus „Exportieren → Komplettsicherung“ einspielen – zum Beispiel nach einem Umzug auf einen anderen Rechner oder in die Cloud.</DialogDescription></DialogHeader>
    <label className="grid min-h-28 cursor-pointer place-items-center rounded-2xl border-2 border-dashed border-[#cdded5] bg-[#f7faf8] p-4 text-center transition hover:border-[#5c8a78]">
      <input type="file" accept=".zip,application/zip" className="sr-only" onChange={(event) => { setFile(event.target.files?.[0] ?? null); event.target.value = ''; }} />
      <span><Archive className="mx-auto mb-2 size-7 text-[#39725f]" /><span className="block font-medium">{file ? file.name : 'ZIP-Datei auswählen'}</span>{file && <span className="block text-xs text-[#71877e]">{(file.size / 1024 / 1024).toFixed(1)} MB</span>}</span>
    </label>
    <div className="flex gap-3 rounded-xl border border-[#efd9b8] bg-[#fff8ec] p-3 text-sm text-[#7a5a1f]"><AlertTriangle className="mt-0.5 size-4 shrink-0" /><span><strong>Alle vorhandenen Daten werden ersetzt</strong> – Personen, Ehen, Ansichten und Urkunden. Vorher am besten selbst eine Komplettsicherung anlegen.</span></div>
    <label className="flex cursor-pointer items-start gap-3 text-sm"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} className="mt-1 size-4 accent-[#124a3b]" /><span>Ich verstehe, dass der aktuelle Bestand vollständig überschrieben wird.</span></label>
    {error && <p className="text-sm text-[#8f3f47]">{error}</p>}
    <DialogFooter><Button variant="outline" onClick={() => close(false)} disabled={busy}>Abbrechen</Button><Button variant="destructive" disabled={!file || !confirmed || busy} onClick={restore}>{busy ? <LoaderCircle className="animate-spin" /> : <Archive />}Wiederherstellen</Button></DialogFooter>
  </DialogContent></Dialog>;
}
