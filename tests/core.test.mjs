import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as C from '../js/crypto.js';
import * as G from '../js/generator.js';
import * as M from '../js/model.js';

(0, eval)(readFileSync(new URL('../js/vendor/argon2.umd.min.js', import.meta.url), 'utf8'));

const fields = (o = {}) => ({ name: 'App công ty', username: 'luc', password: 'cu-1', notes: '', rotationDays: 90, policy: G.DEFAULT_POLICY, changedAt: 0, ...o });
async function sealed(pw, vault) { const kdf = C.newKdf(); return C.seal(await C.deriveKey(pw, kdf), kdf, vault); }

test('Argon2id khớp với vector chuẩn', async () => {
  const out = await globalThis.hashwasm.argon2id({ password: 'password', salt: 'somesalt', memorySize: 65536, iterations: 2, parallelism: 1, hashLength: 32, outputType: 'hex' });
  assert.equal(out, '09316115d5cf24ed5a15a31a3ba326e5cf32edc24702987c02b6566f61913cf7');
});

test('mã hóa rồi mở lại; bản mã hóa không lộ nội dung', async () => {
  const v = M.emptyVault();
  M.saveItem(v, null, fields({ password: 'BiMat#123' }));
  const env = await sealed('mật khẩu chính'.normalize('NFC'), v);
  assert.ok(!JSON.stringify(env).includes('BiMat'));
  assert.deepEqual((await C.openWithPassword('mật khẩu chính'.normalize('NFD'), env)).vault, v);
});

test('từ chối sai mật khẩu, dữ liệu bị sửa và tham số bất thường', async () => {
  const env = await sealed('dung', M.emptyVault());
  await assert.rejects(C.openWithPassword('sai', env), C.WrongPasswordError);
  const flipped = (env.data[0] === 'A' ? 'B' : 'A') + env.data.slice(1);
  await assert.rejects(C.openWithPassword('dung', { ...env, data: flipped }), C.WrongPasswordError);
  await assert.rejects(C.openWithPassword('dung', { ...env, kdf: { ...env.kdf, memoryKiB: 9e9 } }), C.BadFileError);
  await assert.rejects(C.openWithPassword('dung', { ...env, kdf: { ...env.kdf, memoryKiB: 8 } }), C.BadFileError);
  await assert.rejects(C.openWithPassword('dung', { hello: 1 }), C.BadFileError);
});

test('khóa bọc bằng Face ID/vân tay chỉ mở được với đúng mã và đúng kho', async () => {
  const kdf = C.newKdf(), raw = crypto.getRandomValues(new Uint8Array(32)), secret = crypto.getRandomValues(new Uint8Array(32));
  const w = await C.wrapRaw(secret, raw, kdf);
  assert.deepEqual(await C.unwrapRaw(secret, w, kdf), raw);
  await assert.rejects(C.unwrapRaw(new Uint8Array(32), w, kdf), C.WrongPasswordError);
  await assert.rejects(C.unwrapRaw(secret, w, C.newKdf()), C.WrongPasswordError);
});

test('mật khẩu gợi ý luôn đúng quy định', () => {
  for (let n = 0; n < 500; n++) {
    const s = G.generate({ length: 12, symbolSet: '@#' });
    assert.equal(s.length, 12);
    for (const re of [/[a-z]/, /[A-Z]/, /[0-9]/, /[@#]/]) assert.match(s, re);
    assert.doesNotMatch(s, /[Il1O0o]|[^A-Za-z0-9@#]/);
  }
  assert.match(G.generate({ length: 6, lower: false, upper: false, symbols: false }), /^[0-9]{6}$/);
  assert.equal(G.generate({ lower: false, upper: false, digits: false, symbols: false }), '');
  assert.equal(G.normalizePolicy({ symbolSet: 'a1 é@@-~' }).symbolSet, '@-~');
});

test('đổi mật khẩu: giữ mật khẩu chờ, chuyển cũ vào lịch sử', () => {
  const v = M.emptyVault();
  const id = M.saveItem(v, null, fields(), 1000);
  M.startRotation(v, id, 'moi-1', G.DEFAULT_POLICY, 2000);
  assert.equal(M.findItem(v, id).password, 'cu-1');
  M.startRotation(v, id, 'moi-2', G.DEFAULT_POLICY, 3000);
  M.finishRotation(v, id, 4000);
  const i = M.findItem(v, id);
  assert.equal(i.password, 'moi-2');
  assert.equal(i.pending, null);
  assert.equal(i.changedAt, 4000);
  assert.deepEqual(i.history.map((h) => [h.password, h.unused]), [['cu-1', false], ['moi-1', true]]);
  M.startRotation(v, id, 'moi-3', G.DEFAULT_POLICY, 5000);
  M.cancelRotation(v, id, 6000);
  assert.equal(M.findItem(v, id).password, 'moi-2');
  assert.equal(M.findItem(v, id).history[0].password, 'moi-3');
});

test('sắp xếp theo tên, mục đang đổi dở lên đầu, tìm không dấu', () => {
  const v = M.emptyVault();
  for (const name of ['Đang', 'Bưu điện', 'An']) M.saveItem(v, null, fields({ name }));
  M.startRotation(v, v.items[0].id, 'moi', G.DEFAULT_POLICY);
  assert.deepEqual(M.listItems(v).map((i) => i.name), ['Đang', 'An', 'Bưu điện']);
  assert.deepEqual(M.listItems(v, 'buu dien').map((i) => i.name), ['Bưu điện']);
  assert.equal(M.listItems(v, 'dang').length, 1);
});

test('gom tài khoản cùng app; tìm ưu tiên tên app; nhận ra tài khoản đã lưu', () => {
  const v = M.emptyVault();
  for (const [name, username] of [['Facebook', 'b@x.vn'], ['Gmail', 'facebook@x.vn'], ['facebook ', 'a@x.vn'], ['Zalo', '09']]) M.saveItem(v, null, fields({ name, username }));
  assert.deepEqual(M.groupItems(M.listItems(v)).map((g) => g.length), [2, 1, 1]);
  assert.deepEqual(M.listItems(v, 'face').map((i) => i.username).at(-1), 'facebook@x.vn');
  assert.equal(M.listItems(v, 'facebook a@').length, 1);
  assert.equal(M.sameAccount(v, undefined, 'FACEBOOK', 'A@x.vn'), true);
  assert.equal(M.sameAccount(v, v.items[2].id, 'Facebook', 'a@x.vn'), false);
});

test('cảnh báo trùng', () => {
  const v = M.emptyVault();
  const a = M.saveItem(v, null, fields({ password: 'x' }));
  M.saveItem(v, null, fields({ name: 'Khác', password: 'y' }));
  M.saveItem(v, a, fields({ password: 'z' }));
  assert.match(M.reuseWarnings(v, a, 'x')[0], /Used before/);
  assert.match(M.reuseWarnings(v, a, 'z')[0], /current password/);
  assert.match(M.reuseWarnings(v, a, 'y')[0], /Khác/);
  assert.deepEqual(M.reuseWarnings(v, a, 'w'), []);
});

test('gộp kho: sửa sau thắng, không mất mật khẩu, mục đã xóa không sống lại', () => {
  const base = M.emptyVault();
  const a = M.saveItem(base, null, fields(), 1000);
  const b = M.saveItem(base, null, fields({ name: 'Xóa' }), 1000);
  const x = structuredClone(base), y = structuredClone(base);
  M.saveItem(x, a, fields({ password: 'tu-x' }), 2000);
  M.saveItem(y, a, fields({ password: 'tu-y' }), 3000);
  M.deleteItem(x, b, 2000);
  for (const m of [M.mergeVaults(x, y), M.mergeVaults(y, x)]) {
    assert.equal(m.items.length, 1);
    assert.equal(m.items[0].password, 'tu-y');
    assert.deepEqual(new Set(m.items[0].history.map((h) => h.password)), new Set(['cu-1', 'tu-x']));
  }
});
