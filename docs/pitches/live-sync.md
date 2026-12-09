---
summary: Pitch for live sync of one Plan between the Couple's phones, end-to-end encrypted, through a free Cloudflare Worker, with no accounts.
---
# Pitch: Live sync between the Couple's phones

- Budget: big batch, up to 5 scopes; 2 sessions per scope; Cloudflare free plan only (no card)
- Shaped by: Claude for Jeb, 2026-12-09 (not yet bet). Jeb chose to shape
  sync now over staying on Pages; options in [docs/research/hosting.md](../research/hosting.md)
- Tracker: [#20](https://github.com/JebadiahParillo/Wedding-planner/issues/20), scopes #21 to #25
- Changes the brief: "No server holds data" and "Live sync between phones"
  were constraints and non-goals of the MVP ([docs/brief.md](../brief.md)).
  This pitch keeps the spirit of the first: a server holds the **Plan**, but
  only encrypted, and cannot read a **Guest**'s name.

## Problem

Both people in the **Couple** plan, but only one phone holds the main **Plan**.
Today Jeb makes a change, shares a **Plan file**, and their partner opens it,
which replaces her **Plan** with Jeb's. Anything she changed since her last file
is lost, kept only as the **Previous plan**. So they take turns, or one of them
stops editing, and every RSVP that comes in needs a file passed across. The
brief's success test is that she keeps using it; a plan that silently loses
her edits fails it.

## Solution

### Shape of it

```
phone A (app, offline-first)                         phone B
  localStorage: plan, base, queue                       same
        |  push: {rev, encrypted plan}                    ^
        v                                                 |
  Cloudflare Worker  --->  Durable Object for this Plan  --+  "rev 42 is out"
  (also serves app/)       stores {rev, ciphertext} only     over a WebSocket
```

- **One Durable Object per Plan** holds the latest revision number and the
  encrypted **Plan**, nothing else. It is the server copy of [ADR 0002](../adr/0002-one-plan-document-in-localstorage.md)'s
  one plan document. It accepts a push only if it names the current revision,
  and tells every connected phone when the revision moves.
- **The phone stays offline-first.** It saves to `localStorage` after every
  change as now, and pushes when it has a connection (on change, on open, on
  coming back to the app). No connection: it keeps working and pushes later.
- **Merging is a pure function in `plan.js`:** `mergePlans(base, mine, theirs)`.
  When a push is refused because the other phone got there first, the phone
  pulls, merges, and pushes again. The rule, per **Guest**, **Table**,
  **Seat** and **Category**:
  - changed on one phone only: that change wins;
  - changed on both: the change already on the server wins (it was there
    first), and the app says "Your partner also changed Table 3; their
    change was kept";
  - deleted on one phone, edited on the other: the delete wins;
  - then the plan's own rules are reapplied, so a **Guest** seated in two
    places by two phones keeps one **Seat** and comes out of the other.
- **End-to-end encrypted.** The phone encrypts the **Plan** with AES-GCM
  through the browser's WebCrypto before it leaves, using a key that only the
  two phones hold. The Worker sees a plan id, a revision number and bytes.
  No library: WebCrypto is built into every browser the app supports.

### No accounts: a sync link

```
Menu
  [Turn on sync]  ->  makes plan id + key, uploads the Plan
                      -> "Sync link" sheet: [Share link] [Copy]
  [Join sync]     ->  paste the link -> "This replaces your Plan with the
                      shared one. Your current Plan is kept as the Previous
                      plan." [Join] -> pulls, decrypts, done
  Sync status line:   "Synced 2 min ago" | "Offline, 3 changes waiting"
  [Stop sync on this phone]
  [New sync link]     ->  new id and key, old link stops working
```

The **Sync link** carries the plan id and the key in the part of the address
after `#`, which browsers never send to a server. Anyone holding it can read
and edit the **Plan**, so it is treated like a house key: shared once, through
the share sheet, between the two phones. "New sync link" replaces a leaked one.

### Moving to Cloudflare

Sync needs a server, so the app moves to a Cloudflare Worker that serves
`app/` as static files (free and unlimited) and the sync endpoint beside it,
from the same address. One new folder, `server/`, holds the Worker and
Durable Object, tested with the same `node --test`. The deploy moves from
`pages.yml` to a GitHub Actions job running `wrangler deploy`. `wrangler` is a
dev dependency of the repo; `app/` still has no dependencies, and the CSP
allows only its own origin, which now includes the sync endpoint.

### Scopes, riskiest first

1. **Spike, then the thin slice.** Spike first: does an iPhone home-screen
   app keep a WebSocket to a Worker, and does a pasted link survive into the
   home-screen app's own storage (it does not share Safari's)? Then the
   thinnest end-to-end sync: Worker + Durable Object, push and pull a whole
   unencrypted test plan with the revision check, deployed on a
   `workers.dev` preview address. Done check: an e2e with two browser
   contexts, a change in one shows up in the other. (Built with the
   encryption and a bare Turn on / Join sync from scope 3 pulled in, so no
   guest name ever reaches the server unencrypted.)
2. **Merge.** `mergePlans` and the reapplied rules in `plan.js`, with the
   clash message. This is where wrong behaviour would cost a guest list, so
   it gets the most unit tests: both phones seat the same **Guest** in
   different **Tables**; one deletes a **Table** the other filled; both rename
   the same **Guest**; one sets RSVP no while the other sets a **Backup guest**.
3. **Encryption and the sync link.** WebCrypto key and id, encrypt before
   push, Turn on / Join / Stop / New sync link, the sync status line. Done
   check: unit test that the Worker's stored bytes contain no guest name; e2e
   joins a second context by pasting the link.
4. **Move the app to Cloudflare.** Deploy workflow, cache-name step, the new
   address in README and docs, and a banner on the Pages site pointing to it.
   Both phones move by **Plan file** once. Done check: the deployed address
   opens offline and syncs on two real phones.
5. **Live updates.** WebSocket push of "revision moved" so the other phone
   updates while open, instead of on next open or change. Cut first if
   over budget: pulling on open and on return to the app is enough to stop
   lost edits.

## Rabbit holes

- **Home-screen storage is separate from Safari's on iPhone.** A sync link
  tapped in Messages opens Safari, not the installed app. → Join is by
  pasting the link inside the app, not by tapping it. Spike in scope 1.
- **WebSockets in a backgrounded iPhone app** are cut when the app sleeps. →
  Never rely on them: the phone pulls on open and on return to the app;
  scope 5 is a nicety and cuttable.
- **Merge mistakes lose guests silently.** → `mergePlans` is pure, in
  `plan.js`, test-first, and the **Previous plan** is kept before any merge
  that changes something the phone hadn't seen, so "Restore previous plan"
  still undoes a bad one.
- **Lost key.** Both phones lose the link and the app is deleted: the server
  copy can't be read by anyone. → Accepted; the **Plan file** stays as the
  manual backup and the menu still nudges to share one.
- **Free plan limits.** Two phones make a few hundred pushes a day against
  100,000 requests and 100,000 rows written per day; a **Plan** is tens of KB
  against an 8 MB row limit. → No risk at this size. Going over fails
  requests rather than charging: the phone shows "Offline" and retries.
- **Plan version.** Sync needs no field in the **Plan** itself, but **Table
  shapes** ([table-shapes.md](table-shapes.md)) takes the **Plan** to version 2.
  → Whichever is bet second adds to the same version bump if both land
  before a release; otherwise version 3.
- **Who can reach the Worker.** Anyone can call it with a made-up plan id. →
  Plan ids are 128-bit random; a push must also carry an HMAC of the
  ciphertext made with a key derived from the sync key, so only a phone with
  the link can overwrite a **Plan**. Unknown ids get 404, and a rate limit per
  address keeps the free plan from being used up.

## No-gos

- Accounts, sign-in, email or passwords.
- More than one **Plan** per phone, or sharing with anyone but the **Couple**
  (planners, family, guests).
- Seeing who changed what, a history, or undo beyond the **Previous plan**.
- Real-time cursors or "your partner is editing" signals.
- Guest-facing seat lookup (a later pitch; it would use the same Worker).
- Paying for anything. If the free plan isn't enough, that's a reshape.
- Replacing the **Plan file**: it stays, for backups and for a phone without
  sync.

## Done means

- `scripts/check` green, including the merge tests and a two-context e2e.
- On both phones, after the deploy to Cloudflare: each edits while offline,
  both come back online, and both phones end with both sets of edits (or
  the clash message where they collided), with nothing lost.
- The Worker's storage, inspected with `wrangler`, holds no readable name.

## Bet

- Decision: bet by Jeb, 2026-12-09: live sync goes first, before
  [Table shapes](table-shapes.md).
- Budget: 5 scopes; sequence: spike and thin slice, merge, encryption and
  sync link, move the app, live updates.
- Circuit breaker: done means the checks above; trips if a sixth scope is
  needed, a scope is still uphill after 2 sessions, the iPhone spike fails
  (then reshape around pull-only sync), or the free plan isn't enough.
- Spikes: home-screen app storage and pasted links; WebSocket in a
  home-screen app (scope 1).
- Lead times: before scope 1 deploys, Jeb makes a free Cloudflare account
  and adds two repository Actions secrets: `CLOUDFLARE_API_TOKEN` (an
  account API token from the "Edit Cloudflare Workers" template, limited to
  that one account) and `CLOUDFLARE_ACCOUNT_ID`. The deploy uses
  `cloudflare/wrangler-action@v4` with them. Durable Objects need no
  permission beyond that template; D1 isn't used. Builds after PR #13 merges.

## Sources (read 2026-12-09)

- [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing):
  free plan 100,000 requests, 13,000 GB-s, 5 million rows read and 100,000
  written per day, 5 GB stored; incoming WebSocket messages count 20:1;
  hibernating objects aren't billed for duration; over a limit, calls fail.
- [Durable Objects limits](https://developers.cloudflare.com/durable-objects/platform/limits):
  8 MB per value or row; per-object storage on the free plan is 1 GB or 10 GB
  (the page disagrees with itself; either is far above a **Plan**).
- Workers static assets and request limits: [docs/research/hosting.md](../research/hosting.md).
- Not yet checked against a primary source: WebCrypto AES-GCM and HMAC in
  every supported browser, and the home-screen storage split on iPhone.
  `/verify-reality` checks them at the spec.
