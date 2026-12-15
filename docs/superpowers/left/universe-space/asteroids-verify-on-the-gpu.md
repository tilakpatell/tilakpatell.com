# The asteroids, checked on the owner's GPU

Left by `claude/asteroids-albedo` (2026-12-15). The owner asked that GPU work wait for his RTX 5090: this container writes the code and its tests, and the pictures are taken there.

**Before and after** (on `main` before the PR, then on its branch, from the repository's root):

```
node scripts/universe-check.mjs --quality high --level 0 --frames 20 --dpr 3 --poses belt-rock-p60,belt-boulder-p60,belt-rock,belt-boulder --out lab/universe/p60/<before|after>
node scripts/universe-check.mjs --quality low  --level 0 --frames 20 --poses belt-rock-p60,belt-boulder-p60 --out lab/universe/p60/<before|after>-low
node scripts/rock-light-shots.mjs --quality high --out lab/universe/rock-light/<before|after>
```

(`--dpr 3` at 1280 × 720 draws 3,840 across: the owner's 4K bar. The `-p60` views exist only from this PR on. Before it, take `belt-rock` and `belt-boulder`.)

**What passes:**
1. The night side is black. In `rock-light-shots`' `belt-away` row, the rock's mean colour should sit near the sky behind it, not above it.
2. The lit side's mean linear reflectance against the measured albedos: S-type rocks (`frag-a`, Eros, Itokawa) about 0.25 and C-type (Bennu) 0.04 to 0.05, grey to slightly brown, no pink.
3. At 3,840 px from a ship's length off, the baked craters stay crisp, the shadowed ones dark. Soft, tiled or flat surface is not done (see below).
4. Frame time on High at the belt pose no worse than before. The change takes environment light out, so it should not cost anything.

**Then, from the hand-over, in order:**
- Eros reads smooth at belt size (30 m plates on a 34 km body): lay the generator's grain and boulders over it, or bake more fragments (`frag-b` and on) and deal by more shapes.
- `frag-a`'s first view reads as a cut slab: fracture or rubble profile in the generator.
- The gold rod or ring at the top left of the belt views: find it.
- Storm rocks (the `claude/asteroids-storms` branch), the debris stream, generated fields and the rim, each on the hero rocks.
- Rocks that break into rocks.
