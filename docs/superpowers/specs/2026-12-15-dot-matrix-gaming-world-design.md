# Dot Matrix’s gaming world: the island grows into zones on Astra’s ground

## What was asked

The owner, relayed by the orchestrator session on 2026-12-15, answering the first plan’s questions:

- **The look:** Astra’s photoreal ground and sky for the whole world, and a retro district that keeps the four-green dither, with the giant Game Boy, the N64, the pipes, the ? blocks and the coins.
- **The zones:** fewer and deeper, each strongly inspired by its game’s genre: a frontier western, a Norse realm, a samurai field, a sci-fi battlefield (the homage to Battlefront 2017, the owner’s favourite) and the retro square. Minecraft stays at `/dot-matrix/minecraft`. A city in the style of a modern crime sandbox is left for later.
- **The line:** archetype, mood, mechanics and setting, yes. A specific character’s likeness or name, a logo, music, ripped assets or a real map, no.
- **The architecture:** `/dot-matrix` stays its own page and engine. Its ground is Astra’s `terrainHeight` read on the CPU through `src/lib/space/world.js`, at one fixed address over a patch about 3 km across, carved by the zones’ masks and drawn with the site’s photoreal ground materials, not Astra’s hosted renderer (99–120 s to come up in software GL). Everything new stays behind `?gaming=1` until the zones are whole.

## What is there today

`/dot-matrix` is an island of `W × H` tiles (`src/components/dotmatrix/rules.js`) drawn grey in Lambert by `scene.js` and turned into four greens by `dither.js`, the whole frame. It has no ground past its sea and nothing photoreal; the owner’s standing rules call it “undecided: ask before changing how they are drawn” (`docs/health/RULES.md`, “Photoreal”). The answer above decides it: photoreal outside the retro district, the dither inside it ([the decision](../../decisions/2026-12-15-dot-matrix-grows-zones-on-astras-ground.md)).

## Every zone is an original

Each zone is the site’s own place, inspired by a genre and nothing more. Its name, people, buildings, props, signs, factions, vehicles, layout, sounds and music are made for the site. Nothing is copied from a game: no character’s likeness or name, no logo or mark, no ripped mesh or texture, no recreated map, no soundtrack. The sci-fi battlefield is an homage in feel (a front line across open ground, command posts to hold, walkers and fighters overhead, a class picked at a post) with its own two sides, its own kit and its own ground. A model made with Meshy is asked for in the site’s own words, never by a franchise’s name (`docs/stack/assets-pipeline.md`, “Meshy’s settings”, and `scripts/lib/meshy-spec.mjs`, the floor every request goes through).

| zone | inspired by | its own |
| --- | --- | --- |
| the retro square | the handheld and the console of the 1990s | the island as it is, on a plaza, in the four greens |
| the battlefield | large-scale sci-fi infantry and vehicle battles | two sides of its own, command posts in a ruined valley, a crashed capital ship of its own design |
| the frontier | westerns | a dry creek town, a rail spur, mesas, a stage road |
| the Norse realm | Norse sagas | a fjord’s head, longhouses, a carved hall, standing stones |
| the samurai field | feudal Japan | a pampas-grass plain, a hill fort, a shrine, a farm village |

## The ground

One ground for the whole world, read from Astra and carved by the zones.

- **Where it is.** A pinned Astra address (a world with land, `landsOn`) and an anchor direction on it. Code pins both and a test holds them, so the ground never drifts.
- **How it is read.** `ground/patch.js` (pure, tested) maps a point `(x, z)` in metres in the page’s frame to a direction on the world (its tangent plane at the anchor, east along `x`, north along `-z`) and reads `heightOf(world, dir)`. The datum is the height at the anchor, so the origin stands at 0. The patch is 3,072 m square.
- **How it is carved.** Each zone hands the registry its masks: a plaza (a disc or a rounded box at a level, with a soft edge), its paths (polylines of a width) and its water (a river or a pond: a polyline or a disc and a depth). `ground/carve.js` (pure, tested) applies them in order: plazas level the ground to their height, paths smooth it along their line and a little under its neighbours, water cuts below the plaza and path heights. One river runs through the patch, from the Norse fjord to the battlefield’s valley.
- **What it costs.** Astra’s `terrainHeight` is noise on the CPU. The heights are sampled once into a grid (4 m near the zones, coarser at the edge) in a worker, cached for the visit, and the grid is what the walker, the drawing and the zones read (`heightAt(x, z)`, bilinear). The ground PR measures the sample time on the reference machine and on a tablet, and the budget is a load of under 3 s for the grid.
- **How it is drawn.** Chunks of the grid as meshes with the site’s photo scans (`src/lib/three/scans.js`: `grass`, `gravel`, `rock`, `sand`, `mud`, `snow`, Poly Haven, CC0), each with its colour, normal and ARM maps, blended by height, slope and the zones’ own masks (a path is gravel, a plaza what its zone says). Physically based (`MeshStandardMaterial`), lit by the shared picture (`joinPicture`), with shadows; no Lambert, no flat fill.

## The zones

A zone is a folder, `src/components/dotmatrix/zones/<zone>/`, that hands the registry one plain object:

```js
export default defineZone({
  id: 'frontier', name: 'Dry Creek',
  centre: [900, -400],                 // m, in the page's frame
  plaza: { shape: 'disc', radius: 180, level: 12, edge: 40 },
  paths: [{ points: [[900, -400], [400, -150], [0, 0]], width: 8 }],
  water: [],
  surface: { plaza: 'sand', path: 'gravel' },
  build: async (ctx) => ({ group, update(dt, state) {}, dispose() {} }),
});
```

`zones/registry.js` (pure, tested) holds every zone, checks they do not overlap, and answers `zoneAt(x, z)` (which zone a point is in, for the HUD and the music), `masksOf()` (what `carve.js` reads) and `surfaceAt(x, z)` (what the drawing paints). `build` is the only part that draws, and gets a context: the scene, the renderer’s tier, `heightAt`, the shared loaders. A zone loads when the walker comes within its reach and unloads when far, so the page holds one or two at a time.

## The retro district

The island moves onto the retro square’s plaza, at its size today, and keeps its rules (`rules.js`), its people and its sounds. The dither draws inside the district only: the district’s pixels are marked as the frame is drawn (a stencil, or the district’s own render target composited back), and `dither.js` reads that mark. A walker crossing its edge sees the four greens give way to the photoreal ground over a few metres.

## The order of work

1. This design and its decision (docs alone).
2. The ground and the registry: `ground/` and `zones/registry.js`, drawn behind `?gaming=1`, with an empty test zone; the API handed to the zones’ session.
3. The retro district moved onto its plaza, the dither inside it only.
4. The battlefield.
5. The frontier.
6. The Norse realm and the samurai field.

Each is one pull request, merged on green with a merge commit. The zones’ session builds 4 to 6 through the registry.

## What is tested, and how it is checked

- `ground/patch.test.js`: the pinned address and anchor, the datum at 0, the height is the same every run, a step of 1 m moves the height smoothly.
- `ground/carve.test.js`: a plaza is level inside its radius and unchanged past its edge; a path’s height is smooth along it; water stands below its banks.
- `zones/registry.test.js`: a zone without an id, a centre or a plaza is refused; two plazas that overlap are refused; `zoneAt` and `surfaceAt` at known points.
- In a browser: `/dot-matrix?gaming=1` on desktop and on a tablet by touch, screenshots before and after under `docs/superpowers/evidence/dotmatrix/`. Phones stay on the Classic site (`docs/health/RULES.md`, “Device support”); the gate is unchanged.

## Not in scope

The city sandbox (left for later). Minecraft, which keeps its own route. Online play in the new zones. Any change to `/dot-matrix` without `?gaming=1` before the zones are whole.
