// Gemeinsame Datentypen für Browser, Server und Tests. Keine Abhängigkeiten.

export type Gender = 'weiblich' | 'männlich' | 'divers' | 'unbekannt';

export const GENDERS: Gender[] = ['weiblich', 'männlich', 'divers', 'unbekannt'];

export const GENDER_LABELS: Record<Gender, string> = {
  weiblich: 'Weiblich', männlich: 'Männlich', divers: 'Divers', unbekannt: 'Nicht angegeben',
};

/** Ehelich oder unehelich geboren – unbekannt bleibt leer. */
export type Legitimacy = 'ehelich' | 'unehelich';
export const LEGITIMACIES: Legitimacy[] = ['ehelich', 'unehelich'];

export type Person = {
  id: string;
  firstName: string;
  lastName: string;
  birthName?: string;
  birthDate?: string;
  /** Datum ausdrücklich unsicher – wird überall mit einem nachgestellten „?" angezeigt. */
  birthDateUncertain?: boolean;
  deathDate?: string;
  deathDateUncertain?: boolean;
  deathPlace?: string;
  gender: Gender;
  birthPlace?: string;
  residence?: string;
  occupation?: string;
  /** Namenszusatz wie „sen.“ oder „vulgo Berghof“ – erscheint nicht auf den Stammbaumkarten. */
  nameSuffix?: string;
  legitimacy?: Legitimacy;
  notes?: string;
  sources?: string;
  fatherId?: string;
  motherId?: string;
  /** Vater ausdrücklich als unbekannt vermerkt – anders als „noch nicht erfasst“. */
  fatherUnknown?: boolean;
  motherUnknown?: boolean;
  createdAt: string;
  updatedAt: string;
};

/** Eingabewerte im Formular und beim Import – ohne die technischen Felder. */
export type PersonInput = Omit<Person, 'id' | 'createdAt' | 'updatedAt'>;

export const EMPTY_PERSON: PersonInput = {
  firstName: '', lastName: '', birthName: '', birthDate: '', deathDate: '', deathPlace: '',
  gender: 'unbekannt', birthPlace: '', residence: '', occupation: '', nameSuffix: '', notes: '', sources: '', fatherId: '', motherId: '',
};

/** Textfelder einer Person, die über API/MCP frei gesetzt werden dürfen. */
export const PERSON_TEXT_FIELDS = [
  'firstName', 'lastName', 'birthName', 'birthDate', 'deathDate', 'deathPlace',
  'birthPlace', 'residence', 'occupation', 'nameSuffix', 'notes', 'sources', 'fatherId', 'motherId',
] as const satisfies readonly (keyof PersonInput)[];

/** Ja/Nein-Felder, die über API und MCP gesetzt werden dürfen. */
export const PERSON_BOOLEAN_FIELDS = ['fatherUnknown', 'motherUnknown', 'birthDateUncertain', 'deathDateUncertain'] as const satisfies readonly (keyof PersonInput)[];

export type Marriage = {
  id: string;
  personAId: string;
  personBId: string;
  marriageDate?: string;
  marriageDateUncertain?: boolean;
  divorceDate?: string;
  place?: string;
  /** Link ins Ehebuch, z. B. die Matricula-Seite der Trauungsmatrik. */
  sourceUrl?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
};

/** Eine Ehe aus Sicht einer bestimmten Person. */
export type MarriageOf = Marriage & { partnerId: string };

/** Eingabewerte aus dem Bearbeitungsformular. */
export type MarriageDraft = {
  id?: string;
  partnerId: string;
  marriageDate?: string;
  marriageDateUncertain?: boolean;
  divorceDate?: string;
  place?: string;
  sourceUrl?: string;
  notes?: string;
};

export type TreeView = {
  id: string;
  name: string;
  personIds: string[];
  /**
   * Von Hand verschobene Karten dieser Ansicht. Wer hier fehlt, wird automatisch angeordnet –
   * die Positionen gehören zur Ansicht, nicht zur Person, weil dieselbe Person in mehreren
   * Ansichten an verschiedenen Stellen stehen kann.
   */
  positions: Record<string, { x: number; y: number }>;
  /** Hauptperson: Der Baum ist auf sie zentriert, sie ist hervorgehoben. */
  rootPersonId?: string;
  createdAt: string;
  updatedAt: string;
};

export type DocumentType = 'geburtsurkunde' | 'heiratsurkunde' | 'sterbeurkunde' | 'foto' | 'sonstiges';

export const DOCUMENT_TYPES: DocumentType[] = ['geburtsurkunde', 'heiratsurkunde', 'sterbeurkunde', 'foto', 'sonstiges'];

export const DOCUMENT_LABELS: Record<DocumentType, string> = {
  geburtsurkunde: 'Geburtsurkunde', heiratsurkunde: 'Heiratsurkunde', sterbeurkunde: 'Sterbeurkunde', foto: 'Foto', sonstiges: 'Sonstiges',
};

/** Eine Seite (Foto oder PDF) einer Urkunde. */
export type DocumentFile = {
  id: string;
  documentId: string;
  position: number;
  fileName: string;
  contentType: string;
  createdAt: string;
  url: string;
};

/** Eine Urkunde besteht aus einer oder mehreren Seiten. */
export type PersonDocument = {
  id: string;
  personId: string;
  documentType: DocumentType;
  title: string;
  /** Verweis auf die Quelle im Netz (z. B. Matricula) – statt oder zusätzlich zu Seiten. */
  sourceUrl?: string;
  createdAt: string;
  updatedAt: string;
  files: DocumentFile[];
};

/** Knapper Verweis je Urkunde für die Stammbaumkarten: Link und Seitenzahl. */
export type RecordLink = { personId: string; documentType: DocumentType; sourceUrl?: string; pages: number };

export type TreeOrientation = 'youngest-top' | 'oldest-top';

/** Darstellung der Stammbaumkarten: knapp oder mit allen Orts- und Datumsangaben. */
export type TreeCardStyle = 'compact' | 'detailed';
