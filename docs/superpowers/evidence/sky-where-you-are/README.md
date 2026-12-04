# The sky is where you are: what was looked at

Taken on 2026-12-03 for `docs/superpowers/specs/2026-12-03-the-sky-is-where-you-are-design.md` and `docs/decisions/2026-12-03-the-sky-is-what-is-out-there.md`, with `scripts/universe-check.mjs` in headless Chromium, which draws in software (SwiftShader). No graphics chip saw any of this: the pictures say what is drawn and where, and the frame times compare only with each other.

“Before” is `main` at `648d493f`, in a worktree of its own; “after” is this branch. Both at 1280 × 720, four frames timed a pose, the pace held at a step (`--level`), since left to itself in software it softens the two trees by different amounts and nothing compares.

## The pictures

| file | what it shows |
| --- | --- |
| `home.webp` | before (left) and after (right) at `far-rim` and `above-core`, high tier, full resolution. The band’s shapes land where the old bake had them: the same sky, drawn another way. |
| `sharp.webp` | a 320 × 180 piece of `above-core`, each pixel drawn as nine: before, the band is a smooth blur with stars on it; after, it has grain to the pixel and its dust lanes have edges. |
| `sharp-2x.webp` | the same piece on a 2× screen (`--dpr 2`). |
| `low.webp` | before and after on the low tier at the step a weak chip settles on (`--level 3`). The fine detail is left off there, so the two are meant to look alike. |
| `places.webp` | after only, the sky’s own poses (`poses.js`’s `SKY_POSES`). Top: `heartward` (halfway to the galaxy’s heart) and `heart` (nearly there): the gold that is a glow on the horizon from home is the whole sky. Middle: `region-edge` and `region-in`: a region’s gas from outside it, then from inside, where the sky is its colour. Bottom: `region-other` (another kind of region, another colour), and a piece of `heartward` with a far nebula on it, ragged where it was a round disc. |

## The numbers

A frame, in software, in milliseconds (mean of four); calls and triangles alike in both trees.

| tier, step | pose | before | after |
| --- | --- | --- | --- |
| high, 0 | `far-rim` | 117.5 | 120.9 |
| high, 0 | `above-core` | 118.9 | 116.7 |
| high, 0 | `heartward` |  | 128.5 |
| high, 0 | `heart` |  | 133.4 |
| high, 0 | `region-edge` |  | 130.5 |
| high, 0 | `region-in` |  | 120.3 |
| high, 0 | `region-other` |  | 116.7 |
| low, 3 | `far-rim` | 136.1 | 132.8 |
| low, 3 | `above-core` | 133.8 | 128.1 |
| low, 3 | `region-edge` |  | 130.9 |

Run to run these move by three or four in a hundred, so before and after are the same. The first draft of the live look was not: it read nineteen textures a pixel and cost 40 ms more a frame, until the grain went into one map and the gas into one read.

Also looked for and not found: a `sky.*` shader linking in the middle of a frame (`frameGuard` names two that do, the environment’s and an unnamed one, both there before).

## What this does not show

- A real graphics chip, a phone, or how long the jump’s tunnel is held while the band is made again (2.5 s at most; in software a face a frame is far slower than it will be).
- A long flight on the pulse drive: the band’s shapes are made again only behind a jump, so they are the last jump’s until the next.
- A first “before” set had the ship’s stand-in where its model should be (the worktree’s dependencies were a link the dev server would not serve from), which made the before look quicker than it is. Those were thrown away; the table is from the set taken after that was put right.
