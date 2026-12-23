// Các mảnh giao diện dùng chung. Luôn chèn dữ liệu bằng text node, không dùng innerHTML.
import { t } from './i18n.js';
import { MIN_LENGTH, MAX_LENGTH } from './generator.js';

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(Infinity).filter((c) => c != null && c !== false));
  return el;
}

let toastTimer;
export function toast(text) {
  const el = document.getElementById('toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3500);
}

// Nút chạy việc bất đồng bộ: tự khóa trong lúc chạy, lỗi thì báo ra.
export function button(label, onclick, cls = '', props = {}) {
  const el = h('button', { type: 'button', class: cls, ...props }, label);
  el.addEventListener('click', async () => {
    if (el.disabled) return;
    el.disabled = true;
    try { await onclick(); } catch (e) { toast(e.message); } finally { el.disabled = false; }
  });
  return el;
}

let hintId = 0;
export function field(label, input, hint) {
  const el = h('label', { class: 'field' }, label, input);
  if (!hint) return el;
  const id = 'hint-' + ++hintId;
  input.setAttribute('aria-describedby', id);
  return h('div', {}, el, h('p', { class: 'muted', id }, hint));
}

const quiet = { autocapitalize: 'none', autocorrect: 'off', spellcheck: false };
export const textInput = (props) => h('input', { type: 'text', autocomplete: 'off', ...props });
export function passwordInput(props) {
  return h('input', { type: 'password', autocomplete: 'off', ...props, ...quiet });
}

export function showToggle(...inputs) {
  const box = h('input', { type: 'checkbox', onchange: () => inputs.forEach((i) => { i.type = box.checked ? 'text' : 'password'; }) });
  return h('label', { class: 'check' }, box, t('Show password'));
}

// Số in đậm, ký tự đặc biệt màu xám để dễ gõ tay.
export function secret(text) {
  return h('div', { class: 'secret' }, [...text].map((c) =>
    /[0-9]/.test(c) ? h('span', { class: 'd' }, c) : /[!-/:-@[-`{-~]/.test(c) ? h('span', { class: 's' }, c) : c));
}

export function hiddenSecret(text, what) {
  const mask = () => h('div', { class: 'secret' }, '••••••••••');
  const box = h('div', {}, mask());
  let shown = false;
  const toggle = h('button', { type: 'button', class: 'plain', onclick: () => { shown = !shown; box.replaceChildren(shown ? secret(text) : mask()); label(); } });
  const label = () => {
    toggle.textContent = shown ? t('Hide') : t('Show');
    toggle.setAttribute('aria-label', shown ? t('Hide {what}', { what }) : t('Show {what}', { what }));
  };
  label();
  return { box, toggle };
}

export async function copy(text, message = t('Copied')) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    throw new Error(t('Could not copy. Tap Show and copy it by hand.'));
  }
  toast(message);
}

export function ask(title, body, okLabel) {
  return new Promise((resolve) => {
    const dlg = h('dialog', { onclose: () => { dlg.remove(); resolve(dlg.returnValue === 'ok'); } },
      h('form', { method: 'dialog', class: 'stack', onsubmit: (e) => { e.preventDefault(); dlg.close(e.submitter?.value); } },
        h('h2', {}, title), h('p', {}, body),
        h('div', { class: 'row' }, h('button', { value: 'no' }, t('Back')), h('button', { value: 'ok', class: 'danger' }, okLabel))));
    document.body.append(dlg);
    dlg.showModal();
  });
}

export function policyEditor(policy, onchange) {
  const set = (k, v) => { policy[k] = v; onchange(); };
  const check = (k, label) => h('label', { class: 'check' },
    h('input', { type: 'checkbox', checked: policy[k], onchange: (e) => set(k, e.target.checked) }), label);
  return h('div', { class: 'stack' },
    field(t('Length'), h('input', { type: 'number', inputMode: 'numeric', min: MIN_LENGTH, max: MAX_LENGTH, value: policy.length,
      onchange: (e) => {
        const n = Math.min(MAX_LENGTH, Math.max(MIN_LENGTH, Math.round(Number(e.target.value)) || 16));
        e.target.value = n;
        set('length', n);
      } })),
    h('div', { class: 'checks' }, check('lower', t('Lowercase')), check('upper', t('Uppercase')), check('digits', t('Digits')), check('symbols', t('Symbols'))),
    check('avoidLookalike', t('Avoid lookalikes (0/O, 1/l)')),
    field(t('Allowed symbols'), textInput({ value: policy.symbolSet, class: 'mono', autocapitalize: 'none', spellcheck: false,
      onchange: (e) => set('symbolSet', e.target.value) })));
}
