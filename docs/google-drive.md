# Google Drive setup

**English** | [Tiếng Việt](google-drive.vi.md)

Google needs a Client ID to know which app is asking to sign in. It is free and is not a secret. Menu names may change slightly over time.

1. **Create a project.** Open https://console.cloud.google.com, sign in, and create a project named `Pass`. Make sure it is selected.
2. **Turn on the Drive API.** Open https://console.cloud.google.com/apis/library/drive.googleapis.com and choose **Enable**.
3. **Set up the sign-in screen.** Go to **Google Auth platform → Branding → Get started**. Enter the app name `Pass` and your email, choose **External** as the audience, then **Create**.
4. **Allow your account.** Go to **Audience**, and under **Test users** add the Google account that will store the backups.
5. **Create the Client ID.** Go to **Clients → Create client**, choose **Web application**, and under **Authorized redirect URIs** add these two addresses exactly, including the trailing `/`:
   - `https://bolobala247-dev.github.io/pass/`
   - `http://localhost:8080/`
6. **Copy the Client ID**, which ends in `.apps.googleusercontent.com`, into `js/config.js`. The **Client secret** is not used. Never put it in the code.
7. Run `npm run stamp`, then `npm test`.

If you host your own copy, replace the first address with your own.

## Common errors

- `redirect_uri_mismatch`: the address in step 5 does not match exactly.
- `access_denied` when you did not cancel: the account is missing from **Test users** in step 4.
- "The Google Drive API is not enabled": repeat step 2 and wait a few minutes.

## Design note

Google recommends its own JavaScript library for sign-in. Pass uses a redirect to Google's sign-in page instead, so that no remote code runs next to the unlocked vault. The request carries a one-time `state` value, the token is removed from the address bar immediately, and it only gives access to files created by Pass.
