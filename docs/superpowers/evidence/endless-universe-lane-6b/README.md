# Endless universe, lane 6b: the map, second half. Evidence

The nav map shows the endless universe: the generated places round the ship by level of zoom, the events going on, the places you’ve been or seen named, other pilots, far fights and traffic, searched, picked and timed. Plan: `docs/superpowers/plans/2026-10-18-endless-universe-lane-6b-map-2.md`. Spec: `docs/superpowers/specs/2026-10-18-endless-universe-design.md`, sections F and G.

## Task 1: the before

Taken on 30 November 2026 on `eu/lane-6b` at `6b9637425`: the branch’s start, `a0e295b6a` (`main` at `0e6bad63d` with lane 4b’s Tasks 1 to 19 and all of lane 5b), and this lane’s revised plan, which changes no code. Headless Chromium in software GL, on a machine shared with lane 4b’s gate (a load of 4 to 14 throughout).

### How

- The dev server: `npx vite --config lab/6b-t1/vite.lab.config.mjs --port 5193 --strictPort`. That config is the project’s with the linked `node_modules` allowed (this checkout’s is a link to the main checkout’s, outside Vite’s allow list), as lane 5b served its checks. It isn’t committed (`lab/` is ignored).
- Every browser command ran with `CHROMIUM` and `CHROME` set to `/opt/pw-browsers/chromium-1243/chrome-linux64/chrome`, and `BASE=http://localhost:5193`.
- The shots: `QUALITY=mid OUT=<dir> node scripts/navmap-check.mjs <mode>` for `endless`, `far`, `phone`, `minimap` and `desktop`, and `QUALITY=low` for the two that show a phone, `phone` and `endless` (its `24`). `minimap` turns 3D off, so it has no tier.
- The check gained `QUALITY` here (the device tier, `low` by default, so every mode runs as it did), so the shots could be taken at `mid`. The after shots take the same commands.
- `endless` writes JPEG at 80 itself. Lane 6a’s modes write whole-page PNGs; each was made a JPEG at 80 with ImageMagick (`convert <png> -quality 80 <jpg>`). Every picture is under 1 MB.

### The `endless` mode

Shots only, every wait on a condition. A zoom waits till the chart’s range rings have moved, then stood still for three frames. Each wait is capped at five minutes (see “At low”, below).

1. The falcon where it starts, the map opened with M at its open view (the universe level at home), then + till the neighbourhood: `19-endless-home`.
2. `toSystem(page, 'E:1,0:0')` (`scripts/lib/navmap.mjs`): Ledex, the ship parked 3,961 out on +z, facing its star. The map opened with M.
3. The wheel turned in over the chart’s middle till the system level: `20-endless-system`.
4. − till the neighbourhood: `21-endless-neighbourhood`.
5. − till the universe: `22-endless-universe`.
6. A 390 × 844 context with touch, the same `toSystem`, the map opened on its list, the “Star systems” group scrolled to: `24-endless-phone`.

Its checks, at `mid` and at `low` alike: the map opens at the universe level at home; 2 presses of + bring the neighbourhood; the ship reaches Ledex; 10 turns of the wheel bring the system level; 1 press of − the neighbourhood, and 8 more the universe; on a phone the map opens on its list. All ok, and no page errors.

`toSystem(page, 'E:9,0:0')`, tried once from the spawn at `mid` (`lab/6b-t1/try-e9.mjs`, not a shot): it teleported into `E:9,0`, waited for the sector, and returned Loui (`E:9,0:0`, at 1,113,049, −89, 20,952; span 1,730) in 29.1 s, the ship parked at z 24,182, heading 0, pitch 0. Its first try timed out after 60 s: the script didn’t wait for the scene to run. The scene’s clock stands at 0 till its shaders are in (about 210 s after the ship exists, at that load), and lane 2 loads nothing till then. The check’s `open` waits for the map button, and with that wait it came back. So `toSystem` wants a running scene, as every check gives it.

### The shots

Each `before/<n>.jpg` is at `mid`; `before/low/` holds the phones at `low`.

| shot | before | after |
| --- | --- | --- |
| `19-endless-home` | the hand-made core at the neighbourhood round home: The Wanderer, Aurelia, The Maw, The Graveyard, Glacia, the Curve and the home system, four sectors’ names | the same at the neighbourhood round home with 120 generated systems in: every one of the core’s seven names on its side, the generated names round and between them |
| `20-endless-system` | by Ledex at the system level: nothing on the chart but the ship and Home pinned to the rim, though a generated system is a few thousand off | by Ledex at the system level: its star and 14 planets at the top, the things between the systems round the ship, and the traffic close in |
| `21-endless-neighbourhood` | the same, just past the system level | just past the system level: Ledex, two generated places at the chart’s foot, and two far fights on their stems |
| `22-endless-universe` | the hand-made places far off (Avengers HQ, Cybertron, Invincible, the Curve, The Wanderer, Aurelia, The Maw, Glacia, the Maelstrom, Albuquerque, The Caribbean), no generated place | at Naerphae (`E:1,0:1`), jumped to from its mark: the hand-made places, and the generated ones of the universe level, the gargantuans and the places you know (Naerphae and Ledex among them); “At Naerphae” and “Held by the DEA” in the status |
| `24-endless-phone` (and `low/`) | the list by Ledex, “Star systems” 45: the hand-made gate systems only | inside Ledex’s zone, the list: “Star systems” 46, Ledex among the gate systems (the open view is the universe level, where the generated places are the ones you know and the gargantuans); `low/` is Task 12’s |
| `23-endless-search` | (new) | Ledex searched for and picked: its card, “Held by the DEA”, its times (2.5 s, 8.6 s, 16 s), the course to it and the flare going on beside it |
| `25-endless-phone-small` | (new) | the same list at 360 × 640 |
| `1-navmap` | lane 6a’s opening view at home, at the universe level: the hand-made places and regions, no generated place | the same view: every hand-made name of the before, and the three gargantuans in range named (Phaephuxte, Imane, Phophia) |
| `8`–`11`, `17`, `18` (and `low/`) | the phone: the map, its list, a pick, the chart, zoomed, on its side | the same, the generated places round home on the phone’s chart; `low/` is Task 12’s |
| `12-minimap-flat`, `13-minimap-teaser` | the flat map with 3D off, and Home’s teaser | unchanged (no scene, no generated place) |
| `14-far-ship`, `16-far-ship-pinned` | the ship 250,000 out, and pinned to the rim | the same, with the generated places round the ship |

`desktop` stops before its other shots (below), so `2` to `7` and `15` aren’t taken.

### The checks as they stand

| check | tier | result |
| --- | --- | --- |
| `endless` | `mid` | 7 of 7 ok, in 21 min |
| `endless` | `low` | 7 of 7 ok, in 20 min (with the five-minute waits) |
| `far` | `mid` | 3 of 3 ok |
| `phone` | `mid`, `low` | 10 of 10 ok, both |
| `minimap` | none | 5 of 5 ok |
| `desktop` | `mid` | 9 ok, then 1 failed and it stopped |

- **`desktop`**, as lanes 4b and 5b found: “it opens at the neighbourhood’s zoom” fails (it opens at the universe level: `openView` opens on `CHART_VIEWS.all.r`), and the drag that follows finds no place’s name near the chart’s middle and throws (`navmap-check.mjs:156` now, `:154` before this task’s lines). It is lane 6a’s check against lane 6a’s code, and stays as it is (the plan’s finding 23).
- **At low.** The first two runs of `endless` at `low` stopped at its first step: M opened the map, but lane 6a’s `navOpen` (60 s) timed out waiting to see it. A probe (`lab/6b-t1/probe-m.mjs`) found the map open and the page all but stalled: 0.55 s of the scene’s clock in 30 s, and a screenshot timing out at 30 s. At `mid`, and on a phone at `low`, it opened within the 60 s. So the mode’s own waits and its screenshots are capped at five minutes, and it passed. Software GL on a shared machine; a real chip would say whether `low` on a desktop’s window is slow there too.

### Frame times

`BASE=http://localhost:5193 QUALITY=mid OUT=lab/perf/6b-before-mid-<n> node scripts/perf-probe.mjs universe`, three runs one after another, nothing else of this lane’s running (`lab/perf/` is ignored). Its 1470 × 956 @ 2 view. Each phase’s p50 in ms; the spread is the highest less the lowest.

| phase | run 1 | run 2 | run 3 | median | spread | after: median | after: spread |
| --- | --: | --: | --: | --: | --: | --: | --: |
| load | 0.4 | 0.5 | 0.4 | 0.4 | 0.1 | | |
| settle | 0 | 1,141 | 0 | 0 | 1,141 | | |
| idle | 3,087 | 1,254.7 | 2,850.2 | 2,850.2 | 1,832.3 | | |
| fly | 2,212.4 | 1,227.9 | 2,201.5 | 2,201.5 | 984.5 | | |
| play | 2,212.4 | 1,227.9 | 2,109.1 | 2,109.1 | 984.5 | | |

| | run 1 | run 2 | run 3 | after |
| --- | --: | --: | --: | --: |
| ready, s | 165 | 135.1 | 134.2 | |
| play: draws | 98 | 88 | 88 | |
| play: thousands of triangles | 486 | 478 | 481 | |
| programs | 184 | 184 | 184 | |
| load average, start to end | 7.2 to 7.9 | 7.9 to 4.6 | 4.6 to 7.8 | |

A frame or two a second (a `settle` with no frame in it reads 0). The after passes, phase by phase but `load`, when its median p50 is no more than the before’s median plus the larger of 2 % and the before’s spread. With spreads of 1 to 1.8 s, that says only that nothing got much slower: the 2 % wants a real chip. Draws and triangles are the plan’s other measure (Task 12), and this lane draws nothing new in 3D.

## The chart’s ask

### Task 5: what a view lists, in Node

`chartPlaces` (`src/components/universe/charted/pick.js`) over the 27 sectors round `E:1,0`, timed in a scratch test under `lab/6b-t5/` (ignored; run with a Vitest config of its own there, since the project’s leaves `lab/` out). It built the 27 once with `fullSector` (0.8 to 1.1 s), called each level five times to warm up, then timed 20 calls at the neighbourhood (range 250,000) and 20 at the system level (7,000), each focused on a different one of `E:1,0`’s systems: three runs of that, one after another. Medians in ms, on 30 November 2026, with another lane on the machine (a load of 0.5 to 4).

| level | range | rows | run 1 | run 2 | run 3 | bound |
| --- | --: | --: | --: | --: | --: | --: |
| neighbourhood | 250,000 | 120 | 1.31 | 1.26 | 0.80 | 2 |
| system | 7,000 | 25 | 1.42 | 0.54 | 0.37 | 2 |

The universe level, the gargantuans alone, is about 0.1 ms. A first run at a system pays for its lattice things’ names once (lane 3’s `thingRow`, about 20 µs each, kept with the sector after).

- **The first cut was over at the system level:** 2.3 to 3.6 ms, nearly all of it lane 3’s `placesAround` reading all 27 sectors (7,400 systems, and every comet on its ellipse). `placesAround` already keeps its nearest by a partial selection, so the plan’s first remedy was there. What was left: a sector whose cube, grown by how far anything of it reaches past it, is out of range has nothing in range, and isn’t handed to `placesAround`. Each sector’s reach is worked out once and kept with it (a system twice its reach, as far as `placesAround` looks for its bodies; a mover to the edge of its whole path; the lattice by its biggest thing, as `placesAround`’s own gate takes it). It reads no planet’s moons, which lane 2’s sectors make only when first asked for. Over 900 views (300 foci, three ranges, five times on the clock) the list is the same as `placesAround`’s over all 27, row for row.
- **What the reach costs:** the first ask over 27 sectors not seen before works them out, 2 to 4 ms warm (about 20 ms cold, as the first call in a fresh process); each sector after is about 0.1 ms, once.
- **The neighbourhood** picks its nearest by a quickselect from the start, as `placesAround` does. Its first cut was 1.3 to 1.5 ms; reading a list’s number once a list, from its first row, rather than every row’s, took it to the numbers above.

### Task 6: a long trip, timed

`tripTime` for a hand-made place past the autopilot’s reach flew 150 s of it first, 4,500 steps a drive, then took lane 3’s formula: about 63 ms a drive here, so fifty far trips took 3.1 s and fifty through the Curve’s portal 3.3 s (the plan had 77 ms a drive). The formula now comes first: fifty far trips take a few milliseconds, and fifty through the portal about a quarter of a second, the far side’s short leg still flown. `nav.test.js`’s “a long trip, timed without flying it” holds the far trips under a second with no step flown, and the trips through the portal to the far side’s steps alone (a count, not a clock, since PR 6b.1’s review).

### Task 8: the scene’s answer and its chunks, in Node

`createSceneChart` (`src/components/universe/charted/sceneChart.js`) over the 27 sectors round `E:1,0`, timed in a scratch test under `lab/6b-t8/` (ignored; a Vitest config of its own there, as Task 5’s). The 27 are built once (0.8 to 1.3 s). The scene’s places are stood in for by lane 3’s resolver over the 27 (one map, as `scenePlaces` keeps one an update), and the pool by `sectorJob`, its sector handed over as a structured clone, as from the worker. Each `rows(q)` is timed whole, from the outside: the answer and the `want` that runs after it. Medians in ms, on 30 November 2026 with another lane on the machine (a load of 3.6 to 4.6), three runs one after another.

| what | run 1 | run 2 | run 3 | bound |
| --- | --: | --: | --: | --: |
| a neighbourhood (250,000), asked again after `CHARTED.every`, round 20 of `E:1,0`’s systems: 120 rows | 1.07 | 1.10 | 1.05 | 2 |
| the universe level (3,000,000) with `KNOWN.cap` known systems, all at hand and in range, asked 20 times: 120 rows of 2,000 | 0.90 | 0.29 | 0.29 | 2 |
| a chunk at hand (`settleMs`), over the worst case’s fill: 17 chunks of up to 120 ids | 1.85 | 2.03 | 1.34 | 4 |
| a chunk of a fetched sector (`settleMs`): every system of five far sectors known (1,438), searched for round `E:1,0`, 15 chunks, each sector’s first with `withMoons` | 2.78 | 3.48 | 2.03 | 4 |

- **Every number was inside its bound at the first cut,** so nothing was profiled. The known’s rows are kept sorted as the cache or the table changes (gargantuans, then the mark’s priority, then the newer), never on an answer; an answer walks them till it has `CHARTED.max`.
- **The first answer after the table or the cache has changed** sorts the 2,000 again: 2 to 6 ms, 15 ms once cold (the first run’s, in a fresh process). While a fill goes on that is once an answer at most, and the map asks once a second.
- **A fill goes on by itself:** the 2,000 at hand took 17 turns of the event loop and 79 to 372 ms of the wall, with no second answer asked for; the 1,438 fetched took 15.

**In the browser.** Lane 3’s `travel` step of `scripts/universe-endless-check.mjs` now fails a leg unless the place it parked at is among `__universeDebug.charted.known()` as visited (waited for, 30 s at most). `node scripts/universe-endless-check.mjs --quality mid --only travel --url http://localhost:5193`, against Task 1’s dev server (`lab/6b-t1/vite.lab.config.mjs`, which allows the linked `node_modules`): exit 0, no console errors. `E:1,0:0` by super speed and `E:2,0:0` by the jump both parked and known as visited, and `E:1,0:0:0` carried 30 s. Run with its own server first, the same three legs passed and it failed on eight console errors alone, each a 403: its server refuses what comes from the linked `node_modules`, outside its allow list (lanes 4b and 5b found the same in their checkouts: fonts and the basis transcoder), and with that folder allowed there are none. The step never opens the nav map, so the chart has no answer to time there: Task 11’s `map` step times it.

`scene.js` stays 6,248 lines by `wc -l`: the chart’s wiring adds three (its import, its line beside the places and its `dispose`), and three go. The handle takes lane 3’s lookups as one spread of `places.handle` with the chart beside it, where three lines were, and `where()` is made where the handle names it, where a line held it as `whereNow`. `universeStore` comes through the runtime’s index, which `scene.js` imports already.

## Task 9: the chart draws what moves, and the core stays over the generated places

`NavChart` draws the traffic (a dot each, close in), the events going on (a dashed amber ring, named) and the way back (the portal’s glyph: a button when it is a place, a label when it isn’t). The way back and the places you know past the range are pinned to the rim (`placeMarks`’ `pin`). The generated places give way to the hand-made ones (`yields`): the hand-made names go down first as if the generated places weren’t there, and a generated dot on one of their names or dots is `under` and hidden. The nav map hands the chart `liveMarks(now)` whole again, and `drawnLive` is gone, its two tests replaced by their successors: every name the chart lays out at the Potter view is listed, and every named live mark is a fight, an event or the way back.

Two calls the plan didn’t make, each pinned by a test that failed first:
- **A generated place under the core gets no name laid out.** Its `li` is hidden, so a name placed for it would take room from a generated name that shows, unseen (the review’s “no name laid out and never shown”). It keeps the side a hover would show it on. At the home spawn’s open view, 106 of the crowded test’s 120 are under.
- **Its `li` stays, empty, till the list lights it.** Nothing hidden can be clicked or reached by Tab, so a button there does nothing; the light keeps the place on the chart (`keep`), which is never under, and its button comes with it. A glyph is wrapped in a group only when dimmed.

### The render’s time, in Node

A scratch test (`src/components/universe/chart/navchart.time.test.jsx`, run with `npx vitest run` and deleted; a copy is in `lab/6b-t9/`, ignored), on the crowded test’s marks at the home spawn’s open view (the universe level, the 120 known) and at the neighbourhood round home (two presses of +, the 120 not known): `HAND_MARKS` (54), 120 generated rows and 20 live marks (8 pilots, 4 far fights, 6 events, a ship of the traffic and the way back), 194 in all. Ten calls to warm up, then 50 of each, interleaved: `placeMarks` with `yields` and `pin`, `NavChart` with all 194, and `NavChart` with `HAND_MARKS` alone. Medians in ms, three runs one after another, on 30 November 2026 with another lane on the machine (a load of 5.4 to 5.8).

| view | what | run 1 | run 2 | run 3 | bound |
| --- | --- | --: | --: | --: | --: |
| open (universe) | `placeMarks` | 0.92 | 0.80 | 1.08 | 2 |
| | the render, all 194 | 5.65 | 5.49 | 7.34 | |
| | the render, `HAND_MARKS` alone | 2.17 | 2.01 | 3.35 | |
| | what this lane adds | 3.48 | 3.48 | 3.99 | 4 |
| neighbourhood | `placeMarks` | 0.40 | 0.48 | 0.51 | 2 |
| | what this lane adds | 2.23 | 2.20 | 3.21 | 4 |

- **The first cut was over:** 4.99, 6.18 and 5.15 ms added at the open view (a load of 4 to 6). A profile of 200 renders put 64 % of the render in React’s development build (`jsxDEV` and the server renderer’s checks of each prop), about 6 µs an element, and the 120 generated places added 720 elements: a group and a circle a glyph, an `li`, a button, a dot and a name each. The two calls above take that to 282 at the open view (106 empty `li`s and 120 circles, and the 14 shown with their buttons), and the second pass names 14, not 120. No mark is dropped.
- **In React’s production build**, which visitors run: the same marks through a production server bundle (`vite build --ssr`, run once and deleted), three runs: 1.57, 1.39 and 1.25 ms added at the open view (the hand-made render 1.33 to 1.62 ms), 0.80, 1.08 and 0.80 at the neighbourhood. A phone is about four times slower.
- **The hand-made render alone** is 2.0 to 3.4 ms here, not the plan’s 5.5: that was measured with another lane’s whole suite on the machine.

## Task 10: the nav map lists, searches, picks and times the generated places

The nav map asks the scene’s chart for the generated places (`chart/useCharted.js`: at once on a real move or when a search begins or ends, then at most once a second, on a quarter second’s interval, never a frame), and has light rows back. It draws them under the hand-made places, lists them after them (the places in view nearest the ship first, then the places you know), finds them by name, type or id, and picks, times and sends you to them like any other place. A place the scene hasn’t found yet, a known one far off, shows its name and type and “Plotting a course…” while its sector is fetched once (lane 3’s `fetchPlace`), its times “—” till it comes. While the search box holds a query and the scene is still finding places you know, the list says “Still looking through the places you know…”, never “Nothing by that name”. Whose space the ship is in (lane 4b’s holder) is a line of the status, under where the ship is: “Held by the DEA”. With no scene (3D off, failed or lost) none of it is there, and the map is lane 6a’s.

- `src/components/universe/chart/navList.js` (new, pure): `firstPick`, `pickedOf`, `timesFor`, `listOf`, `groupsOf`, `moreOf`, `cameraGoes`, `holderLine`, `markFor`. It imports `../nav`, `../places/ids`, `../words`, `./marks` and `./generated` alone; lane 3’s `places/weight.test.js` still finds no generator behind `NavMap.jsx`.
- `src/components/universe/chart/useCharted.js` (new): `useCharted({ chart, view, ship, search, clock }) → { rows, known, rim, left, marks, more, rowOf }`.
- `src/components/universe/NavMap.jsx` (439 lines at the branch’s start, 491 now): wiring only, and a paragraph of its header on the generated places.
- `src/pages/Universe.jsx`: `<NavMap>` gains `chart`, `look` and `fetchPlace`, each the scene’s while it’s live and null without one.
- `src/components/universe/words.js`: `CHART_WORDS.holder` and `CHART_WORDS.looking`, in the glossary before anything shows them.
- `navList.test.js` (9) and `useCharted.test.js` (8, the hook run by hand under a mocked React, as `online/useOnline.test.js` runs `useOnlineState`): 17 tests, seen failing first (neither module there), then green.

Calls the plan didn’t make, each in a sentence:
- **The page’s pick.** The page’s `selected` is `parseId(param)`, a hand-made universe’s id or null, so a generated place never reached the map; `<NavMap>` now gets `selected ?? place`, the link’s or a trip’s generated place, which `firstPick` takes.
- **`firstPick` gives a place id in its canonical spelling**, so the chart’s `data-pick` and the card agree with the marks’ ids.
- **Distances.** `here` (where you are, and the nearest place) reads the generated rows round the ship: the chart’s while it follows the ship, and the last of those while it looks elsewhere, so revealing a far pick doesn’t move the status line to another place. The stats’ and the list’s distances read the light rows, then the scene’s lookup (`found`), so a pick the scene has but the view doesn’t still has its distance.
- **`dim`** covers every pickable place mark not in the filter or the search, hand-made and generated; the live marks never (the way back stays lit).
- **The list’s count** (“12 places”) shows while a kind or a search narrows it; it used to show whenever the list’s length wasn’t the hand-made list’s, which the generated rows would now make always.
- **Each group of the list carries `data-group`** (its kind’s id), so a check finds “Star systems” when it’s the only group and has no heading.
- **The check’s body moved out at once.** The `endless` mode’s new checks would have taken `scripts/navmap-check.mjs` (555 lines) past 800, so the whole mode is `scripts/lib/navmap-endless.mjs`’s (`endlessMode`, 345 lines), handed the check’s helpers; the check is 468 lines.
- **Check 1’s neighbourhood and check 4’s pick are a few presses of − wider.** Just past the system level (a range of 8,000 to 12,000) only Ledex is in range, the systems some 18,000 apart, so the neighbourhood’s count and a second system to go to are taken two presses further out, still the neighbourhood; `21-endless-neighbourhood` is taken where it was before.
- **Check 5b’s reload is at the map’s own address.** The trip leaves the page at `/universe/<id>`, and a reload there is a link to the place, whose ship jumps to it as soon as its sector comes (the scene’s `travel(props.startAt, 'hyper')`): the first passing run’s far pick came back with the ship there, its times not shown (“3×”). So the check goes back to `#/universe` first, as the plan meant (“at home”), and writes the table (`charted.flush()`) before it reloads.
- **Check 5’s `22` waits for the jump’s picture to go** (`.hyperspace-canvas`, which plays on the wall’s clock past the arrival), and is shot before the search is typed.

### The browser check: the `endless` mode, at `mid`

`BASE=http://localhost:5193 QUALITY=mid OUT=<dir> node scripts/navmap-check.mjs endless`, against Task 1’s dev server (`lab/6b-t1/vite.lab.config.mjs`), with `CHROMIUM` and `CHROME` set. `QUALITY=mid` as the lane’s browser checks run (the mode’s own default is `low`).

**Failing first.** With `NavMap.jsx` and `Universe.jsx` as they were (the wiring stashed; `navList.js`, `useCharted.js`, the words and the check in place): 16 ok, 12 failed, no page errors, in 20 min. The failures, each for the reason the plan expected:
- no generated place ever came onto the chart: round home (0), at the system level (0 planets), at the neighbourhood (0 systems), so no second system to go to and no place gone to or known
- the search for Ledex listed nothing, so Enter picked nothing and the super speed drive read “3×”
- whose space it is never showed on either phone, and their lists’ “Star systems” held the hand-made gate systems alone

What already passed: the zooms, the traffic close in and the solar flare on the chart (Task 9’s), no two names meeting, both phones’ frames, and no page errors.

**Passing.** With the wiring: 37 of 37 ok, no page errors, in 13 min, on the last run (the code as committed). The run’s lines:

```
ok   at home the map opens at the universe level (universe)
ok   + brings the neighbourhood round home (2 presses)
ok   let in, the generated places come onto the chart round home (120)
ok   the chart held still between the two snapshots (1 try)
ok   held off, the core names 7 places at the neighbourhood round home
ok   with 120 generated places in, every name of the core’s is still there, on its side
ok   no two names meet round home
ok   the ship is by Ledex (E:1,0:0), 3961 out from its star
ok   the wheel zooms in to the system (10 turns)
ok   at the system level Ledex’s planets are on the chart (14)
ok   the traffic close in is on the chart (5)
ok   − zooms out to the neighbourhood (1 press)
ok   at the neighbourhood (2 presses more of −) Ledex is on the chart, among 23 generated systems (11 to 120)
ok   no two names meet by Ledex
ok   an event going on is on the chart at the neighbourhood (flare: A solar flare)
ok   searched for, Ledex is listed under “Star systems”
ok   Enter picks it: its card, and its mark lit on the chart
ok   by super speed it takes 8.6 s
ok   picked twice on the chart, E:1,0:1 is jumped to (the ship at E:1,0:1)
ok   − zooms out to the universe (0 presses)
ok   Naerphae (E:1,0:1) is known: on the chart at the universe level
ok   and found by its name
info the ship is by Loui (E:9,0:0), nine sectors out
ok   from Loui, Naerphae is found by name (0.6 s)
ok   till then the list says it’s still looking, never “Nothing by that name”
ok   Enter picks it, its mark lit on the chart
ok   by super speed, from nine sectors off, it takes 18 min 21 s
ok   390 × 844: by Ledex it opens on the list (list)
ok   390 × 844: whose space it is, in the status (Held by the DEA)
ok   390 × 844: on its chart the bar and the side panel fit the frame, the panel 246 px tall
ok   390 × 844: the list’s “Star systems” lists Ledex (Star systems 46)
ok   390 × 844: the side panel scrolls, or holds every row
ok   360 × 640: by Ledex it opens on the list (list)
ok   360 × 640: whose space it is, in the status (Held by the DEA)
ok   360 × 640: on its chart the bar and the side panel fit the frame, the panel 122 px tall
ok   360 × 640: the list’s “Star systems” lists Ledex (Star systems 46)
ok   360 × 640: the side panel scrolls, or holds every row
ok   no page errors in the endless mode
```

In the run, Naerphae was found 0.6 s after its name was typed: the open view at Loui is the universe level, whose answer pins the nearest places you know past the range to the rim (Task 8’s `rim`), and Naerphae, the one place known, was already fetched for it. So that run never needed the “still looking” line; it held that “Nothing by that name” never showed. A probe shows the line itself (`lab/6b-t10/probe-looking.mjs`, ignored): from the falcon’s start, 80 systems made known in eight sectors six to nine sectors out (past the open view’s reach), the map opened and “zzzz” typed, polled every 100 ms:

```
 8.8 s: looking, five sectors to find, E:0,7 asked
10.2 s: looking, three to find, E:-6,6 asked
11.4 s: looking, two to find, E:6,6 asked
12.8 s: looking, one to find, E:9,-3 asked
14.1 s: looking, none to find, nothing asked (the last sector’s places still resolving)
16.7 s: “Nothing by that name”, and no longer looking
```

The first poll came 8.8 s after the typing began: the page was busy (software GL, a load of 4 to 6). The rim had fetched three of the eight sectors before the query. No page errors.

The first passing runs failed three checks and then one, each the check’s own, put right above: the neighbourhood just past the system level holds one system (twice), and the reload at the place’s address took the ship to it.

`here` with 120 rows in view costs 0.48 ms a `where()` tick in Node (a median of 200, warm; the hand-made places alone 0.05 ms), four ticks a second while the map is open (`lab/6b-t10/here.test.js`, ignored).

### Lane 6a’s modes, after

Each on its own, at `mid`, as at Task 1: `far` 3 of 3 ok, `phone` 10 of 10 ok, `minimap` 5 of 5 ok, all with no page errors; `desktop` 9 ok, then “it opens at the neighbourhood’s zoom” failed (it opens at the universe level) and its drag threw (`navmap-check.mjs:157`, the import moved it a line), as at Task 1 and on the branch’s start (finding 23). Their shots, made JPEG at 80, are in `after/`. By RMSE against `before/`: `12` and `13` (3D off) 0 %; `1` 3.5 % and `9`, `10` about 3 %, the open view at home now with the gargantuans named (Phaephuxte, Imane, Phophia) and every hand-made name of the before; the phone’s chart and the far ship 5.6 to 10.5 %, the generated places round them.

### This task’s own checks

- `npx vitest run src/components/universe/chart/navList.test.js src/components/universe/chart/useCharted.test.js`: 17 passed (seen failing first, neither module there).
- `npx vitest run src/components/universe src/pages src/lib/words.test.js scripts/lib`: 418 files, 4,607 tests passed and 1 skipped.
- `npm run lint`: clean. `node scripts/health.mjs --only boundary-breaks,cycles,big-files,loops,glsl-sites`: 473 of 475, 5 of 5, 22 of 22, 55 of 58, 610 of 613, as before.
- `scene.js` isn’t touched: 6,248 lines by `wc -l`. No `requestAnimationFrame` is added (the asks are on a `setInterval`, as `where()` is read).

## Task 11: the endless check finds the ship on the chart, and times the chart

`scripts/universe-endless-check.mjs` opens the nav map with M after each step’s record (`start`, `old-rim`, `boundary`, `system`, `climb` and `gargantuan`) and at the end of each leg of `travel`, and fails the run unless the ship’s marker is drawn inside the chart’s circle (lane 6a’s `shipOnChart`). Each step’s line carries `"map":"ok"` or `"map":"FAIL"`, and each leg prints a line of its own. The new `map` step is `scripts/lib/endless-map.mjs`’s `mapStep`, run after `climb`.

- `scripts/lib/endless-map.mjs` (new, 246 lines): `onChart(page)` → `{ map, why, drawn, inside, edge, readout }`, which never throws and closes a map it left open; `mapStep({ page, fail, until, shots })` → `{ neighbourhood, universe, chunks }` in ms; and its parts, `zoomed`, `pressTurns`, `widest`, `fillTable`, `FAR` and `BOUND` (4 ms).
- **The check’s length.** It was 892 lines at the branch’s start and 894 after Task 8; it is 745 now. It gained three imports, the `map` step’s line and the ship on the chart in `step()` and `leg()`. Three steps went out as they were, so it is back under 800: lane 5b’s `gas`, with the way into a system that `dive` and `gas` find a body by, to `scripts/lib/endless-gas.mjs` (`bodyFinder`, `gasStep`), and lane 4a’s `kinds` and `act` to `scripts/lib/endless-things.mjs` (`kindsStep`, `actStep`). Lane 4b’s `events`, `life` and `arrival` are untouched, so its last merge meets nothing of this.
- **Tests,** on a fake page run in Node as `navmap.test.mjs` runs `toSystem`: `endless-map.test.mjs` (11), seen failing first (no module), and again for the two calls below; `endless-gas.test.mjs` (3) and `endless-things.test.mjs` (3) pin the moved steps’ walk (nearest first, five systems at most; a kind with none near is passed over, one never drawn fails).
- `navmap.mjs`’s header says the endless check now calls `shipOnChart`, where it said it was to.

Two calls the plan didn’t make:
- **Ten presses of − with no wait land as one here.** The first run failed on it (“ten presses of − never brought the universe level”, after the neighbourhood’s median, 2.45 ms, and the fill had passed). A probe (`lab/6b-t11/probe.mjs`, ignored) found the range rings a single step out after the ten. A key’s zoom (lane 6a’s `useChartView`) starts from `glide.current?.to ?? viewRef.current`. A glide is 280 ms, so at a frame or two a second it ends in its first frame, and a press queued behind that frame reads `viewRef`, which only the next render moves on, so each zooms from the view the one before it did. So the step goes out to its widest with ten turns of the wheel over the chart’s middle, with no wait between (a wheel’s zoom is made from the view as it is, so every turn counts: 1.5 a turn, past 3,000,000 from about 130,000). Each press of + and − is waited on till its zoom has landed (the rings moved, then held still for three frames, as `navmap-endless.mjs` waits), and then on the answer.
- **The presses of − and + end on a whole turn,** so the view ends where it began. With each press waited on till it lands (two to four seconds here), the map’s own ask, once a second, brings most of the 20 answers: 29 over 6 presses at the neighbourhood and 24 over 6 at the universe level. Each is the scene’s `rows(q)` worked out again for the view, so the median is the same measure.

### The run, at `mid`

`node scripts/universe-endless-check.mjs --quality mid --only start,old-rim,boundary,system,climb,map --url http://localhost:5193 --shots lab/6b-t11/shots`, against Task 1’s dev server, with `CHROMIUM` and `CHROME` set, on 30 November 2026 (a load of 2.6 to 3.1): exit 0, no console errors, in 6 minutes.

```
start     {"at":[-299,0,148],"sector":"E:0,0","loaded":27,"built":[],"workMs":1.8,"discs":214,"calls":92,"tris":522518,"around":{"count":6,"nearest":193.72701349849441},"pops":{"count":0,"px":0},"map":"ok"}
old-rim   {"at":[47000,0,0],"sector":"E:0,0","loaded":27,"built":[],"workMs":1.3,"discs":235,"calls":36,"tris":101329,"around":{"count":15,"nearest":3599.922653015442},"pops":{"count":0,"px":0},"map":"ok"}
boundary  {"at":[61000,0,0],"sector":"E:1,0","loaded":36,"built":[],"workMs":2,"discs":250,"calls":33,"tris":78435,"around":{"count":10,"nearest":4617.648777856878},"pops":{"count":0,"px":0},"map":"ok"}
system    {"at":[67231,8701,3370],"sector":"E:1,0","loaded":36,"built":["E:1,0:256"],"workMs":2.4,"discs":268,"calls":46,"tris":213871,"around":{"count":15,"nearest":2059.8450956769575},"pops":{"count":0,"px":0},"map":"ok"}
climb     {"at":[0,50000,3000],"sector":"E:0,0","loaded":36,"built":[],"workMs":1.6,"discs":254,"calls":30,"tris":42911,"around":{"count":15,"nearest":3716.2203165232545},"pops":{"count":0,"px":0},"map":"ok"}
map       by Ledex (E:1,0:0), in E:1,0: the map opens at the universe level
map       2 presses of + to the neighbourhood and one more (neighbourhood): 72 systems on the chart of 120 generated marks, E:1,0:0 among them; the readout “Sector 1, 0, 0 · 1,600 ship-lengths above the disc”
map       the neighbourhood (neighbourhood): 29 answers over 6 presses of − and +, a median of 2.2 ms (bound 4)
map       the table filled to its cap: 1977 systems at hand and 20 of E:5,-3, 1997 new, 2000 of 2000 known
map       the universe level, the table full: nothing pending 1.6 s on
map       the universe level (universe), the table full: 24 answers over 6 presses of + and −, a median of 0.5 ms (bound 4)
map       the chunks of its work, the last 20: a median of 3.2 ms (bound 4)
ok
```

The chart’s three medians in the browser, each over the last 20 (`__universeDebug.charted.ms()` and `settleMs()`: the work alone, timed round `rows(q)` and round each chunk, so software GL’s slow frames aren’t in them):

| what | median, ms | bound |
| --- | --: | --: |
| an answer at the neighbourhood (about 130,000 and 194,000) | 2.2 | 4 |
| an answer at the universe level (2,000,000 and 3,000,000), the table full | 0.5 | 4 |
| a chunk of the work off the answers: the 1,977 ids at hand and `E:5,-3`’s twenty | 3.2 | 4 |

- The fill’s 1,997 new ids made the table 2,000 of 2,000 with nothing dropped (three were known from the steps before). Once at the universe level the chart had nothing pending 1.6 s after its first answer there. Most of the ids at hand are resolved while the map is still at the neighbourhood, whose range takes in most of the 27 sectors: in the probe, filled the same way, the sectors pending there went from eight to one in 15 s, with no press.
- The chunks’ median is the nearest its bound (Node: 1.3 to 2.0 ms at hand, 2.0 to 3.5 fetched, Task 8). The probe’s, at the neighbourhood only, was 3.6 ms.
- The shots, `after/map-neighbourhood.jpg` (72 generated systems at the neighbourhood round Ledex; no two names meet, by eye) and `after/map-universe-full.jpg` (the universe level with the table full), are each under 110 KB.

**The paths it moved, and the legs.** `--only start,kinds,travel,gas`, the same way: exit 0, no console errors. Every one of the 18 kinds was drawn near, and then:

```
travel    E:1,0:0 by super: parked at 131792,416,-4335
travel    E:1,0:0: {"map":"ok"}
travel    E:2,0:0 by hyper: parked at 208458,-333,-47247
travel    E:2,0:0: {"map":"ok"}
travel    E:1,0:0:0 by super: parked and carried 30 s
gas       E:1,0:0:0: turned back, and out of its air for 30 frames (at 1.02 of its air's top at the nearest)
ok
```

`act` wasn’t run: lane 5b found its salvage broken on `main`. `scene.js` isn’t touched (6,248 lines by `wc -l`).

## PR 6b.1’s gate (Tasks 1 to 6)

Run on 30 November 2026 on `eu/lane-6b` at `b9658deb2` (Task 6’s commit), with lane 4b’s gate on the machine (a load of 1 to 8.5).

| check | result |
| --- | --- |
| `npm run lint` | clean, in 1 min 45 s |
| `npm test` | 2,032 files passed and 1 skipped; 22,204 tests passed and 8 skipped; 396 s. No time-out. |
| `npm run build -- --outDir /dev/shm/lane-6b-dist --emptyOutDir` | built in 28 s (47 s with the prebuild); the folder deleted, and `public/github.json` put back |
| `node scripts/health.mjs --check --skip build` | within budget: `big-files` 22 of 22, `boundary-breaks` 473 of 475, `cycles` 5 of 5, `loops` 55 of 58, `glsl-sites` 610 of 613, the flight island ok |
| `node scripts/flight-island.mjs --check` | ok: 200 files on the island, 51 marked rows, 72 references |
| the group’s tests, alone | 15 files, 160 tests, all passed: `chart/` (`generated` 9, `marks` 13, `place` 9, `projection` 12, `input` 5, `NavChart` 5, `ChartTools` 1), `charted/` (`known` 8, `pick` 8), `nav` 47, `chartLabels` 13 (lane 6a’s names; there is no `declutter.js`), `runtime/store` 15, `runtime/local` 1, `scripts/lib/navmap` 6, `places/weight` 8 |
| `navmap-check.mjs endless`, at `mid` | 7 of 7 ok, no page errors, in 13 min (Task 1’s run took 21) |

The `endless` mode ran again because the map reads code this half changed (`chart/marks.js`’s `liveMarks`, `nav.js`’s `tripTime`), with the same command as Task 1’s and its shots to a scratch folder, not committed. By ImageMagick’s RMSE over the whole picture its shots are within 1.7 % of Task 1’s `before/`: 0.2 % at `20` and `22`, 0.6 % at `24`, 1.3 % at `21` and 1.7 % at `19`. `19` differs only in the falcon’s pose a moment off at the start. `21` differs in what the map shows: two of lane 4b’s far fights round Ledex (“Fighting near Meaerum”, “Fighting near Taelthapha”), each on a stem at its own height, one above the disc and one below. Task 1’s run had none on the chart there; far fights come and go. That is Task 4’s change, the fights at the heights `where()` already gave them. So the plan’s “nothing on screen changes” in this half holds for the places, not quite for the live marks: a far fight shows at its height, and another pilot at every level now. An event going on and the way back are in `where()` since lane 4b, but the chart has no drawing for either till Task 9, so the nav map hands it neither (`drawnLive`, below: PR 6b.1’s review). The traffic waits for Task 7.

### PR 6b.1’s review

Five findings, each checked first and fixed test first unless said.

- **The events and the way back reached the chart before it could draw them.** Lane 4b’s `where()` sends both, and Task 4’s `liveMarks` made them marks. `NavChart` has no glyph or list entry for an event, so it laid out the event’s name unseen: at the Potter view (focus on Potter, range 120,000) a “Solar flare” 1,200 off the Veil took the Veil’s name (`data-quiet`), and the flare showed nowhere. Of 800 poses round Music, Middle-earth, Marvel, the Caribbean and Potter (ranges 15,000 to 200,000, the flare 0.08 to 0.15 of the range off), 7 moved or hid a hand-made name. A way back that is a place became a button the nav map couldn’t go to (no lookup for an `E:` id till Task 10). Now `NavMap.jsx` hands the chart `drawnLive(now)` (`marks.js`), `liveMarks`’ pilots and far fights alone, till Task 9 draws the rest and takes it out (the plan’s Task 9 says how, and the test that replaces it). `NavChart.test.jsx`’s “the live marks the nav map hands it” failed first on the Veil.
- **The chart’s ask moved with every small zoom.** `chartQuery` snapped the focus to a grid of the range’s own size, so a range 0.1 % off moved the focus and the key: 11 ranges a tenth of a percent apart gave 11 keys at a focus of `[123456, 0, -7890]`. The grid is now the rounded range’s (a quarter of a doubling a step), and the ask’s range `max(range, rounded) × 1.25` still covers the view round the snapped focus (pinned over 32 views).
- **The marks’ ids went round lane 3’s guards.** `generated.js` had its own copy of `canonicalPlace` without the `FURTHEST` and safe-integer checks, and `chartRow` kept the id as given while its mark took the canonical one. Both use `canonicalPlace` now: a row it rejects is no row and no mark.
- **A trip through the portal was timed against the wall clock.** “Costs no flight to the portal either” took about a quarter of its one-second bound. It now counts the ship’s steps instead (`nav.test.js` wraps `ship.js`’s `step` in a spy): through the portal, on both drives, the steps are those of the far side’s leg alone, 213 at super speed. With the old flight put back for a moment the count was 4,714, so it fails on the flight whatever the load. “Costs no flight” for Marvel keeps its bound and checks no step is taken.
- **`createKnown`’s answers before the read.** `add` and `remove` asked before `ready` answer by this visit’s asks alone, not the table. The header says so, the plan’s Task 8 has `know` await `ready` first, and `known.test.js` pins what they answer and that the table wins once it is in. That test pins what was already so, so it passed when written.

### PR 6b.1’s gate again, after its review

The review changed code the gate had passed (`NavMap.jsx`, `chart/generated.js`, `chart/marks.js`, `charted/known.js` and their tests), so the whole gate ran again. Run on 30 November 2026 on `eu/lane-6b` at `6d0f4f32d` (the review’s commit), with other lanes’ whole suites and browser checks on the machine (a load of 4 to 15).

| check | result |
| --- | --- |
| `npm run lint` | clean, in 1 min 40 s |
| `npm test` | 2,028 files passed, 4 failed and 1 skipped; 22,205 tests passed, 4 failed and 8 skipped; 780 s, at a load of 12 to 15. All four failed on time alone, none in a file this lane touches: three ran past Vitest’s 5 s (`src/imports.test.js`’s “names its extension where it must”, `scripts/health/art-mix.test.mjs`’s “measures the site in the health table’s shape”, `galaxy/surface/missions/blast.test.js`’s “plays out with nobody playing inside fifteen minutes …”), and `middleearth/road/terrain.test.js`’s “builds a whole stage … in good time” took 565 ms against its 250. Run again, the four files together, three passed and `imports.test.js` ran past 5 s once more beside the others; alone it passed three times of three, in 2.8 to 3.2 s. |
| `npm run build -- --outDir /dev/shm/lane-6b-dist --emptyOutDir` | built in 41.5 s (62 s with the prebuild); the folder deleted, and `public/github.json` put back |
| `node scripts/health.mjs --check --skip build` | within budget: `big-files` 22 of 22, `boundary-breaks` 473 of 475, `cycles` 5 of 5, `loops` 55 of 58, `glsl-sites` 610 of 613, the flight island ok |
| `node scripts/flight-island.mjs --check` | ok: 200 files on the island, 51 marked rows, 72 references |
| the group’s tests, alone | 16 files, 172 tests, all passed: the first gate’s 15 files with the review’s five tests (`generated` 11, `marks` 14, `NavChart` 6, `known` 9; `nav` still 47, its portal trip now counted in steps), and lane 3’s `places/ids` 7, since `generated.js` takes its `canonicalPlace` now |
| `navmap-check.mjs endless`, at `mid` | 7 of 7 ok, no page errors, in 8 min 32 s |

The `endless` mode ran again because `NavMap.jsx` now hands the chart `drawnLive`, with the same command as before and its shots to a scratch folder, not committed. By RMSE they are within 1.6 % of Task 1’s `before/`, as at the first gate: 0.2 % at `20` and `22`, 0.7 % at `24`, 1.3 % at `21` and 1.6 % at `19`. `19` names the same places, the falcon a moment off. `21` shows the two far fights round Ledex on their stems, as at the first gate, and nothing more.

### The plan’s numbers, at this half

- **`scene.js`:** 6,268 lines by `wc -l` at the branch’s start and at `6d0f4f32d` (health counts 6,269: it splits on newlines, and counts the empty piece after the last). This half doesn’t touch it.
- **Draw calls and triangles:** the before is Task 1’s (`play`: 88 to 98 draws, 478,000 to 486,000 triangles). This half changes no file the 3D scene draws with: the nine source files it changes (the review added `NavMap.jsx`, a page of the DOM) import nothing of three.js, and `charted/known.js`, `charted/pick.js`, `chart/generated.js` and `universeStore()` aren’t imported by anything yet. So they are equal by construction; Task 12 measures the after once, for the whole lane.
- **Frame times:** the before is Task 1’s, above. The after is Task 12’s.
- **The chart’s ask:** Task 5’s medians, above (0.80 to 1.31 ms at the neighbourhood, 0.37 to 1.42 ms at a system, against 2 ms).
