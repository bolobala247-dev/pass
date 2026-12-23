import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { t, setLang, VI, LANGS } from '../js/i18n.js';
import { GUIDE } from '../js/guide.js';

const dir = new URL('../js/', import.meta.url);
const code = readdirSync(dir).filter((f) => f.endsWith('.js') && f !== 'i18n.js').map((f) => readFileSync(new URL(f, dir), 'utf8')).join('\n');

test('mọi câu trong giao diện đều có bản tiếng Việt, không có bản dịch thừa', () => {
  const used = new Set([...code.matchAll(/\bt\('([^']+)'/g)].map((m) => m[1]));
  assert.ok(used.size > 100);
  assert.deepEqual([...used].filter((k) => !(k in VI)), []);
  assert.deepEqual(Object.keys(VI).filter((k) => !used.has(k)), []);
});

test('bản dịch giữ đủ chỗ điền', () => {
  const holes = (s) => (s.match(/\{\w+\}/g) ?? []).sort();
  for (const [en, vi] of Object.entries(VI)) assert.deepEqual(holes(vi), holes(en), en);
});

test('hướng dẫn hai ngôn ngữ khớp nhau và gọi đúng tên nút', () => {
  assert.deepEqual(Object.keys(GUIDE), Object.keys(LANGS));
  const labels = (lines) => (lines ?? []).map((l) => [...l.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1]));
  const shape = (lang) => GUIDE[lang].map((s) => [labels(s.steps), labels(s.notes)]);
  assert.deepEqual(shape('vi'), shape('en'));
  for (const name of shape('en').flat(Infinity)) assert.ok(name in VI, name);
});

test('mặc định là tiếng Anh, đổi được sang tiếng Việt', () => {
  assert.equal(t('Saved {name}', { name: 'A' }), 'Saved A');
  setLang('vi');
  assert.equal(t('Saved {name}', { name: 'A' }), 'Đã lưu A');
  setLang('en');
});
