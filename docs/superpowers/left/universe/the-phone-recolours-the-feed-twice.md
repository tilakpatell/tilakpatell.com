# The phone recolours the whole feed twice for each section colour

2026-12-15, `codex/smooth-reveal` (#2700). Block 8 of the 2026-12-15 hand-over asked for the Classic home scroll on a phone to stop missing frames. This branch's fixes (`ThemeProvider.jsx` and `scrollTheme.js` hold a flick's colour to its end, `Nav.jsx`, `Feed.jsx`, `RouteLine.jsx`, `fitTitles.js`, `Globe.jsx`) cut the misses but do not finish them: `CHECK=1 node scripts/reveal-check.mjs classic` on the merged branch still fails, with 34 of 1,363 scroll frames over 50 ms (worst 367 ms), 23 over the limit in the first 15 s, and no request in the first 5 s.

What a trace of that scroll shows (390 × 844 phone, 4× CPU slowdown, Chromium on this worker, no network throttle):

- 33 tasks over 50 ms. In them, 1.57 s is style recalculation and 1.16 s is React work; most of the rest is the header's scroll handler in `Nav.jsx` reading `window.scrollY` after the style has been dirtied, which forces the recalculation early. The read moves the cost; it does not add it.
- The recalculations come from each section colour. `ThemeProvider.jsx` adds `theme-switching` to `<html>` with the new `data-theme`, then removes it two frames later. `.theme-switching *` matches every element, so both steps restyle the whole document: 101–136 ms and then 70–115 ms on the 3,631 elements of the scrolled feed. About 2,500 of those elements sit in sections that `content-visibility: auto` already skips (`feed.css`).
- Neither restyle has one costly rule to remove. Chromium's selector statistics for one colour change spread 221 ms of matching over 873 selectors, each matched against about 3,480 elements; the most expensive took 9 ms. Hiding the 2,099 elements the feed already skips did not make the restyle cheaper.
- Letting the colour transitions start and finishing them straight away (`getAnimations()`) was measured as the alternative: 190–455 ms to start about 320 transitions, then 69–112 ms to finish them. That is worse, so the class stays. The transitions that start belong to a long list of elements (route nodes, project tiles, dock buttons, skills, quiet links, ghost buttons), so they cannot be listed away one by one. Keeping the class on through a run of flicks was ruled out because it also stops the reveal fades and the header's hide.

Left:

- Make a colour cost one restyle of what is on screen, not two of the whole feed. Two ways remain untried: scope the colour tokens to the section being read rather than `<html>`, or keep the phone's colour transitions off for good (`html[data-handheld]`) so no switching class is needed. Either one changes how colours look, so it needs the owner's rule on phone colours (`docs/decisions/2026-12-15-a-phone-follows-the-last-colour-of-a-flick.md`) checked first.
- Then run `CHECK=1 node scripts/reveal-check.mjs classic` again and keep all scroll frames under 50 ms through the footer.
