# Gathering cargo with the ship: the evidence

`claude/cargo-collect`, 2026-12-05 (draft #1637). Taken by `scripts/cargo-check.mjs` in headless software GL (SwiftShader) at the low tier, 1280 × 800, the RV out past the Core (61,000 east), parked 14 units off a rock 11.7 across in the Deselu Belt (`E:1,0:w20073`). Software GL draws a frame or three a second, so its frame times compare with each other, not with a real chip. The before is `main` at `1202ca53` (`--before`); the after is the branch with `main` merged in.

## The numbers

| | `main` | the branch |
| --- | --- | --- |
| parked by the rock, nothing loose: draw calls | 32 | 32 and 33 (two runs: what's in view moves a little with the pose's time) |
| parked by the rock, nothing loose: median frame | 316.7 ms | 316.7 to 333.4 ms over three runs |
| one piece loose: draw calls | — | 35, of which the cargo's own 2 (its mesh, its glint) |
| one piece loose: median frame | — | 316.7 ms |
| E pressed by the rock | +1 titanium, straight into the hold | 1 titanium breaks loose at the rock's face; the hold takes it when the tractor draws it in |

With nothing loose the cargo draws nothing and steps nothing (every mesh hidden at a count of 0; `cargo/index.js` returns early). At most it draws six: a mesh for ore, ice and rares, two for a canister (its drum and its lit band), the glints and the tractor's beams. The rocks round the ship are looked at only while bolts fly, twice a second. `numbers-before.json` and `numbers.json` are the runs' own (`after` there is the frame at the mined-out moon, a different view).

## The economy

Each press gives what `market/yields.js` gave before, under the same caps: a field's five presses a visit and its two hours' rest (`store.js`'s `EMPTY_FOR`), a wreck stripped once; a full hold works nothing; a piece not gathered is lost after 150 s. The lattice's lone rocks are mined as fields under the same rules, a mined-out moon's workings salvaged once as a derelict. The one new income is a kill's drop (`cargo/work.js`'s `DROP`: a quarter of kills a unit of scrap, one in twenty a component, 5.5 ¢ a kill at base), counted in `ships/pacing.js` at seven tenths:

| `ships/pacing.js` | before | after |
| --- | --- | --- |
| combat a minute, Mk I to Mk V | 38.3, 65.5, 80.7, 116.7, 168.6 | 40.9, 69.1, 85.2, 122.0, 174.7 |
| the first Mk II | 10.61 min | 10.45 min |
| every system at Mk III | 127.8 min | 126.5 min |
| the first Mk V | 270.5 min | 268.0 min |

Every pacing, prices, harvest, yields and economy test holds as strict as it was.

## What the check saw (the after run)

```
ok   parked by a rock of E:1,0:w20073 (11.7 across): 333.3 ms a frame, 33 draws with nothing loose
ok   E's prompt there: mine · Deselu Belt
ok   E broke 1 loose at the rock's face, and nothing went straight into the hold
ok   with 1 loose: 316.7 ms a frame, 35 draws (cargo's own: 2)
ok   the tractor drew it in: hold 0 → 1, the gauge “HOLD 1/16 +1 titanium”
ok   three hits on the rock broke 1 loose: “Ore: 1 iron ore.”
ok   a ship shot down shed 1
ok   a lone rock (31 across): “mine · Dealiaselo”, 1 broke loose
ok   full: the gauge “HOLD 16/16 Hold full: the rest will drift”
ok   a mined-out moon (E:1,0:256:4:4): “salvage · Dinaethi V’s workings”, 4 broke loose
ok   on a touch screen, a tap on the prompt mined: 1 loose
all ok
```

The touch screen is a tablet's, 1024 × 768: a phone is sent to the classic site and never flies the map.

## The pictures

- `before/park.jpg`, `before/mine.jpg`: `main` by the rock, and E's press, a line on the HUD and the hold one fuller.
- `after/park.jpg`: the same park on the branch, the hold's gauge bottom left.
- `after/mine.jpg`: E's press: the ore breaks loose at the rock's face in a puff, and the HUD says how to gather it.
- `after/gathered.jpg`: the piece drawn in, the gauge at 1/16, “+1 titanium”.
- `after/shot.jpg`: a canister a ship shot down shed, drawn in on the tractor's beam.
- `after/lone-rock.jpg`: a lone rock of the lattice, 31 across, mined.
- `after/full.jpg`: the hold full, the gauge's bar red, “Hold full: the rest will drift”.
- `after/workings.jpg`: a mined-out moon's workings salvaged from inside the band round it.
- `after/touch.jpg`: a tablet: the prompt tapped, the ore breaking loose, the gauge over the shields' block.

Not seen yet: any of it on a real chip (the glints' size and the beams' colour under the bloom), and a pad (the map reads none).

## Round two (draft #1650): rocks that read as stone, a pad's X, the moon's band

Taken the same way (`scripts/cargo-check.mjs`, software GL, 1280 × 800), at the low tier and at mid (`--quality`), the before on `main` at `83b9c6bb` (round one merged), the after on the branch with lane F1's pad merged in. Pictures in `round-2/before/` and `round-2/after/`, each named by its tier; the runs' numbers beside them (`*-numbers.json`).

### The rocks

A field's rocks, a lone rock of the lattice and an ice shard are `lib/three/rock.js`'s `stone()`: `rock()`'s lumps with finer ones, the grain a colour on its corners (no shader cost, so the low tier shows it). From the mid tier up a field's rock and a lone rock shade round and the rock shader's pits, cracks and grit are the detail; the low tier keeps the facets, four times as many. Where ore broke off, its fresh rubble lies pale on the face (`*-chipped.jpg`).

| | low before | low after | mid before | mid after |
| --- | --- | --- | --- | --- |
| parked by the rock, nothing loose: draws | 33 | 33 | 21 | 22 |
| parked by the rock, nothing loose: triangles | 59,750 | 71,228 | 63,615 | 86,613 |
| parked by the rock, nothing loose: median frame | 333.3 ms | 350 ms | 116.6 ms | 116.6 ms |
| close to the face where it broke: draws | 37 | 38 | 25 | 27 |
| close to the face where it broke: triangles | 82,080 | 94,574 | 85,945 | 109,903 |

The draws a pose takes move by one or two from run to run (what's in view at that moment); the rubble is one instanced draw while any is in view. The triangles a field costs, drawn whole, by the tier's rocks (`universe/budget.js`'s `thingKinds.rocks`): a rock was 80 faces and is 320, so low (48) 3,840 → 15,360, mid (96) 7,680 → 30,720, high (160) 12,800 → 51,200, ultra (240) 19,200 → 76,800; an ice field's shards the same. A lone rock or ice shard was 80 and is 1,280, a few in view at once. The same draws as before: each kind is still one InstancedMesh.

### A pad

Lane F1's #1644 gave the map a pad (A boosts, RT fires). X now does what E does, on the press (`cargo/padAct.js`), and the prompt says X while the pad is in use, E again after a key. The check plugs in a standard pad (`navigator.getGamepads`) and mines a lone rock with X: `*-pad-lone-rock.jpg`, the prompt reading “X Mine · Dealiaselo”. In that pose the lone rock sits in a brown nebula's haze, so the picture shows the prompt and the tractor, not the rock's face; the field's `*-chipped.jpg` is the rock's.

### The mined-out moon

Inside the band round a mined-out moon (`things/index.js`'s `band()`), its dust drifts round the ship (one draw, there alone), its box the moon's radius and a fifth (this moon is 8.9 across its radius, so a box of 56 put almost none of it between the eye and the moon). The workings' pieces now break loose ten units off, toward the moon, and come in on the tractor's beams (`*-workings.jpg`); the picture is taken from the moon's sunlit side, inside the band (`*-band.jpg`). The moon is drawn dark on purpose (a mined-out moon is stripped, `lib/space/planetLook.js`).

```
low:  ok parked … 350 ms a frame, 33 draws, 71228 triangles; ok a pad's X mined the lone rock, and the prompt says X while the pad's in use; all ok
mid:  ok parked … 116.6 ms a frame, 22 draws, 86613 triangles; ok a pad's X mined the lone rock, and the prompt says X while the pad's in use; all ok
```

Not seen yet: any of it on a real chip, and an ice shard close up (no pose in the check flies to one).

## Round three: stone where a pilot parks

The ask: in round two's `mid-park.jpg` and `mid-chipped.jpg` the rock read as a smooth, putty-coloured lump at parking distance, back-lit. Pictures in `round-3/`, the before on `main` at `3024d06e` (round two merged), the after on the branch, each at the low tier and at mid, 14 and 28 units off the same rock's skin (`before-mid-28.jpg` beside `after-mid-28.jpg` is the one to look at), taken by a probe that parks as `scripts/cargo-check.mjs`'s `parkByRock` does; and the whole check's run on the after at mid (all ok; `after-mid-chipped.jpg`, `after-mid-numbers.json`).

**Why it was putty.** The rock shader's pits, cracks and grit (`lib/three/rock.js`'s `rockHook`) are all multiplied by `ROCK_RELIEF`, and the map's pace sets that to 0 at its step 3 (`qualityStep.js`), which software GL always reaches. So no mid picture before this one showed them; on a quick chip they'd have been there, but faint at this distance.

**What changed, in the material alone.** `rockMaterial({ stone: true })` (`ROCK_STONE`), for `stone.js`'s rocks (a field's and the lattice's lone rocks): layers along a tilted axis, each its own tone; the ledges between them, a dark line with a lit lip over it, some worn nearly away; rifts across them; the hollows darker; the grain stronger. All sized to read ten to thirty units off, and none of it hung on `ROCK_RELIEF`: the pace flattens the bump's light, not the stone. The low tier keeps no shader; its grain on the corners (`stone.js`) has more contrast, and that is all it gets: a modest gain, faceted rock with more tone in it.

**What it costs.** No new triangles and no new draws: the same mesh, its material a few more noise samples a pixel. The check's park (mid, nothing loose): 21 draws and 86,585 triangles, against round two's 22 and 86,613 (the draws move by one from run to run). The probe's own counts move more from run to run with what else is in view (low 35 → 42 draws, mid 29 → 24), so the check's are the ones to read.

Not seen yet: on a real chip, where the relief is on as well, so the pits' bump adds to the layers.

### Every rock's pits, whatever the pace (a small PR after round three)

The belt's, the rim's, the streams' and the meteors' rocks (`rock.js`'s `rockHook` on every one) had their pits' colour flattened by `ROCK_RELIEF` at the pace's step 3, as the mined stone's was: now only the light on them, the bump, follows it, in `rock.js` and in its node twin `rockNodes.js` alike. The cracks and grit still go at step 3, and their two noise samples a pixel with them: step 3 is a struggling device's, no time to spend more (they barely read at this distance; the gain is the pits' mottling). The same home-belt rock at mid, parked by it the same way on `main` (`fe42212d`) and after (`round-3/belt-before-mid.jpg`, `belt-after-mid.jpg`; the belt turns, so the after is the same park a few seconds on, other rocks round it): plain facets before, the pits' mottling after. 27 draws and about 428,600 triangles in both: nothing new drawn, and at step 3 two noise samples a pixel fewer than the first cut of this change, which kept the cracks and grit.

### A count and its good's name, and each layer its own thickness (the follow-up)

A good is named for its count where it breaks loose or comes aboard: “1 component”, not “1 components” (`market/goods.js`'s `goodName`, lane C2's, in `cargo/work.js`, `cargo/index.js`'s gauge and `market/harvest.js`). And the stone's layers each have their own thickness: the axis they're laid along warped by a slow noise along itself, its slope under the layers' own so they only climb, so the ledges no longer read as a map's even contours (the coordinator's note on #1663). `round-3/layers-after-mid-28.jpg` beside round three's `after-mid-28.jpg`: the same park at mid, the field turned a little between them.

## Round four: the sounds of gathering, and jettison in flight

Taken by `scripts/cargo-check.mjs` at the low tier (all ok: `round-4/check.txt`, `round-4/numbers.json`).

After merging `main` (lane F1’s #1676, #1686’s belt and stone), the pad’s View is read with F1’s presses in `fly()`, and the check presses it too: “a pad’s View jettisoned once” (all ok again: `round-4/check-merged.txt`). Parked, the low tier now draws 45,970 triangles in 34 draws, where it drew 71,228 in 32: #1686’s belt, not the cargo.

**The sounds** (`cargo/sound.js`, `cargo/cues.js`). Ore or salvage breaking loose (a crunch), the beam taking a piece (a soft rising note), a piece aboard (a clink), the hold refusing one (two low notes) and a jettison (a puff). They are made as they're needed, with no recordings, through the site's master volume. Each cue keeps its own gap, so twenty pieces aboard in a moment tick a few times, not twenty. With the sound off none is made at all. The check reads the gate's counts:
- one press gathered gave `{"loose":1,"tractor":1,"aboard":1}`;
- with the site's sound off (`tp-sound`), a break played nothing.

The check hears none of it (headless, muted); its counts are what's played.

**Jettison** (`cargo/jettison.js`).
- **What goes:** the cheapest lot that no delivery contract is waiting on.
- **How:** K, the hold gauge's chip, or a pad's View (Back, button 8, lane F1's assignment).
- **Where it goes:** out behind the ship as loose pieces. It comes out through the hold's own `remove()`, so each lot keeps where it came from and is worth what it was when flown back through. The tractor leaves the pieces alone until the ship has been out of their reach once (`drift.js`'s `cast`).
- **What the check saw:** with a full hold of 16, K dumped 15 scrap ("Jettisoned 15 scrap: it drifts behind you…") and the 15 weren't taken straight back. Flown 40 units off and back through them, all 15 came aboard again.
- **On a tablet:** the gauge's chip, 71 × 44, dumped a lot by a tap.

A phone is sent to the classic site, so a tablet's is the touch picture.

Pictures:
- `round-4/gauge-desktop.jpg`: the gauge full, its chip with K.
- `round-4/gauge-tablet.jpg`: the tablet's chip, 44 tall, with no key.
- `round-4/jettison.jpg`: after K, the ship turned round: the 15 jettisoned canisters drifting off behind it, the hold down to 1/16.
- `round-4/full.jpg` and `touch-gauge.jpg`: the whole frames.

The economy tests are untouched: what's dumped is the player's own, and lost after 150 s if not flown back through.

## Every rock the tier draws, hit-tested (a small PR after round four)

A field's rocks for a shot and for E's nearest rock were the low tier's first 48 (`cargo/rocks.js`'s `ROCKS.shown`), so on mid (96 drawn), high (160) and ultra (240) a shot at one of the others passed through it. Now both take the tier's own count, `universe/budget.js`'s `thingKinds.rocks`, the count `things/drawers.js` draws (`cargo/index.js`'s and `things/index.js`'s `shown`). The cargo check at mid shoots a rock past the 48 (number 51 of the field's): hit three times, it broke a piece loose (`rock-count/check-mid.txt`, all ok, taken again on `main` after #1720’s close belt rocks). The rocks are looked at only while the guns fire, as before, so a field of 96 costs the hit test twice the spheres it did, only then.

## Ore grades by field (after the rock count)

An asteroid field now has an ore grade, seeded by its id (`market/yields.js`’s `gradeOf`): four in ten lean, four in ten common, two in ten rich. Only the field’s titanium share moves: 0.15 lean, 0.30 common, 0.60 rich, so over every field it is 0.4 × 0.15 + 0.4 × 0.30 + 0.2 × 0.60 = 0.30, as before grades. Each press still gives 1–2 units, five presses a visit, two hours’ rest, and the same rare chances. An ice field has no grade: its finer ore, comet water, is the ice area’s alone, so a grade elsewhere would change nothing.

What a press is worth, from the goods’ base prices (iron 12, titanium 24) and 1.5 units a press: 20.7 on a lean field, 23.4 on a common one, 28.8 on a rich one (−11.5% and +23.1%). The mean over every field is 23.4, as before, so `ships/pacing.js` and its tests are unchanged. `yields.test.js` holds it (over 10,000 field ids): the grades come out 40/40/20 within 1%, the titanium share 0.30 within 0.01, the units a press 1.5 within 0.01, and a field’s grade is the same every time.

The grade is said where you choose where to fly. The scan’s readout names the nearest rich and lean fields in reach, nothing for a common one (`scan.js`’s `ore`, `SurveyRadar.jsx`’s `survey-ore` line). E’s prompt names it at the rock (`things/index.js`’s `near().grade`, `words.js`’s `THINGS.graded`).

Taken by `scripts/cargo-check.mjs` at the low tier, its new `grades` step (alone with `--only grade`), all ok: `ore-grades/check.txt`, `ore-grades/numbers.json`.

- `ore-grades/scan.jpg`: the readout, “Caala Belt · lean, Aleba Belt · rich”.
- `ore-grades/prompt-rich.jpg`: parked at Aleba Belt, “E: Mine · Aleba Belt · rich”. Five presses broke loose 4 iron and 6 titanium (192 at base prices).
- `ore-grades/prompt-lean.jpg`: parked at Caala Belt, “E: Mine · Caala Belt · lean”. Five presses broke loose 5 iron (60).

Five presses are a small sample. The tests above hold the shares; the two hauls only show each grade at work in the browser.

## Led to a rich field (after the ore grades)

The scan names a rich field. Now a rich field also leads you there:

- **A course.** In the readout, each rich field gets a course of its own (“Set course · Aleba Belt · rich”), on the same trip as the next system’s. `travel` takes the field’s id; a lean field gets none. On a coarse pointer the course is 44 px tall, like the system’s.
- **A tag.** Once the field has been scanned, its tag in flight says “· rich” after its name (`cargo/oreLabel.js`). The label is made once a field and made again only on a scan, so the frame’s tags reuse the same string. An unscanned rich field, a lean or common one, an ice field and every other place read exactly as before.
- **No aim line.** J’s aim takes stars and hand-made places, never a field, so the tag by the nose is what names a field from afar.

Nothing is priced: `yields.js`, the grades and the pacing are untouched.

Taken by `scripts/cargo-check.mjs` at the low tier, its `grades` step (alone with `--only grade`), all ok: `lead/check.txt`, `lead/numbers.json`.

- `lead/scan-grades.jpg`: the readout, “Caala Belt · lean, Aleba Belt · rich”, with the rich field’s course.
- `lead/lead-arrived.jpg`: the course pressed, the trip took the ship there by a jump, 7,836 units in 7.2 s. The jump comes out at the field’s middle, by its rig (“Aleba Rig 0”), with a rock filling the view. Where a trip parks is `places/park.js`’s, not this change’s; the next change parks a field at its edge (“Parked at a field’s edge”, below).
- `lead/tag-rich.jpg`: from 3,586 off, nose on it, the tag “Aleba Belt · rich 14k”. The lean field’s tag from 2,426 off was “Caala Belt”, as before.
- `lead/lead-tablet-1024x768.jpg` and `lead/lead-tablet-744x1133.jpg`: on a tablet either way up, the course is 202×44, and the readout opens beside the radar instead of above it, clear of the hold gauge (with goods in it) and the shield chip (`surveyRadar.css`, on a coarse pointer). The check says so for both sizes. Before this, on a tablet the readout stood over the gauge. “Set course” stays on one line, and the field’s name wraps beside it.

## Parked at a field’s edge (after the lead)

A trip to a field stopped at its middle, among its rocks. That’s where the autopilot parks any thing or wonder (reach + `PARK_GAP.deep`), and a field has no reach of its own to speak of. So the rich field’s course came out with a rock filling the view (`lead/lead-arrived.jpg`).

Now `places/park.js` parks an asteroid or ice field outside its rocks:

- **Where:** `FIELD_EDGE` (1.1) × its size + `PARK_GAP.deep` (16) from its middle. `things/layout.js`’s `fieldRocks` lays every rock within its size of the middle, each at most a twentieth of it across.
- **How:** level with its middle and facing in, on the best way in as before, the side the ship comes from first.
- **Both trips:** the autopilot’s stop and a jump’s are this same park (`trips.js`’s `outOfJump` comes out at it), so the jump itself is untouched.

`park.test.js` holds it:

- Over 500 seeded fields of every size, each tried 8 ways round, against all 240 rocks a field can draw, no rock’s skin comes within `PARK_GAP.deep` of the park.
- At the real fields of a sector, the park is at the edge, level, facing in, on the ship’s side, and clear of every rock.
- The other parks’ tests are unchanged.

“Within a ship-length” (`scale.js`’s `LENGTH`, 0.26) would let the chase camera sit in a rock, so the test holds the park to `PARK_GAP.deep` instead.

Taken by `scripts/cargo-check.mjs` at the low tier, its `grades` step, all ok: `park/check.txt`, `park/numbers.json`.

- `park/arrived.jpg`: the readout’s course to Aleba Belt (size 598), a jump of 7,836 units in 7.0 s, comes out 673 off its middle. The nearest rock’s skin is 129.7 from the ship and 130.5 from the camera, the field is in view, and its tag reads “Aleba Belt · rich”. Before, it came out by the rig with a rock filling the view.

## Round five: the key you hold, J to a field, the ore left on the scan

**The prompt names the key you hold.** The prompt, and the line said once as a thing comes in reach (`words.js`’s `THINGS.prompt`, its new `cap`), name the key last used (`scene.js`’s `keyCap`): X after a pad, E after a key. On a touch screen they name none. There the prompt is itself the button (`universe.css` hides its cap on a coarse pointer, and its `data-key` stays E for the tap), and the line said once is a note no finger can press, so no “Tap” is written on it. A finger sets `state.touchSeen`. A real key clears it (`isTrusted`: the prompt’s own tap sends E’s keydown), and so does a pad.

- `round-5/prompt-keys.jpg`: the keys, “E: Mine · Aleba Belt · rich”.
- `round-5/prompt-pad.jpg`: a pad, the X cap before “Mine · Dealiaselo”.
- `round-5/prompt-touch.jpg`: a 1024×768 tablet. The line said in reach is “Mine · Deselu Belt”, and the prompt reads the same, a finger’s to press.

**J can aim at a field, switched off as it ships.** `places/scenePlaces.js`’s `fieldTargets` puts the fields round the ship among J’s aims, refreshed with the rows, not each frame. It weighs them exactly as `aim.js` weighs a system round the ship (no `seen`: as bright as it is near), so a field takes the aim only where the nose is truer on it than on a system as near. A hand-made place in the cone still always wins. An earlier try with the least weight (`seen: 0`) lost the aim to a system the nose was further from, which is why the weight is a system’s. The jump comes out at the field’s edge park (`outOfJump`, unchanged). J’s line names a scanned rich field through the same label as its tag.

It is behind `state.jumpToFields`, off, because of the pace (below): the owner decides.

- `round-5/j-off.jpg`: off, as it ships, 3,000 off Aleba Belt with the nose on it. J’s aim is a system.
- `round-5/j-aim.jpg`: on, the aim is the field, “Jump · Aleba Belt · rich”.
- `round-5/j-arrived.jpg`: the jump came out at the field’s edge in 3.5 s.

**Mining’s pace** (credits a minute, at base prices). `ships/pacing.js` has no mining, so this sum is the guard.

A field gives 5 presses × 1.5 units at 15.6 a unit (the grades’ mean: 23.4 a press), so 117 a field, 144 on a rich one. The hold, 16, takes about 2.1 fields, then a sale. The time a field takes:

- the edge park to a rock: 130 units at boost (12), 11 s;
- five presses 1.2 s apart and the gathering: 16 s;
- the sale’s jump there and back with docking, a third of 24 s: 11 s;
- the trip to the next field. The median gap from a field to its nearest is 16,979 units (four sectors, 212 fields): 1,415 s at boost, or a jump:
  - the scan’s course: 7.0 s (since #1739);
  - J: 3.5 s.

| a minute | Mk I | Mk II | Mk III |
| --- | --- | --- | --- |
| combat (`perMinute`) | 41 | 69 | 85 |
| explore | 67 | 158 | 240 |
| trade | 64 | 125 | 192 |
| mining, flown field to field | 5 | 5 | 5 |
| mining, the scan’s course to each field | 156 | 156 | 156 |
| mining, J to each field | 169 | 169 | 169 |
| mining, the course to rich fields only | 192 | 192 | 192 |

Mining doesn’t grow with the tier, and the others do. At Mk I it passes 3× combat (123) with a jump to each field, 3.8× by the course already shipped. J adds about 8% to that. At Mk II and Mk III it stays under 3× all three. The guard is passed by the jump to a field, which the course (and a field’s tag picked on the nav map) already gives, not by J. So J is built and left off, and the course’s pace is reported here for the owner.

**The scan lists fields with ore left.** `scan.js`’s `ore` is every asteroid and ice field in reach that isn’t mined out (`left(id)`: the market’s `isEmpty`), each with its grade (none for an ice field), the rich first and then the nearest, `ORE_SHOWN` (4) at most. The readout reads “Ore: Aleba Belt · rich, Caala Belt · lean”, and only rich fields get a course.

A whole sector’s sweep takes 0.39 ms, ore included, at the widest of 49 sectors round home (E:-1,-2: 382 rows, 143 fields, 7,936 lattice things), so it isn’t cached. Walking the lattice’s lone rocks would add 0.06 ms, but a sector’s fields fill the four places first, so the rocks are left out.

- `round-5/scan-desktop.jpg`, `round-5/scan-1024x768.jpg` and `round-5/scan-744x1133.jpg`: the readout on a desktop and on a tablet both ways up.

Taken by `scripts/cargo-check.mjs` at the low tier, all ok: `round-5/check.txt`, `round-5/numbers.json`.

That run’s jettison dumped 1 iron ore where round four’s dumped 15 scrap. The cheapest lot no contract wants is now the one iron, since lane C2’s family sale priced scrap above it, and the check’s rule (out, not taken straight back, gathered again) holds the same.

## Mining by the ship’s tier (plan A, the owner’s)

A field’s or an ice field’s press now breaks off `YIELD_TIER` × the 1–2 units it gave before tiers: 0.55, 0.95, 1.15, 1.35 and 1.55 at Mk I to Mk V (`market/yields.js`; [the decision](../../../decisions/2026-12-13-mining-paced-by-the-ships-tier.md)). The ship’s tier is the mean of its systems’ tiers (`cargo/work.js`’s `mkOf`), and the result is rounded by the press’s own roll, so the mean is exact. On the mean that is 0.825, 1.425, 1.725, 2.025 and 2.325 units a press, each pinned in `yields.test.js`. That test’s old rule, 1.5 units a press, is restated by tier, not loosened. At Mk I a press now and then breaks off nothing: the game says “Only dust broke off that time”, and the press still counts toward the field’s rest. Salvage, the rare finds, the grades and the caps are unchanged.

Mining is now in the pacing model: `ships/pacing.js`’s `mining`, `perMinute`’s `mine` and `mineRich`, kept out of `mean`, so the spec’s targets don’t move. The model is round five’s: a field’s ore at the goods’ base over the seconds a field takes (11 to a rock, 16 pressing and gathering, 7 for the course’s jump, a hold’s share of a 24 s sale). `pacing.test.js` holds `mine` and `mineRich` within 3× the least of combat, exploring and trade at every tier, for every ship, and checks that mining grows tier on tier. Nothing in E’s prompt or the scan’s readout quotes a yield or a rate; the hold’s lines name the units that actually broke loose, so they follow the tier.

**Before and after, a minute at the goods’ base, with the scan’s course to each field** (`perMinute`; the neutral ship’s hold 10 at Mk I, the RV’s 16, growing with the hold system):

| | Mk I | Mk II | Mk III | Mk IV | Mk V |
| --- | --- | --- | --- | --- | --- |
| combat | 41 | 69 | 85 | 122 | 175 |
| explore | 67 | 158 | 240 | 312 | 426 |
| trade (neutral / RV) | 64 / 93 | 125 / 172 | 192 / 242 | 227 / 231 | 201 / 205 |
| 3× the least, the bound | 123 | 207 | 255 | 366 | 524 |
| neutral, before, mixed / rich only | 135 / 166 | 155 / 191 | 169 / 208 | 180 / 222 | 187 / 230 |
| neutral, after, mixed / rich only | 88 / 108 | 149 / 184 | 189 / 233 | 233 / 286 | 275 / 338 |
| RV, before, mixed / rich only | 155 / 191 | 172 / 211 | 181 / 223 | 189 / 233 | 194 / 238 |
| RV, after, mixed / rich only | 96 / 118 | 164 / 202 | 205 / 252 | 248 / 305 | 290 / 357 |

Before, Mk I broke the bound on both ships. After, every tier is inside it, mixed and rich only, on every ship. The tightest is the RV’s rich-only line at Mk III, 252 against 255.

**With J to fields on** (`state.jumpToFields`, 3.5 s for the jump instead of the course’s 7), still off:

| | Mk I | Mk II | Mk III | Mk IV | Mk V |
| --- | --- | --- | --- | --- | --- |
| the bound | 123 | 207 | 255 | 366 | 524 |
| neutral, mixed / rich only | 96 / 118 | 162 / 199 | 206 / 254 | 254 / 313 | 302 / 371 |
| RV, mixed / rich only | 105 / 130 | 180 / 221 | 225 / 276 | 273 / 336 | 320 / 394 |

With J, the RV mining only rich fields passes the bound at Mk I to Mk III (130, 221 and 276 against 123, 207 and 255). So J stays off: the owner decides.

**In the browser** (`scripts/cargo-check.mjs`’s new `tiers` step, alone with `--only tiers`): the RV’s tier is granted in the wallet (`economy.grant`), fifteen presses on three fresh fields at each tier, and the units each broke loose counted.

- `tiers/mk1.jpg`: Mk I, `[0,1,0,1,1,1,0,0,1,0,2,1,1,1,1]`: 0.73 a press against the mean’s 0.825. Five broke off only dust, and the game said so.
- `tiers/mk3.jpg`: Mk III, `[3,2,2,2,3,1,1,1,1,1,2,2,2,2,2]`: 1.8 a press against the mean’s 1.725, never nothing.

The check’s other steps now fly the RV at Mk III, where every press breaks off a unit or more. At Mk I the press the touch screen’s tap step used broke off only dust.

The run’s log is `tiers/check.txt` and its numbers `tiers/numbers.json`. Two of its lines fail on `main` alone (reproduced on a clean worktree of 84db6ac9), not this change:

- the lean field’s tag from 2,144 off;
- J at a field with the switch on (the aim took a system).

Both are in the grade step, after this week’s HUD change (“one name on the sky … a lighter aim”, 89c74777 and d7699ff5). The check’s tag and J lines predate it.

## The check brought up to this week’s HUD, and the dust seen

`#2066`’s run had two lines that failed on `main` alone: a lean field’s tag, and J at a field with the switch on. Both now follow from what the HUD shows since 89c74777 and d7699ff5.

- **The lean field’s tag.** The HUD names one place at a time: while the aim is on a star, nothing else is named for being near the nose (`aim.js`’s `nameShows` takes `aimed`). The rich field, the trip’s goal, is still named “Cliphae Belt · rich”. The lean field may go unnamed, so the line no longer waits for its tag. It now holds what the HUD does show: where the lean field is named its tag is its name alone, and no tag says “· lean”. This run: “not named while the aim is on a star (the HUD names one place), and no tag says ‘· lean’”.
- **J at a field.** The aim takes a field where the nose is truer on it than on any star in the cone, weighed as `aim.js` weighs a system as near. That rule is unchanged, and `aim.js`’s `generated()` hasn’t changed since round five. This week’s `main` lays its fields elsewhere, and from the old line’s one side a system stood nearly behind the field. So the line now flies round the field, 3,000 off, until a side has no star truer, and expects the aim there. This run: “the aim took Cliphae Belt from 3000 off (side 1 of 8), ‘Jump · Cliphae Belt · rich’, and the jump came out at its edge in 4.1 s”.

Neither line was loosened. Each states what the HUD now shows, and the rich tag, the J line and the jump are held as before.

The whole check at the low tier, all 37 lines ok, is in `tiers/check-hud.txt`.

**The dust, seen.** The tiers step now takes the first Mk I press that breaks off nothing with its line on screen, on a desktop and on a 1024×768 tablet. The line stays up its 3.5 s in play, but a picture in software GL takes seconds, so the check holds the note up 10 s more for the picture alone.

- `tiers/mk1-dust.jpg`: “Only dust broke off that time. Try again: a better ship breaks off more.”, in the prompt’s place over the RV.
- `tiers/mk1-dust-tablet.jpg`: the same on a 1024×768 tablet, where the line stands over the Jump button and the thumbs.

`yields.test.js`’s titanium test held only `units > 0`. It now pins the default tier’s mean, 0.825 a press (Mk I: 1.5 × 0.55), within 0.01.

**A dust press, felt.** The line was a dust press’s only sign: nothing spilt, so no puff, no chip and no cue. On a touch screen, where the thumbs are over the screen, that left little to see. A dust press now puffs at the rock’s face, the same burst a press that breaks something loose gives (`cargo/work.js`’s new `puff`, the scene’s `burst`, held in `work.test.js`). It makes no sound, since none of the cargo cues is for nothing breaking loose. The hold’s gauge is unchanged by it: nothing came aboard, so its line says no “+0”, which the tablet step checks.

## Cargo in depth: rich fields on the nav map, workings struck where they’re hit

**Rich fields on the nav map.** Once a field is scanned, a rich field with ore left is marked on the nav map, its name with “· rich” after it. A lean field gets no mark, and “· lean” appears nowhere. Which fields is one pure, tested rule, `cargo/richFields.js`: known (a loaded sector’s), scanned, rich, not mined out, and never an ice field. The scene hands them to the map through `where()`’s `ore`, one argument in `scene.js`, and `chart/marks.js` makes each a pickable wonder in an ore’s gold. The mark is the map’s own button: no new button, 44 px to a finger as every mark is on a touch screen. Its card and its row in the list set the same course as the scan’s readout.

The check’s new step, `--only map`, scans beside a rich field and a lean one, and reads the map before and after at 1280 × 800, 1024 × 768 and 744 × 1133 (phones get the Classic site, so no phone):

- 1280 × 800: before the scan, no “· rich” on the map; after it, “Cliphae Belt · rich” marked, Saserom Belt (lean) unmarked, no “· lean” anywhere; the mark clicked and picked.
- 1024 × 768 and 744 × 1133, by touch: the same, the mark 44 × 44 to a finger, tapped and picked.
- The list row, searched for and picked, then Go: under way to Cliphae Belt by a jump.

**Named before it’s picked, and its card says rich.** The coordinator found the first pictures wanting: after the scan, before any pick, Cliphae Belt was a small dot near the top of the chart, unnamed and not visibly gold, its name showing only once picked; and the picked card said “Asteroid field”, not why it was there. A rich field’s mark is now `named`: the chart names it as it names a place of the core’s (`NavChart.jsx`: weighed before the rest of the generated, never past their cap of 16 names, never hidden under the core’s; there are 12 at most), its dot is ringed in its gold (`paint.js`) and its name set in it (`navmap.css`), and the card’s kind line reads “Rich asteroid field” (`NavMap.jsx`’s `kindOf`; a lean field’s card is as it was). The check’s map lines now read, at all three sizes: “before any pick its name in view on the chart; … its card “Rich asteroid field” · “Cliphae Belt””.

Pictures in `depth/`, re-shot: `map-before-1280x800.jpg`, `map-after-1280x800.jpg` (after the scan, before any pick: “Cliphae Belt · rich” named in gold at the top), `map-after-1024x768.jpg`, `map-after-744x1133.jpg`, `map-picked-1280x800.jpg`, `map-picked-1024x768.jpg`, `map-before-744x1133.jpg` and `map-picked-744x1133.jpg` (the chart a tap from the list there, as on any screen under 820 px wide).

**A mined-out moon’s workings, struck where they’re hit.** A press at the workings used to break loose ten units off the ship toward the moon’s middle. On a moon of radius 9 parked at 1.7 radii, that is inside the moon. Now the pieces break loose at the face of the rig or hulk nearest the ship, where the moon’s spin has it at the press, and carry that spin (`cargo/rigs.js`, `drift.js`’s `carry`). `expanse/scene/workings.js`’s drawing is unchanged.

The first browser run found the pieces five units off the rig. The press placed the moon where the last look had it, and the look runs a few times a second while this moon goes round its planet at about a unit a second. The press now places the moon by the clock the scene drew it by, and `things/index.test.js` holds a press made three seconds after the look.

The check’s step, `--only workings`, catches the spill as it is made (read later, the pieces have drifted and the moon has moved on):

| | where it breaks loose | off the struck part | the spin it carries |
| --- | --- | --- | --- |
| `main` | 11.25 off the ship, 4.81 inside the moon’s skin | (no struck part) | none |
| this branch | 22.79 off the ship, 0.04 off the skin | 0 | 0.19 a second |

Draws and triangles, 0.4 s after the press, the same 4 pieces loose, on the same moon at the low tier:

| | before the press | after it | cargo’s own draws |
| --- | --- | --- | --- |
| `main` | 39 draws, 72,720 triangles | 48, 80,336 | 1 → 5 |
| this branch | 39, 72,692 | 47, 80,308 | 1 → 5 |

No higher: the pieces are the same pieces, drawn the same way, only where they start and what speed they start with have changed.

**Within the tractor’s reach, on a big moon.** The coordinator asked for the worst case: the band runs out to 2.2 radii and `DRIFT.reach` is 12. Over 8,451 mined moons in 39 sectors, the largest has radius 33.6 (the median 7.8), and from the band’s outer edge its struck face can be 95.5 units off the ship. So a spill starts at the face only where the face is within `SHED_MOST` (`DRIFT.reach` × 0.8, 9.6) of the ship. Where it is further, the spill starts on the line from the face toward the ship, 9.6 off the ship, still carrying the face’s spin (`cargo/rigs.js`, held in `rigs.test.js` on its sector’s largest mined moon). The check’s new line, from 2.1 radii out on the side whose face is furthest: “from the band’s outer edge of E:1,0:204:0:2 (radius 29, 2.1 radii out), the struck face 79.6 off the ship: the spill started 9.6 off it, in the tractor’s reach, and all 3 came aboard (hold 3)”.

**A lone rock’s reach, against its drawing.** A lattice lone rock is drawn at twice its size (`expanse/scene/nearThings.js`) and mined within 2.3 sizes and `ROCKS.reach` (22) of its middle: 0.3 sizes and 22 past the drawn skin. Its solid is one size, inside the drawing. From the rock of size 31 nearest the check’s start, the prompt is up 92.6 off its middle (one unit inside the reach) and gone at 99.6. The pictures (`depth/lone-reach-edge.jpg`, `depth/lone-outside.jpg`) show the rock filling the view where E works, so what’s drawn and what’s reached agree, and the reach is unchanged. The solid’s one size is what stands apart from the drawing: a ship can fly half the drawn radius in before it meets it. That is not this round’s to change.

**The tablet’s dust press, with goods aboard.** The step now puts 3 iron aboard before it presses for dust, waits till the gauge is at rest, and holds the gauge’s count and line the same before and after the press, so an empty line can no longer pass it.

The whole check at the low tier, the map’s and the workings’ lines with the rest, all 45 lines ok, is in `depth/check.txt`. The tablet’s dust press there: “with 3/16 aboard the hold’s gauge is the same before and after it: count 3/16, line “”, no “+0””, its count the part an empty line could not fake.

## A lone rock solid as it’s drawn

A lattice lone rock (and an ice shard) was drawn at twice its size and solid at its size: a ship flown at it went halfway into the drawn rock before it met anything. Its solid is now its drawing: `expanse/gen/catalogue.js`’s body for a rock and an ice shard is 2, and `expanse/scene/nearThings.js` draws them by that same number (`drawnScale`), held by `nearThings.test.js` (the instance’s scale against the solid’s radius). The card sizes and parks a lone rock by it too (`places/cards.js`): its park was 1.2 sizes off the middle, inside what was drawn, and is now 1.2 × the drawn radius. Cargo’s press and a shot at it read it rather than their own 2 (`things/index.js`, `cargo/index.js`, the same number as before).

What reads the solid, and what it does now:

- The ship’s collisions (`shipHits.js`, the flight step, through `expanse.solids()`): a ship stops at the drawn skin.
- The course line (`flightPath.read`) and the jump door’s launch: they meet the rock where it’s drawn.
- The hunters, wingmen, skirmishes, set pieces, NPCs and traffic (`solids: () => solidsNow`): they steer clear of the rock as drawn.
- Placing a fight (`events/fights.js`’s bodies), a park after a load (`clearPark`) and the first minute’s arrival: they keep clear of the drawn rock.
- The pulls’ companions read only the hot solids (a system’s stars), so a rock changes nothing there.
- Cargo’s spill: pieces broke loose at the drawn skin before, and still do, which is now the solid’s skin.
- The mining prompt: 2.3 sizes and `ROCKS.reach` (22) from the middle, 0.3 sizes and 22 outside the skin, as before.

The check’s new step, `--only lone`, flies the ship nose-on at the rock of size 31 nearest the start, from 6 off its drawn skin, until it comes no nearer:

| | nearest to the drawn skin (62.3 from its middle) | what the contact was |
| --- | --- | --- |
| `main` | 30.98 inside it (the old solid at 31.1, half the drawn radius) | a crash, there |
| this branch | 0.15 off it (the ship’s half-length is 0.13) | a crash, at the skin |

The check flies at cruise: 3.37 a second at its fastest, over `SHIP.crash` (2.4: flying into anything faster is a crash, slower a bump). So it is a crash on `main` and on this branch alike; what changed is where, at the skin the player sees instead of 31 units inside it.

**Mining near it.** E’s prompt comes up 0.3 sizes and 22 off the skin (31.3 off it for this rock), as before. A pilot who stops at the prompt touches nothing, on `main` or here. One who drifts on past it now meets the rock at its drawn skin, where on `main` they’d have flown 31 units into it first: under 2.4 a second that is a bump at the skin where `main` had nothing at all, and over it a crash at the skin where `main` crashed deeper in. The press and the pieces don’t need the ship any nearer than the prompt.

`depth/lone-skin.jpg`: taken before the flight, the ship whole and at rest 4 off the drawn skin, nose on, the prompt “E Mine · Alosiselia” up. The drawing is unchanged, so no draw or triangle changes.

## The scan finds the lone rocks

The scan’s pulse (Z) read the asteroid and ice fields in reach, never the lattice’s lone rocks and ice shards, though they have been mined since 12-05. It now lists them among the ore: the nearest 64 to the ship (`LONE_NEAREST`) found by the lattice’s cells and graded, the readout four in all (`ORE_SHOWN`): rich first, among the rich a field before a lone rock (a field gives five presses a visit, a lone rock two), then nearest. The full check found why: with the rich first and then the nearest alone, at Mk III four rich lone rocks took the four places and the rich field the grades step leads to was past them (“Ore: Selitheros · rich, Clesaevi · rich, Doe · rich, Thaxto · rich”); at Mk II and up some 40 rich lone rocks are in reach, so the readout would nearly always have been lone rocks. The readout says “· rich”, a lean one by its name alone, never “· lean” (the coordinator’s rule for this round, the readout’s line before said “· lean”), and a lone ice shard “· ice”. A rich lone rock gets a course as a rich field does, and its gold mark on the nav map (since 2026-12-14 kept in the record for the 64 sectors last marked, `explore/record.js`’s `markRock` and `LONE_KEEP`, and read back by `cargo/richFields.js`; before, held for the visit only: [the evidence](../materials/README.md)).

**How many there are.** Sector (1, 0, 0) has 4,319 lone rocks and 1,465 ice shards. Within a Mk I scan’s reach (10,000) of four points in it: 13 to 16; within Mk II’s (25,000): 199 to 228; from Mk III up the reach is the whole sector, about 5,800. A fifth of the rocks are rich.

**How near a rich one is.** Method: in each of three sectors, (1, 0, 0), (2, 0, 1) and (−1, 0, 2), from three points (the sector’s middle, 20,000 out in x and z, and −30,000 in x, 10,000 in z), the nearest rich asteroid field (a list row, `gradeOf('field', id)`) and the nearest rich lone rock (a lattice rock, graded by its own id), in that sector:

| sector | nearest rich field | nearest rich lone rock | ratio |
| --- | --- | --- | --- |
| (1, 0, 0) | 34,121 | 9,388 | 3.63 |
| (1, 0, 0) | 34,652 | 5,645 | 6.14 |
| (1, 0, 0) | 26,821 | 3,643 | 7.36 |
| (2, 0, 1) | 15,012 | 8,932 | 1.68 |
| (2, 0, 1) | 20,865 | 9,744 | 2.14 |
| (2, 0, 1) | 23,626 | 13,695 | 1.73 |
| (−1, 0, 2) | 40,240 | 3,582 | 11.23 |
| (−1, 0, 2) | 25,690 | 4,608 | 5.58 |
| (−1, 0, 2) | 36,010 | 5,046 | 7.14 |

The median rich field is 26,821 off, the median rich lone rock 5,645 (4.6× nearer); the median of the ratios is 5.58.

**What nearness changes, measured.** The scan’s course (`travel(id, 'hyper')`) from the check’s start, timed by the game’s clock (`state.clock`), to rich lone rocks 6,602, 9,011, 9,745 and 10,242 off and to a rich field 34,791 off: 0.75, 0.75, 0.55 and 0.65 game seconds to the rocks, 0.65 to 0.70 to the field. Software GL draws a frame in a second or more and the game holds each frame’s step short, so its clock runs slow and these seconds are short in absolute terms; but they are the same for both, so a jump’s time doesn’t fall with how far it goes. The model keeps the course’s 7 s for both. What nearness does change is the approach: the course parked a lone rock 1.2 × its drawn radius off its middle, 2.8 to 3.0 units outside E’s reach (227.7 against 224.9, 232.6 against 229.6, 228.7 against 225.9; one, a small rock, inside), a second at most, where a field takes 11 s from its edge to a rock. This round parks a lone rock 4 off its drawn skin (`places/park.js`, `PARK_GAP.near`), inside the reach: the check’s course parked 221.4 off the middle of a rock whose reach is 272 and skin 217.4.

**The pacing, four ways.** A rich lone rock’s minute on the RV, against 3× the least of the other three kinds of play (`ships/pacing.js`, `pacing.test.js`):

| RV, Mk | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| 3× the least | 123 | 207 | 255 | 366 | 524 |
| a rich field, as shipped | 118 | 202 | 252 | 305 | 357 |
| a lone rock, the trip halved, 3 presses (the first guess) | 103 | 176 | 218 | 263 | 307 |
| a lone rock, measured, 3 presses | 134 | 229 | 286 | 348 | 408 |
| a lone rock, measured, 2 presses (`LONE_CAP`, shipped) | 113 | 193 | 240 | 290 | 339 |

Measured: a second’s approach, the field’s 7 s jump, the work 16 s × presses/5, the sale’s share by units. The halved trip was the wrong model: the jump doesn’t shorten with distance, the approach does, and that is the larger term. At 3 presses the measured line passes the bound at Mk I to III on the RV (and Mk III on the neutral ship, 262 against 255); over all five ships and five tiers the worst is 1.118 of it. At 2 presses the worst is 0.938 of it, so a lone rock or ice shard now gives 2 presses a visit (`things/rules.js`’s `LONE_CAP`), down from 5: that includes the lone rocks found by eye. It is one constant, and reversible. With it, the closest any mining comes to the bound is a rich field on the RV at Mk III, 0.986, as shipped.

**A pulse’s time.** Walking every lone rock and shard of the sector and grading them all cost 2.3 ms a pulse in Node (worst 4.2), and in the browser the walk over every loaded sector took 8.6 ms at Mk I’s reach. The walk now goes by the lattice’s cells, shell by shell out from the ship’s, and stops once the next shell can’t hold one nearer than the 64th (`scan.test.js` holds it to the full walk at five points, either reach). In the browser, a pulse’s own time, the whole sweep: 0.8 ms at Mk I’s reach, 1.0 ms at the whole sector’s (worst 2.0).

The check’s new step, `--only lone-scan`, at Mk I beside a rich lone rock, at 1280 × 800 and by touch at 1024 × 768 and 744 × 1133: the readout “Ore: Linphaemi · rich, Misae · rich, Buri · ice, Mussera”, its course, the mark “Linphaemi · rich” gold and named on the map (44 × 44 to a finger), and the course parked 221.4 off its middle, inside E’s reach. Pictures in `lone-scan/`: `lone-scan-*.jpg` (the readout), `lone-map-*.jpg` (the map after the scan, before the course: parked at it, its name gives way to the ship’s own, as every place’s does) and `lone-arrived-*.jpg` (taken once the jump’s overlay has cleared: the first pictures caught its tunnel fading out, read at that moment as no crash, the ship at rest 4.0 off the skin, the hull’s radius 0.15, the camera 4.93 off it, E’s prompt up; the step now waits for it and asserts all of that).

## The band’s dust in its ring

Inside a mined-out moon’s band, its dust was a box of motes round the ship wherever the ship was in the band, 1.2 to 2.2 of the moon’s radii out, whether or not the ring of tailings was anywhere near. The dust is now the ring’s. Every mote is laid in the ring’s own width, thickness and arc round the ship’s bearing, turning with the moon by the clock and spin the ring is drawn by (`cargo/rigs.js`’s `ringFrame`). It is shown only while the ship is within the dust’s reach of the ring (half the box, `inRing` with that pad). Each mote keeps its place in the ring as the ship goes round it: the arc’s period is the ring’s round cut to a whole number of boxes. A band with no ring frame still gets the old box. It is the same one draw of 700 motes, with nothing new drawn.

**Held in tests.** `rigs.test.js`: every tailings piece where the mesh’s own transform draws it is in the ring (`inRing`), at two times; the moon’s middle, a point past the ring and one over it are not. `draw.test.js`: every lit mote is inside the ring and within the box of the ship, none inside the inner edge, more than 80% keep their place after a unit flown round, and with no ring the old box is laid.

**In the browser** (`node scripts/cargo-check.mjs --only ring`, 1280×800, mid, software GL). The step takes the largest mined-out moon loaded, E:0,0:26:5:0 (radius 31; its ring 40.4 to 45.9 out, 1.65 thick each side). It pins the page’s clock to 2026-12-13 12:00 UTC (`Date.now`, which the scene’s `spaceTime` reads), so the moon, its ring and the ship’s pose are the same moment on main (`--before`) and here. It puts the ship in the ring at its middle radius, then 31 over it, still in the band. With the clock pinned the ship stays in the ring: 0 off its middle.

| | this branch | main |
| --- | --- | --- |
| in the ring: motes lit | 665, every one inside it | the box round the ship |
| in the ring: lit motes on the screen | 11 | 8 |
| of those, plain at their own place (a step of 24 or more in 255 with the dust on and off, where nothing else changed) | 8; the step 141 on the median, 195 at most | 7; 108 on the median, 152 at most |
| in the ring: draws, triangles | 37, 32,960 | 37, 33,034 |
| 31 over the ring | no dust; 38 draws, 34,396 triangles | the box of dust; 39 draws, 34,468 triangles |

In three earlier runs without the clock pinned, the draws were 36 in the ring and 40 to 41 over it, against main’s 37 to 40 and 41. The dust is points, so it adds no triangles.

**Can a player see it?** Not as dust, at mid in this pose, on main or here. The lit motes on the screen are few: the ring’s dust is a sheet as thin as the ring, and the chase camera sits just above it, so most of the motes lie to the side or behind. Those that are on the screen are tiny points, and the camera is too far from them for them to read as dust. They step their own pixels plainly, and brighter than main’s box did, but beside the starfield they read as stars: a player would not tell them from it. The marked pictures circle each one. Making it seen is a look of its own: brighter, slightly larger points near the ship in the same one draw. That is proposed, not done here.

- `ring/in.jpg` and `ring/in-before.jpg`: in the ring at the pinned moment, looking round it, a little out and down across it; this branch, then main.
- `ring/in-marked.jpg` and `ring/in-before-marked.jpg`: the same two, each lit mote on the screen circled from its own projected place.
- `ring/over.jpg` and `ring/over-before.jpg`: 31 over the ring, looking down and in toward the moon. Here there is no dust round the ship; on main, the box.
- `ring/in.jpg`: in the ring, looking round it, a little out and down across it. The motes are the ring’s thin sheet round the ship.
- `ring/over.jpg`: 31 over the ring, looking down and in toward the moon. The tailings are below and there is no dust round the ship.
- `ring/in-before.jpg`, `ring/over-before.jpg`: the same poses on `main`, with the box of dust round the ship in both.

## The chips heal with their rock’s rest

The chips where ore broke off a rock stayed for the whole visit, even once the rock’s two-hour rest had ended and it could be mined again. Each chip now keeps its rock’s id (`work.js`’s spill carries it; `draw.js`’s `chip`). Every `HEAL_EVERY` (3 s of the game’s clock) the cargo asks `heal.js` which rocks seen resting (`market/store.js`’s `isEmpty`) no longer are, and clears their chips (`draw.js`’s `heal`). A rock pressed and left before it was mined out keeps its chips for the visit, as before. There is no new save key: the chips are the visit’s, as they were. The draw is the same one, gone with the last chip.

**Held in tests.** `heal.test.js` checks four things:
- a rock’s chips clear when its rest ends, once;
- a rock never mined out keeps them;
- of two rocks, only the one whose rest ended heals;
- a rock whose chips went another way (pushed out by newer ones) isn’t healed twice.

`draw.test.js`: `heal` clears only that rock’s chips, and the draw goes with the last of them. `work.test.js`: a press’s spill carries its rock’s id.

**In the browser** (`node scripts/cargo-check.mjs --only heal`, 1280×800, mid, Mk III, software GL). The step finds the nearest big lone rock with ore left, E:1,0:w3844 (Alosiselia), and parks 18 off its drawn skin, nose on, with the rock square in the picture (inside E’s reach). It mines the rock out in 2 presses (`LONE_CAP`): the rock is resting and its chips are on its face. It waits for a look made while the rock rests, `HEAL_EVERY` of the game’s clock (`state.clock`; in play a rest is two hours, so one is always made). Without that wait, one run of five ended the rest before any look had seen it, and its chips stayed: the step’s timing, not the game’s. It then ends the rest through the debug hook (the press that mined it out set back past `EMPTY_FOR`, `market().empty(id, now − EMPTY_FOR − 1 s)`). The chips cleared 17.4 to 22.3 s later by the wall clock (3 s of the game’s, slowed in software GL), and the rock is mined again: the prompt reads “Mine · Alosiselia”.

- `heal/fresh.jpg`: 18 off the rock with ore left. It fills the frame, its edge on the right.
- `heal/rest.jpg`: mined out, with its chips (the pale rubble) and the press’s burst against its face.
- `heal/healed.jpg`: its rest ended, its face clean again.

**A rock drawn but not seen, from 4 off.** At first the step parked 4 off the skin, and in some pictures the sky showed where the rock stood. The cause, found since: `stone()`’s lumps stand up to 37% past a lone rock’s solid (65% for an ice shard), and as the rock turns, one comes round over a ship parked there and its camera is inside it. That is fixed apart, in “A lone rock never drawn past its solid”; the step parks 18 off, with the rock square in view.

**The presses come back with the rock.** A press is held by two counts for the visit: the ledger’s (`things/rules.js`’s `createLedger`, which pays a rock at most its cap) and the hold’s (`work.js`’s `worked`, the press each yield is rolled for). Neither started again when the rest ended. A healed rock’s next press was paid nothing by the ledger, so `stow` rested it again with nothing given and said “mined out”. Both now start again on one rule, `things/rules.js`’s `startsAgain` (all its presses made, and the store says the rest has ended). The ledger reads it through `createThingPlay`’s `resting`, the market’s `isEmpty`, before the press. `things/index.test.js` holds it through the press, `act` then `stow` with a real store: a lone rock and a field mined out give nothing while they rest, then their full 2 and 5 again, goods each time, then rest again. The test fails on the first round of this PR at a lone rock’s third press. The browser step presses again after the heal: 2 presses, each breaking something loose (2 spills), then resting again (“Ore: 2 titanium.”). Mining per minute doesn’t move (`ships/pacing.js`’s `mining` counts a field’s presses and the jump to the next, never a visit’s count). `pacing.test.js` passes; the worst mining against three times the least other play is still a rich field for the RV at Mk III, 0.986.
| off the skin | pictures | the rock seen |
| --- | --- | --- |
| 18 | 9, in 3 runs | 9 |
| 4 | 15, in 5 runs | 11; in 4 the sky shows where it stands |

In every one of those frames the rock is drawn the same way: one mesh, `things:rock`, shown, never culled (`frustumCulled` off), opaque, its middle on the screen (0, 0.61), the camera 4.9 off the skin with its near plane at 0.06. Its surface toward the camera is 6 to 11.6 inside the skin, so the camera is not inside it. Nothing read here tells a frame where it shows from one where it doesn’t. What’s left to look at is what the GPU draws, as against the geometry: the depth at the middle of the screen in a missing frame, and anything that moves the rock’s corners in its shader (`stone()`’s material, `grained()`). The parking distance a player sees, `ship.js`’s `PARK_GAP.near` (`places/park.js` parks a lone rock there), is 4 off a lone rock’s skin, the same as the missing frames, so this is worth a lane of its own. Not fixed here.

**The presses come back with the rock.** A rock’s presses are counted for the visit (`work.js`’s `worked`), and the count never reset when its rest ended: a rock healed within the visit gave one press before resting again (a lone rock 1 of its 2, a field 1 of its 5). `stow` now starts a rock’s count again once it has reached the cap and the rock no longer rests. `work.test.js` holds it: a lone rock and a field mined out give no press while they rest, then their full 2 and 5 again; the test fails without the line. Mining per minute doesn’t move (`ships/pacing.js`’s `mining` counts a field’s presses and the jump to the next, never a visit’s count). `pacing.test.js` passes; the worst mining against three times the least other play is still a rich field for the RV at Mk III, 0.986.

## A lone rock never drawn past its solid

From 4 off a lone rock’s solid, where a ship parks (`ship.js`’s `PARK_GAP.near`), the rock sometimes wasn’t in the picture: the sky showed where it stood. The cause is the rock’s shape. `stone()` lumps run from 0.43 to 1.37 of its radius (a lone rock, `stone(7, { detail: 7 })`), and an ice shard’s from 0.59 to 1.65 (`stone(19)`). A lone rock and an ice shard were drawn with that shape scaled to their solid, so a lump stood up to 37% past the solid (65% for ice). As the rock turns (`expanse/scene/nearThings.js`, by `spaceTime`), a lump came round over the parked ship and its camera. From inside the mesh, its outward faces aren’t drawn, so the sky showed through.

Ruled out first: the rock’s shader doesn’t move its corners (`rock.js`’s `VERT` sets only varyings). It writes no depth of its own: no logarithmic depth, no `gl_FragDepth`, no polygon offset. Its program was ready in every frame. Hiding everything else in the scene left the frame as it was. The cockpit’s depth mask isn’t drawn in the chase view.

**The fix** (`nearThings.js`’s `withinSolid`): the shape of a lone rock and an ice shard is scaled into the unit sphere once, as it’s made. Drawn at its solid’s radius, no lump can stand past the solid, however the rock is turned. The solids, the park, the course line, the fights and everything else that reads `gen/catalogue.js`’s body are unchanged.

**Held:** `nearThings.test.js` checks that every corner of a drawn lone rock and ice shard is within its solid at four moments. Without the fix it fails at 1.374. The new check step, `node scripts/cargo-check.mjs --only park` (`cargo-check-park.mjs`), parks 4 off the nearest big lone rock and ice shard, nose on. At 48 moments of the pinned clock, 1,013 s apart, it casts a ray from the camera to the thing’s middle through the drawn mesh. An even count of crossings means the camera is inside.

| | main (`--before`) | this branch |
| --- | --- | --- |
| lone rock (solid 62.3): moments with the camera inside | 3 of 48 | 0 of 48 |
| lone rock: the drawn surface off the camera, at least | 0.34 | 16.48 (16.5 to 38.0) |
| ice shard (solid 151.8): moments with the camera inside | 5 of 48 | 0 of 48 |
| ice shard: the drawn surface off the camera, at least | 1.08 | 59.09 (59.1 to 97.8) |

**How the parked view reads now.** The drawn rock is smaller inside the same solid: 27% smaller for a rock and 40% for ice at their furthest. From the park its visible surface is further off, 16 to 38 for a rock and 59 to 98 for ice, against 0 to 27 and 1 to 59 before. Both still fill the view from 4 off and from 18. In the pictures they read better than before. Before, the rock was a flat wall right on the camera. Now its shading, its silhouette against space and, on ice, the glints of its faces show. Ice at 40% smaller doesn’t read wrong: it reads as a big pale body with faces, so no smaller lumps for ice are proposed. In a hollow the ship can now stop further off the surface it faces, by up to 0.7 of the radius. That was already so before in the hollows (0.57 off a rock’s); now it is so at every bearing.

- `lone-inside/rock-4.jpg`, `rock-4-before.jpg`: 4 off the lone rock at the first pinned moment. Main shows a flat wall; here, the rock’s shading and its edge.
- `lone-inside/rock-18.jpg`, `rock-18-before.jpg`: 18 off.
- `lone-inside/ice-4.jpg`, `ice-4-before.jpg`, `ice-18.jpg`, `ice-18-before.jpg`: the ice shard, likewise.
- `lone-inside/rock-tablet.jpg`, `rock-tablet-before.jpg`: at the park on a 744×1133 tablet, by touch.

**What places things on that surface.** Each of these now follows the drawn surface, or never read it:
- A press or a shot at a lone rock or ice shard breaks where the rock is drawn. `things/index.js`’s `work` takes the expanse’s new `surface(id, toward)` (`nearThings.js`: a ray from the ship to the middle through the instance’s own mesh) in place of `cargo/rocks.js`’s `faceOf` on the solid. A gun hit carries the rock’s index for it (`cargo/index.js`).
- From that face, through `work`: the chips (`draw.js`’s `chip`), the pieces that break loose (`drift.js`’s spill), the press’s puff and its burst. They sat on the solid before, sunk in a lump or off a hollow.
- Still on the solid, as they should be: E’s reach and prompt (the distance to the solid, `nearestRock`); the gun’s hit test (`rayHit`, a sphere 0.9 of a field rock’s drawn radius, or a lone rock’s solid); the park and the lone-rock checks’ “off its skin”.
- They never read the surface: the scan’s marks and the map’s rich rock (the thing’s middle); the band’s dust (a moon’s ring).

**Other `stone()` meshes and their lumps** (not changed here):

| mesh | reach of its corners | scaled to |
| --- | --- | --- |
| a field’s rocks (`things/shapes.js`’s `field`, `stone(7)`) | 0.43 to 1.37 | the field’s rock radius. Mining and shots test a sphere 0.9 of it (`cargo/rocks.js`’s `BODY`), so a lump stands up to 1.52× that sphere. A ship parks at the field’s edge, not at a rock, and no field rock is a ship’s solid. |
| an icefield’s shards (`stone(19, ice)`) | 0.59 to 1.61 | the same as a field’s rocks; up to 1.79× the 0.9 sphere. |
| `things/shapes.js`’s rock (`stone(11)`) | 0.48 to 1.36 | its row’s size; not read further. |
| a comet’s nucleus (`stone(31)`) | 0.28 to 1.42 | its row’s size. A comet’s solid is its nucleus and a little of its coma (`gen/catalogue.js`), not checked against this. |
| `meteors.js` (`stone(4242)`) | 0.49 to 1.37 | its size. A hit counts within `SHIP_R` (0.3) plus the size, so a lump stands up to 37% past where a meteor hits. |
| `planets.js` rocks and shards (`stone(61)`, `stone(67)`) | 0.56 to 1.34, 0.34 to 1.31 | scenery: no solid read. |
| `citadelSiege.js`’s chunks, `cataclysm/glow.js` | 0.51 to 1.30, 0.50 to 1.36 | debris: no solid read. |
| cargo’s pieces (`pieces.js`) and chips (`draw.js`) | 0.48 to 1.36 (ore), 0.50 to 1.56 (ice), 0.33 to 1.04 (chips) | the piece’s size, gathered by the tractor’s reach; not a solid. |

The meteors and the field rocks’ hit sphere are the ones with the same overhang against a radius something reads. Neither puts a camera inside, but a shot can graze a lump the hit test doesn’t count.

## Dust that reads

The ring’s dust was laid in the ring (“The band’s dust in its ring”), but at mid it read as stars: small fixed-size points, main’s added to the scene. Making a point bigger or brighter doesn’t make it read as dust, so it is now measured, and drawn, by the cue that tells a mote from a star: parallax.

**The look** (`cargo/draw.js`):
- Each mote is a soft disc its size in the world (`moteLook`, 0.014 to 0.03 units by its grain), drawn with attenuation and clamped on the screen to `MOTE.px`, 1.5 to 16 px. One a few units off the camera is a blob that slides past; the far ones are specks.
- While the ship moves, each mote trails along its motion on the screen, 28 px at most (`MOTE.streak`). The trail comes from the camera’s own velocity in its frame, set as the dust is drawn; there is none with motion reduced.
- Its own shader, still one Points draw, now 1,400 motes (`DUST`).
- Drawn over the scene (normal blending, alpha per mote), not added, with its tint under 1, so it never blows out on a lit moon or a sun.
- How solid a mote is still rises with nearness to the hull and fades to nothing at the edge of its box.

**The measure** (`node scripts/cargo-check.mjs --only ring`, `cargo-check-dust.mjs`’s `parallaxOf`):
- In the ring of E:0,0:26:5:0 at the pinned moment, flying round it level with its plane (the in-ring pose before looked 30° down across the sheet: 325 of the lit motes were behind the chase camera, 0.97 behind the hull with a 34° field of view).
- Two frames, the ship moved 2 along its nose between them, its turn held: a point at infinity moved 0 px.
- The lit motes counted are those within a quarter of the screen’s height of the hull and not behind it (a ray from the camera to the mote meets the hull first). The pass mark is the counted motes that moved 8 px or more: 6 on a 1280×800 desktop, 4 on a 744×1133 tablet.

| | desktop | tablet |
| --- | --- | --- |
| main: counted motes that moved 8 px or more | 3 (each at least 76 px) | 3 (at least 108 px) |
| this branch | 10 (at least 76 px) | 10 (at least 108 px) |

The dust stays in the ring’s own thickness (PR 2’s volume). A haze at least ±3 thick in place of this ring’s ±1.65 gave 16 and 16, but 10 already passes, so it was dropped.

**Draws and frame time.** Three pairs were run in alternating order, main then branch, in the ring and 31 over it (software GL, 1280×800).

| pose | main, ms a frame | branch | draws, main / branch | triangles |
| --- | --- | --- | --- | --- |
| in the ring | 350, 333.3, 333.4 | 333.4, 333.4, 333.4 | 39 / 39 | 33,014–33,030 / 32,988–33,056 |
| over the ring | 433.3, 433.3, 416.7 | 433.3, 433.3, 433.3 | 38 / 38 | 34,426–34,436 / 34,398–34,468 |

The pictures:
- `dust-reads/parallax.jpg`, `parallax-before.jpg`: the two frames side by side on the branch and on main. Each counted mote’s motion is a line from its first place (the ring) to its second, the same lines on both frames.
- `dust-reads/parallax-tablet.jpg`, `parallax-tablet-before.jpg`: the same on the tablet.
- `dust-reads/speed.jpg`, `speed-before.jpg`: a plain frame at speed (34 on the HUD), unmarked. On the branch the near motes are streaks sliding past the lower left, which read as dust to the eye; on main they are specks among the stars.
- `dust-reads/speed-tablet.jpg`: the branch at speed on the tablet.

**The trail turns with the map.** The dust is a child of the map, and in flight the map turns with the ship’s heading (`state.yaw`). The first push of this PR turned the trail’s velocity (the ship’s, in the map’s frame) by the camera alone. At any heading other than about 0 the trail pointed off by the map’s turn, and the level pose, at about 0, hid it. The shader now turns the velocity by the dust’s own model-view (`mat3(modelViewMatrix) * uVel`), which carries the map’s yaw, any scale and the camera in one step.
- `draw.js`’s `trailOnScreen` is the shader’s sums in plain numbers. `draw.test.js` holds that, under a parent turned 90° about y, each mote’s trail runs back along its motion on the screen (cos under −0.999), and that turning by the camera alone points elsewhere.
- In the browser the ring step adds a pose round the ring where the heading is 1.2 rad. On a quarter-unit move the trail from the dust’s live uniform and that frame’s matrices was 0° off the way back along each counted mote’s motion: 7 read on desktop, 8 on the tablet.
- `dust-reads/parallax-turned.jpg` is the parallax pair at 1.2 rad. `dust-reads/speed-turned.jpg` is a plain frame at speed at 1.2 rad: the motes stream outward from where the ship is going.

**In CSS pixels at any pixel ratio.** `MOTE.px` (1.5 to 16) and the trail’s cap (28) are CSS pixels, scaled by the renderer’s pixel ratio as the dust is drawn. On a screen at twice the pixels a mote and its trail are the same size to the eye (`draw.test.js`). The largest point the shader can make is 16 plus two trails, 72 px at a ratio of 1, against the chip’s `ALIASED_POINT_SIZE_RANGE` of 1–1023 (logged in the step). The check’s pages run at a ratio of 1, so the scaling is held by the unit test only.

**A tag says no distance once it would read 0.** Parked at a lone rock, its tag read “Alosiselia 0”, which read as a fault. `places/placeTags.js`’s `farText` now says nothing once the distance would read 0 (in the place’s reach, parked at it), and the chip drops the gap with it (`hud.css`’s `small:empty`). `placeTags.test.js` holds it.

## A lone rock met and parked at the face it’s drawn with

Since its shape was brought inside its solid (above), a lone rock’s drawn face lay inside the ball the ship met and parked off. A course parked 4 off the ball, so 16 to 98 off the rock the pilot saw, and a ship flown into it stopped at the ball, 25 off the rock on a big one. The collision was the ball (`ship.js`’s step, `p.r`); `shipHits.js` is ship against ship only. So the face had to move first: had the park alone moved in, the ship would have parked inside the solid and been pushed out.

**The face, one place** (`expanse/shared/loneShape.js`). The shape (`loneShape`), its turn on the shared clock (`loneTurn`, the turn `nearThings.js` draws it with) and how far its face is from its middle along a way (`faceRadius`, a ray in along it against the unturned shape). The ray is tested only against the triangles filed under its direction (a 32 × 64 grid of latitude and longitude, a cell’s padding round each, every column at a pole): 0.69 µs a look, where a raycast against all 1,280 took about 15. `nearThings.js` draws from it, and gives a lone rock’s and an ice shard’s solid `face(dir)` at that frame’s moment.

**Met at the face.** `ship.js`’s step reads the ball first. Only inside it, for a solid with a face, does it read the face the way the ship is from the middle, and push the ship out to that: one look, only while inside a lone rock’s ball.

**Parked off it** (`places/park.js`’s `loneGap`). Along the way in the course chooses, the face at its most over the next minute (`faceSoon`, one look a second: a rock turns at most a hundredth of a radian a second), and `PARK_GAP.near` past it. It is read again along the line to the park it gives, and only ever moves out. Where a part’s ring is near, the ways are scored at the face at that moment, one look a way. A park takes 0.155 ms at a lone rock, 0.123 ms with a ring near, once a trip. (Through three’s raycaster it took 7.1 ms, and `resolve.test.js`’s park of every place by Tempest ran 327 s; it runs in 4.4.) E’s reach is from the middle, so the nearer ship is still in it.

**Held** (`places/park.test.js`, `nearThings.test.js`, `loneShape.test.js`):
- the park, for 60 lone rocks and shards at two moments: `PARK_GAP.near` to 0.5 more off the face at its most over the minute, and more than 0.95 of that off it read four times a second (3.96 at the least), inside E’s reach, mostly inside the ball;
- parked at it, stepped 10 s at 60 a second with its solid’s face turning: no bump, no crash, not touching, not moved (12 rocks);
- flown at it at 0.3 throttle: it bumps, never crashes, and comes to rest at the face a ship’s radius off, at least 5 inside the ball, and more than 30 inside it on one. Without the face in the step, both fail;
- `face(dir)` is where `surface()` finds the drawn mesh, every way, at three moments, rock and ice. Read with a turn 100 s off, it fails;
- `faceRadius` is a raycast against every triangle to 1e-6, 2,000 ways a kind, the poles and the longitude seam among them. With no padding round a triangle’s columns, it fails;
- a lone rock’s park in every kind’s card test (`things/cards.test.js`) is `PARK_GAP.near` off its face, not 1 off its ball;
- the ring test’s row 0 is a lone rock: it parks `PARK_GAP.near` off the face, and scoring the ways at the old distance had pushed it out of the ring 41 into the rock.

**In the browser** (`scripts/cargo-check.mjs`, its steps `still`, `lone` and `park`; `cargo-check-face.mjs`; run on main too with `--before`): `lone-face/check.txt`, `lone-face/check-before.txt`.

| | main (`--before`) | this branch |
| --- | --- | --- |
| a course’s park off a lone rock (ball 62.3): off its drawn face | 29.64 | 4.14 |
| a course’s park off an ice shard (ball 151.8): off its drawn face | 68.94 | 7.07 |
| left 10 s at the park: touching, crashed, the shield’s least, moved | 0, no, 100, 0 | 0, no, 100, 0 |
| a lone rock flown at nose-on at cruise: where it stops, off the face | 24.98 (at the ball) | 0.16 (11.3 inside the ball) |
| parked at 48 moments: the camera inside the drawn rock / ice | 0 / 0 | 0 / 0 |
| the drawn surface off the camera at the park, at least: rock / ice | 16.48 / 59.09 | 4.92 / 4.73 |
| the park off the ball over the 48 moments: rock / ice | 4 | −28.6 to −7.5 / −88.8 to −49.4 |

A second run, after the face was read through the grid (`check.txt`’s run 2): the park 6.58 off the rock’s face and 8.13 off the ice’s, 10 s untouched and unmoved, the fly-in stopping 0.16 off the face; the still step’s clock isn’t pinned, so the moment, and the face at it, differs run to run. The ice shard’s park is 7.07 off its face in the browser where the unit test holds 4 to 4.5: the page reads the face along the line from the ship, and the park is read a minute ahead along the line it parks on, so a lump that will turn round is what it keeps 4 off.

Pictures, the first moment of the pinned clock, nose on at the park (a big lone rock fills the view from either park; the ship at rest, E’s prompt up):
- `lone-face/park-face-rock.jpg`, `park-face-rock-before.jpg`; `park-face-ice.jpg`, `park-face-ice-before.jpg`: desktop, 1280×800, after 10 s parked.
- `lone-face/park-face-rock-tablet.jpg`, `park-face-rock-tablet-before.jpg`: a 744×1133 tablet, by touch.
- `lone-face/park-rock-park.jpg`, `park-ice-park.jpg` and their `-before`: the park step’s pose at the same park.

## A bolt meets a rock where it’s drawn

A field rock was hit at a ball 0.9 of its drawn radius, while its lumps reach 1.37 of it (a shard’s 1.61): 1.52 and 1.79 times the ball. A bolt could pass through a lump it was seen to strike, and could hit the air in a hollow the ball covered. A lone rock was hit at its whole ball, though it is drawn inside it.

**The test now** (`cargo/rocks.js`’s `rayHit`, with a narrow test from `cargo/rockShape.js`):
- **The broad pass** is each rock’s outer ball, its lumps’ furthest (`OUTER`, read off the shape).
- **The narrow pass** runs only for a bolt that crosses that ball: a ray against that one rock’s own triangles. They are turned and sized as `things/drawers.js` puts them (a field rock, 320 triangles) or as `expanse/shared/loneShape.js` turns a lone rock (1,280), by the scene’s `spaceT`.
- **E** still mines a field rock at its 0.9 ball. The look is unchanged.
- **The shape read is the one drawn.** From the mid tier up, `things/drawers.js` draws a field’s rocks and shards as Meshy’s `asteroidlo` and `icelo`, fitted to the stone’s box (`meshyProps.js`’s `upgradePart`). Cargo is handed the field drawer’s mesh by name (the scene’s `find`) and reads its geometry each time the rocks round the ship are looked at again. That is the stone at the low tier and before the model loads, and the model after. `rockShape.js` files each geometry’s triangles and outer radius once (a `WeakMap`). `asteroidlo` has 600 triangles (the stone 320) and `icelo` 1,048, so no lighter copy is needed: the narrow test costs 0.037 ms a frame at mid with the model in. A lone rock is never swapped (`expanse/scene/nearThings.js:181`, its only shape `loneShape(kind)`; the file loads no Meshy model).

**Held:**
- `cargo/rockShape.test.js`: 300 shots for each of a field rock, a shard, a lone rock and a lone ice shard, against three’s raycaster on `drawers.js`’s own instance matrices. Read with a field rock turned at time 0, it fails. A lump past the old ball is hit, and air inside it is missed, both seen.
- `cargo/rockShape.test.js`, “meets a field rock drawn with another model”: a stone fitted to the field’s as `meshyProps.js`’s `fitted` fits a model is set as the drawn mesh’s geometry. The hit follows it, and the stone’s own shape in its place gives a different answer on more than 20 shots of 400.
- `things/index.test.js`, “mines a field rock from its 0.9 ball”: E mines in `ROCKS.reach` of the 0.9 ball, and not 0.05 past it; every field rock’s ball is 0.9 of its drawn radius. With the ball grown to the drawn radius, it fails.

**The lump, pictured** (`cargo-check.mjs --only lump`, on main with `--before`). The clock is pinned, so the rock is turned the same on both. A line is found in the page that meets a lump of a field rock 1.119 of its drawn radius out, and a bundle of lines a gun’s width apart all miss the old ball by a unit or more. The ship sits on the line, nose along it, and the trigger is held a moment.
- At the low tier (the stone, 320 triangles, the lump 1.119 drawn radii out), on the branch the first hit is on the lump, 0.00 from it: `shots/lump.jpg`, the spark on the lump above the reticle. On main the bolts go through it, 0 hits: `shots/lump-before.jpg`.
- At mid (Meshy’s model, 600 triangles, its lump 1.296 out), on the branch the first hit is on the model’s lump, 0.00 from it: `shots/lump-mid.jpg`, the spark on its rim. On main the bolts go through it, 0 hits: `shots/lump-mid-before.jpg`.
- The step moves into the field, waits until the drawn geometry is no longer the stone’s, and only then pins the clock. The first run at mid found its line on the stone and missed the lump by 5.33. From the start point the field is only seen from afar, where the model never swaps in, and a pinned clock held its loading up. That is why the step waits. It also checks that the first thing its line meets in the field as drawn is the lump, with no rock in front.

**The cost, against main** (`cargo-check.mjs --only shots`, the trigger held 10 s in a field, nose on a rock; `shots/check.txt`):

| | main | this branch |
| --- | --- | --- |
| the hit test, a call (mid) | 0.0328 ms | 0.0305 ms |
| the hit test, a frame (mid, about 6 bolts in flight) | 0.207 ms | 0.195 ms |
| narrow raycasts a frame (mid) | 0 | 1.27 (408 triangles) |
| node bench, 60 bolts a frame among 520 rocks | 0.31 to 0.39 ms | 0.04 to 0.07 ms more (4.2 raycasts) |
| mid, Meshy’s model in: the hit test, a call | 0.0259 ms | 0.0379 ms |
| mid, Meshy’s model in: the hit test, a frame (71 frames each) | 0.158 ms | 0.221 ms |
| mid, Meshy’s model in: the narrow test’s own time, a frame | 0 | 0.037 ms (0.93 raycasts, 558 triangles) |

The step holds the narrow test’s own time a frame under 0.3 ms, what this change adds, not the whole hit test’s. At the low tier, software GL draws a frame every 350 ms, each carrying a dozen bolts, so the whole test came to 0.32 ms a frame there (0.0256 ms a call, as cheap as main’s), and the step failed on that first gate. The whole test’s broad pass is main’s: its dense cost, over 0.3 ms already, is an item in the cargo lane’s hand-off.

## A meteor met where it’s drawn

A meteor hit the ship at `SHIP_R` (0.3) + its size from its middle, and a bolt at `BOLT_R` (0.12) + its size. Its lumps stand 0.49 to 1.37 of that size as the stone (`stone(4242)`, the low tier), and from the mid tier up it is drawn as Meshy’s asteroid or ice fitted to the stone (`meshyProps.js`’s `upgrade`). A ship passed through lumps, and was hit in hollows.

**Now** (`meteors.js`’s `meetsRock`):
- **The broad pass:** past the drawn geometry’s furthest corner, nothing meets the rock.
- **The narrow pass:** inside it, the way’s point nearest the rock’s middle is carried into the rock’s own frame. That uses `meteorTurn`, the tumble and a rift’s stretch the rock is drawn with. The point is held against the face along the line from the middle (`lib/three/faceGrid.js`).
- **The same test** serves the ship’s sweep and a bolt.

**The radial rule’s worst case.** The test takes the outermost face along the line from the middle, so a pocket along that line counts as rock. Over 8,192 lines from the middle:
- **the stone:** no line meets more than one face;
- **Meshy’s asteroid:** 8 lines do, the deepest pocket 0.064 of the meteor’s size;
- **Meshy’s ice:** 1 line does, 0.017.

At a meteor’s largest size, 2.1, the asteroid’s worst is 0.13 units. That is under half the ship’s reach of 0.3, so it never shows as a hit where the eye sees a gap. I’d draw the line for a radial test at a pocket deeper than the ship’s reach.

**The grid, moved to `lib/three/faceGrid.js`** from `loneShape.js`, which now calls it. A geometry’s triangles are filed once by the directions they span. Filed by their corners’ cells, a large triangle of Meshy’s ice was missed at the pole and at 56 degrees south, because its edges bow past its corners’ cells. Each triangle is now filed under every cell the cap round its corners reaches.

The grid is made as each shape comes: 3.7 ms for the stone and 18 ms for Meshy’s asteroid. A look takes 0.6 to 1.9 µs. It was first made on the first hit, mid-fight.

**Held:**
- `faceGrid.test.js`: on the stone and on Meshy’s asteroid and ice, every face along 1,156 ways is as three’s raycaster meets it, to 1e-6. With half the cap, it fails.
- `meteors.test.js`, the drawn instance:
  - A point is held inside where it lies within the drawn face along the line from the middle, as the raycaster finds it: stone, asteroid and ice, tumbling and stretched.
  - A ship passing a lump past the old ball is hit, by the test and by the stream itself.
  - A ship through a hollow inside the old ball isn’t.
  - A bolt across a lump pops the meteor.
  - With the rock a ball again, three tests fail.
- `ships/pacing.test.js` passes. `pacing.js` models no meteor hits.

**Hits a minute** (node, 2,000 seeded streams, the ship sat 30 s where each crosses, the same streams on both):

| | main | this branch |
| --- | --- | --- |
| hits on the ship, low (the stone) | 96 | 92 |
| hits on the ship, mid (Meshy’s asteroid) | 96 | 108 |
| hits a minute in a stream’s path, low / mid | 0.096 / 0.096 | 0.092 / 0.108 |

A count of about 100 moves by about 10 from chance. The low rate is unchanged. The mid rate is up an eighth, from Meshy’s lumps where the stone had none: a note for the owner’s pacing, which models none.

**Pictures** (`cargo-check.mjs --only meteor`, on main with `--before`; the clock pinned, and above the low tier once Meshy’s model has swapped in). A still meteor of size 8 sits ahead in open space, big so a lump clears the old ball by more than a gun’s width. A line is found that meets a lump and misses the old ball by a unit or more.
- Low, the stone (180 triangles, the lump 1.235 of its size out): on the branch the bolt pops it, `meteors/low.jpg`. On main the bolts go through, 0 hits, and the rock stays: `meteors/low-before.jpg`.
- Mid, Meshy’s asteroid (2,500 triangles, the lump 1.207 out): on the branch it pops, `meteors/mid.jpg`. On main the bolts go through the lump by the reticle, 0 hits: `meteors/mid-before.jpg`.

**The cost** (`cargo-check.mjs --only meteor-cost`: a stream of 16 rocks, 20 s, the trigger held; and the node bench):

| a frame | main | this branch |
| --- | --- | --- |
| the meteors’ update (the collision step), low / mid, in the page | 0.047 / 0.034 ms | 0.078 / 0.039 ms |
| their bolts’ hit test, low / mid, in the page | 0.036 / 0.023 ms | 0.137 / 0.066 ms |
| the meteors’ update, low / mid, node (2,000 streams) | 0.0035 / 0.0034 ms | 0.0058 / 0.0054 ms |

The page’s low figures were taken before the grid was made as the shape comes, so its 3.7 ms build, on the first hit over 60 frames, is in them. Every figure is under 0.3 ms a frame.

**#2392’s 0.03 ms a frame.** Cargo looked for the field drawer’s meshes by name every half second the guns fired. With no ice field near, the shards’ mesh isn’t drawn, so each look walked the whole scene and found nothing: 0.036 ms a walk, over 1,244 nodes. At software GL’s four frames a second that is about 0.018 ms a frame, about half of the 0.03. The hit test’s time a call is the same on main and the branch (0.051 and 0.052 ms against 0.049 and 0.053, mid), so the rest is run-to-run noise: two runs of the same code moved 0.29 to 0.57 ms a frame. A kind’s mesh is now looked for only once a field of its kind is in range.

## The rocks round the ship in a grid

The guns’ hit test tried every bolt against every rock round the ship, every frame. In a dense fight that went past the 0.3 ms a frame the lane holds itself to.

**Now** (`cargo/rockGrid.js`):
- **The grid is made as the list is** (every half second the guns fire, or once the ship has moved a quarter of the range). Each rock goes under every cell its outer ball touches.
- **Cell width:** as wide as the rock nineteen in twenty are no wider than. Timed against the middle rock’s width (139 rocks too big for 27 cells, 0.33 ms), three quarters (0.10), nine tenths (0.056) and the widest (0.050), it was the fastest: 0.035 ms a frame for 60 shots, a shot trying 1.4 rocks.
- **A rock that would fill more than 27 cells** is kept apart and tried on every bolt.
- **A bolt walks the cells its way crosses,** nearest first, each rock once. It stops once the nearest met lies inside a cell walked. A nearer meeting has its point in a cell walked already, its ball touching it, so its rock was tried.
- **The oracle:** `rocks.js`’s `rayHit`, every rock tried, stays in the code as the tests’ oracle. Nothing in the game calls it.
- **One meeting, one tie:** both go through one meeting of a rock (`meetRock`) and one tie (`nearer`: the shorter way, then the rock first listed).

**Held** (`rockGrid.test.js`):
- **10,000 shots:** in a field at the ultra tier’s 240, a shard field, 40 lone rocks and one of 240 radius kept apart, with and without a narrow test, the same rock, point and normal as every rock tried.
- **Awkward shots:** none long, along a cell’s wall, longer than the grid, from inside a rock.
- **A near tie:** a farther rock whose ball reaches back into the cell before is passed over for a nearer one met 1e-7 sooner, wholly past the wall.
- **An exact tie** goes to the first listed.
- **Mutation:** with the walk stopping at the first rock met, two of these fail.

**The cost** (node, the narrow test on both, the grid made every 30 frames and counted in; `grid/check.txt`):

| a frame | main (every rock) | this branch (the grid) |
| --- | --- | --- |
| 60 bolts among 520 rocks | 0.640, 0.652 ms | 0.098 ms (the walk 0.079, its making 0.019; the narrow test 0.039 of it) |
| 10 bolts among 100 rocks | 0.022, 0.015 ms | 0.018 ms |
| hits, 600 frames | 271 / 14 | 271 / 14 |

At 520 rocks, the grid takes 0.4 to 0.7 ms to make, every half second: 0.013 to 0.022 ms a frame. It is 481 cells, 1,277 entries, 109 KB (the heap’s growth over 100 grids, collected).

**In the page** (`cargo-check.mjs --only lump` and `--only shots`, low and mid, the branch and main):
- **The lump:** met 0.00 from it on both, at low and mid.
- **The shots step, low:** the same 324 calls, 21 hits and 86 narrow raycasts on both. A call is 0.046 ms on the branch against 0.037: few rocks there, the grid’s making inside the timed call.
- **The shots step, mid:** 0.035 ms a call against 0.041, 33 hits against 32 over 414 calls against 402.

The page’s figures move by more than that from run to run in software GL (0.29 to 0.57 ms a frame for the same code, above).
