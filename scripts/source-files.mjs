// Welche Dateien in den Build eingehen – gemeinsame Grundlage für den Versionsstempel
// (stamp-version.mjs) und die Frage, ob neu gebaut werden muss (needs-build.mjs).
// `lib/version.ts` zählt nicht mit: Die schreibt der Stempel selbst.
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const FOLDERS = ['app', 'components', 'lib', 'public', 'mcp'];
const FILES = ['package.json', 'pnpm-lock.yaml', 'vite.config.ts', 'next.config.ts', 'tsconfig.json', join('.openai', 'hosting.json')];
const IGNORED = new Set([join('lib', 'version.ts')]);

/** Anzahl, Gesamtgröße und Zeitpunkt der jüngsten Änderung aller Quelldateien. */
export function sourceState() {
  let count = 0;
  let bytes = 0;
  let newest = 0;
  const add = (path) => {
    if (IGNORED.has(path)) return;
    const info = statSync(path);
    count += 1;
    bytes += info.size;
    newest = Math.max(newest, Math.floor(info.mtimeMs));
  };
  const walk = (folder) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) walk(path); else add(path);
    }
  };
  FOLDERS.filter((folder) => existsSync(folder)).forEach(walk);
  FILES.filter((file) => existsSync(file)).forEach(add);
  return { count, bytes, newest };
}
