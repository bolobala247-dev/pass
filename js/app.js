import { Session, VaultGoneError } from './session.js';
import * as store from './store.js';
import * as biometric from './biometric.js';
import * as drive from './drive.js';
import { GOOGLE_CLIENT_ID } from './config.js';
import { generate, normalizePolicy, DEFAULT_POLICY } from './generator.js';
import * as M from './model.js';
import { t, getLang, setLang, LANGS } from './i18n.js';
import { GUIDE } from './guide.js';
import { h, toast, button, field, textInput, passwordInput, showToggle, secret, hiddenSecret, copy, ask, policyEditor } from './ui.js';

const root = document.getElementById('app');
const MIN_MASTER = 12;
let session = null;
let route = { name: 'list' };
let form = null; // {id, values, dirty} khi đang mở màn hình thêm/sửa
let query = '';
let lastActive = Date.now();
let syncOnOpen = false; // vừa đăng nhập Google để đồng bộ, chờ mở khóa
let syncNote = ''; // cảnh báo của lần đồng bộ gần nhất
let google = null; // {token, until}: chỉ giữ trong bộ nhớ, không ghi xuống máy

// ---------- Điều hướng ----------
const screens = { list: listScreen, detail: detailScreen, form: formScreen, rotate: rotateScreen, settings: settingsScreen, guide: guideScreen };

// Đã mở khóa: danh sách và nội dung là hai khung. Màn hình rộng hiện cả hai, điện thoại hiện một (xem style.css).
const side = h('section', { class: 'side' });
const pane = h('section', { class: 'pane' });
function show(...children) {
  if (!session) { root.className = 'gate'; side.replaceChildren(); pane.replaceChildren(); }
  (session ? pane : root).replaceChildren(...children.flat(Infinity).filter(Boolean));
  pane.scrollTop = 0;
  window.scrollTo(0, 0);
}
function render() {
  if (!session) return;
  root.className = 'split at-' + route.name;
  if (side.parentNode !== root) root.replaceChildren(side, pane);
  renderSide();
  screens[route.name](route);
}
function go(name, id, replace = false) {
  if (route.name === name && route.id === id) return; // bấm lại mục đang mở: giữ nguyên nội dung đang gõ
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

const backHeader = (onclick, title, ...actions) => h('header', { class: 'bar' },
  h('button', { type: 'button', class: 'plain back', 'aria-label': t('Back'), onclick }, '‹'), h('h1', {}, title), actions);
const header = (title, ...actions) => backHeader(back, title, ...actions);
const day = (at) => new Date(at).toLocaleDateString(getLang(), { dateStyle: 'medium' });

async function update(change) {
  const s = session;
  if (!s) throw new Error(t('The app is locked'));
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
  if (!form?.dirty || !session) return undefined;
  form.dirty = false;
  const draft = structuredClone({ id: form.id, values: form.values });
  return session.update((v) => { v.draft = draft; }).then(renderSide, (e) => toast(e.message));
}

let updated = false; // đã có bản app mới, tải lại khi không làm mất gì

// Số phiên bản của bản đang chạy, hỏi ngay lúc mở app vì sw.js có thể đổi sau đó.
const version = new Promise((resolve) => {
  const sw = navigator.serviceWorker?.controller;
  if (!sw) return resolve('');
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = (e) => resolve(e.data);
  sw.postMessage('version', [port2]);
});

async function checkUpdate() {
  const reg = await navigator.serviceWorker?.getRegistration();
  if (!reg) throw new Error(t('Updates cannot be checked in this browser. Reload the app.'));
  if (!updated) {
    try { await reg.update(); } catch { throw new Error(t('Could not check for updates. Check your connection and try again.')); }
    const next = reg.installing ?? reg.waiting;
    if (!next && !updated) return toast(t('You have the latest version.'));
    if (next) {
      toast(t('Downloading the new version…'));
      await new Promise((resolve, reject) => {
        const look = () => {
          if (next.state === 'activated') resolve();
          if (next.state === 'redundant') reject(new Error(t('The new version could not be downloaded. Try again.')));
        };
        next.addEventListener('statechange', look);
        look();
      });
    }
    updated = true;
  }
  if (session) lock(); // khóa sẽ lưu nội dung đang gõ rồi tải lại sang bản mới
}

function lock() {
  const saved = keepDraft();
  form = null;
  session = null;
  syncNote = '';
  query = '';
  document.querySelector('dialog')?.close();
  route = { name: 'list' };
  history.replaceState(route, '');
  start();
  if (updated) Promise.resolve(saved).then(() => location.reload());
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
  if (syncOnOpen) { syncOnOpen = false; sync().catch((e) => toast(e.message)); }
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
    btn.textContent = t('Working…');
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
      field(t('New master password'), a, t('At least {n} characters. Four or five unrelated words are easy to remember.', { n: MIN_MASTER })),
      field(t('Repeat'), b), showToggle(a, b)],
    read() {
      if ([...a.value].length < MIN_MASTER) throw new Error(t('The master password needs at least {n} characters.', { n: MIN_MASTER }));
      if (a.value !== b.value) throw new Error(t('The two entries do not match.'));
      return a.value;
    },
  };
}

// Nút đổi ngôn ngữ ở các màn hình trước khi mở khóa.
function langButton() {
  const next = getLang() === 'en' ? 'vi' : 'en';
  return button(LANGS[next], () => { setLang(next); return start(); }, 'plain', { lang: next });
}

// ---------- Hướng dẫn ----------
// Dùng được cả trước khi mở khóa: khi đó nút quay lại đưa về màn hình đầu.
const guideText = (text) => text.split(/\[([^\]]+)\]/).map((part, i) => (i % 2 ? h('strong', {}, t(part)) : part));
function guideScreen() {
  const list = (tag, lines) => lines && h(tag, { class: 'guide' }, lines.map((l) => h('li', {}, guideText(l))));
  const body = [backHeader(session ? back : () => start(), t('How to use Pass')),
    GUIDE[getLang()].map((s, i) => h('details', { class: 'section', open: i === 0 }, h('summary', {}, s.title), list('ol', s.steps), list('ul', s.notes)))];
  show(session ? body : h('div', { class: 'stack center' }, body));
}
const guideButton = () => button(t('How to use Pass'), guideScreen, 'plain');

const noticeLine = (n) => n && h('p', { class: n.error ? 'error' : 'done', role: 'status' }, n.text);

function setupScreen(notice) {
  const master = newMasterFields();
  const ok = h('input', { type: 'checkbox', required: true });
  show(h('div', { class: 'stack center' },
    noticeLine(notice),
    h('h1', {}, t('Create your vault')),
    h('p', {}, t('Remember one master password. Everything else is encrypted and stays on this device.')),
    secureForm([master.fields, h('label', { class: 'check' }, ok, t('I understand that if I forget the master password, my data cannot be recovered.'))],
      t('Create vault'), async () => opened(await Session.create(master.read()))),
    GOOGLE_CLIENT_ID && button(t('Restore from Google Drive'), () => connectGoogle('restore')),
    button(t('I have a backup file'), restoreScreen, 'plain'), guideButton(), langButton()));
}

async function readBackup(input) {
  const file = input.files[0];
  if (!file) throw new Error(t('Choose a backup file.'));
  if (file.size > 20e6) throw new Error(t('This file is too large to be a Pass backup.'));
  try { return JSON.parse(await file.text()); } catch { throw new Error(t('This is not a Pass backup file.')); }
}

function restoreScreen() {
  const file = h('input', { type: 'file', required: true });
  const pw = passwordInput({ required: true });
  show(h('div', { class: 'stack center' },
    h('h1', {}, t('Restore from a backup file')),
    secureForm([field(t('Backup file'), file, t('Named like pass-backup-….json')),
      field(t('Master password'), pw, t('The master password you used when you made this file.')), showToggle(pw)],
    t('Restore'), async () => opened(await Session.restore(pw.value, await readBackup(file)))),
    button(t('Back'), start, 'plain')));
}

function unlockScreen(quick, notice) {
  const pw = passwordInput({ required: true, autocomplete: 'current-password' });
  show(h('div', { class: 'stack center' },
    noticeLine(notice),
    h('h1', {}, t('Unlock Pass')),
    quick && button(t('Unlock with Face ID / fingerprint'), async () => opened(await Session.unlockQuick(quick)), 'primary'),
    secureForm([field(t('Master password'), pw), showToggle(pw)], t('Unlock'), async () => {
      try { opened(await Session.unlock(pw.value)); } catch (e) { pw.select(); throw e; }
    }, quick ? '' : 'primary'),
    button(t('Forgot master password?'), forgotScreen, 'plain'), guideButton(), langButton()));
  if (!quick) pw.focus();
}

function forgotScreen() {
  const word = t('ERASE');
  const typed = textInput({ required: true, autocapitalize: 'characters' });
  show(h('div', { class: 'stack center' },
    h('h1', {}, t('Forgot master password')),
    h('p', {}, t('The master password cannot be recovered. If you have a backup and know its master password, erase the data on this device and restore the backup.')),
    secureForm([field(t('Type {word} to erase all data on this device', { word }), typed)], t('Erase data'), async () => {
      if (typed.value.trim().toUpperCase() !== word) throw new Error(t('Type {word} exactly to continue.', { word }));
      await store.erase();
      await start();
    }),
    button(t('Back'), start, 'plain')));
}

async function start(notice) {
  try {
    const saved = await store.load();
    const quick = saved && await biometric.current(saved.envelope);
    if (session) return;
    if (saved) unlockScreen(quick, notice); else setupScreen(notice);
  } catch (e) {
    show(h('div', { class: 'stack center' }, h('h1', {}, t('Could not open browser storage')),
      h('p', {}, t('Turn off private browsing and reload. Details: {error}', { error: e.message }))));
  }
}

// ---------- Danh sách ----------
function itemRow(item, grouped = false) {
  const name = grouped && item.username ? item.name + ' (' + item.username + ')' : item.name;
  const open = h('button', { type: 'button', class: 'open', 'aria-current': route.id === item.id && 'true', onclick: () => go('detail', item.id) },
      h('span', { class: 'name' }, grouped ? item.username || t('(no username)') : item.name),
      !grouped && item.username && h('span', { class: 'sub muted' }, item.username),
      item.pending && h('span', { class: 'sub soon' }, t('Change in progress')));
  open.dataset.id = item.id;
  // Xem nhanh ngay trên dòng, không cần mở mục.
  const peek = h('div', { class: 'peek', hidden: true });
  const eye = h('button', { type: 'button', class: 'plain', onclick: () => {
    peek.hidden = !peek.hidden;
    peek.replaceChildren(...(peek.hidden ? [] : [secret(item.password)]));
    label();
  } });
  const label = () => {
    eye.textContent = peek.hidden ? t('Show') : t('Hide');
    eye.setAttribute('aria-label', peek.hidden ? t('Show password for {name}', { name }) : t('Hide password for {name}', { name }));
  };
  label();
  return h('li', { class: 'item' }, open,
    item.password && eye,
    item.password && button(t('Copy'), () => copy(item.password, t('Copied password for {name}', { name })), 'plain',
      { 'aria-label': t('Copy password for {name}', { name }) }), peek);
}

function listScreen() {
  show(h('p', { class: 'muted hint' }, t('Select a password to see its details.')));
}

function renderSide() {
  if (!session) return;
  const { vault } = session;
  const scroll = side.scrollTop;
  const focused = side.contains(document.activeElement) && document.activeElement.dataset.id;
  const list = h('ul', { class: 'items' });
  const fill = () => {
    const items = M.listItems(vault, query);
    list.replaceChildren(...(items.length ? M.groupItems(items).map((g) => (g.length === 1 ? itemRow(g[0])
      : h('li', { class: 'group' }, h('h2', {}, g[0].name, h('span', { class: 'muted' }, ' ' + g.length)),
        h('ul', { class: 'items', 'aria-label': g[0].name }, g.map((i) => itemRow(i, true))))))
      : [h('li', { class: 'muted empty' }, vault.items.length ? t('No matches.') : t('No passwords yet.'))]));
  };
  fill();
  const { changes, at } = vault.backup;
  side.replaceChildren(...[
    h('header', { class: 'bar' }, h('h1', {}, t('Passwords')),
      h('button', { type: 'button', class: 'plain', 'aria-label': t('How to use Pass'), title: t('How to use Pass'), onclick: () => go('guide') }, '?'),
      h('button', { type: 'button', class: 'plain', onclick: () => go('settings') }, t('Settings')), button(t('Lock'), lock, 'plain')),
    vault.items.length > 0 && h('div', { class: 'find' }, h('input', { type: 'search', placeholder: t('Search app or username'), 'aria-label': t('Search'), autocomplete: 'off', value: query,
      oninput: (e) => { query = e.target.value; fill(); } })),
    h('button', { type: 'button', class: 'primary', onclick: () => go('form') }, t('Add password')),
    vault.draft && route.name !== 'form' && h('div', { class: 'note' }, h('span', {}, t('You have an unfinished entry.')),
      button(t('Continue'), () => go('form', vault.draft.id), 'plain'),
      button(t('Discard'), async () => { await update((v) => { v.draft = null; }); renderSide(); }, 'plain')),
    (GOOGLE_CLIENT_ID || changes > 0) && h('div', { class: 'note' },
      h('span', {}, !at ? t('Not backed up yet.') : changes > 0 ? t('Not backed up since {date}.', { date: day(at) }) : t('Last backup: {date}', { date: day(at) })),
      GOOGLE_CLIENT_ID ? button(t('Sync'), sync, 'plain') : button(t('Back up'), backup, 'plain')),
    syncNote && h('p', { class: 'warn' }, syncNote),
    list].filter(Boolean));
  side.scrollTop = scroll;
  if (focused) [...list.querySelectorAll('.open')].find((b) => b.dataset.id === focused)?.focus({ preventScroll: true });
}

// Sao lưu xong: cập nhật danh sách mà không vẽ lại form đang gõ dở.
const refreshBackup = () => { renderSide(); if (route.name === 'settings') render(); };

// ---------- Chi tiết ----------
const line = (label, value, ...actions) => h('div', { class: 'line' },
  h('div', { class: 'value' }, h('h2', { class: 'label' }, label), value), actions);

function detailScreen({ id }) {
  const item = M.findItem(session.vault, id);
  if (!item) return go('list', undefined, true);
  const pw = hiddenSecret(item.password, t('password'));
  show(
    header(item.name, h('button', { type: 'button', class: 'plain', onclick: () => go('form', id) }, t('Edit'))),
    item.username && line(t('Username'), h('div', { class: 'text' }, item.username),
      button(t('Copy'), () => copy(item.username), 'plain', { 'aria-label': t('Copy username') })),
    item.password ? line(t('Password'), pw.box, pw.toggle, button(t('Copy'), () => copy(item.password), 'plain', { 'aria-label': t('Copy password') }))
      : line(t('Password'), h('p', { class: 'muted' }, t('No password saved.'))),
    item.notes && line(t('Notes'), h('p', { class: 'text' }, item.notes.split('\n').flatMap((l, i) => (i ? [h('br'), l] : [l])))),
    h('p', { class: 'muted' }, t('Last changed {date}', { date: day(item.changedAt) })),
    h('button', { type: 'button', class: 'primary', onclick: () => go('rotate', id) }, item.pending ? t('Continue changing password') : t('Change password')),
    item.history.length > 0 && h('details', { class: 'section' }, h('summary', {}, t('Old passwords ({n})', { n: item.history.length })),
      item.history.map((o) => {
        const old = hiddenSecret(o.password, t('old password'));
        return h('div', { class: 'old' }, line(o.unused ? t('Unused suggestion, {date}', { date: day(o.until) }) : t('Used until {date}', { date: day(o.until) }),
          old.box, old.toggle, button(t('Copy'), () => copy(o.password), 'plain', { 'aria-label': t('Copy old password') })));
      })),
    button(t('Delete'), async () => {
      if (!await ask(t('Delete {name}?', { name: item.name }), t('The password and its history will be removed from the vault.'), t('Delete'))) return;
      await update((v) => M.deleteItem(v, id));
      toast(t('Deleted {name}', { name: item.name }));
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
    preview.replaceChildren(input.value ? secret(input.value) : h('p', { class: 'error' }, t('Turn on at least one character type, or type your own.')));
    warn.textContent = M.reuseWarnings(session.vault, item.id, input.value).join(' ');
  };
  const suggest = () => { input.value = generate(policy); refresh(); };
  input.addEventListener('input', refresh);
  suggest();
  show(
    header(t('Change password')),
    h('p', { class: 'muted' }, item.name),
    preview, warn, button(t('Suggest another'), suggest), field(t('Or type your own'), input),
    h('details', { class: 'section' }, h('summary', {}, t('Password rules')), policyEditor(policy, suggest)),
    button(t('Use and copy this password'), async () => {
      const password = input.value;
      if (!password) throw new Error(t('There is no new password yet.'));
      const copied = navigator.clipboard?.writeText(password).then(() => true, () => false); // gọi ngay để Safari cho phép
      await update((v) => M.startRotation(v, item.id, password, normalizePolicy(policy)));
      toast(await copied ? t('New password saved and copied') : t('New password saved. Tap Copy.'));
      render();
    }, 'primary'));
}

function pendingScreen(item) {
  const next = hiddenSecret(item.pending.password, t('new password'));
  const step = (action, message) => async () => { await update((v) => action(v, item.id)); toast(message); };
  show(
    header(t('Change password')),
    h('p', {}, t('Now open {name} and change the password there. Both passwords are saved, so you can leave this app.', { name: item.name })),
    item.password && line(t('Old password'), h('div', { class: 'secret' }, '••••••••••'),
      button(t('Copy'), () => copy(item.password, t('Copied old password')), 'plain', { 'aria-label': t('Copy old password') })),
    line(t('New password'), next.box, next.toggle,
      button(t('Copy'), () => copy(item.pending.password, t('Copied new password')), 'plain', { 'aria-label': t('Copy new password') })),
    button(t('I changed it'), async () => { await step(M.finishRotation, t('Password updated for {name}', { name: item.name }))(); back(); }, 'primary'),
    button(t('It was rejected, choose another'), async () => { await step(M.cancelRotation, t('Choose another password'))(); render(); }),
    button(t('Keep the old password'), async () => { await step(M.cancelRotation, t('Old password kept'))(); back(); }, 'plain'));
}

// ---------- Thêm / sửa ----------
const isoDay = (t) => { const d = new Date(t); return new Date(t - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

function formScreen({ id }) {
  const item = id && M.findItem(session.vault, id);
  const draft = session.vault.draft;
  const useDraft = draft && (draft.id ?? null) === (id ?? null);
  const original = {
    name: item?.name ?? '', username: item?.username ?? '', password: item?.password ?? '', notes: item?.notes ?? '', policy: item?.policy ?? DEFAULT_POLICY,
  };
  const values = structuredClone({ ...original, ...(useDraft ? draft.values : {}) });
  values.policy = normalizePolicy(values.policy);
  form = { id: id ?? null, values, dirty: false };
  const current = form;
  const set = (k, v) => { values[k] = v; current.dirty = true; };
  const bind = (k) => ({ value: values[k], oninput: (e) => { set(k, e.target.value); refresh(); } });

  const warn = h('p', { class: 'warn', role: 'status' });
  const refresh = () => {
    warn.textContent = [
      ...(values.username.trim() && M.sameAccount(session.vault, id, values.name, values.username) ? [t('This account is already saved.')] : []),
      ...(values.password === item?.password ? [] : M.reuseWarnings(session.vault, id, values.password)),
    ].join(' ');
  };
  const pw = passwordInput({ class: 'mono', value: values.password, oninput: (e) => { set('password', e.target.value); refresh(); } });
  const toggle = showToggle(pw);
  const suggest = () => {
    const s = generate(values.policy);
    if (!s) return toast(t('Turn on at least one character type.'));
    pw.value = s; pw.type = 'text'; toggle.querySelector('input').checked = true;
    set('password', s); refresh();
  };
  refresh();
  show(
    header(item ? t('Edit') : t('Add password')),
    h('form', { class: 'stack', autocomplete: 'off', noValidate: true, onsubmit: async (e) => {
      e.preventDefault();
      const btn = e.submitter ?? e.target.querySelector('.primary');
      if (btn.disabled) return;
      btn.disabled = true;
      try {
        if (!values.name.trim()) throw new Error(t('Enter an app name.'));
        const changedAt = item && values.password === original.password ? item.changedAt : Date.now();
        await update((v) => {
          M.saveItem(v, id, { ...values, rotationDays: item?.rotationDays ?? 0, changedAt });
          if (useDraft) v.draft = null;
        });
        current.dirty = false;
        toast(t('Saved {name}', { name: values.name.trim() }));
        if (form === current) back();
      } catch (err) { toast(err.message); }
      btn.disabled = false;
    } },
    field(t('App name'), textInput({ ...bind('name'), required: true })),
    field(t('Username'), textInput({ ...bind('username'), autocapitalize: 'none', spellcheck: false })),
    h('div', {}, field(t('Password'), pw), h('div', { class: 'row' }, toggle, button(t('Copy'), () => {
      if (!values.password) throw new Error(t('Enter or suggest a password first.'));
      return copy(values.password);
    }, 'plain', { 'aria-label': t('Copy password') }), button(t('Suggest'), suggest, 'plain', { 'aria-label': t('Suggest password') })), warn),
    h('details', { class: 'section' }, h('summary', {}, t('Password rules')), policyEditor(values.policy, () => { current.dirty = true; })),
    h('div', { class: 'actions' }, h('button', { class: 'primary' }, t('Save')),
    button(t('Cancel'), async () => {
      current.dirty = false;
      if (useDraft) await update((v) => { v.draft = null; });
      back();
    }, 'plain'))));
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
      throw new Error(t('Could not open the share sheet: {error}', { error: e.message }));
    }
  } else {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    h('a', { href: url, download: name + '.json' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  await update((v) => { v.backup = { at: Date.now(), changes: Math.max(0, v.backup.changes - counted) }; });
  toast(t('File exported. Check that it is where you saved it.'));
  refreshBackup();
}

// ---------- Google Drive ----------
const redirectUri = () => new URL('./', location.origin + location.pathname).href;
const deviceLabel = () => navigator.userAgent.match(/iPhone|iPad|Android|Macintosh|Windows/)?.[0].replace('Macintosh', 'Mac') ?? t('Other device');

// Rời app sang trang đăng nhập Google. Việc cần làm được ghi lại để làm tiếp khi quay về.
async function connectGoogle(intent, chooseAccount = false) {
  if (!navigator.onLine) throw new Error(t('You are offline, so you cannot sign in to Google.'));
  await keepDraft(); // sắp rời trang: giữ lại nội dung đang gõ dở
  const state = crypto.randomUUID();
  await store.saveDrive({ ...await store.loadDrive(), pending: { state, intent, at: Date.now() } });
  toast(t('Opening Google sign-in…'));
  location.assign(drive.signInUrl({ clientId: GOOGLE_CLIENT_ID, redirectUri: redirectUri(), state, chooseAccount }));
}

async function upload(envelope, device) {
  const time = new Date().toTimeString().slice(0, 5).replace(':', '');
  await drive.backup(google.token, JSON.stringify(envelope),
    { name: 'pass-backup-' + isoDay(Date.now()) + '-' + time + '.json', vault: envelope.kdf.salt, device, label: deviceLabel() });
}

// Đồng bộ: gộp bản mới nhất của các máy khác vào kho này, rồi đưa bản đã gộp lên Drive.
// Mỗi máy chỉ ghi file của mình nên hai máy bấm cùng lúc cũng không đè nhau.
async function sync() {
  if (!google || Date.now() > google.until) return connectGoogle('sync');
  const s = session;
  toast(t('Syncing…'));
  try {
    const saved = await store.loadDrive();
    const device = saved.device ?? crypto.randomUUID();
    if (!saved.device) await store.saveDrive({ ...saved, device });
    const { theirs, uploaded, foreign } = drive.pickSync(await drive.list(google.token), { vault: s.envelope.kdf.salt, device });
    const texts = await Promise.all(theirs.map((f) => drive.download(google.token, f.id)));
    const received = await s.mergeFrom(texts.map((text) => { try { return JSON.parse(text); } catch { return null; } }));
    // Không có gì mới thì không tải lên, để 3 bản được giữ không bị thay bằng bản giống hệt.
    if (!uploaded || saved.synced !== s.rev) {
      const content = () => JSON.stringify([s.vault.items, s.vault.deleted]);
      const sent = content();
      const counted = s.vault.backup.changes;
      await upload(s.envelope, device);
      await s.update((v) => { v.backup = { at: Date.now(), changes: Math.max(0, v.backup.changes - counted) }; });
      if (content() === sent) await store.saveDrive({ ...await store.loadDrive(), synced: s.rev });
    }
    if (session !== s) return undefined;
    syncNote = foreign ? t('Another device uses a different vault or master password, so it was not synced.') : '';
    toast(received ? t('Synced. Entries updated: {n}', { n: received }) : t('Synced'));
  } catch (e) {
    if (e instanceof drive.ExpiredError) google = null;
    throw e;
  } finally {
    if (session === s) { renderSide(); if (['list', 'detail', 'settings'].includes(route.name)) render(); }
  }
  return undefined;
}

async function finishGoogle(back) {
  const { pending, ...rest } = await store.loadDrive();
  await store.saveDrive(rest); // mỗi lần đăng nhập chỉ dùng một lần
  if (!pending || pending.state !== back.state || Date.now() - pending.at > 15 * 60000) {
    throw new Error(t('This Google sign-in is no longer valid. Tap the button in the app again.'));
  }
  if (back.error) throw new Error(back.error);
  google = { token: back.token, until: back.until };
  if (pending.intent === 'restore') return driveRestoreScreen();
  syncOnOpen = true; // cần khóa của kho để gộp
  return start({ text: t('Signed in to Google. Unlock to sync.') });
}

async function driveRestoreScreen() {
  show(h('div', { class: 'stack center' }, h('h1', {}, t('Looking for backups…'))));
  const files = await drive.list(google.token);
  const other = button(t('Use another Google account'), () => connectGoogle('restore', true), 'plain');
  const cancel = button(t('Back'), start, 'plain');
  if (!files.length) {
    return show(h('div', { class: 'stack center' }, h('h1', {}, t('No backups found')),
      h('p', {}, t('Pass has not uploaded any backups to this Google account. If you put a file in Drive yourself, download it and choose “I have a backup file”.')), other, cancel));
  }
  const pick = h('select', {}, files.map((f) => h('option', { value: f.id },
    new Date(f.createdTime).toLocaleString(getLang(), { dateStyle: 'medium', timeStyle: 'short' }) + ' · ' + (f.appProperties?.label ?? t('Other device')))));
  const pw = passwordInput({ required: true });
  show(h('div', { class: 'stack center' }, h('h1', {}, t('Restore from Google Drive')),
    secureForm([field(t('Backup copy'), pick, t('The newest is first.')),
      field(t('Master password'), pw, t('The master password you used for this backup.')), showToggle(pw)], t('Restore'), async () => {
      const text = await drive.download(google.token, pick.value);
      let envelope;
      try { envelope = JSON.parse(text); } catch { throw new Error(t('This file in Drive is damaged. Choose another one.')); }
      opened(await Session.restore(pw.value, envelope));
    }), other, cancel));
}

async function fillBiometric(box) {
  const s = session;
  const title = h('h2', {}, t('Face ID / fingerprint'));
  const quick = await biometric.current(s.envelope);
  if (quick) {
    return box.replaceChildren(title, h('p', {}, t('On for this device. You still need the master password to restore or change devices.')),
      button(t('Turn off'), async () => {
        await biometric.disable();
        await fillBiometric(box);
        toast(t('Turned off. If a passkey named Pass remains, you can delete it in your device’s password settings.'));
      }));
  }
  if (!await biometric.available()) {
    return box.replaceChildren(title, h('p', { class: 'muted' }, t('Not available on this device or browser.') + ' ' + biometric.deviceHint()));
  }
  const pw = passwordInput({ required: true, autocomplete: 'current-password' });
  box.replaceChildren(title,
    h('p', {}, t('Unlock without typing the master password.')),
    h('p', { class: 'muted' }, t('Anyone who knows your device passcode may also be able to open the vault.')),
    secureForm([field(t('Master password'), pw)], t('Continue'), async () => {
      const enroll = biometric.enroller(await s.rawKey(pw.value), () => session === s);
      const hint = h('p', {}, t('Tap the button and follow your device’s steps to save a passkey.'));
      box.replaceChildren(title, hint, button(t('Scan Face ID / fingerprint'), async () => {
        if (!await enroll()) { hint.textContent = t('Almost done. Tap the button and scan once more.'); return; }
        await fillBiometric(box);
        toast(t('Face ID / fingerprint is on'));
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
  const build = h('p', { class: 'mono' });
  version.then((v) => { build.textContent = v || '–'; });
  const bio = h('section', { class: 'section stack' });
  fillBiometric(bio).catch((e) => toast(e.message));
  navigator.storage?.persisted?.().then((ok) => {
    persisted.textContent = ok ? t('The browser will not clear this app’s data on its own.')
      : t('The browser may clear data when storage is full. Add the app to your home screen and back up often.');
  });
  show(
    header(t('Settings')),
    h('section', { class: 'section' }, field(t('Language'), h('select', { onchange: (e) => { setLang(e.target.value); render(); } },
      Object.entries(LANGS).map(([code, name]) => h('option', { value: code, selected: code === getLang(), lang: code }, name))))),
    h('section', { class: 'section stack' }, h('h2', {}, t('Backup')),
      h('p', {}, t('Backups are encrypted. Keep them somewhere other than this device.')),
      h('p', { class: 'muted' }, vault.backup.at ? t('Last backup: {date}', { date: day(vault.backup.at) }) : t('Not backed up yet.')), persisted,
      GOOGLE_CLIENT_ID && [button(t('Sync with Google Drive'), sync, 'primary'),
        button(t('Use another Google account'), () => connectGoogle('sync', true), 'plain')],
      button(t('Export backup file'), backup, GOOGLE_CLIENT_ID ? '' : 'primary')),
    h('details', { class: 'section' }, h('summary', {}, t('Import backup file')),
      secureForm([h('p', {}, t('The file is merged into this vault. The latest edit wins, and other passwords go to history.')),
        field(t('Backup file'), file), field(t('Master password for the file'), filePw)], t('Import and merge'), async () => {
        const n = await session.importBackup(filePw.value, await readBackup(file));
        toast(t('Items merged: {n}', { n }));
        render();
      })),
    bio,
    h('section', { class: 'section' }, field(t('Lock when idle'), h('select', { onchange: async (e) => {
      const min = Number(e.target.value);
      try { await update((v) => { v.settings.autoLockMin = min; }); toast(t('Saved')); } catch (err) { toast(err.message); }
    } }, M.LOCK_OPTIONS.map((m) => h('option', { value: m, selected: m === vault.settings.autoLockMin }, t('{n} min', { n: m })))))),
    h('details', { class: 'section' }, h('summary', {}, t('Change master password')),
      secureForm([field(t('Current master password'), current), master.fields,
        h('p', { class: 'muted' }, t('Old backups still open with the old master password. Afterwards, back up again and turn Face ID / fingerprint back on if you use it.'))], t('Change master password'), async () => {
        await session.changeMaster(current.value, master.read());
        toast(t('Master password changed'));
        render();
      })),
    h('section', { class: 'section stack' }, h('h2', {}, t('App version')), build,
      h('p', { class: 'muted' }, t('Pass updates itself when you open it. After an update you unlock again, and your data stays.')),
      button(t('Check for updates'), checkUpdate)));
}

// ---------- Khởi động ----------
setLang(getLang());
if (window.top !== window.self) {
  show(h('p', {}, t('For safety, Pass does not run inside another page.')));
} else {
  const back = drive.readReturn(location.hash);
  history.replaceState(route, '', location.pathname); // xóa ngay mã truy cập khỏi thanh địa chỉ
  if (back) finishGoogle(back).catch((e) => start({ error: true, text: e.message }));
  else start();
  if ('serviceWorker' in navigator) {
    if (navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => {
      updated = true;
      // Đang mở kho, đang gõ hoặc đang làm việc với Google thì chờ tới lần khóa hoặc mở app sau.
      const typing = [...root.querySelectorAll('input')].some((i) => i.value && i.type !== 'checkbox');
      if (!session && !back && !typing && !root.querySelector('button:disabled')) location.reload();
    });
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}
