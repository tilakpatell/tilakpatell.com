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
