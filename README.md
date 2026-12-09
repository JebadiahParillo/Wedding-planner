# Wedding Planner

A phone app for laying out wedding seating: drag tables around a floor plan,
add guests by name, and place people at tables. It runs from the iPhone home
screen, works offline, and keeps the plan on the phone. Couples swap plans by
sharing a plan file.

- Live (staging until the MVP ships): https://jebadiahparillo.github.io/Wedding-planner/
- What and why: [docs/brief.md](docs/brief.md), [docs/pitches/mvp.md](docs/pitches/mvp.md)
- How it's built: [docs/architecture.md](docs/architecture.md), [docs/adr/](docs/adr/)
- Flows: [docs/flows.md](docs/flows.md). Words: [GLOSSARY.md](GLOSSARY.md)
- Next, not yet bet: [table shapes and the room](docs/pitches/table-shapes.md),
  [live sync between the phones](docs/pitches/live-sync.md).
  Hosting beyond Pages: [docs/research/hosting.md](docs/research/hosting.md)

## Status

Phase 4 of ai-workflow's
[new-application track](https://github.com/JebadiahParillo/ai-workflow/blob/main/skills/start/tracks/new-app.md):
the walking skeleton. You can paste guests into a category, add tables,
drag a guest onto a table, share the plan file and open it again, offline.
The MVP scopes come next (`/new-app mvp`).

## Run it locally

Needs Node 22 and Python 3 (only to serve the files).

```
npm run serve            # http://localhost:4173/
```

There is no build step: `app/` is what gets deployed.

## Check it

```
npm ci
npx playwright install webkit   # once; add --with-deps on Linux CI
scripts/check                   # unit tests, syntax, end-to-end as an iPhone
scripts/check --quick           # unit tests and syntax only
```

Where WebKit can't be installed (Claude cloud sessions), run
`E2E_BROWSER=chromium scripts/check`. CI always uses WebKit.

## Deploy

Merging to `main` runs the checks and publishes `app/` to GitHub Pages
(`.github/workflows/pages.yml`). Roll back by reverting the commit on `main`.
One-time setup: Settings → Pages → Source: **GitHub Actions**.

## Working in this repo

The workflow skills are committed in `.claude/skills/` (see
[`VENDORED.md`](.claude/skills/VENDORED.md)), so any Claude session or
project thread here has `/start`, `/new-app`, `/shape` and the rest. Rules
for Claude are in [CLAUDE.md](CLAUDE.md). To update the skills, re-run
ai-workflow's `skills/setup-repo/scripts/vendor-skills` and commit.

The repo is public so Pages is free. Never commit a real guest list or plan file.
