// Schreibt lib/version.ts mit der Versionsnummer aus package.json und einem Zeitstempel
// (JJJJMMTT-HHMM). Der Stempel ist der Zeitpunkt der jüngsten Änderung am Quelltext – jede
// Änderung ergibt also von selbst einen neuen Stand, und derselbe Quelltext trägt auf jedem
// Rechner denselben. Läuft vor jedem Build: Start.cmd, Cloud.cmd und `npm run build`.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { sourceState } from './source-files.mjs';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const changed = new Date(sourceState().newest || Date.now());
const pad = (value) => String(value).padStart(2, '0');
const build = `${changed.getFullYear()}${pad(changed.getMonth() + 1)}${pad(changed.getDate())}-${pad(changed.getHours())}${pad(changed.getMinutes())}`;
const short = version.replace(/\.0$/, '');

const content = `// Automatisch erzeugt von scripts/stamp-version.mjs – nicht von Hand ändern.
export const APP_VERSION = '${short}';
export const APP_BUILD = '${build}';
export const APP_VERSION_LABEL = \`\${APP_VERSION} (\${APP_BUILD})\`;
`;
const file = 'lib/version.ts';
// Nur schreiben, wenn sich etwas ändert – sonst gälte die Datei bei jedem Start als geändert.
if (readFileSync(file, 'utf8') !== content) writeFileSync(file, content);
console.log(`Version ${short} (${build})`);
