# Psalter

Worship & praise songs with lyrics, chords, set lists, slides and live team sync. No login needed, and it works offline.

## Download

The full app, with everything inside. It works offline, even without the website.

| | Download | How to install |
| --- | --- | --- |
| **Android** | [**Psalter-android.apk**](https://github.com/Kcyren/praiselit/releases/latest/download/Psalter-android.apk) | Open the file, allow *Install unknown apps*, tap **Install**. If Play Protect warns: *More details → Install anyway*. |
| **Windows** | [**Psalter-Windows.zip**](https://github.com/Kcyren/praiselit/releases/latest/download/Psalter-Windows.zip) | Right-click → *Extract All*, open the **Psalter** folder, double-click **Psalter.exe**. If Windows warns: *More info → Run anyway*. Includes the church laptop hub. |
| **iPhone** | [Open the website](https://psalter-eosin.vercel.app) in Safari | Tap **Share → Add to Home Screen**. |

All versions: [Releases page](https://github.com/Kcyren/praiselit/releases/latest). Songs and lineups stay on each device; use **Settings → Backup** to move them.
Updating an installed app: see [docs/DOWNLOAD-APPS.md](docs/DOWNLOAD-APPS.md#update-apps-already-installed) (Android: back up first).

## Live with no internet

Everyone joins one hotspot or Wi-Fi (no data needed). Then either the **Windows app's built-in hub** (phones type the
laptop's address and the 4-digit code, or scan one QR) or **QR pairing** phone to phone. The worship leader can move the
slides from a phone as the **helper**. Guides: [how to connect](docs/CONNECT-GUIDE.md) ·
[laptop hub](docs/OFFLINE-HUB.md) · [practice Sunday checklist](docs/TESTING-DAY.md).

## Project layout

```
packages/core   Shared TypeScript: ChordPro parser, transpose, Nashville numbers, search,
                slide builder, flow checker, chord diagrams, tuner math (+ tests)
apps/web        Website + installable offline app (PWA) + /admin
supabase        Database migrations and seed (public-domain hymns)
scripts         Seed generator, icon generator, headless browser checks
```

## Run it

```bash
npm install
npm run dev -w @psalter/web        # http://localhost:5173
npm test                           # core unit tests
npm run build -w @psalter/web      # production build in apps/web/dist
```

The app works straight away with 12 bundled public-domain hymns. Supabase is optional and needed only for the
shared official library, song requests, the admin site and online live sync.

## Connect Supabase (free plan)

1. Create a project at supabase.com.
2. In SQL Editor, run `supabase/migrations/0001_init.sql`, `0002_rights_and_packs.sql`, `0003_grants.sql`, then `supabase/seed.sql`.
3. Authentication → Users → add your admin user, then run
   `insert into public.admins (user_id) values ('<user uid>');`
4. Fill in `.env.local` in the project root (template: `apps/web/.env.example`).
5. Open `/admin`.

Free projects pause after about a week of inactivity. `.github/workflows/supabase-keepalive.yml` pings the API twice a week
(add `SUPABASE_URL` and `SUPABASE_ANON_KEY` as repository secrets).

## Installing on phones

The website is a PWA. On Android Chrome use **Install app**; on iPhone Safari use **Share → Add to Home Screen**.
It then opens full-screen and works offline.

## Copyright approach

- The official library contains only songs whose rights are **verified** (public domain or written permission).
  Unverified songs are hidden from the public by database policy.
- Users' own songs stay **on their device**. Sharing happens person-to-person (QR / file), and users are reminded
  that they need their own licence (e.g. CCLI) for copyrighted songs.
- Recordings are linked using YouTube's own embedded player, never hosted or downloaded.
- Every song and slide shows the songwriter credit. See `/credits` and `/terms` in the app.

## Windows note

This machine's Smart App Control blocks unsigned native Node binaries, so Rollup is overridden to
`@rollup/wasm-node` in the root `package.json`, and Tailwind v3 (pure JS) is used.
