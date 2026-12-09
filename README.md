# Wedding Planner

A web app for laying out wedding seating: drag tables around a floor plan,
add guests by name, and place people at tables. It runs from the iPhone or Android
home screen, or in Chrome, Firefox, Safari or Edge on a Mac or PC; it works
offline and keeps the plan on the device. Couples swap plans by
sharing a plan file, or keep one plan in step on both phones with live sync.

- Live (staging until the MVP ships): https://jebadiahparillo.github.io/Wedding-planner/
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
- Seating by drag: onto a Seat, onto a Table (first empty Seat), between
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
- Live sync (first scope, #21; only on the Cloudflare address for now):
  Turn on sync gives a Sync link; Join sync on the other phone takes it. The
  plan is encrypted on the phone before it leaves, so the server can't read
  it. Each phone syncs on change, on open and when back online; if both
  changed at once, the second keeps the other's plan and its own becomes the
  Previous plan (merging comes in #22).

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

Merging to `main` runs the checks and publishes `app/` to GitHub Pages
(`.github/workflows/pages.yml`) and to the Cloudflare Worker with live sync
(`.github/workflows/worker.yml`, config in `wrangler.jsonc`), at
`https://wedding-planner.<account subdomain>.workers.dev/`. Roll back by
reverting the commit on `main`. One-time setup: Settings → Pages → Source:
**GitHub Actions**, and the Actions secrets `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_ACCOUNT_ID`.

## Working in this repo

The workflow skills are committed in `.claude/skills/` (see
[`VENDORED.md`](.claude/skills/VENDORED.md)), so any Claude session or
project thread here has `/start`, `/new-app`, `/shape` and the rest. Rules
for Claude are in [CLAUDE.md](CLAUDE.md). To update the skills, re-run
ai-workflow's `skills/setup-repo/scripts/vendor-skills` and commit.

The repo is public so Pages is free. Never commit a real guest list or plan file.
