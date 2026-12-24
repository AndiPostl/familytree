/**
 * Minimaler ZIP-Schreiber und -Leser (Deflate, UTF-8-Dateinamen, kein ZIP64).
 * Läuft ohne Abhängigkeiten im Browser, in Cloudflare Workers und in Node.js –
 * benötigt nur `CompressionStream`/`DecompressionStream`.
 */

export type ZipEntry = { name: string; data: Uint8Array; modified?: Date };

// --- CRC32 ------------------------------------------------------------------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i += 1) crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

// --- Hilfen -------------------------------------------------------------------

const encoder = new TextEncoder();
const decoder = new TextDecoder();

async function transform(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const response = new Response(new Blob([data as BlobPart]).stream().pipeThrough(stream));
  return new Uint8Array(await response.arrayBuffer());
}

const deflate = (data: Uint8Array) => transform(data, new CompressionStream('deflate-raw'));
const inflate = (data: Uint8Array) => transform(data, new DecompressionStream('deflate-raw'));

/** DOS-Zeitstempel (2-Sekunden-Auflösung, ab 1980). */
function dosDateTime(date: Date): { time: number; date: number } {
  const year = Math.max(1980, date.getFullYear());
  return {
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1),
    date: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  };
}

class ByteWriter {
  private chunks: Uint8Array[] = [];
  length = 0;

  bytes(data: Uint8Array) { this.chunks.push(data); this.length += data.length; }
  u16(value: number) { const b = new Uint8Array(2); new DataView(b.buffer).setUint16(0, value, true); this.bytes(b); }
  u32(value: number) { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, value >>> 0, true); this.bytes(b); }

  result(): Uint8Array {
    const output = new Uint8Array(this.length);
    let offset = 0;
    this.chunks.forEach((chunk) => { output.set(chunk, offset); offset += chunk.length; });
    return output;
  }
}

// --- Schreiben ----------------------------------------------------------------

const SIGNATURE_LOCAL = 0x04034b50;
const SIGNATURE_CENTRAL = 0x02014b50;
const SIGNATURE_END = 0x06054b50;
const FLAG_UTF8 = 0x0800;
const METHOD_STORE = 0;
const METHOD_DEFLATE = 8;

export async function createZip(entries: ZipEntry[]): Promise<Uint8Array> {
  const writer = new ByteWriter();
  const central = new ByteWriter();
  let count = 0;

  for (const entry of entries) {
    const name = encoder.encode(entry.name);
    const crc = crc32(entry.data);
    const compressed = await deflate(entry.data);
    // Nur komprimieren, wenn es sich lohnt (Bilder und PDFs sind meist schon komprimiert).
    const useDeflate = compressed.length < entry.data.length;
    const payload = useDeflate ? compressed : entry.data;
    const method = useDeflate ? METHOD_DEFLATE : METHOD_STORE;
    const stamp = dosDateTime(entry.modified ?? new Date());
    const offset = writer.length;

    writer.u32(SIGNATURE_LOCAL); writer.u16(20); writer.u16(FLAG_UTF8); writer.u16(method);
    writer.u16(stamp.time); writer.u16(stamp.date); writer.u32(crc); writer.u32(payload.length); writer.u32(entry.data.length);
    writer.u16(name.length); writer.u16(0); writer.bytes(name); writer.bytes(payload);

    central.u32(SIGNATURE_CENTRAL); central.u16(20); central.u16(20); central.u16(FLAG_UTF8); central.u16(method);
    central.u16(stamp.time); central.u16(stamp.date); central.u32(crc); central.u32(payload.length); central.u32(entry.data.length);
    central.u16(name.length); central.u16(0); central.u16(0); central.u16(0); central.u16(0); central.u32(0); central.u32(offset);
    central.bytes(name);
    count += 1;
  }

  const centralOffset = writer.length;
  const centralBytes = central.result();
  writer.bytes(centralBytes);
  writer.u32(SIGNATURE_END); writer.u16(0); writer.u16(0); writer.u16(count); writer.u16(count);
  writer.u32(centralBytes.length); writer.u32(centralOffset); writer.u16(0);
  return writer.result();
}

// --- Lesen --------------------------------------------------------------------

export async function readZip(data: Uint8Array): Promise<Map<string, Uint8Array>> {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  // Das Ende-Verzeichnis steht am Schluss, evtl. gefolgt von einem Kommentar.
  let end = -1;
  for (let i = data.length - 22; i >= Math.max(0, data.length - 65557); i -= 1) {
    if (view.getUint32(i, true) === SIGNATURE_END) { end = i; break; }
  }
  if (end < 0) throw new Error('Keine gültige ZIP-Datei.');
  const count = view.getUint16(end + 10, true);
  let cursor = view.getUint32(end + 16, true);
  const files = new Map<string, Uint8Array>();

  for (let index = 0; index < count; index += 1) {
    if (view.getUint32(cursor, true) !== SIGNATURE_CENTRAL) throw new Error('ZIP-Verzeichnis beschädigt.');
    const method = view.getUint16(cursor + 10, true);
    const crc = view.getUint32(cursor + 16, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const size = view.getUint32(cursor + 24, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const localOffset = view.getUint32(cursor + 42, true);
    const name = decoder.decode(data.subarray(cursor + 46, cursor + 46 + nameLength));
    cursor += 46 + nameLength + extraLength + commentLength;

    if (view.getUint32(localOffset, true) !== SIGNATURE_LOCAL) throw new Error(`Eintrag „${name}“ beschädigt.`);
    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const start = localOffset + 30 + localNameLength + localExtraLength;
    const payload = data.subarray(start, start + compressedSize);
    let content: Uint8Array;
    if (method === METHOD_STORE) content = payload.slice();
    else if (method === METHOD_DEFLATE) content = await inflate(payload);
    else throw new Error(`Eintrag „${name}“: Kompressionsmethode ${method} wird nicht unterstützt.`);
    if (content.length !== size || crc32(content) !== crc) throw new Error(`Eintrag „${name}“: Prüfsumme stimmt nicht.`);
    files.set(name, content);
  }
  return files;
}

export const textEntry = (name: string, text: string): ZipEntry => ({ name, data: encoder.encode(text) });
export const readText = (data: Uint8Array) => decoder.decode(data);
