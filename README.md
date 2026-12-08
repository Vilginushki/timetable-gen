# GrafikGen – shift timetable generator (POC)

A static, client-side tool for planning a monthly shift timetable for a small shop team (~10 people),
following Polish labour law. UI is in Polish. No server, no accounts, no network calls: all data
lives in the browser's `localStorage`, with a JSON backup/restore button in *Ustawienia*.

## Run
- Locally: just open `index.html` in a browser (double-click).
- Free hosting: push these files to a GitHub repo → *Settings → Pages → Deploy from branch* (root).
  Only the code is public; employee data never leaves the browser.

## Files
- `engine.js` – calendar (holidays incl. Wigilia since 2025, trading Sundays), working-time norm,
  law checks, generator. Pure JS, also runs in Node (`require('./engine.js')`).
- `app.js` – UI (grid, employee/shift editors, popovers, export).
- `style.css`, `index.html`.

## What the generator does (priority order)
1. **Law (hard):** 11 h daily rest, *doba pracownicza* (no earlier start than the day before),
   35 h weekly rest (weeks counted from the 1st of the month = 1-month settlement period),
   no work on holidays / closed days, Holy Saturday until 14:00, ≥1 free Sunday per 4 weeks
   (art. 151¹²), max 2 of the 3 December trading Sundays per person (since 2025),
   special protection (art. 178 KP / disability act): pregnant – no night work; moderate/severe
   disability – max 7 h/day, no night work; parent of child <8 – night work only with consent
   (warning). Night period = 8 h from `settings.nightStart` (default 22:00).
   Shifts counted > 8 h are flagged as overtime. Reminder to hand out the timetable 7 days ahead.
   Not in the law (shop settings): max consecutive days, max Saturdays per month.
2. **Staffing:** minimum people per shift (auto = employees' total shifts ÷ open days ÷ shifts,
   or a number per shift for Mon–Fri / Sat / Sun), and a leader on every shift.
   Leader hierarchy: kierownik > zastępca > starszy pracownik (fallback).
3. **Employee constraints (hard):** allowed shifts, days never worked, no Sundays, max consecutive days.
4. **Requests:** "wants day off" / "wants shift X" (can be overridden if staffing needs it).
5. **Rotation:** per-person weekly pattern (e.g. R, P, R, P…), anchored to calendar weeks so it
   continues across months.
6. **Fairness:** Saturdays / Sundays spread out.

Then a repair pass fills missing hours, an improvement pass moves shifts from over-staffed days
to under-staffed ones (same person, same hours), and a swap pass trades days between two people
to fix broken requests and missing leaders. The whole generator runs up to 12 times and keeps the
result with the fewest/least severe warnings.

Auto staffing keeps ~10% of the team's hours as slack. The sample team (10 full-timers, 4 people who
can lead a shift) generates with zero warnings for every month of 2026-12…2027-12.

Note: weeks for the 35 h rest are counted from the 1st of the month, so in months starting mid-week
an afternoon→morning switch over the weekend needs an extra day off – the generator handles this,
but very tight constraints (e.g. "never on Saturdays" in a 22-workday month) can be legally impossible.

Day-off types (optional, *Ustawienia → Dni wolne*): W plain, WN for a worked Sunday (±6 days),
WS for a worked Saturday (5-day week), WŚ for a holiday falling on Saturday. Off by default
(simple mode: free days stay blank); codes are renamable to match the HR system.

Manual edits (●) and U / L4 are never touched by "Generuj". Everything can be edited by hand;
broken rules show as red/orange cell borders and in the list under the grid.

## Simplifications / TODO ideas
- Hours are counted per month (no multi-month settlement period); U/L4 count as 8 h × FTE on open days.
- Part-timers get whole 8 h shifts (so ½ etatu may end a few hours short – shown as a warning).
- Holy Saturday: shifts starting at/after 14:00 are skipped; other short days can be closed via the day header.
- Disabled employees (7 h/day) need a shift type counted as ≤ 7 h marked "Generator", otherwise they get no auto shifts.
- Possible next steps: monthly hours report, per-day staffing overrides, shorter shifts for part-timers.
