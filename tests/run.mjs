// Startet die Tests. Die Testdateien werden nach CommonJS übersetzt; weil das Projekt
// selbst "type": "module" ist, bekommt der Ausgabeordner eine eigene package.json.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const out = join(process.cwd(), '.test-build');
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'package.json'), JSON.stringify({ type: 'commonjs' }));

const result = spawnSync(process.execPath, ['--test', '.test-build/tests/*.test.js'], { stdio: 'inherit' });
process.exit(result.status ?? 1);
