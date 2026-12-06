# Downloadable apps (Android .apk and Windows .exe)

These apps have **the whole of Psalter inside them**. Unlike the PWABuilder APK (which only shows the
website), they keep working even if the Vercel address ever stops working.

| File | For |
| --- | --- |
| `Psalter-android.apk` | Android phones and tablets |
| `Psalter-Setup.exe` | Windows, installs with Start menu and desktop icons. **Includes the laptop hub** (no Node.js needed) |
| `Psalter-portable.exe` | Windows, no install (USB stick) |
| `psalter-hub.zip` | The hub on its own, for Mac/Linux (needs Node.js). Windows: use the app instead |

They are built in the cloud by GitHub (nothing runs on your laptop, so Smart App Control can't block it)
and published on **https://github.com/Kcyren/praiselit/releases/latest**. The Install page links there.

## Make a new version

1. Push your changes to GitHub.
2. Open GitHub → **Actions** → **Download apps** → **Run workflow**. It takes about 10–15 minutes.
3. The new files appear on the Releases page.

## One-time: a fixed Android signing key (recommended)

Without it, each new APK is signed with a throwaway test key, so Android makes people **uninstall the old
app first**, and that deletes the songs stored in it. Set the key once:

1. Use your PWABuilder `signing.keystore` (with the passwords in `signing-key-info.txt`), or any keystore.
2. In PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("signing.keystore")) | Set-Clipboard`
3. GitHub → **Settings → Secrets and variables → Actions → New repository secret**:
   - `ANDROID_KEYSTORE_BASE64`: paste the clipboard
   - `ANDROID_KEYSTORE_PASSWORD`: the store password
   - `ANDROID_KEY_ALIAS`: the key alias
   - `ANDROID_KEY_PASSWORD`: the key password

Never put the keystore file itself in the repo.

## Good to know

- Songs, lineups and settings live **on each device**. Use Settings → Backup to move them between the
  website, the PWA and the apps.
- Online features (live sync over the internet, the song library) use the `SUPABASE_URL` and
  `SUPABASE_ANON_KEY` secrets, the same ones as the keep-alive workflow.
- Links the apps share (live join links, share links) point to the public website.
  Change `PUBLIC_URL` in `apps/web/src/lib/platform.ts` (or set `VITE_PUBLIC_URL`) if you move to a new domain.
- Windows SmartScreen may warn because the .exe isn't code-signed: **More info → Run anyway**.
