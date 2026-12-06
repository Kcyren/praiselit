# Psalter: how to connect (team guide)

In the app: **Help → How to connect** answers 3 questions and points you to the right option.

**No internet still needs one shared network.** Every offline way below needs all devices on the **same hotspot or
Wi-Fi**. A phone hotspot works with mobile data off and no load: it only connects the devices in the room.

| Situation | Use | Steps |
|---|---|---|
| Internet available | **4-digit code** | Lead: lineup → **Lead**. Others: **Lead** → type the code on the leader's **Connect** button → pick Musician / Congregation / Stage / Screen. |
| No internet, a laptop is there | **Laptop hub** (Windows app) | Phones scan **one** QR, or type the address the laptop shows (e.g. `192.168.1.46:8090`) and then the 4-digit code. Nothing to scan back, and the laptop needs no camera. See `OFFLINE-HUB.md`. |
| No internet, no laptop, a few phones | **QR pairing** | Lead: **Connect → Phones & tablets → Add a phone**. Other phone: **Lead → Join without internet** → scan. Lead taps **Next: scan their reply** and scans the reply QR. Anyone already connected can add the next person. |
| Blurry or no camera | **Use the code instead** | On either QR screen tap **No camera? Use the code instead**. The code shows on screen: **Copy code** or **Send it** (Quick Share, Bluetooth, text message). The other phone pastes it under **Paste the code instead**. |
| Weak camera | **Full screen QR** | Tap **Full screen QR (easier to scan)**. It fits phones and landscape tablets. |
| Worship leader moves the slides from a phone | **Helper** | Laptop leads → **Connect → A helper controls the slides** → the worship leader scans it. With the laptop hub this works with no internet. |
| Laptop + monitor/projector by cable | **2nd screen** | Win+P → **Extend**. **Connect → Projector or TV → Send slides to 2nd screen**, then double-click the slides for full screen. Controls stay on the laptop. |
| TranScreen box (mirrors whole screens) | **Make one screen slides-only** | Laptop: Extend + make the monitor the *main display* (Settings → System → Display) so TranScreen shares only the slides. Or a spare phone as **Projector screen**. Or the lead's phone in **Clean mode**. |
| Livestream | **OBS** | Connect → Livestream (OBS) → copy link → OBS Sources → + → Browser (1920×1080). No internet: tick the laptop hub link. |
| Phone to projector by cable | **Clean mode** | USB-C-to-HDMI adapter, then More → **Clean mode**. |

## Recommended Sunday setup (laptop + monitor + worship leader's phone)

1. One phone turns on **Hotspot**. The laptop and everyone's phones connect to it.
2. **Laptop:** Psalter (Windows app) → **Lead** → tap **Lead** on today's lineup.
3. **Monitor:** Win+P → Extend → **Connect → Projector or TV → Send slides to 2nd screen**.
4. **Worship leader:** **Connect → A helper controls the slides** → scans the QR. His phone gets Next / Previous, every part, Black screen and Repeat chorus.
5. **Band and congregation:** scan the hub QR, or type the address and code.

## While leading

- **Title slide:** a new song opens on its title and it stays until you move. **Next** shows the first part.
  **Tapping any part, including the first, shows its lyrics at once.** **Back** from the first part shows the title again.
  The **Title** button (before Verse 1) shows it any time. Helpers' Next / Back follow the same rules.
- **Notices:** the leader sees "Musician joined and is following you". The joining phone sees "Connected! You're following the leader".
- **Lost link:** a follower sees a red bar "Lost the link to the leader. Tap to scan their code again"; the leader gets a warning too.
- **Connected now** counts phones linked directly. A phone added through another phone follows fine but isn't counted.

**Why two scans for QR pairing?** With no internet and no laptop, nothing can look up a short code. The phones must
hand each other their full connection details: the lead's QR gives theirs, the reply QR gives the other phone's.
That's also why that code is long: copy or send it, don't read it out. With the laptop hub, a spoken address and
4-digit code are enough.

## 5-minute test before Sunday
1. Turn mobile data off on one phone and turn its hotspot on. Connect the laptop and 2 phones.
2. Laptop: lead a lineup. Phone 1 joins the hub as **Musician**; phone 2 opens the **helper** QR.
3. The projector screen shows the song title. On phone 2 tap **Next part**: everyone shows Verse 1.
4. Lock and unlock a phone. It catches up.
5. Set the lineup's start time 2 minutes ahead and watch the welcome loop switch to the first slide (**Auto-start**).
