// Prüft für Start.cmd, ob die gebaute App (dist/) noch zum Quelltext passt.
//
//   node scripts/needs-build.mjs          Rückgabewert 0: aktuell, 1: neu bauen
//   node scripts/needs-build.mjs --mark   nach erfolgreichem Build: Stand vermerken
//
// Verglichen wird ein Fingerabdruck aus Anzahl, Größe und jüngster Änderung aller Dateien,
// die in den Build eingehen (siehe source-files.mjs).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { sourceState } from './source-files.mjs';

const STAMP = join('dist', 'quellstand.txt');

function fingerprint() {
  const { count, bytes, newest } = sourceState();
  return `${count} Dateien, ${bytes} Bytes, zuletzt geaendert ${newest}`;
}

if (process.argv.includes('--mark')) {
  writeFileSync(STAMP, fingerprint());
} else {
  const built = existsSync(join('dist', 'server', 'index.js')) && existsSync(STAMP) && readFileSync(STAMP, 'utf8') === fingerprint();
  process.exit(built ? 0 : 1);
}
