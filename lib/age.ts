// Datums- und Altersberechnung für unvollständige historische Angaben.
// Unterstützt werden `JJJJ`, `JJJJ-MM` und `JJJJ-MM-TT`.

export type DatePrecision = 'year' | 'month' | 'day';

export type ParsedDate = {
  year: number;
  month?: number;
  day?: number;
  precision: DatePrecision;
};

// Ab diesem Alter ohne Sterbedatum ist die Person mit Sicherheit verstorben,
// der Eintrag also unvollständig statt „sehr alt“.
const MAX_PLAUSIBLE_AGE = 110;

function build(year: number, month?: number, day?: number): ParsedDate | null {
  if (month !== undefined && (month < 1 || month > 12)) return null;
  if (day !== undefined && (day < 1 || day > 31)) return null;
  return { year, month, day, precision: day !== undefined ? 'day' : month !== undefined ? 'month' : 'year' };
}

/**
 * Versteht die deutsche Schreibweise (`TT.MM.JJJJ`, `MM.JJJJ`, `JJJJ`) und die technische
 * ISO-Form (`JJJJ-MM-TT`, `JJJJ-MM`), in der die Daten gespeichert werden.
 */
export function parseDate(value?: string): ParsedDate | null {
  const text = value?.trim();
  if (!text) return null;
  const german = text.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (german) return build(Number(german[3]), Number(german[2]), Number(german[1]));
  const germanMonth = text.match(/^(\d{1,2})\.(\d{4})$/);
  if (germanMonth) return build(Number(germanMonth[2]), Number(germanMonth[1]));
  const iso = text.match(/^(\d{4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?$/);
  if (iso) return build(Number(iso[1]), iso[2] ? Number(iso[2]) : undefined, iso[3] ? Number(iso[3]) : undefined);
  return null;
}

export function isValidDateInput(value?: string): boolean {
  return !value?.trim() || parseDate(value) !== null;
}

const pad = (value: number) => String(value).padStart(2, '0');

/**
 * Speicherform: `JJJJ-MM-TT`, `JJJJ-MM` oder `JJJJ`. Nur so bleiben Sortierung und
 * Reihenfolge im Stammbaum richtig. Unlesbares bleibt unverändert stehen.
 */
export function toIsoDate(value?: string): string {
  const parsed = parseDate(value);
  if (!parsed) return value?.trim() ?? '';
  if (parsed.precision === 'year') return String(parsed.year);
  if (parsed.precision === 'month') return `${parsed.year}-${pad(parsed.month!)}`;
  return `${parsed.year}-${pad(parsed.month!)}-${pad(parsed.day!)}`;
}

/** Vollendete Jahre zwischen zwei Zeitpunkten, so genau wie die Angaben es erlauben. */
export function yearsBetween(from: ParsedDate, to: ParsedDate): number {
  let years = to.year - from.year;
  if (from.month !== undefined && to.month !== undefined) {
    const monthPassed = to.month > from.month;
    const sameMonth = to.month === from.month;
    const dayPassed = from.day !== undefined && to.day !== undefined ? to.day >= from.day : true;
    if (!monthPassed && !(sameMonth && dayPassed)) years -= 1;
  }
  return years;
}

function today(): ParsedDate {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate(), precision: 'day' };
}

export type AgeInfo = {
  /** Vollendete Lebensjahre, `null` wenn kein Geburtsdatum hinterlegt ist. */
  years: number | null;
  /** true, wenn Geburts- oder Sterbedatum unvollständig ist – das Alter kann um ein Jahr abweichen. */
  approximate: boolean;
  /** true, wenn ein Sterbedatum hinterlegt ist. */
  deceased: boolean;
  /** true, wenn ohne Sterbedatum ein unrealistisches Alter herauskäme. */
  implausible: boolean;
  /** true, wenn das Sterbedatum vor dem Geburtsdatum liegt. */
  invalid: boolean;
  /** Ausführliche Beschriftung, z. B. „95 Jahre (verstorben)“. */
  label: string;
  /** Kurzform für die Stammbaumkarte, z. B. „95 J.“ */
  short: string;
};

const UNKNOWN: AgeInfo = {
  years: null, approximate: false, deceased: false, implausible: false, invalid: false,
  label: 'Nicht berechenbar', short: '',
};

export function calculateAge(birthDate?: string, deathDate?: string): AgeInfo {
  const birth = parseDate(birthDate);
  if (!birth) return { ...UNKNOWN, deceased: Boolean(parseDate(deathDate)) };

  const death = parseDate(deathDate);
  const reference = death ?? today();
  const years = yearsBetween(birth, reference);
  const approximate = birth.precision !== 'day' || reference.precision !== 'day';

  if (years < 0) {
    return { ...UNKNOWN, years: null, deceased: Boolean(death), invalid: true, label: 'Datumsangaben prüfen', short: '?' };
  }

  const prefix = approximate ? 'ca. ' : '';

  if (death) {
    return {
      years, approximate, deceased: true, implausible: false, invalid: false,
      label: `${prefix}${years} Jahre alt geworden`,
      short: `${prefix}${years} J.`,
    };
  }

  if (years > MAX_PLAUSIBLE_AGE) {
    return {
      years, approximate, deceased: false, implausible: true, invalid: false,
      label: 'Kein Sterbedatum hinterlegt',
      short: '†?',
    };
  }

  return {
    years, approximate, deceased: false, implausible: false, invalid: false,
    label: `${prefix}${years} Jahre alt`,
    short: `${prefix}${years} J.`,
  };
}

/**
 * Anzeige- und Eingabeform: `TT.MM.JJJJ`, `MM.JJJJ` oder `JJJJ` – je nachdem,
 * wie genau das Datum bekannt ist.
 *
 * `uncertain` hängt ein ` ?` an: Das Datum ist überliefert, aber ausdrücklich unsicher.
 * Das ist etwas anderes als ein unvollständiges Datum – ein bloßes `1961` heißt „Tag und
 * Monat unbekannt", `1961 ?` heißt „auch das Jahr ist nicht gesichert".
 */
export function formatDate(value?: string, fallback = 'Nicht eingetragen', uncertain?: boolean): string {
  const parsed = parseDate(value);
  if (!parsed) return value?.trim() || fallback;
  const text = parsed.precision === 'year' ? String(parsed.year)
    : parsed.precision === 'month' ? `${pad(parsed.month!)}.${parsed.year}`
    : `${pad(parsed.day!)}.${pad(parsed.month!)}.${parsed.year}`;
  return uncertain ? `${text} ?` : text;
}

/** Jahreszahl für Kurzdarstellungen. */
export function year(value?: string, uncertain?: boolean): string {
  const parsed = parseDate(value);
  if (!parsed) return '';
  return uncertain ? `${parsed.year} ?` : String(parsed.year);
}
