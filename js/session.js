// Phiên đang mở khóa: giữ khóa trong bộ nhớ và ghi kho lần lượt từng thay đổi.
import { newKdf, deriveKey, deriveRaw, importKey, seal, openWithKey, openWithPassword } from './crypto.js';
import { emptyVault, normalizeVault, mergeVaults } from './model.js';
import * as store from './store.js';
import * as biometric from './biometric.js';

export class VaultGoneError extends Error {}

export class Session {
  #key; #kdf; #rev; #queue = Promise.resolve();
  vault; envelope;

  constructor(key, kdf, vault, envelope, rev) {
    this.#key = key; this.#kdf = kdf; this.vault = vault; this.envelope = envelope; this.#rev = rev;
  }

  static async #first(key, kdf, vault) {
    const envelope = await seal(key, kdf, vault);
    const res = await store.save(envelope, null);
    if (!res.rev) throw new Error('Máy này đã có kho mật khẩu. Hãy tải lại app.');
    return new Session(key, kdf, vault, envelope, res.rev);
  }

  static async create(password) {
    const kdf = newKdf();
    return Session.#first(await deriveKey(password, kdf), kdf, emptyVault());
  }

  static async unlock(password) {
    const saved = await store.load();
    if (!saved) throw new VaultGoneError('Không còn dữ liệu trên máy này. Hãy tải lại app.');
    const { key, kdf, vault } = await openWithPassword(password, saved.envelope);
    return new Session(key, kdf, normalizeVault(vault), saved.envelope, saved.rev);
  }

  static async unlockQuick(quick) {
    const saved = await store.load();
    if (!saved) throw new VaultGoneError('Không còn dữ liệu trên máy này. Hãy tải lại app.');
    const { kdf } = saved.envelope;
    const raw = await biometric.unlockRaw(quick, kdf);
    const key = await importKey(raw);
    raw.fill(0);
    return new Session(key, kdf, normalizeVault(await openWithKey(key, saved.envelope)), saved.envelope, saved.rev);
  }

  // Kiểm tra lại mật khẩu chính rồi trả khóa để bọc bằng Face ID/vân tay.
  async rawKey(password) {
    const kdf = this.#kdf;
    const raw = await deriveRaw(password, kdf);
    await openWithKey(await importKey(raw), this.envelope);
    return { raw, kdf };
  }

  static async restore(password, envelope) {
    const { key, kdf, vault: raw } = await openWithPassword(password, envelope);
    const vault = normalizeVault(raw);
    vault.backup = { at: Date.now(), changes: 0 };
    return Session.#first(key, kdf, vault);
  }

  // Sửa trên bản sao; chỉ thay kho đang hiển thị khi đã ghi xong xuống máy.
  update(change, creds) {
    const result = this.#queue.then(async () => {
      let next = structuredClone(this.vault);
      const value = change(next);
      const { key, kdf } = creds ?? { key: this.#key, kdf: this.#kdf };
      for (;;) {
        const envelope = await seal(key, kdf, next);
        const res = await store.save(envelope, this.#rev);
        if (res.rev) {
          this.#key = key; this.#kdf = kdf; this.#rev = res.rev; this.vault = next; this.envelope = envelope;
          return value;
        }
        // Tab khác vừa ghi: gộp hai bên rồi ghi lại.
        if (!res.conflict) throw new VaultGoneError('Kho trên máy này đã bị xóa ở tab khác.');
        let theirs;
        try {
          theirs = normalizeVault(await openWithKey(this.#key, res.conflict.envelope));
        } catch {
          throw new VaultGoneError('Kho đã được thay đổi ở tab khác. Hãy mở khóa lại, thay đổi vừa rồi chưa được lưu.');
        }
        next = mergeVaults(next, theirs);
        this.#rev = res.conflict.rev;
      }
    });
    this.#queue = result.catch(() => {});
    return result;
  }

  async changeMaster(current, next) {
    await openWithPassword(current, this.envelope);
    const kdf = newKdf();
    await this.update((v) => { v.backup.changes++; }, { key: await deriveKey(next, kdf), kdf });
    await biometric.disable();
  }

  async importBackup(password, envelope) {
    const { vault: raw } = await openWithPassword(password, envelope);
    const theirs = normalizeVault(raw);
    await this.update((v) => {
      Object.assign(v, mergeVaults(v, theirs));
      v.backup.changes++;
    });
    return theirs.items.length;
  }
}
