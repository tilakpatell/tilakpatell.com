# Dickansh’s world: the Tiffin House’s front, round two

The tiffin-outside lane’s second round of 2026-12-13 (pull request #2275), after [the first](tiffin-outside-2026-12-13.md). Its asks: the doors’ leftover flips on `low`, the tawa’s one draw more, the cooks walking through a station’s close-up, and the primitives left inside. The round was begun by one session and finished by another when the first stopped; the second measured what the first had built. Software GL (SwiftShader) in the container: pictures and counts, not frame times.

## How it was measured

```
node scripts/dickansh-cost.mjs --tiers low --places tiffin-front,tiffin-hall,tiffin-station --shots <dir> --out <dir>
node scripts/dickansh-cost.mjs --tiers low,high --places tiffin-station --stations tawa,steamer,fryer,stove,plating,coffee --shots <dir> --out <dir>
node scripts/dickansh-tiffin-look.mjs --tiers low --size 1920x1080 --spots across,doors,glass,hall,kitchen --shots <dir> --out <file>
node scripts/dickansh-tiffin-look.mjs --tiers high --size 1280x720 --spots across,step,doors,hall --shots <dir> --out <file>
```

`dickansh-cost.mjs` gained `--stations`: with `tiffin-station` asked for, it counts each station’s close-up in turn (`tiffin-station` is still the tawa’s, `tiffin-<kind>` the others’), and says so when it couldn’t reach one. “Before” is `main` at `62652ee8`, served from a worktree of its own; “after” the branch. The pictures are not committed.

## What changed

- **The cooks keep out of the close-ups.** `plan.js` `seenFrom(kind, x, z)` says whether someone stood there is in a station’s camera frame (a pinhole from its eye to its look, 58° up and down, 16:9, a tenth’s margin; their body feet to head and a quarter-metre either side). `route(from, to, { avoid, must })` keeps the way out of the `avoid` stations’ close-ups but for its first and last metre, dropping as few as it must where no way keeps out of all, never the `must`’s, the one you’re at. The cooks’ break and their way back ask for it (`run.js`). Two close-ups no way keeps out of: the coffee counter’s, which looks across the swing door, the only way between the kitchen and the hall; and the plating table’s, behind which the stove stands, for the stove cook’s first steps. The tests walk the tawa’s and the stove’s cooks to three seats and back in strides and check every point against every station but those two.
- **His photos are one mesh out of sight at a station.** The eight photo planes (two over the pass, four in the hall, two outside) were merged into the house’s kit, one draw whose bounds spanned the hall, drawn at every station though none sees them (each looks down at its worktop). They are one mesh of their own now (`photos.js` `PHOTOS_AWAY`), hidden while you’re at a station; their gilt frames stay in the kit.
- **The pass shelf’s pots.** Above `low`, the steel shelf on the kitchen’s side past the pass holds Poly Haven’s enamel pot, two brass pots and a brass pan the house already loads (`props.js`), where three steel cylinders and a brass sphere stood; on `low` the shapes stay. No file more is fetched.

## What it costs

`low`, 1280 × 800, draws across the frame’s passes (the median of five frames):

| place | draws before → after | triangles before → after |
| --- | --- | --- |
| from across the court | 400 → 400 | 1,141k → 1,141k |
| the hall | 219 → 219 | 463k → 463k |
| the tawa | 91 → 90 | 113.9k → 113.9k |
| the steamer | 56 → 55 | 104.5k → 104.5k |
| the fryer | 67 → 66 | 132.0k → 132.0k |
| the stove | 127 → 126 | 140.8k → 140.8k |
| the plating table | 138 → 137 | 206.3k → 206.3k |
| the coffee counter | 70 → 69 | 107.5k → 104.5k |

`high`, the same:

| place | draws before → after | triangles before → after |
| --- | --- | --- |
| the tawa | 122 → 121 | 188.9k → 188k |
| the steamer | 80 → 79 | 189k → 189k |
| the fryer | 91 → 90 | 224k → 223k |
| the stove | 156 → 155 | 206k → 205k |
| the plating table | 169 → 168 | 290k → 289k |
| the coffee counter | 87 → 86 | 169k → 168k |

Every close-up draws one less, on both tiers, and the court and the hall the same as before: the photos are still one draw where they’re seen. The coffee counter’s 3k triangles fewer on `low` are a cook not in its view this run, not the photos (16 triangles). Geometries one fewer everywhere (the photos’ own mesh, out of the kit); programs and textures as they were within a run’s wander.

## The doors’ flips

The first round left about 0.2 % of the frame flipping on `low` at the doors’ meeting stiles. The first session of this round wrote that they were the ceiling fans’ blades; measured again here they are not, and they are not steady enough to pin:

| run (`low`, 1920 × 1080, at the doors) | flips | where |
| --- | --- | --- |
| `main` | 1.235 % | both leaves’ meeting stiles, top to bottom, and the fans |
| the branch | 0.450 % | the stiles, thinner, and the fans |
| the branch, a probe run | 0.072 % | the stiles’ heads |
| the same probe, the party’s five lights out | 0.060 % | |
| the same, the fans hidden as well | 0.050 % | |
| the same, the two people hidden as well | 0.063 % | |
| the branch, `high`, 1280 × 720 | 0.822 % | the stiles |

The same code reads 0.05 to 1.2 % from one run to the next, so the stiles flip with something the run’s state decides, not the code of this round (the doors’ code is not changed in it). The party’s lights and the fans are not it: put out or hidden, the probe moved by a hundredth of a per cent. Only the house’s two hall lamps changed between frames (their intensity easing by 0.1 %, `LIGHT_BAND`), too little for a tenth’s jump. Elsewhere at `low`: from across the court 0.010 % both, through the glass 0.095 → 0.119 %, the hall and the kitchen 0.004 % both. With the clock held, nothing changed at any spot (`still` and `pops` 0).

## Seen in the browser

- The six close-ups at `low` and `high` (the cost script’s pictures): the worktops, their bins and tools, no photo and no person in any; the day had begun, so the cooks were at their own stations, not on a break: the way round the close-ups is shown by the tests, not seen.
- The house from across the court at `low`, 1920 × 1080: the sunshade, the board, the banana plants, the cart, the two photo frames outside, lit hall seen through the doors and glass. From the doors, the pair open into the hall. In the kitchen, both cooks at the back worktop.
- At `high`, 1280 × 720 (1920 × 1080 timed out loading the party in software GL, 240 s): the house from across the court with its lamp under the sunshade, the AC unit and the outside frames; from the doors, the pair standing open into the hall, the pass and the menu boards beyond. Flips there: across the court 0.026 %, at the step 0.002 %, at the doors 0.822 % (the stiles again), in the hall 0.035 %; `still` and `pops` 0 at each.

## Left

- Read on a real chip and a supported tablet: every number here is software GL’s.
- The doors’ meeting stiles: 0.05 to 1.2 % flipping on `low` from run to run of the same code. The next measure is one run, many readings: the stiles’ flips each second for a minute, beside what the house’s state is then (the doors’ leaves’ angle, the day’s phase, who is where).
- A cook on a break seen from a close-up in the browser: the day would have to be run to its lull at a station.
- The pass shelf’s new pots were not photographed: none of the spots looks at that shelf.
