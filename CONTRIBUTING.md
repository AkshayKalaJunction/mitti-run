# Contributing to Mitti Run

Thanks for helping. This guide gets you from a fresh clone to a safe pull request.

## Setup

```bash
git clone https://github.com/AkshayKalaJunction/mitti-run.git
cd mitti-run
npm start        # http://localhost:8000, demo mode, verify with code 123456
npm test         # backend tests, no dependencies
```

There's nothing to install. You need Node 18+, or `python -m http.server` instead of `npm start`.

## Code tour (read in this order)

| File | What to know |
|---|---|
| `js/config.js` | The only settings file. Keep it free of secrets; it's served to every visitor. |
| `index.html` | One page. Each `<section class="screen" data-screen="…">` is a step. The cast cards live once in `<template id="castTpl">`. |
| `js/app.js` | `show(name)` switches screens. `route()` decides the next screen from the player's state. Player state is kept in `localStorage` under `mr_player`. |
| `js/game.js` | `createGame(canvas, hooks, opts)` returns `press / release / reset / destroy`. Physics constants are in `CFG`. The victory scene timeline is in `CS`. |
| `js/art.js` | Sprites as text grids (one character per pixel, colours from `PAL`). Zone backgrounds are drawn with rectangles. |
| `js/api.js` | Every server call. Writes that fail are queued in `localStorage` and retried. Sign-up and verify are never queued. |
| `apps-script/Code.gs` | The backend. Runs inside Google Apps Script, not Node. Tested with fake services in `tests/backend.test.js`. |

## Conventions

- **No build step and no dependencies.** Plain ES2019+ that runs directly in the browser. Each file is an IIFE that adds to `window.MR`.
- **Keep the look:** white background, `#535353` ink, Courier New. Colour belongs to the pixel art only.
- **Write for players:** short, plain sentences. Errors say what happened and what to do next.
- **Accessibility:** buttons are `<button>`, inputs have labels, focus stays visible, and animations respect `prefers-reduced-motion`.
- **Privacy:** never show full emails or full names publicly. The leaderboard shows first name plus last initial. Don't log personal data to the console.
- **Rules live on the server.** Anything that decides a prize (runs per ticket, win score, one win per email) must be enforced in `Code.gs`, not only in the browser.

## If you change…

| You changed | Also do |
|---|---|
| `WIN_SCORE` or `RUNS_PER_TICKET` | Change both `js/config.js` **and** `apps-script/Code.gs`. |
| `Code.gs` | Run `npm test`, paste the new code into Apps Script, and deploy a **new version** of the existing deployment so the URL stays the same. |
| Sheet columns (`PLAYER_HEADERS`) | Add new columns at the **end** only. Existing live sheets rely on column positions. |
| A sprite | Keep every row the same width and check the browser console for warnings. |
| Any screen | Test at about 390px (phone) and 1280px wide. Make sure there's no sideways scrolling. |

## Before opening a pull request

- [ ] `npm test` passes
- [ ] Played through in demo mode: sign up, code `123456`, pay, follow, story, 3 runs, and the result screen
- [ ] Checked on a phone-sized screen
- [ ] No errors in the browser console
- [ ] `js/config.js` has no real secrets, and `SHEET_URL` matches what you intended to commit
- [ ] Updated `README.md` if setup or stall steps changed, and the screenshots if screens changed visibly
