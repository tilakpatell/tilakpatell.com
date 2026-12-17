# Tatooine stands on Houdini's land

**Tatooine's land, the Houdini import** (2026-12-17, `claude/tatooine-houdini-import`, #3267). This answers the owner's ruling that Tatooine takes Houdini's 24 km land into its own scene (#3001, 7784213110), and his rule that a picture is a frame from the game on the RTX 5090 (7785849611).

- **The land is Houdini's region.** `tatooine-region` (4097² at 6 m, from `claude/houdini-terrain-out`) is baked with `bake.mjs --houdini <dir> --stride 2` to 2049², the land's old budget.
  - `scripts/tatooine/houdini.mjs` reads the patch: OpenEXR (none, ZIPS or ZIP; HALF or FLOAT), PNG masks, the region's `sand.png` in 0.25 m steps and its `wind.png` as (v + 1) / 2.
  - The classes come from the masks (`bake/patchLand.js`). Dunes grow on the sand at 2.2 times its depth, turned to the wind.
  - The homestead and the town sit on the region's `sites`.
- **Needles cut, cliffs read at a footprint.**
  - The region's height had about 5,000 needles, up to 190 m tall and a sample wide. `bake/despike.js` cuts peaks narrow in every direction and keeps ridges, mesas and hollows: 29,383 samples of 16.8 M.
  - A strided read is tent-filtered first.
  - The ground's shader reads a mip chain of the field (`fieldLevels`, `tfSample(p, foot)`) at each vertex's and pixel's footprint, so a far cliff is not a comb of spikes.
- **Ready for what Houdini sends next.**
  - Light maps: sky visibility, AO at 2 m and at 50 m (`light.bin`), and eight horizon angles (`horizon.bin`, `horizon.js`). The sun is shadowed by the land at any hour, and hollows lose the sky.
  - Instance lists (`instances.js`): eleven float32s a record, Houdini's `N` and `up` as they are. The formats are SPECs 7785197438 and 7785726600 on #3001.
- **The proof frames.** `scripts/tatooine-shots.mjs` shoots the world itself on the desktop's GPU. The 5090 "before" is PICTURE 7787431931: 3840 × 2160 Ultra, about 150 fps.

| Checked | |
| --- | --- |
| `src/tatooine` and `scripts/tatooine` tests | 200 |
| Rehearsed | a synthetic patch in the spec's layout, with light maps and 49 instances (48 placed, 1 unnamed left out) |
| Pictures | software GL framing here; the 5090's "after" was stopped when the owner moved the work to his desktop |

Left for the desktop:
- the escarpment's caprock reads rounded and fluted: stair-stepped rims in the region's height, the FINDING 7790869803;
- the 1 m canyon hero tile (`tatooine-hero-3750-3300`) is not yet taken in;
- the flat grey wedge at a frame's corner;
- the hardpan's mottling repeats at 100 m;
- the 5090 "after" frames: `node scripts/desktop/proof.mjs script --ref main --script tatooine-shots --args "VIEWS=reg1km@-500:3500:1000:40:-14,canyon100m@3000:-850:100:20:-6,ergwest2m@-10656:1320:2:-90:-2,ergeast2m@-10656:1320:2:80:-4,homestead2m@3000:3640:2:0:-2 PINS=low,sunset Q=ultra"`.
