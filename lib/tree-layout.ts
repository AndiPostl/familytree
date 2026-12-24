import type { Marriage, Person, TreeOrientation } from './types';

// Kartenmaße und Raster des Stammbaums.
export const CARD_WIDTH = 200;
export const CARD_HEIGHT = 104;
export const ROW_GAP = 108;
// 64 px zwischen zwei Karten: Platz für das Ehezeichen samt Jahreszahl in zwei Zeilen.
export const COLUMN_WIDTH = 264;
export const COLUMN_GAP = COLUMN_WIDTH - CARD_WIDTH;
const MARGIN = 40;


export type Position = { x: number; y: number };

export type CoupleLink = {
  aId: string;
  bId: string;
  marriage?: Marriage;
  from: Position;
  to: Position;
};

export type ParentLink = {
  childId: string;
  parentIds: string[];
  from: Position;
  to: Position;
  /** Höhe der waagrechten Sammellinie zwischen den Reihen; Familien bekommen eigene Spuren. */
  busY: number;
  /**
   * x-Stellen, an denen die Sammellinie eine senkrechte Linie einer anderen Familie überquert.
   * Dort wird ein kleiner Bogen gezeichnet, damit erkennbar bleibt, dass sich hier nichts trifft.
   */
  hops: number[];
};

/**
 * Kennung der Platzhalterkarten für ausdrücklich unbekannte Eltern. Sie entstehen nur für
 * die Zeichnung aus dem Häkchen am Kind – es gibt dazu keinen Datensatz.
 */
export const UNKNOWN_PARENT_PREFIX = 'unbekannt:';
export const isUnknownParent = (id: string) => id.startsWith(UNKNOWN_PARENT_PREFIX);

export type TreeLayout = {
  width: number;
  height: number;
  orientation: TreeOrientation;
  cardWidth: number;
  cardHeight: number;
  /** Abgeleitete Karten für unbekannte Eltern – zusätzlich zu den übergebenen Personen zu zeichnen. */
  placeholders: Person[];
  /** Linke obere Ecke jeder Karte. */
  positions: Map<string, Position>;
  levels: Map<string, number>;
  levelCount: number;
  unassignedIds: Set<string>;
  couples: CoupleLink[];
  parentLinks: ParentLink[];
  /** Zutaten, um die Linien allein aus den Positionen neu zu rechnen (siehe `moveCards`). */
  geometryContext: GeometryContext;
  /** Block je Person: Ehepaare und Eltern gemeinsamer Kinder stehen als Block nebeneinander. */
  unitOf: Map<string, string[]>;
  /** Ebenen, deren Reihenfolge von Hand festgelegt ist – der Optimierer lässt sie in Ruhe. */
  lockedLevels: Set<number>;
  /** Hauptperson, auf die der Baum zentriert ist – sofern sie in der Ansicht vorkommt. */
  rootId?: string;
  /**
   * Die gefundene Reihenfolge aller Blöcke als Text. Wer sie aufhebt und beim nächsten Mal als
   * `LayoutOptions.order` mitgibt, erspart dem Layout die Suche (siehe `layout-cache.ts`).
   */
  orderKey: string;
};

/** Zählt hoch, wenn sich die Anordnung bei gleichen Daten ändern kann – gemerkte Reihenfolgen verfallen dann. */
export const LAYOUT_ALGORITHM = 1;

export type LayoutOptions = {
  /** `youngest-top` (Standard): Nachkommen oben, Vorfahren unten. `oldest-top`: umgekehrt. */
  orientation?: TreeOrientation;
  /** Kartenmaße – die Detailansicht braucht größere Karten. */
  cardWidth?: number;
  cardHeight?: number;
  /**
   * Von Hand festgelegte Reihenfolge: Die Karten einer Ebene werden nach der hier gespeicherten
   * x-Position sortiert. Die Ebene selbst und der gleichmäßige Abstand bleiben – frei
   * herumschieben lässt sich nichts, nur die Reihenfolge innerhalb der Generation.
   */
  positions?: Record<string, Position>;
  /** Hauptperson: Alle Reihen werden auf ihre Mitte zentriert, der Baum wächst von ihr weg. */
  rootId?: string;
  /**
   * Eine früher für genau diese Daten gefundene Reihenfolge (`TreeLayout.orderKey`). Passt sie zu
   * den Blöcken, wird sie übernommen und die aufwendige Suche entfällt; passt sie nicht, wird sie
   * übergangen.
   */
  order?: string;
};

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/**
 * Ordnet Personen in Generationen an, stellt Paare nebeneinander, Kinder bei ihren Eltern
 * und reduziert Linienkreuzungen. Die Reihenfolge der Generationen bestimmt `orientation`.
 */
/**
 * Baut je Kind mit „Vater/Mutter ausdrücklich unbekannt“ eine Platzhalterperson und hängt
 * sie als Elternteil ein. Bewusst eine je Kind: Ob zwei uneheliche Geschwister denselben
 * Vater haben, ist aus den Quellen meist nicht zu belegen.
 */
function withUnknownParents(people: Person[]): { people: Person[]; placeholders: Person[] } {
  const placeholders: Person[] = [];
  const linked = people.map((person) => {
    let next = person;
    const add = (role: 'father' | 'mother') => {
      const id = `${UNKNOWN_PARENT_PREFIX}${role}:${person.id}`;
      placeholders.push({
        id,
        firstName: role === 'father' ? 'Vater' : 'Mutter',
        lastName: 'unbekannt',
        gender: role === 'father' ? 'männlich' : 'weiblich',
        createdAt: person.createdAt, updatedAt: person.updatedAt,
      });
      next = role === 'father' ? { ...next, fatherId: id } : { ...next, motherId: id };
    };
    if (person.fatherUnknown && !person.fatherId) add('father');
    if (person.motherUnknown && !person.motherId) add('mother');
    return next;
  });
  return { people: [...linked, ...placeholders], placeholders };
}

/** Alles, was zum Zeichnen der Verbindungen aus den Kartenpositionen gebraucht wird. */
type GeometryContext = {
  cardWidth: number;
  cardHeight: number;
  columnWidth: number;
  partners: Map<string, Set<string>>;
  marriageByPair: Map<string, Marriage>;
  /** Personen, die im Baum hängen – Platzhalter eingeschlossen. */
  assigned: Person[];
  parentsOf: (person: Person) => string[];
};

/**
 * Größe der Zeichenfläche und sämtliche Verbindungslinien – abgeleitet allein aus den
 * Kartenpositionen. Getrennt vom Anordnen, damit dieselbe Rechnung auch dann greift, wenn
 * eine Karte von Hand verschoben wurde: Dann bleiben alle übrigen Karten stehen und nur die
 * Linien werden neu gezogen.
 */
/**
 * `withHops`: Auch die Stellen vermerken, an denen eine Sammellinie eine fremde Linie überquert.
 * Der Optimierer bewertet Tausende Aufstellungen nur nach ihren Kreuzungen und lässt das weg.
 */
function connectionsFrom(positions: Map<string, Position>, ctx: GeometryContext, withHops = true) {
  const { cardWidth, cardHeight, columnWidth, partners, marriageByPair, assigned, parentsOf } = ctx;
  // Die Fläche richtet sich nach den tatsächlichen Karten – so wächst sie mit, wenn eine
  // von Hand nach rechts oder unten geschoben wurde.
  const maxRight = Math.max(0, ...[...positions.values()].map((position) => position.x + cardWidth));
  const maxBottom = Math.max(0, ...[...positions.values()].map((position) => position.y + cardHeight));
  const width = Math.max(920, maxRight + MARGIN);
  const height = Math.max(520, maxBottom + MARGIN);

  const couples: CoupleLink[] = [];
  const seenPairs = new Set<string>();
  partners.forEach((set, aId) => set.forEach((bId) => {
    const key = pairKey(aId, bId);
    if (seenPairs.has(key)) return;
    seenPairs.add(key);
    const a = positions.get(aId); const b = positions.get(bId);
    // Kein Höhenvergleich: Nach dem Verschieben einer Karte stehen Partner nicht mehr
    // zwangsläufig auf gleicher Höhe, die Verbindung bleibt aber dieselbe.
    if (!a || !b) return;
    const [left, right] = a.x <= b.x ? [a, b] : [b, a];
    couples.push({
      aId, bId, marriage: marriageByPair.get(key),
      from: { x: left.x + cardWidth, y: left.y + cardHeight / 2 },
      to: { x: right.x, y: right.y + cardHeight / 2 },
    });
  }));

  // --- Eltern-Kind-Linien: je Familie ein Stamm, eine Sammellinie, ein Abzweig je Kind ----
  type Family = { key: string; parentIds: string[]; from: Position; edgeY: number; childBelow: boolean; children: { id: string; to: Position }[] };
  const families = new Map<string, Family>();
  assigned.forEach((child) => {
    const parentIds = parentsOf(child).filter((parentId) => positions.has(parentId));
    const to = positions.get(child.id);
    if (!parentIds.length || !to) return;
    const key = [...parentIds].sort().join('|');
    let family = families.get(key);
    if (!family) {
      const parentPositions = parentIds.map((parentId) => positions.get(parentId)!);
      const adjacentCouple = parentPositions.length === 2
        && Math.abs(parentPositions[0].y - parentPositions[1].y) < 4
        && Math.abs(Math.abs(parentPositions[0].x - parentPositions[1].x) - columnWidth) < 4;
      // Die Linie verlässt die Eltern auf der dem Kind zugewandten Seite.
      const childBelow = to.y > Math.min(...parentPositions.map((position) => position.y));
      const fromX = mean(parentPositions.map((position) => position.x)) + cardWidth / 2;
      const edgeY = childBelow
        ? Math.max(...parentPositions.map((position) => position.y)) + cardHeight
        : Math.min(...parentPositions.map((position) => position.y));
      const from = adjacentCouple
        // Aus der Mitte der Ehelinie, neben der Datumsbeschriftung.
        ? { x: fromX, y: parentPositions[0].y + cardHeight / 2 + (childBelow ? 12 : -12) }
        : { x: fromX, y: edgeY };
      family = { key, parentIds, from, edgeY, childBelow, children: [] };
      families.set(key, family);
    }
    family.children.push({ id: child.id, to: { x: to.x + cardWidth / 2, y: family.childBelow ? to.y : to.y + cardHeight } });
  });

  // Spuren: Familien, deren Sammellinien sich waagrecht überschneiden würden, bekommen in der
  // Lücke zwischen den Reihen verschiedene Höhen. Schmale Familien liegen näher bei den Eltern,
  // damit ihr kurzer Stamm keine breite Sammellinie kreuzt.
  const parentLinks: ParentLink[] = [];
  const byGap = new Map<string, Family[]>();
  families.forEach((family) => {
    const gapKey = `${family.edgeY}|${family.childBelow}`;
    byGap.set(gapKey, [...(byGap.get(gapKey) ?? []), family]);
  });
  byGap.forEach((group) => {
    const span = (family: Family) => {
      const xs = [family.from.x, ...family.children.map((child) => child.to.x)];
      return { min: Math.min(...xs), max: Math.max(...xs) };
    };
    const sorted = [...group].sort((a, b) => (span(a).max - span(a).min) - (span(b).max - span(b).min));
    const lanes: { min: number; max: number }[][] = [];
    const laneOf = new Map<string, number>();
    sorted.forEach((family) => {
      const own = span(family);
      let lane = lanes.findIndex((entries) => entries.every((other) => own.max < other.min - 12 || own.min > other.max + 12));
      if (lane === -1) { lanes.push([]); lane = lanes.length - 1; }
      lanes[lane].push(own);
      laneOf.set(family.key, lane);
    });
    group.forEach((family) => {
      const childEdgeY = family.children[0].to.y;
      const gap = Math.abs(childEdgeY - family.edgeY);
      const fraction = (laneOf.get(family.key)! + 1) / (lanes.length + 1);
      const busY = family.childBelow ? family.edgeY + gap * fraction : family.edgeY - gap * fraction;
      family.children.forEach((child) => parentLinks.push({ childId: child.id, parentIds: family.parentIds, from: family.from, to: child.to, busY, hops: [] }));
    });
  });

  // Nicht jede Kreuzung lässt sich durch Umsortieren vermeiden – ein Familiengraph ist nicht
  // immer kreuzungsfrei zeichenbar. Wo eine Sammellinie die senkrechte Linie einer anderen
  // Familie überquert, wird die Stelle vermerkt und später als kleiner Bogen gezeichnet.
  if (!withHops) return { width, height, positions, couples, parentLinks };
  const verticals = parentLinks.flatMap((link) => {
    const owner = link.parentIds.join('|');
    return [
      { owner, x: link.from.x, low: Math.min(link.from.y, link.busY), high: Math.max(link.from.y, link.busY) },
      { owner, x: link.to.x, low: Math.min(link.busY, link.to.y), high: Math.max(link.busY, link.to.y) },
    ];
  });
  parentLinks.forEach((link) => {
    const owner = link.parentIds.join('|');
    const low = Math.min(link.from.x, link.to.x);
    const high = Math.max(link.from.x, link.to.x);
    link.hops = [...new Set(verticals
      .filter((line) => line.owner !== owner && line.x > low + 2 && line.x < high - 2 && line.low < link.busY - 1 && line.high > link.busY + 1)
      .map((line) => line.x))];
  });

  return { width, height, positions, couples, parentLinks };
}


export function createTreeLayout(input: Person[], marriages: Marriage[], options: LayoutOptions = {}): TreeLayout {
  const { people, placeholders } = withUnknownParents(input);
  const orientation = options.orientation ?? 'youngest-top';
  const cardWidth = options.cardWidth ?? CARD_WIDTH;
  const cardHeight = options.cardHeight ?? CARD_HEIGHT;
  const columnGap = COLUMN_GAP;
  const columnWidth = cardWidth + columnGap;
  const rowHeight = cardHeight + ROW_GAP;
  const unassignedColumn = columnWidth + 24;
  const byId = new Map(people.map((person) => [person.id, person]));
  const has = (id?: string): id is string => Boolean(id) && byId.has(id!);

  // --- Verwandtschaftskanten --------------------------------------------------
  const partners = new Map<string, Set<string>>();
  const marriageByPair = new Map<string, Marriage>();
  const link = (a: string, b: string) => {
    if (!partners.has(a)) partners.set(a, new Set());
    if (!partners.has(b)) partners.set(b, new Set());
    partners.get(a)!.add(b);
    partners.get(b)!.add(a);
  };
  marriages.forEach((marriage) => {
    if (!has(marriage.personAId) || !has(marriage.personBId)) return;
    link(marriage.personAId, marriage.personBId);
    const key = pairKey(marriage.personAId, marriage.personBId);
    // Bei mehreren Ehen desselben Paares zählt die früheste für die Beschriftung.
    if (!marriageByPair.has(key)) marriageByPair.set(key, marriage);
  });
  const childrenOf = new Map<string, string[]>();
  const parentsOf = (person: Person) => [person.fatherId, person.motherId].filter(has);
  people.forEach((person) => {
    const parentIds = parentsOf(person);
    parentIds.forEach((parentId) => childrenOf.set(parentId, [...(childrenOf.get(parentId) ?? []), person.id]));
    // Unverheiratete Eltern gemeinsamer Kinder gehören ebenfalls nebeneinander.
    if (parentIds.length === 2) link(parentIds[0], parentIds[1]);
  });

  // --- Ebenen: Eltern genau eine Reihe über ihren Kindern, Partner auf gleicher Höhe ---
  const levels = new Map<string, number>();
  const component = new Map<string, number>();
  const componentSizes: number[] = [];
  people.forEach((start) => {
    if (levels.has(start.id)) return;
    const index = componentSizes.length;
    const queue = [start.id];
    levels.set(start.id, 0);
    component.set(start.id, index);
    let size = 0;
    while (queue.length) {
      const id = queue.shift()!;
      size += 1;
      const level = levels.get(id)!;
      const person = byId.get(id)!;
      const neighbours: [string, number][] = [
        ...parentsOf(person).map((parentId): [string, number] => [parentId, level - 1]),
        ...(childrenOf.get(id) ?? []).map((childId): [string, number] => [childId, level + 1]),
        ...[...(partners.get(id) ?? [])].map((partnerId): [string, number] => [partnerId, level]),
      ];
      neighbours.forEach(([neighbourId, neighbourLevel]) => {
        if (levels.has(neighbourId)) return;
        levels.set(neighbourId, neighbourLevel);
        component.set(neighbourId, index);
        queue.push(neighbourId);
      });
    }
    componentSizes.push(size);
  });
  // Jede Komponente beginnt bei Ebene 0; große Komponenten kommen zuerst.
  const componentOrder = componentSizes.map((size, index) => ({ size, index }))
    .sort((a, b) => b.size - a.size || a.index - b.index)
    .map(({ index }) => index);
  const componentRank = new Map(componentOrder.map((index, rank) => [index, rank]));
  const minimum = new Map<number, number>();
  levels.forEach((level, id) => {
    const index = component.get(id)!;
    minimum.set(index, Math.min(minimum.get(index) ?? Infinity, level));
  });
  levels.forEach((level, id) => levels.set(id, level - minimum.get(component.get(id)!)!));

  const unassignedIds = new Set(people.filter((person) => componentSizes[component.get(person.id)!] === 1).map((person) => person.id));
  const assigned = people.filter((person) => !unassignedIds.has(person.id));

  // --- Reihen und Blöcke (Partner nebeneinander) ------------------------------
  const rows = new Map<number, string[]>();
  [...assigned]
    .sort((a, b) => componentRank.get(component.get(a.id)!)! - componentRank.get(component.get(b.id)!)!
      || (a.birthDate ?? '9999').localeCompare(b.birthDate ?? '9999') || a.lastName.localeCompare(b.lastName))
    .forEach((person) => {
      const level = levels.get(person.id)!;
      rows.set(level, [...(rows.get(level) ?? []), person.id]);
    });
  const levelCount = rows.size;
  const orderedLevels = [...rows.keys()].sort((a, b) => a - b);

  const marriageDate = (a: string, b: string) => marriageByPair.get(pairKey(a, b))?.marriageDate ?? '9999';
  const buildUnits = (rowIds: string[]): string[][] => {
    const inRow = new Set(rowIds);
    const seen = new Set<string>();
    const units: string[][] = [];
    rowIds.forEach((startId) => {
      if (seen.has(startId)) return;
      // Alle in dieser Reihe verbundenen Personen einsammeln.
      const members: string[] = [];
      const stack = [startId];
      while (stack.length) {
        const id = stack.pop()!;
        if (seen.has(id)) continue;
        seen.add(id);
        members.push(id);
        [...(partners.get(id) ?? [])].filter((other) => inRow.has(other) && !seen.has(other)).forEach((other) => stack.push(other));
      }
      if (members.length === 1) { units.push(members); return; }
      // Kette bilden: Außen beginnen (wenige Verbindungen), Männer links, dann nach Ehedatum.
      const degree = (id: string) => [...(partners.get(id) ?? [])].filter((other) => members.includes(other)).length;
      const earliest = (id: string) => Math.min(...[...(partners.get(id) ?? [])].filter((other) => members.includes(other)).map((other) => Number(marriageDate(id, other).slice(0, 4))));
      const start = [...members].sort((a, b) => degree(a) - degree(b)
        || (byId.get(a)!.gender === 'männlich' ? -1 : 0) - (byId.get(b)!.gender === 'männlich' ? -1 : 0)
        || earliest(a) - earliest(b))[0];
      const ordered: string[] = [];
      const placed = new Set<string>();
      let current: string | undefined = start;
      while (current) {
        ordered.push(current);
        placed.add(current);
        const next: string[] = [...(partners.get(current) ?? [])]
          .filter((other) => members.includes(other) && !placed.has(other))
          .sort((a, b) => marriageDate(current!, a).localeCompare(marriageDate(current!, b)));
        current = next[0];
      }
      members.filter((id) => !placed.has(id)).forEach((id) => ordered.push(id));
      units.push(ordered);
    });
    return units;
  };
  const unitsByLevel = new Map<number, string[][]>(orderedLevels.map((level) => [level, buildUnits(rows.get(level)!)]));

  // --- X-Koordinaten ------------------------------------------------------------
  // Getrennt in zwei Schritte: erst die Reihenfolge der Blöcke je Reihe, dann die Koordinaten
  // zu einer festen Reihenfolge. Nur so lassen sich Reihenfolgen vergleichen und die mit den
  // wenigsten Linienkreuzungen auswählen (siehe „Kreuzungen abbauen“ weiter unten).
  type Order = Map<number, string[][]>;
  const unitWidth = (unit: string[]) => unit.length * columnWidth - columnGap;
  const memberOffset = (unit: string[], index: number) => (index - (unit.length - 1) / 2) * columnWidth;


  // Wunschmitte eines Blocks: jedes Mitglied möchte unter seinen Eltern bzw. über seinen
  // Kindern stehen; die Verschiebung des Mitglieds innerhalb des Blocks wird herausgerechnet.
  // Ist nur ein Elternteil im Baum, steht das Kind genau über bzw. unter diesem – seine Linie
  // führt ohnehin in dessen eigene Karte, nicht in die Mitte des Paars.
  const desiredFromParents = (centers: Map<string, number>, unit: string[]) => {
    const values = unit.flatMap((id, index) => {
      const parentIds = parentsOf(byId.get(id)!).filter((parentId) => centers.has(parentId));
      return parentIds.length ? [mean(parentIds.map((parentId) => centers.get(parentId)!)) - memberOffset(unit, index)] : [];
    });
    return values.length ? mean(values) : undefined;
  };
  const desiredFromChildren = (centers: Map<string, number>, unit: string[]) => {
    const values = unit.flatMap((id, index) => {
      const childIds = (childrenOf.get(id) ?? []).filter((childId) => centers.has(childId));
      return childIds.length ? [mean(childIds.map((childId) => centers.get(childId)!)) - memberOffset(unit, index)] : [];
    });
    return values.length ? mean(values) : undefined;
  };

  /** Setzt eine Reihe nebeneinander – in der gegebenen Reihenfolge, ohne umzusortieren. */
  const packRow = (centers: Map<string, number>, units: string[][], desired: Map<string[], number | undefined>) => {
    let cursor = -Infinity;
    const lefts: [string[], number][] = [];
    units.forEach((unit) => {
      const wanted = desired.get(unit) ?? mean(unit.map((id) => centers.get(id)!));
      const left = Math.max(wanted - unitWidth(unit) / 2, cursor);
      lefts.push([unit, left]);
      cursor = left + unitWidth(unit) + columnGap;
    });
    // Die Reihe als Ganzes so verschieben, dass Wunschpositionen im Mittel getroffen werden.
    const shifts = lefts.filter(([unit]) => desired.get(unit) !== undefined)
      .map(([unit, left]) => left + unitWidth(unit) / 2 - desired.get(unit)!);
    const shift = shifts.length ? mean(shifts) : 0;
    lefts.forEach(([unit, left]) => unit.forEach((id, index) => centers.set(id, left - shift + index * columnWidth + cardWidth / 2)));
  };

  /**
   * Wie `packRow`, aber mit Ankern in zwei Rangstufen. Anker ersten Rangs stehen exakt an ihrer
   * Wunschmitte (Geschwister mit derselben Wunschmitte als Gruppe darum zentriert). Anker zweiten
   * Rangs stehen an ihrer Wunschmitte, soweit die ersten Platz lassen. Alle übrigen Blöcke folgen
   * in ihrer Reihenfolge und weichen jedem Anker aus – notfalls hinter einen, der in der
   * Reihenfolge eigentlich nach ihnen käme. Kein Nachjustieren der Reihe: Anker bleiben stehen.
   */
  const packAnchored = (centers: Map<string, number>, units: string[][], desired: Map<string[], number | undefined>, primary: Set<string[]>, secondary: Set<string[]>) => {
    type Placed = { unit: string[]; left: number };
    const width = (unit: string[]) => unitWidth(unit);
    const blocked: { min: number; max: number }[] = [];
    const settle = (entry: Placed) => {
      entry.unit.forEach((id, index) => centers.set(id, entry.left + index * columnWidth + cardWidth / 2));
      blocked.push({ min: entry.left - columnGap, max: entry.left + width(entry.unit) + columnGap });
    };
    const clearOf = (left: number, size: number) => {
      // Einem belegten Bereich ausweichen – nach rechts, so oft es nötig ist.
      for (let guard = 0; guard <= blocked.length; guard += 1) {
        const hit = blocked.find((range) => left < range.max && left + size > range.min);
        if (!hit) return left;
        left = hit.max;
      }
      return left;
    };

    // Erster Rang: exakt, Gruppen mit gleicher Wunschmitte werden als Ganzes zentriert.
    const first: Placed[] = units.filter((unit) => primary.has(unit) && desired.get(unit) !== undefined)
      .map((unit) => ({ unit, left: desired.get(unit)! - width(unit) / 2 })).sort((a, b) => a.left - b.left);
    let cursor = -Infinity;
    first.forEach((entry) => { entry.left = Math.max(entry.left, cursor); cursor = entry.left + width(entry.unit) + columnGap; });
    const drift = first.length ? mean(first.map((entry) => entry.left + width(entry.unit) / 2 - desired.get(entry.unit)!)) : 0;
    first.forEach((entry) => { entry.left -= drift; settle(entry); });

    // Zweiter Rang: an der Wunschmitte, aber den ersten ausweichend.
    const second: Placed[] = units.filter((unit) => !primary.has(unit) && secondary.has(unit) && desired.get(unit) !== undefined)
      .map((unit) => ({ unit, left: desired.get(unit)! - width(unit) / 2 })).sort((a, b) => a.left - b.left);
    second.forEach((entry) => { entry.left = clearOf(entry.left, width(entry.unit)); settle(entry); });

    // Alle übrigen in ihrer Reihenfolge, jedem Anker ausweichend.
    const placed = new Set([...first, ...second].map((entry) => entry.unit));
    cursor = -Infinity;
    units.forEach((unit) => {
      if (placed.has(unit)) { cursor = Math.max(cursor, centers.get(unit[0])! - cardWidth / 2 + width(unit) + columnGap); return; }
      const wanted = desired.get(unit) ?? mean(unit.map((id) => centers.get(id)!));
      const left = clearOf(Math.max(wanted - width(unit) / 2, cursor), width(unit));
      unit.forEach((id, index) => centers.set(id, left + index * columnWidth + cardWidth / 2));
      cursor = left + width(unit) + columnGap;
    });
  };

  /**
   * Koordinaten zu einer festen Blockreihenfolge: Kinder stehen mittig unter ihren Eltern,
   * Eltern mittig über ihren Kindern – in wechselnden Durchgängen, jeweils ohne Überlappung und
   * ohne die Reihenfolge anzutasten. Der letzte Durchgang ist „Kinder unter die Eltern“, so
   * liest sich ein Stammbaum von oben nach unten. Wo nichts auszurichten ist, stehen Nachbarn
   * genau eine Spaltenbreite auseinander.
   */
  const assignCenters = (order: Order): Map<string, number> => {
    const centers = new Map<string, number>();
    orderedLevels.forEach((level) => {
      let cursor = 0;
      order.get(level)!.forEach((unit) => {
        unit.forEach((id, index) => centers.set(id, cursor + index * columnWidth + cardWidth / 2));
        cursor += unitWidth(unit) + columnGap;
      });
    });
    const toParents = () => orderedLevels.slice(1).forEach((level) => {
      const units = order.get(level)!;
      packRow(centers, units, new Map(units.map((unit) => [unit, desiredFromParents(centers, unit)])));
    });
    const toChildren = () => [...orderedLevels].reverse().slice(1).forEach((level) => {
      const units = order.get(level)!;
      packRow(centers, units, new Map(units.map((unit) => [unit, desiredFromChildren(centers, unit)])));
    });
    for (let round = 0; round < 4; round += 1) { toParents(); toChildren(); }
    toParents();
    focusRoot(centers, order);
    return centers;
  };

  /**
   * Die Hauptperson hat Vorrang. Von ihr aus wandern „Anker“ Reihe für Reihe nach außen: Ihre
   * Eltern stehen exakt mittig unter ihr, ihre Kinder exakt mittig über ihrem Paar – und wer an
   * einem Anker hängt, wird selbst zum Anker: die Großeltern über den Eltern, die Enkel über den
   * Kindern, und so fort. Alle übrigen Blöcke einer Reihe weichen den Ankern aus, nie umgekehrt.
   *
   * Zwei Rangstufen: Die eigene Linie der Hauptperson (ihre Eltern, Kinder, Großeltern …) steht
   * exakt; die Linie ihres Partners (Schwiegereltern, Stiefkinder) steht so exakt, wie die eigene
   * Linie Platz lässt. Ohne diese Rangfolge könnten sich zwei Großelternpaare unter einem Ehepaar
   * gegenseitig blockieren – und keins stünde mehr richtig.
   *
   * Dabei zählt nur die verankerte Verwandtschaft: Rupert mit zwei Ehefrauen im Block steht mit
   * seiner Frau *Maria* unter Ernst, nicht mit dem ganzen Block; eine Mutter mit fünf Kindern
   * steht unter dem einen Kind, das die Hauptperson ist, nicht über allen fünf verteilt.
   */
  const focusRoot = (centers: Map<string, number>, order: Order) => {
    const rootId = options.rootId;
    if (!rootId || !centers.has(rootId)) return;
    const rootLevel = levels.get(rootId)!;
    const rootUnit = order.get(rootLevel)!.find((unit) => unit.includes(rootId))!;

    const spread = (levelsInOrder: number[], relatives: (id: string) => string[], fallback: (unit: string[]) => number | undefined) => {
      const primaryIds = new Set([rootId]);
      const secondaryIds = new Set(rootUnit.filter((id) => id !== rootId));
      const anchoredIds = () => new Set([...primaryIds, ...secondaryIds]);
      levelsInOrder.forEach((level) => {
        const units = order.get(level)!;
        const known = anchoredIds();
        /** Wunschmitte allein über die verankerten Verwandten der Mitglieder. */
        const wish = (unit: string[]) => {
          const values = unit.flatMap((id, index) => {
            const linked = relatives(id).filter((other) => known.has(other) && centers.has(other));
            return linked.length ? [mean(linked.map((other) => centers.get(other)!)) - memberOffset(unit, index)] : [];
          });
          return values.length ? mean(values) : undefined;
        };
        const hasPrimary = (unit: string[]) => unit.some((id) => relatives(id).some((other) => primaryIds.has(other)));
        const primary = new Set(units.filter((unit) => wish(unit) !== undefined && hasPrimary(unit)));
        const secondary = new Set(units.filter((unit) => wish(unit) !== undefined && !hasPrimary(unit)));
        if (!primary.size && !secondary.size) {
          packRow(centers, units, new Map(units.map((unit) => [unit, fallback(unit)])));
          return;
        }
        packAnchored(centers, units, new Map(units.map((unit) => [unit, wish(unit) ?? fallback(unit)])), primary, secondary);
        primary.forEach((unit) => unit.forEach((id) => primaryIds.add(id)));
        secondary.forEach((unit) => unit.forEach((id) => secondaryIds.add(id)));
      });
    };

    // Nach oben zu den Kindern: verankert ist, wessen Elternteil verankert ist.
    spread(orderedLevels.filter((level) => level > rootLevel), (id) => parentsOf(byId.get(id)!), (unit) => desiredFromParents(centers, unit));
    // Nach unten zu den Vorfahren: verankert ist, wessen Kind verankert ist.
    spread([...orderedLevels].filter((level) => level < rootLevel).reverse(), (id) => childrenOf.get(id) ?? [], (unit) => desiredFromChildren(centers, unit));
  };

  /**
   * Ausgangsaufstellung: Blöcke werden während des Ausrichtens nach ihrer Wunschmitte
   * umsortiert. Das ergibt in aller Regel schon eine gute Reihenfolge; der Optimierer weiter
   * unten setzt darauf auf und behält sie, wenn er nichts Besseres findet.
   */
  const sameComponent = (a: string[], b: string[]) => component.get(a[0]) === component.get(b[0]);
  let order: Order = new Map(orderedLevels.map((level) => [level, [...unitsByLevel.get(level)!]]));
  let centers = new Map<string, number>();
  orderedLevels.forEach((level) => {
    let cursor = 0;
    order.get(level)!.forEach((unit) => {
      unit.forEach((id, index) => centers.set(id, cursor + index * columnWidth + cardWidth / 2));
      cursor += unitWidth(unit) + columnGap;
    });
  });
  const sortAndPack = (level: number, desired: Map<string[], number | undefined>) => {
    const sorted = [...order.get(level)!].sort((a, b) => componentRank.get(component.get(a[0])!)! - componentRank.get(component.get(b[0])!)!
      || (desired.get(a) ?? centers.get(a[0])!) - (desired.get(b) ?? centers.get(b[0])!));
    order.set(level, sorted);
    packRow(centers, sorted, desired);
  };
  const alignToParents = () => orderedLevels.slice(1).forEach((level) => {
    const units = order.get(level)!;
    sortAndPack(level, new Map(units.map((unit) => [unit, desiredFromParents(centers, unit)])));
  });
  const alignToChildren = () => [...orderedLevels].reverse().slice(1).forEach((level) => {
    const units = order.get(level)!;
    sortAndPack(level, new Map(units.map((unit) => [unit, desiredFromChildren(centers, unit)])));
  });
  for (let round = 0; round < 4; round += 1) { alignToParents(); alignToChildren(); }

  // Paare so drehen, dass jede Person auf der Seite ihrer eigenen Eltern steht – sonst
  // kreuzt die Linie zu den Schwiegereltern die Linie zu den eigenen Eltern.
  const parentsCenter = (id: string) => {
    const ids = parentsOf(byId.get(id)!).filter((parentId) => centers.has(parentId));
    return ids.length ? mean(ids.map((parentId) => centers.get(parentId)!)) : undefined;
  };
  orderedLevels.forEach((level) => {
    order.set(level, order.get(level)!.map((unit) => {
      if (unit.length !== 2) return unit;
      const [a, b] = unit;
      const pa = parentsCenter(a);
      const pb = parentsCenter(b);
      const unitCenter = mean(unit.map((id) => centers.get(id)!));
      if (pa !== undefined && pb !== undefined) return pa > pb ? [b, a] : unit;
      if (pa !== undefined) return pa <= unitCenter ? unit : [b, a];
      if (pb !== undefined) return pb <= unitCenter ? [b, a] : unit;
      return unit;
    }));
  });
  // Zum Schluss gewinnt „Kinder unter den Eltern“ – so liest sich ein Stammbaum von oben nach unten.
  alignToParents();

  // --- Endpositionen und Verbindungen zu gegebenen Mitten -----------------------
  const rowOf = (level: number) => (orientation === 'oldest-top' ? level : levelCount - 1 - level);

  const buildGeometry = (centers: Map<string, number>, withHops = false) => {
  const offsetX = unassignedIds.size ? unassignedColumn : 0;
  const minCenter = centers.size ? Math.min(...centers.values()) : 0;
  const positions = new Map<string, Position>();
  // Die am weitesten links stehende Karte beginnt am Rand (bzw. rechts der Spalte für Unverbundene).
  // Ebene 0 sind die Ältesten; bei „Jüngste oben“ wird die Reihenfolge der Reihen gespiegelt.
  centers.forEach((center, id) => positions.set(id, {
    x: MARGIN + offsetX + (center - minCenter),
    y: MARGIN + rowOf(levels.get(id)!) * rowHeight,
  }));
  [...unassignedIds].forEach((id, index) => positions.set(id, { x: 22, y: MARGIN + index * (cardHeight + 16) }));

    return connectionsFrom(positions, { cardWidth, cardHeight, columnWidth, partners, marriageByPair, assigned, parentsOf }, withHops);
  };

  // --- Von Hand festgelegte Reihenfolgen ------------------------------------------
  // Wo für eine Ebene Positionen gespeichert sind, gilt deren Reihenfolge – die Ebene ist dann
  // gesperrt. Blöcke ohne gespeicherte Position (etwa später hinzugekommene Personen oder
  // Platzhalter) reihen sich dort ein, wo die automatische Anordnung sie hinstellt.
  const manual = options.positions ?? {};
  const lockedLevels = new Set<number>();
  {
    const auto = buildGeometry(assignCenters(order)).positions;
    orderedLevels.forEach((level) => {
      const units = order.get(level)!;
      if (!units.some((unit) => unit.some((id) => manual[id] !== undefined))) return;
      lockedLevels.add(level);
      const key = (unit: string[]) => {
        const stored = unit.map((id) => manual[id]?.x).filter((x): x is number => x !== undefined);
        return stored.length ? mean(stored) : auto.get(unit[0])!.x;
      };
      order.set(level, [...units].sort((a, b) => key(a) - key(b)));
    });
  }

  // --- Kreuzungen abbauen -------------------------------------------------------
  // Die Reihenfolge nach Schwerpunkten allein lässt Kreuzungen zurück, etwa wenn die Kinder
  // einer Person auseinandergerissen sind (eines steht bei seinem Ehepartner) und eine fremde
  // Familie dazwischen liegt. Hier werden Blöcke probeweise umgestellt und die Umstellung
  // behalten, wenn dadurch tatsächlich weniger Linien kreuzen.
  centers = assignCenters(order);
  let geometry = buildGeometry(centers);
  let score = countCrossings(geometry.couples, geometry.parentLinks);
  // Manche Kreuzungen lösen sich erst durch zwei abgestimmte Vertauschungen (Eltern- und
  // Kindreihe). Deshalb sind auch gleichwertige Zwischenschritte erlaubt; zurückgegeben wird
  // stets die beste je gesehene Aufstellung – schlechter als der Ausgangszustand wird es nie.
  const signature = (candidate: Order) => orderedLevels.map((level) => candidate.get(level)!.map((unit) => unit.join('+')).join(',')).join('|');
  let best = { order, centers, geometry, score };
  const seen = new Set([signature(order)]);
  // Der Aufwand entsteht nur, wenn überhaupt etwas kreuzt – sonst endet die Schleife sofort.
  let budget = assigned.length <= 400 ? 3000 : 0;

  // Eine gemerkte Reihenfolge ersetzt die Suche – aber nur, wenn sie Reihe für Reihe genau die
  // heutigen Blöcke enthält. Alles andere (neue Person, andere Ehe, verschobene Karte) fällt durch.
  const remembered = (() => {
    if (!options.order) return null;
    const rows = options.order.split('|');
    if (rows.length !== orderedLevels.length) return null;
    const result: Order = new Map();
    for (const [index, level] of orderedLevels.entries()) {
      const byKey = new Map(order.get(level)!.map((unit) => [unit.join('+'), unit]));
      const keys = rows[index] ? rows[index].split(',') : [];
      if (keys.length !== byKey.size || new Set(keys).size !== keys.length || keys.some((key) => !byKey.has(key))) return null;
      result.set(level, keys.map((key) => byKey.get(key)!));
    }
    return result;
  })();
  if (remembered) {
    const rememberedCenters = assignCenters(remembered);
    const rememberedGeometry = buildGeometry(rememberedCenters);
    best = { order: remembered, centers: rememberedCenters, geometry: rememberedGeometry, score: countCrossings(rememberedGeometry.couples, rememberedGeometry.parentLinks) };
    budget = 0;
  }

  /** Alle Umstellungen einer Runde bewerten und die beste übernehmen. */
  const bestMove = () => {
    let winner: { order: Order; centers: Map<string, number>; geometry: ReturnType<typeof buildGeometry>; score: number } | null = null;
    for (const level of orderedLevels) {
      if (lockedLevels.has(level)) continue;
      const units = order.get(level)!;
      // Ein Block wird an jede andere Stelle seiner Reihe probiert. Bloßes Vertauschen mit dem
      // Nachbarn genügt nicht: Manchmal muss ein Block an mehreren anderen vorbei.
      for (let from = 0; from < units.length && budget > 0; from += 1) {
        for (let to = 0; to < units.length && budget > 0; to += 1) {
          if (to === from) continue;
          // Getrennte Familienstämme bleiben getrennt – ihre Reihenfolge ist keine Frage der Ästhetik.
          if (!sameComponent(units[from], units[to])) continue;
          const rearranged = [...units];
          const [unit] = rearranged.splice(from, 1);
          rearranged.splice(to, 0, unit);
          const candidateOrder: Order = new Map(order);
          candidateOrder.set(level, rearranged);
          const sign = signature(candidateOrder);
          if (seen.has(sign)) continue;
          seen.add(sign);
          budget -= 1;
          const candidateCenters = assignCenters(candidateOrder);
          const candidateGeometry = buildGeometry(candidateCenters);
          // Gezählt wird nur, solange die Umstellung noch gewinnen kann: höchstens so viele
          // Kreuzungen wie jetzt, und weniger als der bisher beste Kandidat dieser Runde.
          const limit: number = winner ? winner.score - 1 : score;
          const candidateScore = countCrossings(candidateGeometry.couples, candidateGeometry.parentLinks, limit);
          // Gleichstand ist erlaubt: Manche Kreuzung löst sich erst über zwei Umstellungen.
          if (candidateScore > score) continue;
          if (!winner || candidateScore < winner.score) {
            winner = { order: candidateOrder, centers: candidateCenters, geometry: candidateGeometry, score: candidateScore };
          }
        }
      }
    }
    return winner;
  };

  for (let round = 0; round < 12 && best.score > 0 && budget > 0; round += 1) {
    const winner = bestMove();
    if (!winner) break;
    ({ order, centers, geometry, score } = winner);
    if (score < best.score) best = { order, centers, geometry, score };
  }

  // Die Bögen an verbleibenden Kreuzungen braucht nur die Aufstellung, die am Ende gezeichnet wird.
  const finalGeometry = buildGeometry(best.centers, true);

  const geometryContext: GeometryContext = { cardWidth, cardHeight, columnWidth, partners, marriageByPair, assigned, parentsOf };
  const { width, height, positions, couples, parentLinks } = finalGeometry;
  const unitOf = new Map<string, string[]>([...best.order.values()].flat().flatMap((unit) => unit.map((id) => [id, unit] as const)));
  const rootId = options.rootId && positions.has(options.rootId) ? options.rootId : undefined;
  return {
    width, height, orientation, cardWidth, cardHeight, placeholders, positions, levels, levelCount, unassignedIds, couples, parentLinks,
    geometryContext, unitOf, lockedLevels, rootId, orderKey: signature(best.order),
  };
}

/**
 * Setzt einzelne Karten auf feste Punkte und zeichnet alle Linien neu.
 *
 * Bewusst getrennt vom Anordnen: Während des Ziehens darf sich sonst nichts bewegen, und die
 * Kreuzungsoptimierung wäre dafür ohnehin viel zu langsam.
 */
export function moveCards(base: Map<string, Position>, overrides: Record<string, Position>, ctx: GeometryContext) {
  const positions = new Map(base);
  Object.entries(overrides).forEach(([id, position]) => { if (positions.has(id)) positions.set(id, position); });
  return connectionsFrom(positions, ctx);
}

/** Neue Fassung eines Layouts mit verschobenen Karten – für die Vorschau während des Ziehens. */
export function layoutWithPositions(layout: TreeLayout, overrides: Record<string, Position>): TreeLayout {
  const moved = moveCards(layout.positions, overrides, layout.geometryContext);
  return { ...layout, width: moved.width, height: moved.height, positions: moved.positions, couples: moved.couples, parentLinks: moved.parentLinks };
}

// --- Qualitätsprüfung -------------------------------------------------------------

type Segment = { x1: number; y1: number; x2: number; y2: number; owner: string };

function segmentsOf(couples: CoupleLink[], parentLinks: ParentLink[]): Segment[] {
  const list: Segment[] = [];
  parentLinks.forEach((link) => {
    const owner = link.parentIds.join('|');
    list.push({ x1: link.from.x, y1: link.from.y, x2: link.from.x, y2: link.busY, owner });
    list.push({ x1: link.from.x, y1: link.busY, x2: link.to.x, y2: link.busY, owner });
    list.push({ x1: link.to.x, y1: link.busY, x2: link.to.x, y2: link.to.y, owner });
  });
  couples.forEach((couple) => list.push({ x1: couple.from.x, y1: couple.from.y, x2: couple.to.x, y2: couple.to.y, owner: `couple:${couple.aId}|${couple.bId}` }));
  return list;
}

function segmentsCross(a: Segment, b: Segment): boolean {
  const orient = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) => Math.sign((qx - px) * (ry - py) - (qy - py) * (rx - px));
  const o1 = orient(a.x1, a.y1, a.x2, a.y2, b.x1, b.y1);
  const o2 = orient(a.x1, a.y1, a.x2, a.y2, b.x2, b.y2);
  const o3 = orient(b.x1, b.y1, b.x2, b.y2, a.x1, a.y1);
  const o4 = orient(b.x1, b.y1, b.x2, b.y2, a.x2, a.y2);
  // Nur echte Überschneidungen im Inneren beider Segmente – Berührungen an Endpunkten sind erlaubt.
  return o1 !== 0 && o2 !== 0 && o3 !== 0 && o4 !== 0 && o1 !== o2 && o3 !== o4;
}

const isVertical = (s: Segment) => Math.abs(s.x1 - s.x2) < 0.5 && Math.abs(s.y1 - s.y2) >= 0.5;
const isHorizontal = (s: Segment) => Math.abs(s.y1 - s.y2) < 0.5 && Math.abs(s.x1 - s.x2) >= 0.5;
const between = (value: number, a: number, b: number, slack = 0.5) => value > Math.min(a, b) + slack && value < Math.max(a, b) - slack;

/**
 * Berührungen, die sich wie eine durchgehende Linie lesen: zwei senkrechte Linien
 * verschiedener Familien auf derselben x-Position, die sich berühren oder überlappen, oder
 * eine waagrechte Sammellinie, die mitten in die senkrechte Linie einer anderen Familie mündet.
 */
function segmentsMerge(a: Segment, b: Segment): boolean {
  if (isVertical(a) && isVertical(b) && Math.abs(a.x1 - b.x1) < 1) {
    const [aLow, aHigh] = [Math.min(a.y1, a.y2), Math.max(a.y1, a.y2)];
    const [bLow, bHigh] = [Math.min(b.y1, b.y2), Math.max(b.y1, b.y2)];
    return aLow <= bHigh + 0.5 && bLow <= aHigh + 0.5;
  }
  const check = (v: Segment, h: Segment) => isVertical(v) && isHorizontal(h)
    && [h.x1, h.x2].some((x) => Math.abs(x - v.x1) < 1) && between(h.y1, v.y1, v.y2);
  return check(a, b) || check(b, a);
}

/**
 * Liefert alle Paare von Verbindungslinien verschiedener Familien, die sich kreuzen oder
 * so berühren, dass sie als eine Linie erscheinen. Leer bedeutet: die Darstellung ist sauber.
 */
function crossingsOf(couples: CoupleLink[], parentLinks: ParentLink[]): string[] {
  const list = segmentsOf(couples, parentLinks);
  const found: string[] = [];
  list.forEach((a, index) => list.slice(index + 1).forEach((b) => {
    if (a.owner === b.owner) return;
    if (segmentsCross(a, b)) found.push(`${a.owner} × ${b.owner}`);
    else if (segmentsMerge(a, b)) found.push(`${a.owner} ⊢ ${b.owner}`);
  }));
  return found;
}

/**
 * Zählt dasselbe wie `crossingsOf`, aber für den Optimierer, der es tausendfach aufruft:
 * ohne Texte zu bauen, mit Abbruch, sobald `limit` überschritten ist, und nur für
 * Linienpaare, die einander überhaupt nahe kommen. Dazu sind die Linien nach ihrem linken
 * Rand sortiert – liegt die nächste schon rechts vom Ende der aktuellen, tun es alle weiteren.
 */
function countCrossings(couples: CoupleLink[], parentLinks: ParentLink[], limit = Number.POSITIVE_INFINITY): number {
  const list = segmentsOf(couples, parentLinks).map((segment) => ({
    segment,
    minX: Math.min(segment.x1, segment.x2), maxX: Math.max(segment.x1, segment.x2),
    minY: Math.min(segment.y1, segment.y2), maxY: Math.max(segment.y1, segment.y2),
  })).sort((a, b) => a.minX - b.minX);
  let count = 0;
  for (let i = 0; i < list.length; i += 1) {
    const a = list[i];
    // Ein Punkt Spielraum: Auch Linien, die sich nur berühren, können als eine erscheinen.
    const reach = a.maxX + 1;
    for (let j = i + 1; j < list.length; j += 1) {
      const b = list[j];
      if (b.minX > reach) break;
      if (b.minY > a.maxY + 1 || a.minY > b.maxY + 1) continue;
      if (a.segment.owner === b.segment.owner) continue;
      if (segmentsCross(a.segment, b.segment) || segmentsMerge(a.segment, b.segment)) {
        count += 1;
        if (count > limit) return count;
      }
    }
  }
  return count;
}

export function findCrossings(layout: TreeLayout): string[] {
  return crossingsOf(layout.couples, layout.parentLinks);
}
