-- Vollständiges Schema für eine frische Datenbank. Bestehende Datenbanken werden
-- beim Start automatisch über lib/server/migrations.ts auf diesen Stand gebracht.

CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS people (
  id TEXT PRIMARY KEY NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  birth_name TEXT,
  birth_date TEXT,
  baptism_date TEXT,
  death_date TEXT,
  death_place TEXT,
  burial_place TEXT,
  gender TEXT NOT NULL,
  birth_place TEXT,
  residence TEXT,
  occupation TEXT,
  name_suffix TEXT,
  legitimacy TEXT,
  notes TEXT,
  sources TEXT,
  father_id TEXT,
  mother_id TEXT,
  father_unknown INTEGER,
  mother_unknown INTEGER,
  birth_date_uncertain INTEGER,
  death_date_uncertain INTEGER,
  partner_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_people_last_first_name ON people(last_name, first_name);

CREATE TABLE IF NOT EXISTS marriages (
  id TEXT PRIMARY KEY NOT NULL,
  person_a_id TEXT NOT NULL,
  person_b_id TEXT NOT NULL,
  marriage_date TEXT,
  marriage_date_uncertain INTEGER,
  divorce_date TEXT,
  place TEXT,
  source_url TEXT,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (person_a_id) REFERENCES people(id) ON DELETE CASCADE,
  FOREIGN KEY (person_b_id) REFERENCES people(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_marriages_person_a ON marriages(person_a_id);
CREATE INDEX IF NOT EXISTS idx_marriages_person_b ON marriages(person_b_id);

CREATE TABLE IF NOT EXISTS tree_views (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  root_person_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tree_members (
  tree_id TEXT NOT NULL,
  person_id TEXT NOT NULL,
  pos_x REAL,
  pos_y REAL,
  PRIMARY KEY (tree_id, person_id),
  FOREIGN KEY (tree_id) REFERENCES tree_views(id) ON DELETE CASCADE,
  FOREIGN KEY (person_id) REFERENCES people(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_tree_members_person_id ON tree_members(person_id);

CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY NOT NULL,
  person_id TEXT NOT NULL,
  document_type TEXT NOT NULL,
  title TEXT NOT NULL,
  source_url TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (person_id) REFERENCES people(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_documents_person_id ON documents(person_id, created_at);

CREATE TABLE IF NOT EXISTS document_files (
  id TEXT PRIMARY KEY NOT NULL,
  document_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  file_name TEXT NOT NULL,
  content_type TEXT NOT NULL,
  object_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_document_files_document_id ON document_files(document_id, position);

-- Konten mit Lesezugriff (Anmeldung mit Google). Administratoren stehen in ADMIN_EMAILS.
CREATE TABLE IF NOT EXISTS app_users (
  email TEXT PRIMARY KEY NOT NULL,
  role TEXT NOT NULL DEFAULT 'viewer',
  added_by TEXT,
  created_at TEXT NOT NULL
);

PRAGMA optimize;
