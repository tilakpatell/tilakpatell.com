# The Star Destroyer at its true size: the pictures

[`sheet.jpg`](sheet.jpg), one sheet, grouped top to bottom (never side by side): **1, the reference**, the standing rule drawn to scale (a 1,600 m hull, its keel 300 m over the ground); **2, old**, `main` at `7336cab5`; **3, new**, `claude/sd-scale`. Jedha, come down in the Star Destroyer, High, headless Chromium on software GL, 960 × 540, the clock held and the random numbers seeded (`scripts/surface-shot.mjs`, `SHIP=destroyer`):

```
SHIP=destroyer VIEW=960x540 node scripts/surface-shot.mjs jedha "0,0,700,250,under,-0.4" "0,0,1800,160,far,-0.25"
```

Two angles each: from beside the landing (old 60 m off the parked ship, new 700 m off, under the hull) and from 1.8 km off. On `main` the flown Destroyer is a 44 m model parked on the sand beside its crew, and nothing is in the sky from 1.8 km. On the branch it is 1,600 m, held with its keel 300 m over the highest ground under it (`galaxy/surface/keel.js`) and drawn through the clear air's haze (`lib/three/skyHaze.js`): about 13 % on its near end at 1.2 km and 29 % on its far end. The galaxy's fleets and the flown hull's nod are measured in [the entry](../../landed/galaxy/2026-12-15-the-star-destroyer-at-its-true-size-in-the-galaxy.md); they are numbers in the tests, not pictures here.
