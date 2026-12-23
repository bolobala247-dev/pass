import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { files, stamped } from '../tools/stamp-sw.mjs';

const root = new URL('../', import.meta.url);

test('sw.js có đủ mọi file js của app', () => {
  const js = readdirSync(new URL('js/', root), { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => 'js/' + f);
  for (const f of js) assert.ok(files().includes(f), 'Thiếu ' + f);
});

test('phiên bản trong sw.js khớp với code (nếu lỗi: chạy npm run stamp)', () => {
  assert.equal(readFileSync(new URL('sw.js', root), 'utf8'), stamped());
});
