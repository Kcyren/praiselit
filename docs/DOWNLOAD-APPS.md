# Downloadable apps (Android and Windows)

These apps have **the whole of Psalter inside them**. Unlike the PWABuilder APK (which only shows the
website), they keep working even if the Vercel address ever stops working.

## Links to share

They always give the newest version (keep the same file names in every release):

- **Android:** https://github.com/Kcyren/praiselit/releases/latest/download/Psalter-android.apk
- **Windows:** https://github.com/Kcyren/praiselit/releases/latest/download/Psalter-Windows.zip
- **All files:** https://github.com/Kcyren/praiselit/releases/latest

Nobody needs a GitHub account to download. The website's Install page links here too.

| File | For |
| --- | --- |
| `Psalter-android.apk` | Android phones and tablets |
| `Psalter-Windows.zip` | Windows: extract, open the Psalter folder, run `Psalter.exe`. **Includes the laptop hub** (no Node.js needed) |
| `psalter-hub.zip` | The hub on its own, for Mac/Linux (needs Node.js). Windows: use the app instead |

## How to install

**Android:** open `Psalter-android.apk` → allow *Install unknown apps* for Chrome or Messenger → **Install**.
If Play Protect warns: *More details → Install anyway*.

**Windows:** right-click `Psalter-Windows.zip` → *Extract All* → open the **Psalter** folder → double-click
**Psalter.exe**. If "Windows protected your PC" appears: *More info → Run anyway*. If the firewall asks:
tick **Private networks** → **Allow** (so phones can join the laptop hub). Keep the whole folder together.

**iPhone:** no download; open the website in Safari → **Share → Add to Home Screen**.

## Make a new version

While GitHub Actions is unavailable on this account:

1. Push your changes to GitHub.
2. **Android:** codemagic.io → praiselit → **Start new build** → *Psalter Android app* → main.
   Download `Psalter-android.apk` from the build's Artifacts. (Settings: `codemagic.yaml`.)
3. **Windows:** ask Claude to rebuild `release/Psalter-Windows.zip` (made on this laptop, not in git). Check its date.
   Use the **zip**, not the `release/Psalter-Windows` folder next to it (old leftovers).
4. GitHub → **Releases → Draft a new release** → new tag (one higher than the last, e.g. `v1.0.4`) → click
   **"selecting them"** in the *Attach binaries* box (not the description box: it only takes 25 MB) → add both files
   → wait for the uploads → **Publish release**.

**Always attach both files, with these exact names.** The download links look in the *newest* release only. If only
Windows changed, download `Psalter-android.apk` from the previous release and attach it again (and the other way round).

### What needs a new build?

| Change | Website | Windows zip | Android APK | Release |
|---|---|---|---|---|
| Anything in the app | updates by itself after a push | rebuild | rebuild | when you want others to get it |
| Phones joining the **laptop hub** | | **yes**: hub phones load the page *from the laptop* | no: they use Chrome | only for other laptops |
| Leading from the Android app | | | **yes** | yes |

## Update apps already installed

**Windows (no uninstall):** close Psalter → delete the old **Psalter** folder → extract the new zip → open
**Psalter.exe** (make a new desktop shortcut). Songs and lineups are kept: they live in `%APPDATA%\Psalter`, not in the folder.
Windows may ask about the firewall again: allow **Private networks**.

**Android:** **back up first** (old app → **Settings → Backup**). Install the new APK. If it says the app
"conflicts with an existing package" or isn't installed: uninstall the old Psalter, install the new one, then
**Settings → Backup → restore**. (Each Codemagic build has a different test key; see below.)

**iPhone / website:** nothing to do. An "update available" prompt appears.

Once GitHub Actions works again, **Actions → Download apps → Run workflow** does all of this by itself and also
makes `Psalter-Setup.exe` (a proper installer) and `Psalter-portable.exe`.

## Android signing key (recommended)

The APKs are currently signed with a test key, so a newer APK may ask people to **uninstall the old app first**,
which deletes the songs on that phone. Ask them to back up first (**Settings → Backup**).

For the GitHub workflow, set a fixed key once:

1. Use your PWABuilder `signing.keystore` (passwords in `signing-key-info.txt`), or any keystore.
2. In PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("signing.keystore")) | Set-Clipboard`
3. GitHub → **Settings → Secrets and variables → Actions → New repository secret**:
   `ANDROID_KEYSTORE_BASE64` (paste), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.

Never put the keystore file itself in the repo.

## Good to know

- Songs, lineups and settings live **on each device**, separately for the website and the apps.
  Use **Settings → Backup** to move them.
- Online features (live sync over the internet, the online song library) need `VITE_SUPABASE_URL` and
  `VITE_SUPABASE_ANON_KEY` at build time: the GitHub secrets `SUPABASE_URL` / `SUPABASE_ANON_KEY`, or
  environment variables in Codemagic. Without them the apps still work fully offline.
- Links the apps share (live join links, share links) point to the public website.
  Change `PUBLIC_URL` in `apps/web/src/lib/platform.ts` if you move to a new domain.
  When the laptop hub is running, the projector and helper QR codes use the hub's address instead (no internet needed),
  and **Send slides to 2nd screen** opens from the laptop itself.
