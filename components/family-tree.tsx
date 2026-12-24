'use client';

// In SVG gibt es kein <button> und kein <img> – Rolle plus aria-label ist dort der vorgesehene Weg.
// oxlint-disable jsx-a11y/prefer-tag-over-role
// Die Zeichenfläche ist trotz role="img" bedienbar: Ziehen, Zoomen, Auswählen, Rechtsklick. Die
// Rolle beschreibt, was Screenreader vorfinden; die Karten darin sind einzeln fokussierbar.
// oxlint-disable jsx-a11y/no-noninteractive-element-interactions
// Das Kontextmenü entsteht erst durch den Rechtsklick; der Fokus gehört dann hinein, damit
// Escape und Tastaturbedienung sofort greifen.
// oxlint-disable jsx-a11y/no-autofocus

import { MouseEvent, PointerEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Crosshair, Expand, Hand, Maximize2, Minimize2, Minus, Move, Network, Plus, RotateCcw, Star, UserMinus, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useFullscreen } from '@/lib/client/use-fullscreen';
import { calculateAge, formatDate, year } from '@/lib/age';
import type { PersonIssue } from '@/lib/checks';
import { marriageFacts } from '@/lib/marriage-facts';
import { fullName, life } from '@/lib/person-format';
import type { TreeColors } from '@/lib/store/settings-store';
import { ROW_GAP, isUnknownParent, layoutWithPositions, type Position, type TreeLayout } from '@/lib/tree-layout';
import type { DocumentType, Person, RecordLink, TreeCardStyle } from '@/lib/types';

/** Kartenmaße je Darstellung – vier bzw. fünf feste Zeilen (siehe `cardLines`). */
export const CARD_SIZES: Record<TreeCardStyle, { width: number; height: number }> = {
  compact: { width: 200, height: 104 },
  detailed: { width: 250, height: 128 },
};

/** Ein Textabschnitt; mit `href` wird er zum Link auf die Online-Quelle (z. B. Matricula). */
type Part = { text: string; href?: string; size?: number; weight?: number; muted?: boolean };
/** `fitted`: Die Zeile ist schon auf die Kartenbreite gerechnet – das Zeichnen kürzt sie nicht mehr. */
type CardLine = { parts: Part[]; size: number; bold?: boolean; italic?: boolean; muted?: boolean; fitted?: boolean };

/** Quellenlinks einer Person je Urkundenart. */
type Links = Partial<Record<DocumentType, string>>;

/**
 * Textzeilen einer Karte. Die Zeilen stehen an festen Plätzen – eine Person ohne Geburtsnamen
 * lässt den zweiten Platz leer, statt alles darunter hochrutschen zu lassen. Nur so stehen
 * gleiche Angaben auf benachbarten Karten auch auf gleicher Höhe.
 */
/** „Johann Max Stephan Muster“ → „Johann M. S. Muster“: Rufname bleibt, weitere Vornamen werden Initialen. */
function shortName(person: Person): string {
  const [first, ...rest] = person.firstName.trim().split(/\s+/);
  return [first, ...rest.map((word) => `${word.charAt(0)}.`), person.lastName].filter(Boolean).join(' ');
}

/** Grobe Textbreite in Pixeln – 0,56 em je Zeichen trifft die verwendete Schrift gut genug. */
const textWidth = (text: string, size: number) => text.length * size * 0.56;

function cardLines(person: Person, style: TreeCardStyle, links: Links, cardWidth: number): CardLine[] {
  const available = cardWidth - 28;
  const age = calculateAge(person.birthDate, person.deathDate);
  const plain = (text: string, size: number, extra: Partial<CardLine> = {}): CardLine => ({ parts: [{ text }], size, ...extra });
  const empty: CardLine = { parts: [], size: 11 };
  const withPlace = (parts: Part[], place?: string): CardLine =>
    ({ parts: place ? [...parts, { text: ` · ${place}` }] : parts, size: 11, muted: true });

  // Kopfzeile: Name, Alter in Klammern, Kreuz für Verstorbene. Nur die Jahreszahl – auf einer
  // 200 px breiten Karte kostet jedes weitere Zeichen den Platz für den Namen.
  const years = age.years !== null && !age.implausible && !age.invalid ? `(${age.approximate ? 'ca. ' : ''}${age.years})` : '';
  const suffix = [years, person.deathDate && '†'].filter(Boolean).join(' ');
  // Der Name ist das Wichtigste auf der Karte und steht deshalb größer; Alter und Kreuz folgen
  // kleiner und gedämpft. Die Kopfzeile darf das Alter nie verlieren – ein „(ca.…“ sagt weniger
  // als gar nichts. Passt der Name nicht, wird erst die Schrift stufenweise kleiner, dann werden
  // weitere Vornamen zu Initialen, zuletzt wird der Name gekürzt; das Alter bleibt stehen.
  const TAIL_SIZE = 11;
  const tail: Part[] = suffix ? [{ text: ` ${suffix}`, size: TAIL_SIZE, weight: 400, muted: true }] : [];
  const tailWidth = suffix ? textWidth(` ${suffix}`, TAIL_SIZE) : 0;
  const headLine = (name: string, size: number): CardLine => ({ parts: [{ text: name }, ...tail], size, bold: true, fitted: true });
  const head = (() => {
    for (const size of [15, 14, 13]) {
      if (textWidth(fullName(person), size) + tailWidth <= available) return headLine(fullName(person), size);
      if (textWidth(shortName(person), size) + tailWidth <= available) return headLine(shortName(person), size);
    }
    const room = Math.max(4, Math.floor((available - tailWidth) / (13 * 0.56)) - 1);
    return headLine(`${shortName(person).slice(0, room)}…`, 13);
  })();
  const birthName = person.birthName ? plain(`geb. ${person.birthName}`, 11, { italic: true, muted: true }) : empty;

  if (style === 'compact') {
    const parts: Part[] = [{ text: year(person.birthDate, person.birthDateUncertain) || '?', href: links.geburtsurkunde }];
    if (person.deathDate) parts.push({ text: '–' }, { text: year(person.deathDate, person.deathDateUncertain), href: links.sterbeurkunde });
    return [head, birthName, { parts, size: 12, muted: true }, person.birthPlace ? plain(person.birthPlace, 11, { muted: true }) : empty];
  }

  return [
    head,
    birthName,
    person.birthDate || person.birthPlace
      ? withPlace([{ text: '* ' }, { text: formatDate(person.birthDate, '?', person.birthDateUncertain), href: links.geburtsurkunde }], person.birthPlace)
      : empty,
    person.deathDate || person.deathPlace
      ? withPlace([{ text: '† ' }, { text: formatDate(person.deathDate, '?', person.deathDateUncertain), href: links.sterbeurkunde }], person.deathPlace)
      : empty,
    person.residence ? plain(`Wohnort: ${person.residence}`, 11, { muted: true }) : empty,
  ];
}

/**
 * Waagrechter Teil einer Sammellinie. An Stellen, wo sie die Linie einer anderen Familie
 * überquert, wird ein kleiner Bogen gezeichnet – so ist erkennbar, dass sich dort nichts trifft.
 */
function busPath(fromX: number, toX: number, busY: number, hops: number[]): string {
  const direction = toX >= fromX ? 1 : -1;
  const radius = 7;
  const inRange = hops
    .filter((x) => Math.abs(x - fromX) > radius && Math.abs(x - toX) > radius)
    .sort((a, b) => direction * (a - b));
  const steps = inRange.map((x) => ` L${x - direction * radius} ${busY} Q${x} ${busY - 11} ${x + direction * radius} ${busY}`).join('');
  return `${steps} L${toX} ${busY}`;
}

type Props = {
  layout: TreeLayout;
  people: Person[];
  cardStyle: TreeCardStyle;
  /** Urkundenverweise – Datumsangaben mit Online-Quelle werden auf der Karte zu Links. */
  recordLinks: RecordLink[];
  selectedId: string;
  /** Suchtreffer – `null`, wenn keine Suche aktiv ist. */
  matchIds: Set<string> | null;
  /** Plausibilitätsbefunde je Person – die Karten werden rot umrandet und markiert. */
  issues: Map<string, PersonIssue[]>;
  /** `null` bedeutet: Auswahl aufheben (Klick auf leere Fläche). */
  onSelect: (id: string | null) => void;
  /** Entfernt die Person aus der aktiven Ansicht – Eintrag des Kontextmenüs. */
  onRemoveFromTree: (id: string) => void;
  /** Speichert die neue Reihenfolge einer Ebene – die ganze Reihe, nicht nur die gezogene Karte. */
  onReorderRow: (entries: { personId: string; x: number; y: number }[]) => void;
  /** Gibt eine Reihe (die genannten Karten) oder mit `null` die ganze Ansicht an die automatische Anordnung zurück. */
  onResetPositions: (ids: string[] | null) => void;
  /** Legt die Hauptperson fest oder hebt sie mit `null` auf. */
  onSetRoot: (id: string | null) => void;
  /** Öffnet die Verwandtschaftsansicht einer Person. */
  onShowKinship: (id: string) => void;
  /** Ob überhaupt Karten von Hand gesetzt sind – steuert den Eintrag im Kontextmenü. */
  hasManualPositions: boolean;
  /** Öffnet die Personenauswahl der Ansicht. */
  onAddPeople: () => void;
  /** Kartenhintergründe und Generationsstreifen – im Reiter „Einstellungen“ wählbar. */
  colors: TreeColors;
  /** Meldet der Seite, ob der Stammbaum gerade den ganzen Bildschirm füllt. */
  onFullscreenChange?: (active: boolean) => void;
  /** Betrachter dürfen nichts verschieben und bekommen im Kontextmenü nur die Leseeinträge. */
  canEdit: boolean;
  /** Ob Karten von Hand umsortiert werden dürfen – nur, solange die ganze Ansicht zu sehen ist. */
  canArrange: boolean;
  /**
   * Stand des Ein- und Ausklappens, solange nur die Hauptlinie gezeigt wird: je Karte die Zahl
   * der ausgeblendeten Angehörigen und wer aufgeklappt ist. `null`: alle Personen sind zu sehen.
   */
  unfolded: { hidden: Map<string, number>; open: Set<string> } | null;
  /** Blendet die nächsten Angehörigen einer Person ein oder wieder aus. */
  onToggleRelatives: (id: string) => void;
  /** Erzwingt ein erneutes Einpassen, z. B. nach dem Wechsel der Ansicht. */
  revision: number;
};

type Camera = { x: number; y: number; k: number };

/**
 * Name einer Generation aus Sicht der Hauptperson – „Großelterngeneration“, „Kindergeneration“.
 * Ab drei „Ur“ wird gezählt. Ohne Hauptperson bleibt nur die Zählung von den Ältesten her.
 */
function generationLabel(level: number, rootLevel: number): string {
  const distance = level - rootLevel;
  if (distance === 0) return 'Hauptperson';
  const steps = Math.abs(distance);
  const base = distance < 0 ? ['Elterngeneration', 'Großelterngeneration'] : ['Kindergeneration', 'Enkelgeneration'];
  if (steps <= 2) return base[steps - 1];
  const urs = steps - 2;
  const stem = distance < 0 ? 'großelterngeneration' : 'enkelgeneration';
  if (urs === 1) return `Ur${stem}`;
  if (urs === 2) return `Urur${stem}`;
  return `${urs}×Ur-${stem.charAt(0).toUpperCase()}${stem.slice(1)}`;
}

const MIN_ZOOM = 0.2;
/** Kleiner wird die Ausgangsansicht nicht: Darunter sind die Karten nicht mehr zu lesen. */
const HOME_ZOOM = 0.55;
const MAX_ZOOM = 2.5;
const CLICK_TOLERANCE = 4;

const COLORS = {
  card: 'white', cardStroke: '#cfdcd5',
  male: '#eaf3f7', maleStroke: '#b3cfd8',
  female: '#fbeef0', femaleStroke: '#e3bcc0',
  issue: '#c0392b',
  root: '#c9962b',
  selected: '#e6f2ec', selectedStroke: '#2f6b58',
  match: '#fff6d1', matchStroke: '#e0b23a',
  line: '#1c1c1c', lineActive: '#2f6b58',
  marriage: '#1c1c1c', marriageActive: '#2f6b58', coParents: '#5a5a5a',
};

/**
 * Stammbaum-Zeichenfläche mit eigener Kamera: Ziehen verschiebt immer, das Mausrad zoomt um
 * den Zeiger, ein Klick auf leere Fläche hebt die Auswahl auf.
 */
export function FamilyTree({ layout: base, people, cardStyle, recordLinks, selectedId, matchIds, issues, onSelect, onRemoveFromTree, onReorderRow, onResetPositions, onSetRoot, onShowKinship, hasManualPositions, onAddPeople, colors, onFullscreenChange, canEdit, canArrange, unfolded, onToggleRelatives, revision }: Props) {
  const { cardWidth, cardHeight } = base;
  // Zeichenbreite pro Zeichen (grob) zum Kürzen langer Texte.
  const maxChars = (size: number) => Math.floor((cardWidth - 28) / (size * 0.56));
  // Person → Urkundenart → erster Quellenlink
  const linksOf = useMemo(() => {
    const map = new Map<string, Links>();
    recordLinks.forEach((link) => {
      if (!link.sourceUrl) return;
      const entry = map.get(link.personId) ?? {};
      entry[link.documentType] ??= link.sourceUrl;
      map.set(link.personId, entry);
    });
    return map;
  }, [recordLinks]);
  const byId = useMemo(() => new Map(people.map((person) => [person.id, person])), [people]);
  const rowTops = useMemo(() => [...new Set([...base.positions].filter(([id]) => !base.unassignedIds.has(id)).map(([, position]) => position.y))].sort((a, b) => a - b), [base]);
  // Je Reihe die Generation (Ebene 0 = die Ältesten) – für die Beschriftung am linken Rand.
  const rowLevels = useMemo(() => {
    const byTop = new Map<number, number>();
    base.positions.forEach((position, id) => {
      if (base.unassignedIds.has(id) || byTop.has(position.y)) return;
      const level = base.levels.get(id);
      if (level !== undefined) byTop.set(position.y, level);
    });
    return byTop;
  }, [base]);
  const rootLevel = base.rootId ? base.levels.get(base.rootId) : undefined;
  const oldestLevel = rowLevels.size ? Math.min(...rowLevels.values()) : 0;
  const containerRef = useRef<HTMLDivElement>(null);
  const fullscreen = useFullscreen(containerRef);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [camera, setCamera] = useState<Camera>({ x: 0, y: 0, k: 1 });
  const [dragging, setDragging] = useState(false);
  const [menu, setMenu] = useState<{ personId: string | null; x: number; y: number } | null>(null);
  // Während des Ziehens gilt die Vorschau-Position; gespeichert wird erst beim Loslassen.
  // Während des Ziehens gilt die Vorschau: Der ganze Block (Ehepaar) rutscht waagrecht mit,
  // die Ebene bleibt. Gespeichert wird erst beim Loslassen – als neue Reihenfolge der Reihe.
  const [held, setHeld] = useState<{ id: string; positions: Record<string, Position> } | null>(null);
  const layout = useMemo(() => held ? layoutWithPositions(base, held.positions) : base, [base, held]);
  const drag = useRef({ pointerId: -1, startX: 0, startY: 0, cameraX: 0, cameraY: 0, moved: false, targetId: null as string | null, targetUrl: null as string | null, toggleId: null as string | null, unitOrigins: null as Record<string, Position> | null });
  // Die Karte, die beim nächsten Umbau des Baums an ihrer Stelle auf dem Bildschirm bleiben soll.
  const anchor = useRef<string | null>(null);
  const previous = useRef(base);
  const toggleRelatives = (id: string) => { anchor.current = id; onToggleRelatives(id); };

  useEffect(() => { onFullscreenChange?.(fullscreen.active); }, [fullscreen.active, onFullscreenChange]);

  // Tastatur: F schaltet Vollbild um, Escape verlässt es. Nicht, während in einem Feld getippt wird.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
      // Strg+F ist die Suche des Browsers, und hinter einem offenen Dialog hat der Baum Pause.
      if (event.ctrlKey || event.metaKey || event.altKey || document.querySelector('[role="dialog"]')) return;
      if (event.key === 'f' || event.key === 'F') { event.preventDefault(); fullscreen.toggle(); }
      if (event.key === 'Escape' && fullscreen.active) fullscreen.exit();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [fullscreen]);

  // Größe der Zeichenfläche verfolgen.
  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    let before = { width: 0, height: 0 };
    const observer = new ResizeObserver(([entry]) => {
      const next = { width: entry.contentRect.width, height: entry.contentRect.height };
      const { width, height } = before;
      before = next;
      setSize(next);
      // Was in der Mitte stand, bleibt in der Mitte – etwa die Hauptperson, wenn daneben die
      // Detailansicht auf- oder zugeht, das Fenster wächst oder der Baum ins Vollbild wechselt.
      if (width && height && next.width && next.height) {
        setCamera((current) => ({ ...current, x: current.x + (next.width - width) / 2, y: current.y + (next.height - height) / 2 }));
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Der ResizeObserver meldet die Größe erst mit dem nächsten Zeichnen – in einem verdeckten
  // Fenster womöglich gar nicht. Für das Einpassen genügt die aktuelle Größe des Containers.
  /**
   * Der Teil der Zeichenfläche, der gerade auf dem Bildschirm liegt. Neben einer langen
   * Detailansicht wird die Fläche höher als das Fenster – eingepasst und gezoomt wird aber
   * dorthin, wo man hinsieht, nicht in die Mitte einer Fläche, die halb unter dem Rand liegt.
   */
  const viewport = () => {
    const element = containerRef.current;
    const width = size.width || element?.clientWidth || 0;
    const height = size.height || element?.clientHeight || 0;
    if (!element) return { width, height, top: 0 };
    const rect = element.getBoundingClientRect();
    const top = Math.max(0, -rect.top);
    const visible = Math.min(height, window.innerHeight - rect.top) - top;
    return visible >= 240 ? { width, height: visible, top } : { width, height, top: 0 };
  };

  const fit = () => {
    const { width, height, top } = viewport();
    if (!width || !height) return;
    // Der ganze Baum, mittig im sichtbaren Ausschnitt.
    const k = Math.max(MIN_ZOOM, Math.min(1, (width - 48) / base.width, (height - 48) / base.height));
    setCamera({ k, x: (width - base.width * k) / 2, y: top + Math.max(24, (height - base.height * k) / 2) });
  };

  /** Rückt die Hauptperson genau in die Mitte des sichtbaren Ausschnitts – waagrecht und senkrecht. */
  const centerOnRoot = (k: number) => {
    const root = base.rootId ? base.positions.get(base.rootId) : undefined;
    const { width, height, top } = viewport();
    if (!root || !width || !height) return false;
    setCamera({ k, x: width / 2 - (root.x + cardWidth / 2) * k, y: top + height / 2 - (root.y + cardHeight / 2) * k });
    return true;
  };

  /**
   * Ausgangsansicht: die Hauptperson in der Mitte, so groß wie möglich. Passt der ganze Baum um
   * sie herum ins Bild, wird er eingepasst; sonst bleibt die Schrift lesbar und der Rest liegt
   * einen Zug mit der Maus entfernt. Ohne Hauptperson wird der ganze Baum eingepasst.
   */
  const home = () => {
    const root = base.rootId ? base.positions.get(base.rootId) : undefined;
    const { width, height } = viewport();
    if (!root || !width || !height) { fit(); return; }
    const centerX = root.x + cardWidth / 2;
    const centerY = root.y + cardHeight / 2;
    const around = Math.min(1, (width / 2 - 24) / Math.max(centerX, base.width - centerX), (height / 2 - 24) / Math.max(centerY, base.height - centerY));
    centerOnRoot(Math.max(HOME_ZOOM, around));
  };

  /** Originalgröße – mit der Hauptperson in der Mitte, sonst mit dem Anfang des Baums im Bild. */
  const actualSize = () => {
    const { width, height, top } = viewport();
    const root = base.rootId ? base.positions.get(base.rootId) : undefined;
    setCamera(root
      ? { k: 1, x: width / 2 - (root.x + cardWidth / 2), y: top + height / 2 - (root.y + cardHeight / 2) }
      : { k: 1, x: base.width <= width ? (width - base.width) / 2 : 24, y: top + 24 });
  };

  /** Zoomen um die Mitte des sichtbaren Ausschnitts. */
  const zoomCentered = (factor: number) => {
    const { width, height, top } = viewport();
    zoomAt(factor, width / 2, top + height / 2);
  };

  // Ändert sich der Baum, bleibt der Blick, wo er war: Die Karte, an der gerade auf- oder
  // zugeklappt wurde – sonst die Hauptperson –, behält ihren Platz auf dem Bildschirm, alles
  // andere ordnet sich um sie herum neu. Vor dem Zeichnen, damit nichts springt.
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = base;
    const wanted = anchor.current;
    anchor.current = null;
    if (before === base) return;
    const id = [wanted, base.rootId].find((candidate) => candidate && before.positions.has(candidate) && base.positions.has(candidate));
    if (!id) return;
    const from = before.positions.get(id)!;
    const to = base.positions.get(id)!;
    if (from.x === to.x && from.y === to.y) return;
    // oxlint-disable-next-line react/react-compiler
    setCamera((current) => ({ ...current, x: current.x + (from.x - to.x) * current.k, y: current.y + (from.y - to.y) * current.k }));
  }, [base]);

  // Ausgangsansicht nach dem Wechsel der Ansicht, der Hauptperson oder der Richtung. Der Zoomfaktor
  // hängt von der gemessenen Größe des Containers ab – die steht erst nach dem Rendern fest, deshalb
  // setzt der Effekt hier bewusst Zustand. Ohne Hauptperson gibt es keinen Ankerpunkt; dann wird
  // wie bisher nach jeder Änderung der Ausmaße neu eingepasst.
  const unanchored = base.rootId ? '' : `${base.width}x${base.height}`;
  // oxlint-disable-next-line react/react-compiler
  useEffect(() => { home(); }, [base.orientation, base.rootId, unanchored, revision, size.width > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const zoomAt = (factor: number, pivotX: number, pivotY: number) => setCamera((current) => {
    const k = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, current.k * factor));
    const ratio = k / current.k;
    return { k, x: pivotX - (pivotX - current.x) * ratio, y: pivotY - (pivotY - current.y) * ratio };
  });

  // Mausrad muss das Scrollen der Seite unterdrücken – das geht nur mit einem nicht-passiven Listener.
  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      zoomAt(Math.exp(-event.deltaY * 0.0015), event.clientX - rect.left, event.clientY - rect.top);
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, []);

  /** Menü an der Zeigerstelle – auf einer Karte für diese Person, sonst für die Ansicht. */
  const openMenu = (event: { clientX: number; clientY: number; currentTarget: SVGSVGElement }, personId: string | null) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setMenu({ personId, x: event.clientX - rect.left, y: event.clientY - rect.top });
  };

  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    // Die getroffene Karte jetzt merken: nach setPointerCapture meldet der Browser alle
    // weiteren Zeigerereignisse mit der Zeichenfläche als Ziel, nicht mehr mit der Karte.
    const targetId = (event.target as Element).closest('[data-person-id]')?.getAttribute('data-person-id') ?? null;
    const targetUrl = (event.target as Element).closest('[data-record-url]')?.getAttribute('data-record-url') ?? null;
    const toggleId = (event.target as Element).closest('[data-toggle-id]')?.getAttribute('data-toggle-id') ?? null;
    // Auf einer Karte verschiebt das Ziehen den ganzen Block der Karte, auf leerer Fläche die
    // Kamera. Platzhalter lassen sich nicht ziehen – sie haben keinen Datensatz, an dem eine
    // Reihenfolge hängen könnte.
    const movable = canArrange && targetId && !targetUrl && !toggleId && !isUnknownParent(targetId) && !base.unassignedIds.has(targetId);
    const unitOrigins = movable
      ? Object.fromEntries((base.unitOf.get(targetId) ?? [targetId]).map((id) => [id, base.positions.get(id)!]))
      : null;
    drag.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, cameraX: camera.x, cameraY: camera.y, moved: false, targetId, targetUrl, toggleId, unitOrigins };
    // Schlägt fehl, wenn der Zeiger inzwischen weg ist – dann wird eben ohne Capture gezogen.
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* nicht kritisch */ }
    setDragging(true);
  };
  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    if (drag.current.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.current.startX;
    const dy = event.clientY - drag.current.startY;
    if (!drag.current.moved && Math.hypot(dx, dy) > CLICK_TOLERANCE) drag.current.moved = true;
    if (!drag.current.moved) return;
    const { targetId, unitOrigins } = drag.current;
    if (targetId && unitOrigins) {
      // Der Zeigerweg zählt in Bildschirmpixeln, die Karte liegt im gezoomten Koordinatensystem.
      // Nur waagrecht: Die Ebene ist die Generation, die lässt sich nicht verschieben.
      const positions = Object.fromEntries(Object.entries(unitOrigins).map(([id, origin]) => [id, { x: origin.x + dx / camera.k, y: origin.y }]));
      setHeld({ id: targetId, positions });
      return;
    }
    setCamera((current) => ({ ...current, x: drag.current.cameraX + dx, y: drag.current.cameraY + dy }));
  };
  const onPointerUp = (event: PointerEvent<SVGSVGElement>) => {
    if (drag.current.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    const moved = drag.current.moved;
    const { targetId, unitOrigins } = drag.current;
    drag.current.pointerId = -1;
    setDragging(false);
    if (moved) {
      if (targetId && unitOrigins && held?.id === targetId) {
        // Die ganze Reihe speichern: gezogener Block mit seiner neuen Stelle, alle anderen
        // mit ihrer bisherigen. Sortiert nach x ergibt das die neue Reihenfolge.
        const level = base.levels.get(targetId);
        const entries = [...base.levels]
          .filter(([id, entryLevel]) => entryLevel === level && !isUnknownParent(id) && !base.unassignedIds.has(id))
          .map(([id]) => { const position = held.positions[id] ?? base.positions.get(id)!; return { personId: id, x: position.x, y: position.y }; });
        onReorderRow(entries);
        setHeld(null);
      }
      return;
    }
    // Klappsymbol: Angehörige ein- oder ausblenden – die Auswahl bleibt, wie sie ist.
    if (drag.current.toggleId) { toggleRelatives(drag.current.toggleId); return; }
    // Kurzer Klick: Quellenlink öffnen, Karte auswählen oder – auf leerer Fläche – Auswahl
    // aufheben und das Menü der Ansicht anbieten.
    if (drag.current.targetUrl) window.open(drag.current.targetUrl, '_blank', 'noopener');
    onSelect(drag.current.targetId);
    if (!drag.current.targetId && !drag.current.targetUrl) openMenu(event, null);
  };

  const onContextMenu = (event: MouseEvent<SVGSVGElement>) => {
    event.preventDefault();
    openMenu(event, (event.target as Element).closest('[data-person-id]')?.getAttribute('data-person-id') ?? null);
  };


  return (
    <div
      ref={containerRef}
      className={fullscreen.active
        ? 'fixed inset-0 z-50 bg-white'
        : 'relative min-h-[70dvh] flex-1 overflow-hidden lg:min-h-[420px]'}
    >
      <div className="absolute right-4 top-4 z-10 flex items-center gap-1 rounded-xl border border-[#dce7e0] bg-white/95 p-1 shadow-sm">
        <Button size="icon-sm" variant="ghost" onClick={() => zoomCentered(1 / 1.2)} aria-label="Verkleinern"><Minus /></Button>
        <span className="min-w-12 text-center text-xs font-semibold text-[#647b72]">{Math.round(camera.k * 100)}%</span>
        <Button size="icon-sm" variant="ghost" onClick={() => zoomCentered(1.2)} aria-label="Vergrößern"><Plus /></Button>
        {base.rootId && <Button size="icon-sm" variant="ghost" onClick={() => centerOnRoot(camera.k)} aria-label="Hauptperson in die Mitte rücken" title="Hauptperson in die Mitte"><Crosshair /></Button>}
        <Button size="icon-sm" variant="ghost" onClick={() => fit()} aria-label="Ganzen Stammbaum einpassen" title="Ganzen Stammbaum einpassen"><Maximize2 /></Button>
        <Button size="icon-sm" variant="ghost" onClick={actualSize} aria-label="Auf 100 % zurücksetzen" title="100 %"><RotateCcw /></Button>
        <Button
          size="icon-sm" variant="ghost" onClick={fullscreen.toggle}
          aria-label={fullscreen.active ? 'Vollbild verlassen' : 'Vollbild'} title={fullscreen.active ? 'Vollbild verlassen (Esc)' : 'Vollbild (F)'}
        >{fullscreen.active ? <Minimize2 /> : <Expand />}</Button>
      </div>
      {/* Bedienhinweis am unteren Rand der Fläche – dort kostet er keine Zeile der Werkzeugleiste. */}
      <p className="pointer-events-none absolute bottom-3 left-1/2 z-10 hidden -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full bg-white/85 px-3 py-1 text-xs text-[#6e8079] shadow-sm md:flex">
        <Hand className="size-3.5" />Ziehen verschiebt · Mausrad zoomt · Klick ins Leere hebt Auswahl auf
      </p>
      <svg
        width="100%" height="100%" role="img" aria-label="Interaktiver Stammbaum"
        className={`tree-grid block select-none ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`} style={{ touchAction: 'none' }}
        onPointerDown={(event) => { setMenu(null); onPointerDown(event); }} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
        onContextMenu={onContextMenu}
      >
        <g transform={`translate(${camera.x} ${camera.y}) scale(${camera.k})`}>
          {/* Generationsstreifen: jede Reihe bekommt einen eigenen, dezenten Hintergrund. Die
              Balken reichen weit über die Zeichenfläche hinaus, damit sie beim Verschieben
              nie einen Rand zeigen. */}
          {rowTops.map((top, index) => <rect
            key={`band-${top}`} x={-100000} width={200000} y={top - ROW_GAP / 2} height={cardHeight + ROW_GAP}
            fill={colors.bands[index % colors.bands.length]}
          />)}
          {/* Eltern ↔ Kind */}
          <g fill="none" strokeLinejoin="round">
            {layout.parentLinks.map((link) => {
              const active = link.childId === selectedId || link.parentIds.includes(selectedId);
              const path = Math.abs(link.to.y - link.from.y) > 20
                ? `M${link.from.x} ${link.from.y} V${link.busY}${busPath(link.from.x, link.to.x, link.busY, link.hops)} V${link.to.y}`
                : `M${link.from.x} ${link.from.y} L${link.to.x} ${link.to.y}`;
              return <path key={`parent-${link.childId}`} d={path} stroke={active ? COLORS.lineActive : COLORS.line} strokeWidth={active ? 4 : 3} />;
            })}
          </g>
          {/* Paare */}
          <g>
            {layout.couples.map((couple) => {
              const active = couple.aId === selectedId || couple.bId === selectedId;
              const middle = (couple.from.x + couple.to.x) / 2;
              // Der Link ins Ehebuch gehört zur Ehe selbst und gilt deshalb zuerst; als Rückfall
              // dient eine Heiratsurkunde mit Online-Quelle bei einem der beiden Partner.
              const marriageUrl = couple.marriage
                ? couple.marriage.sourceUrl ?? linksOf.get(couple.aId)?.heiratsurkunde ?? linksOf.get(couple.bId)?.heiratsurkunde
                : undefined;
              const wedding = couple.marriage?.marriageDate ? year(couple.marriage.marriageDate, couple.marriage.marriageDateUncertain) : '';
              const divorce = couple.marriage?.divorceDate ? year(couple.marriage.divorceDate) : '';
              // Ohne Datum, aber mit Urkundenlink bleibt das Ehezeichen als Anlaufpunkt stehen.
              const label = couple.marriage && (wedding || divorce || marriageUrl) ? '⚭' : '';
              const facts = couple.marriage ? marriageFacts(couple.marriage, [byId.get(couple.aId), byId.get(couple.bId)]).label : '';
              return <g key={`couple-${couple.aId}-${couple.bId}`}>
                <path d={`M${couple.from.x} ${couple.from.y} L${couple.to.x} ${couple.to.y}`} fill="none" stroke={couple.marriage ? (active ? COLORS.marriageActive : COLORS.marriage) : COLORS.coParents} strokeWidth={active ? 4 : 3} strokeDasharray={couple.marriage ? '6 5' : '2 6'} />
                {label && <g data-record-url={marriageUrl} className={marriageUrl ? 'cursor-pointer' : undefined}>
                  {(facts || marriageUrl) && <title>{[facts, marriageUrl && 'Klick öffnet das Ehebuch'].filter(Boolean).join('\n')}</title>}
                  {/* Ehezeichen über der Jahreszahl, groß genug zum Lesen – der breitere Spaltenabstand macht den Platz dafür. */}
                  <rect x={middle - 28} y={couple.from.y - 26} width={56} height={divorce ? 68 : 50} rx="12" fill="#fdf3f3" stroke={marriageUrl ? '#b8767c' : '#e9cfd0'} strokeWidth="1" />
                  <text x={middle} y={couple.from.y - 5} textAnchor="middle" fontSize="20" fill="#8d5f63">{label}</text>
                  {wedding && <text x={middle} y={couple.from.y + 16} textAnchor="middle" fontSize="13" fontWeight={650} fill="#8d5f63" textDecoration={marriageUrl ? 'underline' : undefined}>{wedding}</text>}
                  {divorce && <text x={middle} y={couple.from.y + 34} textAnchor="middle" fontSize="11" fill="#a2555d">⚯ {divorce}</text>}
                </g>}
              </g>;
            })}
          </g>
          {/* Karten – ein Stil für alle; Auswahl grün, Suchtreffer gelb, Geschlecht als farbige Kante.
              Zuletzt die abgeleiteten Karten für ausdrücklich unbekannte Eltern. */}
          {[...people, ...layout.placeholders].map((person) => {
            const position = layout.positions.get(person.id);
            if (!position) return null;

            // Platzhalter sehen aus wie eine gewöhnliche Karte – gleiche Farbe nach Geschlecht,
            // Name fett an derselben Stelle. Nur der gestrichelte Rand bleibt: Dahinter steckt
            // kein Personeneintrag, die Karte ist deshalb auch nicht auswählbar.
            if (isUnknownParent(person.id)) {
              const female = person.gender === 'weiblich';
              return <g key={person.id} transform={`translate(${position.x} ${position.y})`} aria-label={`${fullName(person)} – kein Eintrag vorhanden`}>
                <title>Ausdrücklich als unbekannt vermerkt – dazu gibt es keinen Personeneintrag</title>
                <rect
                  width={cardWidth} height={cardHeight} rx="18" strokeWidth="1.5" strokeDasharray="6 5"
                  fill={female ? colors.female : colors.male} stroke={female ? COLORS.femaleStroke : COLORS.maleStroke}
                />
                <rect x="0" y="18" width="4" height={cardHeight - 36} rx="2" fill={female ? '#e7bfc2' : '#b9d5dc'} />
                <text x="16" y={cardStyle === 'compact' ? 32 : 30} fontSize="13" fontWeight={650} fill="#19352d">{fullName(person)}</text>
                <text x="16" y={(cardStyle === 'compact' ? 32 : 30) + (cardStyle === 'compact' ? 18 : 19)} fontSize="11" fontStyle="italic" fill="#778a82">kein Eintrag vorhanden</text>
              </g>;
            }
            const selected = selectedId === person.id;
            const match = Boolean(matchIds?.has(person.id));
            const unassigned = layout.unassignedIds.has(person.id);
            const age = calculateAge(person.birthDate, person.deathDate);
            const found = issues.get(person.id);
            const isRoot = base.rootId === person.id;
            const hiddenCount = unfolded?.hidden.get(person.id) ?? 0;
            const open = Boolean(unfolded?.open.has(person.id));
            // Grundfarbe nach Geschlecht; Auswahl und Suchtreffer sind Rückmeldung auf eine
            // Handlung und gehen deshalb vor. Der rote Rand bleibt bei Auswahl nur als Marker
            // erhalten – der ist in jedem Zustand sichtbar.
            const fill = selected ? COLORS.selected : match ? COLORS.match
              : person.gender === 'weiblich' ? colors.female : person.gender === 'männlich' ? colors.male : colors.neutral;
            const stroke = selected ? COLORS.selectedStroke : match ? COLORS.matchStroke : found ? COLORS.issue : isRoot ? COLORS.root
              : person.gender === 'weiblich' ? COLORS.femaleStroke : person.gender === 'männlich' ? COLORS.maleStroke : COLORS.cardStroke;
            const lines = cardLines(person, cardStyle, linksOf.get(person.id) ?? {}, cardWidth);
            const lineGap = cardStyle === 'compact' ? 18 : 19;
            const firstY = cardStyle === 'compact' ? 32 : 30;
            return <g
              key={person.id} data-person-id={person.id} transform={`translate(${position.x} ${position.y})`}
              className="cursor-pointer outline-none" role="button" tabIndex={0}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(person.id); }
                // Plus und Minus klappen die Angehörigen der Karte auf und zu.
                if ((event.key === '+' && hiddenCount) || (event.key === '-' && open)) { event.preventDefault(); toggleRelatives(person.id); }
              }}
              aria-label={`${fullName(person)}, ${life(person)}, ${age.label}`} aria-pressed={selected}
            >
              <rect width={cardWidth} height={cardHeight} rx="18" fill={fill} stroke={stroke} strokeWidth={selected || match || found || isRoot ? 3 : 1.5} filter="drop-shadow(0 6px 12px rgba(22,58,47,.08))" />
              {/* Hauptperson: zusätzlicher goldener Ring und Stern – bleibt auch bei Auswahl sichtbar. */}
              {isRoot && <>
                <rect x="-5" y="-5" width={cardWidth + 10} height={cardHeight + 10} rx="22" fill="none" stroke={COLORS.root} strokeWidth="2" strokeDasharray="4 4" />
                <g transform={`translate(${cardWidth / 2} -12)`}>
                  <circle r="10" fill={COLORS.root} />
                  <text y="4" fontSize="12" textAnchor="middle" fill="white">★</text>
                  <title>Hauptperson dieser Ansicht – der Stammbaum ist auf sie zentriert</title>
                </g>
              </>}
              {/* Dezente Geschlechtskante links – ersetzt den früheren Kürzel-Kreis */}
              <rect x="0" y="18" width="4" height={cardHeight - 36} rx="2" fill={person.gender === 'weiblich' ? '#e7bfc2' : person.gender === 'männlich' ? '#b9d5dc' : '#d8e2dd'} />
              {lines.map((line, index) => {
                const full = line.parts.map((part) => part.text).join('');
                const limit = maxChars(line.size);
                // Zu lange Zeilen kürzen – Links bleiben nur erhalten, wenn nichts abgeschnitten wird.
                if (!line.fitted && full.length > limit) return <text key={index} x="16" y={firstY + index * lineGap} fontSize={line.size} fontWeight={line.bold ? 650 : 400} fontStyle={line.italic ? 'italic' : undefined} fill={line.muted ? '#778a82' : '#19352d'}>{`${full.slice(0, limit - 1)}…`}</text>;
                return <text key={index} x="16" y={firstY + index * lineGap} fontSize={line.size} fontWeight={line.bold ? 650 : 400} fontStyle={line.italic ? 'italic' : undefined} fill={line.muted ? '#778a82' : '#19352d'}>
                  {/* `title` wäre in einem tspan kein Tooltip, sondern sichtbarer Text – daher aria-label. */}
                  {line.parts.map((part, partIndex) => part.href
                    ? <tspan key={partIndex} data-record-url={part.href} fill="#2f6b58" textDecoration="underline" className="cursor-pointer" aria-label={`${part.text} – Urkunde online öffnen`}>{part.text}</tspan>
                    : <tspan key={partIndex} fontSize={part.size} fontWeight={part.weight} fill={part.muted ? '#778a82' : undefined}>{part.text}</tspan>)}
                </text>;
              })}
              {found && <g transform={`translate(${cardWidth - 16} 16)`}>
                <circle r="8" fill={COLORS.issue} />
                <text x="0" y="4" fontSize="11" fontWeight="700" fill="white" textAnchor="middle">!</text>
                <title>{found.map((issue) => issue.text).join('\n')}</title>
              </g>}
              {unassigned && <g transform={`translate(${cardWidth - (found ? 38 : 16)} 16)`}><circle r="6" fill="#e0b23a" /><title>Noch mit niemandem verknüpft</title></g>}
              {/* Klappsymbol an der unteren rechten Ecke: „+3“ blendet die nächsten Angehörigen ein
                  (Geschwister, Ehepartner, weitere Kinder und Eltern), „−“ blendet sie wieder aus. */}
              {(hiddenCount > 0 || open) && (() => {
                const text = hiddenCount > 0 ? `+${hiddenCount}` : '−';
                const pillWidth = Math.max(42, 22 + text.length * 10);
                return <g data-toggle-id={person.id} transform={`translate(${cardWidth - pillWidth - 8} ${cardHeight - 18})`} className="cursor-pointer">
                  <title>{hiddenCount > 0
                    ? `${hiddenCount === 1 ? '1 Angehörige/n' : `${hiddenCount} Angehörige`} einblenden – Geschwister, Ehepartner, Kinder`
                    : 'Angehörige wieder ausblenden'}</title>
                  <rect width={pillWidth} height="36" rx="18" fill={hiddenCount > 0 ? '#124a3b' : 'white'} stroke="#124a3b" strokeWidth="2" />
                  <text x={pillWidth / 2} y="24.5" textAnchor="middle" fontSize="18" fontWeight={700} fill={hiddenCount > 0 ? 'white' : '#124a3b'}>{text}</text>
                </g>;
              })()}
            </g>;
          })}
        </g>
        {/* Generationsbeschriftung – in Bildschirmgröße, damit sie beim Zoomen lesbar bleibt, und
            senkrecht in der Mitte der Reihe. Links die Nummer von den Ältesten her (Generation 1),
            rechts die Verwandtschaft aus Sicht der Hauptperson, sobald eine festgelegt ist. */}
        {rowTops.map((top) => {
          const level = rowLevels.get(top);
          if (level === undefined) return null;
          const y = camera.y + (top + cardHeight / 2) * camera.k;
          // Solange die Größe nicht gemessen ist, werden alle Beschriftungen gezeichnet – das sind
          // höchstens ein paar Dutzend, Aussieben lohnt erst mit bekannter Höhe.
          if (size.height && (y < -20 || y > size.height + 20)) return null;
          const number = `Generation ${level - oldestLevel + 1}`;
          const relation = rootLevel === undefined ? '' : generationLabel(level, rootLevel);
          const pill = (text: string) => <>
            <rect x="0" y="-12" width={text.length * 6.7 + 18} height="24" rx="12" fill="rgba(255,255,255,0.88)" stroke="#dce7e0" />
            <text x="9" y="4" fontSize="11" fontWeight={650} fill="#39584d">{text}</text>
          </>;
          return <g key={`label-${top}`} pointerEvents="none">
            <g transform={`translate(12 ${y})`}>{pill(number)}</g>
            {/* Rechts: ein verschachteltes SVG bei x=100 % hängt am rechten Rand, ganz ohne Messung. */}
            {relation && <svg x="100%" y={y} overflow="visible"><g transform={`translate(${-(relation.length * 6.7 + 18) - 12} 0)`}>{pill(relation)}</g></svg>}
          </g>;
        })}
      </svg>

      {menu && (() => {
        const person = menu.personId ? people.find((entry) => entry.id === menu.personId) : undefined;
        if (menu.personId && !person) return null;
        const entry = 'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-[#eef4f0]';
        return <div
          className="absolute z-20 min-w-60 rounded-xl border border-[#dce7e0] bg-white p-1 shadow-lg"
          style={{ left: Math.min(menu.x, Math.max(0, size.width - 260)), top: Math.min(menu.y, Math.max(0, size.height - 200)) }}
        >
          <p className="truncate px-3 py-2 text-xs font-semibold text-[#71877e]">{person ? fullName(person) : 'Stammbaumansicht'}</p>
          {person ? <>
            {canEdit && <button type="button" autoFocus onKeyDown={(event) => { if (event.key === 'Escape') setMenu(null); }} className={`${entry} text-[#39584d]`} onClick={() => { setMenu(null); onSetRoot(base.rootId === person.id ? null : person.id); }}>
              <Star className="size-4 shrink-0" />{base.rootId === person.id ? 'Hauptperson aufheben' : 'Als Hauptperson festlegen'}
            </button>}
            <button type="button" className={`${entry} text-[#39584d]`} onClick={() => { setMenu(null); onShowKinship(person.id); }}>
              <Network className="size-4 shrink-0" />Verwandtschaft anzeigen …
            </button>
            {canEdit && base.lockedLevels.has(base.levels.get(person.id) ?? -1) && <button type="button" className={`${entry} text-[#39584d]`} onClick={() => {
              setMenu(null);
              const level = base.levels.get(person.id);
              onResetPositions([...base.levels].filter(([id, entryLevel]) => entryLevel === level && !isUnknownParent(id)).map(([id]) => id));
            }}>
              <Move className="size-4 shrink-0" />Reihe automatisch anordnen
            </button>}
            {canEdit && <button type="button" className={`${entry} text-[#8f3f47] hover:bg-[#fdf0f1]`} onClick={() => { setMenu(null); onRemoveFromTree(menu.personId!); }}>
              <UserMinus className="size-4 shrink-0" />Aus dieser Ansicht entfernen
            </button>}
          </> : <>
            {canEdit && <button type="button" autoFocus onKeyDown={(event) => { if (event.key === 'Escape') setMenu(null); }} className={`${entry} text-[#39584d]`} onClick={() => { setMenu(null); onAddPeople(); }}>
              <UserPlus className="size-4 shrink-0" />Person hinzufügen …
            </button>}
            <button type="button" className={`${entry} text-[#39584d]`} onClick={() => { setMenu(null); fullscreen.toggle(); }}>
              {fullscreen.active ? <Minimize2 className="size-4 shrink-0" /> : <Expand className="size-4 shrink-0" />}
              {fullscreen.active ? 'Vollbild verlassen' : 'Vollbild'}
            </button>
            {canEdit && hasManualPositions && <button type="button" className={`${entry} text-[#39584d]`} onClick={() => { setMenu(null); onResetPositions(null); }}>
              <Move className="size-4 shrink-0" />Alle Karten automatisch anordnen
            </button>}
          </>}
        </div>;
      })()}
    </div>
  );
}
