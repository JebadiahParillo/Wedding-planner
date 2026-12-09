---
summary: Pitch for the Wedding Planner MVP, guest list plus table seating on one iPhone, shaped from docs/brief.md.
---
# Pitch: Seating plan MVP

- Appetite: one day, 2026-12-09 (set at the bet; shaped at 2 weeks, the brief allowed 2–4). Time is the wrong unit for AI-built software; see [ai-workflow#10](https://github.com/JebadiahParillo/ai-workflow/issues/10)
- Shaped by: Jeb with Claude, 2026-12-09
- Tracker: none yet; set up at `/setup-repo` in phase 4
- Brief: [docs/brief.md](../brief.md)

## Problem

Jeb and their partner started the guest list in the Notes app. It didn't
count guests for them, and with a long list it got unwieldy to scroll
through on a phone. Excel was better (it counts), but it's just a big list
with no picture of the tables, and it's not easy to use on a phone. Up to
150 guests and 20 tables, with RSVPs still coming in, needs one place on
her phone that counts by itself, shows the tables, and is easy to change.
The wedding sites that do this (Zola, The Knot, Joy, Bridebook) want an
account and push vendors, registries and websites.

## Solution

One main screen, from Jeb's sketch: the floor plan with a people panel
beside it. Data stays on the phone.

![Layout](mvp/layout.svg) (original: [layout.orig.jpg](mvp/layout.orig.jpg))

### Breadboard

```
[Floor plan]  (main screen)
  round tables with seats drawn around them; each shows
  "5/8 · 7/8" (confirmed / invited out of seats)
  - drag a table → it moves (snaps to a grid)
  - drag a name from [People panel] onto a seat → guest seated there
  - drop a name on the table itself → next empty seat
  - drag a seated guest off the table → back to unseated
  - (+) on a table → [Edit table]
  - (+) "add table" → new table → [Edit table]
  - Share icon (the sketch's "Save") → OS share sheet with the plan file,
    to send it to the other phone; the plan saves itself on the phone anyway
  - "Open plan" (in a small menu) → file picker → "Replace your plan?
    (a backup is kept)" → [Floor plan]

[People panel]  (side panel, ◁ collapses it)
  unseated guests as name chips, coloured by category;
  filter: unseated | all | no RSVP yet, and by category
  - "+ Guest" → type a name;  "Paste list" → one name per line
  - tap a name → [Guest]

[Edit table]
  name, seat count, list of seats with guest and optional backup
  - set backup for a seat;  "Delete table" → its guests go back to unseated

[Guest]
  name, category, RSVP (invited | yes | no), table or "unseated"; delete

[Categories]  (from the menu)
  the couple's own list, e.g. "Her family", "His friends", "Work";
  each has a name and a colour
  - add, rename, recolour, delete (its guests become uncategorised)
```

Each guest has one category (added 2026-12-09 by Jeb). Seated guests show
their category colour on the floor plan, so a table's mix is visible at a
glance, and "Paste list" can paste straight into one category.

A seat whose guest says **no** shows its backup instead and flags the
table, so a declined guest is visible on the floor plan.

### Alternatives considered

1. **Drag names onto seats on the floor plan** (chosen, Jeb's sketch). The
   most direct and the thing Notes and Excel can't do. Risk: small targets
   on a phone; patched below.
2. **Tables on the floor plan, seating by tap-and-pick in a table sheet.**
   Easier to hit, but loses the picture-first feel. Kept as the fallback for
   seating if drag-to-seat fails the spike.
3. **List only, floor plan read-only.** Simplest; fallback if the floor
   plan as a whole blows the appetite.

## Rabbit holes

- **Data lost if the phone clears storage** → patched. A home-screen web app
  on iOS keeps its own days-of-use counter and isn't under Safari's 7-day
  cap ([WebKit, Wilander](https://bugs.webkit.org/show_bug.cgi?id=237350);
  checked 2026-12-09). Still: "Share plan" is the backup, and the app shows
  when the plan was last exported.
- **Opening a shared plan file** → patched. iOS web apps can't register as a
  file handler or share target (File Handling API: Safari not supported,
  [Chrome docs](https://developer.chrome.com/docs/capabilities/web-apis/file-handling),
  checked 2026-12-09), so the other person saves the file and taps
  "Open plan" inside the app. Sending uses the share sheet
  (`navigator.share` with files, Safari 14+, [web.dev](https://web.dev/articles/web-share)),
  falling back to a download.
- **Dragging names onto small seats on a phone** (20 tables × ~8 seats) →
  patched: dropping anywhere on a table takes the next empty seat, so the
  seat dot only matters for a specific seat; the panel collapses to give
  the floor plan the whole screen. Spike first on her iPhone: drag a name
  across the screen while the panel scrolls. If it's not good, use
  alternative 2 for seating.
- **20 tables on one phone screen** → spike with the same test: if they
  don't fit legibly, add pinch-zoom on the floor plan (the one thing that
  would move out of the no-gos); otherwise no zoom or pan. Tables snap to
  a grid.
- **Typing 150 names on a phone** → patched with "Paste list".
- **Two phones editing at once** → cut. Opening a file replaces the whole
  plan after asking and keeps the old one as a backup; no merging.
- **One category or several per guest** → patched: one, as a colour and a
  filter. Tags (several per guest) are cut for v1.
- **Same name twice** (two Sams) → patched: guests have their own IDs; names
  needn't be unique.
- **File format changing later** → patched: the file carries a version
  number from day one.
- **Stack choice** → not here; phase 3 (`/new-app architecture`).

## Left to the builder

- Exact GUI: icons, where the menu and panel sit, gestures beyond the
  breadboard. Jeb: refine as we go.
- Phone held upright or sideways: either; the layout should work in both.

## No-gos

- Anything guest-facing, invitations, vendors, budget, registry, website.
- Live sync or merging between phones.
- Drawing the venue: room shapes, walls, dance floor (zoom only if the spike needs it).
- Couples, households or plus-one grouping, meal choices, notes per guest.
- More than one category per guest (tags).
- Rectangle or custom table shapes (round only, as sketched).
- A native App Store app.

## Done means

- Live on GitHub Pages and added to her iPhone home screen; opens full
  screen and works in airplane mode.
- She enters the real guest list (pasted), puts guests in categories,
  makes the tables, seats everyone, marks RSVPs, and the counts and backups show correctly.
- A plan shared from her phone opens on Jeb's with "Open plan", and back
  again, without losing anything.
- `scripts/check` and CI green on `main` (from phase 4).

## Bet

- Decision: bet, 2026-12-09, by Jeb.
- Cycle: 2026-12-09, one day, starting now. Covers phases 3–5
  (architecture, repo setup, MVP build).
- Circuit breaker: not built and tested on Jeb's iPhone by the end of
  2026-12-09 → it stops and goes back to shaping; no extension.
- Spikes first, on Jeb's iPhone: drag-to-seat, and 20 tables legible
  without zoom (fallbacks above).
- Recorded here because there's no tracker yet (set up at `/setup-repo`).
- Next: phase 3, `/new-app architecture`.
