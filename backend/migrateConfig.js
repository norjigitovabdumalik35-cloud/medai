import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { parseEnv } from 'node:util';

export function decodeEnv(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return bytes.toString('utf16le').slice(1);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return Buffer.from(bytes).swap16().toString('utf16le').slice(1);
  return bytes.toString('utf8').replace(/^\uFEFF/, '');
}

export function usableKey(value) {
  return typeof value === 'string' && value.trim().length >= 16 &&
    !/^(?:your[_\s]|example|placeholder|replace|insert)/i.test(value.trim());
}

// Read only the original MedQR .env entry. Never extract arbitrary paths or run archive content.
function legacyZipEnv(filename) {
  const fd = fs.openSync(filename, 'r');
  try {
    const size = fs.fstatSync(fd).size;
    if (size < 22 || size > 256 * 1024 * 1024) return;
    function readAt(start, length) {
      if (start < 0 || length < 0 || start + length > size) throw Error('Invalid ZIP bounds');
      const out = Buffer.alloc(length);
      if (fs.readSync(fd, out, 0, length, start) !== length) throw Error('Short ZIP read');
      return out;
    }
    const tail = readAt(Math.max(0, size - 65557), Math.min(size, 65557));
    const end = tail.lastIndexOf(Buffer.from([80, 75, 5, 6]));
    if (end < 0 || end + 22 > tail.length) return;
    const length = tail.readUInt32LE(end + 12);
    if (length > 2097152) return;
    const entries = readAt(tail.readUInt32LE(end + 16), length);
    for (let p = 0; p + 46 <= entries.length;) {
      if (entries.readUInt32LE(p) !== 0x02014b50) return;
      const nameSize = entries.readUInt16LE(p + 28);
      const name = entries.toString('utf8', p + 46, p + 46 + nameSize);
      const next = p + 46 + nameSize + entries.readUInt16LE(p + 30) + entries.readUInt16LE(p + 32);
      if (next > entries.length) return;
      if (/^(?:MedQR[-_]AI(?:[-_]2\.0)?\/)?\.env(?:\.local)?$/i.test(name)) {
        const compressed = entries.readUInt32LE(p + 20);
        const unpacked = entries.readUInt32LE(p + 24);
        const method = entries.readUInt16LE(p + 10);
        if (compressed > 65536 || unpacked > 65536 || entries.readUInt16LE(p + 8) & 1) return;
        const offset = entries.readUInt32LE(p + 42);
        const local = readAt(offset, 30);
        if (local.readUInt32LE(0) !== 0x04034b50) return;
        const start = offset + 30 + local.readUInt16LE(26) + local.readUInt16LE(28);
        const bytes = readAt(start, compressed);
        const result = method === 0 ? bytes : method === 8 ? inflateRawSync(bytes, {maxOutputLength:65536}) : null;
        if (result?.length === unpacked && usableKey(parseEnv(decodeEnv(result)).GEMINI_API_KEY)) return result;
      }
      p = next;
    }
  } finally {
    fs.closeSync(fd);
  }
}

export function findLegacyConfig(root, home = os.homedir()) {
  const downloads = path.join(home, 'Downloads');
  const parents = [...new Set([path.dirname(root), downloads])];
  const direct = process.env.MEDQR_ENV_FILE ? [process.env.MEDQR_ENV_FILE] : [];
  direct.push(path.join(home, '.medqr', '.env'));
  for (const folder of parents) {
    for (const name of ['MedQR-AI', 'MedQR-AI-2.0', 'MedQR_AI_voice_updated']) {
      for (const file of ['.env', '.env.local']) direct.push(path.join(folder, name, file));
    }
  }
  for (const file of direct) {
    try {
      if (fs.statSync(file).size > 65536) continue;
      const bytes = fs.readFileSync(file);
      if (usableKey(parseEnv(decodeEnv(bytes)).GEMINI_API_KEY)) return bytes;
    } catch { /* An absent previous installation is normal. */ }
  }
  for (const dir of parents) {
    let names;
    try { names = fs.readdirSync(dir); } catch { continue; }
    const archives = names.filter(n => /^(?:MedQR-AI(?:-2\.0)?|MedQR_AI_voice_updated)(?: \(\d+\))?\.zip$/i.test(n));
    for (const name of archives.sort().slice(0, 32)) {
      try {
        const bytes = legacyZipEnv(path.join(dir, name));
        if (bytes) return bytes;
      } catch { /* Ignore malformed or incomplete legacy downloads. */ }
    }
  }
}
