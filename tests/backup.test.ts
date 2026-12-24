import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SCHEMA_VERSION } from '../lib/server/migrations';
import { restoreBackup } from '../lib/server/services/backup';
import type { TreeView } from '../lib/types';
import { createZip, textEntry } from '../lib/zip';
import { marriage, person } from './fixtures';

/** D1-Nachbildung, die nur mitschreibt, was in einem Rutsch ausgeführt würde. */
function recordingDb() {
  const written: { sql: string; args: unknown[] }[] = [];
  const statement = (sql: string, args: unknown[] = []) => ({ sql, args, bind: (...values: unknown[]) => statement(sql, values), all: async () => ({ results: [] }) });
  const db = {
    prepare: (sql: string) => statement(sql),
    batch: async (statements: { sql: string; args: unknown[] }[]) => { written.push(...statements.map(({ sql, args }) => ({ sql, args }))); },
  };
  return { db: db as unknown as D1Database, written };
}

const bucket = { put: async () => undefined, delete: async () => undefined } as unknown as R2Bucket;

function backupZip(data: unknown) {
  const manifest = { app: 'familienchronik', version: 'test', schemaVersion: SCHEMA_VERSION, exportedAt: '2026-01-01T00:00:00.000Z', counts: {} };
  return createZip([textEntry('manifest.json', JSON.stringify(manifest)), textEntry('data.json', JSON.stringify(data))]);
}

describe('Sicherung wiederherstellen', () => {
  const at = '2026-01-01T00:00:00.000Z';
  const tree: TreeView = {
    id: 'hauptstammbaum', name: 'Familie', personIds: ['A', 'B', 'weg'], positions: { A: { x: 120, y: 40 } }, rootPersonId: 'A', createdAt: at, updatedAt: at,
  };
  const data = {
    people: [person('A', 'Anna', 'Muster'), person('B', 'Bert', 'Muster')],
    marriages: [
      marriage('A', 'B', { marriageDate: '1950', marriageDateUncertain: true, sourceUrl: 'https://data.matricula-online.eu/ehebuch', place: 'Pernitz' }),
      marriage('A', 'weg'),
    ],
    trees: [tree],
    documents: [],
    files: [],
  };

  it('behält Ehebuchlink und „unsicher“ je Ehe', async () => {
    const { db, written } = recordingDb();
    await restoreBackup(db, bucket, await backupZip(data));
    const marriages = written.filter((entry) => entry.sql.startsWith('INSERT INTO marriages'));
    assert.equal(marriages.length, 1, 'die Ehe mit einer fehlenden Person fällt weg');
    assert.match(marriages[0].sql, /source_url/);
    assert.match(marriages[0].sql, /marriage_date_uncertain/);
    assert.ok(marriages[0].args.includes('https://data.matricula-online.eu/ehebuch'));
    assert.ok(marriages[0].args.includes(1), 'unsicher wird als 1 gespeichert');
  });

  it('behält Hauptperson und von Hand gesetzte Kartenpositionen je Ansicht', async () => {
    const { db, written } = recordingDb();
    await restoreBackup(db, bucket, await backupZip(data));
    const view = written.find((entry) => entry.sql.startsWith('INSERT INTO tree_views'));
    assert.deepEqual(view?.args.slice(0, 3), ['hauptstammbaum', 'Familie', 'A']);
    const members = written.filter((entry) => entry.sql.includes('INTO tree_members'));
    assert.deepEqual(members.map((entry) => entry.args), [
      ['hauptstammbaum', 'A', 120, 40],
      ['hauptstammbaum', 'B', null, null],
    ], 'Mitglieder ohne Person fallen weg, die Position von A bleibt');
  });
});
