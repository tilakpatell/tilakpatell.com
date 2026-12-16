# The lock-on and the flight sight: one instrument

2026-12-15. The owner, today: “I really dont like the lock on gui and visuals and stuff improve all aspects of it”. Earlier: “The current space combat is lackluster and targetting sucks its like one of the odler games”, and “Make sure this is tested and works and photorealistic and not like a 50 year old game”.

This is the design for everything a pilot sees of targeting and the fight on the flight HUD, on the universe map and in the galaxy, which share one kit (`src/runtime/hud/flight/`). It is the drawing of [the space combat design](2026-12-15-space-combat-design.md)’s §3.7, “What the pilot sees”, and changes none of its rules: what is picked, where the lead is, when a shot will land and what a hit did stay `src/lib/combat/flight/`’s. The hard limit of [the research note](../../research/2026-12-15-space-combat-genre.md) holds: mechanics are learnt, no game’s or film’s HUD shape, layout, name or look is copied, and no still of one is in the repository.

## 1. What is wrong today

Read from the kit on `main` at `2df127fa` (`FlightHud.jsx`’s `FlightOverlay`, `flight.css`, `frame.js`); the pictures of it come with the first pull request that changes a mark, taken before and after by the same script (§9).

| | fault | where |
| --- | --- | --- |
| S1 | **Seven marks, seven drawings.** The reticle is a 24 px ring of 1.5 px with a dot and a tick; the lock is four 9 px corners in red; the lead is a 9 px diamond; the hit arc is a 5 px conic band; the missile ring is a 3 px conic band; an arrow is a filled 14 px triangle; the kill is two gradients crossed in the ring. No two share a weight, a corner or a way of saying “on”. | `flight.css` |
| S2 | **The lock is not the target’s size.** Its box is 2.6 times the target’s size on screen, never under 30 px nor over 140, so a far fighter wears a box many times its hull and a near capital ship a box inside it. | `frame.js`, `BRACKET` |
| S3 | **Glow on everything.** A red `drop-shadow` on the corners, the lead, the missile ring and the diamond; a `box-shadow` on the hot reticle, the hit and the kill. The rule keeps a glow for a state that matters (`docs/health/RULES.md`, “The worlds’ HUDs”). | `flight.css` |
| S4 | **Three things change when a shot will land.** The reticle turns red and glows, the lock’s corners turn white and thicken, the lead fills white. The design asks for one. | `[data-hot]` on three parts |
| S5 | **“Now” is colour alone.** The reticle’s ring is the same ring, red. A pilot who does not see red from white is told nothing. | `.universe-reticle[data-hot]` |
| S6 | **The lead says nothing of its worth.** A diamond wherever the solver put it, as sure of a jinking fighter as of a freighter; it is written where the solver says each frame, so it shakes with the target. `sight.quality()` exists to be drawn and is not. | `frame.lead` |
| S7 | **Names and ranges are bare type under the box**, in two lines with a bar under them, over whatever the picture holds there; the rule is text over 3D on glass. The bar is the target’s state a second time: the card has it, and the ship itself shows it (§4.3 of the combat design). | `.universe-lock-name`, `-dist`, `-hp` |
| S8 | **Up to three more red arrows pulse at the edge** for everything after you, beside the lock’s. The design gives the edge one arrow. | `.universe-threat` |
| S9 | **Nothing scales.** Every size is a bare pixel count, the same on a 1280 px laptop, at 3840 px and on a tablet held at arm’s length. | `flight.css` |
| S10 | **All of it is a flat sheet over the canvas**: the cockpit’s frame, the ship’s own hull and the picture’s lens are behind it, so it reads as pasted on. | DOM spans |

## 2. One language

The sight is one instrument, drawn by one hand. Every mark is made of the same four things and no others.

**2.1 The line.** One stroke, `--sight-line`, round-ended, with a thin dark keel under it (`--sight-keel`, a 1 px offset shadow of the page’s dark at 0.7, no blur) so it holds on a sunlit planet and on the black alike. The keel is contact, not glow. No mark is filled; a mark is line and gap.

**2.2 The unit.** Every length is a multiple of `--sight-u`, set once on `.universe-hud`:

| view | `--sight-u` | `--sight-line` |
| --- | --- | --- |
| up to 1080 px tall (1280×720, 1920×1080) | 1 px | 1.5 px |
| taller | height / 1080 (1440 → 1.33, 2160 → 2 px) | 1.5 u |
| a coarse pointer (a supported tablet) | × 1.25 | 1.5 u, so 1.9 px at 1180×820 |

So the reticle is the same share of the picture at 1280 and at 3840, and a tablet’s is a quarter larger for the arm’s length. Type does not scale with it: it stays the HUD’s tokens (`--hud-fs-label`, never under 0.7 rem).

**2.3 One ink, one accent.** The ink is `--sight-ink` (white at 0.86): every mark at rest. The accent is the map’s `--hot` (a ship’s own, as now): only for a thing that is live against you or under your guns at this instant, which is three states (§3: the reticle’s “now”, a missile locked, a hit on you). A friend’s green and a neutral’s grey stay the tokens they are (`--hud-friend`, `--hud-neutral`), and the lamps’ amber and red are damage’s (§3.8). Nothing else is coloured.

**2.4 State is shape first.** Every state differs from its neighbours by its outline; colour is added to it, never alone:

| what | at rest | the state | by shape | and colour |
| --- | --- | --- | --- | --- |
| reticle | four arcs of a ring, open at the four quarters, a dot | **now** | the arcs close to a whole ring, a third smaller, the dot gone to four inward ticks | accent |
| pick | four corners (a foe) | a friend | four arcs: the corners rounded | friend |
| | | a neutral | four flat ticks at the middles of the sides, no corners | neutral |
| lead pip | two half rings apart | sure | the halves meet | ink throughout |
| missile | an arc growing round the pick from the top | locked | a whole ring, the four corners turned to points on it | accent, and the one glow |
| lamp | an empty outline | under 0.6 | half filled from the foot | amber |
| | | under 0.25 | filled, a stroke through it | red |

**2.5 Motion.** A state changes in `--t-fast` (150 ms), ease-out, by the properties that draw it (a gap, a scale, an opacity), never a flash. Three things move for longer: the pick settling on (the corners come in from a quarter wider, 180 ms), a hit’s ticks going out (250 ms) and the hit arc fading (500 ms, as now). Nothing loops but the incoming missile’s mark. With motion reduced every one of these is a cut: no settle, no ticks flying, the arc on and then off, the missile’s arc in quarters (as now), the incoming mark steady. That is written once, in the sheet’s one `prefers-reduced-motion` block, as rule 9 asks.

**2.6 Glow.** One: the missile’s ring once locked (a state that matters, a lock on). The reticle’s “now”, the hits, the pick and the pip have none.

**2.7 Words.** A name and a range are one line on the HUD’s glass (`--hud-glass-ui`, `--hud-hairline`, the kit’s corner `--hud-radius` by two thirds), sans for the name and mono for the figure, beside the mark and never under the reticle’s path to it.

## 3. The marks

**3.1 The reticle and its “now”.** Where the guns meet, as now (`frame.reticle`). At rest: a ring of 13 u radius drawn as four arcs of 62°, open at the top, the foot and both sides (so the target is seen through the gaps along the axes a pilot corrects on), and a 1.5 u dot. **Now** (`data-hot`): the arcs lengthen to meet (a whole ring), the ring draws in to 9 u, the dot becomes four ticks of 3 u pointing in from the ring, and the line takes the accent. It is the only mark `hot` changes: the pick and the pip no longer read it (S4). A world’s tokens (`--hud-reticle-line`, `--hud-flight-face`) keep working.

**3.2 The hit, the kill, the weak spot.** On the reticle, outside the ring, so they never hide the “now”:

- a hit: four ticks of 5 u on the diagonals, from 15 u out to 20 u, there for 250 ms and drawing outward 3 u as they go;
- the first hit on a fresh target (§4.3 of the combat design): the same, 7 u long;
- a weak spot (`crit`): the four ticks doubled (two parallel strokes a diagonal), in amber;
- a kill: the diagonal ticks at 9 u and four more on the axes, a ring of eight, held 330 ms as the kill’s flag is.

No scale-up of the whole reticle, no white flood, no glow.

**3.3 The pick’s mark.** One, on the one picked target (`frame.lock`), nothing on any other ship. Four corners, each arm a fifth of the side and between 5 u and 14 u, on a square whose half-side is the target’s true radius on screen plus a clear margin of 4 u:

```
r = size / (z × tanHalf) × (h / 2)          the hull’s radius on screen, as frame.js has it
side = 2 × clamp(r + 4u, 9u, 0.42 × view height)
```

The 9 u floor is “no smaller than can be seen”; the ceiling keeps a capital ship’s corners on the screen. `BRACKET.k` goes from 2.6 to 1 (S2). It settles on once when the pick changes (2.5) and is otherwise still; it does not react to `hot`. Its side is its shape (2.4).

**The tag.** `Name · 2.4` on one line of glass, off the mark’s upper right corner (its lower left when the mark is in the screen’s upper right ninth), joined to the corner by 6 u of line. Only while picked. The bar under the bracket goes (S7): the target’s state is on the ship (shields that flare, a hull that smokes and burns, as the combat design’s §4.3 builds) and its numbers stay on the card (`.fc-target`: name, range, side, hull; shields beside the hull once the rules hand over a share).

**3.4 The lead pip.** One (`frame.lead`), only on a foe or a neutral, only while a shot would reach (`lead.t ≤ life`, as now) and on the screen. Two half rings of 5 u radius, left and right, each pushed out from the centre by

```
gap = (1 − q) × 6u,   q = sight.quality() eased
```

so at `q = 1` they are one small ring and at `q = 0` two brackets 12 u apart with the lead between them: a pilot sees how far to trust it (S6). The point itself is the rules’ lead and nothing else. Two easings keep it steady, both in the kit (`frame.js`, pure, tested):

- `q` follows the solver’s quality at a rate of 6 a second (a first-order lag), so the halves breathe, never flick;
- the pip’s place follows the projected lead by a critically damped spring of 22 a second, which settles in under a tenth of a second and removes a frame’s shake. It is held to the truth: `scripts/flight-probe.mjs lead` reads the pip against the rules’ lead, and the kit’s own test holds the lag under 2 px for a target crossing at the fastest rate a hunter flies, and at zero once still. With motion reduced the spring stays (it removes motion).

The pip does not change on “now”; the reticle arriving on it is the event.

**3.5 Off the screen.** One arrow for the pick: an open chevron of two 9 u strokes at 100° (line, not a filled triangle), 28 px in from the edge as now, pointing the way, with the range on its glass beside it on the inner side (the name too while there is room; never cut by an edge). Its side keeps its shape: a foe the bare chevron, a friend a chevron with a small arc at its base, a neutral with a flat tick. As the target comes in, the chevron’s two strokes are the nearest corner of the mark: it opens to the four corners over the settle (2.5), so the arrow *becomes* the mark.

**The threats’ three arrows go** (S8), as §3.7 of the combat design says: what is after you is told by the hit arc, by the radar, and by the sight itself, which takes what is on you when nothing is ahead (§3.2 of that design, on `main`). The mates’ arrows, the pod’s and the way’s are not targeting and keep their meaning; they take the chevron and the tag so the edge is one language.

**3.6 The missile lock.** On the pick’s mark, at its corners’ radius plus 5 u. Acquiring: an arc from the top, clockwise, as long as `lock.acq` of a turn, on a faint whole ring of the ink at 0.2; in quarters with motion reduced, as now. Locked: the ring whole in the accent, with the one glow, and the pick’s four corners drawn as four points on the ring (the square gone: a lock is round). The tone is `ordnance.js`’s and is not changed here.

**3.7 A missile on you, and the hit arc.** The incoming missile: a small diamond of four strokes (not corners: it is not your pick) where it is, or the chevron at the edge, in the accent, with its range; it is the one mark that pulses, and stands still with motion reduced. The warning keeps its words on its glass under the reticle.

The hit arc: a line arc of 60° at 66 u round the reticle toward where the hit came from, `--sight-line` doubled at its middle and tapering to nothing at both ends, accent, for `HIT_ARC` seconds and fading through its last 500 ms. One arc a hit; a second hit from elsewhere moves it.

**3.8 The system lamps.** Four on the flight panel, in the ship’s block of the cluster under the speed: engines, wings, guns, shields, from `struck.damage()` (each 1 → 0) once #2818 is on `main`. A lamp is a 14 px glyph (the house icons, one a meaning) in an outline of the kit’s row corner: at 0.6 and over it is the cluster’s quiet ink and the row says nothing; under 0.6 half filled and amber; under 0.25 filled, struck through and red (2.4). The worst one’s word is said beside the row while any is under 0.6 (“Engines 40%”, sentence case, mono for the figure). Numbers through refs. On a touch screen, where the cluster keeps only the deflectors, the four lamps sit in a row over them. The quiet HUD brings them out while any is under 0.6.

**3.9 A capital ship picked.** Its parts’ marks (§6.1 of the combat design) are the pick’s corners at a part’s size, one on the part the sight is on; the next by the cycle are a single tick each. Built when the rules hand the parts over; nothing here blocks it.

## 4. In the picture

The design’s end is that these are not a sheet over the canvas (S10). `src/runtime/hud/flight/sightLayer.js` (new; three, so it sits in the runtime beside the kit’s other drawing): one instanced mesh of line quads in the map’s own scene.

- **At the target’s depth.** The pick’s corners, the pip and the missile ring are placed at the target’s (or the lead’s) point in the world, facing the camera, sized from `--sight-u` in pixels by the camera’s own projection, so they have the lens’s perspective and parallax as the ship rolls. The reticle and the hit marks stand at the guns’ meeting point along the nose.
- **Through the lens.** Drawn before the post chain, as unlit emitters under the film’s white (so the ink is paper-white, not a lamp) with the accent’s locked ring alone above the bloom’s knee: the one glow is the picture’s own bloom.
- **Behind what is in front.** Depth-tested against the cockpit’s frame and the flown ship’s own hull only (a layer mask), never against the target or the world: a strut crosses the pick’s corner as a real strut would cross a projected sight, and nothing far ever hides the mark.
- **Type stays DOM.** A name, a range, the warning and the lamps are words on glass; they stay the kit’s spans, placed from the same record.
- **One record.** `frame.js`’s record feeds both; the DOM marks stay as the fallback where a map has no layer, behind one switch, so the move is a mark at a time.

It is proved on one mark first, the pick’s corners (a draw call, eight quads; `renderer.info` before and after in the pull request), judged on the owner’s desktop in chase view and from the seat, then the pip and the ring, then the reticle. No budget is raised.

## 5. What is kept

The record and the writer (`frame.js`, `flightHud.js`: numbers through refs, nothing made a frame, a write only on a change); the attributes the checks read (`data-on`, `data-off`, `data-hot` on the reticle, `data-friend`, `data-neutral`, `data-acquiring`, `data-missile`, `data-low`, `data-shaken`); the rules’ every number; the map’s tints (`--hot`, `--engine`, a ship’s `data-ship`) and a world’s two tokens; the way’s diamond and the flight-path marker’s meaning; the card; the radar; the warning’s words; the tone.

## 6. The order, a pull request a piece

1. This design.
2. The language’s tokens, the reticle and its “now”, the hit, kill and weak-spot marks.
3. The pick’s mark at its true size, its sides, the tag; the bar off the mark.
4. The lead pip: the halves, the quality, the two easings.
5. The edge: the chevron for the pick with its range, becoming the mark; the threats’ arrows off; the mates’, the pod’s and the way’s in the same stroke.
6. The missile’s ring, the incoming mark and the hit arc.
7. The four lamps (after #2818).
8. `sightLayer.js`: the pick’s corners in the picture; then the rest.

## 7. What is asked of the rules

Nothing blocks pieces 2 to 6. From the combat session, a line each when it can: the pick’s shield share (`lock.shield` 0–1, for the card); whether a hit was the first on a fresh target (for 3.2; until then every hit is the plain tick); the parts of a picked capital ship (3.9).

## 8. What is tested, and how it is checked

- **Pure, beside the file.** `frame.test.js`: the pick’s side from `size`, `z`, the lens and the unit (true size, the floor, the ceiling); the pip’s gap from quality; both easings (the lag’s bound, zero at rest, no jump on a new pick); no lead on a friend; no threats’ arrows. `flightHud.test.js`: each attribute and custom property written once a change, and nothing written on a still frame.
- **The sheet.** `flight.test.js` (new) reads `flight.css` as text: every sight length is a multiple of `--sight-u`, every stroke `--sight-line`, one `filter`/`box-shadow` glow in the sight’s rules (the locked ring), one reduced-motion block. `corners.test.js`, `tokens.test.js` and `tints.test.js` as they are.
- **In a browser.** `scripts/flight-hud-style-check.mjs` writes the styles before and after each piece (its states grow by the new ones: “now”, each side, acquiring and locked, the pip at three qualities); `scripts/flight-mark-check.mjs`, `incoming-check.mjs`, `hud-overlap-check.mjs`, `touch-flight-check.mjs` and `flight-probe.mjs` (`sides`, `lead`, `missile`, `arc`, `tap`, `threats`) read these marks: where a mark changes by this design the check is changed to the new rule in the same pull request and the pull request says so (`threats` becomes “no arrow for a threat that is not the pick; the sight takes it”). None is loosened.
- **Every hand.** Keys and mouse, a controller, and touch on a supported tablet (`touch-flight-check.mjs` at a tablet’s size); phones stay on the Classic site and nothing here opens a way in.
- **Pictures.** `scripts/flight-sight-shots.mjs` (new): a target in each state (picked far, picked near, “now”, off the screen, a missile acquiring and locked, a friend, a neutral, a hit, a kill, shields low), in chase view and from the seat, on both maps, at 1280, 1920 and 3840 wide and at a tablet’s size, with motion reduced as a second pass. Layout and behaviour are judged where it is run; the look is judged on the owner’s desktop (`node scripts/desktop/proof.mjs script --script scripts/flight-sight-shots.mjs`), before and after.

## 9. Not in scope

The rules of targeting, the lead’s solver, the help with the aim, the enemy’s pilot, damage and destruction (the combat session’s); the shields’ flare and the hull’s smoke on the target itself (the combat design’s §4.3); the radar’s picture; the cluster’s other blocks; the crosshair on foot; a first-person cockpit’s own instruments; any change to a model.
