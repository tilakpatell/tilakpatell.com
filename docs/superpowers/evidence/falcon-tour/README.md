# Aboard the Falcon

Walking the Falcon's inside out of its pilot's seat ([the decision](../../../decisions/2026-12-15-the-falcon-is-walked-at-its-true-size.md), `src/components/universe/aboard/`). Software GL (SwiftShader), 2026-12-15. Made with `node scripts/falcon-tour-shots.mjs --quality high --out <dir>` against `npx vite --port 5188`: it flies the Falcon, presses V into the seat and E to stand up, puts the walk at eight places, climbs the ladder (that step added after the High and Low runs), walks into the console, and sits back down with E.

| run | findings |
| --- | --- |
| High, 1280 × 720, keys | 12 of 12 ok |
| Low, 1280 × 720, keys | 12 of 12 ok |
| a 1024 × 768 tablet by touch (Low), the prompt tapped | 13 of 13 ok (the ladder's climb by a tap added; the two runs above came before that check) |

The findings: the seat's prompt offers to stand up; you're aboard; each place is in its room, with the prompt for what's in reach (the ladder both ways); walking at the console stops at the pilot's seat (z −8.28); at the seat the prompt says “Take the controls”, and E puts you back in it, flying from the cockpit.

- `cockpit-high-2026-12-15.webp`: the cockpit from behind the two front seats. It's the explorer's modelled cabin, its panels lit, with the stars through the canopy.
- `hold-high-2026-12-15.webp`: the main hold from its port door: the dejarik table and its couch, and the engineering station against the starboard wall, under the hold's lamp.
- `dorsal-high-2026-12-15.webp`: up the ladder in the dorsal gun well, the stars through its dome and the gunner's sight below.
