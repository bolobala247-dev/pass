// Sao lưu lên Google Drive. Chỉ gửi bản đã mã hóa, chỉ thấy các file do Pass tạo.
// Không nạp thư viện của Google vào trang: đăng nhập bằng cách chuyển sang trang Google rồi quay lại.
import { t } from './i18n.js';
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const FOLDER = 'Pass backup';
const FOLDER_TYPE = 'application/vnd.google-apps.folder';
const KEEP = 3;

export class ExpiredError extends Error {}

export function signInUrl({ clientId, redirectUri, state, chooseAccount }) {
  const q = new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri, response_type: 'token', scope: SCOPE, state });
  if (chooseAccount) q.set('prompt', 'select_account');
  return 'https://accounts.google.com/o/oauth2/v2/auth?' + q;
}

// Đọc kết quả Google gắn sau dấu # khi quay lại app. Trả null nếu đây là lần mở app bình thường.
export function readReturn(hash) {
  const q = new URLSearchParams(hash.replace(/^#/, ''));
  if (!q.has('access_token') && !q.has('error')) return null;
  const out = { state: q.get('state') ?? '', token: null, until: 0, error: null };
  if (q.has('error')) {
    out.error = q.get('error') === 'access_denied' ? t('You cancelled Google sign-in.') : t('Google returned an error: {error}', { error: q.get('error') });
  } else if (!(q.get('scope') ?? '').split(' ').includes(SCOPE)) {
    out.error = t('Pass was not allowed to save files to Drive. Try again and allow it.');
  } else {
    out.token = q.get('access_token');
    out.until = Date.now() + Math.max(0, Number(q.get('expires_in')) - 60) * 1000;
  }
  return out;
}

async function call(token, url, init = {}) {
  let res;
  try {
    res = await fetch(url, { ...init, headers: { ...init.headers, Authorization: 'Bearer ' + token }, cache: 'no-store', credentials: 'omit' });
  } catch {
    throw new Error(t('Could not reach Google Drive. Check your connection and try again.'));
  }
  if (res.ok) return res;
  if (res.status === 401) throw new ExpiredError(t('Your Google sign-in expired. Tap again.'));
  const reason = (await res.json().catch(() => null))?.error?.errors?.[0]?.reason;
  if (reason === 'storageQuotaExceeded') throw new Error(t('Google Drive is full.'));
  if (reason === 'accessNotConfigured') throw new Error(t('The Google Drive API is not enabled for this Client ID.'));
  throw new Error(t('Google Drive returned an error: {error}', { error: res.status + (reason ? ' (' + reason + ')' : '') }));
}

async function find(token, q, fields) {
  const query = new URLSearchParams({ q, fields: 'files(' + fields + ')', orderBy: 'createdTime desc', pageSize: '100' });
  return (await (await call(token, API + '?' + query)).json()).files;
}

const json = (body, method) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

async function folderId(token) {
  const [found] = await find(token, "trashed=false and mimeType='" + FOLDER_TYPE + "' and appProperties has { key='pass' and value='folder' }", 'id');
  if (found) return found.id;
  const made = await call(token, API + '?fields=id', json({ name: FOLDER, mimeType: FOLDER_TYPE, appProperties: { pass: 'folder' } }, 'POST'));
  return (await made.json()).id;
}

export const list = (token) =>
  find(token, "trashed=false and appProperties has { key='pass' and value='backup' }", 'id,createdTime,appProperties');

// Chọn file cần gộp khi đồng bộ: bản mới nhất của từng máy khác, cùng một kho. files xếp mới nhất trước.
export function pickSync(files, { vault, device }) {
  const others = files.filter((f) => f.appProperties?.device !== device);
  const newest = new Map();
  for (const f of others) {
    const p = f.appProperties ?? {};
    if (p.vault === vault && !newest.has(p.device)) newest.set(p.device, f);
  }
  return {
    theirs: [...newest.values()],
    uploaded: files.some((f) => f.appProperties?.device === device && f.appProperties?.vault === vault),
    foreign: others.length > 0 && others[0].appProperties?.vault !== vault, // máy khác vừa dùng kho hoặc mật khẩu chính khác
  };
}

export const download = async (token, id) => (await call(token, API + '/' + encodeURIComponent(id) + '?alt=media')).text();

export async function backup(token, text, { name, vault, device, label }) {
  const meta = { name, mimeType: 'application/json', parents: [await folderId(token)], appProperties: { pass: 'backup', vault, device, label } };
  const boundary = 'pass-' + crypto.randomUUID();
  const body = ['--' + boundary, 'Content-Type: application/json; charset=UTF-8', '', JSON.stringify(meta),
    '--' + boundary, 'Content-Type: application/json', '', text, '--' + boundary + '--', ''].join('\r\n');
  const res = await call(token, UPLOAD + '?uploadType=multipart&fields=id',
    { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary }, body });
  const { id } = await res.json();
  // Tải lại để chắc chắn file trên Drive dùng được, rồi mới dọn bản cũ.
  if (await download(token, id) !== text) throw new Error(t('The file in Drive does not match the vault. Back up again.'));
  try {
    // Chỉ dọn bản của đúng máy này và đúng kho này; cho vào thùng rác, không xóa hẳn.
    const old = (await list(token)).filter((f) => f.id !== id && f.appProperties?.device === device && f.appProperties?.vault === vault);
    for (const f of old.slice(KEEP - 1)) await call(token, API + '/' + encodeURIComponent(f.id), json({ trashed: true }, 'PATCH'));
  } catch { /* đã sao lưu xong; lần sau dọn tiếp */ }
}
