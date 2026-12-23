// Quy tắc dữ liệu của kho. Không đụng tới màn hình hay ổ đĩa để dễ test.
import { DEFAULT_POLICY, normalizePolicy } from './generator.js';

const DAY = 86400000;
export const SOON_DAYS = 14;
export const LOCK_OPTIONS = [1, 5, 15, 30];

export const emptyVault = () => ({
  version: 1, items: [], deleted: {}, settings: { autoLockMin: 5 }, draft: null, backup: { at: null, changes: 0 },
});

const str = (v) => (typeof v === 'string' ? v : '');
const num = (v, fallback) => (Number.isFinite(v) ? v : fallback);

function normalizeItem(i) {
  if (!i || typeof i.id !== 'string' || !i.id) throw new Error('Dữ liệu trong kho không hợp lệ');
  const createdAt = num(i.createdAt, 0);
  return {
    id: i.id, name: str(i.name) || '(không tên)', username: str(i.username), password: str(i.password), notes: str(i.notes),
    rotationDays: Math.max(0, num(i.rotationDays, 0)), policy: normalizePolicy(i.policy),
    createdAt, changedAt: num(i.changedAt, createdAt), updatedAt: num(i.updatedAt, createdAt),
    pending: i.pending?.password ? { password: str(i.pending.password), createdAt: num(i.pending.createdAt, 0) } : null,
    history: (Array.isArray(i.history) ? i.history : []).filter((h) => str(h?.password))
      .map((h) => ({ password: h.password, until: num(h.until, 0), unused: h.unused === true })),
  };
}

export function normalizeVault(v) {
  if (!v || v.version !== 1 || !Array.isArray(v.items)) throw new Error('Dữ liệu trong kho không hợp lệ');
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
  if (!item) throw new Error('Mục này không còn trong kho');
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
  if (!item.pending) throw new Error('Không có mật khẩu mới nào đang chờ');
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

export function dueInfo(item, now = Date.now()) {
  if (!item.rotationDays) return { state: 'none', days: null, used: 0 };
  const midnight = (t) => { const d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };
  const elapsed = Math.round((midnight(now) - midnight(item.changedAt)) / DAY);
  const days = item.rotationDays - elapsed;
  const soon = Math.min(SOON_DAYS, Math.floor(item.rotationDays / 2));
  return {
    state: days <= 0 ? 'overdue' : days <= soon ? 'soon' : 'ok', days,
    used: Math.min(1, Math.max(0, elapsed / item.rotationDays)),
  };
}

export const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

export function listItems(vault, query = '', now = Date.now()) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const rank = (i) => (i.pending ? 0 : { overdue: 1, soon: 2 }[dueInfo(i, now).state] ?? 3);
  return vault.items
    .filter((i) => { const text = fold(i.name + ' ' + i.username + ' ' + i.notes); return words.every((w) => text.includes(w)); })
    .sort((a, b) => rank(a) - rank(b)
      || (rank(a) < 3 && rank(a) > 0 ? dueInfo(a, now).days - dueInfo(b, now).days : 0)
      || a.name.localeCompare(b.name, 'vi'));
}

export function reuseWarnings(vault, id, password) {
  if (!password) return [];
  const out = [];
  const own = id && findItem(vault, id);
  if (own?.password === password) out.push('Giống mật khẩu đang dùng của app này.');
  else if (own?.history.some((h) => h.password === password && !h.unused)) out.push('Đã từng dùng cho app này.');
  const others = vault.items.filter((i) => i.id !== id && i.password === password).map((i) => i.name);
  if (others.length) out.push('Đang dùng ở: ' + others.join(', ') + '.');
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
