const LOWER = 'abcdefghijklmnopqrstuvwxyz';
const UPPER = LOWER.toUpperCase();
const DIGITS = '0123456789';
const LOOKALIKE = /[Il1O0o]/g;

export const MIN_LENGTH = 4;
export const MAX_LENGTH = 64;
export const DEFAULT_POLICY = {
  length: 16, lower: true, upper: true, digits: true, symbols: true, symbolSet: '!@#$%&*-_+=?', avoidLookalike: true,
};

export function normalizePolicy(p) {
  const out = { ...DEFAULT_POLICY };
  for (const k of ['lower', 'upper', 'digits', 'symbols', 'avoidLookalike']) if (typeof p?.[k] === 'boolean') out[k] = p[k];
  if (Number.isFinite(p?.length)) out.length = Math.min(MAX_LENGTH, Math.max(MIN_LENGTH, Math.round(p.length)));
  // Chỉ giữ ký tự đặc biệt ASCII, bỏ chữ, số, khoảng trắng và ký tự lặp.
  if (typeof p?.symbolSet === 'string') out.symbolSet = [...new Set(p.symbolSet.replace(/[^!-/:-@[-`{-~]/g, ''))].join('');
  return out;
}

// Số ngẫu nhiên đều trong [0, n), bỏ phần dư để không lệch.
function randomInt(n) {
  const limit = 256 - (256 % n);
  const b = new Uint8Array(1);
  do crypto.getRandomValues(b); while (b[0] >= limit);
  return b[0] % n;
}
const pick = (chars) => chars[randomInt(chars.length)];

export function generate(policy) {
  const p = normalizePolicy(policy);
  const clean = (s) => (p.avoidLookalike ? s.replace(LOOKALIKE, '') : s);
  const groups = [p.lower && clean(LOWER), p.upper && clean(UPPER), p.digits && clean(DIGITS), p.symbols && p.symbolSet].filter(Boolean);
  if (!groups.length) return '';
  const all = groups.join('');
  const chars = groups.map(pick); // mỗi loại có ít nhất một ký tự
  while (chars.length < p.length) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}
