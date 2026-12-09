---
summary: One-page brief for a free, phone-local wedding guest list and seating planner for Jeb and their partner.
---
# Brief: Wedding planner

- Written: 2026-12-08 by Jeb (drafted with Claude)
- MVP appetite: 2 to 4 weeks
- Status: agreed 2026-12-09

## Who and what job

Jeb and their partner, planning their own wedding. The one job: keep the guest
list and the seating plan in one place, so they can add guests, seat them at
tables, move them around, and add or rearrange tables as the plan changes.
When someone hasn't RSVP'd, the plan should show a fallback (who fills the
seat, or how the table changes). The idea is expected to grow as they plan.
Sized for up to 150 guests and 20 tables.

Fallbacks mean two things: each seat can name a backup guest ("if Sam
declines, invite Alex"), and each table shows two counts, confirmed guests
only and everyone invited.

## Why build it

Zola, The Knot, Joy and Bridebook all cover guest lists and seating, but
they are hosted platforms built around vendors, registries and websites.
Jeb wants something free, with no account or server, that they own and can
add features to themselves.

## Success

Jeb's partner chooses to use it on her phone to plan who is coming and the
table layout, and finds it easy enough to keep using.

## Constraints

- Budget: free. No paid hosting, accounts or APIs.
- Platforms: Jeb's partner's iPhone. v1 is an installable web app added
  to the home screen: opens full screen, works offline, free to serve from
  GitHub Pages. A native App Store app needs a Mac and a $99/year Apple
  developer account, so it waits until she asks for it.
  Added 2026-12-09 by Jeb: it must also work on Android phones and in
  desktop browsers on a Mac or PC (Chrome, Firefox, Safari, Edge).
- Data and accounts: everything stays on the phone. Guest names, RSVP
  status and seating only, kept in the browser's storage on the phone.
  No server holds data. A plan is shared by sending a file that the other
  person opens in the app.
- Who edits: her phone holds the main plan. Jeb sends edits as a file;
  opening one replaces the plan after asking, and keeps a backup.
- Risk: Safari can clear a website's data after 7 days unused, though not
  for home-screen apps. Export to file is the safety net.
- Rules: nothing hosted, so no hosting terms. Guest personal data never
  leaves the phones except in files they choose to send.

## Non-goals for the first version

- Anything guest-facing. Letting guests download their seating for the day
  of the ceremony is a later goal.
- Vendors, budget, registry, wedding website, invitations.
- Live sync between phones; sharing is by file.
