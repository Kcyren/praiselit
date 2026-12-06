# Psalter Hub: live slides with no internet (church laptop)

The hub turns the church laptop into the meeting point on the hotspot or Wi-Fi.
Everyone scans **one** QR code (or types an address and the 4-digit code) and they're in.
Nobody scans anyone back, the laptop needs no camera, and no internet is needed.
OBS on the same laptop also needs the hub when there's no internet.

**No internet, but one shared network:** the laptop and all phones must be on the **same hotspot or Wi-Fi**.
A phone hotspot works with mobile data off; it only connects the devices in the room.
Use a phone for the hotspot (Windows' own hotspot often won't start without internet). Phone hotspots allow
about 8–10 devices; for more, use a Wi-Fi router (it works without internet too).

## One-time setup (Windows app, hub built in)
1. Download `Psalter-Windows.zip` (see `DOWNLOAD-APPS.md`), right-click → **Extract All**.
2. Open the **Psalter** folder and double-click **Psalter.exe**. If "Windows protected your PC": *More info → Run anyway*.
3. The first time, Windows asks about the firewall: tick **Private networks** → **Allow**. Without this, phones can't reach the laptop.
4. Desktop shortcut: right-click **Psalter.exe** → *Show more options → Send to → Desktop (create shortcut)*.
   Never copy `Psalter.exe` out of its folder on its own: it then fails with "ffmpeg.dll was not found".

The hub starts by itself whenever the app opens. Mac/Linux: use `psalter-hub.zip` (needs Node.js), see the end.

## Every Sunday
1. Turn on a phone **hotspot**. Connect the laptop and the phones to it.
2. Laptop: Psalter → **Lead**. The card **"This laptop is your hub"** shows the address for phones (e.g. `192.168.1.46:8090`).
3. Tap **Lead** on today's lineup. You get a 4-digit code (on the **Connect** button).
4. Phones join in **Chrome** (not the Android app; the app keeps its own pages inside the phone):
   - scan the QR under **Connect → Phones & tablets** (the hub section is at the top), or
   - type the address in the browser, tap **Lead**, type the code, tap **Join**, pick Musician / Congregation / Stage / Screen.
5. The laptop shows "Musician joined and is following you" for each one.

## Who leads?
- **The laptop leads (recommended):** lead from the laptop. The worship leader can move the slides from his phone:
  **Connect → A helper controls the slides** → he scans that QR (it uses the hub address, so no internet is needed).
- **The lead's phone leads:** on the phone, **Connect → Add a phone** and add the **laptop** once (QR pairing).
  The laptop has no camera, so use **Use the code instead** and paste codes. The helper way above is easier.

## No laptop? A tablet (or phone) as the hub
Needs the Android app from v1.0.5 on (see `DOWNLOAD-APPS.md`).
1. On the tablet turn on the **hotspot** (mobile data can stay off). The phones join that hotspot.
2. Tablet: Psalter app → **Lead** → switch on **This tablet is the hub**. The address for phones shows (e.g. `192.168.43.1:8090`).
3. Tap **Lead** on today's lineup. Phones open **Chrome**, type the address, tap **Lead**, type the code (or scan the QR under **Connect → Phones & tablets**).
4. Keep Psalter **open with the screen on** on the tablet while people are connected (Android pauses apps in the background).

The switch stays on next time the app opens. Turn it off when you don't need it.

## Dropped off? Rejoin
- Through a hub (laptop or tablet), a phone that loses the Wi-Fi or turns its screen off **reconnects by itself**
  when it's back. A red bar says "Reconnecting…" meanwhile.
- Closed Psalter by mistake? Open it again → **Lead** → **Rejoin session 1234** (one tap, kept for 8 hours).
  Leaving with ✕ forgets it.
- QR pairing without a hub can't reconnect by itself (there's no meeting point to find the leader again): scan again,
  or use a hub.

## Monitor / projector on the laptop
Win+P → **Extend** → **Connect → Projector or TV → Send slides to 2nd screen** → double-click for full screen.
If TranScreen mirrors the laptop: make the monitor the **main display** (Settings → System → Display) so it shares only the slides.

## OBS (livestream) with no internet
**Lead → Connect → Livestream (OBS)** → tick **No internet: use the laptop hub link** → copy the link,
then in OBS go to **Sources → + → Browser** and paste it (1920 × 1080).

## Troubleshooting
| Problem | Fix |
|---|---|
| Phones can't open the address | Same hotspot/Wi-Fi as the laptop? Turn off the phone's mobile data (or tap "Stay connected" when it says "no internet"). Firewall: close Psalter, open it again, allow **Private networks**. Some hotspots block devices from seeing each other: try another phone's hotspot. |
| "That isn't a Psalter invite" | The 4-digit code goes in **Join a session**. (Newer versions accept it in any box.) |
| Phone still shows the old page | Close that tab and open the address again. |
| "The hub isn't running" | Another Psalter is already open: close all of them and open Psalter again. |
| "ffmpeg.dll was not found" | `Psalter.exe` was copied out of its folder. Delete that copy, use a shortcut instead. |
| Several addresses shown | Use the one starting with `192.168.` (hotspots are often `192.168.43.x` on Android or `172.20.10.x` on iPhone). |

## Hub without the Windows app (Mac/Linux, or testing)
Install **Node.js LTS**, unzip `psalter-hub.zip`, double-click **Start Psalter Hub** (or run `npm run build`, then `npm run hub`
from the source code). In Psalter, tick **This laptop runs Psalter Hub** under **Connect → Phones & tablets**.
Test at home: open `http://localhost:8090/live` in two browser windows, lead in one and join the code in the other.
