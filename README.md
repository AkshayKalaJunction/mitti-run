<p align="center"><img src="assets/logo.png" alt="AkshayKala" width="260"></p>

<h1 align="center">Mitti Run: Jhumki's Great Escape</h1>

<p align="center">
AkshayKala's pixel-art runner game for the <b>Mood Indigo</b> stall at IIT Bombay.<br>
Players pay ₹30, run, jump over plastic, and reach 500 to win AkshayKala Mystery Earrings.
</p>

<p align="center">
<b>▶ Play it: <a href="https://mitti-run.vercel.app">mitti-run.vercel.app</a></b><br>
Plain HTML, CSS and JavaScript · no build step · Google Sheet backend · deploys to Vercel in minutes
</p>

---

![Home page](docs/screenshots/home.png)

## Contents
- [The game](#the-game)
- [Screenshots](#screenshots)
- [Quick start (5 minutes, no setup)](#quick-start)
- [Going live: 3 steps](#going-live-3-steps)
- [Running the stall](#running-the-stall)
- [Configuration](#configuration)
- [Project structure](#project-structure)
- [How it works](#how-it-works)
- [Customising the game](#customising-the-game)
- [Testing](#testing)
- [Troubleshooting](#troubleshooting)
- [Contributing](#contributing)
- [License](#license)

---

## The game

> Captain Plastic has stolen Jhumki's twin, Jhumka, and flown off with him to Mood Indigo.
> Run from the village, through the bazaar and across Mumbai to bring him back.

- **Jump is the only control:** tap, Space or ↑. Hold for a higher jump.
- The physics are the same as Chrome's offline Dino game, at a calmer pace.
- **Obstacles are single-use plastic:** Bottle Bros, Fashion Tower, Polly Polythene and Wrapper Wasps.
- **Power-ups are real AkshayKala pieces:** Mitti Bead, Sunflower Shield, Evil Eye and Daisy Heart.
- **4 zones** that change with your score: Village 0, Bazaar 150, Mumbai Night 300, Mood Indigo 450.
- **At 500**, a short victory animation plays: Jhumki stomps Captain Plastic, the cage opens and the twins reunite.

**Player journey**

```
Home ─► Sign up ─► Verify email (6-digit code) ─► Pay ₹30 (UPI QR) ─► Follow @akshaykala_ ─► Story & cast ─► 3 runs
                                                                                                     │
                                         Reach 500 ─► victory animation ─► claim card EMAILED to the player
                                         Didn't reach 500 ─► "Buy another ticket"
```

The claim card is **only sent by email** to the verified address. The site never shows a code you could screenshot.

## Screenshots

| Home & cast | Story screen |
|---|---|
| ![Cast cards](docs/screenshots/cast.png) | ![Story](docs/screenshots/story.png) |

| Sign-up: verify email | Pay ₹30 |
|---|---|
| ![Verify email](docs/screenshots/verify.png) | ![Pay](docs/screenshots/pay.png) |

| Playing | Stall leaderboard (`/#leaderboard`) |
|---|---|
| ![Playing](docs/screenshots/play.png) | ![Leaderboard](docs/screenshots/leaderboard.png) |

| Victory: the stomp | Victory: reunited |
|---|---|
| ![Stomp](docs/screenshots/victory-stomp.png) | ![Reunion](docs/screenshots/victory-reunion.png) |

| Win screen | On a phone |
|---|---|
| ![Win](docs/screenshots/win.png) | ![Phone](docs/screenshots/mobile-play.png) |

> These screenshots were taken in demo mode. The leaderboard uses sample names and the payment QR is a placeholder.

## Quick start

You need **Node 18+** or **Python 3**. Nothing to install.

```bash
git clone https://github.com/AkshayKalaJunction/mitti-run.git
cd mitti-run
npm start                 # or: python -m http.server 8000
```

Open **http://localhost:8000**. With no Google Sheet connected, the site runs in **demo mode**:
- no emails are sent; use the code **`123456`** to verify
- scores are saved in your browser only
- everything else works exactly like the live site

## Going live: 3 steps

### 1. Connect the Google Sheet (about 5 minutes)

The Sheet stores players and scores and **sends the emails** (sign-in codes and claim cards).

> **Use the Google account the emails should come from.** Emails are sent from the account that deploys the script, as "AkshayKala · Mitti Run". A **Google Workspace** account (for example @akshaykala.in) is strongly recommended. See [email limits](#email-limits).

1. Create a new Google Sheet, for example "Mitti Run · Mood Indigo".
2. Go to **Extensions → Apps Script**. Delete the sample code, paste in everything from [`apps-script/Code.gs`](apps-script/Code.gs), and click **Save**.
3. Click **Deploy → New deployment**. Under the gear icon, choose **Web app**.
   - **Execute as:** Me
   - **Who has access:** Anyone
4. Click **Deploy** and allow the permissions: the spreadsheet, and sending email as you.
5. Copy the **Web app URL** (it ends in `/exec`) into [`js/config.js`](js/config.js):
   ```js
   SHEET_URL: 'https://script.google.com/macros/s/XXXXXXXX/exec',
   ```
6. **Check it:** open the URL in a browser. You should see `{"ok":true,"service":"Mitti Run","emailsLeftToday":…}`.

The Sheet creates two tabs the first time someone signs up:

| Tab | What's in it |
|---|---|
| **Players** | One row per player: Name, Email, Updates OK, Tickets, Runs played, Best score, Won, **Claim code**, **Prize given** ☐, Email verified, Card emailed |
| **Log** | Every sign-up, verification, ticket, run and claim email, with time and score |

> If you change `Code.gs` later, go to **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy**. That keeps the same URL. Creating a *new deployment* gives a new URL instead.

#### Email limits
Google limits how many emails a script can send per day:

| Account | Emails per day | Roughly how many players |
|---|---|---|
| Free Gmail | about 100 | about 90 (1 code each, plus 1 claim email per winner) |
| Google Workspace | about 1,500 | about 1,400 |

If the limit runs out, sign-up shows "We can't send emails right now. Please ask at the AkshayKala stall." To check how many are left today, open the Web app URL.

### 2. Put in the real payment QR
1. Replace `assets/pay-qr.png` with your UPI QR, keeping the same file name.
2. In `js/config.js`, set `UPI_ID` to your real UPI ID and set `DUMMY_QR: false`. That removes the red "Sample QR" label.

### 3. Deploy to Vercel
Pick one:
- **GitHub (recommended):** on vercel.com go to **Add New → Project**, import `AkshayKalaJunction/mitti-run`, and click **Deploy**. No framework or build settings are needed. Every push to `main` redeploys.
- **CLI:** run `npx vercel` in this folder, then `npx vercel --prod`.
- **Drag and drop:** drag the folder onto vercel.com/new.

Then print a QR code of your Vercel URL for the stall table.

## Running the stall

| Situation | What to do |
|---|---|
| **Leaderboard on a laptop or TV** | Open `https://<your-site>/#leaderboard`. It refreshes every 20 seconds and shows first name plus last initial only. |
| **Someone wins** | They show the email "You freed Jhumka! Your AkshayKala claim card (AK-XXXX)". Check it came from your account. Find the code in **Players** and check the email matches. Check the ₹30 in your UPI app, hand over the earrings, and tick **Prize given**. |
| **A player gets no code email** | Check the spelling of their email on screen first (a typo means the claim card won't reach them either). Then type the **admin code** in the code box. It's in the **Settings** tab of the Sheet, cell B2, and is never on the website or GitHub. Change it there any time (6 digits), or clear it to switch it off. These players show **Admin** under *Email verified*. If the day's email quota runs out, players still reach the code screen and you let them in the same way. |
| **Winner can't find the email** | Ask them to check spam, or tap **send it again** on the win screen (once every 2 minutes). You can also search their email in **Players**. |
| **Shared stall phone or laptop** | After each player, tap **Next player on this device** on the result screen. |
| **Player wants another go** | **Buy another ticket** on the result screen takes them back to the pay step for 3 more runs. |
| **Patchy Wi-Fi** | Fine. Runs are saved on the phone and sent when the connection returns. Sign-up and the email code do need a connection. |

**Rules the Sheet enforces:** each email can win only once, 3 runs per ticket, no runs without a verified email, and impossible scores are rejected. Payment and the Instagram follow aren't checked automatically, so check the payment before handing over a prize.

## Configuration

Everything you'd normally change is in [`js/config.js`](js/config.js):

| Setting | Default | What it does |
|---|---|---|
| `SHEET_URL` | `''` | Apps Script Web app URL. Empty means demo mode. This URL is public by design; it isn't a secret. |
| `PRICE` | `30` | Ticket price shown on buttons and the pay page |
| `RUNS_PER_TICKET` | `3` | Runs per ticket. **Also change** `RUNS_PER_TICKET` in `Code.gs`. |
| `WIN_SCORE` | `500` | Score that wins. **Also change** `WIN_SCORE` in `Code.gs`. The Sheet has the final say. |
| `UPI_ID` | placeholder | Shown under the payment QR |
| `DUMMY_QR` | `true` | Shows the red "Sample QR" label. Set it to `false` with a real QR. |
| `INSTAGRAM_URL`, `INSTAGRAM_HANDLE` | @akshaykala_ | Follow page and links |

Backend-only settings sit at the top of [`apps-script/Code.gs`](apps-script/Code.gs): code expiry (10 minutes), resend gap (45 seconds), tries per code (5) and the email sender name.

## Project structure

```
mitti-run/
├── index.html              All screens (one page). Each <section data-screen="…"> is one step.
├── css/style.css           Dino-style black & white look, Courier New, phone layout
├── js/
│   ├── config.js           ← settings you edit (Sheet URL, UPI ID, price, win score)
│   ├── art.js              Pixel art: every sprite and zone background, drawn from text grids
│   ├── game.js             The runner engine: physics, obstacles, power-ups, victory animation
│   ├── api.js              Talks to the Google Sheet; offline queue for patchy Wi-Fi
│   └── app.js              Screens, sign-up and email code, runs, results, leaderboard
├── apps-script/Code.gs     Backend: paste into the Google Sheet's Apps Script editor
├── assets/                 Logo, favicon, payment QR (placeholder), Instagram QR
├── docs/screenshots/       Images used in this README
├── scripts/dev-server.js   Zero-dependency local server (npm start)
├── tests/backend.test.js   Tests for Code.gs against fake Google services (npm test)
└── package.json            npm start / npm test, no dependencies
```

Scripts load in this order in `index.html`: `config.js → art.js → game.js → api.js → app.js`. Each adds to one global, `window.MR`. There are no modules and no bundler.

## How it works

```
 Browser (Vercel, static files)                         Google Sheet + Apps Script (Code.gs)
 ┌──────────────────────────────┐   POST signup        ┌──────────────────────────────────────┐
 │ app.js  screens & flow       │ ───────────────────► │ add player, email a 6-digit code     │
 │ game.js the runner           │   POST verify        │ check code, return player + token    │
 │ api.js  requests + offline   │ ───────────────────► │                                      │
 │         queue (localStorage) │   POST ticket / run  │ need token; +3 runs / save score     │
 │                              │ ───────────────────► │ on a win: email claim card (PNG)     │
 │ localStorage: player, token  │   GET leaderboard    │ top 10, first name + last initial    │
 └──────────────────────────────┘ ◄─────────────────── └──────────────────────────────────────┘
```

- **Email verification:** sign-up emails a 6-digit code, which is kept for 10 minutes in Apps Script's `CacheService`. A correct code returns a private **token** for that player. Tickets, runs and resends without a matching token are refused.
- **Offline-safe:** tickets and runs carry a random `ticketId` or `runId`. If a request fails, it waits in a queue in `localStorage` and is retried. The Sheet ignores ids it has already seen, so a retry never counts twice.
- **Claim card:** the browser draws the card (1080 × 1350, Instagram size) and sends it with the winning run. The Sheet emails it with the card inline and attached.
- **Requests use `text/plain` JSON**, which keeps them "simple" requests that Apps Script accepts without a CORS preflight.

## Customising the game

**Difficulty.** Change `CFG` at the top of [`js/game.js`](js/game.js), which is explained line by line in its comments, and `WIN_SCORE` in `config.js` and `Code.gs`.

**Pixel art.** Every sprite in [`js/art.js`](js/art.js) is a list of text rows, one character per pixel, with colours taken from `PAL`:

```js
const BELL = [
  '......kkkk......',   // '.' is transparent, 'k' is the dark outline
  '.....kg..gk.....',   // 'g' is gold
  ...
];
```

Keep every row the same width; the browser console warns if one isn't. To recolour a sprite, pass a colour map: `sprite(BELL, { t: '#3d6fc0' })`.

**Adding an obstacle.**
1. Draw it in `art.js` and add it to `window.MR`.
2. In `game.js`, add it to the `list` in `spawn()` with its size, then draw it in `draw()`.
3. Add a card to the cast `<template id="castTpl">` in `index.html` and a case in `castFrames()` in `app.js`.

**Text and story.** All wording is in `index.html`. Kala Didi's cheers are `LINES` in `game.js`. Email wording is in `Code.gs`.

**Look.** Colours and fonts are CSS variables at the top of [`css/style.css`](css/style.css).

## Testing

```bash
npm test
```

This runs [`tests/backend.test.js`](tests/backend.test.js), which loads `Code.gs` with in-memory stand-ins for SpreadsheetApp, CacheService and MailApp and walks the full player journey: sign-up, wrong and right code, forged token, tickets, retries, the win email, run limits, resend limits, email quota and the leaderboard.

It also runs [`tests/api.test.js`](tests/api.test.js) against isolated fetch,
storage and timer fakes. These regression tests cover HTTP access errors, HTML
replies, timeouts, rejected saves, retry on startup, concurrent writes, session
recovery and demo compatibility. Neither suite sends real emails or scores.

**Run it after every change to `Code.gs`.**

For the front end, run `npm start` and play through in demo mode (code `123456`) on a laptop and on a phone. Chrome DevTools' device mode is fine for the phone check.

## Troubleshooting

### Sign-in says the service is inaccessible, or cannot connect

The website and the Google Apps Script web app are deployed separately. Merging
frontend changes does **not** change the Apps Script deployment's permissions.
Google may return an access-denied page, redirect to sign-in, or hide the failure
from the browser through CORS. None of these proves that the player's connection
or email address is wrong.

![Sign-in service access error in a local test with a simulated HTTP 403 response](docs/screenshots/signin-service-error.jpg)

The account that owns the Sheet and script must check the following:

1. In the Sheet, open **Extensions → Apps Script → Deploy → Manage deployments**.
2. Edit the intended **Web app** deployment. Set **Execute as: Me** and **Who has
   access: Anyone**, if permitted by the Google account's organization policy.
3. Complete the script's spreadsheet and email authorization. If code changed,
   deploy a **New version** of that deployment.
4. Open its `/exec` URL in a signed-out/private browser. Expect JSON containing
   `"ok":true`, `"service":"Mitti Run"`, and `emailsLeftToday`. An HTML page or a
   Google sign-in screen means the public web app is not ready.
5. Make sure `SHEET_URL` in `js/config.js` is that exact `/exec` URL. If the URL
   changed, update the setting and redeploy the website on Vercel.
6. Test with an approved email address: request a code, verify it, and check the
   player row in the Sheet. Keep the **Sheet itself private**.

### Progress is waiting to be saved

Pending tickets and runs stay on the device until the server acknowledges them.
The site retries on opening the page, returning to it, reconnecting, and every
30 seconds while it is open. **Retry saving** runs the queue immediately. Keep
the page and its site data until progress is confirmed; clearing browser storage
removes unsent runs. A server rejection stays visible instead of being silently
discarded. If the session was rejected, use **Sign in again**, verify the same
email, and retry. Other players on a shared device can still sync their own runs.

When the live leaderboard cannot load, it explicitly says it is unavailable;
any displayed fallback scores belong to the current device, not all players.

![Pending progress and retry control on a phone-sized local test screen](docs/screenshots/progress-sync.jpg)

| Problem | Fix |
|---|---|
| "Couldn't reach the server" at sign-up | Check `SHEET_URL` in `config.js` ends in `/exec` and the deployment's access is **Anyone**. Open the URL in a browser; it should show `"ok":true`. |
| Code emails don't arrive | Check spam. Open the Web app URL and look at `emailsLeftToday`. On free Gmail the limit is about 100 a day. |
| Changes to `Code.gs` don't take effect | Use **Manage deployments → Edit → New version**. Saving the script alone doesn't update the live Web app. |
| "We can't send emails right now" | The daily email limit is used up. It resets after 24 hours; use a Workspace account for more. |
| Game looks blurry | The game canvas uses `image-rendering: pixelated`. Make sure no browser zoom extension overrides it. |
| Stuck on someone else's progress on a shared device | Tap **Next player on this device**, or clear the site's data in the browser. |

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for the code tour, conventions and the checklist before opening a pull request.

## Credits

- **Game, art and code:** built for AkshayKala by the AkshayKala team.
- **Physics:** modelled on Chrome's offline Dino game. All art, characters and code here are original.
- **AkshayKala:** handcrafted, sustainable accessories that empower artisans. [akshaykala.in](https://akshaykala.in) · [@akshaykala_](https://www.instagram.com/akshaykala_/)

## License

[MIT](LICENSE) © AkshayKala. You're free to use, change and share this code; keep the license notice.
The AkshayKala name, logo and brand belong to AkshayKala and aren't covered by the code license.
