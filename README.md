# Psalter

Worship & praise songs with lyrics, chords, lineups, slides and live team sync. No login needed, and it works offline.

**Website:** https://psalter-eosin.vercel.app

## Download

The full app, with everything inside. It works offline, even without the website.

| | Download | How to install |
| --- | --- | --- |
| **Android** | [**Psalter-android.apk**](https://github.com/Kcyren/praiselit/releases/latest/download/Psalter-android.apk) | Open the file, allow *Install unknown apps*, tap **Install**. If Play Protect warns: *More details → Install anyway*. |
| **Windows** | [**Psalter-Windows.zip**](https://github.com/Kcyren/praiselit/releases/latest/download/Psalter-Windows.zip) | Right-click → *Extract All*, open the **Psalter** folder, double-click **Psalter.exe**. If Windows warns: *More info → Run anyway*. Includes the church laptop hub. |
| **iPhone** | [Open the website](https://psalter-eosin.vercel.app) in Safari | Tap **Share → Add to Home Screen**. |

All versions: [Releases page](https://github.com/Kcyren/praiselit/releases/latest). Songs and lineups stay on each device; use **Settings → Backup** to move them.
Updating an installed app: see [docs/DOWNLOAD-APPS.md](docs/DOWNLOAD-APPS.md#update-apps-already-installed) (Android: back up first).

## What it does

- **Library:** your own songs with chords, keys, transpose, Nashville numbers and Praise/Worship and English/Tagalog tags. It starts empty; a free public-domain hymn pack can be switched on in Settings.
- **Add songs fast:** paste lyrics, or import from a photo, PDF, Word or **PowerPoint** (Library → Import → PowerPoint). Title slides become song titles, and credit lines (©, CCLI, "Words and music by…") are kept out of the lyrics.
- **Lineups:** Today / Coming up / Past, with slide designs, a welcome loop, Bible verses and **PowerPoint export** (Lineup → More → Edit slides / download PowerPoint).
- **Lead (live):** one leader moves the slides and every phone, tablet, projector and livestream (OBS) follows.
- **Studio:** tuner, metronome and pads for musicians.

## Joining a live session

The leader starts **Lead** on a lineup and gets a 4-digit code. The **Connect** button shows every way in.

| Situation | Leader shows | People do |
| --- | --- | --- |
| **Internet** | Code + QR (*Connect → Phones & tablets*) | Scan the QR with the camera, **or** Psalter → **Lead** → type the code, **or** **Scan the leader's QR**. |
| **No internet, church laptop / tablet hub** | Hub address + QR (Windows app, or Android tablet as hub) | Join the same Wi-Fi/hotspot, scan the hub QR, **or** open `http://<address>:8090` → **Lead** → type the code. |
| **No internet, no hub** | *Connect → Phones → **Add a phone*** (QR or a long pairing code) | **Lead → Join without internet → Scan the "Add a phone" QR**, then show the reply QR back to the leader. No camera? Use **Paste the code instead** on both sides. |

Every scanner lets you pick the camera (built-in webcam, USB/DroidCam, phone front/back) with a **Switch** button.
The long pairing code is only for the last case: with no internet and no hub, the code itself has to carry the address, so it can't be 4 digits.

Guides: [how to connect](docs/CONNECT-GUIDE.md) · [laptop hub](docs/OFFLINE-HUB.md) · [practice Sunday checklist](docs/TESTING-DAY.md).

**Not connecting?**
- All devices on the **same Wi-Fi or hotspot** (for the no-internet ways).
- Windows asks about the firewall the first time the app runs: click **Allow**, or phones can't reach the hub.
- Some routers block devices from seeing each other ("client/AP isolation"). Use a phone hotspot instead.
- An Android app that says "No internet" while online is an old build: install the newest APK.

## Project layout

```
packages/core       Shared TypeScript: ChordPro parser, transpose, Nashville numbers, search,
                    slide builder, flow checker, chord diagrams, tuner math (+ tests)
apps/web            Website + installable offline app (PWA) + /admin. The same build runs inside both apps.
desktop             Windows app (Electron): serves the built web app from app://psalter and runs the hub
mobile              Android app (Capacitor) + native hub server for "this tablet is the hub"
tools/psalter-hub   Church laptop hub (plain Node.js): serves the app on the LAN and relays live slides
supabase            Database migrations and seeds (public-domain hymns)
scripts             Seed generator, song-sheet tests, headless browser checks
```

## Run it

```bash
npm install
npm run dev -w @psalter/web        # http://localhost:5173
npm test                           # core unit tests
npm run build -w @psalter/web      # production build in apps/web/dist
node tools/psalter-hub/hub.mjs     # optional: laptop hub on :8090 (serves apps/web/dist)
```

On Windows, build from PowerShell (Git Bash can fail with "No matching HTML proxy module").

## Supabase (free plan)

Used for the shared hymn library, song requests, the admin site and **online** live sync. The public project URL and
anon key are built into the app (`apps/web/src/lib/supabase.ts`), so every build (website, Android, Windows) can go online.
To use your own project, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env.local` at the project root
(template: `apps/web/.env.example`); those override the built-in ones. Only ever use the **anon** key, never `service_role`.

Setting up a new project:

1. Create a project at supabase.com.
2. In SQL Editor, run `supabase/migrations/0001_init.sql` … `0004_audio.sql` in order, then `supabase/seed.sql`
   and `seed-openhymnal-1.sql` … `-4.sql`.
3. Create the admin's account (on `/admin`, or Authentication → Users → Add user), then put their email in
   `supabase/make-admin.sql` and run it.
4. Open `/admin`.

Free projects pause after about a week of inactivity. `.github/workflows/supabase-keepalive.yml` pings the API twice a week
(add `SUPABASE_URL` and `SUPABASE_ANON_KEY` as repository secrets).

## Building the apps

- **Website:** pushing `main` deploys to Vercel (project root `apps/web`; its settings live in `apps/web/vercel.json`).
- **Android:** Codemagic (`codemagic.yaml`) → *Start new build* → `Psalter-android.apk`. Signed with the `psalter_key`
  keystore from Codemagic's secret store, so new versions install over old ones. GitHub Actions (`.github/workflows/apps.yml`) does the same when available.
- **Windows:** `.github/workflows/apps.yml`, or by hand: Electron's `dist` with `electron.exe` renamed to `Psalter.exe`,
  and `resources/app` = `desktop/main.cjs` + `tools/psalter-hub/hub.mjs` + `apps/web/dist` (as `app/`).
  Zip it with Windows' own `tar.exe -a` so paths use forward slashes.

Steps for publishing a release: [docs/DOWNLOAD-APPS.md](docs/DOWNLOAD-APPS.md) · [docs/ANDROID-APK.md](docs/ANDROID-APK.md).

## Copyright approach

- The official library contains only songs whose rights are **verified** (public domain or written permission).
  Unverified songs are hidden from the public by database policy.
- Users' own songs stay **on their device**. Sharing happens person-to-person (QR / file), and users are reminded
  that they need their own licence (e.g. CCLI) for copyrighted songs.
- Recordings are linked using YouTube's own embedded player, never hosted or downloaded.
- Songs and slides show the songwriter credit when one is saved. See `/credits` and `/terms` in the app.

## Windows note

This machine's Smart App Control blocks unsigned native Node binaries, so Rollup is overridden to
`@rollup/wasm-node` in the root `package.json`, and Tailwind v3 (pure JS) is used.
