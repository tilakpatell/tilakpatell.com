# A phone follows the last colour of a flick

## Context

A fast scroll from Home can pass several company and project colours. The [Classic design](../superpowers/specs/2026-12-13-classic-performance-and-bloat-design.md) keeps text still as they change. Restyling the document remains expensive. In one diagnostic scroll from Home on a 390 × 844 phone at four times CPU slowdown, 20 changes of colour accompanied 11.2 seconds of style calculation. The trace showed a restyle when the theme changed and another when the guard against colour transitions came off.

## Decision

In the phone feed, keep the latest section crossing the middle of the screen during a scroll, even when the address follows the reader to another page. Apply that section’s colour 220 ms after the browser reports the end of the scroll. Use the last movement where there is no `scrollend` event.

## Consequences

A fast flick can pass a section without wearing its colours or counting them as seen. Stopping to read still picks up that section. Clicking a link discards the pending colour. Pinning a colour and following each section on larger screens both work as before.

## Revisit when

The browser can change a theme under a continuous scroll within the phone frame budget, or a feature needs to record sections passed without wearing their colours.
