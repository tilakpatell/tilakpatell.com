# The Force on High, after the physics is asked again

2026-12-15, the same check as the folder’s README (`node scripts/imperial-force-check.mjs --quality high --wait 1500`), software GL, 1,280 × 720.

The first High run found every power spent and nothing moved: the engine’s load (`lib/physics/engine.js`, 20 s) had run out behind frames that take seconds, and the room went on with no physics. With the load asked again (`physicsWithRetry`, pull request #2710), High moves what Low does. `sheet-force-high.jpg` is each power mid-effect.

| power | touched | meter | the furthest body moved, 8 frames on |
| --- | --- | ---: | ---: |
| push | three crates and a tool chest | 100 → 82 | 3.5 m |
| pull | one crate | 100 → 85 | 4.6 m |
| grip | one crate, held, then thrown by G again | 100 → 80 | 4.5 m |
| slam | two crates | 100 → 55 | 12.7 m |
| sense | no one (the tour has no people yet) | 100 → 90 | (still moving from the slam) |
| throw | refused: no blade in hand | 100 → 100 | |

Ultra is not pictured: the hangar alone took over ten minutes to arm on High in this container, and Ultra draws the same bodies and effects at a larger picture.
