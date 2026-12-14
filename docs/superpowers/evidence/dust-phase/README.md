# Dust and rings by the phase, and a generated star’s flare and shafts

Taken 2026-12-14 on `claude/amazing-euler-f6hfua` from `main` at a8bc53de5. Software GL (SwiftShader), 1280 × 800, `?quality=high`, the pace held at its whole picture (`quality.setLevel(0)`). Each pair is `main` on the left and the branch on the right, from the same held view (`__universeDebug.state.held` with a view of its own, the ship parked behind the eye and the worlds’ clock held). The probes were the session’s own and are not kept; the lobe’s sums are in `src/lib/three/phase.js` and its tests.

## A hand-made ring: Aurelia

Seen with the sun beyond it, the ring’s thin parts throw its light on, and the ring is brighter. With the sun behind the eye it is a little dimmer.

![Aurelia against the sun: main, the branch](aurelia-towards.jpg)

![Aurelia with the sun behind: main, the branch](aurelia-away.jpg)

## A generated ring: E:1,0,-1:90’s third world, near Ledex

![a generated ring towards its star: main, the branch](ring-towards.jpg)

![a generated ring with its star behind: main, the branch](ring-away.jpg)

## The numbers

Mean grey (0 … 255) of the middle of the frame (the middle 80 % across, 60 % up), `main` then the branch:

| pose | main | branch |
| --- | --- | --- |
| Aurelia, the sun beyond it | 48.8 | 55.3 |
| Aurelia, the sun behind the eye | 103.4 | 100.7 |
| the generated ring, its star beyond it | 38.2 | 39.7 |
| the generated ring, its star behind the eye | 28.2 | 27.2 |

The generated ring changes less: it had a forward lobe already (a `pow(…, 6)`), now Henyey–Greenstein, and the lobe’s mean over every way it is seen from is 1, so nothing is brighter on the whole. No page error and no shader error on either side, in the home system, at Aurelia or in the generated systems.

## The flight dust

The specks are too small to compare in a frame of the map. The twin-parity case shows them, at 256 × 256, drawn twice the size:

```
node scripts/twin-parity.mjs universe-belt
```

![the dust flat, the dust with its star ahead and a little up, the node twin of the same](flight-dust.png)

| case | PSNR | pixels off |
| --- | --- | --- |
| `universe-belt:rocks` | 53.5 dB | 0.00 % |
| `universe-belt:dust` | 61.0 dB | 0.00 % |
| `universe-belt:dust:dpr2` | 62.1 dB | 0.00 % |
| `universe-belt:dust:sun` | 59.8 dB | 0.00 % |

The flat and the lit dust differ by up to 57 of 255 at a speck.

## A generated star’s flare and shafts

The hand-off’s “a generated star’s shafts” was already done by 5a6c6cb5c (`stellarLens.js`’s `lensStar`, which `scene.js`’s `finish` takes the key and fill stars through, from `expanse.stars()` as well as `starOf`). Seen at Ledex (`E:1,0:0`), from six of its star’s radii out:

| facing | flares drawn (key, fill) | shaft gain | the dust where the eye is |
| --- | --- | --- | --- |
| the star | yes, no | 0.168 | 0.3 |
| away | no, no | 0 | 0.3 |

![Ledex’s star past its giant: the flare and the shafts round the limb](generated-star.jpg)
