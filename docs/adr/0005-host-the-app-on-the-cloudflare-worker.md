---
summary: The app is served by the same Cloudflare Worker that runs live sync; GitHub Pages only shows a banner pointing to it.
---
# Host the app on the Cloudflare Worker

Supersedes the hosting half of [ADR 0001](0001-no-build-web-app-on-github-pages.md).
Live sync ([ADR 0004](0004-live-sync-through-a-durable-object-per-plan.md))
needs a server, and the phone's storage belongs to one address, so the app
moves to the Worker that runs sync: `wrangler.jsonc` serves `app/` as static
files and sends `/sync/*` to the Worker, from one address,
`https://wedding-planner.weddingplannerjs.workers.dev/`. The app is still the same
no-build files; only the host changes. Planned in the
[live sync pitch](../pitches/live-sync.md), bet by Jeb 2026-12-09 (#24).

## Considered Options

- Stay on Pages and call the Worker from there: a second origin in the CSP,
  CORS on the Worker, and two deploys that can drift apart.
- A custom domain: costs money; workers.dev is free.

## Consequences

- Each phone's plan is in `localStorage` for one address, so moving is by
  **Plan file** once: Share plan on the old address, Open plan on the new
  one, and add the new address to the home screen.
- The copy on Pages shows "The app has moved" with the new address and hides
  sync. `pages.yml` keeps deploying it until both phones have moved; then it
  can be deleted, and the last deploy stays up.
- The repo no longer needs to be public for hosting; that is Jeb's call.
