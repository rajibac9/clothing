# Real-phone check: the Gallery (and B's G1b phone items)

Status: **planned 2026-12-21, not run.** Everything so far was measured in headless Chrome with software WebGL
(SwiftShader). This session answers what only a real phone can: smoothness, film autoplay, the real viewport with a
moving address bar, heat and memory, and the WhatsApp hand-off.

One sitting covers both scenarios. Part A is the Gallery: Closet Nepal's home since ADR 0020 (`/`), and Tana Bana's
`/gallery` demo (ADR 0019). Part B is the 📱 items still open
for scenario B's gate G1b (BUILD_PLAN M3), so the device setup is done once.

## 1. Devices

| Role | Profile | Examples (Nepal market) | Needed? |
|---|---|---|---|
| **Reference** | Android, ~4 GB RAM, 2021–23 mid-range chip (Snapdragon 680 / Helio G85 class), Chrome | Redmi Note 11/12, Galaxy A14/A15, Realme 9/10 | **Yes**: pass marks below are set for this phone |
| Floor | Android, 2–3 GB RAM, entry chip (Helio G35 / Unisoc T606 class) | Redmi A2/A3, Galaxy A04/A05 | Strongly wanted: shows where T1 must hold |
| iPhone | Any iPhone from the last 5 years, Safari | iPhone 11–15 | If one is at hand: different video and WebGL stack |

Write down for each phone: model, Android/iOS version, browser version, RAM, battery saver on/off, screen size in
CSS px (`innerWidth × innerHeight`, read in remote DevTools).

## 2. Setup (once)

**Build what ships, not the dev server**: production timing and file sizes differ a lot from `next dev`.

```powershell
npm run build
```

Two stores, two servers (stop them afterwards):

```powershell
$env:BACKEND_MODE="fixtures"; $env:DEV_HOST_OVERRIDE="closet-nepal.test"; npx next start -p 3000
```

```powershell
$env:BACKEND_MODE="fixtures"; $env:DEV_HOST_OVERRIDE="tana-bana.test"; npx next start -p 3001
```

**Android (USB, works today):**
1. On the phone: Settings → About → tap *Build number* 7 times → Developer options → **USB debugging** on.
2. Connect by USB, allow the computer on the phone.
3. On the computer, in Chrome: `chrome://inspect/#devices` → **Port forwarding**: `3000 → localhost:3000`,
   `3001 → localhost:3001`, tick *Enable port forwarding*.
4. On the phone, in Chrome: open `http://localhost:3000/` (Closet Nepal's home is the Gallery; `/gallery` redirects
   there). For Tana Bana's Gallery use `http://localhost:3001/gallery`. Because the phone asks for `localhost`, the
   store lookup maps it to the demo store, exactly as on the computer.
5. In `chrome://inspect`, click **inspect** under the phone's tab: this is remote DevTools for the phone (Network,
   Performance, Memory, Console, Rendering).

**iPhone, or any phone over Wi-Fi (P1, done):** start the servers with `DEV_LAN=1` as well, so a private LAN address
(10.x, 172.16–31.x, 192.168.x) renders the demo store like `localhost` does. Without it, a phone on the Wi-Fi gets the
store's 404. Use it only on your own Wi-Fi, never in a deployment.

```powershell
$env:DEV_LAN="1"; $env:BACKEND_MODE="fixtures"; $env:DEV_HOST_OVERRIDE="closet-nepal.test"; npx next start -p 3000
```

```powershell
$env:DEV_LAN="1"; $env:BACKEND_MODE="fixtures"; $env:DEV_HOST_OVERRIDE="tana-bana.test"; npx next start -p 3001
```

1. Find the computer's address: `ipconfig` → *IPv4 Address* (e.g. `192.168.100.69`).
2. The first time, Windows asks whether Node.js may accept connections: allow it on **private** networks only.
3. On the phone (same Wi-Fi): `http://<that address>:3000/` (and `:3001/gallery`).
4. Remote DevTools for an iPhone needs a Mac (Safari → Develop menu). Without a Mac, judge the iPhone from screen
   recordings and a stopwatch; the timing marks below can then only be read on Android.

**Throttling:** on Wi-Fi the network is unrealistically fast. In remote DevTools → Network, set **Slow 4G** and tick
**Disable cache** for timed runs. Do **not** add CPU throttling: the phone's own CPU is the point.

**Recording:** screen-record each walk on the phone (60 fps if the phone offers it). Stepping through it frame by
frame is how the "print stays on its frame" check is judged.

## 3. Prep (before the session)

| # | Item | Why | Status |
|---|---|---|---|
| P1 | `DEV_HOST_OVERRIDE` also answers private LAN addresses (10/8, 172.16/12, 192.168/16), only when `DEV_LAN=1` is set (`src/lib/host.js`, used by the proxy and the API routes) | iPhone and Wi-Fi testing (Android works without it) | **Done 2026-12-21.** Unit-tested (public IPs never get the override; off unless the literal `"1"`). Checked over this PC's LAN address: `/`, `/gallery`, the live stock API and the films answer with `DEV_LAN=1`; 404 without it |
| P2 | Timing marks in the Gallery engine: `gallery:live` (first room frame), `gallery:arrive:<bay>`, `gallery:film:<bay>`, and the measure `gallery:film-start:<bay>` | Read exact times in remote DevTools instead of guessing from video | **Done 2026-12-21.** Covered by the gallery e2e. Lab run over the LAN address: live at 1.56 s, film start 132 ms after arrival |
| P3 | Charge both phones; note battery saver state; close other apps | Heat and battery saver change the results | On the day |

**Reading the marks (Android, remote DevTools → Console):**

```js
[...performance.getEntriesByType("mark"), ...performance.getEntriesByType("measure")].filter((e) => e.name.startsWith("gallery:")).map((e) => `${e.name} ${Math.round(e.startTime)} ms ${e.entryType === "measure" ? Math.round(e.duration) + " ms" : ""}`)
```

They also appear in the Performance panel's *Timings* track. A fast scroll makes the camera glide through earlier
bays, and each logs an `arrive`; for a film's start time use `gallery:film-start:<bay>`, which runs from the last
arrival.

## 4. Part A: the Gallery

Run every check on Closet Nepal's home (`:3000/`, has the two films). Repeat A1, A2, A4 and A9 on Tana Bana's
`:3001/gallery`.
"Arrive at a bay" means scroll until the scroll settles on it.

| # | Check | How | Pass (reference phone) |
|---|---|---|---|
| A1 | **First screen, then the room** | Cold load (cache off, Slow 4G). Note when the type shows; `gallery:live` is when the arch window shows the room. Watch for a jump when the page switches from the plain stacked page to the 3D walk | Type and the T0 arch (baked still + first print) at once; room ≤ 4 s; **no jump** in what the shopper is looking at. Since ADR 0020 a shopper already on a T0 bay stays on that bay when the walk goes live; check it by scrolling to bay 2 before `gallery:live` |
| A2 | **Smoothness** | Remote DevTools → Performance → record a slow scroll from the hero to the end. Also Rendering → *Frame rendering stats* on screen | Median frame ≤ 20 ms (≥ 50 fps) while walking between bays; no frame > 100 ms after the room is ready. Floor phone: ≥ 30 fps |
| A3 | **Prints stay on their frames** | Step through the screen recording during walks between bays | No print visibly lags, swims or slides off its frame; no print shows while it is seen side-on (it hides first) |
| A4 | **Phone framing on the real screen** | At each bay: address bar shown, then hidden (scroll a little up and down) | Print ≥ 546 CSS px tall; price, sizes, Add to Bag, WhatsApp and COD note all visible; nothing jumps when the bar moves |
| A5 | **Films** | Arrive at bay 3 (tiered maxi dress) and bay 5 (camel overcoat); leave and come back. Start time = `gallery:film-start:2` / `:4` | Starts ≤ 1 s after arrival on Wi-Fi, ≤ 3 s on Slow 4G; plays once (5 s) and rests on the still with **no visible jump** at the start or the end; plays again from the start on return |
| A6 | **Films when autoplay is blocked** | Android: battery saver on. iPhone: Low Power Mode on. Arrive at bay 3 | The still stays; **no play icon, no black box, no broken frame** |
| A7 | **Bytes** | Remote DevTools → Network (cache off): (a) before the first scroll, (b) after a full walk | (a) ≤ 1.5 MB first room (A BIBLE); lab estimate ~0.45 MB, not measured; (b) record it (lab estimate ~2.1 MB: about 0.9 MB of it is the two films). Films must not appear in (a) |
| A8 | **Order in ≤ 12 s** | Cold load, Slow 4G, stopwatch from tapping the link to WhatsApp opening with the message filled in, bay 1, 5 runs | Median ≤ 12 s (S3), WhatsApp opens the right chat with piece, size and price |
| A9 | **Stability and memory** | Walk end to end 3 times, open a piece page, go back, walk again. Remote DevTools → Memory: heap before and after | No reload or "Aw, Snap", no blank room (WebGL context lost); heap growth ≤ 15 MB (ARCHITECTURE budget) |
| A10 | **Heat** | 3 minutes of walking back and forth | No visible drop in smoothness; phone not uncomfortably hot |
| A11 | **Reduced motion** | Android: Accessibility → *Remove animations*. iPhone: Reduce Motion. Reload | Camera cuts between bays (no gliding); films never play (check Network: no `.mp4` requests) |
| A12 | **Data Saver** | Android: Settings → Network → Data Saver on. Reload | Plain stacked page, no 3D, no films (no `three` chunk or `.mp4` in Network), every piece buyable |
| A13 | **Landscape** | Turn the phone sideways mid-walk | Nothing broken or unreachable; record what it looks like (not designed yet) |
| A14 | **Screen reader** | TalkBack (or VoiceOver): swipe through the walk | Each bay is announced ("No. 3 of 7: …"); the buy controls are reachable and labelled; focusing a print walks to its bay |

## 5. Part B: scenario B, the open G1b phone items

From BUILD_PLAN M3 (V1 evidence), on the reference phone, home page `http://localhost:3000/`:

- [ ] B1 Timed paths 0–3 + worst case, 5 runs each, Slow 4G (STORYBOARD paths; pass: every path ≤ 12 s).
- [ ] B2 The 21:00 first screen reads as "open for orders" (set the phone clock or test after 21:00 Kathmandu).
- [ ] B3 `wa.me` hand-off from TikTok, Instagram and Facebook in-app browsers. *Needs a public URL*: the in-app
  browsers cannot reach `localhost`. That means a staging deploy or a tunnel service, which is a separate decision
  (it puts the demo on the internet).

The 👥 items (five-second test with 5 shoppers, shutter feel, roof push) need people, not this setup.

## 6. Results

Fill one table per phone. Attach screen recordings and DevTools traces under `reports/device/<date>-<model>/`.

| # | Result | Number | Notes |
|---|---|---|---|
| A1 | | room at … s | |
| A2 | | median … ms, worst … ms | |
| A3 | | | |
| A4 | | print … px | |
| A5 | | start … s (Wi-Fi) / … s (Slow 4G) | |
| A6 | | | |
| A7 | | (a) … KB, (b) … KB | |
| A8 | | median … s | |
| A9 | | heap +… MB | |
| A10 | | | |
| A11 | | | |
| A12 | | | |
| A13 | | | |
| A14 | | | |

**If a check fails**, the fallback for each one, decided now so the session isn't the place to argue:
- A2 below 30 fps on the floor phone → T1 tightens (shadow map 1024, DPR 1, no antialias) before anything else.
- A3 visible lag → pin prints in the same frame as the render (already the design); if it still lags, hide prints
  while walking and show them only on hold.
- A5/A6 jump or glyph → keep the video hidden until `playing` (already the design) and investigate that browser.
- A8 over 12 s → add a "Straight to the clothes" link on the Gallery's first screen (as B's home has) that skips the walk to bay 1's buy controls.
- A9 crash or context loss → T1 for every phone with ≤ 4 GB RAM.
