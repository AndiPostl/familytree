'use client';

// Das Feld erscheint erst durch den Klick auf „Umbenennen“ – der Fokus gehört dann dorthin.
// oxlint-disable jsx-a11y/no-autofocus

import { useState } from 'react';
import { Check, Copy, FolderPlus, Pencil, Trash2, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type { TreeView } from '@/lib/types';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trees: TreeView[];
  activeTreeId: string;
  onActivate: (treeId: string) => void;
  onCreate: (name: string) => Promise<void>;
  /** Kopie einer Ansicht unter neuem Namen. */
  onCopy: (treeId: string, name: string) => Promise<void>;
  onRename: (treeId: string, name: string) => Promise<void>;
  onDelete: (treeId: string) => Promise<void>;
  /** Öffnet die Personenauswahl für eine Ansicht. */
  onManageMembers: (treeId: string) => void;
};

/** Stammbaumansichten anlegen, kopieren, umbenennen, löschen und aktivieren. */
export function TreeManagerDialog({ open, onOpenChange, trees, activeTreeId, onActivate, onCreate, onCopy, onRename, onDelete, onManageMembers }: Props) {
  const [newName, setNewName] = useState('');
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [copying, setCopying] = useState<{ id: string; name: string } | null>(null);
  const [error, setError] = useState('');

  const guard = async (work: () => Promise<void>) => {
    setError('');
    try { await work(); } catch (failure) { setError(failure instanceof Error ? failure.message : 'Das hat nicht geklappt.'); }
  };

  const create = () => guard(async () => { await onCreate(newName); setNewName(''); });
  const saveRename = () => {
    if (!renaming) return;
    const { id, name } = renaming;
    setRenaming(null);
    void guard(() => onRename(id, name));
  };
  const saveCopy = () => {
    if (!copying) return;
    const { id, name } = copying;
    setCopying(null);
    void guard(() => onCopy(id, name));
  };
  const remove = (tree: TreeView) => {
    if (!window.confirm(`Ansicht „${tree.name}“ wirklich löschen? Die Personen bleiben erhalten.`)) return;
    void guard(() => onDelete(tree.id));
  };

  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-xl">
    <DialogHeader><DialogTitle className="font-serif text-2xl">Stammbaumansichten</DialogTitle><DialogDescription>Eine Ansicht ist eine Auswahl von Personen aus der zentralen Datenbank – etwa je Familienzweig eine.</DialogDescription></DialogHeader>

    <div className="flex gap-2">
      <Input value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="Neue Ansicht, z. B. Familie Berger" onKeyDown={(event) => { if (event.key === 'Enter') void create(); }} aria-label="Name der neuen Ansicht" />
      <Button className="shrink-0 bg-[#124a3b] hover:bg-[#0c382d]" disabled={!newName.trim()} onClick={create}><FolderPlus />Anlegen</Button>
    </div>

    <ul className="mt-2 divide-y divide-[#e7eee9] rounded-xl border border-[#dce7e0]">
      {trees.map((tree) => {
        const active = tree.id === activeTreeId;
        return <li key={tree.id} className={`flex flex-wrap items-center gap-2 p-3 ${active ? 'bg-[#f3f7f4]' : ''}`}>
          <div className="min-w-0 flex-1">
            {renaming?.id === tree.id
              ? <Input autoFocus value={renaming.name} onChange={(event) => setRenaming({ id: tree.id, name: event.target.value })} onBlur={saveRename} onKeyDown={(event) => { if (event.key === 'Enter') saveRename(); if (event.key === 'Escape') setRenaming(null); }} className="h-8" aria-label="Neuer Name" />
              : <button type="button" onClick={() => onActivate(tree.id)} className="flex items-center gap-2 text-left font-medium hover:underline">{active && <Check className="size-4 text-[#28604e]" />}<span className="truncate">{tree.name}</span></button>}
            <span className="block text-xs text-[#71877e]">{tree.personIds.length} {tree.personIds.length === 1 ? 'Person' : 'Personen'}{active ? ' · aktiv' : ''}</span>
            {copying?.id === tree.id && <div className="mt-2 flex gap-2">
              <Input autoFocus value={copying.name} onChange={(event) => setCopying({ id: tree.id, name: event.target.value })} onKeyDown={(event) => { if (event.key === 'Enter') saveCopy(); if (event.key === 'Escape') setCopying(null); }} className="h-8" aria-label="Name der Kopie" placeholder="Name der Kopie" />
              <Button size="sm" className="shrink-0 bg-[#124a3b] hover:bg-[#0c382d]" disabled={!copying.name.trim()} onClick={saveCopy}><Copy />Kopieren</Button>
              <Button size="sm" variant="outline" onClick={() => setCopying(null)}>Abbrechen</Button>
            </div>}
          </div>
          <Button size="sm" variant="outline" onClick={() => { onActivate(tree.id); onManageMembers(tree.id); }}><Users />Personen</Button>
          <Button size="icon-sm" variant="ghost" onClick={() => setRenaming({ id: tree.id, name: tree.name })} aria-label={`${tree.name} umbenennen`}><Pencil /></Button>
          <Button size="icon-sm" variant="ghost" onClick={() => setCopying({ id: tree.id, name: `${tree.name} (Kopie)` })} aria-label={`${tree.name} kopieren`} title="Ansicht kopieren"><Copy /></Button>
          <Button size="icon-sm" variant="ghost" className="text-[#8f3f47]" onClick={() => remove(tree)} disabled={trees.length < 2} aria-label={`${tree.name} löschen`} title={trees.length < 2 ? 'Die letzte Ansicht kann nicht gelöscht werden' : 'Ansicht löschen'}><Trash2 /></Button>
        </li>;
      })}
    </ul>
    {error && <p className="text-sm text-[#8f3f47]">{error}</p>}
    <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Schließen</Button></DialogFooter>
  </DialogContent></Dialog>;
}
