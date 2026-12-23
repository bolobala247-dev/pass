# Pass

**English** | [Tiếng Việt](README.vi.md)

A personal password vault that runs in the browser, can be installed on your phone's home screen, and works offline. Passwords are encrypted and stay on your device.

The app's interface is in Vietnamese. Button names below are given as they appear, with a translation.

## Try it on your computer

```bash
npm start
```

Open http://localhost:8080. Data at this address is separate from the data on your phone.

## Move to another device

1. Old device: go to **Cài đặt → Xuất file sao lưu** (Settings → Export backup file) and store the file in iCloud Drive or Google Drive.
2. New device: open the app, choose **Tôi có file sao lưu từ máy cũ** (I have a backup file from my old device), pick the file and enter your master password.

Devices do not sync automatically. If you made changes on both, use **Cài đặt → Nhập file sao lưu** (Settings → Import backup file) to merge them.

## Unlock with Face ID / fingerprint

Turn it on in **Cài đặt → Face ID / vân tay** (Settings → Face ID / fingerprint). iPhones need iOS 18 or later. It only works on the device where you turned it on, is not included in backup files, and must be turned on again after you change the master password. Anyone who knows your device passcode may also be able to open the vault.

## Keep in mind

- If you forget the master password, your data cannot be recovered.
- Deleting the app or clearing browser data erases the vault on that device. Back up regularly.
- Never upload `pass-backup-*` files to GitHub.
- Copied passwords stay on the device's clipboard. The app does not clear them.
- The app has not had an independent security audit.

## Changing the code

After changing any of the app's files, run the two commands below. The first updates the version in `sw.js`. If you skip it, phones with the app installed will not get the new version.

```bash
npm run stamp
```

```bash
npm test
```

## Technical overview

- `js/crypto.js`: Argon2id (64 MiB, 3 iterations) derives the key, AES-256-GCM encrypts the data.
- `js/store.js`: writes the encrypted vault to IndexedDB.
- `js/session.js`: the unlocked session, sequential writes, merging when two tabs make changes.
- `js/biometric.js`: Face ID/fingerprint through a passkey (WebAuthn PRF) that wraps the vault key.
- `js/model.js`: rules for password changes, history, due reminders and vault merging.
- `js/generator.js`: password suggestions.
- `js/app.js`, `js/ui.js`: screens.
- `js/vendor/argon2.umd.min.js`: the hash-wasm 4.13.0 library (MIT license).