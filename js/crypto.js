// Mã hóa kho: Argon2id biến mật khẩu chính thành khóa, AES-256-GCM mã hóa dữ liệu.
import { t } from './i18n.js';
const FORMAT = 'pass-vault';
const VERSION = 1;
const DEFAULT_KDF = { name: 'argon2id', memoryKiB: 65536, iterations: 3, parallelism: 1 };

export class WrongPasswordError extends Error {}
export class BadFileError extends Error {}

const enc = new TextEncoder();
const dec = new TextDecoder();

function toB64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function fromB64(text) {
  if (typeof text !== 'string') throw new BadFileError(t('Data is missing'));
  try {
    return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  } catch {
    throw new BadFileError(t('The data cannot be read'));
  }
}

export function newKdf() {
  return { ...DEFAULT_KDF, salt: toB64(crypto.getRandomValues(new Uint8Array(16))) };
}

const between = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;

// File nhập vào là dữ liệu lạ: chặn tham số quá yếu hoặc nặng đến mức treo máy.
function checkEnvelope(env) {
  if (!env || env.format !== FORMAT) throw new BadFileError(t('This is not a Pass backup file.'));
  if (env.version !== VERSION) throw new BadFileError(t('This file was made by another version of Pass. Update the app.'));
  const k = env.kdf;
  if (!k || k.name !== 'argon2id' || !between(k.memoryKiB, 19456, 262144) || !between(k.iterations, 2, 10) ||
      !between(k.parallelism, 1, 4) || fromB64(k.salt).length !== 16 || fromB64(env.iv).length !== 12) {
    throw new BadFileError(t('The backup file is damaged'));
  }
  fromB64(env.data);
}

// Gắn phần đầu file vào dữ liệu mã hóa để sửa phần đầu cũng bị phát hiện.
const aad = (kdf) => enc.encode(JSON.stringify(
  [FORMAT, VERSION, kdf.name, kdf.memoryKiB, kdf.iterations, kdf.parallelism, kdf.salt]));

export const importKey = (raw) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);

export function deriveRaw(password, kdf) {
  return globalThis.hashwasm.argon2id({
    // NFKC: cùng một chữ tiếng Việt có thể được các bàn phím mã hóa khác nhau.
    password: enc.encode(password.normalize('NFKC')),
    salt: fromB64(kdf.salt),
    memorySize: kdf.memoryKiB,
    iterations: kdf.iterations,
    parallelism: kdf.parallelism,
    hashLength: 32,
    outputType: 'binary',
  });
}

export async function deriveKey(password, kdf) {
  const raw = await deriveRaw(password, kdf);
  const key = await importKey(raw);
  raw.fill(0);
  return key;
}

// Bọc khóa của kho bằng mã bí mật mà máy chỉ đưa ra sau khi quét Face ID/vân tay.
async function wrapperKey(secret) {
  const base = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode('pass-biometric-v1') },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function wrapRaw(secret, raw, kdf) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: aad(kdf) }, await wrapperKey(secret), raw));
  return { iv, data };
}

export async function unwrapRaw(secret, wrapped, kdf) {
  try {
    return new Uint8Array(await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: wrapped.iv, additionalData: aad(kdf) }, await wrapperKey(secret), wrapped.data));
  } catch {
    throw new WrongPasswordError(t('Could not unlock with Face ID / fingerprint. Use the master password.'));
  }
}

export async function seal(key, kdf, vault) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: aad(kdf) }, key, enc.encode(JSON.stringify(vault)));
  return { format: FORMAT, version: VERSION, kdf, iv: toB64(iv), data: toB64(new Uint8Array(data)) };
}

export async function openWithKey(key, env) {
  checkEnvelope(env);
  let plain;
  try {
    plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromB64(env.iv), additionalData: aad(env.kdf) }, key, fromB64(env.data));
  } catch {
    throw new WrongPasswordError(t('Wrong master password, or the data is damaged'));
  }
  return JSON.parse(dec.decode(plain));
}

export async function openWithPassword(password, env) {
  checkEnvelope(env);
  const key = await deriveKey(password, env.kdf);
  return { key, kdf: env.kdf, vault: await openWithKey(key, env) };
}
