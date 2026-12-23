import { Session, VaultGoneError } from './session.js';
import * as store from './store.js';
import * as biometric from './biometric.js';
import { generate, normalizePolicy, DEFAULT_POLICY } from './generator.js';
import * as M from './model.js';
import { h, toast, button, field, textInput, passwordInput, showToggle, secret, hiddenSecret, copy, ask, policyEditor } from './ui.js';

const root = document.getElementById('app');
const MIN_MASTER = 12;
let session = null;
let route = { name: 'list' };
let form = null; // {id, values, dirty} khi đang mở màn hình thêm/sửa
let query = '';
let lastActive = Date.now();

// ---------- Điều hướng ----------
const screens = { list: listScreen, detail: detailScreen, form: formScreen, rotate: rotateScreen, settings: settingsScreen };

function show(...children) {
  root.replaceChildren(...children.flat(Infinity).filter(Boolean));
  window.scrollTo(0, 0);
}
function render() { if (session) screens[route.name](route); }
function go(name, id, replace = false) {
  keepDraft();
  form = null;
  route = { name, id };
  history[replace ? 'replaceState' : 'pushState'](route, '');
  render();
}
const back = () => history.back();
window.addEventListener('popstate', (e) => {
  if (!session) return;
  document.querySelector('dialog')?.close();
  keepDraft();
  form = null;
  route = screens[e.state?.name] ? e.state : { name: 'list' };
  render();
});

const header = (title, ...actions) => h('header', { class: 'bar' },
  h('button', { type: 'button', class: 'plain', 'aria-label': 'Quay lại', onclick: back }, '‹ Lại'), h('h1', {}, title), actions);
const day = (t) => new Date(t).toLocaleDateString('vi-VN');

async function update(change) {
  const s = session;
  if (!s) throw new Error('App đã khóa');
  try {
    return await s.update(change);
  } catch (e) {
    if (e instanceof VaultGoneError && session === s) { form = null; lock(); }
    throw e;
  }
}

// ---------- Khóa ----------
// Nội dung đang gõ dở được mã hóa vào kho trước khi khóa hoặc rời màn hình.
function keepDraft() {
  if (!form?.dirty || !session) return;
  form.dirty = false;
  const draft = structuredClone({ id: form.id, values: form.values });
  session.update((v) => { v.draft = draft; }).then(() => { if (route.name === 'list') render(); }, (e) => toast(e.message));
}

function lock() {
  keepDraft();
  form = null;
  session = null;
  query = '';
  document.querySelector('dialog')?.close();
  route = { name: 'list' };
  history.replaceState(route, '');
  start();
}

function checkIdle() {
  if (session && Date.now() - lastActive > session.vault.settings.autoLockMin * 60000) lock();
}
for (const type of ['pointerdown', 'keydown', 'input']) {
  document.addEventListener(type, () => { checkIdle(); lastActive = Date.now(); }, true);
}
setInterval(checkIdle, 5000);
document.addEventListener('visibilitychange', () => (document.hidden ? keepDraft() : checkIdle()));

function opened(s) {
  session = s;
  lastActive = Date.now();
  route = { name: 'list' };
  history.replaceState(route, '');
  navigator.storage?.persist?.().catch(() => {});
  render();
}

// ---------- Trước khi mở khóa ----------
function secureForm(inputs, label, submit, cls = 'primary') {
  const error = h('p', { class: 'error', role: 'alert' });
  const btn = h('button', { class: cls }, label);
  return h('form', { class: 'stack', onsubmit: async (e) => {
    e.preventDefault();
    if (btn.disabled) return;
    error.textContent = '';
    btn.disabled = true;
    btn.textContent = 'Đang xử lý…';
    await new Promise((r) => setTimeout(r, 50)); // cho màn hình kịp vẽ trước khi tính khóa
    try { await submit(); } catch (err) { error.textContent = err.message; }
    btn.disabled = false;
    btn.textContent = label;
  } }, inputs, error, btn);
}

function newMasterFields() {
  const a = passwordInput({ required: true, autocomplete: 'new-password' });
  const b = passwordInput({ required: true, autocomplete: 'new-password' });
  return {
    fields: [
      field('Mật khẩu chính mới', a, 'Ít nhất ' + MIN_MASTER + ' ký tự. Dễ nhớ nhất là ghép 4–5 từ không liên quan nhau.'),
      field('Nhập lại', b), showToggle(a, b)],
    read() {
      if ([...a.value].length < MIN_MASTER) throw new Error('Mật khẩu chính cần ít nhất ' + MIN_MASTER + ' ký tự.');
      if (a.value !== b.value) throw new Error('Hai lần nhập không giống nhau.');
      return a.value;
    },
  };
}

function setupScreen() {
  const master = newMasterFields();
  const ok = h('input', { type: 'checkbox', required: true });
  show(h('div', { class: 'stack center' },
    h('h1', {}, 'Tạo kho mật khẩu'),
    h('p', {}, 'Bạn chỉ cần nhớ một mật khẩu chính. Mọi mật khẩu khác được mã hóa và nằm trên máy này.'),
    secureForm([master.fields, h('label', { class: 'check' }, ok, 'Tôi hiểu: quên mật khẩu chính thì không ai lấy lại được dữ liệu.')],
      'Tạo kho', async () => opened(await Session.create(master.read()))),
    button('Tôi có file sao lưu từ máy cũ', restoreScreen, 'plain')));
}

async function readBackup(input) {
  const file = input.files[0];
  if (!file) throw new Error('Hãy chọn file sao lưu.');
  if (file.size > 20e6) throw new Error('File quá lớn, không phải file sao lưu của Pass.');
  try { return JSON.parse(await file.text()); } catch { throw new Error('Đây không phải file sao lưu của Pass.'); }
}

function restoreScreen() {
  const file = h('input', { type: 'file', required: true });
  const pw = passwordInput({ required: true });
  show(h('div', { class: 'stack center' },
    h('h1', {}, 'Khôi phục từ file sao lưu'),
    secureForm([field('File sao lưu', file, 'File có tên dạng pass-backup-….json'),
      field('Mật khẩu chính', pw, 'Mật khẩu chính bạn dùng lúc tạo file này.'), showToggle(pw)],
    'Khôi phục', async () => opened(await Session.restore(pw.value, await readBackup(file)))),
    button('Quay lại', start, 'plain')));
}

function unlockScreen(quick) {
  const pw = passwordInput({ required: true, autocomplete: 'current-password' });
  show(h('div', { class: 'stack center' },
    h('h1', {}, 'Mở khóa Pass'),
    quick && button('Mở khóa bằng Face ID / vân tay', async () => opened(await Session.unlockQuick(quick)), 'primary'),
    secureForm([field('Mật khẩu chính', pw), showToggle(pw)], 'Mở khóa', async () => {
      try { opened(await Session.unlock(pw.value)); } catch (e) { pw.select(); throw e; }
    }, quick ? '' : 'primary'),
    button('Quên mật khẩu chính?', forgotScreen, 'plain')));
  if (!quick) pw.focus();
}

function forgotScreen() {
  const word = textInput({ required: true, autocapitalize: 'characters' });
  show(h('div', { class: 'stack center' },
    h('h1', {}, 'Quên mật khẩu chính'),
    h('p', {}, 'Không có cách nào lấy lại mật khẩu chính. Nếu bạn có file sao lưu và nhớ mật khẩu chính của file đó, hãy xóa dữ liệu trên máy này rồi khôi phục từ file.'),
    secureForm([field('Gõ XOA để xóa toàn bộ dữ liệu trên máy này', word)], 'Xóa dữ liệu', async () => {
      if (word.value.trim().toUpperCase() !== 'XOA') throw new Error('Bạn chưa gõ đúng chữ XOA.');
      await store.erase();
      await start();
    }),
    button('Quay lại', start, 'plain')));
}

async function start() {
  try {
    const saved = await store.load();
    const quick = saved && await biometric.current(saved.envelope);
    if (session) return;
    if (saved) unlockScreen(quick); else setupScreen();
  } catch (e) {
    show(h('div', { class: 'stack center' }, h('h1', {}, 'Không mở được bộ nhớ của trình duyệt'),
      h('p', {}, 'Hãy tắt chế độ duyệt ẩn danh rồi tải lại. Chi tiết: ' + e.message)));
  }
}

// ---------- Danh sách ----------
function dueText(item) {
  const d = M.dueInfo(item);
  if (item.pending) return ['Đang đổi dở', 'soon'];
  if (d.state === 'overdue') return [d.days === 0 ? 'Đến hạn đổi hôm nay' : 'Quá hạn đổi ' + -d.days + ' ngày', 'overdue'];
  if (d.state === 'soon') return ['Còn ' + d.days + ' ngày phải đổi', 'soon'];
  return ['', ''];
}

function itemRow(item) {
  const due = M.dueInfo(item);
  const [text, cls] = dueText(item);
  const bar = h('i', { class: due.state });
  bar.style.width = due.used * 100 + '%';
  return h('li', { class: 'card item' },
    h('button', { type: 'button', class: 'open', onclick: () => go('detail', item.id) },
      h('span', { class: 'name' }, item.name),
      item.username && h('span', { class: 'sub muted' }, item.username),
      text && h('span', { class: 'sub ' + cls }, text)),
    item.password && button('Sao chép', () => copy(item.password, 'Đã sao chép mật khẩu ' + item.name), 'copy', { 'aria-label': 'Sao chép mật khẩu ' + item.name }),
    item.rotationDays > 0 && h('div', { class: 'cycle', 'aria-hidden': 'true' }, bar));
}

function listScreen() {
  const { vault } = session;
  const list = h('ul', { class: 'items' });
  const fill = () => {
    const items = M.listItems(vault, query);
    list.replaceChildren(...(items.length ? items.map(itemRow)
      : [h('li', { class: 'muted' }, vault.items.length ? 'Không tìm thấy app nào khớp.' : 'Chưa có app nào. Thêm app đầu tiên bạn hay phải đổi mật khẩu.')]));
  };
  fill();
  const { changes, at } = vault.backup;
  show(
    h('header', { class: 'bar' }, h('h1', {}, 'Mật khẩu'), h('button', { type: 'button', class: 'plain', onclick: () => go('settings') }, 'Cài đặt'), button('Khóa', lock, 'plain')),
    vault.draft && h('div', { class: 'card banner' }, h('span', {}, 'Bạn có một mục đang nhập dở.'),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'plain', onclick: () => go('form', vault.draft.id) }, 'Nhập tiếp'),
        button('Bỏ', async () => { await update((v) => { v.draft = null; }); render(); }, 'plain'))),
    changes > 0 && h('div', { class: 'card banner' },
      h('span', {}, at ? 'Có thay đổi chưa sao lưu từ ' + day(at) + '.' : 'Chưa có bản sao lưu nào.'), button('Sao lưu', backup, 'plain')),
    vault.items.length > 0 && h('input', { type: 'search', placeholder: 'Tìm app…', 'aria-label': 'Tìm app', autocomplete: 'off', value: query,
      oninput: (e) => { query = e.target.value; fill(); } }),
    h('button', { type: 'button', class: 'primary', onclick: () => go('form') }, 'Thêm app'),
    list);
}

// ---------- Chi tiết ----------
function detailScreen({ id }) {
  const item = M.findItem(session.vault, id);
  if (!item) return go('list', undefined, true);
  const pw = hiddenSecret(item.password, 'mật khẩu');
  const [text, cls] = dueText(item);
  const due = M.dueInfo(item);
  show(
    header(item.name, h('button', { type: 'button', class: 'plain', onclick: () => go('form', id) }, 'Sửa')),
    item.username && h('section', { class: 'card stack' }, h('h2', {}, 'Tên đăng nhập'), h('div', { class: 'mono' }, item.username),
      button('Sao chép tên đăng nhập', () => copy(item.username))),
    h('section', { class: 'card stack' }, h('h2', {}, 'Mật khẩu hiện tại'),
      item.password ? [pw.box, h('div', { class: 'row' }, pw.toggle, button('Sao chép', () => copy(item.password)))] : h('p', { class: 'muted' }, 'Chưa lưu mật khẩu.'),
      h('p', { class: 'muted' }, 'Đổi gần nhất: ' + day(item.changedAt) + (item.rotationDays ? ' · chu kỳ ' + item.rotationDays + ' ngày' : '')),
      text ? h('p', { class: cls }, text) : due.state === 'ok' && h('p', { class: 'muted' }, 'Còn ' + due.days + ' ngày mới phải đổi.')),
    h('button', { type: 'button', class: 'primary', onclick: () => go('rotate', id) }, item.pending ? 'Tiếp tục đổi mật khẩu' : 'Đổi mật khẩu'),
    item.notes && h('section', { class: 'card stack' }, h('h2', {}, 'Ghi chú'), h('p', { class: 'mono' }, item.notes.split('\n').flatMap((l, i) => (i ? [h('br'), l] : [l])))),
    item.history.length > 0 && h('details', { class: 'card' }, h('summary', {}, 'Mật khẩu cũ (' + item.history.length + ')'),
      h('div', { class: 'stack' }, item.history.map((o) => {
        const old = hiddenSecret(o.password, 'mật khẩu cũ');
        return h('div', { class: 'stack old' }, h('p', { class: 'muted' }, o.unused ? 'Gợi ý chưa dùng, bỏ ngày ' + day(o.until) : 'Dùng đến ' + day(o.until)),
          old.box, h('div', { class: 'row' }, old.toggle, button('Sao chép', () => copy(o.password))));
      }))),
    button('Xóa mục này', async () => {
      if (!await ask('Xóa ' + item.name + '?', 'Mật khẩu hiện tại và toàn bộ lịch sử của mục này sẽ bị xóa khỏi kho.', 'Xóa')) return;
      await update((v) => M.deleteItem(v, id));
      toast('Đã xóa ' + item.name);
      back();
    }, 'plain danger'));
}

// ---------- Đổi mật khẩu ----------
function rotateScreen({ id }) {
  const item = M.findItem(session.vault, id);
  if (!item) return go('list', undefined, true);
  if (item.pending) return pendingScreen(item);
  chooseScreen(item);
}

function chooseScreen(item) {
  const policy = { ...item.policy };
  const input = passwordInput({ type: 'text', class: 'mono' });
  const preview = h('div');
  const warn = h('p', { class: 'warn', role: 'status' });
  const refresh = () => {
    preview.replaceChildren(input.value ? secret(input.value) : h('p', { class: 'error' }, 'Hãy bật ít nhất một loại ký tự hoặc tự nhập.'));
    warn.textContent = M.reuseWarnings(session.vault, item.id, input.value).join(' ');
  };
  const suggest = () => { input.value = generate(policy); refresh(); };
  input.addEventListener('input', refresh);
  suggest();
  show(
    header('Đổi mật khẩu'),
    h('p', { class: 'muted' }, item.name),
    h('section', { class: 'card stack' }, h('h2', {}, 'Mật khẩu gợi ý'), preview, warn, button('Gợi ý mật khẩu khác', suggest),
      field('Hoặc tự nhập', input)),
    h('details', { class: 'card' }, h('summary', {}, 'Quy định mật khẩu của app này'), policyEditor(policy, suggest)),
    button('Dùng mật khẩu này và sao chép', async () => {
      const password = input.value;
      if (!password) throw new Error('Chưa có mật khẩu mới.');
      const copied = navigator.clipboard?.writeText(password).then(() => true, () => false); // gọi ngay để Safari cho phép
      await update((v) => M.startRotation(v, item.id, password, normalizePolicy(policy)));
      toast(await copied ? 'Đã lưu và sao chép mật khẩu mới' : 'Đã lưu mật khẩu mới, hãy bấm Sao chép');
      render();
    }, 'primary'));
}

function pendingScreen(item) {
  const next = hiddenSecret(item.pending.password, 'mật khẩu mới');
  const step = (action, message) => async () => { await update((v) => action(v, item.id)); toast(message); };
  show(
    header('Đổi mật khẩu'),
    h('p', {}, 'Giờ hãy mở ' + item.name + ' và đổi mật khẩu trong đó. Cả hai mật khẩu đã được lưu, bạn có thể rời app này.'),
    item.password && h('section', { class: 'card stack' }, h('h2', {}, 'Mật khẩu cũ'), button('Sao chép mật khẩu cũ', () => copy(item.password, 'Đã sao chép mật khẩu cũ'))),
    h('section', { class: 'card stack' }, h('h2', {}, 'Mật khẩu mới'), next.box,
      h('div', { class: 'row' }, next.toggle, button('Sao chép', () => copy(item.pending.password, 'Đã sao chép mật khẩu mới')))),
    button('Đã đổi xong', async () => { await step(M.finishRotation, 'Đã cập nhật mật khẩu ' + item.name)(); back(); }, 'primary'),
    button('Bị từ chối, chọn mật khẩu khác', async () => { await step(M.cancelRotation, 'Chọn mật khẩu khác')(); render(); }),
    button('Chưa đổi, giữ mật khẩu cũ', async () => { await step(M.cancelRotation, 'Giữ mật khẩu cũ')(); back(); }, 'plain'));
}

// ---------- Thêm / sửa ----------
const isoDay = (t) => { const d = new Date(t); return new Date(t - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const fromIsoDay = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12).getTime(); };

function formScreen({ id }) {
  const item = id && M.findItem(session.vault, id);
  const draft = session.vault.draft;
  const useDraft = draft && (draft.id ?? null) === (id ?? null);
  const original = {
    name: item?.name ?? '', username: item?.username ?? '', password: item?.password ?? '', notes: item?.notes ?? '',
    rotationDays: item?.rotationDays ?? 0, changedOn: isoDay(item?.changedAt ?? Date.now()), policy: item?.policy ?? DEFAULT_POLICY,
  };
  const values = structuredClone({ ...original, ...(useDraft ? draft.values : {}) });
  values.policy = normalizePolicy(values.policy);
  form = { id: id ?? null, values, dirty: false };
  const current = form;
  const set = (k, v) => { values[k] = v; current.dirty = true; };
  const bind = (k) => ({ value: values[k], oninput: (e) => set(k, e.target.value) });

  const warn = h('p', { class: 'warn', role: 'status' });
  const refresh = () => { warn.textContent = values.password === item?.password ? '' : M.reuseWarnings(session.vault, id, values.password).join(' '); };
  const pw = passwordInput({ class: 'mono', value: values.password, oninput: (e) => { set('password', e.target.value); refresh(); } });
  const toggle = showToggle(pw);
  const suggest = () => {
    const s = generate(values.policy);
    if (!s) return toast('Hãy bật ít nhất một loại ký tự.');
    pw.value = s; pw.type = 'text'; toggle.querySelector('input').checked = true;
    set('password', s); refresh();
  };
  refresh();
  show(
    header(item ? 'Sửa mục' : 'Thêm app'),
    h('form', { class: 'stack', autocomplete: 'off', onsubmit: async (e) => {
      e.preventDefault();
      const btn = e.submitter ?? e.target.querySelector('.primary');
      if (btn.disabled) return;
      btn.disabled = true;
      try {
        if (!values.name.trim()) throw new Error('Hãy nhập tên app.');
        const passwordChanged = values.password !== original.password;
        // Vừa sửa mật khẩu mà không đụng tới ngày: coi như đổi hôm nay.
        const changedAt = values.changedOn !== original.changedOn && values.changedOn ? fromIsoDay(values.changedOn)
          : item && !passwordChanged ? item.changedAt : Date.now();
        const days = Math.min(3650, Math.max(0, Math.round(Number(values.rotationDays)) || 0));
        await update((v) => {
          M.saveItem(v, id, { ...values, rotationDays: days, changedAt });
          if (useDraft) v.draft = null;
        });
        current.dirty = false;
        toast('Đã lưu ' + values.name.trim());
        if (form === current) back();
      } catch (err) { toast(err.message); }
      btn.disabled = false;
    } },
    field('Tên app', textInput({ ...bind('name'), required: true, placeholder: 'Ví dụ: Facebook' })),
    field('Tên đăng nhập', textInput({ ...bind('username'), autocapitalize: 'none', spellcheck: false, placeholder: 'Email, số điện thoại…' })),
    h('div', { class: 'card stack' }, field('Mật khẩu', pw), toggle, warn, button('Gợi ý mật khẩu', suggest),
      h('details', {}, h('summary', {}, 'Quy định mật khẩu của app này'), policyEditor(values.policy, () => { current.dirty = true; }))),
    field('Phải đổi sau bao nhiêu ngày', h('input', { type: 'number', inputMode: 'numeric', min: 0, max: 3650, ...bind('rotationDays') }), 'Để 0 nếu app không bắt đổi.'),
    field('Ngày đổi gần nhất', h('input', { type: 'date', max: isoDay(Date.now()), ...bind('changedOn') })),
    field('Ghi chú', h('textarea', { ...bind('notes'), autocomplete: 'off' })),
    h('button', { class: 'primary' }, 'Lưu'),
    button('Hủy', async () => {
      current.dirty = false;
      if (useDraft) await update((v) => { v.draft = null; });
      back();
    }, 'plain')));
}

// ---------- Sao lưu và cài đặt ----------
async function backup() {
  const s = session;
  const name = 'pass-backup-' + isoDay(Date.now());
  const text = JSON.stringify(s.envelope);
  const counted = s.vault.backup.changes;
  // Điện thoại: mở bảng chia sẻ để lưu vào Tệp/Drive. Máy tính: tải xuống.
  const file = [['.json', 'application/json'], ['.txt', 'text/plain']]
    .map(([ext, type]) => new File([text], name + ext, { type })).find((f) => navigator.canShare?.({ files: [f] }));
  if (file && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ files: [file] }); } catch (e) {
      if (e.name === 'AbortError') return;
      throw new Error('Không mở được bảng chia sẻ: ' + e.message);
    }
  } else {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    h('a', { href: url, download: name + '.json' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  await update((v) => { v.backup = { at: Date.now(), changes: Math.max(0, v.backup.changes - counted) }; });
  toast('Đã xuất file. Hãy kiểm tra file nằm ở nơi bạn chọn.');
  render();
}

async function fillBiometric(box) {
  const s = session;
  const title = h('h2', {}, 'Face ID / vân tay');
  const quick = await biometric.current(s.envelope);
  if (quick) {
    return box.replaceChildren(title, h('p', {}, 'Đang bật trên máy này. Bạn vẫn cần nhớ mật khẩu chính để khôi phục và đổi máy.'),
      button('Tắt', async () => {
        await biometric.disable();
        await fillBiometric(box);
        toast('Đã tắt. Nếu máy còn passkey tên Pass, bạn có thể xóa trong phần quản lý mật khẩu của máy.');
      }));
  }
  if (!await biometric.available()) {
    return box.replaceChildren(title, h('p', { class: 'muted' }, 'Chưa dùng được trên máy hoặc trình duyệt này. iPhone cần iOS 18 trở lên và đã bật Face ID hoặc Touch ID.'));
  }
  const pw = passwordInput({ required: true, autocomplete: 'current-password' });
  box.replaceChildren(title,
    h('p', {}, 'Mở kho bằng cách quét mặt hoặc vân tay thay vì gõ mật khẩu chính.'),
    h('p', { class: 'muted' }, 'Lưu ý: ai biết mật mã mở máy cũng có thể mở được kho.'),
    secureForm([field('Mật khẩu chính', pw)], 'Tiếp tục', async () => {
      const enroll = biometric.enroller(await s.rawKey(pw.value), () => session === s);
      const hint = h('p', {}, 'Bấm nút dưới rồi làm theo hướng dẫn của máy để lưu passkey.');
      box.replaceChildren(title, hint, button('Quét Face ID / vân tay', async () => {
        if (!await enroll()) { hint.textContent = 'Gần xong. Bấm nút và quét thêm một lần nữa.'; return; }
        await fillBiometric(box);
        toast('Đã bật Face ID / vân tay');
      }, 'primary'));
    }));
}

function settingsScreen() {
  const { vault } = session;
  const file = h('input', { type: 'file', required: true });
  const filePw = passwordInput({ required: true });
  const current = passwordInput({ required: true, autocomplete: 'current-password' });
  const master = newMasterFields();
  const persisted = h('p', { class: 'muted' });
  const bio = h('section', { class: 'card stack' });
  fillBiometric(bio).catch((e) => toast(e.message));
  navigator.storage?.persisted?.().then((ok) => {
    persisted.textContent = ok ? 'Trình duyệt đã cam kết không tự xóa dữ liệu của app.'
      : 'Trình duyệt có thể tự xóa dữ liệu khi máy đầy. Hãy cài app lên màn hình chính và sao lưu thường xuyên.';
  });
  show(
    header('Cài đặt'),
    h('section', { class: 'card stack' }, h('h2', {}, 'Sao lưu'),
      h('p', {}, 'File sao lưu đã được mã hóa. Cất nó ngoài máy này, ví dụ iCloud Drive hoặc Google Drive.'),
      h('p', { class: 'muted' }, vault.backup.at ? 'Lần gần nhất: ' + day(vault.backup.at) : 'Chưa sao lưu lần nào.'), persisted,
      button('Xuất file sao lưu', backup, 'primary')),
    h('details', { class: 'card' }, h('summary', {}, 'Nhập file sao lưu'),
      secureForm([h('p', {}, 'Dữ liệu trong file được gộp vào kho này. Mục nào sửa sau thì được giữ, mật khẩu còn lại vào lịch sử.'),
        field('File sao lưu', file), field('Mật khẩu chính của file', filePw)], 'Nhập và gộp', async () => {
        const n = await session.importBackup(filePw.value, await readBackup(file));
        toast('Đã gộp ' + n + ' mục');
        render();
      })),
    bio,
    h('section', { class: 'card' }, field('Tự khóa khi không dùng', h('select', { onchange: async (e) => {
      const min = Number(e.target.value);
      try { await update((v) => { v.settings.autoLockMin = min; }); toast('Đã lưu'); } catch (err) { toast(err.message); }
    } }, M.LOCK_OPTIONS.map((m) => h('option', { value: m, selected: m === vault.settings.autoLockMin }, m + ' phút'))))),
    h('details', { class: 'card' }, h('summary', {}, 'Đổi mật khẩu chính'),
      secureForm([field('Mật khẩu chính hiện tại', current), master.fields,
        h('p', { class: 'muted' }, 'File sao lưu cũ vẫn mở bằng mật khẩu chính cũ. Đổi xong hãy sao lưu lại và bật lại Face ID / vân tay nếu đang dùng.')], 'Đổi mật khẩu chính', async () => {
        await session.changeMaster(current.value, master.read());
        toast('Đã đổi mật khẩu chính');
        render();
      })));
}

// ---------- Khởi động ----------
if (window.top !== window.self) {
  show(h('p', {}, 'Vì lý do an toàn, Pass không chạy bên trong trang khác.'));
} else {
  history.replaceState(route, '');
  start();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
