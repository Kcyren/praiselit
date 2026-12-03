# Making the Psalter Android app (APK)

Psalter is already an installable web app. These steps wrap it as a real Android app file (APK) that you can
send to people directly, with no Play Store needed. It is free and takes about 15 minutes.

The app shows your live website inside it, so **every update you push to the website reaches the app
automatically**. You only make a new APK if you change the app name, icon or web address.

## Before you start

- Decide the web address first. The APK is tied to it. If you plan to buy a short domain
  (e.g. `psalter.app`), connect it in Vercel **before** making the APK. Otherwise you'll need a new APK later.
- Make sure the latest version is deployed on Vercel.

## 1. Make the APK with PWABuilder

1. Open **https://www.pwabuilder.com** and paste your site address (e.g. `https://psalter-eosin.vercel.app`).
2. It checks the app. The manifest, service worker and icons should all be green.
3. Click **Package for stores**, then **Android**, then **Generate package**. In **Options**:
   - **Package ID:** something unique that you'll never change, e.g. `app.psalter.church`.
   - **App name:** `Psalter` · **Launcher name:** `Psalter`
   - **Signing key:** *Create new*. Fill in your name and organisation.
4. Download the zip.

## 2. Keep the signing key safe (very important)

The zip contains `signing.keystore` and `signing-key-info.txt` (with its passwords).
**Back these two files up somewhere safe** (e.g. a private Google Drive folder). Without them you can never
update the app; you'd have to publish a brand-new one. **Never** put them in GitHub.

## 3. Remove the address bar inside the app

The zip also contains `assetlinks.json`. It proves that the app and the website belong together, so the app
opens full-screen without a browser bar.

1. Copy it to `apps/web/public/.well-known/assetlinks.json` in this project.
2. Commit and push. Vercel serves it at `https://<your-site>/.well-known/assetlinks.json`.
3. Open that address in a browser to check it shows the JSON.

## 4. Share the APK

Use `app-release-signed.apk` (or `*.apk`) from the zip.

- Send it through Messenger or Google Drive, or put a download link on your site.
- On Android, people tap the file and allow **Install unknown apps** for their browser or file app when asked.
- Google Play Protect may show "app not scanned". This is normal for apps from outside the Play Store. People tap **Install anyway**.

## 5. Play Store later (optional)

- A Google Play developer account costs a one-time **US$25**.
- Upload the `.aab` file from the zip (not the APK).
- New personal developer accounts must first run a **closed test with at least 12 testers for 14 days**
  before they can publish (Google's rule at the time of writing; check the Play Console for current requirements).
- You'll need a short description, the screenshots in `apps/web/public/screenshots/`, a privacy policy link
  (`/terms`) and the content rating questionnaire.

## iPhone

There's no APK for iPhone. iPhone users install from Safari: **Share → Add to Home Screen** (see `/install` in the app).
An App Store version needs a paid Apple developer account (US$99/year) and is a separate project.
