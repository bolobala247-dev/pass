// Mở khóa bằng Face ID/vân tay. Dùng passkey có phần mở rộng PRF: sau khi quét đúng,
// máy trả về một mã bí mật cố định, app dùng mã đó để mở bọc khóa của kho.
import { t } from './i18n.js';
import * as store from './store.js';
import { wrapRaw, unwrapRaw } from './crypto.js';

const random = (n) => crypto.getRandomValues(new Uint8Array(n));

// Điều kiện của từng loại máy, để báo đúng việc cần làm.
export function deviceHint() {
  const ua = navigator.userAgent;
  if (/Android/.test(ua)) return t('On Android, use the latest Chrome and save the passkey in Google Password Manager.');
  if (/Windows/.test(ua)) return t('On Windows, set up Windows Hello, then install the latest Windows 11 updates and the latest Chrome or Edge.');
  if (/iPhone|iPad|Macintosh/.test(ua)) return t('iPhone and iPad need iOS 18 or later. Macs need macOS 15 or later. Turn on Face ID or Touch ID.');
  return t('Try the latest version of Chrome.');
}
const unsupported = () => new Error(t('This passkey cannot unlock Pass.') + ' ' + deviceHint());

export async function available() {
  try {
    if (!await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()) return false;
    const caps = await PublicKeyCredential.getClientCapabilities?.();
    return caps?.['extension:prf'] !== false;
  } catch {
    return false;
  }
}

async function scan(call) {
  try {
    return await call();
  } catch (e) {
    if (e.name === 'NotAllowedError' || e.name === 'AbortError') throw new Error(t('The scan failed or was cancelled.'));
    if (e.name === 'NotSupportedError') throw unsupported();
    throw new Error(t('Face ID / fingerprint failed: {error}', { error: e.message }));
  }
}

const secretOf = (cred) => {
  const first = cred.getClientExtensionResults().prf?.results?.first;
  return first ? new Uint8Array(first) : null;
};

async function readSecret({ credentialId, salt }) {
  const cred = await scan(() => navigator.credentials.get({ publicKey: {
    challenge: random(32), userVerification: 'required',
    allowCredentials: [{ type: 'public-key', id: credentialId, transports: ['internal'] }],
    extensions: { prf: { eval: { first: salt } } },
  } }));
  return secretOf(cred);
}

// Nhờ máy xóa passkey không còn dùng, nếu trình duyệt hỗ trợ.
function forget(credentialId) {
  const id = btoa(String.fromCharCode(...credentialId)).replace(/[+]/g, '-').replace(/[/]/g, '_').replace(/=/g, '');
  try {
    PublicKeyCredential.signalUnknownCredential?.({ rpId: location.hostname, credentialId: id })?.catch(() => {});
  } catch { /* không bắt buộc */ }
}

// Trả về hàm chạy theo từng lần bấm: Safari chỉ cho quét ngay sau một lần bấm,
// và một số máy cần quét lần hai mới trả mã bí mật. Kết quả true là đã bật xong.
export function enroller({ raw, kdf }, stillOpen) {
  let made = null;
  return async () => {
    let secret;
    if (made) {
      secret = await readSecret(made);
      if (!secret) {
        forget(made.credentialId);
        made = null; // bấm lại sẽ tạo passkey mới, có thể chọn nơi lưu khác
        throw unsupported();
      }
    } else {
      const salt = random(32);
      const cred = await scan(() => navigator.credentials.create({ publicKey: {
        challenge: random(32), rp: { name: 'Pass' },
        user: { id: random(16), name: 'Pass', displayName: 'Pass' },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', userVerification: 'required' },
        extensions: { prf: { eval: { first: salt } } },
      } }));
      const next = { credentialId: new Uint8Array(cred.rawId), salt };
      secret = secretOf(cred);
      made = next;
      // Samsung Pass và một số bản Windows không báo gì lúc tạo, chỉ trả mã khi quét lần hai.
      if (!secret) return false;
    }
    if (!stillOpen()) throw new Error(t('The app was locked. Start again.'));
    await store.saveQuick({ ...made, kdfSalt: kdf.salt, wrapped: await wrapRaw(secret, raw, kdf) });
    raw.fill(0);
    return true;
  };
}

// Chỉ dùng được khi khớp với khóa hiện tại; đổi mật khẩu chính thì phải bật lại.
export async function current(envelope) {
  const quick = await store.loadQuick();
  return quick && quick.kdfSalt === envelope.kdf.salt ? quick : null;
}

export async function unlockRaw(quick, kdf) {
  const secret = await readSecret(quick);
  if (!secret) throw unsupported();
  return unwrapRaw(secret, quick.wrapped, kdf);
}

export async function disable() {
  const quick = await store.loadQuick();
  await store.eraseQuick();
  if (quick) forget(quick.credentialId);
}
