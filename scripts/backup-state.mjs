// Legt vor dem Start eine Kopie des lokalen Datenstands an (Datenbank und Urkunden).
//
// Die Daten liegen in `.wrangler/state` – einem Ordner, der nach Zwischenspeicher aussieht und
// den Aufräumwerkzeuge oder ein unbedachtes Löschen leicht mitnehmen. Deshalb wandert bei jedem
// Start eine Kopie nach `Sicherungen/`, sofern sich seit der letzten etwas geändert hat. Die
// zehn jüngsten Kopien bleiben erhalten.
//
// Zurückholen: App schließen, `.wrangler/state` durch den Inhalt einer Kopie ersetzen, starten.
// Ein Fehler hier darf den Start nie verhindern – das Skript endet deshalb immer mit 0.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SOURCE = join('.wrangler', 'state');
const TARGET = 'Sicherungen';
const PREFIX = 'Datenstand_';
const MARKER = 'stand.txt';
const KEEP = 10;

/** Fingerabdruck des Ordners: Anzahl, Gesamtgröße und jüngste Änderung aller Dateien. */
function fingerprint(folder) {
  let count = 0;
  let bytes = 0;
  let newest = 0;
  const walk = (path) => {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      const full = join(path, entry.name);
      if (entry.isDirectory()) { walk(full); continue; }
      const info = statSync(full);
      count += 1;
      bytes += info.size;
      newest = Math.max(newest, Math.floor(info.mtimeMs));
    }
  };
  walk(folder);
  return `${count} Dateien, ${bytes} Bytes, zuletzt geaendert ${newest}`;
}

try {
  if (existsSync(SOURCE)) {
    const current = fingerprint(SOURCE);
    mkdirSync(TARGET, { recursive: true });
    const copies = readdirSync(TARGET, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && entry.name.startsWith(PREFIX)).map((entry) => entry.name).sort();
    const latest = copies.at(-1);
    const previous = latest && existsSync(join(TARGET, latest, MARKER)) ? readFileSync(join(TARGET, latest, MARKER), 'utf8') : '';
    if (previous !== current) {
      const now = new Date();
      const pad = (value) => String(value).padStart(2, '0');
      const name = `${PREFIX}${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
      const folder = join(TARGET, name);
      cpSync(SOURCE, join(folder, 'state'), { recursive: true });
      // Der Vermerk kommt zuletzt: Fehlt er, gilt die Kopie als unvollständig und wird ersetzt.
      writeFileSync(join(folder, MARKER), current);
      copies.push(name);
      console.log(`Datenstand gesichert: ${folder}`);
      for (const old of copies.slice(0, Math.max(0, copies.length - KEEP))) rmSync(join(TARGET, old), { recursive: true, force: true });
    }
  }
} catch (error) {
  console.log(`[HINWEIS] Die Sicherungskopie des Datenstands hat nicht geklappt: ${error instanceof Error ? error.message : String(error)}`);
}
