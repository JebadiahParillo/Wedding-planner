# Wedding Planner

A web app for laying out wedding seating: drag tables around a floor plan,
add guests by name, and place people at tables. It runs from the iPhone or Android
home screen, or in Chrome, Firefox, Safari or Edge on a Mac or PC; it works
offline and keeps the plan on the device. Couples swap plans by
sharing a plan file, or keep one plan in step on both phones with live sync.

- Live: https://wedding-planner.weddingplannerjs.workers.dev/ (moved from
  https://jebadiahparillo.github.io/Wedding-planner/, which now points there)
- What and why: [docs/brief.md](docs/brief.md), [docs/pitches/mvp.md](docs/pitches/mvp.md)
- How it's built: [docs/architecture.md](docs/architecture.md), [docs/adr/](docs/adr/)
- Flows: [docs/flows.md](docs/flows.md). Words: [GLOSSARY.md](GLOSSARY.md)
- Being built: [live sync between the phones](docs/pitches/live-sync.md)
  ([#20](https://github.com/JebadiahParillo/Wedding-planner/issues/20)) and
  [table shapes and the room](docs/pitches/table-shapes.md)
  ([#15](https://github.com/JebadiahParillo/Wedding-planner/issues/15)).
  Hosting options: [docs/research/hosting.md](docs/research/hosting.md)

## Status

Phase 5 of ai-workflow's
[new-application track](https://github.com/JebadiahParillo/ai-workflow/blob/main/skills/start/tracks/new-app.md):
the MVP, spec [#7](https://github.com/JebadiahParillo/Wedding-planner/issues/7)
with scopes #8 to #12. What works:

- Guests: paste a list into a Category, add one with "+ Guest", tap a name
  to change its name, Category or RSVP (invited, yes, no), or delete it.
- People panel: Unseated, All or No RSVP yet, a Category filter, a count,
  and the People button hides it so the Floor plan gets the screen.
- Tables: "Add table" opens Edit table (name, Seats, Shape, who sits where,
  a Backup guest per Seat, delete). Shapes: round, long, square and head
  table; changing shape keeps every Guest in their Seat, and plans from
  before shapes open with round Tables. "Turn" turns a Table 45° a tap. Drag a Table to move it; it snaps to a grid.
  20 Tables fit on a phone screen.
- The Floor plan shows each Guest's name beside their Seat; the − and +
  buttons zoom in so the names are easy to read (the zoom is remembered).
- Hover a name or a Seat with a mouse, or press and hold it with a finger,
  to see the Guest's Category and RSVP.
- Seating by drag (on a phone, move the name sideways towards the tables;
  up or down scrolls the list): onto a Seat, onto a Table (first empty Seat), between
  Tables (onto a taken Seat swaps), or off every Table to unseat.
- A Seat whose Guest said no shows its Backup guest, and the Table gets a
  red ring. Each Table shows "confirmed/seats · invited/seats".
- Mac and PC: drag with the mouse; Tab to a Table or name and press Enter to
  open it, Escape to close. The Guest sheet's Table picker seats a Guest
  without dragging.
- Room features: Menu, "Add room feature" puts a Dance floor on the Floor
  plan, behind the Tables. Drag it; tap it to rename it (Stage, Bar…),
  resize it in grid cells, or delete it.
- Menu: Share plan, Open plan (keeps the Previous plan), Add room feature,
  Categories, Restore previous plan, and when the plan was last shared.
- Live sync (#21 to #25):
  Turn on sync gives a Sync link; Join sync on the other phone takes it.
  New sync link replaces a leaked one (the old one stops working); Stop sync
  on this phone keeps the plan and stops syncing; the menu says "Synced 2
  min ago" or "Offline, 3 changes waiting". Only a phone with the link can
  change the shared plan. While both phones are open, a change on one shows
  up on the other straight away. The
  plan is encrypted on the phone before it leaves, so the server can't read
  it. Each phone syncs on change, on open and when back online. If both
  changed the plan at once, the edits are merged: a change on one phone is
  kept, a change to the same thing on both keeps the one synced first and
  says so, and a delete beats an edit. The plan from before the merge is the
  Previous plan.

Still to check on the iPhone (see the pitch's spikes): drag feel, 20 Tables
legible, `.json` in the share sheet, the Files picker, the home-screen app
offline.

## Run it locally

Needs Node 22.

```
npm run serve            # http://localhost:4173/, with a sync server in memory
```

There is no build step: `app/` is what gets deployed. `server/` is the
Cloudflare Worker for live sync; `npm run serve` runs it with plans kept in
memory.

## Check it

```
npm ci
npx playwright install webkit chromium firefox   # once; add --with-deps on Linux CI
scripts/check                   # unit tests, syntax, end-to-end on iPhone, Android and desktop
scripts/check --quick           # unit tests and syntax only
```

Where WebKit can't be installed (Claude cloud sessions), run
`E2E_BROWSER=chromium scripts/check`: the iPhone tests run in Chromium and
the Firefox and Safari projects are skipped. CI runs every project.

## Deploy

Merging to `main` runs the checks and deploys the Cloudflare Worker, which
serves the app and live sync (`.github/workflows/worker.yml`, config in
`wrangler.jsonc`), at `https://wedding-planner.weddingplannerjs.workers.dev/`
([ADR 0005](docs/adr/0005-host-the-app-on-the-cloudflare-worker.md)). The old
GitHub Pages copy (`.github/workflows/pages.yml`) only says the app has moved;
delete that workflow once both phones have moved. Roll back by reverting the
commit on `main`. One-time setup: the Actions secrets `CLOUDFLARE_API_TOKEN`
and `CLOUDFLARE_ACCOUNT_ID`, and a workers.dev subdomain on the Cloudflare
account (Workers & Pages → Your subdomain).

## Working in this repo

The workflow skills are committed in `.claude/skills/` (see
[`VENDORED.md`](.claude/skills/VENDORED.md)), so any Claude session or
project thread here has `/start`, `/new-app`, `/shape` and the rest. Rules
for Claude are in [CLAUDE.md](CLAUDE.md). To update the skills, re-run
ai-workflow's `skills/setup-repo/scripts/vendor-skills` and commit.

The repo is public (it was needed for free Pages). Never commit a real guest list or plan file.
