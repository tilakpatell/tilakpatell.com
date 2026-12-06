# No two generated planets alike

Lane P1 of the coordinated round of 2026-12-05. The owner: “make it even better it needs work and flying and uniqueness of planets and improving the cargo collection and materials etc”, and earlier “I want everything to be high quality”.

## What was wrong

Measured on `main` at `1202ca53` with the two contact sheets (`docs/superpowers/evidence/planets-unique/`):

- **On the ground** every generated planet of a family wore one galaxy world’s biomes (Hoth’s for every ice world, Endor’s for every forest), laid over the same climate noise at the same size, so a 3 km square was often one colour from edge to edge. Each family drew its land from two to five of the eight kinds, at one size each. A forest stood one of four green trees, evenly everywhere; nothing grew low.
- **From space** rock worlds were plain balls in brown, mauve or olive that looked like their own moons; ice worlds were near white; forest worlds were mostly a navy sea under white cloud, every forest’s sea one colour.

## The design

Only how a planet looks changes. Its id, name, place, system, orbit and type, the fifty’s specs (`ROSTER_LOCK`), the generator’s fingerprint and the streams `traits.js` reads (`poiKinds`, `weather`, `exotic`) stay as they are.

### Its land

- `lib/space/variety.js`: every family wears most of the eight kinds (an ice world may be canyons or a snow erg, a forest world a canyonland), its own the likeliest; an ocean world stays 60 to 82 % sea whatever its kind. A new `character.scale` (0.65 to 1.5), drawn after the old four, stands the kind’s shapes that much wider (`characters.js`’s `groundOf`, its marks’ fade with them). A forest world’s sea is its own (teal to deep blue).
- `lib/land/flight/biomeSets.js`: a pool of biomes a family, their ids the galaxy worlds’ (so life and occurrence rows that keep to a biome still find it) and a few of their own. A planet takes one ground and three to six others, each moved in the climate, sized, raised or lowered, and given a `lean`: the palette slot it leans toward, how far, and that colour turned round the wheel. `settleLeans` pushes each lean until its ground stands 16 bytes clear of the world’s ground. The climate is its own too: its frequency, its stretch, and a patchwork 900 m to 3 km across (`climate.patch`, `sphereField.js`), so its biomes break up where you land.

### What grows

- A forest stands one of 23 trees from five of the kit’s families (giant pine, tall thick, common, pine, birch), each at its family’s height, recoloured to the planet’s crown (`floraLook.js`). The cherry blossoms and the twisted trees are left out: half again a giant pine’s triangles at their middle distance, which the first measure showed on the ground.
- Its trees keep to its wooded biomes and stand one in eight elsewhere (a clutter row’s `where`, each biome’s share, read by `leafMesh.js`): groves and open country, never a forest world bare where you land.
- A vegetated world grows one low plant (`COVER_KIT`, `plant.glb`’s: one material, one draw a level), in the debris’ row, as thick as its flora, off bare ground, recoloured to a lighter crown; none where fewer than 15 a square kilometre would grow, a pool drawn for a handful. Only from a file the flight’s pack already holds.

### From space

`planetLook.js`, within the shader families and flags it had (no new shader variant, no more triangles): a rock world’s or moon’s seas are a colour of their own and always show on a rock world; its highlands its accent’s. An ice world’s snow is tinted toward its own hue, its bare ice and cracks drawn per planet. A lush world’s caps are broad on a third of them; the cloud deck of a lush or ice world is three quarters of its ground’s from space, so its land shows.

## Checked

`biomeSets.test.js` (the pools, the draw, the leans and their gap on every generated planet), `landmarkTables.test.js` (the trees’ families, heights and triangles; the cover), `floraLook.test.js`, `biomeTint.test.js` (two biomes apart on every forest) and the rest of `lib/land` and `lib/space`. By eye: both sheets, 24 planets and four whole systems, before and after. Draw calls and triangles on five planets’ ground at mid and high (`scripts/flight-sky-shot.mjs`), in the evidence’s README.

## Not in scope

Night lights on a living world from space (a new shader term in `galaxy/bodyShaders.js`, the galaxy’s); the wonders’ formations (the flying lane’s); rivers in the valleys; a sibling guarantee past eight planets a system.
