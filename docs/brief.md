---
summary: One-page brief for a free, phone-local wedding guest list and seating planner for Jeb and their partner.
---
# Brief: Wedding planner

- Written: 2026-12-08 by Jeb (drafted with Claude)
- MVP appetite: 2 to 4 weeks
- Status: draft, being grilled

## Who and what job

Jeb and their partner, planning their own wedding. The one job: keep the guest
list and the seating plan in one place, so they can add guests, seat them at
tables, move them around, and add or rearrange tables as the plan changes.
When someone hasn't RSVP'd, the plan should show a fallback (who fills the
seat, or how the table changes). The idea is expected to grow as they plan.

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
- Platforms: runs natively on Jeb's partner's phone (end goal).
- Data and accounts: everything stays on the phone. Guest names, RSVP
  status and seating only. A plan is shared by sending a file that the
  other person opens in the app. No server.
- Rules: nothing hosted, so no hosting terms. Guest personal data never
  leaves the phones except in files they choose to send.

## Non-goals for the first version

- Anything guest-facing. Letting guests download their seating for the day
  of the ceremony is a later goal.
- Vendors, budget, registry, wedding website, invitations.
- Live sync between phones; sharing is by file.
