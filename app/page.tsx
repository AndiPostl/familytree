'use client';

import { ChangeEvent, SyntheticEvent, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown, ArrowUp, ArrowUpDown, ChevronRight, FolderPlus,
  BarChart3, Eye, FoldVertical, GitBranch, LoaderCircle, LogOut, Plus, RotateCcw, Search, Settings, Sparkles, Trash2, TriangleAlert, Users, X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AccessPanel } from '@/components/access-panel';
import { CARD_SIZES, FamilyTree } from '@/components/family-tree';
import { GeneralSettings } from '@/components/general-settings';
import { ImportDialog } from '@/components/import-dialog';
import { KinshipDialog } from '@/components/kinship-dialog';
import { LoginScreen } from '@/components/login-screen';
import { PersonDialog } from '@/components/person-dialog';
import { PersonDetails } from '@/components/person-details';
import { EMPTY_RECORD, type RecordDraft } from '@/components/record-field';
import { ReportsPanel } from '@/components/reports-panel';
import { RestoreDialog } from '@/components/restore-dialog';
import { SettingsPanel } from '@/components/settings-panel';
import { TreeManagerDialog } from '@/components/tree-manager-dialog';
import { TreeMembersDialog } from '@/components/tree-members-dialog';
import { AgeInfo, calculateAge, formatDate, isValidDateInput, toIsoDate } from '@/lib/age';
import { findIssues, type CheckLimits } from '@/lib/checks';
import { downloadBackup } from '@/lib/client/backup';
import { addDocumentFiles, createDocument, getDocuments, updateDocument } from '@/lib/client/documents';
import { signOut } from '@/lib/client/identity';
import { ImportRow, downloadTemplate, parseWorkbook } from '@/lib/excel-import';
import { exportExcel, exportGedcom } from '@/lib/export';
import { marriagesOf } from '@/lib/marriages';
import { fullName } from '@/lib/person-format';
import {
  attempt, copyTree, createTree, deletePerson, deleteTree, loadAll, notify, reloadRecordLinks, renameTree, resetCardPositions, runImport,
  savePersonWithMarriages, saveRowOrder, saveTreeMembers, selectPerson, setActiveTree, setTreeRoot, useFamily,
} from '@/lib/store/family-store';
import { updateSettings, useSettings } from '@/lib/store/settings-store';
import { cachedTreeLayout } from '@/lib/layout-cache';
import { unfold } from '@/lib/main-line';
import { foldAll, showEveryone, toggleRelatives, useUnfold } from '@/lib/store/unfold-store';
import { EMPTY_PERSON, type MarriageDraft, type Person, type PersonInput } from '@/lib/types';
import { APP_VERSION_LABEL } from '@/lib/version';

type ViewMode = 'tree' | 'list' | 'reports' | 'settings';
type SortKey = 'name' | 'birthDate' | 'deathDate' | 'age' | 'birthPlace' | 'occupation';

export default function Home() {
  const people = useFamily((s) => s.people);
  const marriages = useFamily((s) => s.marriages);
  const trees = useFamily((s) => s.trees);
  const recordLinks = useFamily((s) => s.recordLinks);
  const activeTreeId = useFamily((s) => s.activeTreeId);
  const selectedId = useFamily((s) => s.selectedId);
  const loading = useFamily((s) => s.loading);
  const notice = useFamily((s) => s.notice);
  const treeRevision = useFamily((s) => s.treeRevision);
  const identity = useFamily((s) => s.identity);
  const session = useFamily((s) => s.session);
  const loadError = useFamily((s) => s.loadError);
  // Betrachter dürfen alles sehen und ausgeben, aber nichts ändern – der Server hält sich
  // ohnehin daran; die Oberfläche bietet gar nicht erst an, was am Ende abgewiesen würde.
  const canEdit = identity.role === 'admin';
  const { orientation, cardStyle, checkLimits, colors } = useSettings();

  const [search, setSearch] = useState('');
  const [view, setView] = useState<ViewMode>('tree');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  // Die ID einer neuen Person entsteht beim Öffnen des Formulars, nicht beim Absenden: Scheitert
  // das Speichern auf halbem Weg, schreibt der zweite Versuch dieselbe Person – kein Duplikat.
  const [draftId, setDraftId] = useState('');
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [form, setForm] = useState<PersonInput>(EMPTY_PERSON);
  const [marriageDrafts, setMarriageDrafts] = useState<MarriageDraft[]>([]);
  const [records, setRecords] = useState({ geburtsurkunde: EMPTY_RECORD, sterbeurkunde: EMPTY_RECORD });
  const [formError, setFormError] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importRows, setImportRows] = useState<ImportRow[]>([]);
  const [importName, setImportName] = useState('');
  const [replaceOnImport, setReplaceOnImport] = useState(false);
  const [importError, setImportError] = useState('');
  const [treeManagerOpen, setTreeManagerOpen] = useState(false);
  const [manageTreeOpen, setManageTreeOpen] = useState(false);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [draftMemberIds, setDraftMemberIds] = useState<string[]>([]);
  const [kinshipId, setKinshipId] = useState<string | null>(null);
  const [treeFullscreen, setTreeFullscreen] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  useEffect(() => {
    // Entfernt den nicht mehr verwendeten, browsergebundenen Datenbestand der ersten Version.
    try { indexedDB.deleteDatabase('familienchronik-db'); } catch { /* egal */ }
    void loadAll();
  }, []);

  // ---------------------------------------------------------------- Ableitungen
  const byId = useMemo(() => new Map(people.map((person) => [person.id, person])), [people]);
  const selected = byId.get(selectedId);
  const activeTree = trees.find((tree) => tree.id === activeTreeId);
  const treePeople = useMemo(() => {
    const members = new Set(activeTree?.personIds ?? []);
    return people.filter((person) => members.has(person.id));
  }, [people, activeTree]);
  const ages = useMemo(() => new Map(people.map((person) => [person.id, calculateAge(person.birthDate, person.deathDate)])), [people]);
  const selectedMarriages = useMemo(() => selected ? marriagesOf(marriages, selected.id) : [], [marriages, selected]);
  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('de');
    return people.filter((person) => [fullName(person), person.birthName, person.birthPlace, person.deathPlace, person.occupation]
      .some((value) => value?.toLocaleLowerCase('de').includes(term)));
  }, [people, search]);
  const sortedPeople = useMemo(() => [...filtered].sort((a, b) => {
    if (sortKey === 'age') {
      const aAge = ages.get(a.id)?.years ?? null;
      const bAge = ages.get(b.id)?.years ?? null;
      if (aAge === null && bAge === null) return 0;
      if (aAge === null) return 1;
      if (bAge === null) return -1;
      return sortDirection === 'asc' ? aAge - bAge : bAge - aAge;
    }
    const aValue = sortKey === 'name' ? `${a.lastName} ${a.firstName}` : a[sortKey] ?? '';
    const bValue = sortKey === 'name' ? `${b.lastName} ${b.firstName}` : b[sortKey] ?? '';
    if (!aValue && !bValue) return 0;
    if (!aValue) return 1;
    if (!bValue) return -1;
    const comparison = aValue.localeCompare(bValue, 'de', { numeric: true, sensitivity: 'base' });
    return sortDirection === 'asc' ? comparison : -comparison;
  }), [filtered, sortKey, sortDirection, ages]);
  const matchIds = useMemo(() => search.trim() ? new Set(filtered.map((person) => person.id)) : null, [filtered, search]);
  // Plausibilitätsprüfung über den gesamten Bestand – die Treffer werden überall rot markiert.
  const issues = useMemo(() => findIssues(people, marriages, checkLimits), [people, marriages, checkLimits]);
  // Mit Gedächtnis: Die Suche nach der besten Anordnung läuft nur, wenn sich an der Familie
  // etwas geändert hat – nicht bei jedem Laden und nicht bei jedem Speichern einer Notiz.
  // Mit Hauptperson zeigt die Ansicht zunächst nur deren direkte Linie; Geschwister, Ehepartner
  // und deren Familien klappt man an den Karten auf. Ohne Hauptperson gibt es keine Linie –
  // dann sind wie bisher alle Personen der Ansicht zu sehen.
  const unfoldState = useUnfold(activeTreeId);
  const mainPersonId = activeTree?.rootPersonId;
  const unfolded = useMemo(
    () => mainPersonId && !unfoldState.all && treePeople.some((person) => person.id === mainPersonId)
      ? unfold(treePeople, marriages, mainPersonId, unfoldState.ids) : null,
    [treePeople, marriages, mainPersonId, unfoldState],
  );
  const shownPeople = useMemo(() => unfolded ? treePeople.filter((person) => unfolded.visible.has(person.id)) : treePeople, [treePeople, unfolded]);
  const hits = useMemo(() => {
    if (!matchIds) return null;
    const shown = shownPeople.filter((person) => matchIds.has(person.id)).length;
    return { shown, folded: treePeople.filter((person) => matchIds.has(person.id)).length - shown };
  }, [matchIds, shownPeople, treePeople]);
  const layout = useMemo(
    () => cachedTreeLayout(shownPeople, marriages, {
      orientation, cardWidth: CARD_SIZES[cardStyle].width, cardHeight: CARD_SIZES[cardStyle].height,
      positions: activeTree?.positions, rootId: activeTree?.rootPersonId,
    }, typeof window === 'undefined' ? null : window.localStorage),
    [shownPeople, marriages, orientation, cardStyle, activeTree?.positions, activeTree?.rootPersonId],
  );
  const children = selected ? people.filter((person) => person.fatherId === selected.id || person.motherId === selected.id) : [];

  // ---------------------------------------------------------------- Personen
  const setField = <K extends keyof PersonInput>(key: K, value: PersonInput[K]) => setForm((current) => ({ ...current, [key]: value }));
  const setRecord = (type: 'geburtsurkunde' | 'sterbeurkunde', patch: Partial<RecordDraft>) =>
    setRecords((current) => ({ ...current, [type]: { ...current[type], ...patch } }));

  /** Vorhandene Urkundenverweise als Ausgangsstand ins Formular übernehmen. */
  const recordsOf = (personId?: string) => {
    const draft = (type: 'geburtsurkunde' | 'sterbeurkunde'): RecordDraft => {
      const link = personId ? recordLinks.find((entry) => entry.personId === personId && entry.documentType === type) : undefined;
      return { url: link?.sourceUrl ?? '', initialUrl: link?.sourceUrl ?? '', files: [], storedPages: link?.pages ?? 0 };
    };
    return { geburtsurkunde: draft('geburtsurkunde'), sterbeurkunde: draft('sterbeurkunde') };
  };

  const openCreate = () => {
    setEditingId(null); setDraftId(crypto.randomUUID()); setForm(EMPTY_PERSON); setMarriageDrafts([]); setRecords(recordsOf()); setFormError(''); setEditorOpen(true);
  };
  const openEdit = (person: Person) => {
    setEditingId(person.id);
    const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...editable } = person;
    // Gespeichert wird ISO, eingegeben und angezeigt wird TT.MM.JJJJ.
    setForm({
      ...EMPTY_PERSON, ...editable,
      birthDate: formatDate(editable.birthDate, ''),
      deathDate: formatDate(editable.deathDate, ''),
    });
    setMarriageDrafts(marriagesOf(marriages, person.id).map((entry) => ({
      id: entry.id, partnerId: entry.partnerId, marriageDate: formatDate(entry.marriageDate, ''),
      divorceDate: formatDate(entry.divorceDate, ''), place: entry.place ?? '', sourceUrl: entry.sourceUrl ?? '', notes: entry.notes ?? '',
    })));
    setRecords(recordsOf(person.id));
    setFormError('');
    setEditorOpen(true);
  };

  /**
   * Urkunden aus dem Formular schreiben – erst nach dem Speichern, denn eine neu angelegte
   * Person hat vorher keine ID, an der eine Urkunde hängen könnte.
   */
  const saveRecords = async (personId: string) => {
    const types = (['geburtsurkunde', 'sterbeurkunde'] as const)
      .filter((type) => records[type].files.length || records[type].url.trim() !== records[type].initialUrl);
    if (!types.length) return;
    const existing = await getDocuments(personId);
    for (const type of types) {
      const draft = records[type];
      const url = draft.url.trim();
      const match = existing.find((entry) => entry.documentType === type);
      if (match) {
        if (url !== (match.sourceUrl ?? '')) await updateDocument(match.id, { sourceUrl: url || null });
        if (draft.files.length) await addDocumentFiles(match.id, draft.files);
      } else if (url || draft.files.length) {
        await createDocument(personId, type, draft.files, undefined, url || undefined);
      }
    }
    await reloadRecordLinks();
  };

  const submitPerson = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || !form.firstName.trim() || !form.lastName.trim()) return;
    const dates = [form.birthDate, form.deathDate, ...marriageDrafts.flatMap((entry) => [entry.marriageDate, entry.divorceDate])];
    if (dates.some((value) => !isValidDateInput(value))) { setFormError('Bitte Datumsangaben als TT.MM.JJJJ, MM.JJJJ oder JJJJ eintragen.'); return; }
    if (calculateAge(form.birthDate, form.deathDate).invalid) { setFormError('Das Sterbedatum liegt vor dem Geburtsdatum.'); return; }
    const entries = marriageDrafts.filter((entry) => entry.partnerId)
      .map((entry) => ({ ...entry, marriageDate: toIsoDate(entry.marriageDate), divorceDate: toIsoDate(entry.divorceDate) }));
    if (new Set(entries.map((entry) => `${entry.partnerId}|${entry.marriageDate ?? ''}`)).size !== entries.length) { setFormError('Dieselbe Ehe ist doppelt eingetragen.'); return; }
    const previous = editingId ? byId.get(editingId) : undefined;
    const timestamp = new Date().toISOString();
    const trimmed = Object.fromEntries(Object.entries(form).map(([key, value]) => [key, typeof value === 'string' ? value.trim() || undefined : value])) as PersonInput;
    const person: Person = {
      ...trimmed, firstName: form.firstName.trim(), lastName: form.lastName.trim(), gender: form.gender,
      // Eingegeben als TT.MM.JJJJ, gespeichert als ISO – sonst stimmt die Sortierung nicht.
      birthDate: toIsoDate(form.birthDate) || undefined,
      deathDate: toIsoDate(form.deathDate) || undefined,
      id: editingId ?? draftId, createdAt: previous?.createdAt ?? timestamp, updatedAt: timestamp,
    };
    setSaving(true);
    setFormError('');
    try {
      await savePersonWithMarriages(person, entries, !editingId);
      await saveRecords(person.id);
      setEditorOpen(false);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Speichern fehlgeschlagen.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!selected) return;
    await attempt(() => deletePerson(selected.id));
    setDeleteOpen(false);
  };

  // ---------------------------------------------------------------- Stammbaumansichten
  const openMembers = (treeId = activeTreeId) => {
    setDraftMemberIds(trees.find((tree) => tree.id === treeId)?.personIds ?? []);
    setTreeManagerOpen(false);
    setManageTreeOpen(true);
  };
  const submitTreeMembers = async () => {
    if (!activeTreeId) return;
    if (await attempt(() => saveTreeMembers(activeTreeId, draftMemberIds))) setManageTreeOpen(false);
  };
  /** Kontextmenü im Stammbaum: nur die Zuordnung zur Ansicht fällt weg, die Person bleibt. */
  const removeFromTree = async (personId: string) => {
    if (!activeTree) return;
    const person = byId.get(personId);
    if (!await attempt(() => saveTreeMembers(activeTree.id, activeTree.personIds.filter((id) => id !== personId)))) return;
    if (selectedId === personId) selectPerson('');
    notify(`${fullName(person)} ist nicht mehr in „${activeTree.name}“ – der Personeneintrag bleibt erhalten.`);
  };

  // ---------------------------------------------------------------- Import
  const handleExcel = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImportName(file.name); setImportError(''); setImportRows([]);
    try { setImportRows(parseWorkbook(await file.arrayBuffer())); } catch (error) { setImportError(error instanceof Error ? error.message : 'Die Datei konnte nicht gelesen werden.'); }
    event.target.value = '';
  };
  const executeImport = async () => {
    if (importing) return;
    setImporting(true);
    try {
      await runImport(importRows, replaceOnImport);
      setImportOpen(false); setImportRows([]); setImportName('');
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'Import fehlgeschlagen.');
    } finally {
      setImporting(false);
    }
  };

  const sortBy = (column: SortKey) => {
    setSortDirection((current) => sortKey === column && current === 'asc' ? 'desc' : 'asc');
    setSortKey(column);
  };

  // ---------------------------------------------------------------- Darstellung
  // Ohne Anmeldung gibt es nichts zu sehen – auch keine leere App mit Knöpfen, die nichts tun.
  if (session && !session.signedIn) return <LoginScreen session={session} />;

  return (
    <main className={`flex min-h-dvh flex-col bg-[#f2f6f3] text-[#19352d] ${view === 'tree' ? 'lg:h-dvh' : ''}`}>
      <header className="sticky top-0 z-30 border-b border-[#dce7e0] bg-white/90 px-4 py-2.5 backdrop-blur-xl lg:px-6">
        {/* Eine Leiste für alles, was immer gilt: Titel, Suche, Reiter, Anlegen. Export und Import
            stehen unter „Einstellungen“ – die braucht man selten. */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-2xl bg-[#124a3b] text-white shadow-sm"><GitBranch className="size-5" /></span>
            <div><h1 className="font-serif text-xl font-semibold tracking-tight">Familienchronik</h1><p className="text-sm text-[#6e8079]">{people.length} Personen · {marriages.length} Ehen · {trees.length} {trees.length === 1 ? 'Stammbaumansicht' : 'Stammbaumansichten'} <span className="ml-1 text-xs text-[#9aaba3]" title="Version">v{APP_VERSION_LABEL}</span></p></div>
          </div>
          <div className="relative min-w-48 max-w-md flex-1"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#80928a]" /><Input value={search} onChange={(event) => setSearch(event.target.value)} className="h-10 rounded-xl border-[#dce7e0] bg-[#f8faf9] pl-9" placeholder="Name, Ort oder Beruf suchen …" aria-label="Person suchen" />{search && <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#80928a]" aria-label="Suche löschen"><X className="size-4" /></button>}</div>
          <Tabs value={view} onValueChange={(value) => setView(value as ViewMode)} className="ml-auto max-w-full overflow-x-auto overflow-y-hidden"><TabsList className="bg-[#eef4f0]"><TabsTrigger value="tree"><GitBranch />Stammbaum</TabsTrigger><TabsTrigger value="list"><Users />Personen</TabsTrigger><TabsTrigger value="reports"><BarChart3 />Berichte</TabsTrigger><TabsTrigger value="settings"><Settings />Einstellungen</TabsTrigger></TabsList></Tabs>
          <div className="flex flex-wrap items-center gap-2">
            {canEdit && <Button className="bg-[#124a3b] hover:bg-[#0c382d]" onClick={openCreate}><Plus />Person anlegen</Button>}
            {/* Solange die Rolle noch geladen wird, ist die E-Mail leer – dann noch nichts anzeigen. */}
            {!canEdit && identity.email && <span className="flex items-center gap-1.5 rounded-xl bg-[#eef4f0] px-3 py-2 text-sm text-[#39584d]" title={identity.email}><Eye className="size-4" />Leseansicht</span>}
            {session?.mode === 'google' && <Button variant="ghost" className="text-[#39584d]" onClick={() => void signOut()} title={`Angemeldet als ${identity.email}`}><LogOut />Abmelden</Button>}
          </div>
        </div>
      </header>

      <div className={`grid w-full min-h-0 flex-1 gap-4 p-3 lg:p-4 ${view === 'tree' ? 'lg:grid-rows-[minmax(0,1fr)]' : ''} ${selected ? 'lg:grid-cols-[minmax(0,1fr)_370px]' : 'lg:grid-cols-1'}`}>
        <section className="flex min-w-0 flex-col overflow-hidden rounded-[26px] border border-[#dce7e0] bg-white shadow-[0_18px_60px_rgba(30,64,52,.08)]">

          {loading ? <div className="grid min-h-[650px] place-items-center"><LoaderCircle className="size-7 animate-spin text-[#39725f]" /></div> : loadError ? (
            <div className="grid min-h-[650px] place-items-center p-6"><div className="max-w-sm text-center">
              <span className="mx-auto mb-4 grid size-16 place-items-center rounded-3xl bg-[#fdf1ef] text-[#9c2f22]"><TriangleAlert className="size-7" /></span>
              <h2 className="font-serif text-2xl font-semibold">Die Daten konnten nicht geladen werden</h2>
              <p role="alert" className="mt-2 text-[#6f847b]">{loadError}</p>
              <Button className="mt-5 bg-[#124a3b] hover:bg-[#0c382d]" onClick={() => void loadAll()}><RotateCcw />Erneut versuchen</Button>
            </div></div>
          ) : (
            <Tabs value={view} onValueChange={(value) => setView(value as ViewMode)} className="flex min-h-0 flex-1 flex-col">
              <TabsContent value="tree" className="m-0 flex min-h-0 flex-1 flex-col">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e7eee9] bg-[#f8faf9] px-4 py-3">
                  <div className="flex min-w-0 flex-wrap items-center gap-3">
                    <Select value={activeTreeId} onValueChange={(value) => setActiveTree(String(value))}>
                      <SelectTrigger aria-label="Stammbaumansicht auswählen" className="h-10 w-56 border-[#d6e2dc] bg-white"><span className="truncate">{activeTree?.name || 'Stammbaum auswählen'}</span></SelectTrigger>
                      <SelectContent>{trees.map((tree) => <SelectItem key={tree.id} value={tree.id}>{tree.name}</SelectItem>)}</SelectContent>
                    </Select>
                    <span className="text-sm text-[#6e8079]">{unfolded ? `${shownPeople.length} von ${treePeople.length}` : treePeople.length} Personen · {layout.levelCount} Generationen</span>
                    {mainPersonId && <label className="flex cursor-pointer items-center gap-2 text-sm text-[#39584d]" title="Hauptlinie: die Hauptperson mit ihren Vorfahren und Nachkommen. Geschwister und Ehepartner klappt man an den Karten auf.">
                      <Switch checked={!unfoldState.all} onCheckedChange={(checked) => showEveryone(activeTreeId, !checked)} aria-label="Nur die Hauptlinie anzeigen" />
                      {unfoldState.all ? 'Alle Personen' : 'Hauptlinie'}
                    </label>}
                    {unfolded && unfolded.open.size > 0 && <Button size="sm" variant="ghost" className="h-8 text-[#39584d]" onClick={() => foldAll(activeTreeId)} title="Alles Aufgeklappte wieder ausblenden"><FoldVertical />Einklappen</Button>}
                    <label className="flex cursor-pointer items-center gap-2 text-sm text-[#39584d]">
                      <Switch checked={cardStyle === 'detailed'} onCheckedChange={(checked) => updateSettings({ cardStyle: checked ? 'detailed' : 'compact' })} aria-label="Detailansicht der Karten" />
                      {cardStyle === 'detailed' ? 'Detailansicht' : 'Kurzansicht'}
                    </label>
                    {search.trim() && <span className="rounded-full bg-[#fff6d1] px-2.5 py-0.5 text-xs font-medium text-[#8a6a12]">{hits?.shown ?? 0} Treffer gelb markiert{hits?.folded ? ` · ${hits.folded} ausgeblendet` : ''}</span>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {canEdit && <Button size="sm" variant="outline" onClick={() => openMembers()} disabled={!activeTree}><Users />Personen auswählen</Button>}
                    {canEdit && <Button size="sm" variant="outline" onClick={() => setTreeManagerOpen(true)}><FolderPlus />Ansichten verwalten</Button>}
                  </div>
                </div>
                {!treePeople.length
                  ? <TreeEmptyState onManage={() => openMembers()} />
                  : <FamilyTree layout={layout} people={shownPeople} cardStyle={cardStyle} recordLinks={recordLinks} selectedId={selectedId} matchIds={matchIds} issues={issues} onSelect={(id) => selectPerson(id ?? '')} onRemoveFromTree={(id) => void removeFromTree(id)}
                      onReorderRow={(entries) => { if (activeTreeId) void attempt(() => saveRowOrder(activeTreeId, entries)); }}
                      onResetPositions={(ids) => { if (activeTreeId) void attempt(() => resetCardPositions(activeTreeId, ids)); }}
                      onSetRoot={(id) => { if (activeTreeId) void attempt(() => setTreeRoot(activeTreeId, id)); }}
                      onShowKinship={setKinshipId}
                      hasManualPositions={Object.keys(activeTree?.positions ?? {}).length > 0}
                      onAddPeople={() => openMembers()}
                      colors={colors}
                      canEdit={canEdit}
                      // Umsortieren nur, wenn alle zu sehen sind: Die gespeicherte Reihenfolge gilt für
                      // die ganze Reihe – mit ausgeblendeten Karten geriete sie durcheinander.
                      canArrange={canEdit && !unfolded}
                      unfolded={unfolded}
                      onToggleRelatives={(id) => toggleRelatives(activeTreeId, id)}
                      onFullscreenChange={setTreeFullscreen}
                      revision={treeRevision} />}
              </TabsContent>
              <TabsContent value="list" className="m-0 min-h-[650px]">
                <div className="border-b border-[#e7eee9] bg-[#f8faf9] px-4 py-3 text-sm text-[#5f766c]">Zentrale Personendatenbank · Personen können mehreren Stammbaumansichten zugeordnet werden.</div>
                <Table>
                  <TableHeader><TableRow>
                    <TableHead><SortHeader label="Name" column="name" active={sortKey} direction={sortDirection} onSort={sortBy} /></TableHead>
                    <TableHead><SortHeader label="Geburtsdatum" column="birthDate" active={sortKey} direction={sortDirection} onSort={sortBy} /></TableHead>
                    <TableHead><SortHeader label="Sterbedatum" column="deathDate" active={sortKey} direction={sortDirection} onSort={sortBy} /></TableHead>
                    <TableHead><SortHeader label="Alter" column="age" active={sortKey} direction={sortDirection} onSort={sortBy} /></TableHead>
                    <TableHead><SortHeader label="Geburtsort" column="birthPlace" active={sortKey} direction={sortDirection} onSort={sortBy} /></TableHead>
                    <TableHead><SortHeader label="Beruf" column="occupation" active={sortKey} direction={sortDirection} onSort={sortBy} /></TableHead>
                    <TableHead className="w-12" />
                  </TableRow></TableHeader>
                  <TableBody>{sortedPeople.map((person) => <TableRow key={person.id} data-state={selectedId === person.id ? 'selected' : undefined} className="cursor-pointer" onClick={() => selectPerson(person.id)}>
                    <TableCell className="font-medium">
                      <span className={issues.has(person.id) ? 'flex items-center gap-1.5 text-[#c0392b]' : undefined}>
                        {issues.has(person.id) && <TriangleAlert className="size-4 shrink-0" aria-hidden />}{fullName(person)}
                      </span>
                      {person.birthName && <span className="block text-xs font-normal italic text-[#7d918a]">geb. {person.birthName}</span>}
                      {issues.get(person.id)?.map((issue) => <span key={issue.rule + issue.text} className="block text-xs font-normal text-[#c0392b]">{issue.text}</span>)}
                    </TableCell>
                    <TableCell>{person.birthDate ? formatDate(person.birthDate, undefined, person.birthDateUncertain) : '—'}</TableCell>
                    <TableCell>{person.deathDate ? formatDate(person.deathDate, undefined, person.deathDateUncertain) : '—'}</TableCell>
                    <TableCell><AgeCell age={ages.get(person.id)} /></TableCell>
                    <TableCell>{person.birthPlace || '—'}</TableCell>
                    <TableCell>{person.occupation || '—'}</TableCell>
                    <TableCell><ChevronRight className="size-4 text-[#789086]" /></TableCell>
                  </TableRow>)}</TableBody>
                </Table>
                {!filtered.length && <div className="grid h-72 place-items-center text-[#71877e]">Keine Personen gefunden.</div>}
              </TabsContent>
              <TabsContent value="reports" className="m-0 min-h-[650px]">
                <ReportsPanel people={people} marriages={marriages} onSelect={(id) => { selectPerson(id); setView('tree'); }} />
              </TabsContent>
              <TabsContent value="settings" className="m-0 min-h-[650px]">
                <GeneralSettings
                  canEdit={canEdit} orientation={orientation} onOrientationChange={(next) => updateSettings({ orientation: next })}
                  onExportExcel={() => exportExcel(people, marriages)} onExportGedcom={() => exportGedcom(people, marriages)}
                  onBackup={downloadBackup} onRestore={() => setRestoreOpen(true)} onImport={() => setImportOpen(true)}
                />
                <SettingsPanel
                  limits={checkLimits} flaggedCount={issues.size} totalCount={people.length}
                  colors={colors} onColorsChange={(next) => updateSettings({ colors: next })}
                  onChange={(patch: Partial<CheckLimits>) => updateSettings({ checkLimits: { ...checkLimits, ...patch } })}
                />
                {canEdit && session?.mode === 'google' && <AccessPanel currentEmail={identity.email} />}
              </TabsContent>
            </Tabs>
          )}
        </section>

        {selected && <div className={treeFullscreen ? 'fixed right-4 top-4 bottom-4 z-[60] w-[370px] max-w-[calc(100vw-2rem)] overflow-y-auto' : view === 'tree' ? 'min-h-0 lg:overflow-y-auto lg:rounded-[26px]' : 'contents'}>
          <PersonDetails
            person={selected} byId={byId} childPeople={children} marriages={selectedMarriages} age={ages.get(selected.id)} issues={issues.get(selected.id)}
            canEdit={canEdit}
            onEdit={() => openEdit(selected)} onDelete={() => setDeleteOpen(true)} onClose={() => selectPerson('')} onSelect={selectPerson} onNotice={notify}
            onDocumentsChanged={() => void reloadRecordLinks()}
          />
        </div>}
      </div>

      <TreeManagerDialog open={treeManagerOpen} onOpenChange={setTreeManagerOpen} trees={trees} activeTreeId={activeTreeId} onActivate={setActiveTree}
        onCreate={async (name) => { const created = await createTree(name); setActiveTree(created.id); }} onCopy={async (treeId, name) => { const created = await copyTree(treeId, name); setActiveTree(created.id); }} onRename={renameTree} onDelete={deleteTree} onManageMembers={openMembers} />
      <RestoreDialog open={restoreOpen} onOpenChange={setRestoreOpen} onRestored={async (summary) => { await loadAll(); notify(summary); }} />
      <KinshipDialog personId={kinshipId} people={people} onClose={() => setKinshipId(null)} onSelect={selectPerson} />
      <TreeMembersDialog
        open={manageTreeOpen} onOpenChange={setManageTreeOpen} treeName={activeTree?.name ?? ''}
        people={people} selectedIds={draftMemberIds} onChange={setDraftMemberIds} onSubmit={submitTreeMembers}
      />
      <PersonDialog open={editorOpen} onOpenChange={setEditorOpen} form={form} setField={setField} people={people} editingId={editingId} busy={saving} onSubmit={submitPerson} marriageDrafts={marriageDrafts} setMarriageDrafts={setMarriageDrafts} records={records} setRecord={setRecord} error={formError} />
      <ImportDialog open={importOpen} onOpenChange={setImportOpen} rows={importRows} fileName={importName} error={importError} replace={replaceOnImport} setReplace={setReplaceOnImport} onFile={handleExcel} onTemplate={downloadTemplate} onImport={executeImport} existingCount={people.length} busy={importing} />
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Person wirklich löschen?</AlertDialogTitle><AlertDialogDescription>{selected ? `${fullName(selected)} wird dauerhaft aus der lokalen Datenbank entfernt – samt Ehen und Urkunden. Verknüpfungen bei Angehörigen werden gelöst.` : ''}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Abbrechen</AlertDialogCancel><AlertDialogAction variant="destructive" onClick={confirmDelete}><Trash2 />Löschen</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
      {notice && <output className="fixed bottom-5 left-1/2 z-[80] -translate-x-1/2 rounded-xl bg-[#102f27] px-4 py-3 text-sm font-medium text-white shadow-xl"><Sparkles className="mr-2 inline size-4 text-[#a9d7c4]" />{notice}</output>}
    </main>
  );
}

function AgeCell({ age }: { age?: AgeInfo }) {
  if (!age || age.years === null) return <span className="text-[#9aaba3]">—</span>;
  if (age.implausible) return <span className="whitespace-nowrap text-[#9aaba3]" title={age.label}>† unbekannt</span>;
  return <span className="whitespace-nowrap" title={age.label}>{age.deceased && <span className="mr-1 text-[#7d918a]">†</span>}{age.years === 0 ? 'unter 1' : `${age.approximate ? 'ca. ' : ''}${age.years}`}<span className="ml-1 text-[#7d918a]">{age.years !== null && age.years <= 1 ? 'Jahr' : 'Jahre'}</span></span>;
}

function SortHeader({ label, column, active, direction, onSort }: { label: string; column: SortKey; active: SortKey; direction: 'asc' | 'desc'; onSort: (column: SortKey) => void }) {
  const Icon = active === column ? direction === 'asc' ? ArrowUp : ArrowDown : ArrowUpDown;
  return <button type="button" onClick={() => onSort(column)} className="flex w-full items-center gap-1.5 py-1 text-left font-medium hover:text-[#124a3b]" aria-label={`${label} sortieren`}><span>{label}</span><Icon className={`size-3.5 ${active === column ? 'text-[#28604e]' : 'text-[#91a39b]'}`} /></button>;
}

function TreeEmptyState({ onManage }: { onManage: () => void }) {
  return <div className="grid min-h-[620px] place-items-center"><div className="max-w-sm text-center"><span className="mx-auto mb-4 grid size-16 place-items-center rounded-3xl bg-[#e6f0eb] text-[#28604e]"><GitBranch className="size-7" /></span><h2 className="font-serif text-2xl font-semibold">Noch keine Personen in dieser Ansicht</h2><p className="mt-2 text-[#6f847b]">Wähle Personen aus der zentralen Datenbank für diesen Stammbaum aus.</p><Button className="mt-5 bg-[#124a3b]" onClick={onManage}><Users />Personen auswählen</Button></div></div>;
}
