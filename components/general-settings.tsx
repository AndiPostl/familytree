'use client';

import type { ReactNode } from 'react';
import { Archive, ArchiveRestore, ArrowDownUp, Database, FileSpreadsheet, FileText, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { TreeOrientation } from '@/lib/types';

type Props = {
  /** Betrachter dürfen ausgeben, aber weder sichern noch einspielen. */
  canEdit: boolean;
  orientation: TreeOrientation;
  onOrientationChange: (orientation: TreeOrientation) => void;
  onExportExcel: () => void;
  onExportGedcom: () => void;
  onBackup: () => void;
  onRestore: () => void;
  onImport: () => void;
};

/** Eine Zeile: links, worum es geht, rechts der Knopf dazu. */
function Row({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return <div className="grid gap-3 rounded-xl border border-[#dce7e0] p-4 sm:grid-cols-[1fr_auto] sm:items-center">
    <div className="min-w-0">
      <p className="text-sm font-medium text-[#39584d]">{title}</p>
      <p className="mt-0.5 text-sm text-[#71877e]">{hint}</p>
    </div>
    <div className="flex flex-wrap items-center gap-2">{children}</div>
  </div>;
}

/**
 * Allgemeine Einstellungen: Daten aus- und einlesen und die Richtung des Stammbaums.
 * Was man selten braucht, steht hier – nicht dauerhaft in der Kopfzeile.
 */
export function GeneralSettings({ canEdit, orientation, onOrientationChange, onExportExcel, onExportGedcom, onBackup, onRestore, onImport }: Props) {
  const choice = (value: TreeOrientation, label: string) => <Button
    size="sm" variant={orientation === value ? 'default' : 'outline'} aria-pressed={orientation === value}
    className={orientation === value ? 'bg-[#124a3b] hover:bg-[#0c382d]' : 'border-[#d6e2dc]'}
    onClick={() => onOrientationChange(value)}
  >{label}</Button>;

  return <div className="p-4 pb-0 sm:p-6 sm:pb-0">
    <div className="max-w-2xl">
      <h2 className="flex items-center gap-2 font-serif text-2xl font-semibold text-[#123f34]"><Database className="size-5 text-[#5c8a78]" />Daten: Export und Import</h2>
      <p className="mt-1 text-sm text-[#5f766c]">
        Die Excel-Datei hat dieselben Spalten wie die Importvorlage und lässt sich wieder einlesen. Die Komplettsicherung
        enthält zusätzlich alle Ansichten und Urkunden – sie ist der Weg auf einen anderen Rechner oder in die Cloud.
      </p>
      <div className="mt-5 grid gap-3">
        <Row title="Exportieren" hint="Alle Personen und Ehen als Excel-Tabelle oder im Genealogie-Standard GEDCOM.">
          <Button variant="outline" className="border-[#d6e2dc]" onClick={onExportExcel}><FileSpreadsheet />Excel</Button>
          <Button variant="outline" className="border-[#d6e2dc]" onClick={onExportGedcom}><FileText />GEDCOM</Button>
        </Row>
        {canEdit && <Row title="Excel importieren" hint="Personen aus einer Excel-Datei übernehmen; bekannte IDs werden aktualisiert statt doppelt angelegt.">
          <Button variant="outline" className="border-[#d6e2dc]" onClick={onImport}><Upload />Importieren …</Button>
        </Row>}
        {canEdit && <Row title="Komplettsicherung" hint="ZIP-Datei mit allen Personen, Ehen, Ansichten und Urkunden – und der Weg, sie wieder einzuspielen.">
          <Button variant="outline" className="border-[#d6e2dc]" onClick={onBackup}><Archive />Herunterladen</Button>
          <Button variant="outline" className="border-[#d6e2dc]" onClick={onRestore}><ArchiveRestore />Wiederherstellen …</Button>
        </Row>}
      </div>

      <h2 className="mt-10 flex items-center gap-2 font-serif text-2xl font-semibold text-[#123f34]"><ArrowDownUp className="size-5 text-[#5c8a78]" />Richtung des Stammbaums</h2>
      <p className="mt-1 text-sm text-[#5f766c]">Gilt für alle Ansichten in diesem Browser.</p>
      <div className="mt-5 grid gap-3">
        <Row
          title="Reihenfolge der Generationen"
          hint={orientation === 'youngest-top'
            ? 'Jüngste oben: Die Eltern stehen unter der Hauptperson, die Kinder darüber – der Baum wächst nach oben.'
            : 'Älteste oben: Die Vorfahren stehen oben, die Nachkommen darunter.'}
        >
          {choice('youngest-top', 'Jüngste oben')}
          {choice('oldest-top', 'Älteste oben')}
        </Row>
      </div>
    </div>
  </div>;
}
