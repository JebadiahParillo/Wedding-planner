# Wedding Planner

A seating planner for one couple, as an offline web app on an iPhone or
Android home screen, or in a desktop browser on a Mac or PC. No build step, no runtime dependencies; one small Cloudflare Worker (server/) for live sync. How it's built:
docs/architecture.md and docs/adr/. Words: GLOSSARY.md (use them in code and UI).

# Commands
- Check everything: scripts/check (fast: scripts/check --quick; the Stop hook runs that)
- Unit tests: npm test (node --test 'tests/*.test.js'); one file: node --test tests/plan.test.js
- End-to-end: npx playwright test (one: npx playwright test -g "offline")
- Run the app: npm run serve (app plus an in-memory sync server), then http://localhost:4173/
- Install: npm ci, then npx playwright install webkit chromium firefox (CI adds --with-deps)

# Rules
- Write the failing test first. Never delete, skip or weaken a test to make it pass.
- Show the command you ran and its output before saying something works.
- Use the simplest approach that passes the test; no unrequested abstractions.
- Every rule about guests, tables and seats goes in app/plan.js as a pure
  function with a unit test. main.js only draws, handles input and saves.
- No dependencies in app/: no CDNs, fonts, analytics or third-party scripts
  (offline and privacy). The CSP meta tag in index.html enforces it.
- Drag uses Pointer Events, never HTML5 drag and drop (ADR 0003).
- Every PR updates README.md, docs/ and the Mermaid charts it changes.

# Gotchas
- `node --test tests/` fails on Node 22 (a directory isn't a pattern); quote the glob.
- Cloud sessions can't download WebKit or Firefox. There, run
  E2E_BROWSER=chromium scripts/check: it runs the iPhone tests in Chromium
  and skips the Firefox and Safari projects. CI runs them all, so a
  WebKit- or Firefox-only failure shows up only in CI.
- Tests tagged @chromium run in Chromium even in CI: Playwright's WebKit
  can't reload offline through a service worker.
- @playwright/test is pinned to 1.63.0 to match the browsers preinstalled in
  cloud sessions. Bump it and CI together.
- A new file in app/ must be added to FILES in app/sw.js or it won't work offline.
- sw.js's cache name 'wp-dev' is replaced by the deploy with the commit SHA;
  keep that exact line or the deploy step fails.
- All paths in app/ are relative: the site is served under /Wedding-planner/
  on Pages and at / on the Worker.
- server/ must stay plain JS with no imports from npm or cloudflare:*, so
  node --test and scripts/serve.js can run it; wrangler.jsonc wires it up.
- Sync only works on the Worker's address; on Pages, /sync/ is a 404, so
  the app hides sync there.

# Decisions made outside the repo
- Repo is public, first for free GitHub Pages (Jeb, 2026-12-09). Never put a
  guest list, a real plan file or anything personal in the repo.
- Deploy: merging to main deploys the app and sync to the Cloudflare Worker at
  https://wedding-planner.weddingplannerjs.workers.dev/ via .github/workflows/worker.yml
  (secrets CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID, added by Jeb
  2026-12-09; ADR 0005). pages.yml keeps the old Pages address, which only
  says the app moved (APP_HOME in main.js). Merging is Jeb's call.
- Live sync is bet first, before table shapes (Jeb, 2026-12-09).
- Tracker: GitHub Issues on this repo (.claude/tracker.md).

## Agent skills

### Issue tracker

GitHub Issues on JebadiahParillo/Wedding-planner. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: GLOSSARY.md and docs/adr/ at the root. See `docs/agents/domain.md`.
