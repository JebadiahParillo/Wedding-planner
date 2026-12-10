---
summary: Architecture for the Wedding Planner MVP, a no-build offline web app on the iPhone home screen, served from a Cloudflare Worker that also runs live sync, data in the phone's localStorage.
---
# Architecture: Wedding Planner

- From: [docs/brief.md](brief.md) and [docs/pitches/mvp.md](pitches/mvp.md)
  (with guest categories from PR #4)
- Verified on: 2026-12-09 (see the table at the end)
- Designed for the one-day bet, not the five-year version. Words:
  [GLOSSARY.md](../GLOSSARY.md). Decisions: [docs/adr/](adr/).

## Shape of the system

One static web app, one process (the page), plus a service worker so it opens
offline. For live sync, a Cloudflare Worker keeps one encrypted copy of the
plan per Couple ([ADR 0004](adr/0004-live-sync-through-a-durable-object-per-plan.md));
it never sees a guest's name. The same Worker serves the app files
([ADR 0005](adr/0005-host-the-app-on-the-cloudflare-worker.md)); the old
GitHub Pages copy only points to it.

```mermaid
flowchart LR
  couple([Couple on iPhone]) --> ui["App page<br/>floor plan, people panel, sheets<br/>owns: what is on screen, drag"]
  ui --> plan["Plan module<br/>owns: guests, tables, seats,<br/>categories, counts, the file format"]
  ui --> store[("Phone storage<br/>localStorage: the plan<br/>and the previous plan")]
  ui <--> os["iOS share sheet<br/>and Files picker<br/>owns: moving plan files"]
  sw["Service worker<br/>owns: offline copy of the app"] -. serves app files .-> ui
  worker -- app files --> sw
  pages["GitHub Pages (old address)<br/>only says the app has moved"]
  ui <--> syncmod["Sync module (sync.js)<br/>owns: sync link, encryption,<br/>push and pull"]
  syncmod <--> worker["Cloudflare Worker + Durable Object<br/>one per plan: rev + encrypted plan<br/>also serves the app files"]
```

- **App page** (`index.html` + ES modules): draws the floor plan and the
  people panel, handles drag, menus and sheets, autosaves after each change.
  Holds no rules of its own; it asks the plan module.
- **Plan module** (`plan.js`): pure functions over a plain plan object. All
  the rules live here: seat a guest, move, unseat, backup guests, counts,
  categories, paste a list, and turning a plan into a plan file and back
  (with the format version check). No DOM, no storage, so Node can test it.
- **Phone storage**: `localStorage` on the app's own origin, holding the
  current plan and the previous plan (kept when "Open plan" replaces it).
- **iOS share sheet and Files picker**: the only way a plan leaves or enters
  the phone. Out: `navigator.share({ files })`, falling back to a download.
  In: `<input type="file">` behind "Open plan".
- **Sync module** (`sync.js`): makes the **Sync link** (plan id and AES-GCM
  key after `#`), encrypts the plan before it leaves the phone, and runs one
  push or pull, and `watchPlan` keeps a WebSocket open while the app is,
  which hears each new revision so the phone pulls straight away (#25). When the other phone pushed first, it merges the two with
  `mergePlans(base, mine, theirs)` from `plan.js`, where base is the plan as
  both phones last agreed on it. No DOM and no storage; `main.js` keeps `wp.sync` and calls it.
- **Cloudflare Worker** (`server/worker.js`): `/sync/<id>` goes to that
  plan's Durable Object, which keeps `{ rev, data, tokenHash }`, refuses a
  push made on an old revision, and refuses a push or delete without the
  plan's write token (derived from the key, so only a phone with the
  **Sync link** has it); and tells open phones `{ rev }` after each push over
  WebSockets on Cloudflare's hibernation API, so a quiet socket costs nothing; everything else is the app's files. `scripts/serve.js`
  runs the same code locally with plans in memory, and does the WebSocket
  handshake itself.
- **Service worker** (`sw.js`) and **GitHub Pages**: Pages serves the files
  once; the worker caches them so the home-screen app opens in airplane mode.

## Stack

Most boring thing that fits a one-day build: plain files, no build step, no
framework, no runtime dependencies. See [ADR 0001](adr/0001-no-build-web-app-on-github-pages.md).

| Part | Choice | Why | Rejected |
| ---- | ------ | --- | -------- |
| App page | HTML, CSS, vanilla JavaScript ES modules, no build | Safari runs it as written; nothing to install or break; three screens don't need a framework | Preact + htm from a vendored file (a library to learn for little gain); Vite + React or Svelte (a build step and a toolchain for a one-day app) |
| Floor plan drawing | One SVG with a `viewBox` sized to the grid | Scales 20 tables to any screen in either orientation; crisp text; each table and seat is an element to hit-test; pinch-zoom later is a `viewBox` change | Canvas (own hit-testing and text, blurry scaling); absolutely placed divs (scaling by hand) |
| Drag | Pointer Events, `setPointerCapture`, `touch-action: none` on drag handles, hit-test with `document.elementFromPoint` | One code path for finger and mouse; iOS Safari 13.2+; no long-press delay. See [ADR 0003](adr/0003-pointer-events-for-drag.md) | HTML5 drag and drop (iPhone only from iOS 15, long-press start, no control over the ghost); a drag library (a dependency for ~80 lines) |
| Floor plan zoom | − and + buttons scale the SVG to 1, 1.5, 2.25 or 3.4 times the space and let it scroll; kept in `localStorage` `wp.zoom` | Guest names beside each Seat (Jeb, 2026-12-09) need more room than a phone screen gives 20 Tables; buttons work the same on every platform | Pinch-zoom (pointer maths for two fingers; may follow) |
| Seating fallback | Tap a name, then tap a table | The pitch's alternative 2 if the spike fails | |
| Storage | `localStorage`, one JSON string per key | The whole plan is a few tens of KB at 150 guests; synchronous, so autosave is one line and there are no half-written states. See [ADR 0002](adr/0002-one-plan-document-in-localstorage.md) | IndexedDB (async, more code, no gain at this size); a sync service (no server, per the brief) |
| Plan file | The same plan JSON wrapped with `format` and `version`, named `seating-plan-YYYY-MM-DD.json` | One format for storage and sharing; readable in any text app if something goes wrong | A custom extension like `.weddingplan` (may be greyed out in the iOS picker, unconfirmed); zip or binary |
| Offline | Hand-written service worker, precache the app files, network-first (an online phone always gets the newest deploy; the cache answers offline), cache name carries the version. Changed from cache-first on 2026-12-09: phones kept showing the old app after a deploy | ~40 lines; nothing to configure | Workbox (a build tool and a dependency) |
| Logic tests | `node --test` (built into Node 22) on `plan.js` | No dependency; stable since Node 20 | Vitest or Jest (dependencies for what Node already does) |
| End-to-end tests | Playwright projects: iPhone 13 (WebKit, touch), Pixel 7 (Chromium, touch), Desktop Chrome, Desktop Firefox, Desktop Safari (WebKit) | Every platform the Couple might use (Android and desktop added by Jeb, 2026-12-09); the one dev dependency | No e2e (drag and offline would only be tested by hand) |
| Desktop input | Same Pointer Events path for the mouse; Tab focuses Tables and name chips, Enter or Space opens their sheet, Escape closes sheets; the Guest sheet's Table picker seats a Guest without dragging | Mac and PC use, and a keyboard path for anyone who can't drag | |
| Host | The Cloudflare Worker that runs live sync, serving `app/` as static files ([ADR 0005](adr/0005-host-the-app-on-the-cloudflare-worker.md)); deployed by GitHub Actions on `main` | One address for the app and sync, so no CORS and the CSP stays `'self'`; free | GitHub Pages (the MVP's host; sync would be a second origin) |

## Data

One **plan** per phone. Seating is stored once, on the table's seats; a
guest's table is worked out from that, so a guest can never be in two seats.

```
Plan      { version: 2, updatedAt, lastExportedAt,
            categories: [Category], guests: [Guest], tables: [Table],
            roomFeatures: [RoomFeature] }
RoomFeature { id, name, x, y, width, height }       x, y: its top left corner; all whole grid cells
Category  { id, name, colour }                       colour: "#rrggbb"
Guest     { id, name, rsvp: "invited"|"yes"|"no", categoryId | null }
Table     { id, name, x, y, shape, turn, seats: [Seat] }
                                 x, y: grid cells (centre); seat count = seats.length
                                 shape: "round"|"long"|"square"|"head"; turn: 0|45|90|135
Seat      { guestId | null, backupId | null }
```

Rules the plan module enforces (and tests):

- IDs are random strings, so two guests can share a name.
- Seating a guest takes them out of any other seat. Dropping on a table takes
  its first empty seat; a full table refuses. Dropping on a taken seat swaps
  the two guests if the dragged one came from a seat, otherwise the seat's
  guest goes back to unseated.
- A table's shape only changes where its seats are drawn: seat 3 stays
  seat 3, with the same guest. `seatSpots` gives each seat's spot from the
  table's centre (round: a ring that widens past 12 seats so seats never
  overlap; long: facing pairs down both sides, none on the ends; square:
  one per side in turn; head table: along the back only, facing the room),
  `tableTop` the table's own size and `tableSize` its footprint with seats.
  Long and head tables grow longer with more seats. A table turns in 45°
  steps (180° looks like 0°, so it wraps); `seatSpots` and `tableSize` turn
  with it, and main.js turns only the outline, so the labels stay upright.
  Seats are still hit by `elementFromPoint`, so dropping needs no maths. "Add table" puts a new
  table where no footprint touches it; dragging may overlap tables.
- A room feature (dance floor, stage, bar…) holds no seats and is drawn
  behind the tables. A new one is a 6 by 4 "Dance floor" at the left, below
  every table and room feature; it moves like a table, snapping to whole
  grid cells, and is 1 to 40 cells each way. "Add table" keeps clear of
  room features as well as tables.
- Tables sit on whole grid cells. A table has 1 to 20 seats; more seats are
  added at the end, and fewer removes empty seats from the end, refusing
  while a guest sits in one.
- Deleting a guest empties their seat and clears them as anyone's backup.
  Deleting a table unseats its guests. Deleting a category leaves its guests
  uncategorised.
- A seat whose guest has said **no** shows its backup guest instead and
  flags the table. A backup guest stands in only while unseated and not a
  "no" themselves, and is the backup for one seat at most, so nobody shows
  in two places. A guest is never their own seat's backup: seating a
  backup guest in that seat clears the backup.
- "Restore previous plan" swaps the plan and the previous plan, so a second
  restore undoes the first.
- Counts per table: **confirmed** = seats whose shown guest said yes;
  **invited** = seats with a shown guest, whatever their RSVP; both "out
  of" the seat count. The guest list is a working list: everyone on it counts
  as invited until their RSVP changes (Jeb, 2026-12-09).

Where it lives, all in `localStorage` on the app's origin (one per address, which is why moving host is done by **Plan file**):

| Key | Holds |
| --- | ----- |
| `wp.plan` | the current plan, written after every change |
| `wp.previous` | the plan as it was before the last "Open plan", "Join sync", or a sync that merged in the other phone's edits |
| `wp.sync` | `{ id, key, rev, base, dirty, waiting, syncedAt }` while sync is on: the plan's id and key, the last revision seen, the plan at that revision (the base for a merge), whether this phone has changes to push and how many, and when it last synced |

On the Worker, each plan's Durable Object stores `{ rev, data }`, where
`data` is `base64url(iv).base64url(AES-GCM ciphertext)` of the plan JSON.

A **plan file** is `{ "format": "wedding-plan", "version": 2, "savedAt": …, "plan": {…} }`.
Opening a file with a newer version, or that isn't a plan file, is refused
with a message and changes nothing. `upgradePlan` brings an older plan up to
date when it is opened, loaded from `wp.plan` or restored: a version 1 table
becomes round and unturned, a plan gets an empty list of room features,
and nothing else changes. An app still on version 1 refuses a
version 2 file and says to update the app.

## Outside services

No accounts. The one key is the deploy's Cloudflare API token, kept as a
repository Actions secret. The design leans on the platform and the host.

| Service | Used for | Limits and cost | Sandbox? | Verified |
| ------- | -------- | --------------- | -------- | -------- |
| GitHub Pages | Serving the app files over HTTPS | Free for public repos only; private needs a paid plan. 1 GB site, 100 GB/month soft bandwidth, 10 builds/hour | `npm run serve` serves any branch locally | 2026-12-09 |
| Cloudflare Workers + Durable Objects | Live sync, and the app files | Free plan: 100,000 requests/day, 100,000 rows written/day, 5 GB stored; static files free and unlimited. Over a limit, requests fail; nothing is charged | `npm run serve` (plans in memory); `wrangler dev` for the real runtime | 2026-12-09 |
| iOS Safari, home-screen app | Running the app, offline, full screen | Free | Playwright WebKit with iPhone 13 emulation; the real check is Jeb's iPhone | 2026-12-09 |
| iOS share sheet (Web Share) | Sending a plan file | Needs a tap (user gesture). Whether iOS accepts a `.json` file is unconfirmed; the app checks `navigator.canShare` and falls back to a download | Desktop Safari or the iPhone | 2026-12-09 |
| iOS Files picker | "Open plan" | `accept` is only partly supported on iOS; we use `.json,application/json` and drop `accept` if the spike shows files greyed out | The iPhone | 2026-12-09 |
| Playwright (Apache-2.0), Node (MIT) | Tests only, never shipped | Free | n/a | 2026-12-09 |

## Seams and the done check

- **Plan module**: its exported functions are the seam. Unit tests with
  `node --test 'tests/*.test.js'` call them with plain objects; this is where the rules
  above are proved, including file round trip and version refusal.
- **App page**: the same Playwright tests run as an iPhone, an Android phone
  and desktop Chrome, Firefox and Safari (`playwright.config.js`); cloud
  sessions run only the Chromium projects. The iPhone run is the page itself, driven by Playwright WebKit as an iPhone
  (touch, 390×664). Storage and the share sheet are the only things stubbed:
  `navigator.share` is replaced so the test can catch the file.
- **Service worker**: in WebKit, Playwright checks the worker controls the
  page and has every app file cached. Playwright's WebKit can't reload
  offline through a service worker ("internal error", seen in CI on PR #6),
  so the offline reload itself runs in Chromium at the same iPhone size
  (tests tagged `@chromium`). The real offline check is Jeb's iPhone.
- **Walking skeleton, end to end**: one Playwright test that loads the app,
  pastes three guests into a category, adds a table, drags a guest onto it,
  sees "0/8 · 1/8", reloads and finds them still seated, exports a file,
  clears storage, opens the file and finds the same plan, then goes offline
  and reloads. Command (phase 4 wraps it in `scripts/check`):

  ```
  node --test 'tests/*.test.js' && npx playwright test
  ```

- **Not provable in CI**: drag feel on a real finger, 20 tables legible,
  share sheet and Files picker, home-screen install. These are the spikes and
  the "done means" check on Jeb's iPhone.

## Secrets and risk

- **Secrets**: no keys, tokens or accounts in the app. The Pages deploy uses
  the repo's built-in `GITHUB_TOKEN` with `pages: write` only. The Cloudflare
  deploy uses the Actions secrets `CLOUDFLARE_API_TOKEN` ("Edit Cloudflare
  Workers" template, one account) and `CLOUDFLARE_ACCOUNT_ID`. A plan's sync
  key lives only in its **Sync link** and on the phones.
- **Money**: none can be spent; the Cloudflare account is on the free plan,
  where going over a limit fails requests instead of charging.
- **What a bug could cost**: the guest list. Guards:
  - autosave after every change, in one synchronous write;
  - "Open plan" asks first and keeps the old plan in `wp.previous`, with
    "Restore previous plan" in the menu;
  - a bad or newer file is refused before anything is touched;
  - the menu shows when the plan was last shared, as a nudge to export.
- **Privacy**: guest names never leave the phone except in a file the couple
  sends, or encrypted for sync with a key the server never sees. No analytics, fonts, CDNs or third-party scripts (also needed for
  offline); a Content-Security-Policy meta tag limits the page to its own
  origin. The app's code and URL are public; the data is not.
- **Stale app after an update**: the cache name carries the deployed commit,
  so a new deploy installs a new cache and drops the old one on the next
  launch.

## Deploy

- **Where**: the Cloudflare Worker, `https://wedding-planner.weddingplannerjs.workers.dev/`
  ([ADR 0005](adr/0005-host-the-app-on-the-cloudflare-worker.md)). All paths
  in the app are relative; the manifest's `start_url` and `scope` are `./`,
  and the worker at `app/sw.js` controls the whole app.
- **How**: on push to `main`, `.github/workflows/worker.yml` runs the
  checks, writes the commit SHA into `sw.js`'s cache name, and runs
  `wrangler deploy` (`cloudflare/wrangler-action@v4`, config in
  `wrangler.jsonc`). No build step.
- **Old address**: `.github/workflows/pages.yml` still publishes `app/` to
  `https://jebadiahparillo.github.io/Wedding-planner/`, where the app shows
  "The app has moved" with the new address and hides sync. Delete the
  workflow once both phones have moved.
- **Roll back**: revert the commit on `main` and push; the workflow deploys
  the previous files under a new cache name. Phones pick it up on the next
  launch with a connection. The plan in storage is untouched, and the format
  version means an older app refuses a newer file rather than mangling it.

## Verified on 2026-12-09

| Fact | Source | Result |
| ---- | ---- | ------ |
| Pages on the free plan needs a public repo; private needs Pro or higher | [GitHub plans](https://docs.github.com/en/get-started/learning-about-github/githubs-plans) | Confirmed. Jeb decided 2026-12-09 to make the repo public |
| Pages limits: 1 GB site, 100 GB/month soft, 10 builds/hour | [Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) | Confirmed; far above need |
| `github.io` sites are served over HTTPS | [Securing Pages with HTTPS](https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https) | Confirmed (service workers need it) |
| Pointer Events in iOS Safari | [caniuse: pointer](https://caniuse.com/pointer) | Confirmed from 13.2 |
| `touch-action` in iOS Safari | [web-features: touch-action](https://web-platform-dx.github.io/web-features-explorer/features/touch-action) | Confirmed, Baseline widely available |
| HTML5 drag and drop on iPhone | [caniuse: dragndrop](https://caniuse.com/dragndrop), [WebKit 223596](https://bugs.webkit.org/show_bug.cgi?id=223596) | Only from iOS 15, and reliability unclear. Chose Pointer Events |
| Service workers on iOS | [caniuse: serviceworkers](https://caniuse.com/serviceworkers), [firt.dev PWA notes](https://firt.dev/notes/pwa-ios/) | Confirmed from 11.3 |
| Manifest icons on iOS | [firt.dev PWA notes](https://firt.dev/notes/pwa-ios/) | From iOS 15.4; ship `apple-touch-icon` too, it's harmless |
| Home-screen apps exempt from the 7-day storage cap | [WebKit tracking prevention](https://webkit.org/tracking-prevention/) | Confirmed |
| `navigator.storage.persist()` | [WebKit storage policy](https://webkit.org/blog/14403/updates-to-storage-policy/) | Safari 17; granted more readily for home-screen apps. Called best-effort, not relied on |
| `localStorage` quota about 5 MB | not confirmed from a primary source | Unconfirmed, so not relied on: the plan is ~50 KB; a failed write shows an error |
| Web Share with files, `canShare` | [caniuse: canShare files](https://caniuse.com/mdn-api_navigator_canshare_data_files_parameter), [MDN share](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share) | Confirmed from iOS 14; needs a user tap |
| Safari accepts a `.json` file in the share sheet | [web.dev Web Share](https://web.dev/articles/web-share) lists types for Chromium only | Unconfirmed: `canShare` check plus download fallback; spike on the iPhone |
| `accept` on `<input type="file">` in iOS | [caniuse: input-file-accept](https://caniuse.com/input-file-accept) | Partial support; spike on the iPhone |
| `<a download>` in iOS Safari | [caniuse: download](https://caniuse.com/download) | From iOS 13; behaviour in standalone mode unconfirmed (it is the fallback only) |
| Android Chrome and desktop Firefox share a `.json` file | [web.dev Web Share](https://web.dev/articles/web-share) (Chromium's allowed types); Firefox desktop has no `navigator.share` | Not relied on: `canShare` is checked and the app falls back to a download, which works on both; check on a real Android phone |
| Playwright `iPhone 13` runs WebKit with touch | local `playwright` device registry | Confirmed: `defaultBrowserType: 'webkit'`, `hasTouch: true` |
| `node --test` stable | [Node test runner](https://nodejs.org/api/test.html) | Stable since Node 20 |
