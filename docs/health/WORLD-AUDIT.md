# The world audit: what every planet is held to

Every planet a visitor can land on is audited against this list before it is switched on, and again whenever it changes: a world Astra generates, a named world on Astra's ground (Star Wars, Rick and Morty and the rest), and a hand-made one. The owner, 2026-12-16: “Make sure the worlds are accurate and look really good and have assets for biomes and stuff about that worlds not just the ground remember the earth we made had so many good parts”. A world is not its ground: it is its ground, its biomes' own plants and rocks, its places, its people and its sky, each true to the world.

**The bar** is Earth C-137 as its walkable site has it (`src/components/rickmorty/planets/sites/cronenberg.js`): a paved street, lawns of real grass blades, the kit's trees, the owner's Smith house and car, a row of broken houses, the family where they belong, Cronenbergs roaming, a quest. A world drawn by Astra carries every part its walkable site, its landing (`universe/landings/landings.js`) or its place rows already have; Astra's ground replaces the hand-made ground, never what stands on it.

## The list

Section 0 is for a named world on Astra's ground; the rest is for every world. Each line is answered yes, or written down as a fault in the world's own file under `docs/superpowers/left/<area>/` with the lane that owns it.

### 0. Made on Astra (a named world)
- [ ] Its row is a file of its own, `src/lib/land/flight/named/<id>.js` (#2948), and the index is made by `node scripts/named-index.mjs`.
- [ ] Its base is chosen by hand and written with its numbers (star, radius, temperature, pressure), never a seed's luck ([the decision](../decisions/2026-12-15-a-named-world-is-an-authored-astra-world.md)).
- [ ] Its spot is on gentle dry land, the visitor's old origin (`afloat` only where the world is on water); its places are moved to gentle dry land, never deleted.
- [ ] What Astra cannot draw yet is in the row's `needs` and in a `left/` file; a world with a need stays off.
- [ ] The judge has run on it (`node scripts/astra-judge.mjs --only <id>`) with no high fault (`docs/superpowers/evidence/astra-judge/README.md`).
- [ ] Its tests pass (`namedSpec.test.js`, `worldStyles.test.js`, `named/index.test.js`). Its switch goes on alone, one pull request a world, with this list filled in, item by item, in the pull request's description: passed, or not yet and why.
- [ ] It has its guide page, its about line and its checklist row (`HANDOFF-universe.md`).

### 1. Accurate to its source
- [ ] Its reference is read first: the films' or the show's frames, the atlas entry (`rm-atlas`), the spec. What it is, said in a line.
- [ ] Its size, gravity, air, day, sea share and climate are the world's, not a borrowed base's (or the gap is written down).
- [ ] Its sky holds what the source shows: its sun or suns in their colour, its moons, rings, giant neighbours.
- [ ] Its landing spot is where its famous places are, on ground that reads as the world (dunes where it has dunes, mesas, ice, jungle).

### 2. Ground
- [ ] The relief reads as the world from orbit, from the air, low and on foot.
- [ ] Materials are native 4K PBR (colour, normal, roughness), in the reference's colours; no flat paint, no seams, no stretched maps.
- [ ] Water stands where the world has water, and nowhere it has none.

### 3. Biomes: their own assets
- [ ] Each biome the world has is dressed with its own plants, rocks and ground cover, chosen to match the reference: no mossy rocks on a desert, no pines on a jungle, no generic kit where the world has a look of its own.
- [ ] Cover holds at eye level (grass, scrub, litter), thins with slope and height, and changes at the biome's edge.
- [ ] A missing asset is sourced: Sketchfab first (matched in style, scale and look; link, author and licence recorded), else Meshy from reference pictures through the orchestrator's queue (credits said).

### 4. Places and landmarks
- [ ] Every place the site has for the world stands (the owner's models exactly as made, nothing replaced or restyled).
- [ ] Each is seated: on the ground, not floating, not buried, not in water, not on a slope it was not built for, at its true scale.
- [ ] Its landmarks are there (the gate, the palace, the street), and a settlement is dressed as one lives: roads, lamps, fences, vehicles, crates, signs.
- [ ] Nothing from another world stands on it (no Geonosian arena on Gazorpazorp).

### 5. Life
- [ ] Its people and creatures are there, doing things, where the source puts them (the living cast's hand-off).
- [ ] Its traffic and vehicles are its own.
- [ ] Its quests and missions still play on the new ground.

### 6. Light, sky and weather
- [ ] Everything standing is lit like the ground: no near-black models (a named world goes round its own star).
- [ ] The sky's colour, cloud and haze are the source's; the forecast's weather is drawn and fits the world.
- [ ] Day and night both read.

### 7. Style
- [ ] Photoreal, or its named art style (Rick and Morty keep their look on Astra, with PBR and real light), per `RULES.md`'s “Photoreal”.

### 8. Cost
- [ ] Low holds its budget on a supported tablet; Ultra is judged at 3,840 px.

### 9. Proof
- [ ] An old-and-new sheet at the same cameras: orbit, from the air, low, on foot, and each place close up; pushed to the lane's pictures branch and named in its line to the orchestrator.
- [ ] What it still lacks is in its own file under `left/`, a line a fault, each with its owning lane.
