# The Destroyer's hull breaks into panel blocks that read from far off

**The Destroyer's hull breaks into panel blocks that read from far off** (2026-12-17, `claude/destroyer-hull-blocks`, #3297, carrying #3230's commit). The paint layer gains a third, coarser level of tone: blocks of 384 × 256 m in the hull's own metres, each up to a sixth lighter or darker (±18 %, `SURFACE.block`, `blockDepth`, `blockTone` in `src/lib/three/hullPaint.js`), beside the fields (96 × 64 m, ±10 %) and plates (24 × 16 m, ±5 %). They fade under a pixel as those do. The level moves, never the owner's hue, and the mean tone is 1. The GLSL layer (`hullSurface.js`) and its node twin (`hullSurfaceNodes.js`) draw the same blocks.

- **Why.** At 2 to 20 km the fields and plates are under a pixel, so the 1.6 km hull read as one grey with an even speckle: hull saturation 0.05 to 0.07 in the Star Destroyer lane's audit (#3001, 7795099234). A block is about 21 pixels across at 20 km on a 70° view 1,080 high.
- **Measured** with `node scripts/destroyer-hull-measure.mjs --quality high` (software GL, 1,280 × 720, the hull's pixels alone, linear), `main` at 72fb1a3d5 against this branch:

| view | | p10 | p50 | p90 | plate : trench |
| --- | --- | --- | --- | --- | --- |
| `sun` | `main` | 0.082 | 0.547 | 0.666 | 8.1 |
| `sun` | blocks | 0.081 | 0.545 | 0.688 | 8.5 |
| `below` | `main` | 0.009 | 0.103 | 0.158 | 16.8 |
| `below` | blocks | 0.009 | 0.102 | 0.173 | 18.2 |

  The median holds within 0.002 and the lit spread widens by 3 to 10 %: the breakup, at the same level. Nothing clips.
- **Seen in software GL only.** The owner's RTX 5090 is asked for Ultra and Low, old against new (#3001, 7797152772).
