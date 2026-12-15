# Hand-off: a generated planet seen from space

A lane of the photoreal push: a generated planet from the far map down to the moment the flight’s ground takes over, held against Astra (`tilakpatell/astra-universe`) as the baseline. Its files are `src/components/galaxy/bodies.js`, `astraOrbit.js`, `astraShell.js` and `astraGiantDeck.js`, `src/lib/land/flight/orbitMapSize.js`, `src/components/expanse/flight/astraGiant.js` and the orbit map’s row of `src/components/universe/budget.js`. Today every level wears the Astra orbit shading with maps of its own size; the resolution, the air, the giants’ pressure cells and a system’s own shadows are still as the audit found them.

## The designs

- `specs/2026-12-14-orbit-planets-design.md`: what was asked, the audit against Astra checked line by line, and the work by pull request.
- `../decisions/2026-12-14-the-universe-is-photoreal.md`: the rule this lane serves.
- `../decisions/2026-12-14-astra-planet-fields.md`: one elevation field for flight, collision and orbit, which is why the orbit view bakes more instead of marching every pixel.
- `../decisions/2026-12-14-native-texture-detail.md`: how a level’s texture size is chosen.
- `evidence/orbit-planet/README.md`: the before and after pictures’ rows.

## Landed

What has landed here is recorded in [`landed/galaxy.md`](landed/galaxy.md), an entry a change, the newest at its end: search it for a file or a name rather than read it whole. A session that lands work here moves its line from “Left” to the end of that record, in the same pull request.

## Left

- **One to one with Astra first.** The owner’s rule of 2026-12-14 (below) puts everything else here on hold until a route is chosen: nothing Astra does not have is added, and nothing of Astra’s is restyled. What is known: a site row has no Astra address and is not Astra’s world for the same seed (`node scripts/astra-seed-compare.mjs`, correlation of heights about 0; `evidence/orbit-planet/README.md`), and the same profile is a different picture in Astra’s own renderer (`node scripts/orbit-planet-astra-side.mjs`). Astra ships its height field for the CPU (`terrainHeight`), so an identical field is to hand; saved landings and landmarks placed on the site’s field would move with it. Paused for the route: the bigger bake and its tile, the height shadows, and all of “Past Astra”.
- **The hosted orbit view.** Astra’s orbit program draws on a renderer it did not make (`node scripts/astra-hosted-orbit.mjs --astra <an Astra checkout>`; it draws from Astra’s renderer as the site has it, `src/astra/`, its pictures still from a checkout: [the stack page](../stack/astra.md); the host page is `scripts/astra-host/`; `evidence/orbit-planet/README.md` has the triptych and the run’s numbers). Next: a new folder beside the flight (astra, under the expanse’s components) shows a literal Astra address from a free camera behind a flag, on the runtime’s renderer and through the map’s post chain (Astra maps tone itself: the chain must not do it twice). Open and unanswered: siblings and rings are drawn inside Astra’s pass, so the site’s moons and ring discs would double them; a second sun has no place in Astra’s program; what the software-GL checks draw for a hosted body.
- **The hosted ground: Astra draws a generated planet, the site plays on it** ([the design](specs/2026-12-14-astra-draws-the-site-plays-design.md), five parts; [behind one switch](../decisions/2026-12-15-generated-worlds-are-astras-behind-one-switch.md)). In, behind `ASTRA_WORLDS` (off; `?astra=1` shows it): a generated world is Astra’s at its address (`src/lib/space/world.js`), its spec Astra’s alone (`lib/land/flight/astraSpec.js`), its ground Astra’s height (`hosted.js`), and Astra draws it on the flight’s renderer from the site’s camera with the site’s things in the same frame (`components/expanse/flight/hosted/`). Left, in order: the switch on together with the map’s systems from Astra (the real-galaxy lane), the old generator and its tests removed then, stored old-generator data versioned and remade, the old-address and saves test; Astra’s ground program built in steps so the descent’s progress never stalls 20 s (the planet-flight lane’s readiness contract), measured on Low and High; nothing floats or phases through on the hosted ground; part 5, the hosted leg of `scripts/astra-parity.mjs`. Open: the sea (Astra’s height is its datum over water), tides, rogue worlds’ Astra addresses, and every frame time on a real chip.
- **Resolution.** `orbitMapSize.js` still gives Low and Mid 256 × 128 and High and Ultra 2048 × 1024 with 4096 × 2048 only at 750 pixels. Wanted: 1024 × 512, 2048 × 1024, 4096 × 2048 and 8192 × 4096 by level, a finer tile baked round the point under the camera (`src/lib/land/flight/orbitMaps.js` and its worker), the relief kept as height so ridges shadow the terminator, and a rounder limb. `src/lib/land/flight/orbitMap.js` is also changed by pull request #2438: add to it, and merge after it.
- **The air.** The shell is 7 steps, 14 on Ultra (`bodies.js`’s `createAtmosphere`, `src/lib/three/atmosphere.js`); the cloud column 3 samples, 6 on High and Ultra. Astra’s is three ordered intervals, 9 to 42 samples from orbit (its air.js). Wanted: that march, with a terminator, a limb and a twilight band.
- **Giants.** Astra’s 7 pressure cells (its terrain.js, `trGas`) are not in `astraGiantDeck.js`, which has the 4 storm tracks; `astraGiant.js`’s `gasSteps` is 8, 13, 21 and 29.
- **A system’s own shadows.** Up to 5 siblings on each other with a penumbra, the ring’s shadow on its planet, the planet’s on its rings, inside the orbit shader. The traced light keeps the Universe map’s shadows (pull request #2451, under `src/lib/three/light/`): agree with that lane before a generated planet is darkened twice.
- **Past Astra**, each proposed to the owner before it is built: city lights on the night side of inhabited worlds, lightning in storm systems from orbit, aurora ovals.
- **The shot rig.** `scripts/orbit-planet-shots.mjs` hides the HUD but for one panel that holds a canvas of its own, keeps the ship in the frame (the camera is its chase camera) and does not stop the clock, so a world turns between a before and an after. Mark the map’s canvas and hide everything else, find the hook that hides the ship, and freeze the clock.
- **A real chip.** Nothing here has a frame time: the pictures are software GL’s. The 25 MB erosion master on High, the 8 MB and 2 MB tiles on Mid and Low, and every later size want a look on an M-series Mac, an RTX card and a supported tablet.
- **The node renderer.** `src/components/galaxy/nodes/bodies.js` takes the same maps and has none of the Astra orbit shading.

## Checks

- `npx vitest run src/components/galaxy/astraOrbit.test.js src/components/galaxy/bodies.test.js`: each level’s maps, one program for every level, what a body compiles.
- `node scripts/astra-assets.mjs`: every Astra map’s size, bytes, fingerprint and seams.
- `node scripts/astra-seed-compare.mjs --astra <an Astra checkout>`: the site’s height field against Astra’s for the same seed, a line a row type; 1 would be the same world.
- `node scripts/orbit-planet-astra-side.mjs`: the rig’s three worlds’ profiles drawn by Astra’s bundled build, to set beside the site’s pictures.
- `node scripts/astra-hosted-orbit.mjs --astra <an Astra checkout>`: Astra’s orbit program on a host’s renderer; it fails on a page error, a frame not drawn, or a renderer not given back as it was lent.
- `node scripts/orbit-planet-shots.mjs --quality high` and `--quality low`: a rocky world, an ocean world and a giant, each filling the frame and at half phase, with their rows; `--probe` lists the worlds it finds.

## The owner’s rules

- 2026-12-14: “fix all of those gaps so it matches astra and goes beyond. Astra is baseline we want it tobe even better ventually”.
- 2026-12-14: “All textures in the universe should be high res … Also the generated planets”.
- 2026-12-14: “Also the generated planets 1:1 to astra first then we will differentiate”: the same seed gives the same world and the same picture as Astra’s, from orbit to the ground, before anything is added or restyled.
- 2026-12-14: “Give low everything too just make it work … just increase performance or lower draw distance etc”: Low and Mid get the same features sized by resolution, never a stand-in or a missing one.
