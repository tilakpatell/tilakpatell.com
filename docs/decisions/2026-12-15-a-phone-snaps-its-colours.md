# A phone snaps its colours

## Context

[A phone follows the last colour of a flick](2026-12-15-a-phone-follows-the-last-colour-of-a-flick.md) cut how often the feed changes colour under a scroll. Each change still cost two restyles of the whole document. `ThemeProvider.jsx` added `theme-switching` to `<html>` with the new colour and removed it two frames later, and `.theme-switching *` matches every element. On a 390 × 844 phone at four times CPU slowdown, with 3,631 elements in the feed, those two restyles took 101–136 ms and then 70–115 ms. No single rule caused this: Chromium's selector statistics spread 221 ms of matching over 873 selectors. Without the guard, a colour started about 320 transitions (route nodes, project tiles, dock buttons, skills, links, ghost buttons), which took 190–455 ms to start and 69–112 ms to finish.

## Decision

On a handheld, `<html>` carries `data-handheld`. Under it, every element's `transition-property` lists only movement and fades (opacity, transform and its parts, filter, stroke drawing, visibility, size and position), never colour. Each element keeps its own durations. A new colour is a single restyle with no guard. Desktop keeps its colour fades and the guard.

## Consequences

The colours a phone wears are unchanged, and so is when it wears them: the section in the middle at the end of a flick, as the earlier decision says. Only the fade between two colours goes, and a phone has no hover for a colour fade to answer. A colour change measured 117–247 ms in one restyle and started no transitions. `CHECK=1 node scripts/reveal-check.mjs classic` went from 34 to 20 scroll frames over 50 ms (twice 20), and from 23 to 14–16 in the first 15 s. It still fails. What remains is mostly React mounting the next feed page, with forced restyles of 540–750 ms inside its commits.

## Revisit when

A Classic element needs a colour fade on a phone, or the feed restyles cheaply enough that the guard costs nothing.
