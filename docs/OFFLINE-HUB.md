# Psalter Hub: live slides with no internet (church laptop)

The hub turns the church laptop into the meeting point on the hotspot or Wi-Fi.
Everyone scans **one** QR code and they're in. You don't scan anyone back, and no internet is needed.
OBS on the same laptop also needs the hub when there's no internet.

## One-time setup (5 minutes, at home with internet)
1. Install **Node.js LTS** from https://nodejs.org. It's free and signed, so Windows Smart App Control allows it.
2. Open Psalter on the laptop and go to **Lead → Connect → Phones → Download Psalter Hub**. Unzip `psalter-hub.zip` to the Desktop.
   - If you already have the Psalter source code, run `npm run build` once, then `npm run hub`.

Why isn't it an `.exe`? Windows blocks unsigned downloaded programs (Smart App Control), and code signing costs money every year.
The hub is a small script that the trusted Node.js program runs, so nothing gets blocked.

## Every Sunday
1. Turn on the lead's phone **hotspot** (mobile data can be off). Connect the laptop and the phones to it.
2. On the laptop, double-click **Start Psalter Hub**. A black window shows addresses like `http://192.168.43.5:8090`. Keep it open.
3. On the laptop, open Psalter → **Lead** → **Connect** → **Phones**, and tick **This laptop runs Psalter Hub**.
   - If the browser asks to "access other apps and services on this device", choose **Allow**.
   - A QR code appears.
4. Phones scan that QR with the camera app. They open Psalter from the laptop and follow the slides.
5. Who leads?
   - **The laptop leads:** lead from the laptop. Everything goes through the hub.
   - **The lead's phone leads:** on the phone, go to **Connect → Add a phone** and add the **laptop** once (QR pairing).
     The laptop then passes everything on to the phones connected to the hub.

## OBS (livestream) with no internet
**Lead → Connect → Livestream (OBS)** → tick **No internet: use the laptop hub link** → copy the link,
then in OBS go to **Sources → + → Browser** and paste it (1920 × 1080).

## Troubleshooting
| Problem | Fix |
|---|---|
| "Node.js is not installed yet" | Install the LTS version from nodejs.org, then double-click again. |
| "Port 8090 is already in use" | The hub is already open in another window. Use that one. |
| Phones can't open the address | They must be on the **same** hotspot or Wi-Fi. Windows may ask about the firewall the first time: allow **Private networks**. |
| Several addresses shown | Use the one starting with `192.168.` (hotspots are often `192.168.43.x` on Android or `172.20.10.x` on iPhone). |
| "Hub not found" in Psalter | Make sure the black hub window is still open, then wait 5 seconds. |

## Testing at home
Run `npm run build` (makes `apps/web/dist` and `dist/psalter-hub.zip`), then `npm run hub`.
Open `http://localhost:8090/live` in two browser windows: lead in one, and join the code in the other.
