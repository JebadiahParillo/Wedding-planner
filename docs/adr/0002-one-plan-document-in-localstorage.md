---
summary: The whole plan is one JSON document in localStorage, and the plan file is that same document with a format version.
---
# One plan document in localStorage, same shape as the plan file

The whole plan (categories, guests, tables and seats) is one JSON document,
saved to `localStorage` after every change, and the plan file shared between
phones is that same document wrapped with `format` and `version`. At 150
guests it is tens of KB, so a synchronous write is simple and never leaves a
half-saved plan. Seating is stored only on the table's seats, so a guest can
never sit in two places. Opening a file keeps the replaced plan as the
previous plan.

## Considered Options

- IndexedDB, one record per guest: async, more code, no gain at this size.
  Revisit if plans grow past a few MB or need history.
- Storing the table on the guest: two places to keep in step.
- A custom file extension: may be greyed out in the iOS Files picker.

## Consequences

- Any change to the shape bumps `version`, and the plan module migrates old
  versions on open and on load. A newer file is refused, never guessed at.
