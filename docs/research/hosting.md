---
summary: Should the Wedding Planner leave GitHub Pages for a host with a backend (sync, accounts)? Options compared on 2026-12-09, with a recommendation.
---
# Hosting: stay on GitHub Pages or move?

- Asked by: Jeb, 2026-12-09 ("this app will expand a fair bit, explore if it
  makes sense to host it somewhere")
- Researched: 2026-12-09 by Claude. Prices and limits change; recheck the
  sources before acting.
- Status: Jeb chose to shape live sync now (2026-12-09): see
  [docs/pitches/live-sync.md](../pitches/live-sync.md). If Jeb decides to move, the decision
  becomes an ADR that replaces part of [ADR 0001](../adr/0001-no-build-web-app-on-github-pages.md).

## The question behind the question

A host only hands out files. What would make the app need a different host is
a feature that needs a **server**: live sync between the two phones, accounts,
or the brief's later goal of letting guests look up their seat. Every feature
that runs on the phone (table shapes, room features, more guest details,
meals, notes) works on GitHub Pages as it is.

Adding a server is not a hosting change, it changes three things the brief
chose on purpose:

1. **Privacy.** Today no server holds a guest name. With sync, one does.
2. **Free and no accounts.** A backend means at least one more account
   (Cloudflare, Google or Supabase) and a login or shared link for the
   **Couple**.
3. **Who edits.** Today one phone holds the main **Plan** and the other sends
   a **Plan file** that replaces it. Live sync means both phones edit at once,
   so the app needs a rule for two edits that clash (last write wins per
   **Guest** and per **Seat** is the simplest that works).

So the real choice is whether to add a server, and when. The host follows.

## Options

| Option | Static app | Backend for sync | Free limits that matter here | Catches |
| ------ | ---------- | ---------------- | ---------------------------- | ------- |
| **GitHub Pages (today)** | Yes | None | 1 GB site, 100 GB/month soft bandwidth | Repo must be public on the free plan. No server, ever |
| **Cloudflare Workers** (static assets + Durable Objects) | Yes | A Durable Object per **Plan**, each with its own SQLite store, on the free plan | Static asset requests free and unlimited; 100,000 Worker requests/day; 10 ms CPU per request; D1 if wanted: 5 GB, 100,000 rows written/day | One more account and an API token secret for the deploy. New URL, so phones start fresh (see "Moving" below) |
| **Firebase** (Hosting + Firestore + Auth), Spark plan | Yes | Firestore with offline cache, Google sign-in | No card; 1 GiB stored, 20K writes and 50K reads per day; Hosting 10 GB stored, 360 MB/day transfer | The Firebase SDK is a runtime dependency in `app/` (breaks the no-dependencies rule and the CSP) unless the app talks to the REST API by hand. Guest names held by Google |
| **Supabase** (Postgres + Auth), free plan | No (pair with Pages or Cloudflare) | Postgres with row-level security, magic-link sign-in | 500 MB database | Free projects are **paused after about 7 days of low activity**; planning has quiet weeks, so the app would find its backend asleep. Restorable, but by hand |
| **Netlify**, free plan | Yes | Functions and a database, metered | 300 credits/month, hard limit; 15 credits per production deploy (about 20 deploys/month) | Every merge to `main` deploys; a busy week of PRs could use the month's credits |

## Recommendation

**Stay on GitHub Pages for now. Don't add a backend yet.** When a feature
truly needs a server, move to **Cloudflare Workers** in the same step, not
before.

Why stay now:

- Nothing on the near roadmap needs a server. Table shapes, turning tables and
  room features ([docs/pitches/table-shapes.md](../pitches/table-shapes.md))
  are all phone-side.
- Moving costs a new URL, which means both phones re-add the app to the home
  screen and carry their plan over by **Plan file** (storage belongs to the
  web address). Doing that once, when it buys sync, is better than twice.
- The brief's success test is that Jeb's partner keeps using it. Sharing by
  file is untested on her phone yet (PR #13's iPhone spikes). If that turns
  out to be the pain point, that is the evidence for sync.

Why Cloudflare Workers when it's time:

- One account covers the static app and the backend, both free at this size,
  and the app files are served exactly as today (no build step needed).
- A Durable Object per **Plan** is the server version of
  [ADR 0002](../adr/0002-one-plan-document-in-localstorage.md)'s one plan
  document: the phone keeps working offline from `localStorage` and sends
  changes when it has a connection. `plan.js` stays the one place for rules,
  and can run on the server too.
- It also lifts the "repo must be public" constraint, since the deploy runs
  from GitHub Actions with a Cloudflare token whatever the repo's visibility.
- Supabase's pausing and Netlify's deploy credits fit a sometimes-used app
  badly; Firebase would pull an SDK into `app/`.

What would change the recommendation:

- The **Couple** finds passing **Plan files** back and forth painful, or
  edits get lost between the phones → shape "live sync" as its own pitch,
  including the clash rule and the privacy change, then move to Cloudflare.
- Guests should look up their own **Table** on the day → also needs a server
  or at least a second, published read-only page; same move.
- Jeb wants the repo private again → move the static app to Cloudflare
  Workers with no backend (a small change: the deploy workflow and the URL).

## Moving, when it happens

- Deploy: replace `pages.yml` with a workflow that runs the same checks, sets
  the cache name in `sw.js` and runs `wrangler deploy` with static assets from
  `app/`.
- Paths in `app/` are already relative, so the app works at the new root.
- Each phone: open the old app, share a **Plan file**, add the new app to the
  home screen, open the file. Keep the Pages site up, with a banner pointing
  to the new address, until both phones have moved.

## Sources (read 2026-12-09)

- GitHub Pages limits and plans: see the "Verified on" table in
  [docs/architecture.md](../architecture.md).
- [Cloudflare Workers static assets: billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations):
  static asset requests are free and unlimited.
- [Cloudflare Workers limits](https://developers.cloudflare.com/workers/platform/limits):
  free plan 100,000 requests/day, 10 ms CPU, 20,000 asset files of up to 25 MiB.
- [Durable Objects on the free plan](https://developers.cloudflare.com/changelog/2025-04-07-durable-objects-free-tier):
  available with a SQLite store per object.
- [Cloudflare D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/):
  free 5 million rows read and 100,000 written per day, 5 GB.
- [Workers Builds limits](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/):
  3,000 build minutes/month free (not needed if GitHub Actions deploys).
- [Firebase pricing](https://firebase.google.com/pricing): Spark limits quoted above, no payment method needed.
- [Supabase project pausing](https://supabase.com/docs/guides/platform/free-project-pausing):
  paused after low activity over 7 days; restorable.
- [Netlify credit-based plans](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/):
  300 credits/month on Free, 15 per production deploy.
