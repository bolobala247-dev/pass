import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../js/drive.js';
import { fakeDrive } from './fake-drive.mjs';

const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const info = (o = {}) => ({ name: 'pass-backup-x.json', vault: 'v1', device: 'd1', label: 'iPhone', ...o });
function use(fake) {
  globalThis.fetch = async (url, init) => {
    const r = fake.handle(init.method ?? 'GET', String(url), init.headers, init.body);
    return new Response(r.body, { status: r.status });
  };
  return fake;
}

test('đọc kết quả đăng nhập Google', () => {
  assert.equal(D.readReturn(''), null);
  const ok = D.readReturn('#state=s&access_token=t&expires_in=3600&scope=' + encodeURIComponent(SCOPE));
  assert.equal(ok.token, 't');
  assert.equal(ok.state, 's');
  assert.match(D.readReturn('#state=s&error=access_denied').error, /cancelled/);
  const denied = D.readReturn('#state=s&access_token=t&expires_in=3600&scope=email');
  assert.equal(denied.token, null);
  assert.match(denied.error, /not allowed/);
});

test('giữ 3 bản mới nhất, không đụng bản của máy khác hay kho khác', async () => {
  const f = use(fakeDrive());
  await D.backup('tok', 'may-khac', info({ device: 'd2' }));
  await D.backup('tok', 'kho-khac', info({ vault: 'v2' }));
  for (const n of [1, 2, 3, 4, 5]) await D.backup('tok', 'ban-' + n, info());
  assert.deepEqual(f.live().map((x) => x.content), ['may-khac', 'kho-khac', 'ban-3', 'ban-4', 'ban-5']);
  assert.equal([...f.files.values()].filter((x) => x.appProperties.pass === 'folder').length, 1);
  assert.equal(await D.download('tok', (await D.list('tok'))[0].id), 'ban-5');
});

test('file tải lên bị lỗi thì báo và không dọn bản cũ', async () => {
  const f = use(fakeDrive());
  for (const n of [1, 2, 3]) await D.backup('tok', 'ban-' + n, info());
  f.corrupt = true;
  await assert.rejects(D.backup('tok', 'ban-4', info()), /does not match/);
  assert.equal(f.live().length, 4);
});

test('đồng bộ: lấy bản mới nhất của từng máy khác, chỉ cùng kho', () => {
  const f = (id, device, vault = 'v1') => ({ id, appProperties: { device, vault } });
  const files = [f(9, 'b'), f(8, 'a'), f(7, 'c', 'v2'), f(6, 'b'), f(5, 'd')];
  const r = D.pickSync(files, { vault: 'v1', device: 'a' });
  assert.deepEqual(r.theirs.map((x) => x.id), [9, 5]);
  assert.equal(r.uploaded, true);
  assert.equal(r.foreign, false);
  assert.equal(D.pickSync(files.slice(2), { vault: 'v1', device: 'a' }).foreign, true);
  assert.deepEqual(D.pickSync([], { vault: 'v1', device: 'a' }), { theirs: [], uploaded: false, foreign: false });
});

test('hết hạn đăng nhập được nhận ra', async () => {
  use(fakeDrive());
  await assert.rejects(D.list('cu'), D.ExpiredError);
});
