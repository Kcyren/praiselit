# Psalter: how to connect (team guide)

In the app: **Help → How to connect** answers 3 questions and points you to the right option.

| Situation | Use | Steps |
|---|---|---|
| Internet available | **4-digit code** | Lead: lineup → **Lead live**. Others: **Lead** → type the code → pick Lyrics / Chords / Stage / Projector screen. |
| No internet, a few phones | **QR pairing** | Lead's hotspot on. Lead: **Connect → Phones → Add a phone**. Other phone: **Join without internet** → scan → lead scans the reply. Anyone already connected can add the next person. |
| Blurry or no camera | **Send the code** | On the QR screen tap **Send the code**, send it by Messenger / SMS / Quick Share / Bluetooth, and open it on the other phone. Or use the laptop hub. |
| No internet, many phones / OBS | **Psalter Hub** on the laptop | See `OFFLINE-HUB.md`. Phones scan ONE QR. |
| Laptop + projector by cable or 2nd monitor | **Presenter view** | Win+P → Extend. Lineup → More → **Presenter view** → **Open on 2nd screen**. Arrow keys / clicker. Each output can be blacked out separately. |
| TranScreen box (mirrors whole screens) | **Make one screen slides-only** | Laptop: Extend + make the 2nd screen the *main display* (TranScreen shares that). Or a spare phone as **Projector screen** (Connect → Projector or TV → scan). Or the lead's phone in **Clean mode**. |
| Livestream | **OBS** | Connect → Livestream (OBS) → copy link → OBS Sources → + → Browser (1920×1080). No internet: tick the laptop hub link, or Presenter → **Open livestream window** + Window Capture. |
| Phone to projector by cable | **Clean mode** | USB-C/Lightning-to-HDMI adapter, Present → More → Clean mode. |

**Why two scans for QR pairing?** Phones can only talk if both know each other's address. The lead shows theirs, then the other phone shows its own back.

**Why isn't the hub an .exe?** Windows Smart App Control blocks unsigned programs. The hub is a small script run by Node.js, which Windows trusts.

## 5-minute test before Sunday
1. Turn mobile data off on the lead's phone and turn the hotspot on.
2. Join 2 phones: one on **Lyrics**, one on **Projector screen**.
3. Move a few slides, then lock and unlock the lead's phone.
4. Set the lineup's start time 2 minutes ahead and watch the welcome loop switch to the first slide (**Auto-start**).
5. If you use the laptop: start the hub, tick **This laptop runs Psalter Hub**, and scan its QR with a phone.
