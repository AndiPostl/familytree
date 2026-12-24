// Sorgt vor dem Veröffentlichen dafür, dass es bei Cloudflare die D1-Datenbank und den
// R2-Speicher für die Urkunden gibt, und trägt die ID der Datenbank in die Konfiguration ein.
//
//   node scripts/cloud-resources.mjs [deploy/wrangler.jsonc]
//
// Mehrfach ausführbar: Was es schon gibt, bleibt unangetastet. Lokal (Cloud.cmd, Punkt 2)
// bleibt die eingetragene ID in der Datei stehen; im GitHub-Workflow gilt sie nur für den
// laufenden Durchgang – dort wird sie bei jedem Deployment neu nachgeschlagen.
// Braucht eine Anmeldung: `wrangler login` oder CLOUDFLARE_API_TOKEN und CLOUDFLARE_ACCOUNT_ID.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const CONFIG = process.argv[2] ?? 'deploy/wrangler.jsonc';
const PLACEHOLDER = 'HIER_DIE_D1_ID_EINTRAGEN';
const WRANGLER = process.env.WRANGLER_JS ?? 'node_modules/wrangler/bin/wrangler.js';

function wrangler(...args) {
  const result = spawnSync(process.execPath, [WRANGLER, ...args], { encoding: 'utf8' });
  return { ok: result.status === 0, out: result.stdout ?? '', all: `${result.stdout ?? ''}\n${result.stderr ?? ''}` };
}

function fail(message, detail = '') {
  console.error(`[FEHLER] ${message}`);
  if (detail.trim()) console.error(detail.trim());
  process.exit(1);
}

const config = readFileSync(CONFIG, 'utf8');
const database = config.match(/"database_name"\s*:\s*"([^"]+)"/)?.[1];
const bucket = config.match(/"bucket_name"\s*:\s*"([^"]+)"/)?.[1];
if (!database || !bucket) fail(`In ${CONFIG} fehlen "database_name" oder "bucket_name".`);

// --- Datenbank ---------------------------------------------------------------
function databaseId() {
  const list = wrangler('d1', 'list', '--json');
  if (!list.ok) fail('Die Datenbanken konnten nicht abgefragt werden. Ist die Anmeldung bei Cloudflare aktiv?', list.all);
  // Vor dem JSON kann eine Kopfzeile von wrangler stehen – nur die Liste selbst lesen.
  const json = list.out.slice(list.out.indexOf('['), list.out.lastIndexOf(']') + 1);
  let entries;
  try { entries = JSON.parse(json || '[]'); } catch { fail('Die Antwort von "wrangler d1 list" war nicht lesbar.', list.out); }
  return entries.find((entry) => entry.name === database)?.uuid;
}

if (config.includes(PLACEHOLDER)) {
  let id = databaseId();
  if (id) {
    console.log(`Datenbank "${database}" ist vorhanden.`);
  } else {
    console.log(`Datenbank "${database}" wird angelegt ...`);
    const created = wrangler('d1', 'create', database);
    if (!created.ok) fail(`Die Datenbank "${database}" konnte nicht angelegt werden.`, created.all);
    id = databaseId();
    if (!id) fail(`Die Datenbank "${database}" wurde angelegt, taucht aber in der Liste nicht auf.`);
  }
  writeFileSync(CONFIG, config.replace(PLACEHOLDER, id));
  console.log(`Die ID der Datenbank steht jetzt in ${CONFIG}.`);
} else {
  console.log(`In ${CONFIG} ist bereits eine Datenbank-ID eingetragen.`);
}

// --- Dateispeicher -----------------------------------------------------------
const buckets = wrangler('r2', 'bucket', 'list');
if (!buckets.ok) {
  fail('Der Dateispeicher (R2) konnte nicht abgefragt werden. R2 muss im Cloudflare-Konto einmalig aktiviert sein: im Dashboard links "Storage & databases" - "R2" - "Overview" und den Bestellvorgang abschliessen (im kostenlosen Kontingent faellt nichts an).', buckets.all);
}
const escaped = bucket.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
if (new RegExp(`^name:\\s+${escaped}\\s*$`, 'm').test(buckets.out)) {
  console.log(`Dateispeicher "${bucket}" ist vorhanden.`);
} else {
  console.log(`Dateispeicher "${bucket}" wird angelegt ...`);
  const created = wrangler('r2', 'bucket', 'create', bucket);
  if (!created.ok && !/already exists|already own/i.test(created.all)) fail(`Der Dateispeicher "${bucket}" konnte nicht angelegt werden.`, created.all);
}
console.log('Fertig.');
