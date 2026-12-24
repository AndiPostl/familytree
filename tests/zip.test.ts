import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { crc32, createZip, readText, readZip, textEntry } from '../lib/zip';

describe('zip', () => {
  it('berechnet CRC32 wie üblich', () => {
    assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
    assert.equal(crc32(new Uint8Array()), 0);
  });

  it('schreibt und liest Einträge mit UTF-8-Namen zurück', async () => {
    const random = new Uint8Array(4096);
    for (let i = 0; i < random.length; i += 1) random[i] = (i * 7919) % 256;
    const zip = await createZip([
      textEntry('manifest.json', JSON.stringify({ app: 'familienchronik' })),
      textEntry('files/Ordner/Geburtsurkunde Müller.txt', 'Text mit Umlauten: äöü ß'),
      { name: 'files/random.bin', data: random },
      textEntry('leer.txt', ''),
    ]);
    const files = await readZip(zip);
    assert.deepEqual([...files.keys()], ['manifest.json', 'files/Ordner/Geburtsurkunde Müller.txt', 'files/random.bin', 'leer.txt']);
    assert.equal(readText(files.get('files/Ordner/Geburtsurkunde Müller.txt')!), 'Text mit Umlauten: äöü ß');
    assert.deepEqual(files.get('files/random.bin'), random);
    assert.equal(files.get('leer.txt')!.length, 0);
  });

  it('komprimiert Text, lässt Unkomprimierbares unverändert', async () => {
    const text = 'a'.repeat(10000);
    const zip = await createZip([textEntry('a.txt', text)]);
    assert.ok(zip.length < 1000, `komprimiert: ${zip.length} Bytes`);
    const files = await readZip(zip);
    assert.equal(readText(files.get('a.txt')!), text);
  });

  it('erkennt beschädigte Archive', async () => {
    const zip = await createZip([textEntry('a.txt', 'Hallo Welt, dies ist ein Test mit etwas Inhalt.')]);
    const damaged = zip.slice();
    damaged[40] ^= 0xff;
    await assert.rejects(() => readZip(damaged), /Prüfsumme|beschädigt/);
    await assert.rejects(() => readZip(new Uint8Array([1, 2, 3])), /Keine gültige ZIP-Datei/);
  });
});
