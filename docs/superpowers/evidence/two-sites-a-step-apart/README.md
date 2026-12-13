# Evidence: the two sites a step apart

What was measured and looked at for lane S of the home stations’ insides ([the design](../../specs/2026-12-13-home-stations-lived-in-design.md), part G; [the decision](../../../decisions/2026-12-13-the-map-is-kept-under-a-classic-page.md)), 2026-12-13, on the production build (`npm run build`, `npx vite preview --port 4173`) in this container’s Chromium at 1280 × 800. **It draws in software** (SwiftShader, `ANGLE=swiftshader`), where a frame of the map takes 0.4 to 2 s: every time below is a software time, and a real chip’s are owed (the hand-off’s “Left”).

## The press to the first drawn frame

`BASE=http://127.0.0.1:4173 node scripts/view-way-measure.mjs --runs 3 --json <file>`: from `/experience`, quality low, the page left alone 6 s, then the switch pressed four times, there and back twice. **Seen** is the first frame the next view is drawn with the veil less than half there (the map drawing with no loading page over it; the classic page laid out). The median of three visits, ms; the whole runs are `before.json` (main at `a6dff316`) and `after.json` (this change).

| the press | before: seen | after: seen | before: the loading page seen | after |
| --- | --- | --- | --- | --- |
| to the map, a first time | 5,394 | 6,694 | yes, every visit | never |
| to the classic page | 1,932 | 1,947 | | |
| to the map, a second time | 4,428 | **1,279** | yes, every visit | never |
| to the classic page again | 1,902 | 1,614 | | |

- **A second switch to the map** is 3.1 s sooner: the map is kept, nothing is made, and the 1.3 s left is the veil coming (240 ms), the page changing under it, one software frame of the map and the veil going. The check knows the canvas is the same one.
- **A first switch** is no sooner here, and 1.3 s later by this measure. The map’s making is the whole of it in software (about 5 s of scene and shaders); fetching its code at idle saves the fetch, which a local server makes nothing of (the requests after the press fell from 398 to 95). The 1.3 s is the veil’s lift: it now lifts on the drawn map, and its 360 ms fade is sampled across software frames of 0.5 to 2 s, where before it lifted at 0.4 s onto the loading page. On a chip that draws a frame in 16 ms the lift is its 360 ms.
- **The press back** is answered in 0.8 to 1.3 s here, as before: the map’s software frame is in the way of the click. Unchanged, and a real chip’s to say.

## Held by the check

`BASE=http://127.0.0.1:4173 node scripts/view-way-check.mjs`, seven checks, all passing here (about three minutes in software): the way there and back with the veil’s line and bar while the map is made and no loading page seen; the kept map (the same canvas back, no loading page, no bar, the page’s scroll 1,300 px down kept to 4 px); a parked map let go after `?park=2` and made again under the veil; the caption’s words on both sites and the key both ways, with the map’s code fetched before any press; a link across; less motion (no veil); a phone (the card, the key does nothing, none of the map’s code fetched).

## Proved

`proofs/Proofs/ViewWay.lean` (`cd proofs && lake build Proofs.ViewWay`: built with no warning): the veil never lifts before it has covered the page, never after its longest, and on a view drawn in time exactly `settle` after its drawn frame; the kept scroll comes back where it was.

## The pictures

| file | what it shows |
| --- | --- |
| `1-the-switch-says-where-light.jpg`, `2-…-dark.jpg` | the caption under the nav’s switch, the pointer resting on Universe: “Universe · the Résumé station” and the key, light and dark |
| `3-the-veil-says-how-far.jpg` | a first switch, the map being made under the veil: where the press goes, a hairline bar, “Fetching the world 15%” |
| `4-the-switch-on-the-map.jpg` | the caption under the map’s switch, on the HUD’s glass: “Classic · the Résumé page” |
| `5-the-map.jpg` | the map at the Résumé station, the switch in the same corner |
| `6-back-where-the-page-was-dark.jpg` | back by the key from 1,400 px down the résumé: the page where it was left |

## Fixed by looking

- **Keys under a classic page.** A parked scene still heard the window’s keys: the arrows and Space would have flown the ship under the page being read. `scene.js`’s `park` makes it deaf.
- **A silent map.** Fading the runtime’s audio bus at the park, as an unmount does, disconnects it, and a map shown again would have had no sound: the bus is left, and the scene stops its own sounds.
- **The nav put away.** Read down a page, the nav hides and its switch with it; the key is then the way across, which is how the check crosses from 1,300 px down.
- **A lift held back by a frame.** The veil’s lift was a timer set as the map said it was drawing, and a software frame held the timer back about a second; a view whose drawn frame is already past is lifted on at once.
