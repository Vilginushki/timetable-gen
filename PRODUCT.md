# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Static HTML/CSS/vanilla JS, no build step, no dependencies. Hosted for free on GitHub Pages
(also works by opening `index.html` locally). All data in the browser's `localStorage`.

## Users

One primary user: the manager (kierownik) of a ~10-person retail shop team in Poland. She is
non-technical, reads only Polish, and plans the team's monthly shift timetable on her PC
(a phone is a nice-to-have, not the target). Today this takes her a lot of time by hand.

## Product Purpose

Generate a legally compliant monthly shift timetable in one click, let her adjust anything by hand
with clear warnings, and get the result out quickly so she can enter it into the company HR system
(Dayforce or similar). Success = less time spent planning, no labour-law mistakes, and a timetable
that respects people's constraints and requests.

## Positioning

Free, private, and built around Polish retail law and this team's real rules – not a generic
scheduling SaaS. No account, no server, employee data never leaves her browser.

## Operating Context

- Shop open roughly 06:00–22:00, Mon–Sat; closed on public holidays and most Sundays,
  open on trading Sundays (niedziele handlowe).
- Main shifts R 06:00–14:15 and P 14:00–22:15 (8 h counted); other shift types (middle, early,
  night inventory) exist and are editable.
- Workflow: set up employees once → each month mark vacations (U), sick leave (L4) and requests →
  "Generuj grafik" → fix by hand → copy/export (rows = employees, columns = days) → type into the
  HR system. Print is optional.
- Planning happens ahead of the month; the timetable must reach employees ≥ 7 days before it starts.

## Capabilities and Constraints

- Priority order: Polish labour law (hard) > staffing minimums & a leader on every shift >
  employee constraints > requests > weekly rotation > fairness.
- Law covered: monthly working-time norm, 11 h daily rest, doba pracownicza, 35 h weekly rest
  (weeks from the 1st of the month, 1-month settlement period assumed), holidays incl. Wigilia
  (since 2025), trading Sundays, day off within 6 days of a worked Sunday, ≥1 free Sunday per
  4 weeks, max 2 of 3 December trading Sundays, Holy Saturday until 14:00, special protection
  (pregnancy, disability, parent of child < 8), shifts > 8 h = overtime.
- Leader hierarchy: kierownik > zastępca > starszy pracownik.
- Everything is manually editable; manual edits are preserved on regeneration; broken rules are
  shown as warnings, never blocked.
- Terminology (Polish, keep as is): grafik, zmiana, wymiar czasu pracy, wolne (W), urlop (U),
  L4, niedziela handlowa, lider/kierownik/zastępca, prośba.
- Optional day-off types WN / WS / WŚ (off by default to keep the grid simple).
- Not a legal service: the app helps but does not replace HR; she should verify edge cases.

## Brand Commitments

- Name: **Grafik zmian** (on screen and in the browser tab).
- Polish-only UI in plain, friendly language; no English visible anywhere.
- Few codes on screen – simplicity over completeness.

## Evidence on Hand

- Sample team in `engine.js` (`sampleState`) is fictional (made-up names) and generates with zero
  warnings; it must stay fictional. No real employee data exists in the repo and none may be added.
- No testimonials, logos, or brand assets exist.

## Product Principles

1. The law is never silently broken: violations are prevented by the generator and always visible.
2. She stays in control: anything can be changed by hand; the tool explains, it doesn't refuse.
3. Plain Polish, minimal jargon, minimal codes – if she has to ask what something means, it failed.
4. Private by construction: no network calls, no accounts, data stays on her computer.
5. Free and zero-maintenance to run.

## Accessibility & Inclusion

Design for comfortable reading: larger-than-default text and high contrast (user confirmed).
Keyboard-usable controls, color never the only signal (codes/text alongside colors).
