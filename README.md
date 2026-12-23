# Pass

**English** | [Tiếng Việt](README.vi.md)

A personal password vault that runs in the browser, can be installed on your phone's home screen, and works offline. Passwords are encrypted and stay on your device.

The interface is in English by default. You can switch to Vietnamese on the unlock screen or in **Settings → Language**.

Adding a password only asks for the app name, username and password. Several accounts for the same app are grouped under its name. Search matches the app name first, then the username.

Tap **?** in the list, or **How to use Pass** on the unlock screen, for a step-by-step guide.

The app updates itself when opened. To check by hand, use **Settings → Check for updates**.

**Password rules** controls how suggested passwords are generated.

On tablets and computers the list stays on the left and details open on the right. Phones show one screen at a time.

## Try it on your computer

```bash
npm start
```

Open http://localhost:8080. Data at this address is separate from the data on your phone.

## Move to another device

1. Old device: go to **Settings → Export backup file** and store the file in iCloud Drive or Google Drive.
2. New device: open the app, choose **I have a backup file**, pick the file and enter your master password.

To keep devices in step afterwards, use **Sync** (below) or **Settings → Import backup file** to merge by hand.

## Sync with Google Drive

These buttons only appear once a Google Client ID is set in `js/config.js`. See the [setup guide](docs/google-drive.md).

- **Sync**: merges the latest copy from your other devices into this vault, then uploads the merged, encrypted vault to a `Pass backup` folder. The 3 latest copies are kept for each device. Older ones go to the Drive trash.
  - Set up the second device with **Restore from Google Drive**, so both share one vault and master password. A vault created separately is not synced.
  - Tap Sync on each device. The latest edit to an entry wins, and other passwords go to its history. This relies on the devices' clocks being right.
  - After you change the master password, other devices stop syncing. Sync them first. After the change, sync this device, then on each other device use **Forgot master password?** to erase the old data and restore from Google Drive.
- **Restore from Google Drive**: shown on a new device, before a vault is created.

The app can only see files it created. The Google access token stays in memory and is never saved. Backups do not run in the background.

## Unlock with Face ID / fingerprint

Turn it on in **Settings → Face ID / fingerprint**. iPhones need iOS 18 or later. It only works on the device where you turned it on, is not included in backup files, and must be turned on again after you change the master password. Anyone who knows your device passcode may also be able to open the vault.

## Keep in mind

- If you forget the master password, your data cannot be recovered.
- Deleting the app or clearing browser data erases the vault on that device. Back up regularly.
- Never upload `pass-backup-*` files to GitHub.
- Copied passwords stay on the device's clipboard. The app does not clear them.
- The app has not had an independent security audit.

See also the [privacy policy](https://bolobala247-dev.github.io/pass/privacy.html).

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
- `js/drive.js`: Google Drive sign-in, upload, clean-up and download. `js/config.js` holds the Client ID.
- `js/model.js`: rules for password changes, history and vault merging.
- `js/generator.js`: password suggestions.
- `js/app.js`, `js/ui.js`: screens. `js/i18n.js`: Vietnamese translations, keyed by the English text. `js/guide.js`: the in-app guide in both languages.
- `js/vendor/argon2.umd.min.js`: the hash-wasm 4.13.0 library (MIT license).
