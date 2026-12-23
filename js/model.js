// Quy tắc dữ liệu của kho. Không đụng tới màn hình hay ổ đĩa để dễ test.
import { t } from './i18n.js';
import { DEFAULT_POLICY, normalizePolicy } from './generator.js';

export const LOCK_OPTIONS = [1, 5, 15, 30];

// rotationDays và notes không còn ô nhập trên màn hình, vẫn giữ để không mất dữ liệu trong kho và file sao lưu cũ.
export const emptyVault = () => ({
  version: 1, items: [], deleted: {}, settings: { autoLockMin: 5 }, draft: null, backup: { at: null, changes: 0 },
});

const str = (v) => (typeof v === 'string' ? v : '');
const num = (v, fallback) => (Number.isFinite(v) ? v : fallback);

function normalizeItem(i) {
  if (!i || typeof i.id !== 'string' || !i.id) throw new Error(t('The vault data is not valid'));
  const createdAt = num(i.createdAt, 0);
  return {
    id: i.id, name: str(i.name) || t('(no name)'), username: str(i.username), password: str(i.password), notes: str(i.notes),
    rotationDays: Math.max(0, num(i.rotationDays, 0)), policy: normalizePolicy(i.policy),
    createdAt, changedAt: num(i.changedAt, createdAt), updatedAt: num(i.updatedAt, createdAt),
    pending: i.pending?.password ? { password: str(i.pending.password), createdAt: num(i.pending.createdAt, 0) } : null,
    history: (Array.isArray(i.history) ? i.history : []).filter((h) => str(h?.password))
      .map((h) => ({ password: h.password, until: num(h.until, 0), unused: h.unused === true })),
  };
}

export function normalizeVault(v) {
  if (!v || v.version !== 1 || !Array.isArray(v.items)) throw new Error(t('The vault data is not valid'));
  const deleted = {};
  for (const [id, at] of Object.entries(v.deleted ?? {})) if (Number.isFinite(at)) deleted[id] = at;
  return {
    version: 1, items: v.items.map(normalizeItem), deleted,
    settings: { autoLockMin: LOCK_OPTIONS.includes(v.settings?.autoLockMin) ? v.settings.autoLockMin : 5 },
    draft: v.draft && typeof v.draft === 'object' ? v.draft : null,
    backup: { at: num(v.backup?.at, null), changes: num(v.backup?.changes, 0) },
  };
}

const archive = (item, password, until, unused = false) => {
  if (password) item.history.unshift({ password, until, unused });
};
const touch = (vault, item, now) => {
  item.updatedAt = Math.max(now, item.updatedAt + 1);
  vault.backup.changes++;
};
export const findItem = (vault, id) => vault.items.find((i) => i.id === id);
function need(vault, id) {
  const item = findItem(vault, id);
  if (!item) throw new Error(t('This entry is no longer in the vault'));
  return item;
}

export function saveItem(vault, id, fields, now = Date.now()) {
  let item = id && findItem(vault, id);
  if (!item) {
    item = normalizeItem({ id: crypto.randomUUID(), createdAt: now, updatedAt: now - 1, password: fields.password });
    vault.items.push(item);
  } else if (item.password !== fields.password) {
    archive(item, item.password, now);
    item.password = fields.password;
  }
  item.name = fields.name.trim();
  item.username = fields.username.trim();
  item.notes = fields.notes;
  item.rotationDays = fields.rotationDays;
  item.policy = normalizePolicy(fields.policy ?? DEFAULT_POLICY);
  item.changedAt = fields.changedAt;
  touch(vault, item, now);
  return item.id;
}

// Bước 1: ghi mật khẩu mới vào kho TRƯỚC khi người dùng dán nó sang app khác,
// để app có bị khóa hay tắt giữa chừng thì cũng không mất.
export function startRotation(vault, id, password, policy, now = Date.now()) {
  const item = need(vault, id);
  if (item.pending && item.pending.password !== password) archive(item, item.pending.password, now, true);
  item.pending = { password, createdAt: now };
  item.policy = normalizePolicy(policy);
  touch(vault, item, now);
}

export function finishRotation(vault, id, now = Date.now()) {
  const item = need(vault, id);
  if (!item.pending) throw new Error(t('There is no new password waiting'));
  if (item.pending.password !== item.password) archive(item, item.password, now);
  item.password = item.pending.password;
  item.pending = null;
  item.changedAt = now;
  touch(vault, item, now);
}

export function cancelRotation(vault, id, now = Date.now()) {
  const item = need(vault, id);
  if (item.pending) archive(item, item.pending.password, now, true);
  item.pending = null;
  touch(vault, item, now);
}

export function deleteItem(vault, id, now = Date.now()) {
  const item = need(vault, id);
  vault.items = vault.items.filter((i) => i.id !== id);
  vault.deleted[id] = Math.max(now, item.updatedAt + 1);
  vault.backup.changes++;
}

export const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

const has = (text, words) => { const f = fold(text); return words.every((w) => f.includes(w)); };

// Khớp tên app xếp trước khớp tên đăng nhập; mục đang đổi dở lên đầu; còn lại theo tên.
export function listItems(vault, query = '') {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return vault.items
    .filter((i) => has(i.name + ' ' + i.username + ' ' + i.notes, words))
    .sort((a, b) => has(b.name, words) - has(a.name, words) || Boolean(b.pending) - Boolean(a.pending)
      || a.name.localeCompare(b.name, 'vi') || a.username.localeCompare(b.username, 'vi'));
}

// Gom các tài khoản cùng tên app, không phân biệt hoa thường và dấu.
const appKey = (name) => fold(name).trim().replace(/\s+/g, ' ');
export function groupItems(items) {
  const groups = new Map();
  for (const i of items) {
    const key = appKey(i.name);
    if (groups.has(key)) groups.get(key).push(i); else groups.set(key, [i]);
  }
  return [...groups.values()];
}

export const sameAccount = (vault, id, name, username) => vault.items.some((i) => i.id !== id
  && appKey(i.name) === appKey(name) && i.username.trim().toLowerCase() === username.trim().toLowerCase());

export function reuseWarnings(vault, id, password) {
  if (!password) return [];
  const out = [];
  const own = id && findItem(vault, id);
  if (own?.password === password) out.push(t('Same as the current password for this app.'));
  else if (own?.history.some((h) => h.password === password && !h.unused)) out.push(t('Used before for this app.'));
  const others = vault.items.filter((i) => i.id !== id && i.password === password).map((i) => (i.username ? i.name + ' (' + i.username + ')' : i.name));
  if (others.length) out.push(t('Also used for: {names}.', { names: others.join(', ') }));
  return out;
}

// Gộp hai kho: mục sửa sau thắng, nhưng mọi mật khẩu của bên kia đều được giữ trong lịch sử.
export function mergeVaults(mine, theirs) {
  const out = structuredClone(mine);
  for (const [id, at] of Object.entries(theirs.deleted)) out.deleted[id] = Math.max(at, out.deleted[id] ?? 0);
  const byId = new Map(out.items.map((i) => [i.id, i]));
  for (const other of theirs.items) {
    const own = byId.get(other.id);
    if (!own) { byId.set(other.id, structuredClone(other)); continue; }
    const [win, lose] = other.updatedAt > own.updatedAt ? [structuredClone(other), own] : [own, other];
    const known = new Set([win.password, win.pending?.password, ...win.history.map((h) => h.password)]);
    const extra = [
      { password: lose.password, until: win.updatedAt, unused: false },
      ...(lose.pending ? [{ password: lose.pending.password, until: win.updatedAt, unused: true }] : []),
      ...lose.history,
    ].filter((h) => h.password && !known.has(h.password) && known.add(h.password));
    win.history = [...win.history, ...extra].sort((a, b) => b.until - a.until);
    byId.set(win.id, win);
  }
  out.items = [...byId.values()].filter((i) => !(out.deleted[i.id] >= i.updatedAt));
  return out;
}
