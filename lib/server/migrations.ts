import { orderPair } from '../marriages';

/**
 * Versionierte Schema-Migrationen. Jede läuft genau einmal, der Stand liegt in
 * `app_meta.schema_version`. Alle Schritte sind so geschrieben, dass sie auch auf einer
 * bereits vollständigen Datenbank (etwa nach `db/schema.sql`) gefahrlos durchlaufen.
 */

type Migration = { version: number; name: string; run: (db: D1Database) => Promise<void> };

async function addColumn(db: D1Database, table: string, column: string, type = 'TEXT') {
  // SQLite kennt kein "ADD COLUMN IF NOT EXISTS" – ein erneuter Aufruf scheitert erwartungsgemäß.
  try {
    await db.prepare(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`).run();
  } catch (error) {
    if (!/duplicate column name/i.test(error instanceof Error ? error.message : '')) throw error;
  }
}

async function tableExists(db: D1Database, table: string) {
  const row = await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?").bind(table).first<{ name: string }>();
  return Boolean(row);
}

async function flag(db: D1Database, key: string) {
  const row = await db.prepare('SELECT value FROM app_meta WHERE key = ?').bind(key).first<{ value: string }>();
  return Boolean(row);
}

async function setFlag(db: D1Database, key: string, value = '1') {
  await db.prepare('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)').bind(key, value).run();
}

/** Zieht den früher im Notizfeld abgelegten Geburtsnamen heraus. */
export function splitBirthName(notes: string | null): { birthName: string | null; notes: string | null } {
  if (!notes) return { birthName: null, notes };
  const match = notes.match(/Geburtsname:\s*([^|;\n]+)/i);
  if (!match) return { birthName: null, notes };
  const birthName = match[1].trim();
  const rest = notes.replace(match[0], '').replace(/\s*[|·,;]\s*$/, '').replace(/\s{2,}/g, ' ').trim();
  return { birthName: birthName || null, notes: rest || null };
}

const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'Grundtabellen',
    run: async (db) => {
      await db.prepare(`CREATE TABLE IF NOT EXISTS people (
        id TEXT PRIMARY KEY NOT NULL, first_name TEXT NOT NULL, last_name TEXT NOT NULL,
        birth_date TEXT, death_date TEXT, gender TEXT NOT NULL, birth_place TEXT, occupation TEXT, notes TEXT,
        father_id TEXT, mother_id TEXT, partner_id TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`).run();
      await db.prepare('CREATE INDEX IF NOT EXISTS idx_people_last_first_name ON people(last_name, first_name)').run();
      await db.prepare('CREATE TABLE IF NOT EXISTS tree_views (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)').run();
      await db.prepare(`CREATE TABLE IF NOT EXISTS tree_members (
        tree_id TEXT NOT NULL, person_id TEXT NOT NULL, PRIMARY KEY (tree_id, person_id),
        FOREIGN KEY (tree_id) REFERENCES tree_views(id) ON DELETE CASCADE,
        FOREIGN KEY (person_id) REFERENCES people(id) ON DELETE CASCADE)`).run();
      await db.prepare('CREATE INDEX IF NOT EXISTS idx_tree_members_person_id ON tree_members(person_id)').run();
    },
  },
  {
    version: 2,
    name: 'Ehen und Geburtsname',
    run: async (db) => {
      await db.prepare(`CREATE TABLE IF NOT EXISTS marriages (
        id TEXT PRIMARY KEY NOT NULL, person_a_id TEXT NOT NULL, person_b_id TEXT NOT NULL,
        marriage_date TEXT, divorce_date TEXT, place TEXT, notes TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
        FOREIGN KEY (person_a_id) REFERENCES people(id) ON DELETE CASCADE,
        FOREIGN KEY (person_b_id) REFERENCES people(id) ON DELETE CASCADE)`).run();
      await db.prepare('CREATE INDEX IF NOT EXISTS idx_marriages_person_a ON marriages(person_a_id)').run();
      await db.prepare('CREATE INDEX IF NOT EXISTS idx_marriages_person_b ON marriages(person_b_id)').run();
      await addColumn(db, 'people', 'birth_name');
      if (await flag(db, 'marriages_migrated')) return;

      // Altes Einzelfeld partner_id → Ehe-Tabelle
      const rows = await db.prepare(`SELECT p.id, p.partner_id FROM people p JOIN people q ON q.id = p.partner_id
        WHERE p.partner_id IS NOT NULL AND p.partner_id <> ''`).all<{ id: string; partner_id: string }>();
      const seen = new Set<string>();
      const timestamp = new Date().toISOString();
      const inserts = rows.results.flatMap((row) => {
        const [a, b] = orderPair(row.id, row.partner_id);
        if (seen.has(`${a}|${b}`)) return [];
        seen.add(`${a}|${b}`);
        return [db.prepare(`INSERT INTO marriages (id, person_a_id, person_b_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`)
          .bind(crypto.randomUUID(), a, b, timestamp, timestamp)];
      });
      // Geburtsname aus dem Notizfeld
      const notes = await db.prepare(`SELECT id, notes FROM people WHERE notes LIKE '%Geburtsname:%' AND (birth_name IS NULL OR birth_name = '')`).all<{ id: string; notes: string | null }>();
      const updates = notes.results.flatMap((row) => {
        const split = splitBirthName(row.notes);
        return split.birthName ? [db.prepare('UPDATE people SET birth_name = ?, notes = ? WHERE id = ?').bind(split.birthName, split.notes, row.id)] : [];
      });
      if (inserts.length || updates.length) await db.batch([...inserts, ...updates]);
      await setFlag(db, 'marriages_migrated');
    },
  },
  {
    version: 3,
    name: 'Weitere Personenfelder',
    run: async (db) => {
      for (const column of ['death_place', 'baptism_date', 'burial_place', 'sources']) await addColumn(db, 'people', column);
    },
  },
  {
    version: 4,
    name: 'Urkunden mit mehreren Seiten',
    run: async (db) => {
      await db.prepare(`CREATE TABLE IF NOT EXISTS documents (
        id TEXT PRIMARY KEY NOT NULL, person_id TEXT NOT NULL, document_type TEXT NOT NULL, title TEXT NOT NULL,
        created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
        FOREIGN KEY (person_id) REFERENCES people(id) ON DELETE CASCADE)`).run();
      await db.prepare('CREATE INDEX IF NOT EXISTS idx_documents_person_id ON documents(person_id, created_at)').run();
      await db.prepare(`CREATE TABLE IF NOT EXISTS document_files (
        id TEXT PRIMARY KEY NOT NULL, document_id TEXT NOT NULL, position INTEGER NOT NULL, file_name TEXT NOT NULL,
        content_type TEXT NOT NULL, object_key TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL,
        FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE)`).run();
      await db.prepare('CREATE INDEX IF NOT EXISTS idx_document_files_document_id ON document_files(document_id, position)').run();
      if (!(await tableExists(db, 'person_documents'))) return;

      // Jede alte Einzeldatei wird eine Urkunde mit genau einer Seite.
      const old = await db.prepare('SELECT id, person_id, document_type, file_name, content_type, object_key, created_at FROM person_documents')
        .all<{ id: string; person_id: string; document_type: string; file_name: string; content_type: string; object_key: string; created_at: string }>();
      const statements = old.results.flatMap((row) => [
        db.prepare('INSERT OR IGNORE INTO documents (id, person_id, document_type, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
          .bind(row.id, row.person_id, row.document_type, row.file_name, row.created_at, row.created_at),
        db.prepare('INSERT OR IGNORE INTO document_files (id, document_id, position, file_name, content_type, object_key, created_at) VALUES (?, ?, 0, ?, ?, ?, ?)')
          .bind(crypto.randomUUID(), row.id, row.file_name, row.content_type, row.object_key, row.created_at),
      ]);
      if (statements.length) await db.batch(statements);
      await db.prepare('DROP TABLE person_documents').run();
    },
  },
  {
    version: 5,
    name: 'Wohnort',
    run: async (db) => { await addColumn(db, 'people', 'residence'); },
  },
  {
    version: 6,
    name: 'Namenszusatz, Ehelichkeit, Quellenlink an Urkunden',
    run: async (db) => {
      await addColumn(db, 'people', 'name_suffix');
      await addColumn(db, 'people', 'legitimacy');
      await addColumn(db, 'documents', 'source_url');
    },
  },
  {
    version: 7,
    name: 'Elternteil ausdrücklich unbekannt',
    run: async (db) => {
      await addColumn(db, 'people', 'father_unknown', 'INTEGER');
      await addColumn(db, 'people', 'mother_unknown', 'INTEGER');
    },
  },
  {
    version: 8,
    name: 'Link ins Ehebuch je Ehe',
    run: async (db) => {
      await addColumn(db, 'marriages', 'source_url', 'TEXT');
    },
  },
  {
    version: 9,
    name: 'Datumsangaben als unsicher kennzeichnen',
    run: async (db) => {
      await addColumn(db, 'people', 'birth_date_uncertain', 'INTEGER');
      await addColumn(db, 'people', 'death_date_uncertain', 'INTEGER');
      await addColumn(db, 'marriages', 'marriage_date_uncertain', 'INTEGER');
    },
  },
  {
    version: 10,
    name: 'Von Hand gesetzte Kartenpositionen je Ansicht',
    run: async (db) => {
      await addColumn(db, 'tree_members', 'pos_x', 'REAL');
      await addColumn(db, 'tree_members', 'pos_y', 'REAL');
    },
  },
  {
    version: 11,
    name: 'Hauptperson je Ansicht',
    run: async (db) => {
      await addColumn(db, 'tree_views', 'root_person_id', 'TEXT');
    },
  },
  {
    version: 12,
    name: 'Konten mit Lesezugriff (Anmeldung mit Google)',
    run: async (db) => {
      await db.prepare(`CREATE TABLE IF NOT EXISTS app_users (
        email TEXT PRIMARY KEY NOT NULL, role TEXT NOT NULL DEFAULT 'viewer', added_by TEXT, created_at TEXT NOT NULL)`).run();
    },
  },
];

export const SCHEMA_VERSION = MIGRATIONS[MIGRATIONS.length - 1].version;

let pending: Promise<void> | null = null;

/** Bringt die Datenbank auf den aktuellen Stand – genau einmal pro Worker. */
export function ensureSchema(db: D1Database): Promise<void> {
  pending ??= migrate(db).catch((error) => {
    pending = null;
    throw error;
  });
  return pending;
}

async function migrate(db: D1Database) {
  await db.prepare('CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL)').run();
  const row = await db.prepare("SELECT value FROM app_meta WHERE key = 'schema_version'").first<{ value: string }>();
  let current = Number(row?.value ?? 0);
  for (const migration of MIGRATIONS) {
    if (migration.version <= current) continue;
    await migration.run(db);
    await setFlag(db, 'schema_version', String(migration.version));
    current = migration.version;
  }
}
