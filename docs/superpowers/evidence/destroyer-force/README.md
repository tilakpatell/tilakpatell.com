# Evidence: the Force in the Star Destroyer tour

What was looked at and measured for the Force in the tour’s walked rooms (`src/lib/force/powers.js`, `src/runtime/imperial/force.js`), 2026-12-15, in this container’s Chromium drawing in software (SwiftShader, no GPU, 1,280 × 720): the rules, the bodies and the effects are the site’s; the frame times are a processor’s.

## The sheet

`sheet-force-low.jpg`: each power used from one stand in the hangar (between the aft stacks, facing the starboard crates), caught two frames after it was used (the grip four, and its throw two frames after G again), each titled with what it spent and how far the furthest body moved. What is moved is the hangar’s loose things only: Poly Haven’s CC0 barrel, crate and tool chest (`public/hq/models/`, credited in `public/hq/CREDITS.md`). The tour is walked in the first person, so no one is in the frame.

What to look at: the bodies struck and moved by real physics (Rapier), the deck grit kicked low where each is struck, the air bent in a ring where the power lands (thin in a still; it runs out over 0.6 s), the hand’s cold light on the near deck, and the meter in the HUD falling.

## How it was made

```
node scripts/imperial-force-check.mjs --quality low
node scripts/imperial-tour-sheets.mjs --from lab/imperial-force --out docs/superpowers/evidence/destroyer-force
```

## What it measured

On Low, from the stand (`report-low.json`’s rows; the meter read at once after each use):

| power | touched | meter | the furthest body moved, 8 frames on |
| --- | --- | ---: | ---: |
| push | three crates and a tool chest | 100 → 82 | 3.5 m |
| pull | one crate | 100 → 85 | 4.6 m |
| grip | one crate, held, then thrown by G again | 100 → 80 | 2.2 m |
| slam | two crates | 100 → 55 | 12.3 m |
| sense | no one (the tour has no people yet) | 100 → 90 | (still moving from the slam) |
| throw | refused: no blade in hand | 100 → 100 | |

- Each power used is resting afterwards for its time (`POWERS`’ `rest`: the slam 12 s, the longest).
- A push’s impulse falls to two fifths at its range and moves a heavier body less (`impulseOf`): from the same push the 25 kg crates went faster than the 90 kg tool chest (up to 7 m/s against 3.6 m/s in a probe of the same stand).
- The grip holds: probed frame by frame, still held 2.3 s in, the meter draining from 80 to 78. In software a picture takes longer than the grip’s 4 s hold, so the check presses G again before any picture.

## Fixed by looking

- **Big grey balls.** The first floor dust was half-metre cards rising 0.6 m, and the slam’s ring of it sat 2.2 m round the eye: soft spheres filled the bottom of the frame. It is fine grit now (cards of 0.22 m, a few a strike) and the slam’s ring is 3.5 m out.
- **Nothing moved.** The first check waited in milliseconds; a frame in software can take seconds, so almost no physics ran between its readings. It waits in frames.

## Left

- High and Ultra pictures: on High in software the hangar and its loose things took longer than the check’s first wait (400 s) to arm; the wait is now `--wait`, 900 s by default.
- The powers on people: the walker’s own clips for each power, ragdolls for crew and troopers, and sense finding them, all wait for the walker and the crew (the owner’s models, read as slots).
- The blade’s throw, for a walker whose rig holds one.
- A real chip’s frame time with every power firing in the busiest room, and touch on a supported tablet.
