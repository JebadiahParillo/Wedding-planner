---
summary: The words the Wedding Planner uses for guests, tables, seating and plans, and the words to avoid.
---
# Wedding Planner

A seating planner for one couple's wedding: who is invited, whether they
are coming, and where they sit.

## People

**Couple**:
The two people planning the wedding, and the only users.
_Avoid_: user, admin, owner

**Guest**:
A person on the **Couple**'s working guest list, known by name; two **Guests** may share a name.
_Avoid_: invitee, attendee, person

**RSVP**:
A **Guest**'s answer: invited (no answer yet), yes or no.
_Avoid_: status, response

**Category**:
One of the **Couple**'s own groups with a colour, such as "Her family"; a **Guest** is in at most one.
_Avoid_: tag, group, label, side

**Uncategorised**:
A **Guest** in no **Category**.

## Seating

**Floor plan**:
The picture of all **Tables** and **Room features** as they stand in the room.
_Avoid_: map, layout, canvas

**Room feature**:
A named rectangle on the **Floor plan** that holds no **Seats**, such as the dance floor, stage or bar.
_Avoid_: obstacle, zone, area

**Table**:
A table on the **Floor plan** with a name, a **Shape** and a fixed number of **Seats**.

**Shape**:
How a **Table** is drawn and where its **Seats** go: round, long (both long sides), square (all four sides) or head table (one long side, facing the room).

**Seat**:
One place at a **Table**, empty or holding one **Guest**, with an optional **Backup guest**.
_Avoid_: chair, spot, slot

**Seated** / **Unseated**:
Whether a **Guest** holds a **Seat**.

**Backup guest**:
The **Unseated** **Guest** shown in a **Seat** instead of its **Guest** when that **Guest**'s **RSVP** is no.
_Avoid_: backup (alone), fallback, substitute, plus-one

**Confirmed count**:
How many of a **Table**'s **Seats** show a **Guest** whose **RSVP** is yes.

**Invited count**:
How many of a **Table**'s **Seats** show any **Guest**, whatever their **RSVP**.

**People panel**:
The side panel listing **Guests**, by default the **Unseated** ones.
_Avoid_: sidebar, list

## Plans

**Plan**:
Everything the **Couple** has entered: **Categories**, **Guests** and **Tables** with their **Seats**. One per phone.
_Avoid_: project, wedding, file, document

**Plan file**:
A **Plan** saved as a file to send to the other phone.
_Avoid_: backup, export, save

**Sync link**:
The link that joins a phone to the **Couple**'s shared **Plan**; it holds the key, so anyone with it can see and change the **Plan**.
_Avoid_: invite, share link, code

**Previous plan**:
The **Plan** as it was before the last **Plan file**, joining a **Sync link** or a merge with the other phone replaced it, kept so it can be restored.
_Avoid_: backup, undo
