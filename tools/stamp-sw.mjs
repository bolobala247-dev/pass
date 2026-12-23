// Ghi mã phiên bản vào sw.js theo nội dung các file, để máy đã cài app biết có bản mới.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const swUrl = new URL('sw.js', root);
const LINE = /const VERSION = '[^']*';/;

export function files() {
  const list = readFileSync(swUrl, 'utf8').match(/const FILES = \[([\s\S]*?)\];/)[1];
  return [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((f) => f !== './');
}

export function stamped() {
  const sw = readFileSync(swUrl, 'utf8');
  const hash = createHash('sha256').update(sw.replace(LINE, ''));
  for (const f of files()) hash.update(f).update(readFileSync(new URL(f, root)));
  return sw.replace(LINE, "const VERSION = '" + hash.digest('hex').slice(0, 12) + "';");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(swUrl, stamped());
  console.log('Đã cập nhật phiên bản trong sw.js');
}
