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
| load | 0.4 | 0.5 | 0.4 | 0.4 | 0.1 | 0.4 | 0.1 |
| settle | 0 | 1,141 | 0 | 0 | 1,141 | 1,399.7 | 140.5 |
| idle | 3,087 | 1,254.7 | 2,850.2 | 2,850.2 | 1,832.3 | 1,299.3 | 127 |
| fly | 2,212.4 | 1,227.9 | 2,201.5 | 2,201.5 | 984.5 | 1,285.5 | 88.6 |
| play | 2,212.4 | 1,227.9 | 2,109.1 | 2,109.1 | 984.5 | 1,267.1 | 59.5 |

| | run 1 | run 2 | run 3 | after |
| --- | --: | --: | --: | --: |
| ready, s | 165 | 135.1 | 134.2 | 111.5, 111.4, 107 |
| play: draws | 98 | 88 | 88 | 87, 87, 89 |
| play: thousands of triangles | 486 | 478 | 481 | 477, 479, 480 |
| programs | 184 | 184 | 184 | 184, 184, 184 |
| load average, start to end | 7.2 to 7.9 | 7.9 to 4.6 | 4.6 to 7.8 | 5.4 to 3.4 (Task 12) |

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

## Task 12: the full measure, and the hand-off

Run on 30 November 2026 on `eu/lane-6b` at `160f215f4` (Task 11’s commit; this task changes no file the page runs) against the branch’s start, `a0e295b6a`, in a scratch worktree (`/dev/shm/lane-6b-before`, its `node_modules` a link to the main checkout’s, removed after). Each side had its own dev server, the project’s config with the linked `node_modules` allowed and a Vite cache of its own (`lab/6b-t12/vite.lab.config.mjs`, ignored), so neither optimised over the other: this lane’s on 5193, the start’s on 5195. Every browser command ran with `CHROMIUM` and `CHROME` set to `/opt/pw-browsers/chromium-1243/chrome-linux64/chrome`. Headless Chromium in software GL, on a machine shared with another lane.

The measure is the lane’s one, at `mid`, and at `low` as the plan names it for phones; `high` wasn’t run (the coordinator’s browser budget). Frame times are at `mid` only, against Task 1’s.

### The scene’s numbers, side by side

`node scripts/universe-check.mjs --url <its server> --quality <tier> --frames 3 --out lab/universe/6b-<before|after>/<tier>`, and the endless poses in one run a tier and side (`--poses old-rim,above-core,expanse-system,expanse-station`, read from lane 5b’s `endless/mid.json`), each from its own checkout. The two sides ran at the same time, pose for pose, so the wall clock is the same on both. The JSON is this folder’s `before-6b/` and `after-6b/`; the shots stay in `lab/universe/6b-*` (ignored).

**At `mid`, the fourteen baseline poses and the four endless ones** (the first run, both sides at once from 08:21 to 09:14, at a load of 3 to 14 with this task’s `npm test` beside them for 17 minutes). `≠` marks a pose whose calls or triangles differ; frame times are the counted frames’ mean in software GL, two pages side by side, and compare only loosely.

| pose | calls | before | triangles | before | frame ms | before |
| --- | --: | --: | --: | --: | --: | --: |
| `overview` ≠ | 94 | 92 | 518,699 | 518,665 | 1,536.3 | 1,451.2 |
| `falcon-sun` | 75 | 75 | 503,653 | 503,653 | 1,308.8 | 1,516.5 |
| `middleearth-limb` ≠ | 45 | 43 | 73,968 | 72,239 | 1,397.1 | 1,318.5 |
| `rickmorty` | 36 | 36 | 65,941 | 65,941 | 1,773.4 | 1,202.2 |
| `gaming` | 39 | 39 | 75,117 | 75,117 | 1,274.2 | 1,233.9 |
| `caribbean` | 35 | 35 | 56,811 | 56,811 | 1,355.2 | 1,282.2 |
| `middleearth` | 35 | 35 | 64,751 | 64,751 | 1,058.9 | 945.8 |
| `breakingbad` | 61 | 61 | 58,951 | 58,951 | 829.5 | 782.1 |
| `office` | 36 | 36 | 50,255 | 50,255 | 721.2 | 623.3 |
| `belt` ≠ | 42 | 50 | 450,955 | 454,697 | 958.9 | 1,001.1 |
| `maw` ≠ | 40 | 40 | 103,933 | 103,913 | 591.3 | 568.6 |
| `landing-middleearth` ≠ | 74 | 118 | 63,366 | 144,088 | 1,190.5 | 1,316.2 |
| `station` ≠ | 73 | 72 | 502,941 | 502,853 | 1,477.1 | 1,629.5 |
| `far-rim` ≠ | 37 | 37 | 70,235 | 70,241 | 568.3 | 495.2 |
| `old-rim` ≠ | 36 | 47 | 83,702 | 90,099 | 511.7 | 601.4 |
| `above-core` ≠ | 32 | 38 | 45,899 | 46,649 | 563.1 | 448.6 |
| `expanse-system` ≠ | 44 | 44 | 206,963 | 206,957 | 1,082.5 | 757.2 |
| `expanse-station` | 38 | 38 | 80,913 | 80,913 | 803.2 | 368.9 |

Eight poses are the start’s to the call and the triangle. Of the ten that differ, five draw less here than the start (`belt`, `landing-middleearth`, `far-rim`, `old-rim`, `above-core`) and five more (`overview` and `middleearth-limb` by two calls, `station` by one, `maw` by 20 triangles, `expanse-system` by 6). So **the ten were measured again on both sides with every draw listed** (`--draws --poses overview,middleearth-limb,belt,maw,landing-middleearth,station,far-rim,old-rim,above-core,expanse-system`, 09:36 to 10:12, at a load of 3 to 12, beside the endless check below), and each difference named:

| pose | calls | before | triangles | before | what differs, by the draws |
| --- | --: | --: | --: | --: | --- |
| `overview` | 91 | 92 | 518,581 | 518,581 | the start drew the far fights’ flicker (one `Points`, 267 triangles) and this lane didn’t (the draws are listed in a frame of their own, where the start’s come to 267 triangles more; the counted frame’s totals tie) |
| `middleearth-limb` | 35 | 38 | 64,757 | 69,227 | the start had an A-wing of the traffic in frame (3 calls, 4,464 triangles); the engines’ trail 12 against 18 |
| `belt` | 42 | 42 | 450,949 | 450,949 | none |
| `maw` | 40 | 40 | 103,907 | 103,905 | the engines’ trail, 12 against 10 |
| `landing-middleearth` | 118 | 118 | 144,084 | 144,110 | the engines’ trail, 18 against 44 |
| `station` | 72 | 72 | 502,853 | 502,853 | none |
| `far-rim` | 37 | 37 | 70,237 | 70,265 | the engines’ trail, 10 against 38 |
| `old-rim` | 35 | 35 | 82,219 | 82,211 | the engines’ trail, 22 against 14 |
| `above-core` | 30 | 30 | 42,909 | 42,903 | the engines’ trail, 14 against 8 |
| `expanse-system` | 44 | 48 | 206,959 | 207,665 | the start had a shuttle of the traffic in frame (4 calls, 712 triangles); the engines’ trail 14 against 8 |

**No pose draws a call more than the start, and no draw is this lane’s.** Every difference left is one of three things the wall clock moves, on both sides alike: the far fights’ flicker, a ship of the traffic in frame, and the engines’ trail (one call either way, 8 to 44 triangles, as lane 4b measured it at 8 to 22 from run to run on one tree). The first run’s five that drew more were the same: run again, `overview` and `middleearth-limb` draw fewer calls than the start, `station` the same, and `maw` and `expanse-system` the start’s draws but for the engines’ trail (and, at `expanse-system`, the start’s shuttle). `landing-middleearth` came down among the crags in the first run here (74 calls, lane 5b’s finding) and by Bag End on both sides in the second. This lane draws nothing new in 3D: the nav map is DOM and SVG, and nothing of it is in any pose (the map is shut).

**At `low`, the eighteen poses, every draw listed** (`--draws` from the first run; both sides at once, 10:12 to 10:46, at a load of 9 to 13, beside the endless check). Beside them, the committed baseline’s (`lab/universe/baseline/low.json`, older than lanes 1 to 6a; ten of the fourteen; no endless pose).

| pose | calls | before | triangles | before | baseline: calls, triangles |
| --- | --: | --: | --: | --: | --: |
| `overview` | 92 | 92 | 518,549 | 518,549 | 146, 1,059,880 |
| `falcon-sun` ≠ | 75 | 73 | 503,621 | 503,525 | 143, 1,123,692 |
| `middleearth-limb` ≠ | 47 | 39 | 70,341 | 67,637 | 69, 286,264 |
| `rickmorty` | 36 | 36 | 65,877 | 65,877 | 57, 183,596 |
| `gaming` | 39 | 39 | 75,085 | 75,085 | 58, 188,584 |
| `caribbean` | 35 | 35 | 56,779 | 56,779 | 58, 266,922 |
| `middleearth` | 35 | 35 | 64,719 | 64,719 | none |
| `breakingbad` | 61 | 61 | 58,919 | 58,919 | none |
| `office` | 36 | 36 | 50,223 | 50,223 | none |
| `belt` ≠ | 39 | 42 | 450,869 | 450,917 | 80, 968,370 |
| `maw` ≠ | 40 | 40 | 103,877 | 103,875 | 49, 137,812 |
| `landing-middleearth` ≠ | 118 | 119 | 143,760 | 144,048 | 92, 168,948 |
| `station` ≠ | 70 | 46 | 502,535 | 496,473 | 120, 1,137,204 |
| `far-rim` ≠ | 37 | 37 | 70,201 | 70,205 | none |
| `old-rim` ≠ | 33 | 34 | 79,109 | 79,111 | none |
| `above-core` ≠ | 30 | 29 | 42,869 | 42,839 | none |
| `expanse-system` ≠ | 44 | 44 | 206,921 | 206,931 | none |
| `expanse-station` | 38 | 38 | 80,881 | 80,881 | none |

By the draws: `maw`, `far-rim`, `expanse-system` and `landing-middleearth` differ by the engines’ trail (and Bag End’s near meshes, 5 calls against 4, at `landing-middleearth`, where the start drew one more); `belt`, `station`, `old-rim` and `above-core` list the same draws on both sides, so their totals differ only in the frame they were counted in (the draws are listed in a frame of their own); `falcon-sun` drew one more `MeshBasicMaterial` of 80 triangles beside the ship’s own model, and `middleearth-limb` three TIEs of the traffic in frame (12 calls, 5,616 triangles) where the start had a transport (4 calls, 2,916). **The four that drew more were measured again on both sides** (`--draws --poses falcon-sun,middleearth-limb,station,above-core`, 10:46 to 10:53):

| pose | calls | before | triangles | before | what differs, by the draws |
| --- | --: | --: | --: | --: | --- |
| `falcon-sun` | 56 | 75 | 503,383 | 503,621 | the same mesh of 80 triangles, the other way round: the start drew it this time and this lane didn’t |
| `middleearth-limb` | 47 | 45 | 70,341 | 73,936 | the three TIEs of the traffic here; a ship’s model the start had in frame (10 calls, 9,211 triangles), in this run |
| `station` | 69 | 68 | 502,533 | 502,531 | the same draws on both sides |
| `above-core` | 30 | 30 | 42,877 | 42,873 | the engines’ trail, 14 against 10 |

So at `low` too no draw is this lane’s: what differs comes and goes with the wall clock on both sides (the traffic and other ships in frame, a mesh of 80 triangles by the Falcon at `falcon-sun`, the engines’ trail), and the counted totals of `station` moved by 24 calls between the start’s two runs (46, then 68) with the same draws listed. Every pose is under the committed baseline but `landing-middleearth` (118 against 92), which is `main`’s own (the start draws 118 and 119; lane 4b found the same). These are the first `low` numbers of the branch’s start beside its end; lane 4b’s `low` was against the committed baseline alone.

### Frame times: `perf-probe`, at `mid`

`BASE=http://localhost:5193 QUALITY=mid OUT=lab/perf/6b-after-mid-<n> node scripts/perf-probe.mjs universe`, three runs one after another with nothing else of this lane’s running (a load of 5.4 to 3.4), as Task 1’s were; the after is in Task 1’s table above too. Each phase’s p50 in ms.

| phase | run 1 | run 2 | run 3 | median | spread | Task 1’s median + max(2 %, spread) | |
| --- | --: | --: | --: | --: | --: | --: | --- |
| load | 0.5 | 0.4 | 0.4 | 0.4 | 0.1 | (not held) | |
| settle | 1,399.7 | 1,311.8 | 1,452.3 | 1,399.7 | 140.5 | 1,141 | over |
| idle | 1,220.5 | 1,347.5 | 1,299.3 | 1,299.3 | 127 | 4,682.5 | within |
| fly | 1,285.5 | 1,227.1 | 1,315.7 | 1,285.5 | 88.6 | 3,186 | within |
| play | 1,267.1 | 1,228.4 | 1,287.9 | 1,267.1 | 59.5 | 3,093.6 | within |

Ready at 107 to 111.5 s (Task 1’s 134 to 165 s); `play` drew 87 to 89 calls and 477,000 to 480,000 triangles (Task 1’s 88 to 98 and 478,000 to 486,000); 184 programs on both. No page error.

**`settle` reads over, and isn’t.** Two of Task 1’s three `settle`s had no frame in them and read 0 (the phase is a few seconds, and that run’s frames came slower, at a load of 7 to 8), so its median is 0 and its bound the one run with a frame in it. The plan says a phase over is run three more times on each side before it is called a regression, so the two sides ran again, interleaved (the start, this lane, the start, …), each through its own server, at a load of 2 to 4:

| phase | the start: runs 4, 5, 6 | median | spread | this lane: runs 4, 5, 6 | median | spread | bound | |
| --- | --- | --: | --: | --- | --: | --: | --: | --- |
| load | 0.4, 0.4, 0.4 | 0.4 | 0 | 0.4, 0.4, 0.4 | 0.4 | 0 | (not held) | |
| settle | 1,404.8, 1,675.4, 1,335.8 | 1,404.8 | 339.6 | 1,364.2, 1,461.7, 1,335 | 1,364.2 | 126.7 | 1,744.4 | within |
| idle | 1,284.2, 1,202.6, 1,248.5 | 1,248.5 | 81.6 | 1,240.3, 1,261.1, 1,188.8 | 1,240.3 | 72.3 | 1,330.1 | within |
| fly | 1,205, 1,171.7, 1,197 | 1,197 | 33.3 | 1,224.8, 1,200.1, 1,238.1 | 1,224.8 | 38 | 1,230.3 | within |
| play | 1,216.1, 1,178.4, 1,205.8 | 1,205.8 | 37.7 | 1,235.5, 1,209.8, 1,238.1 | 1,235.5 | 28.3 | 1,243.5 | within |

Every phase but `load` is within the rule against the start run beside it: `settle` 40 ms under the start’s median, `idle` 8 ms under, `fly` and `play` 28 and 30 ms over, inside the start’s own spread (33 and 38 ms). Both sides drew 86 to 88 calls in `play` and 184 programs. The nav map is shut in every phase of the journey, so the chart asks the scene nothing there (`useCharted` asks only while the map is open, and the scene’s chart works only while it is asked). Frames of 1.2 s in software GL say little of a real chip: the 2 % wants one.

### The whole route: `universe-endless-check.mjs` at `mid`

`node scripts/universe-endless-check.mjs --quality mid --url http://localhost:5193 --shots lab/6b-t12/endless-shots`, every lane’s steps, from 09:36, beside the measure (a load of 4 to 14). It ran `start` to `events` and then stopped: after the events step’s wormhole had thrown the ship 62.5 sectors out, the `life` step found no system held by a side among the sectors round it (`held` undefined) and its `page.evaluate` threw, which ends the run (exit 1 at 10:29, “6 failed”). So the steps after `events` ran in a second run from a fresh start, `--only life,fights,travel,dock,pick,link,flat,terminal,dive,ground,back,gas,arrival`, from 10:30.

**The ship on the chart at every step, and the chart’s three medians.** `start`, `old-rim`, `boundary`, `system`, `climb` and `gargantuan` each `"map":"ok"`, and both legs of `travel` (`E:1,0:0` by super speed, `E:2,0:0` by the jump) `{"map":"ok"}`. The `map` step, at a load of about 12:

```
map       by Ledex (E:1,0:0), in E:1,0: the map opens at the universe level
map       2 presses of + to the neighbourhood and one more (neighbourhood): 72 systems on the chart of 120 generated marks, E:1,0:0 among them; the readout “Sector 1, 0, 0 · 1,600 ship-lengths above the disc”
map       the neighbourhood (neighbourhood): 30 answers over 4 presses of − and +, a median of 3.35 ms (bound 4)
map       the table filled to its cap: 1974 systems at hand and 20 of E:5,-3, 1994 new, 2000 of 2000 known
map       the universe level, the table full: nothing pending 4.2 s on
map       the universe level (universe), the table full: 26 answers over 4 presses of + and −, a median of 0.7 ms (bound 4)
map       the chunks of its work, the last 20: a median of 3.4 ms (bound 4)
```

Each within its bound, at three times Task 11’s load (2.2, 0.5 and 3.2 ms there at a load of 3).

| step | sector | sectors loaded | calls, triangles | places within 9,000 | nearest | pops | Expanse ms | the ship on the chart |
| --- | --- | --: | --: | --: | --: | --: | --: | --- |
| `start` | E:0,0 | 27 | 89, 518,085 | 6 | 212 | 0 | 19.1 | ok |
| `old-rim` | E:0,0 | 27 | 37, 101,347 | 15 | 3,600 | 0 | 1.5 | ok |
| `boundary` | E:1,0 | 34 | 31, 42,913 | 10 | 4,618 | 0 | 3.4 | ok |
| `system` | E:1,0 | 36 | 44, 207,857 | 15 | 2,060 | 0 | 1.5 | ok |
| `climb` | E:0,0 | 36 | 30, 42,913 | 15 | 3,716 | 0 | 0.9 | ok |
| `gargantuan` | E:1,0,1 | 41 | 35, 49,481 | 17 | 2,778 | 0 | 5.1 | ok (the arc built 116,639 off) |

The rest, as the runs printed them:
- `kinds`: all 18 kinds drawn near.
- `act`: the storm’s drain ok; **“E at debris never salvaged it”**, lane 4a’s salvage, broken on `main` (lane 5b found it at the branch point; the step is byte for byte the start’s, moved to `scripts/lib/endless-things.mjs` in Task 11).
- `events`: 30 kinds; 27 going as forced, 26 of them out in generated space (the Planet Remover by a hand-made planet, as lane 4b has it), the rift and the wormhole flown into (thrown 62.5 sectors, where you came from marked), the trader docked at, the waylay pulled out short and interdicted, the derelict awake, the tide pulling 16 rocks and a ship, the migration on its way. Four failed: **`smuggler`, `stormfront` and `cometpass` “never got there”** (the sectors round the spot not loaded, or the system beside it not built, inside the step’s 300 s of the wall at a load of 12 to 14, two of this task’s browsers and the check beside it) and **“the bloom never grew in”**.
- `life` (the second run): something moved within 20 s of the clock at all five places (held 2.45 s, deep 2.9, 50,000 over the core 4.6 with a leviathan pass, ten million out 0.8, home 4).
- `fights`: three fights out listed (the nearest “Fighting near Nianu”, 22,610 off), then **“something else stayed on (leviathans, hunters or a capital ship)”**: the life step’s leviathan pass over the core, still going. Lane 4b found and fixed this in its gate (`91d1f28ba`, the step flies the pass on to its end), on the session branch, not yet merged here.
- `travel`: `E:1,0:0` by super speed and `E:2,0:0` by the jump each parked and on the chart; `E:1,0:0:0` carried 30 s. `dock`: docked at Mucli Port. `pick`: Ledex tagged, and a click flies there. `link`: started at Lithialsur, its card up. `flat`: a plain card with 3D off. `terminal`: `fly E:9,0:0` at 4× throttling, its longest task 275 ms. `dive`, `ground`, `back`: handed off by 2.12 s, set down and walked 300 m, back in orbit. `gas`: turned back out of its air.

The four events that failed in the whole run were run again alone, `--only events --events smuggler,stormfront,cometpass,bloom` (11:22 to 11:29, a load of 8, one other browser of this task’s beside it): exit 0. The smuggler a saucer running with three of the federation’s police after it; the storm front draining the shields (99.4) and scrambling the HUD; the comet’s head 283 off, its closest 79.1 off the path, then 24 shards of ice; the bloom 30 glowing things, the first’s colour 2.08 at its brightest. So the four were the load’s, not the code’s: the steps are lane 4b’s, byte for byte the start’s (the `events` and `life` steps’ text hashes the same at `a0e295b6a` and here), and this lane changes nothing they read.

**What failed, and whose it is.** `act`’s salvage is `main`’s (lane 5b’s finding). The `life` step’s throw after a wormhole and the `fights` step’s “something else stayed on” are lane 4b’s steps meeting each other in one run: the first comes of running `events` and `life` in one run (the wormhole’s throw leaves the ship 62 sectors out, where `life` looks for a system held by a side round it and finds none), and the second is fixed in lane 4b’s gate (`91d1f28ba`), which reaches this branch with lane 4b’s last merge. Neither step is this lane’s, and both are the start’s code to the byte. The ship was on the nav map at every step and leg that reached its check.

The check wrote its `pick`, `dock`, `link`, `flat`, `dive` and `ground` shots over lanes 3’s and 5b’s evidence (its paths are theirs); those files were put back from git.

### The chart’s numbers, against their bounds

Each a median in ms; Node’s three runs each, the browser’s the last 20 of a run at `mid`.

| what | where | measured | bound |
| --- | --- | --- | --: |
| `chartPlaces` at the neighbourhood (250,000), 27 sectors round `E:1,0` | Node, Task 5 | 1.31, 1.26, 0.80 | 2 |
| `chartPlaces` at the system level (7,000) | Node, Task 5 | 1.42, 0.54, 0.37 | 2 |
| a far trip’s time (`tripTime`) | Node, Task 6 | a few ms for fifty (63 ms a drive flown before) | 1 s for fifty, no step flown |
| the scene’s answer, a neighbourhood asked again | Node, Task 8 | 1.07, 1.10, 1.05 | 2 |
| the scene’s answer at the universe level, `KNOWN.cap` known in range | Node, Task 8 | 0.90, 0.29, 0.29 | 2 |
| a chunk of the work at hand (`settleMs`) | Node, Task 8 | 1.85, 2.03, 1.34 | 4 |
| a chunk of a fetched sector (`settleMs`) | Node, Task 8 | 2.78, 3.48, 2.03 | 4 |
| `placeMarks` with `yields` and `pin`, ~194 marks, the open view | Node, Task 9 | 0.92, 0.80, 1.08 | 2 |
| what the lane adds to `NavChart`’s render, the open view | Node, Task 9 | 3.48, 3.48, 3.99 (production build 1.25 to 1.57) | 4 |
| what the lane adds to `NavChart`’s render, the neighbourhood | Node, Task 9 | 2.23, 2.20, 3.21 | 4 |
| an answer at the neighbourhood | browser, Task 11 (load 3) and Task 12 (load 12) | 2.2, 3.35 | 4 |
| an answer at the universe level, the table full | browser, Tasks 11 and 12 | 0.5, 0.7 | 4 |
| a chunk of the work, at hand and `E:5,-3`’s | browser, Tasks 11 and 12 | 3.2, 3.4 | 4 |

### Sizes and the health budgets

- **`scene.js`:** 6,268 lines by `wc -l` at the branch’s start; 6,248 after Task 7 (`where()` out, −20); 6,248 after Task 8 (the chart’s wiring three lines in, three out); 6,248 at the end. Health counts 6,249.
- **`scripts/universe-endless-check.mjs`:** 892 at the start, 894 after Task 8 (the arrival known), 745 after Task 11 (three steps out to `scripts/lib/`, the ship on the chart and the `map` step in).
- **`scripts/navmap-check.mjs`:** 462 at the start, 468 at the end (the `endless` mode’s body is `scripts/lib/navmap-endless.mjs`, 345). `NavMap.jsx` 439 to 491, `Universe.jsx` 714 to 717, `UniverseMap.jsx` 453 to 454, `navmap.css` 469 to 486. Every new file is under 800 lines, the largest `charted/sceneChart.js` (450) and its test (362).
- **The budgets** (`node scripts/health.mjs --check --skip build`), the start’s (Task 1) and the end’s: `boundary-breaks` 473 and 473 of 475, `cycles` 5 and 5 of 5, `big-files` 22 and 22 of 22, `loops` 55 and 55 of 58, `glsl-sites` 610 and 610 of 613. No `requestAnimationFrame`, no shader, no dependency of this lane’s.

### The nav map’s checks and the scene’s handle

`src/` hasn’t changed since Task 10’s runs (`5299f76ba`; Task 11 changed only the checks, and `scripts/lib/navmap.mjs` there only in its header), so Task 10’s runs of `navmap-check.mjs` at `mid` stand for this task, cited and not run again: `endless` 37 of 37, `far` 3 of 3, `phone` 10 of 10, `minimap` 5 of 5, no page errors; `desktop` 9 ok and then “it opens at the neighbourhood’s zoom” and its drag, as on the branch’s start (finding 23). What Task 10 left to this task ran here, with `BASE=http://localhost:5193`:

- `QUALITY=low … navmap-check.mjs phone`: 10 of 10 ok, no page errors (10:53 to 10:55). Its shots, JPEG at 80, are `after/low/` (`8` to `11`, `17`, `18`), beside Task 1’s `before/low/`. By RMSE: `9` and `10` 1.7 %, `24` 2.7 %, `11` 4.7 %, `18` 6.4 %, `17` 10 % (the phone’s chart round home with the generated places in, every one of the core’s seven names on its side) and `8` 26 %: the before at `low` happened to face away from the sun, and the after, like both runs at `mid`, faces it (the jump chip names another generated place each run). Nothing of the 3D view is this lane’s.
- `QUALITY=low … navmap-check.mjs endless`: 37 of 37 ok, no page errors, in 26 min (11:03 to 11:29, beside the endless check’s last steps): the same checks as Task 10’s at `mid`, Naerphae found by name from Loui in 1.4 s. `24-endless-phone` and `25-endless-phone-small` at `low` are in `after/low/`.

The rest, through this checkout’s scripts against each side’s server (`sector-check.mjs` and `wonders-check.mjs` read `BASE` now, one line each with the default unchanged; at the start they differ only in that, so the start’s server was driven by the same scripts). Each failure was run on the start too, the same hour:

| check | this lane (5193) | the start (5195) |
| --- | --- | --- |
| `sector-check.mjs` | 8 ok, 4 failed: “going on to Gazorpazorp from the far side” (read as the ship came out of the portal, the autopilot still on `rmportal`; it went on and arrived), “the nav map opens on the sector’s chart” (2.5 s after M the map wasn’t up yet: its shot shows the planet and no map), “back through into the main map” and “home” (still 65,567 out at the end of their 400 s and 1,200 s); no errors | 6 ok, 6 failed: the same four, and “crew out on Gazorpazorp” and “at the Citadel”; one console error, React’s “Maximum update depth exceeded” |
| `flyto-check.mjs --fake` | first run 2 failed: “it goes by the portal first” and “out of the jump 11.8 from Fakey” (13.1 when run again alone, against 8.5) | 1 failed: “it goes by the portal first”, out of the jump 3.9 |
| the two side by side, at once (12:16) | 1 failed, “it goes by the portal first”; out of the jump 6.2 from Fakey | the same, 6.2 |
| `links-check.mjs` | “nothing at .universe-navmap-btn” | the same |
| `wonders-check.mjs` | “nothing at .universe-navmap-btn” | the same |
| `autopilot-check.mjs --only smoke --skip lint,test,build --routes /universe` (the build served from `/dev/shm` through a link at `dist`, removed after) | the eight flat pages ok in 2 to 3 s; `/` and `/universe` “no canvas: the 3D never started” at 103 and 104 s. A probe of the same build at the smoke’s tier saw the canvas at 95 s on `/` and 102 s on `/universe`, no page error | not run: lanes 4b and 5b found the same at the branch point (`main`’s tree the same hour, and 135 to 138 s), and the plan names it |

- **Flying to a pilot by the jump** reads how far Fakey has drifted when the check sees the jump end, so it is the load’s: at a load of 8 the after read 11.8 and 13.1 while the start, run alone at 4, read 3.9; side by side at once both read 6.2.
- **`links-check.mjs` and `wonders-check.mjs`** look for the nav map’s button 2 s after the ship exists, and `UniverseMap.jsx` draws it only once the world is on, its shaders made: lane 4b timed that at 6 to 9 s after the ship here. Both sides fail on it alike.
- **`sector-check.mjs`**’s waits are on the wall’s clock (2.5 s after M, 400 s to come back through, 1,200 s to get home), the same on both sides; the start failed more of them.

### What failed at the branch’s start, named

Each fails on the start’s code the same, or is the start’s code to the byte, and none is this lane’s to fix: `navmap-check.mjs desktop` at its eleventh step (finding 23; Task 10’s run); the endless check’s `act` salvage (`main`’s, lane 5b), its `life` step’s throw after the `events` step’s wormhole, and its `fights` step after the life step’s leviathan pass (lane 4b’s steps; the second fixed in lane 4b’s gate, not merged here yet); `sector-check.mjs`’s four wall-clock waits; `flyto-check.mjs --fake`’s “it goes by the portal first”; `links-check.mjs` and `wonders-check.mjs` looking for the nav map’s button 2 s after the ship; and the smoke’s 90 s for a canvas on `/` and `/universe` (95 and 102 s here).

### The gates

- `npm run lint`: clean, exit 0, in 2 min 27 s.
- `npm test`: 2,041 files (2,033 passed, 7 failed, 1 skipped), 22,298 tests (22,283 passed, 7 failed, 8 skipped), in 1,005 s, beside the measure’s two browsers (a load of 12 to 14). All seven were 5 s time-outs in files this lane doesn’t touch, and each passed alone: `scripts/flight-island.test.mjs` and `scripts/health/art-mix.test.mjs` in a run of the seven together (4 of 7 files passed there, 138 tests), then `galaxy/surface/missions/blast.test.js` (4), `albuquerque/world/rules.test.js` (64), `cybertron/rollout/rules.test.js` (50), `rickmorty/citadel/ambient.test.js` (9) and `middleearth/road/ambience.test.js` (8), each on its own.
- `npx vitest run scripts` (the folder this task changes): 220 files, 2,026 tests passed and 2 skipped. `npx eslint scripts/sector-check.mjs scripts/wonders-check.mjs`: clean.
- `npm run build -- --outDir /dev/shm/lane-6b-dist --emptyOutDir`: exit 0, built in 32.4 s (51 s with the prebuild), 1.6 GB; the folder deleted after the smoke, and `public/github.json` put back from git.
- `node scripts/health.mjs --check --skip build`: within budget, exit 0 (the numbers above; `lint-disables` 54, `kbd-styles` 66, `renderers` 13, `art-mix` 7, `doc-binaries` 1); the island ok, 200 files, 51 marked rows, 72 references.

### Where it differs from the plan

- **The JSON goes in `before-6b/` and `after-6b/` as `mid.json`, `endless-mid.json`, `low.json`, `endless-low.json`** and the redone poses’ `mid-draws.json` and `low-draws.json`; the plan’s `--out` into this folder would have put its 72 shots (WebP, 18 poses, two tiers, two sides) here too, so those stayed in `lab/universe/6b-*`.
- **`low` was measured with `--draws` from its first run**, so a pose that differed already had its draws; `mid`’s first run had none, and its ten that differed were run again with them.
- **`navmap-check.mjs`’s modes at `mid` weren’t run again**: `src/` is Task 10’s to the byte, and Task 10’s runs stand. What Task 10 left to this task, `phone` and `endless` at `low`, ran.
- **`perf-probe` ran six more times**, three on each side interleaved, because `settle` read over against Task 1’s, as the plan asks before calling a phase a regression.
- **`HANDOFF-universe.md` is changed here**, under “Landed” (after lane 6a’s chart) and in “Left” (the lane’s own bullet), as `main`’s lanes did, where the plan left it to the coordinator; “The endless universe, after lane 2” is left as it is, since lane 4b’s last task rewrites that line (the notes say how it reads with both).
- **The whole route ran in two parts and four events again**, as said above; nothing in the check was changed for it.
- **Each side’s dev server had a Vite cache of its own**, so the start’s optimiser didn’t rewrite the shared `node_modules/.vite` under this lane’s server, or another lane’s.

## PR 6b.2’s gate (Tasks 7 to 12)

Run on 30 November 2026 on `eu/lane-6b` at `5c74a5b40` (Task 12’s commit), from 12:35 to 12:47, at a load of 0.2 to 5.2 (another lane on the machine). The branch’s start is `a0e295b6a`; this checkout is shallow, so `git merge-base` with `main` finds nothing, and the start stands for `main` as the coordinator asks.

| check | result |
| --- | --- |
| `npm run lint` | clean, exit 0, in 2 min 2 s |
| `npm test` | 2,041 files: 2,040 passed, 1 skipped; 22,298 tests: 22,290 passed, 8 skipped; 447 s (12:35 to 12:42), exit 0. No time-out. |
| `npm run build -- --outDir /dev/shm/lane-6b-dist --emptyOutDir` | exit 0, built in 35.9 s (58 s with the prebuild), 1.6 GB; the folder deleted, and `public/github.json` put back from git |
| `node scripts/health.mjs --check --skip build` | within budget, exit 0, in 14 s: `big-files` 22 of 22 (`scene.js` 6,249 by its count), `boundary-breaks` 473 of 475, `cycles` 5 of 5, `loops` 55 of 58, `glsl-sites` 610 of 613, `renderers` 13 of 14, `lint-disables` 54 of 54, `kbd-styles` 66 of 66, `art-mix` 7 of 7, `doc-binaries` 1 of 1 |
| `node scripts/flight-island.mjs --check` | ok: 200 files on the island, 51 marked rows, 72 references, in 4 s |

Nothing was red, so nothing was fixed.

### The group’s own checks, cited

`src/` is Task 10’s to the byte (`git diff 5299f76ba HEAD -- src` is empty), and since Task 11 `scripts/` has changed only in `navmap.mjs`’s header and the one `BASE` line each of `sector-check.mjs` and `wonders-check.mjs` (Task 12’s). So these numbers stand, and weren’t run again:

- **`navmap-check.mjs`, every mode** (Task 10, at `mid`): `endless` 37 of 37, `far` 3 of 3, `phone` 10 of 10, `minimap` 5 of 5, no page errors; `desktop` 9 ok, then its eleventh step, as on the branch’s start (finding 23). At `low` (Task 12): `phone` 10 of 10, `endless` 37 of 37.
- **A generated place listed, searched, picked and timed** (the `endless` mode): Ledex listed under “Star systems”, Enter picks it, 8.6 s by super speed; E:1,0:1 jumped to from the chart; from Loui, nine sectors out, Naerphae found by name in 0.6 s, 18 min 21 s by super speed; “still looking”, never “Nothing by that name”.
- **The chart drawing the traffic and the events** (the `endless` mode): “the traffic close in is on the chart (5)”; “an event going on is on the chart at the neighbourhood (flare: A solar flare)”.
- **The endless check’s `map` step, at `mid`**: the ship on the chart at every step and both legs of `travel`; the answer at the neighbourhood 2.2 ms (Task 11, a load of 3) and 3.35 (Task 12, a load of 12), at the universe level with the table full 0.5 and 0.7, the chunks 3.2 and 3.4, each against 4.
- **`sector-check.mjs`** (Task 12): 8 ok and 4 failed here, 6 ok and 6 failed on the start, the four the same wall-clock waits on both.
- **The baseline poses at `mid`, calls and triangles** (Task 12): checked again here from the committed JSON, each pose’s draws in `after-6b/` against `before-6b/` (`mid-draws.json`, `low-draws.json`). No draw is listed after that isn’t listed before but the traffic’s three TIEs at `middleearth-limb` at `low`, where the start had a ship’s model in frame instead. Every other difference is the engines’ trail (one call, 8 to 44 triangles), the far fights’ flicker (one `Points`, 267 triangles), a ship of the traffic in frame, or the 80-triangle mesh by the Falcon at `falcon-sun`, drawn by one side in one run and the other side in the next. So the lane draws nothing new in 3D.

### The way back, in a browser

No task had run the way back on the chart in a browser: Task 9 pins it in Node (`NavChart.test.jsx`, `marks.test.js`), and the `endless` mode looks for the traffic and a flare. So the gate ran a probe once, at `mid` (`lab/6b-gate/wayback-probe.mjs`, ignored), against a dev server on 5193 (`npx vite --config lab/6b-gate/vite.lab.config.mjs --port 5193 --strictPort`, the project’s config with the linked `node_modules` allowed), with `CHROMIUM` and `CHROME` set, from 12:43 to 12:46 at a load of 3.7 to 4.3. Both throws are flown into for real: lane 4a’s wormhole thing, the ship put in its throat; and lane 4b’s wormhole event, forced at `events.spotFor('wormhole')` and flown into as the endless check’s events step does. Then M, and the chart’s `li[data-kind="came"]` read.

```
info the scene is up at 107 s
ok   before any throw, no way back on the chart (144 s)
info a) the nearest wormhole thing: {"id":"E:0,-1:w8","name":"Aleria","at":[37518.358742911776,-17874.295377644463,-64965.218354121214],"dist":77433}
ok   a) put in its throat, the ship is thrown 33.1 sectors, from 0,0,0 to -18,14,24 (157 s)
info a) on the chart: {"id":"E:0,-1:w8","button":true,"aria":"Where you came from","label":null,"under":false,"out":0.912,"angle":-44,"level":"universe"}
ok   a) the way back is on the chart by the place's id (E:0,-1:w8)
ok   a) a place: a button (Where you came from)
ok   a) past the widest range, pinned to the rim (0.912 of the radius out, at -44°, the universe level)
ok   a) no two names meet
ok   b) at the event's spot, its sectors round it (183 s)
ok   b) forced (true) and flown into, thrown 44.1 sectors, came from wormhole:1 (A wormhole)
info b) on the chart: {"id":"came:wormhole:1","button":false,"aria":null,"label":"Where you came from","under":false,"out":0.912,"angle":-78,"level":"universe"}
ok   b) the way back is on the chart (came:wormhole:1)
ok   b) a point only: a label, not a button (Where you came from)
ok   b) past the widest range, pinned to the rim (0.912 of the radius out, at -78°, the universe level)
ok   b) no two names meet
ok   no page errors
ok in 212 s
```

The shots are `after/26-wayback-place.jpg` and `after/27-wayback-point.jpg`. In `27` the portal’s glyph and “Where you came from” sit at the top of the rim, home’s rim label beside them. In `26` the portal’s glyph sits at the rim with “Home system” on it and its own name not shown: that wormhole is 77,433 off home, so from 33 sectors out the two point the same way to within a degree. The button is there, labelled “Where you came from”, and no two names meet.

### The plan’s numbers, at the lane’s end

- **`scene.js`:** 6,268 lines by `wc -l` at the branch’s start, 6,248 at `5c74a5b40` (−20: `where()` out in Task 7; Task 8’s wiring three lines in, three out). Health counts 6,249.
- **Draw calls and triangles:** Task 12’s tables above, before and after side by side at `mid` and `low`. At `mid`, after the ten poses were measured again with their draws: `overview` 91 and 92 calls before (518,581 triangles on both), `middleearth-limb` 35 and 38, `expanse-system` 44 and 48, and the other fifteen equal in calls, their triangles within the engines’ trail. No pose draws a call more than the start.
- **Frame times:** `perf-probe` at `mid` (Task 12), interleaved with the start: `settle` 1,364.2 ms against 1,404.8, `idle` 1,240.3 against 1,248.5, `fly` 1,224.8 against 1,197, `play` 1,235.5 against 1,205.8 (medians of three, p50), each within the start’s median plus the larger of 2 % and its spread.
- **The budgets:** `boundary-breaks` 473 and 473 of 475, `cycles` 5 and 5, `big-files` 22 and 22, `loops` 55 and 55 of 58, at the start and here.

### Left red, and whose

None of this lane’s. The failures Task 12 named are the start’s, each run there too or the start’s code to the byte: `navmap-check.mjs desktop` at its eleventh step (finding 23), the endless check’s `act` salvage (`main`’s), its `life` step’s throw after the `events` step’s wormhole and its `fights` step after the leviathan pass (lane 4b’s steps; the second fixed in lane 4b’s gate, `91d1f28ba`, not merged here yet), `sector-check.mjs`’s four wall-clock waits, `flyto-check.mjs --fake`’s “it goes by the portal first”, `links-check.mjs` and `wonders-check.mjs` looking for the nav map’s button 2 s after the ship, and the smoke’s 90 s for a canvas on `/` and `/universe`.

### PR 6b.2’s review

Three findings, each checked first; the one that changes behaviour fixed test first.

- **A generated place hid under what moves.** `placeMarks` worked `under` out against every mark that doesn’t yield, the unnamed live ones too, so a convoy docking at a generated station, a pilot passing, a far fight, an event or the way back on it hid the station (no name, no button), and on `where()`’s quarter-second tick it came and went as ships passed. Checked in Node first: a generated station 3,000 out at the system level is `under: false`, side `right` alone, and `under: true`, side `null`, with a ship of the traffic 36 off it, a pilot 20 off, a far fight, an event or the way back on it; a pilot on a known system at the universe level hid that too. Now `placeMarks` takes `over(mark)`, which of the rest a yielding dot can be under, and `NavChart` passes `!isLive(mark)` (`marks.js`’s new `isLive`: a pilot, a fight, the traffic, an event, the way back). Every mark of the rest is still in the second pass, so a yielding name keeps off every dot and every name, the live ones’ too. The plan’s “of the rest” didn’t foresee the live marks: `under` is now of the core’s marks and the kept ones only. Tests, each seen failing first: `NavChart.test.jsx`’s “hides a generated place under the core only, never under what moves” (the five kinds, and the pilot out at the universe level: no `data-under`, no `data-quiet`, its button), `place.test.js`’s “puts a yielding mark under only the rest `over` names, and keeps its name off the others” (under without `over`; with it, named clear of the traffic’s dot and the fight’s name; still under the core) and `marks.test.js`’s “tells every live mark, the way back too, from the core and the generated places”.
- **Three steps moved out of the endless check.** True: lane 4a’s `kinds` and `act` went to `scripts/lib/endless-things.mjs` and lane 5b’s `gas` to `scripts/lib/endless-gas.mjs` in Task 11, which the plan didn’t ask for. No code change; the hand-off notes now tell lane 4c to edit those steps there, not in the check.
- **`navmap.css`’s `:not([data-hover])` never applied.** True: a hovered or picked place is kept, so it never yields and is never under, and `NavChart` gives an under `li` no button anyway. The selector is `.navmap-places > li[data-under]` now, and its comment says why.

`npx vitest run src/components/universe/` (297 files, 3,308 passed, 1 skipped) and `src/styles/tokens.test.js`, `npx eslint` on the six changed source files, and `node scripts/health.mjs --check --skip build` (within budget) are green. `scene.js` is untouched (6,248 lines before and after). No browser check was run: the change is `place.js`’s pure placing, pinned in Node, and draws nothing new.

## PR 6b.2’s gate again, after its review

The review changed the chart’s placing (`chart/place.js`, `chart/NavChart.jsx`, `chart/marks.js`, `navmap.css` and their tests), which the gate had passed, so the whole gate ran again. Run on 30 November 2026 on `eu/lane-6b` at `a8f35ed18` (the review’s commit), from 13:26 to 14:31, at a load of 0.1 to 8.9 (the gate’s own browsers, two at a time). The branch’s start, `a0e295b6a`, stands for `main`.

| check | result |
| --- | --- |
| `npm run lint` | clean, exit 0, in 1 min 51 s |
| `npm test` | 2,041 files: 2,040 passed, 1 skipped; 22,301 tests: 22,293 passed, 8 skipped; 416 s (13:26 to 13:33), exit 0. No time-out. The three tests more than the first gate’s are the review’s. |
| `npm run build -- --outDir /dev/shm/lane-6b-dist --emptyOutDir` | exit 0, built in 37.7 s (57 s with the prebuild), 1.6 GB; the folder deleted, and `public/github.json` put back from git |
| `node scripts/health.mjs --check --skip build` | within budget, exit 0, in 14 s: `big-files` 22 of 22 (`scene.js` 6,249 by its count), `boundary-breaks` 473 of 475, `cycles` 5 of 5, `loops` 55 of 58, `glsl-sites` 610 of 613, `renderers` 13 of 14, `lint-disables` 54 of 54, `kbd-styles` 66 of 66, `art-mix` 7 of 7, `doc-binaries` 1 of 1 |
| `node scripts/flight-island.mjs --check` | ok: 200 files on the island, 51 marked rows, 72 references, in 4 s |

Nothing was red, so nothing was fixed.

### The group’s own checks, run again

Every check that reads the nav map ran again at `mid`, against this checkout’s dev server on 5193 (`npx vite --config lab/6b-gate/vite.lab.config.mjs --port 5193 --strictPort`), with `CHROMIUM` and `CHROME` set to `/opt/pw-browsers/chromium-1243/chrome-linux64/chrome`. The shots went to a scratch folder and aren’t committed, but for one crop (below). The RMSE figures are ImageMagick’s, over the whole picture, against the committed `after/`.

- **`navmap-check.mjs endless`**: 37 of 37 ok, no page errors, in 21 min 18 s (13:33 to 13:55, a load of 4.3 to 8.2, beside the endless check). The lines are Task 10’s: 120 generated places round home, the core naming 7 at the neighbourhood with every name on its side, Ledex’s 14 planets and the traffic (5) at the system level, Ledex among 23 generated systems at the neighbourhood, the solar flare on the chart, Ledex listed under “Star systems”, picked by Enter and 8.6 s by super speed, E:1,0:1 jumped to from the chart, Naerphae known at the universe level and found by name from Loui in 1.1 s (“still looking”, never “Nothing by that name”), 18 min 21 s by super speed, and on both phones “Held by the DEA” and “Star systems 46”. By RMSE: 0.3 % to 2.0 % at `21` to `25`; 4.0 % at `20`, where a far fight (“Fighting near Selenserel”) is on the chart and the planets are a moment on; 7.1 % at `19`, the ship’s start a few lengths off (650 from Projects, against 670 from Home), so a slightly different set of generated names.
- **Lane 6a’s modes**: `far` 3 of 3 (4 min 36 s), `phone` 10 of 10 (2 min 12 s), `minimap` 5 of 5 (10 s), no page errors. `desktop` 9 ok, then “it opens at the neighbourhood’s zoom” (it opens at the universe level) and its drag’s throw at `navmap-check.mjs:157`, as at Task 1 and on the branch’s start (finding 23). By RMSE, each made a JPEG at 80 first: `minimap` 0 %, `far` 0.7 %, `desktop`’s `1` 3.8 %, the phone’s 2.8 % to 8.0 % (the start’s pose and the 3D behind: “Jump to Raclaethae” where the committed `8` has “Jump to Invincible”).
- **The endless check’s `map` step** (`--quality mid --only start,old-rim,boundary,system,climb,map`): exit 0, no console errors, in 8 min 31 s (13:33 to 13:42, a load of 4.1 to 8.9). The ship on the chart after each of the five steps. At the neighbourhood, 72 systems on the chart of 120 generated marks, E:1,0:0 among them. The answer at the neighbourhood a median of 2.45 ms (25 answers over 4 presses), at the universe level with the table full 0.5 ms (21 over 4), the chunks of the work 3.9 ms, each against 4; the table 2,000 of 2,000 (1,996 new). The chunks are nearer their bound than at Task 11 (3.2) and Task 12 (3.4), with two browsers going here; they are the scene’s work (`sceneChart.js`), which the review didn’t touch. (`--shots` is joined to the checkout’s root, so an absolute path lands under it: this run’s two shots went to an ignored `tmp/` there, were moved out, and it was removed.)
- **The way back** (`lab/6b-gate/wayback-probe.mjs`, ignored): 13 ok, no page errors, in 305 s (13:42 to 13:47). As at the first gate: the wormhole thing’s throw (33.1 sectors) leaves a button for `E:0,-1:w8`, “Where you came from”, pinned to the rim 0.912 out at −44°; the wormhole event’s (44.1 sectors) a label for `came:wormhole:1`, 0.912 out at −78°; no two names meet. By RMSE, 2.6 % from `after/26` and 0.9 % from `27`.
- **`sector-check.mjs`**: 6 ok and 6 failed, no errors, in 41 min 27 s (13:47 to 14:29, a load of 3.5 to 8.6). The six are the start’s own six in Task 12’s run there: going on to Gazorpazorp from the far side, the nav map opening on the sector’s chart, the crew out on Gazorpazorp, at the Citadel, back through into the main map, and home. Each is a wait on the wall’s clock (`until(fn, arg, seconds)`); Task 12’s run here failed four of them. The start’s run also had “Maximum update depth exceeded”; this one had none.
- **The render’s time, in Node** (Task 9’s measure). Its scratch test, with `placeMarks` given the nav map’s `over` where the code has it, was copied into `chart/`, run and deleted, six runs a side, interleaved with the review’s parent `5c74a5b40` in a scratch worktree (`/dev/shm`, removed after), at a load of 1.0 to 1.2. In those marks the review changes nothing drawn: 107 of the generated places are under at the open view and 48 at the neighbourhood on both sides, and with `over` the set under can only shrink, so it is the same set and the same markup. What the lane adds to the render at the open view: 2.83 to 4.10 ms, a median of 3.29, against 2.97 to 4.64 and 3.19 before; at the neighbourhood 1.82 to 2.21, a median of 1.89, against 1.84 to 2.29 and 1.91; against a bound of 4. `placeMarks` 0.66 to 0.82 ms at the open view and 0.35 to 0.41 at the neighbourhood, against 2. One run in six went over 4 ms here and two in six before: noise, on the same markup.
- **The baseline poses, calls and triangles**: cited from Task 12. The review’s four files (`NavChart.jsx`, `marks.js`, `place.js`, `navmap.css`) are the nav map’s, on the page: `chart/marks.js` and `chart/place.js` are imported by `NavMap.jsx`, `MiniMap.jsx` and the chart’s own modules alone, none of the four imports three.js, and the 3D scene imports none of them. So calls and triangles are equal to Task 12’s by construction, and Task 12’s frame times stand.

### Seen in the browser: a generated dot on a live mark’s name

The review’s commit ran no browser check, so the gate’s run is the first to show it. At the neighbourhood round Ledex (the `map` step’s shot; `after/28-gate-dots-on-fights.jpg`, cropped and doubled), two generated systems’ dots sit on far fights’ names: one on “Fighting near Nianu”, one on “Fighting near Cluserae”. Before the review a yielding dot on any of the rest’s names or dots was `under` and hidden, and Task 12’s `after/map-neighbourhood.jpg` has three fights’ names with no dot on any of them. Now `over` leaves the live marks out of what hides a yielding dot, their names as well as their dots, and the live names are laid out first as if the generated places weren’t there, so nothing keeps the two apart. It is the review’s rule, “what moves hides none”, carried to the live marks’ names as well as their dots. No check covers it: `navmap-check.mjs`’s `namesClash` reads the names alone, and the tests pin a generated name clear of the live ones, not a live name clear of a generated dot.

It isn’t red, and it isn’t changed here: which way it goes is a trade against the flicker the review put right, and the review chose. One way to keep both: let `over` decide for the rest’s dots alone, so a yielding dot stays under every name of the rest. The traffic and the pilots have no names, so a convoy docking or a pilot passing would still hide nothing.

### The plan’s numbers, after the review

- **`scene.js`:** 6,248 lines by `wc -l` before the review and after it (health counts 6,249); 6,268 at the branch’s start.
- **Draw calls and triangles:** Task 12’s, before and after side by side at `mid` and `low`; the review draws nothing in 3D.
- **Frame times:** Task 12’s `perf-probe` at `mid`, as above.
- **The chart:** the answer 2.45 ms at the neighbourhood and 0.5 at the universe level, the chunks 3.9, each against 4; the render’s addition a median of 3.29 ms at the open view and 1.89 at the neighbourhood, against 4; `placeMarks` under 0.82, against 2.

### Left red, and whose

None of this lane’s, and nothing new. Run again here: `navmap-check.mjs desktop` at its eleventh step (finding 23) and `sector-check.mjs`’s six waits on the wall’s clock, each as on the branch’s start. Not run again, since the review touched nothing they read: the rest Task 12 named, each the start’s (the endless check’s `act`, `life` and `fights` steps, `flyto-check.mjs --fake`, `links-check.mjs`, `wonders-check.mjs` and the smoke).

## After the merge

The review’s minor findings left open, and the gate’s dot on a fight’s name, fixed on the session branch `claude/trusting-sagan-tda0fm` from `188b1abd9` (lanes 4b, 5b and 6b merged), on 30 November 2026. Each fix is test first, the test seen failing for the reason named; one commit a finding, the first two together.

- **`debug.ms()` is the whole ask** (`charted/sceneChart.js`). It timed `work(q)` alone, but `rows()` then runs `go()`, and `plan(last.q)` and the pool’s ask in it, in the same call on the main thread (a Node probe at the review: `rows()` 0.56 ms against `ms()` 0.37). The sample now closes after `go()`. Test: “times the whole of the map’s ask, the plan after the answer too”, on a clock of the test’s own where each look-up of a sector costs 5 ms: with the timing put back, `ms()` read 5 against the call’s 10 (the answer’s own look-up, in `left`), and it reads 10. The `map` step’s bound (4 ms) now reads all of it; the next browser run measures it.
- **`left` counts only what can still be found** (`sceneChart.js`). It counted every known place not found, those in a sector waiting out its 30 s retry and, with no pool, all of them, so with a query the list said “Still looking through the places you know…” for ever and never “Nothing by that name”. Now it counts the ids at hand, or in a sector the pool can be asked for now. Test: “leaves out of what it’s still looking for the places it can’t fetch now”: no pool, 0; a pool that always fails, 1 while asked, 0 after, 1 again once the retry is due (it failed on the first, 1 for 0). “asks nothing with no pool…” had `left` 1 with no pool, and has 0 now: the finding’s change, not a loosening. `NavMap.jsx` is as it was: it reads `left`.
- **A generated dot hides under a live mark’s name** (`chart/place.js`; `after/28-gate-dots-on-fights.jpg`). The README’s way: `over` speaks for the rest’s dots alone, and a yielding dot is under every name of the rest, a far fight’s, an event’s and the way back’s too. The traffic and the pilots have no names, so a convoy docking or a pilot passing still hides nothing, and `a8f35ed18`’s flicker stays put right. Tests: `place.test.js`’s “puts a yielding dot under a live mark’s name, and never on the dot of what moves with no name” and `NavChart.test.jsx`’s “hides a generated place under a far fight’s name, never under a convoy’s or a pilot’s dot” (each had the dot on “Fighting near Nianu” not under). The review’s two tests pass unchanged; their names now say the dots.
- **Every press of the zoom counts** (`chart/useChartView.js`, lane 6a’s, found in Task 11). A key’s or a button’s zoom stepped from the glide’s target while it ran, and from `viewRef` after; a glide’s last frame set the view, but only the next render moved `viewRef` on. The glide now keeps `viewRef` as it sets the view, under reduced motion too. Test: a new `useChartView.test.js`, the hook run by hand as `useCharted.test.js` runs its own, the glide’s frames the test’s: two presses with a landed glide between and no render read 180,000 for 270,000, − then + 80,000 for 120,000, and two presses under reduced motion 180,000; each is a step a press now. The hook’s face is unchanged; its callers are `NavMap.jsx` and `MiniMap.jsx` (`UniverseMap.jsx` doesn’t call it), and `MiniMap.test.jsx` and the chart’s tests are green. Task 11’s `map` step still zooms out by the wheel, as it was written: a browser check’s change, not made here.
- **`toSystem` takes a system’s id only** (`scripts/lib/navmap.mjs`). A planet’s, a moon’s or a wonder’s id got through and parked by a system’s span it hasn’t got. It throws “not a system’s id” now, before any teleport. The finding’s sector id doesn’t stand: `E:9,0` names no place (lane 2’s ids need a system or a wonder after the sector), so it threw “not a place’s id” already; the new test pins both.
- **The chart lists what its circle holds** (`charted/pick.js`, `sceneChart.js`; `chart/generated.js`’s header). Neither Task 5 nor Tasks 8 and 9 chose the ball: the plan wrote `dist = |at − focus| ≤ range` with no word on the circle, which is how far across (`projection.js`’s `inside`). So at the neighbourhood and the universe the range is how far across now, for the view’s places, the places you know, the rim and the sectors fetched, and the nearest are still kept first by the line. The system level keeps lane 3’s ball on purpose, as `pick.js`’s header says: round `E:1,0`’s middle a column 10,000 across over its 3 × 3 × 3 holds 26 systems and 522 lattice things up to 150,000 above or below, against the ball’s 2 and 19. Tests: `pick.test.js`’s “lists what the chart’s circle holds: a place far above or below at its rim, and nothing further across” and `sceneChart.test.js`’s “lists a place you know far above inside the range across, and pins it to the rim only past it across” (each left the high place out). `chartPlaces` round `E:1,0`’s middle, medians of 41 in Node at a load under 1, before and after: the neighbourhood at 150,000 the same 120 rows, 0.63 and 1.09 ms (more sectors read; bound 2); at 312,500 the same 120, 1.17 and 1.14; the universe level the same gargantuan, 0.06 and 0.11. At the neighbourhood’s nearest (10,000) the list goes from 2 systems to 27, the column’s, on long stems or held at the rim: what the browser check should look at.

`npx vitest run src/components/universe/chart src/components/universe/charted scripts/lib` (131 files, 1,333 tests) and `npx vitest run src/components/universe` (298 files, 3,319 passed, 1 skipped) are green, and `npx eslint` on every changed file. The repo’s gate is green too: `npm run lint` (exit 0), `npm test` (2,041 files passed and 1 skipped; 22,305 tests passed and 8 skipped; 376 s), `npm run build -- --outDir /dev/shm/6b-follow-dist --emptyOutDir` (built in 27.3 s; the folder deleted and `public/github.json` put back from git) and `node scripts/health.mjs --check --skip build` (within budget: `big-files` 22, `boundary-breaks` 473, `cycles` 5, `loops` 55). `scene.js` is untouched (6,248 lines). No browser check was run here.

### Seen in the browser, after the fixes

The browser checks the review asked for, at `b35332277` (the six fixes and the README above), on 30 November 2026, at `mid`, with `CHROMIUM` and `CHROME` set and lane 4c’s job on the machine beside them. The shots that show them, JPEG at 80, are in `after-merge/`.

**`navmap-check.mjs endless`** (`BASE=http://localhost:5193 QUALITY=mid`, against `npx vite --port 5193 --strictPort`): 37 of 37 ok, no page errors, exit 0, in 13 min 17 s (15:15 to 15:29, a load of 0.4 to 8.0). It differs from Task 10’s run at the neighbourhood by Ledex, where fix 6’s column comes in, and so in the place it goes to:
- by Ledex, − from the system level lands on the neighbourhood with 26 generated systems on the chart, where Task 10 needed two presses more to get past Ledex alone (23 there). They are the column’s, far above and below on long stems, or held at the rim at the top and the bottom (`after-merge/21-endless-neighbourhood.jpg`); every name is clear of every other
- the system picked twice and jumped to is `E:1,0:124` (Mucli), one of that column, 77,100 ship-lengths above the disc, where Task 10’s was `E:1,0:1` (Naerphae)
- from Loui, nine sectors out, Mucli is found by name in 0.5 s (0.6), with “Nothing by that name” never shown, and timed at 18 min 14 s by super speed (18 min 21 s)

The rest read as at Task 10: 120 generated places round home with the core’s seven names on their sides, Ledex’s 14 planets and 5 of the traffic at the system level, the flare named (`after-merge/23-endless-search.jpg`: its dashed ring on Ledex, “A solar flare” to its left, no dot on it), Ledex by super speed 8.6 s, and both phones as they were (the status “Held by the DEA”, “Star systems 46”, the side panel 246 and 122 px). By RMSE against `after/`: `19` 7.6 %, `20` 4.0 %, `21` 4.6 %, `22` 6.9 %, `23` 3.1 %, `24` 0.9 %, `25` 1.2 %.

**`universe-endless-check.mjs --quality mid --only start,map,travel,gas`** (its own server; `--shots` under an ignored `lab/`, removed after): exit 1, one failure, no console errors, in 13 min 21 s (15:30 to 15:44, a load of 4.0 to 8.8). Every step ran in one page, lane 6b’s map step beside lane 3’s travel and lane 5b’s gas:
- `start`: `E:0,0`, 27 loaded, 81 calls and 513,301 triangles, 6 places within 9,000 (the nearest 223), `"map":"ok"`
- `map`: open at the universe level; two presses of + and one more, 72 systems on the chart of 120 generated marks, `E:1,0:0` among them, the readout “Sector 1, 0, 0 · 1,600 ship-lengths above the disc”; the neighbourhood’s answer a median of 3.15 ms (24 answers over 4 presses), now the whole ask (fix 1); the table 2,000 of 2,000 (1,977 at hand and 20 of `E:5,-3`, 1,997 new), nothing pending 4.3 s on; the universe level’s answer 0.8 ms (24 over 4); **the chunks of the work 4.05 ms, against 4: the one failure**
- `travel`: `E:1,0:0` by super speed and `E:2,0:0` by the jump each parked, each `{"map":"ok"}`; `E:1,0:0:0` carried 30 s
- `gas`: `E:1,0:0:0` turned back, out of its air for 30 frames (1.02 of its air’s top at the nearest)

**The chunks’ 4.05 is the load’s, not the fixes’.** At `188b1abd9` (a scratch worktree under `/dev/shm`, `node_modules` linked, its own Vite on 5193 with a config of its own allowing the link, as Task 8 found its server needs; removed after), `--only start,map`, 15:44 to 15:51, a load of 6.5 to 7.7: exit 0, 72 of 120, the neighbourhood 3.45 ms (21 answers; `ms()` there timed the answer alone), the universe level 0.55 (22), the chunks 3.65. Here again, `--only start,map`, 15:53 to 16:01, a load of 4.8 to 9.3: exit 0, 72 of 120, 3.4 ms (24), 0.8 (30), the chunks 3.85. In Node, Task 8’s probe (its `lab/6b-t8/time.test.js`, copied in at five runs a go, then removed), three goes a side interleaved with the merge, at a load of 4.7 to 5.4, the medians of 15 runs:

| what | here | at `188b1abd9` |
| --- | --: | --: |
| a chunk at hand (`settleMs`), the worst case’s fill | 1.62 | 1.81 |
| a chunk of a fetched sector (`settleMs`) | 2.39 | 2.54 |
| the universe level’s answer, the table full (3,000,000) | 0.29 | 0.32 |
| the neighbourhood’s answer (250,000), the whole `rows()` | 1.56 | 1.06 |

The chunks cost what they did. The neighbourhood’s answer is half a millisecond dearer, as fix 6’s own measure of `chartPlaces` had it (the sectors above and below read too: 0.63 to 1.09 ms), and under its bound of 2. In the browser the chunks’ median has read 3.2 (Task 11), 3.4 (Task 12), 3.9 (the gate again), 3.65 (the merge, here) and 4.05 and 3.85 (here): it sits at its bound with other browsers on the machine. Nothing is changed for it, and the bound stays.

**A generated dot on a live mark’s name: gone.** The `map` step’s view at the neighbourhood round Ledex has three far fights in each run. Here, “Fighting near Meaerum”, “near Caebi” and “near Taelthapha” in the first run (`after-merge/map-neighbourhood.jpg`), “near Selenserel”, “near Nianu” and “near Misthasele” in the second: no generated dot on any of the six names. At `188b1abd9`, the same view with “Fighting near Meaerum”, “near Thuuba” and “near Taelthapha”: a generated dot on “Meaerum” and three on “Fighting near Taelthapha”, as the gate saw. `after-merge/map-fights-before-after.jpg` is the same patch of the two first runs’ shots, doubled, the merge on the left. A generated dot still shows on a fight’s own mark where the two meet (Caebi’s, in the first run here): the dot of what moves hides nothing, as `a8f35ed18` and fix 3 keep it.

**None hidden that shouldn’t be.** A scratch probe (in the scratchpad, not committed) went to Ledex as the `map` step does and read the chart’s DOM: each generated place’s `li` with `data-under`, the boxes of the rest’s names, and the dots of the rest that aren’t live, 8 px round each point as `place.js` boxes a dot. At the neighbourhood’s first view (two presses of +): 120 generated, 93 drawn, 27 under, 25 of them under the names of three far fights (Caebi, Meaerum, Clotaerae) and 2 under a wonder’s name. At the `map` step’s view (one more +), three looks 4 s apart, the same each time: 104 drawn, 16 under, 15 under fights’ names (Caebi, Clotaerae, Lialsa) and 1 under a wonder’s. Every one hidden is under a name of the rest; none is under nothing but a live mark’s dot; and no drawn generated dot reaches 2 px into a name of the rest. No page errors. One fight’s long name in the thick of the chart takes a dozen generated systems off it while it shows (12 under “Fighting near Caebi” at the first view): the trade fix 3 chose, the same as under the core’s names.

**What moves from run to run.** At the universe level with the table full (`map-universe-full.jpg`), the known places drawn sit by The Old Roads here, by Dot Matrix at the merge and by The Graveyard at Task 12. The last two list by the same code (`sceneChart.js` and `pick.js` are Task 8’s at both), so which of the 2,000 make the 120 differs between runs on either side. (The answer keeps the newest first, and the fill writes all 2,000 within a few milliseconds: the likely reason, not traced.) The far fights come and go with the wall’s clock, so each run’s three are its own.

Not run again here, since no fix touched what they read: `navmap-check.mjs`’s other modes and `sector-check.mjs` (each run at the gate again above, with its failures the branch start’s), and the rest Task 12 named.

### The gate, round 1

The repo’s gate on the follow-up’s seven commits (`3d4972e1b` to `30c5be137`, the six fixes, the README and the browser’s evidence), run on 30 November 2026 on `claude/trusting-sagan-tda0fm` at `30c5be137`, from 16:10 to 16:31, with lane 4c’s job on the machine beside it (its Vite on 5194, and from 16:17 a `universe-check.mjs` whose Chromium took 1.6 cores).

| check | result |
| --- | --- |
| `npm run lint` | clean, exit 0, in 1 min 49 s (16:10 to 16:12) |
| `npm test`, first | 2,042 files: 2,040 passed, 1 failed, 1 skipped; 22,313 tests: 22,304 passed, 1 failed, 8 skipped; 574 s (16:12 to 16:22), at a load of 4.9 at its start and 8.8 at its end, exit 1. The one is a time-out: `scripts/health/art-mix.test.mjs`’s “measures the site in the health table’s shape” ran 5,425 ms against Vitest’s 5 s. It walks the whole site, and has timed out under load before: at lanes 4b’s and 5b’s gates, and here at PR 6b.1’s gate again and Task 12’s. Run alone three times at a load of 7.2: green, in 2,755, 2,735 and 2,603 ms. None of the seven commits touches `scripts/health`. |
| `npm test`, again | 2,042 files: 2,041 passed, 1 skipped; 22,313 tests: 22,305 passed, 8 skipped; 446 s (16:23 to 16:31), at a load of 4.0 to 7.9, exit 0. No time-out. |
| `npm run build -- --outDir /dev/shm/6b-follow-dist --emptyOutDir` | exit 0, built in 33.7 s (52.5 s with the prebuild), 1.6 GB; the folder deleted, and `public/github.json` put back from git |
| `node scripts/health.mjs --check --skip build` | within budget, exit 0, in 15 s: `big-files` 22 of 22 (`scene.js` 6,249 by its count, 6,248 by `wc -l`), `boundary-breaks` 473 of 475, `cycles` 5 of 5, `loops` 55 of 58, `glsl-sites` 610 of 613, `renderers` 13 of 14, `lint-disables` 54 of 54, `kbd-styles` 66 of 66, `art-mix` 7 of 7, `doc-binaries` 1 of 1 |
| `node scripts/flight-island.mjs --check` | ok: 200 files on the island, 51 marked rows, 72 references, in 4 s |

Nothing was red, so nothing was fixed. The changed source files are each under 800 lines (`sceneChart.js` the longest, at 472), each beside its test, the new `useChartView.test.js` too, and `scene.js` is untouched.

### The follow-up’s review

The review of the follow-up (`3d4972e1b` to `f6345c294`) approved it with three findings left open. Each is settled here, on 30 November 2026, on the same branch.

- **Fix 6’s two sector gates, each under a test of its own.** Neither line that reads a sector by its column rather than its cube had a test that failed without it. Put back to the cube, each left every chart and charted test green. By the review’s count, `pick.js`’s cost the neighbourhood’s list every place in the sectors above and below, over lane 2’s 3 × 3 × 3 round `E:1,0` with the focus 1,600 above the middle (23 rows fell to 13 at 9,000, and 93 to 39 at 20,000). Two tests now, and no change to the code:
  - `pick.test.js`’s “reads the sector above for what is straight over the focus, however near the range”. `E:9,0` has the focus at its middle, and `E:9,0,1` above it has one system 30,000 over its middle. At the neighbourhood at 10,000 the list is that system, 150,000 off by the line. With `gather`’s `reaches(sector, f, range, true)` put back to `reaches(sector, f, range)`, it failed as “expected [] to deeply equal [ 'E:9,0,1:0' ]”: the sector above was passed over, its cube 60,000 off.
  - `sceneChart.test.js`’s “fetches for the view the sector of a place you know straight over the focus, its cube far past the range”. A known system of `E:5,-3,1` has the focus 300,000 straight below it, at the neighbourhood at 150,000, with no rim and no search; the test checks first that the sector’s cube is out of range by the line. The pool is asked for `chart|E:5,-3,1`, and the place is the view’s one row. With `reaches` put back to `len(mid, q.focus) - HALF_DIAGONAL <= q.range`, it failed as “expected [] to deeply equal [ 'chart|E:5,-3,1' ]”: nothing was asked for.
- **A moving event’s name hides what it passes over: kept, on purpose.** Fix 3 lets every name of the rest hide a generated dot, the live marks’ names too, and two events move. A migration (“A migration”) is marked at its herd’s lead (`playHerds.js`), and an ion storm front (“An ion storm front”) at its middle (`playSweeps.js`). The nav map reads `where()` four times a second, so such a name, laid out as if the generated places weren’t there, hides the dots it comes over and shows them again once it is past, and others if its side flips. It is slow. With the focus on the ship and the chart seen from above, a migration’s mark moves at most 6.5 of the chart’s 1,000 across a read (by `projection.js`’s warp, the view’s range at the herd’s nearest; its way crossed in 45 to 70 s), and a storm front’s at most 6 (25 to 45 a second, crossing your path 900 ahead); a wider view moves them less (worked out in Node from `project`, not seen in a browser). So a dot goes under the name and comes out behind it over several seconds, as under any name drawn over it. That is not the blink four times a second that `a8f35ed18` put right for the traffic’s dots. The other way, the rule kept to the live marks that stay put, would put the gate’s dot back on every still event’s name as well (the flare’s, a comet’s, a battle’s), unless the events’ rows said which of them move: a change to lane 4b’s players and to `where()`’s shape. So fix 3’s trade stands. `NavChart.jsx`’s header and the hand-off notes now name the two events. No test or browser check looks at a moving event over generated places.
- **The `ms()` line under “After the merge”, put right.** `left()` looks up a sector too, so the test’s clock reaches 10 in the call. With only the timing put back, `ms()` reads 5, not 0, and the test fails as “expected 5 to be 10”. The test was right; the prose was out of date.

`npx vitest run src/components/universe/chart src/components/universe/charted` (14 files, 152 tests) is green, and `npx eslint` on the changed files. The repo’s gate, from 16:48 to 17:00 with lane 4c’s job beside it: `npm run lint` clean, exit 0; `npm test` 2,040 files passed, 1 failed and 1 skipped, 22,306 tests passed, 1 failed and 8 skipped, in 544 s at a load of 3.6 to 7.8. The one is a time-out, `galaxy/surface/missions/blast.test.js`’s “plays out with nobody playing inside fifteen minutes at the mid tier, on the ground” at 5,187 ms against Vitest’s 5 s; run alone three times at a load of 7, green each time (that test 2,703 ms in a fourth), and nothing since `188b1abd9` touches `src/components/galaxy`. `npm run build -- --outDir /dev/shm/6b-follow-dist --emptyOutDir` built in 33.0 s, exit 0 (the folder deleted, `public/github.json` put back from git); `node scripts/health.mjs --check --skip build` within budget, `scene.js` untouched at 6,249 by its count. What the nav map draws is unchanged (two tests, a comment and the docs), so `navmap-check.mjs endless` wasn’t run again.

### The gate, round 2

The repo’s gate on all nine of the follow-up’s commits (`3d4972e1b` to `9acd6f508`: the six fixes, the README and the browser’s evidence, round 1’s record, and the review’s three findings settled), run on 30 November 2026 on `claude/trusting-sagan-tda0fm` at `9acd6f508`, from 17:01 to 17:42. Lane 4c’s job was on the machine beside it: its Vite on 5194 and a Chromium at the start, and from 17:23 to 17:31 its own `vitest run` and `eslint .`.

| check | result |
| --- | --- |
| `npm run lint` | clean, exit 0, in 1 min 46 s (17:01 to 17:03) |
| `npm test`, first | 2,042 files: 2,040 passed, 1 failed, 1 skipped; 22,315 tests: 22,306 passed, 1 failed, 8 skipped; 667 s (17:03 to 17:14), at a load of 5.1 at its start and 7.4 at its end, exit 1. The one is round 1’s time-out again: `scripts/health/art-mix.test.mjs`’s “measures the site in the health table’s shape” at 5,271 ms against Vitest’s 5 s. Run alone nine times at a load of 5.7 to 10: green each time, in 2,874 to 3,461 ms where timed. |
| `npm test`, second | 2,042 files: 2,039 passed, 2 failed, 1 skipped; 22,315 tests: 22,305 passed, 2 failed, 8 skipped; 608 s (17:15 to 17:25), at a load of 5.3 at its start and 10.8 at its end, with lane 4c’s whole suite beside it from 17:23, exit 1. Two time-outs: `art-mix`’s at 5,030 ms, and `galaxy/surface/missions/blast.test.js`’s “plays out with nobody playing inside fifteen minutes at the mid tier, on the ground” at 5,179 ms, as at the review’s gate. Each run alone three times at a load of 9.7 to 10: green, `blast` in 3,246 to 3,609 ms and `art-mix` in 3,085 to 3,461. Nothing since `188b1abd9` touches `scripts/health` or `src/components/galaxy`. |
| `npm test`, third | 2,042 files: 2,041 passed, 1 skipped; 22,315 tests: 22,307 passed, 8 skipped; 548 s (17:32 to 17:41), at a load of 3.7 to 9.6, once lane 4c’s suite had ended, exit 0. No time-out. The two tests more than round 1’s are the review’s. |
| `npm run build -- --outDir /dev/shm/6b-follow-dist --emptyOutDir` | exit 0, built in 38.4 s (64 s with the prebuild), 1.6 GB, at a load of 8.4; the folder deleted, and `public/github.json` put back from git |
| `node scripts/health.mjs --check --skip build` | within budget, exit 0, in 16 s: `big-files` 22 of 22 (`scene.js` 6,249 by its count, 6,248 by `wc -l`), `boundary-breaks` 473 of 475, `cycles` 5 of 5, `loops` 55 of 58, `glsl-sites` 610 of 613, `renderers` 13 of 14, `lint-disables` 54 of 54, `kbd-styles` 66 of 66, `client-json-kb` 484 of 1,260, `art-mix` 7 of 7, `doc-binaries` 1 of 1 |
| `node scripts/flight-island.mjs --check` | ok: 200 files on the island, 51 marked rows, 72 references, in 4 s |

Nothing was red, so nothing was fixed. The three time-outs, of two tests, are the load’s: each test is green alone, well under its 5 s, and neither is in a folder the follow-up touched. The changed source files are each under 800 lines (`sceneChart.js` the longest, at 472, and its test 447), each beside its test, and `scene.js` is untouched. No browser check ran here: since round 1’s browser run at `b35332277`, the follow-up has changed two tests, a comment, and the docs and their shots, and nothing the nav map draws.

### The follow-up’s second review

The review of the follow-up (`3d4972e1b` to `7d4a69df1`) approved it with three minor findings. Each is settled here, on 30 November 2026, on the same branch.

- **`left()`’s place at hand, under a test** (`charted/sceneChart.js:217`). No test failed with `!missing(g.ids[0]) ||` taken out of `left()`, so ids at hand still waiting for `readHand`’s chunks could drop out of `left`, and the search say “Nothing by that name” while they were still being read. A new test, “still looks for a place at hand till it’s read: with no pool, or in a sector whose ask failed that a pick has fetched since”, beside “leaves out of what it’s still looking for…”. With no pool, a known system of `E:1,0` (at hand) counts in `left` till its chunk is read, then `left` reads 0 and the place is known. With a pool that fails, a known system of `E:5,-3`: its ask fails and `left` reads 0; lane 3’s fetch (a pick’s) brings the sector in, and `left` reads 1 while the sector still waits out its failure, then 0 once its chunk is read, with no second ask. With the branch taken out, it failed as “expected +0 to be 1” at the first half, and the same at the second half run alone (a scratch copy of the test without the first half’s count, deleted). The code is unchanged.
- **The hands’ steps are kept in `viewRef` too** (`chart/useChartView.js`, lane 6a’s). The wheel and a two-finger pinch queued `setViewState` and never wrote `viewRef`, and a drag the same. So a key pressed after one of them, before its render, glided from the view before it, and the glide’s frames wrote over the step. The ship’s move (the chart following it) and `setView` queued the same way. Now every view set goes through `put`, which writes `viewRef` as it sets the state, and each step reads the view from `viewRef`. Five tests, “the chart’s hands, then a key before the render”: a wheel’s step, a drag’s, a pinch’s, the ship’s move, and `setView`, each followed by − before the render, the glide landed. Before the change each failed for that reason: the wheel as “expected 180000 to be close to 270685.29” (the glide from the open view, at its range times 1.5), the drag on its focus (0 against −1,936), the pinch as “expected 180000 to be close to 120000”, the ship’s move on its focus (0 against 5,000), and `setView` as “expected 180000 to be close to 75000”. The ship’s move and `setView` go past the finding: the same race, and with them nothing sets the view but through `put`.
- **The `map` step’s chunks on a shared machine.** Nothing changed in the code, as the review said. `BOUND`’s line in `scripts/lib/endless-map.mjs` and the hand-off notes (“From the measure”) now say that its chunks’ median has read 3.2 to 4.05 ms with other browsers on the machine, and that a run over it on the chunks alone, on a loaded machine, wants a second run before it is called red.

`npx vitest run src/components/universe/chart src/components/universe/charted` (14 files, 158 tests) is green, and the four other tests that draw the chart or its words (`MiniMap.test.jsx`, `places/weight.test.js`, `chartLabels.test.js`, `runtime/hud/parts.test.jsx`, 55 tests), and `npx eslint` on the changed files.

**In a browser.** The chart’s view moves by the hands through a changed path, so the nav map’s checks that use them ran, `QUALITY=mid` against a dev server on 5193 with `CHROMIUM` and `CHROME` set, one after another, at a load of 4.7 to 8.6 with lane 4c’s job on the machine (its Vite on 5194 and a Chromium):
- `navmap-check.mjs endless`: 37 of 37 ok, no page errors, in 19 min 21 s (17:59 to 18:19). The lines are the gate’s: 120 generated places round home, the core naming 7 at the neighbourhood, the wheel into Ledex’s system in 10 turns, its 14 planets and 5 of the traffic, Ledex among 26 generated systems, the flare on the chart, Ledex 8.6 s by super speed, Mucli found by name from Loui in 1.1 s (“still looking”, never “Nothing by that name”), and both phones “Held by the DEA” and “Star systems 46”.
- `navmap-check.mjs desktop`: every check of the hands ok. The wheel into a system (10 turns), − back out, a drag of 120 px moving the ship’s marker 120 px and picking nothing, “Back to the ship”, a Shift-drag’s tilt and “Look straight down”. No page errors. Five failed. One is the eleventh step, “it opens at the neighbourhood’s zoom” (finding 23). Four are the jump to Ember: the ship was still “Coming round to jump” at Avengers HQ when the step’s 20 s on the wall’s clock ran out, so no frame past the flash, the world’s card not cleared, the panel not back and the status still at Avengers HQ. The jump goes from the go button to the scene’s travel, and reads nothing of the chart’s view. The start’s code (this file put back to `7d4a69df1`’s for the run, then restored) ran twice at the same load, 18:39 to 19:02, and neither run reached the jump: each threw on a `page.click`’s 30 s wait, at “Look straight down” and at “Back to the ship”, past the same eleventh step’s failure. So the jump’s four have no comparison here. They are a wall-clock wait, as the hand-off notes say of the repo’s checks.
- `navmap-check.mjs far`: all ok, no page errors, in 3 min 50 s. The ship on the chart two sectors out, and dragged away, pinned to its rim.

The repo’s gate, from 19:02 to 19:15, lane 4c’s job beside it: `npm run lint` clean, exit 0, in 1 min 35 s; `npm test` 2,041 files passed and 1 skipped, 22,313 tests passed and 8 skipped (the six new among them), in 571 s at a load of 6.3 to 8.2, exit 0, no time-out; `npm run build -- --outDir /dev/shm/6b-follow-dist --emptyOutDir` built in 27.5 s, exit 0 (the folder deleted, `public/github.json` put back from git); `node scripts/health.mjs --check --skip build` within budget, exit 0, `scene.js` untouched at 6,249 by its count, and the flight island ok (200 files, 51 marked rows, 72 references). The changed source file, `useChartView.js`, is 152 lines, beside its test (188).

### The gate, round 3

The repo’s gate on all eleven of the follow-up’s commits (`3d4972e1b` to `4fd7971d1`: the six fixes, the README and the browser’s evidence, round 1’s record, the first review’s three findings, round 2’s record, and the second review’s three findings), run on 30 November 2026 on `claude/trusting-sagan-tda0fm` at `4fd7971d1`, from 19:15 to 19:25. Lane 4c’s job ran nothing on the machine then (no Vite, Chromium, Vitest or ESLint of its own at the start or the end), at a load of 1.2 to 4.7.

| check | result |
| --- | --- |
| `npm run lint` | clean, exit 0, in 1 min 28 s (19:15 to 19:17) |
| `npm test` | 2,042 files: 2,041 passed, 1 skipped; 22,321 tests: 22,313 passed, 8 skipped; 394 s (19:17 to 19:24), at a load of 1.2 at its start and 4.1 at its end, exit 0. No time-out, on the first run. The six tests more than round 2’s are the second review’s. |
| `npm run build -- --outDir /dev/shm/6b-follow-dist --emptyOutDir` | exit 0, built in 29.3 s (50 s with the prebuild), 1.6 GB; the folder deleted, and `public/github.json` put back from git |
| `node scripts/health.mjs --check --skip build` | within budget, exit 0, in 16 s: `big-files` 22 of 22 (`scene.js` 6,249 by its count, 6,248 by `wc -l`), `boundary-breaks` 473 of 475, `cycles` 5 of 5, `loops` 55 of 58, `glsl-sites` 610 of 613, `renderers` 13 of 14, `lint-disables` 54 of 54, `kbd-styles` 66 of 66, `client-json-kb` 484 of 1,260, `art-mix` 7 of 7, `doc-binaries` 1 of 1 |
| `node scripts/flight-island.mjs --check` | ok: 200 files on the island, 51 marked rows, 72 references, in 4 s |

Nothing was red, so nothing was fixed. The changed source files are each under 800 lines (`sceneChart.js` the longest, at 472, and its test 481; `useChartView.js` 152 and its test 188), each beside its test, and `scene.js` is untouched since `188b1abd9`. No browser check ran here: the gate is the repo’s five checks, and the second review’s runs above are the nav map’s last in a browser.

## On main’s redesigned map

The session branch took `main` at `b676d71f5` in the merge commit `2e942adcc`: the nav map is `main`’s star chart now (a low camera and a horizon, the plane of sectors with no rim, names thinned where places crowd), and this lane’s generated places, live marks and search are drawn on it. Seen in the browser on 30 November 2026, at `mid`, with `CHROMIUM` and `CHROME` set and lane 4c’s job on the machine beside them (a load of 3 to 8). Port 5195 was lane 4c’s, so the dev server for `navmap-check.mjs` ran on 5196: `npx vite --port 5196 --strictPort`, killed after. The shots that show the merged chart, JPEG at 80, are in `after-main/`.

### The runs

`main`’s redesign took its pictures with `navmap-check.mjs`’s `desktop` and `phone` modes (`evidence/nav-map-star-chart/README.md`), so those ran beside this lane’s `endless`.

| command | result |
| --- | --- |
| `BASE=http://localhost:5196 QUALITY=mid node scripts/navmap-check.mjs endless`, at `2e942adcc` | 37 of 37 ok, no page errors, exit 0, in 13 min (21:08 to 21:21) |
| the same, at `2d4572f25` (the fix below) | 37 of 37 ok, no page errors, exit 0, in 17 min (23:02 to 23:19) |
| `… navmap-check.mjs desktop`, at `2e942adcc` | 25 ok and 3 failed, no page errors, exit 1, in 10 min (below) |
| `… navmap-check.mjs phone`, at `2e942adcc` | 10 of 10 ok, no page errors, exit 0, in 2 min |
| `node scripts/universe-endless-check.mjs --quality mid --only start,map,travel`, at `2e942adcc` (its own server) | exit 0, no failure, in 12 min 42 s (21:44 to 21:57) |

The `endless` mode, both runs: let in round home, 86 and 93 generated places come onto the chart, and the core’s 5 names at the neighbourhood stay, each on its side; by Ledex the wheel takes 10 turns to the system level, where one of Ledex’s planets is on the chart at the step’s count and 4 and 5 of the traffic; one press of − is the neighbourhood, and one more holds 12 generated systems; the flare is named; Ledex by super speed is 8.6 s; picked twice, `E:1,0:1` (Naerphae) is jumped to and is known at the universe level; from Loui, nine sectors out, it is found by name in 0.5 s and 0.9 s with “Nothing by that name” never said, and timed at 18 min 21 s; both phones open on the list, say “Held by the DEA”, list “Star systems 46”, and fit the bar and the panel (239 and 121 px). At this lane’s gate on the old chart it was 120 generated places round home, Ledex’s 14 bodies and 26 systems: `main`’s chart leaves a crowd of generated lights off till it closes on them, as its redesign means (`c70a2408a`).

The endless check: `start` at `E:0,0`, 27 loaded, 81 calls and 513,307 triangles, 6 places within 9,000 (the nearest 199), `"map":"ok"`; `map` opens at the universe level, and two presses of + and one more hold 24 systems of 58 generated marks with `E:1,0:0` among them, the readout “Sector 1, 0, 0 · 1,600 ship-lengths above the disc”; the neighbourhood’s answer a median of 2.45 ms (22 answers), the table 2,000 of 2,000 with nothing pending 2.7 s on, the universe level’s answer 0.8 ms (21), the chunks 3.35 ms, each under its bound of 4; `travel` parks at `E:1,0:0` by super speed and `E:2,0:0` by the jump, each `{"map":"ok"}`, and carries `E:1,0:0:0` 30 s. At this lane’s merge run on the old chart: 72 of 120, 3.15, 0.8 and 4.05 ms.

### What the shots show

| shot | what it shows |
| --- | --- |
| `after-main/19-endless-home.jpg` | home at the neighbourhood: `main`’s plane and horizon, the Expanse’s regions and the Core’s neighbourhoods named, and the generated systems round them on their stems, under the core’s names |
| `after-main/20-endless-system.jpg` | by Ledex at the system level: Ledex’s star, Deapho with its tags, the sector’s things and list rows, its `w` ids (Tiavo, Thalla and more) and the planets round the ship |
| `after-main/map-neighbourhood.jpg` | the endless check’s neighbourhood by Ledex: three far fights named in their colour, the generated systems with their names apart, The Curve, the home system and Hero Reach |
| `after-main/23-endless-search.jpg` | Ledex found by name and picked, the flare’s dashed ring on it and “A solar flare” beside it (after the fix) |
| `after-main/22-endless-universe.jpg` | at Naerphae, the universe level: the gargantuans (Raetia, Imane, Selialiaclex, Phophia), the regions and the neighbourhoods, the ship on the chart |

### Found and fixed: a flare lost its name on the system picked

At `2e942adcc` the `endless` mode’s shot `23` had the flare’s ring on Ledex but no “A solar flare”. A probe (scratch, not committed) read the event’s `li`: named on the right before the pick, `data-quiet` with Ledex picked. `main`’s thinning names the pick first, and a name within 54 px of one named loses its own; the merge kept what moves from thinning a place, but a place still thinned what moves, and a label of what moves has no button to bring it back. The same probe at `53c6e1ce6` (a scratch worktree under `/dev/shm`, its own Vite on 5198) had the flare named on the left with Ledex picked, as this lane’s `after-merge/23` shows. `2d4572f25`: what moves and the places thin only their own names. Test first (“lets no place thin the name of what moves, the pick’s included”, `NavChart.test.jsx`), seen failing on the flare’s `data-quiet`; the chart folder’s 198 tests pass. In the browser after it: the probe has the flare named on the left with Ledex picked, and the `endless` mode’s second run is 37 of 37.

### Seen, and left as they are

- **Ledex’s planets at the system level.** At the first system zoom by Ledex (a range of 7,392), the merged chart names Ledex’s star and one or two of its planets (Vaemalo; Deapho and Vaemalo in another run). `main` alone names three there (Taecle, Deapho, Vaemalo: no star of Ledex’s on its chart) and this lane alone 14 bodies, 7 named, on the old scale. The merge ranks a generated system over the planets round it so its star stands for them, under a test of its own (“ranks a generated system over the planets round it…”); Taecle is within 54 px of the star there. Closing in brings them: at 2,190, four of Ledex’s planets are named (Lithialsur, Taecle, Deapho, Vaemalo). The owner’s call whether a system’s star should stand back for its planets at the system level.
- **The core at the widest.** With the table full, the endless check’s shot at 3,000,000 shows the regions’ names and the core’s lights, and no name of the core’s. `NavChart` rendered in Node on the same marks (the hand-made places and the regions round a ship by Ledex, at 3,000,000) gives the same names on `main`’s code and the merged code, on two stage sizes: the thinning is `main`’s. In the browser at 1,440 × 900, a little in from the widest, “Home system”, “The Old Roads” and “The Maelstrom” are named on both.
- **The way back.** No check runs it on the star chart, so the gate’s way-back probe (`lab/6b-gate/wayback-probe.mjs` on lane 6b’s checkout, copied to the scratchpad and measured against the stage, not a circle) ran once, 23:19 to 23:24. A wormhole thing’s throw (33.1 sectors): the way back is a button, “Where you came from”, held at the stage’s edge 16 px in, beside “Home system”, which points the same way from there, as on the old rim. The wormhole event’s throw (44.1 sectors): a label only, drawn where it lies on the plane toward the horizon, not held at the edge: on the star chart a place on the stage is drawn where it is. No two names meet, no page errors.
- **`desktop`’s three.** “It opens at the neighbourhood’s zoom” fails on `main` too (`evidence/nav-map-star-chart/README.md`) and on this lane alone (finding 23). “The site’s jump plays over the map” is the hand-off’s known one: the overlay’s lazy chunk is never up in time in dev. “The panel’s back to the map’s own” reads `.universe-panel .universe-title` after the jump, and `main`’s quiet HUD puts the side panel away while you fly (`pages/Universe.jsx`’s `panelNow`). A probe (scratch) read the page while flying, before any jump: on `main` at `b676d71f5` the page is quiet and there is no side panel; at `53c6e1ce6` it isn’t quiet and the panel says “My whole site, as a universe”. So on `main` alone the step has no panel to read, and on this lane’s side alone it has one. Everything else in `desktop` passed, with the jump to Ember landed: the wheel into a system in 10 turns, a drag of 120 px moving the ship’s marker 120 px and picking nothing, the tilt and its undoing, the trip times (2.5 s, 4 min 26 s, 13 min 10 s), the card cleared, the drive charging and the race to Aurelia.
- **The known reds.** `main` changed none of `sector-check.mjs`, `links-check.mjs`, `wonders-check.mjs`, `flyto-check.mjs` or `autopilot-check.mjs` since `22db90433`, and `navmap-check.mjs` only in its wait for the map’s button (on the page, not in sight) and its drag’s reach; they were not run again here.

The repo’s checks at `2d4572f25` with this section, 23:35 to 23:45: `npm run lint` clean; `npm test` 2,064 files (2,063 passed, 1 skipped) and 22,488 tests (22,480 passed, 8 skipped) in 399 s, exit 0, on the first run; `npm run build -- --outDir /dev/shm/main-merge-dist --emptyOutDir` exit 0, built in 32.5 s (the folder deleted, `public/github.json` put back from git); `node scripts/health.mjs --check --skip build` within budget, and the flight island ok (200 files, 51 marked rows, 72 references). No background process is left running, and the scratch worktrees are removed.

### The merge review’s findings

Six findings on the merged chart, each fixed test first (the commit after `67647c9a6` says how):

- A generated place was hidden under a hand-made name the thinning then left off, or one that moved to its other side, with no light, stem or button. `under` is now the second placing’s, against the names that show and every light (`place.js`’s `quiet`). In Node, at home’s neighbourhood with `E:0,0` and its four neighbours charted, 5 and 8 places at two zooms were hidden that way (the reviewer counted 5 of 219 and 10 one press on, on the real chart).
- A region of the Expanse’s name hid a place you know at the universe level (`place.js`’s `cover` now leaves it out). In Node, 169 visited systems on a grid round a ship at 1,000,000: 60 under a region’s name before, none after.
- A pinned place thinned a hand-made name; a search left `where()`’s planets lit (`navList.js`’s `dimOf`); the 120-places test had lost two assertions; `navmap.css`’s comment still spoke of an SVG glyph.

The first `navmap-check endless` run at `mid` after them, 00:21 to 00:36, was 36 of 37: “no two names meet by Ledex (Resere ◆⌂ on Thiale)”. A generated planet’s traits are glyphs on its name’s line, and its name was measured without them (`main`’s, since `1039a872f`); with the region names hiding no place, more planets’ names show by Ledex. Now a name is laid out with its glyphs (`place.js`’s `text`), test first. The second run, 00:37 to 00:50: 37 of 37, no page errors, exit 0; the core’s 5 names at the neighbourhood round home each on its side with 72 generated places in, Ledex among 12 generated systems, no two names meet round home or by Ledex, Naerphae found by name from Loui in 0.5 s, both phones as before. Its `23-endless-search` has “Resere ◆⌂” and “Thiale” apart.

### The merge review’s second round

Five findings on the merged branch at `a4f3dccd8` (the commit after it says how). Seen on 1 December 2026, with lane 4c’s job on the machine beside them (a load of 17 to 20). The dev servers: this checkout’s on 5195, a scratch worktree of `a4f3dccd8` under `/dev/shm` on 5196 (removed after); each killed after its runs.

- **The endless check on the quiet HUD (important).** Its `dock` and `link` were written against the lanes’ page, where a ship flying keeps the side panel and a dock opens the Hangar’s panel; `main`’s quiet HUD puts both away while you fly, and a trip that ends at a station opens the flight menu’s Shipyard page. At `a4f3dccd8`, `node scripts/universe-endless-check.mjs --quality mid --url http://localhost:5195 --only dock,link` exited 1 with the review’s three: “dock: the hangar never opened”, “dock: still docked 400 off” (the menu, never shut, held the map still) and “link: no card”. The check now does as `market-check.mjs` does: `dock` waits for the Shipyard page in `.hangar-panel, .hud-pause` and, after Escape, for neither; `link` waits for `__universe().place` and reads the card on the flight menu’s Map tab, the `E:1,0:0:99` case too; lane 4b’s trader leg waits for the Hangar to open and then to shut. `--only dock,link,events --events trader` at `mid`, first run: “dock: the Hangar never opened on its shipyard”. The trader’s leg had left the ship docked at Selaxselu Dock (`E:0,0:w10069`), the very station `dock` picks, so its trip went nowhere; `dock` now goes 4,000 off first when docked, as that leg does. Second run, 02:06 to 02:16: exit 0, no failure, no page error: the trader docked and its Hangar opened and shut, `dock` at Selaxselu Dock with its Shipyard page open and then shut after Escape, `link` at Lithialsur (`E:1,0:0:0`) with its card on the Map tab, `E:1,0:0:99` not stuck plotting. The two pictures it writes (`endless-universe-lane-3/dock.jpg`, `card.jpg`) were put back from git.
- **No flight menu over a dive (minor).** The scene says when a dive begins, and the page holds `diving` till the hand-off or a give-up (`flight.js`’s `divingNow`): no menu, and Escape does nothing. A scratch probe (not committed) dived into the nearest rocky planet in `E:1,0` by `diveAt` and sent one Escape to the window from inside the page, between two frames of the dive before its hand-off, counting every flight menu put on the page (a `MutationObserver`). A frame here is 0.5 to 1.5 s, so the dive’s 2.1 s is two or three frames, and a press from Playwright mostly came after the hand-off; the probe ran at `low` and 480 × 270, and in four of seven runs the dive handed off before the Escape could go. At `a4f3dccd8`: sent 2.4 s into the dive (its own clock at 2.02 s, not handed), and a flight menu came; a second probe, sending 0.98 s in, the same. With the change: sent 1.35 s in (1.10 s, not handed), no menu, and the page went to `#/fly/e:1,0:256:4:0` 1.7 s later. At `mid` and 1280 × 720, presses from Playwright: with the change the page heard one during the dive, and no menu came. At `a4f3dccd8` the menu, once up, did not stop the dive (its ride isn’t held by `frozen`): it handed off and the page went to the flight, in 3.6 s and 2.8 s.
- **A planet both sides have is one mark.** `marks.test.js` pins it through `mergeMarks`, with where()’s id and the scene’s chart row in their own spellings. Seen failing with where()’s id spelt the chart’s way: the one mark left was the chart’s.
- **The docs.** The stage charts a place out to 6 ranges (`CAMERA.show`), not about 4: `HANDOFF-universe.md`, `HANDOFF-NOTES.md` and the star chart’s decision say so, and that the generated places stop at 1.25 ranges while the stage runs on to 6. Widening the ask is left for the next map lane, as the review asks.

### The merge review’s third round

Seven findings on the merged branch at `9db80e10a` (the commit after it says how), each fixed test first. Seen on 1 December 2026, with lane 4c’s job on the machine beside them. The dev servers: this checkout’s on 5195, a scratch worktree of `9db80e10a` under `/dev/shm` on 5196 (removed after); each killed after its runs.

- **A planet round the ship, searched at the neighbourhood, and its button.** A scratch probe (not committed), at `mid` and 1440 × 900: the ship parked by Ledex (`toSystem`, `E:1,0:0`), the nav map opened (at the universe level) and wheeled in to the neighbourhood, the search box given the nearest planet’s name, Taecle (`E:1,0:0:3`); then the search cleared and the chart wheeled in to the system level till Taecle had its button. At `9db80e10a`, 04:27 to 04:35: the list empty, saying “Nothing by that name”, and the button “Taecle, world, a rare find, ruins, dangerous”. With the change, 04:20 to 04:27: Taecle the list’s one row, under Worlds, and the button “Taecle, Ice world, a rare find, ruins, dangerous” (Deapho beside it “Deapho, Ice world, a rare find, dangerous”). No page errors on either side.
- **The rest are under unit tests**: each notable trait ranks a planet higher, 5 against 6 among them (`genMarks.test.js`, seen failing at 24 against 24); the planet play timed by the scene’s clock (`planets.test.js`, seen failing on the scene’s `Date.now() / 1000`); and three docs lines (lane 6b’s hand-off notes, lines 43 and 45, and the star chart’s decision on what takes a generated place off the chart).

## After main’s larger scale

The session branch took `main` at `5d86ba82b` in a second merge: the nav map fills the window and can put its side panel away, the ship on it is the one you fly, the chart pulls out to 48,000,000 (four hundred sectors a range; it stopped at 3,000,000), opens 2.2 times wider, names the Expanse’s regions across the stage from 900,000 out (`chart/farRegions.js`), and leaves a name for a hover where the plane’s light is under 0.7 (it was 0.55). Seen on 1 December 2026, with lane 4c’s job on the machine beside it (a load of 8 to 14).

### The chart’s ask at main’s reach, in Node

A scratch test (in the scratchpad, copied beside `sceneChart.js` to run and deleted after): the table full, 2,000 places over 300 sectors at random out to 400 sectors from home (29 of them within 3,750,000, 102 within 15,000,000, all 300 within 60,000,000), a pool that takes the asks and never answers, `CHARTED.giants` and `CHARTED.rim` as the scene has them, the ask `chartQuery` makes for a camera view on home. What one ask hands the pool, a sector at a time (`debug.pending()`), and the medians of 21 answers, each after `CHARTED.every`, in ms; three runs a side, interleaved, the merge’s tree with `chartQuery` not stopping (before) and stopping at `CHARTED.widest` (after).

| range | the ask reaches | sectors to fetch | the answer, none at hand | the answer, all 2,000 found | `chartPlaces` over 27 real sectors |
| --: | --: | --: | --: | --: | --: |
| 3,000,000, before | 3,750,000 | 37 | 0.40 to 0.48 | 1.20 to 1.83 | 0.06 to 0.28 |
| 12,000,000, before | 15,000,000 | 111 | 0.39 to 0.56 | 0.58 to 1.04 | 0.05 |
| 48,000,000, before | 60,000,000 | 306 | 0.22 to 0.41 | 0.11 to 0.17 | 0.05 to 0.06 |
| 3,000,000, after | 3,750,000 | 37 | 0.33 to 0.62 | 1.03 to 1.85 | 0.07 to 0.28 |
| 12,000,000, after | 3,750,000 | 37 | 0.34 to 0.53 | 0.71 to 0.97 | 0.04 to 0.06 |
| 48,000,000, after | 3,750,000 | 37 | 0.19 to 0.34 | 0.72 to 0.97 | 0.04 to 0.05 |

- **The answer was never the cost.** Every answer is under 2 ms, 120 rows at every range: the cap bounds it. The chunks off the fill read 0.34 to 1.07 ms.
- **The pool’s work was.** Each sector asked is a worker’s build (`sectorJob`, 17.6 to 101.8 ms in Node here: five of the table’s sectors, built once a run) and, as it lands, a clone and `withMoons` on the main thread (3.3 to 32.2 ms, `structuredClone` standing in for the worker’s message, most over the 4 ms bound). At 48,000,000 an ask handed the pool 306 sectors, the search’s whole cost, on a zoom out; at 3,000,000 and past it now, 37.
- **The first answer of a chart** reads 4 to 24 ms at every range, before and after: the table grouped by sector, the nearest gargantuans’ search (`gargantuanSectors`, 15,625 sectors’ hashes: 2 ms warm, 17 cold) and the engine warming. The gargantuans are searched again only when the ask’s focus moves to another sector. Not the range’s, and as it was.

### In the browser

On the merge’s tree (`chartQuery` stopping at `CHARTED.widest`), at `mid`, with `CHROMIUM` and `CHROME` set, against a dev server on 5196 (`BASE=http://localhost:5196`).

| command | result |
| --- | --- |
| `QUALITY=mid node scripts/navmap-check.mjs endless`, 05:13 to 05:39 | 36 of 37 ok, no page errors, exit 1: “360 × 640: on its chart the bar and the side panel fit the frame, the panel 95 px tall” against a floor of 100 |
| the same, after `navmap-endless.mjs`’s floor became 90 (`PANEL`), 06:10 to 06:33 | 37 of 37 ok, no page errors, exit 0 (the panel 95 px at 360 × 640, 205 at 390 × 844) |
| `QUALITY=mid node scripts/navmap-check.mjs phone`, 05:39 to 05:43 | 10 of 10 ok, no page errors, exit 0 |
| `node scripts/universe-endless-check.mjs --quality mid --url http://localhost:5196 --only map`, 05:43 to 05:51 | exit 0, no failure |

- **The endless mode.** At home the map opens at the universe level, and `+` takes 4 presses to the neighbourhood (2 before: the map opens 2.2 times wider). Let in, 68 generated places come onto the chart round home, and the core’s 5 names there stay, each on its side. By Ledex the wheel takes 12 turns to the system level, where 3 of its planets and 7 of the traffic are on the chart; at the neighbourhood Ledex is among 15 generated systems and the flare is named (“A solar flare”). Ledex is found, picked and timed (8.6 s by super speed), `E:1,0:1` is jumped to from its mark, is on the chart at the universe level as known and found by name, and from Loui, nine sectors out, after a reload, found by name in 2.2 s with the list saying it is still looking till then. On the phones: the list opens, whose space it is shows (“Held by the DEA”), Ledex is listed, the panel scrolls. The one failure is main’s on purpose: a phone’s stage is 46svh since `a1c3f3967` (it was 42svh), which leaves the side panel under the chart 95 px at 360 × 640 (122 at the first merge) and 205 at 390 × 844 (246). The check’s floor for it is 90 now, said in its comment.
- **The endless check’s `map` step.** By Ledex: 4 presses of `+` to the neighbourhood and one more, 24 systems of 58 generated marks, `E:1,0:0` among them, the readout “Sector 1, 0, 0 · 1,600 ship-lengths above the disc”; the neighbourhood’s answer a median of 2.55 ms (24 answers); the table filled to its cap (1,977 at hand and 20 of `E:5,-3`); ten turns of the wheel out land about 7,000,000 out (“A square: 25 sectors”), nothing pending 2.4 s on; the universe level’s answer with the table full a median of 0.7 ms (23 answers over 4 presses: past `CHARTED.widest` the presses are one ask, answered again each second), the chunks a median of 3.3 ms; all against 4. The places you know drawn there sit in a knot round the ship, as the ask has them.
- **A run of the endless mode between those two** lost its page after its eighth check: the machine’s memory limit killed its renderer while this job’s build ran beside it (the kernel’s log names the Chromium renderer). It was stopped and run again alone, the second row: by Ledex 2 planets and 6 of the traffic this time, 67 generated places round home, Naerphae found from Loui in 0.9 s; the rest as the first run.

## On main’s larger map

The merge of `main` at `5d86ba82b` (`bdeb3a977`) seen in the browser where the two sides meet: `main`’s full-window map, out to 48,000,000, carrying this lane’s generated places, and `main`’s slimmed touch buttons under the lanes’ phone paths. Seen on 1 December 2026, 06:49 to 09:13, at `mid` (the touch phone at `low`), with `CHROMIUM` and `CHROME` set, against a dev server on 5196 (`npx vite --port 5196 --strictPort`, killed after). Lane 4c’s job shared the machine (a load of 11 to 15 till about 09:00, 3 to 5 after). For the comparisons, sparse scratch worktrees of `5d86ba82b` and `0da10b1bd` under `/dev/shm` (no `public/`, which is the same on all three, linked in; `node_modules` linked), each with its own Vite on 5199, removed after. Nothing was fixed: nothing red here works on either side alone. The shots, JPEG at 80, are in `after-main-2/`.

### The runs

| command | result |
| --- | --- |
| `BASE=http://localhost:5196 QUALITY=mid node scripts/navmap-check.mjs endless`, 07:15 to 07:43 | 37 of 37 ok, no page errors, exit 0 |
| `… navmap-check.mjs desktop` (the mode `main`’s redesign took its evidence with), 07:43 to 07:51 | 9 ok and 1 failed (“it opens at the neighbourhood’s zoom (universe)”), then a throw at its eleventh step, exit 1 |
| the same with `main`’s own script and tree at `5d86ba82b`, 07:51 to 08:00 | the same 9 ok, the same failure, the same throw at the same step |
| a far-zoom probe (scratch, not committed): by Ledex, a press of − at a time from the system level to 48,000,000, 08:00 to 08:17 | every zoom counted and shot; no page errors |
| the same probe straight out by the wheel, 09:07 to 09:11 | the furthest timed again at a lower load; no page errors |
| `node scripts/universe-endless-check.mjs --quality mid --url http://localhost:5196 --only start,map,travel`, 08:18 to 08:34 | exit 1: the map’s chunks a median of 4.6 ms (bound 4), and the planet leg “left behind by the planet E:1,0:0:0 within 30 s” |
| the same with its own script and tree at `0da10b1bd`, 08:34 to 08:53 | exit 1: the chunks 5.8 ms; the planet leg carried 30 s |
| `… --only start,travel` on the merge, 08:53 to 09:03 | exit 0: the planet leg carried 30 s |
| `… --only start,map` on the merge, 09:03 to 09:07 (a load of 3 to 4) | exit 0: 2.85, 0.8 and 2.65 ms |
| `… --quality low --only weigh` (lane 5b’s step on a touch phone), 09:11 to 09:13 | exit 0: flown 43.9 MB (code 43.8, files 0.1), walked 45.4 MB (code 44.7, files 0.7), as lane 5b’s 43.6 and 45.1 (its `ground/walk-low-phone.jpg` put back from git) |
| a touch-phone probe (scratch, not committed) at `low`, 390 × 844, mobile and touch, 07:05 to 07:10 | the thumbs, the menu, a landing, out and back, by taps and a finger (below); no page errors |
| a touch probe of an event’s E (scratch), on the merge 07:11 to 07:13 and at `5d86ba82b` 07:14 to 07:15 | the same on both (below); no page errors |

Chromium won’t emulate a coarse pointer, so the touch probes turn the page’s own `(pointer: coarse)` and `(hover: none)` rules on in place and answer `matchMedia` as a touch screen would, from before the app’s first line (74 rules turned), as `galaxy-hud-check.mjs` does; the touches are CDP’s.

### The map

- **The endless mode.** At home the map opens at the universe level and `+` takes 4 presses to the neighbourhood; let in, 68 generated places come onto the chart round home and the core’s 5 names there stay, each on its side. By Ledex the wheel takes 12 turns to the system level (2 of Ledex’s planets and 6 of the traffic), one press of − is the neighbourhood and two more hold Ledex among 15 generated systems, the flare named. Ledex is found, picked and timed (8.6 s by super speed), `E:1,0:1` jumped to from its mark and known at the universe level, and from Loui, nine sectors out, after a reload, found by name in 2.5 s (18 min 21 s by super speed). The phones open on the list, say “Held by the DEA” and list “Star systems 46”; the side panel is 205 px under the chart at 390 × 844 and 95 at 360 × 640. A first run, beside the touch probes, lost its page at its reload after 22 checks, all ok (“Page crashed”: the machine’s memory limit); it was run again alone, the row above.
- **From the system level out, a press at a time** (the far probe, at 1,440 × 900; the generated places on the chart, those named, those hidden under the core, and the regions named):

  | range | level | generated | named | hidden | regions named | the core’s names |
  | --: | --- | --: | --: | --: | --: | --: |
  | 7,192 | system | 12 | 12 | 0 | 0 | 1 |
  | 16,181 | neighbourhood | 18 | 12 | 3 | 0 | 2 |
  | 54,611 | neighbourhood | 60 | 52 | 7 | 0 | 5 |
  | 184,311 | neighbourhood | 45 | 20 | 18 | 2 | 7 |
  | 414,700 | universe | 6 | 3 | 0 | 7 | 6 |
  | 961,893 (the map’s open view) | universe | 7 | 2 | 0 | 24 | 8 |
  | 2,099,417 | universe | 9 | 0 | 1 | 33 | 2 |
  | 7,085,532 | universe | 8 | 0 | 8 | 17 | 1 |
  | 48,000,000 (the furthest) | universe | 8 | 0 | 8 | 11 | 0 |

  The generated places come by zoom round the ship and thin out as it pulls out; from 2,000,000 none is named, and at the furthest the few there are the places you know, hidden under the core’s knot of lights (no light, no stem). `main`’s far regions are named across the stage from 900,000 out. The ship is the Falcon (`data-ship="falcon"`) at every zoom, never held at the edge, and nothing was left pending after a zoom.
- **The ask at the furthest** (`__universeDebug.charted.ms()`, the median of the last 20 answers): 0.3 to 2.15 ms at every zoom on the way out. At 48,000,000, 0.3 ms (30 answers over 4 presses of + and −) and with the table filled to its cap (1,975 at hand and 20 of `E:5,-3`) 0.7 ms (29 answers), 120 generated rows, all hidden, none named. At a load of 3 to 5: 0.4 ms (26 answers) and, the table full, 1.1 ms (22 answers), the chunks of the work 2.6 ms. All under this lane’s 4 ms. At the first run’s load of 11 to 15 the chunks read 5.05 ms with the table full (below).
- **Found out there.** At 48,000,000 “Ledex” in the search lists it, and Enter picks it: its card, and its mark lit on the chart (`3-search-furthest.jpg`).
- **The endless check’s `map` step**, at the lower load: 4 presses of + to the neighbourhood and one more, 25 systems of 63 generated marks, `E:1,0:0` among them; the neighbourhood’s answer 2.85 ms (23 answers), the table full nothing pending 1.2 s on, the universe level’s answer 0.8 ms (20 answers), the chunks 2.65 ms.

### The phone

- **Flying, `main`’s thumbs.** The grid is three columns (`'p2 p1 climb' 'out weapon climb' '. fire boost'`), Fire and Boost on the screen, the view and Rick’s portal gun not, the nose’s two one over the other at the right edge (x 308, 64 px wide, the lower one’s top 4 px over the upper one’s foot, drawn as one rocker). The menu’s chip, tapped, opens it, and its Settings tab has “In flight”: Change view, Rick’s portal gun.
- **A landing, out and back, by touch** (lane 5b’s). Into `E:1,0:256:3` (Clecaecal, the nearest rocky body in `E:1,0:256`), `diveAt` as the endless check’s `dive` has it, a finger dragged up on the screen and held (on touch a drag up is the throttle, `controls.js`’s `stickInput`): its air took the ship and the page went to `#/fly/e:1,0:256:3?at=0.0000,-10.5130,90.0000`, the flight up over the spot. On the flight the prompts are buttons with no keys on them: “Land” tapped set the ship down at the first try, “Get out” tapped put the RV’s Walt on foot, the stick dragged walked him 2 m, “Get back in the RV” tapped by the ship took him in, “Take off” tapped lifted it off, and the page went back to `#/universe/E:1,0:256:3`, parked there. A first run held the Boost thumb alone, and in 300 s the air never took the ship; it was stopped and run again with the drag.
- **An event’s E on a touch screen: there is none, on either side.** By the nearest beacon (Seliamta, in `E:0,0`), the line says “E: Follow the signal · Seliamta” in `.universe-prompt`, which takes no pointer; the buttons on the screen are Jump to Suserormis, the nose’s two, Fire, Boost and the menu, none of them E. A tap on the line did nothing. E on a keyboard answered: on the merge lane 4b’s follow (“A distress beacon: someone’s stranded out there”), at `5d86ba82b` lane 4a’s line (“A distress call. Somebody out here needs help.”). Back in orbit after the landing the line says “E: Survey · Clecaecal” over the jump button, with nothing to tap (`5-phone-orbit.jpg`). A thing’s E (`things/index.js`’s `press`) is reached only from the scene’s keydown at `0da10b1bd`, at `5d86ba82b` and on the merge alike (`scene.js`, the line after `podTake()`), and `UniverseMap.jsx`’s thumbs have no E on any of the three. A touch screen’s E in flight is the owner’s call, or the next lane’s: `main`’s third pass gave the galaxy’s ground one pill with the prompt’s words.
- **`/fly` weighed on a phone** at `low`, as lane 5b did: within 0.3 MB of its numbers, and the walk’s picture as its own.

### Red, and whose

- **`desktop`’s sixth and eleventh steps** are red on `main` alone, with its own script: it opens at the universe level since the neighbourhoods were spread out, and at the neighbourhood round home after − no named place’s button is within a quarter of the stage’s width of its middle, so the drag that begins on one throws. Known on this branch too.
- **The chunks of the chart’s work** read 4.6 ms (the endless check) and 5.05 ms (the far probe, the table full) at a load of 11 to 15, and 5.8 ms at `0da10b1bd` in the same hour; 2.65 and 2.6 ms at a load of 3 to 5. The machine’s, as this README has found before (3.2 to 4.05 ms); the merge’s one change to the chart’s path (`chartQuery` stopping at `CHARTED.widest`) only asks for less.
- **The planet leg of `travel`** was left behind once at the high load and carried its 30 s on the merge’s second run and at `0da10b1bd`: lane 3’s step, flaky under load, as lane 4b’s hand-off says.
- **“Where you are” with the table full (this lane’s, on this branch alone too).** At the universe level with 2,000 places known, by Ledex 14,300 ship-lengths off, the side panel says “408,200 ship-lengths from The Maw” (the endless check’s `map-universe-full.jpg`, on the merge and at `0da10b1bd` alike), and at the furthest “266,000 ship-lengths from Ixthini” (`3-search-furthest.jpg`). `NavMap.jsx`’s `here` takes the nearest of the hand-made places and the scene’s rows, at most 120, the places you know in range first, so a place at hand that isn’t among them isn’t seen. `main` alone has no table. Left for the owner or the next map lane: `here` wants the places at hand, not the chart’s rows.
- **Two regions of one name** at once (“The Jorusk Quiet” twice at the open view, “The Wyrenx Rime” and “The Fenne Quiet” twice at 35,870,505): `main`’s naming (`lib/space/regions`) and `chart/farRegions.js`, which the merge didn’t change.

`scene.js` is 6,564 lines on `main` (`5d86ba82b`, as at `b676d71f5`) and 6,273 at `0da10b1bd`: the lanes’ net change is −291, so the merge may have 6,273, and has 6,273. Nothing here touches it.

The repo’s checks with this section, 09:14 to 09:29: `npm run lint` clean; `node scripts/health.mjs --check --skip build` within budget, the flight island ok (200 files, 51 marked rows, 72 references); `npm run build -- --outDir /dev/shm/main-merge2-dist --emptyOutDir` exit 0, built in 50.9 s (the folder deleted, `public/github.json` put back from git); `npm test` 2,068 files and 22,528 tests, 22,519 passed and 8 skipped, in 643 s, with one test timed out at 5 s under the load, `scripts/conflict-markers.test.mjs`’s whole-repository scan, whose 2 tests pass alone in 1.1 s (as `main`’s `a1c3f3967` found). No background process is left running, and the scratch worktrees are removed.

### The shots

| shot | what it shows |
| --- | --- |
| `after-main-2/1-furthest.jpg` | the chart at 48,000,000, a square 125 sectors: `main`’s far regions named across the stage, the Falcon in the middle over the core’s knot, no generated name |
| `after-main-2/2-neighbourhood.jpg` | by Ledex at the neighbourhood, a square 1/100 sector: the generated systems round the ship named (Raebacir, Ledex, Vaemalo, Taeda ◆⌂, Iamnun, Thaenaenmir), the Home system’s name at the stage’s left, the Falcon as itself |
| `after-main-2/3-search-furthest.jpg` | Ledex found by name at the furthest, picked, its mark lit and its card in the panel (and “266,000 ship-lengths from Ixthini”, above) |
| `after-main-2/4-phone-walk.jpg` | on a touch phone, Walt out on Clecaecal: the stick, “Get back in the RV” a button, the way back to the RV |
| `after-main-2/5-phone-orbit.jpg` | back in Clecaecal’s orbit: `main`’s thumbs (Fire, Boost, the nose’s rocker, no view or portal gun), the jump button, and “E: Survey · Clecaecal” with nothing to tap |

## The second merge’s review

Eight findings on the merge at `9a00ba435` (the commit after it says how). Each was checked first and still stood, and each is fixed, test first where it is behaviour. Seen on 1 December 2026, at `mid`, with `CHROMIUM` and `CHROME` set and lane 4c’s job on the machine beside it (a load of 6 to 11), against a dev server on 5196, killed after.

- **A search with the side panel put away (important).** `main`’s `wide` hid the side panel till a place was picked, and this lane’s search speaks only there: its list, its count, “still finding” and “Nothing by that name”. A place you know off the chart’s ask lights nothing on the chart. Now a search, a kind chosen or the list shown brings the panel back, as a pick does (`navList.js`’s `panelBack`, its test seen failing first). The same rule mends `main`’s own phone case: the chart given the whole dialog, then List, left the map’s body empty. A scratch probe (not committed), at home at `mid`, 10:28 to 10:33 with `NavMap.jsx` as it was and 10:38 to 10:42 with the change: on a desktop the panel put away and “Marvel” typed, the panel stayed away for 15 s before (0 px) and came back after (743 px, the list 43 px); on a phone at 360 × 640 the chart given the whole dialog and List tapped, the list stayed hidden for 15 s before and showed after (276 px). No page errors on either side.
- **What keeps clear of what.** The boxes the plane’s writing goes round are `chart/clear.js`’s `clearOf`, a tagged planet’s as wide as its glyphs (seen failing with the bare name, which no test had caught). The names keep off the ship by its own box, its ring’s 30 px or its hull’s where that is longer (`HULL_REACH`, 27, times its size: 46 px at the system level), where `place.js` kept them 14 px off it (seen failing: a planet 20 px right of the Falcon named inside its ring). A far region’s name is measured as the mono capitals it is drawn in (seen failing: one laid out past a cover that its capitals meet).
- **The pins.** The 120-places test builds its views from the open view `NavMap.jsx` uses (`marks.js`’s `navOpen`, 961,893 round home) and from four presses in, places known and not: every core name keeps its side. The endless check’s `map` step asks that a press past `CHARTED.widest` asks nothing new, then times its presses under it, where each is a new ask with the table full. The phone panel’s floor is what it must hold, the ship’s status, not 90 px.

| command | result |
| --- | --- |
| `BASE=http://localhost:5196 QUALITY=mid OUT=/dev/shm/… node scripts/navmap-check.mjs endless`, 09:57 to 10:22 | 42 of 42 ok, no page errors, exit 0 |
| `node scripts/universe-endless-check.mjs --quality mid --url http://localhost:5196 --only map`, 10:23 to 10:27 | exit 0, no failure |

- **The endless mode.** As before, with the new steps. At home `+` takes 4 presses to the neighbourhood, and with 69 generated places let in the core’s 5 names keep their sides. By Ledex, 3 planets and 5 of the traffic are on the chart at the system level, and no two names meet. From Loui, nine sectors out, the chart’s last tool puts the side panel away; “Naerphae” typed brings it back in 2.2 s (a frame or two here), and Naerphae is found in 2.7 s, the panel there throughout and saying it is still looking till then. On both phones the ship’s status is 57 px, wholly in the panel (205 px at 390 × 844, 95 at 360 × 640). The chart given the whole dialog, then List tapped, shows the list.
- **The `map` step.** 4 presses of `+` to the neighbourhood and one more: 22 systems of 63 generated marks, `E:1,0:0` among them. The neighbourhood’s answer is a median of 2.1 ms (20 answers). With the table full (1,977 at hand and 20 of `E:5,-3`), nothing is pending 1.3 s on. One press of `+` past `CHARTED.widest`, to 4,994,601: nothing pending and nothing in flight, before and after. 2 presses of `+` to 2,219,823, where the universe level’s answer with the table full is a median of 0.7 ms (29 answers over 6 presses, each a new ask) and the chunks of its work 2.65 ms; all against 4.

## The second merge’s review, round two

Seven findings on the fixes at `ece587075` (the commit after it says how). Each was checked first and still stood, and each is fixed, test first where it is behaviour. Seen on 1 December 2026, at `mid`, with `CHROMIUM` and `CHROME` set and lane 4c’s job on the machine beside it (a load of 3 to 13), against a dev server on 5196, killed after.

- **What the scene has found is drawn (important).** The merge capped the chart’s ask at `CHARTED.widest` to stop the pool’s fetches, but the same range filtered what the scene already held: pulled out to 48,000,000, a place you know found 10,000,000 off by a search was listed and not drawn. `chartQuery` now hands the scene the view’s own `range`, what is drawn, and a `pool`, what the worker pool may be asked for (the view’s own under the widest, the ask made there past it). Seen failing first: that place missing from the rows at the camera’s reach (`sceneChart.test.js`), and the ask’s range short of the view at 12,000,000 and 48,000,000 (`generated.test.js`). With the pool ignored, the widest test fails again (`E:41,0` pending at 48,000,000).
- **A drag asks by the view’s own grid.** Past the widest the key’s focus was on the widest’s grid, so a drag at 48,000,000 asked about every 9 px. In Node, a 400 px drag a little off the axis (600 px a range, as at 1,440 × 900) asked 5, 15 and 54 times at 3,000,000, 12,000,000 and 48,000,000; it asks 5 at each now, the pool’s focus still on the widest’s grid. Seen failing first: 11 asks at 11,860,000 where the widest makes 4.
- **The cap seen in the browser.** Every place the `map` step knew was within four sectors of Ledex, so its press past the widest passed with the cap or without it. Its step 7 (`pastAsk`, after the timing) knows a place 40 sectors out (`OUT`, `E:41,0:0`) behind three the rim takes first (`RIM`, 33 and 34 sectors), turns the wheel out to about 7,500,000, settles, presses past the widest, and fails if `OUT`’s sector is ever pending or in flight or `OUT` is drawn. A watch on the page samples the chart every 50 ms from before the table takes them: the first run read what was pending only once the wheel’s zoom had landed, and by then the rim’s three were fetched and nothing was pending, so a read then proves nothing. A scratch probe in Node (the real `createSceneChart` and `chartQuery`, the step’s table, the pool busy so the plan is whole): with the cap `E:41,0` is never pending at 7,400,000 or 4,950,000 and the rim’s three are; with `CHARTED.widest` at `Infinity` it is pending at both.
- **The side panel’s rule is a hook with a test** (`chart/useWide.js`), so a lost effect fails `npm test` (seen: the effect deleted, two of its three tests fail), not only the browser check.
- **The words.** `NavChart.test.jsx`’s region test says what it checks (“hides no generated place under a region’s name”), the way back’s and the pinned place’s comments say 3,000,000, and the way back is pinned drawn where it is at the camera’s reach. Lane 6b’s hand-off notes, the star chart’s decision and `HANDOFF-universe.md` say what the chart draws and fetches past the widest.

| command | result |
| --- | --- |
| `node scripts/universe-endless-check.mjs --quality mid --url http://localhost:5196 --only map`, 11:45 to 11:53 (step 7 without its watch) | exit 0, no failure |
| the same, 11:55 to 12:02 | exit 0, no failure |
| the same on a scratch worktree with the cap taken out of `chartQuery` (its own server), 12:02 to 12:12 | exit 1: step 7 (“the watch saw E:1,-33 E:1,34 E:33,0 E:41,0 asked for”), the chunks (4.85 ms, a load of 13; steps 1 to 6 are the same work on both trees) and 403s for files outside the scratch’s root (its `node_modules` a link) |
| `BASE=http://localhost:5196 QUALITY=mid OUT=/dev/shm/… node scripts/navmap-check.mjs endless`, 12:13 to 12:44 | 42 of 42 ok, no page errors, exit 0 |

- **The `map` step**, the second run: 4 presses of `+` to the neighbourhood and one more, 16 systems of 35 generated marks, `E:1,0:0` among them; the neighbourhood’s answer a median of 2.6 ms (21 answers); the table full (1,977 at hand and 20 of `E:5,-3`), nothing pending 2.4 s on; one press past the widest, to 4,994,601, nothing pending or in flight before and after; 2 presses to 2,219,823, the universe level’s answer 0.65 ms (20 answers) and the chunks 3.2 ms (4 in the first run), all against 4. Step 7: 4 places known, the wheel out to 7,549,092, settled, one press to 5,032,728; the watch saw `E:1,-33 E:1,34 E:33,0` asked for, and `E:41,0:0` was never asked for nor drawn.
- **The endless mode**, with the panel’s rule a hook and the chart drawing what it has found: at home 68 generated places let in and the core’s 5 names on their sides; by Ledex 3 planets and 5 of the traffic at the system level and no two names meet; from Loui, nine sectors out, the panel put away and “Naerphae” typed brings it back in 3.7 s, Naerphae found in 4.5 s; on both phones the ship’s status 57 px, wholly in the panel, and List tapped with the chart given the whole dialog shows the list.

## The second merge’s review, round three

Four minor findings on the fixes at `aa463a82f` (the commit after it says how). Each was checked first and still stood. One is a test; three are the hand-off’s words, one of them measured again.

- **The pick is weighed first, pinned.** `NavChart.jsx`’s `quietOf` weighs the pick and the place lit from the list (`first`) before everything else, the core’s names included, but no test held it: with `first` dropped from `after`, `NavChart.test.jsx` passed whole. Its new test puts a generated system 25 px from a hand-made world, picks it, then hovers it, and asks that the pick keep its name and the world’s give way. It passes with the code as it is; with `first` dropped from `after` it fails (“pick: expected … to contain 'data-quiet'”: the world keeps its name beside the pick’s), and with the hover left out of `first` it fails on the hover.
- **A thing’s E on a touch screen** (“The phone”, above) is in lane 4b’s notes’ “Left” and in `HANDOFF-universe.md`’s “Events”: `things/index.js`’s `press` is reached only from the scene’s keydown, and `main`’s ground pill with the prompt’s words is the pattern.
- **“Where you are”, pulled out** (“Red, and whose”, above) is in this lane’s notes’ “Left”. Taking `here` from the rows only at the system and neighbourhood levels was not done: out of the Curve the map opens at the universe level, where `here` would then have only the hand-made places till the chart closed in. `here` wants the places at hand.
- **The render, at the view the map opens on.** The hand-off’s figure was Task 9’s, at the open view before `main`’s 2.2× opening; `navOpen` opens at 961,893 round home now, past `FAR.from` (900,000), so the far regions are drawn on the first look too, on both sides of the sum. Timed again, as Task 9 did, with a scratch test copied into `chart/`, run and deleted: 20 calls to warm up, then 100 of each interleaved, medians in ms, three runs one after another on 1 December 2026 at a load of 0.5 to 1.7. Two sets of marks: Task 9’s 194 round home (`HAND_MARKS`, the 120 of the crowded test, 20 live marks) in `NavChart.test.jsx`’s frame (1,220 × 880, the panels’ 110 and 340), the 120 known at the open views and not at the neighbourhood (four presses of + from `navOpen`); and by Ledex (`E:1,0:0`, the ship 3,000 off it) in a frame of 1,440 × 900 with the same panels, 120 places you know one a sector on the 11 × 11 sectors round Ledex’s, home’s own left out. The production build is React’s (`NODE_ENV=production` under vitest, checked by a dev-only warning that didn’t come).

| marks | view | on the chart (under) | the render, all | `HAND_MARKS` alone | what this lane adds | production build adds |
| --- | --- | --- | --: | --: | --: | --: |
| round home | `openView`, 437,224 (the open view before `3e884d67e`) | 120 (118) | 2.07, 2.41, 2.64 | 0.84, 0.97, 1.04 | 1.23, 1.44, 1.61 | 0.77, 0.84, 0.74 |
| | `navOpen`, 961,893 | 120 (120) | 4.94, 4.55, 4.71 | 2.55, 2.52, 2.55 | 2.39, 2.03, 2.16 | 0.81, 0.83, 0.77 |
| | the neighbourhood, 190,004 | 64 (51) | 3.14, 2.05, 2.23 | 0.82, 0.54, 0.60 | 2.32, 1.50, 1.63 | 0.98, 1.04, 1.08 |
| by Ledex | `navOpen`, 961,893 | 84 (17) | 7.18, 6.71, 6.78 | 2.64, 2.49, 2.34 | 4.54, 4.21, 4.44 | 3.23, 3.35, 3.19 |
| | 900,000 | 92 (17) | | | 4.55, 4.31, 4.29 | 3.22, 3.04, 3.25 |
| | 3,000,000 | 82 (49) | | | 1.97, 2.25, 2.50 | 0.94, 2.02, 1.37 |
| | 48,000,000 | 120 (120) | | | 1.31, 1.20, 0.93 | 0.34, 0.55, 0.60 |

  Round home the lane adds less than the plan’s 4 at `navOpen`, where all 120 are under the core’s knot. By Ledex, where most stand apart, it adds 4.2 to 4.5 ms at the view the map opens on (3.2 to 3.4 in the production build), over the plan’s 4; out at 3,000,000 they draw closer, 49 of the 82 drawn under the core and the rest off in crowds, and at 48,000,000 they are all under. The review’s own probe (at a load of about 5, its 120 systems laid out its own way) read more: 11.1 against 4.1 at 900,000 on the merge, and 11.7 against 1.4 at `0da10b1bd`, so by its numbers the cost was there before the merge and is not its doing. Keeping fewer rows (`CHARTED.max`) is still the lever, the owner’s call (the hand-off’s “Left”).

The repo’s checks with this section, 13:29 to 13:42: vitest over `src/components/universe/chart`, 22 files and 241 tests passed; `npx eslint` on the test and `npm run lint` clean; `node scripts/health.mjs --check --skip build` within budget, the flight island ok (200 files, 51 marked rows, 72 references); `npm run build -- --outDir /dev/shm/main-merge2-dist --emptyOutDir` exit 0 in 41 s (the folder deleted, `public/github.json` put back from git); `npm test` 2,070 files, 22,543 passed and 8 skipped, exit 0, in 413 s. `scene.js` is untouched: 6,273 lines, `main`’s 6,564 at `5d86ba82b` plus the lanes’ −291. No background process is left running.
