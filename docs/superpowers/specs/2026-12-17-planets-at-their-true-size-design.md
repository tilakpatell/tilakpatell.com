# Planets at their true size beside true ships and stations: the design

**What was asked.** The owner, 2026-12-16: “sizing needs a fix overall for all thigns in the universe”; 2026-12-17: “make sure that whatever gets generated and stuff that things are to scale … that things all go through proper scaling and so it makes snese”. The space-stations lane (#3001, comment 7799067997) is growing the stations to their true size on his word (“Grow stations now”: an outpost about 1 km, a trading station 2.5 to 4 km, each home station about 4.5 km, a hub 8 km and more). They then stand as large as the planets they orbit, because nobody holds the planets’ true size. The orchestrator’s ruling (7800114809, point 3) gives the planets to the one-scale lane, as a design first. This is that design. Nothing in it is built.

## 1. What is wrong today, measured from the code

On `main`, people and ships are true on `MAP_METRE` (0.027 map units a metre, `src/data/hulls.js`). The bodies are not. From [the size audit](../evidence/real-galaxy/2026-12-16-size-audit.md) and `src/components/universe/sizes.js`:

| thing | drawn across | true across | short by |
| --- | --- | --- | --- |
| Earth (`milkyway.js` `EARTH_R` 86 u, radius) | 172 u, 6.4 km | 12,742 km | 2,000× |
| the Moon (`layout.js` `MOON`) | 78.6 u, 2.9 km | 3,475 km | 1,190× |
| a generated Earth-sized planet (`astraSystems.js`, 26 · r^0.6) | 52 u, 1.9 km | 12,742 km | 6,620× |
| the Sun (`starRadius(1)`) | 2,874 u, 106 km | 1,391,400 km | 13,100× |
| a home station, as the stations lane grows it | about 4.5 km | (made up: this is its true size) | 1 |
| Earth’s orbit (`EARTH_ORBIT`, radius) | 150,000 u, 5,556 km | 149.6 million km | 26,900× |

So a grown home station (4.5 km) would be 70 % of the Earth it orbits. A size-36 generated station (2.3 km) is already larger than a generated planet (1.9 km).

The precision the map has today: one camera, `PerspectiveCamera(FOV, 1, 0.08, 45000)` (`src/components/universe/scene.js:460`), with no camera-relative rendering on the map. The WebGPU path asks for a reversed 32-bit float depth (`src/runtime/webgpu.js`). Astra’s flight over a generated planet already works in metres, with its own origin (`docs/superpowers/specs/2026-12-16-one-planet-from-orbit-to-standing-design.md`).

## 2. The decision: true sizes, distances in a system at one tenth

Two ways were open:

- **(a) Honestly compressed bodies:** every body at one stated fraction of its size, for example 1/100. Earth would be 127 km across, 28 grown home stations wide. That is cheap: the far plane and the orbits scale by 100 and nothing else changes. But it breaks the owner’s rule (“one true scale”), and the gap reopens with every lane that grows something true: a hub station of 8 km beside a 127 km Earth still reads as a moon-sized hub.
- **(b) True bodies, compressed distance (recommended).** Every body at its true radius on `MAP_METRE`, as the audit’s rule says: “sizes of things are true … distance alone may be compressed, by one stated law, and the compression never changes how big a thing is drawn.”

**The law inside a system:** a body’s orbit is its true orbit × `K_SYSTEM`, with `K_SYSTEM = 1/10`. That is one number, stated in `sizes.js` beside `betweenSystems`, and it replaces `orbitOf`’s power of 0.6 for the bodies’ placement. The numbers on `MAP_METRE`:

| | true | at `K_SYSTEM` = 1/10 | map units |
| --- | --- | --- | --- |
| Earth, radius | 6,371 km | 6,371 km (true) | 172,017 |
| the Sun, radius | 695,700 km | 695,700 km (true) | 18.8 million |
| the Moon from Earth | 384,400 km | 38,440 km | 1.04 million |
| Earth from the Sun | 1 AU, 149.6 million km | 15 million km | 404 million |
| Neptune from the Sun | 30 AU | 450 million km | 12.1 billion |
| the Sun seen from Earth | 0.53° across | 5.3° across | |
| the Moon seen from Earth | 0.52° across | 5.2° across | |
| Mercury’s orbit, gap above the Sun’s surface | 57 million km | 5.1 million km | |

Why one tenth: at 1/30 the Sun and the Moon fill 16° of the sky; at 1/100 Mercury’s orbit falls inside the Sun. At 1/10 every orbit stays clear of its star, the sky reads as a larger version of the real one, and the trip between neighbours is a tenth of the real trip.

**Generated systems** take the same two laws: true radii from their own stars’ and planets’ data (`astraSystems.js` already holds `er`, Earth radii, and the star’s `r` in km), and orbits at `K_SYSTEM`. The made-up worlds (the fandom worlds, the Rick and Morty moons, the home stations’ worlds) are given a stated true radius: Earth’s, unless the world’s own fiction gives one. A world 5 to 6 km across today becomes a planet, and the stations then orbit it as stations orbit a planet.

**Between systems** nothing changes: `betweenSystems(lightYears)` and the jump keep their law, and the relayout (#3186) keeps its own (below).

## 3. What it breaks, and who holds each

| what | why | who |
| --- | --- | --- |
| **Precision.** | At 404 million u (Earth’s orbit) a 32-bit float steps 48 u, 1.8 km; at 12 billion u (Neptune) 1,430 u. The map must render camera-relative (positions held in 64-bit on the CPU, the world moved so the camera is at the origin each frame) with reversed float depth. Then near 0.08 and far 2 × 10¹⁰ hold together. | this lane, step 2 |
| **Orbits and placement** | `EARTH_ORBIT` (150,000) is smaller than Earth’s true radius (172,017): everything placed by `orbitOf` moves. That covers the home bodies, the belt (`ROCK_SCALE`), the home stations’ positions, the fandom worlds’ positions, the deep-space wonders near home, and `sizes.test.js`’s held outliers. | this lane, step 3, behind the switch |
| **Travel inside a system** | At the fastest boost in `HULLS` (890 m/s), Earth to Mars at 1/10 takes 2,400 hours. Inside a system a ship needs a drive whose speed grows with its distance from the nearest body (about 10⁷ m/s in open space falls to ship speeds near a body): about 13 minutes Earth to Mars at the top, less with a stated cap. How it flies is the ships lane’s (`HULLS`, `ship.js`, `nav.js`); this lane gives the distances. | ships, animations and effects |
| **Landing** | `ENTRY.fast` is 10 u/s (370 m/s) through an atmosphere drawn 86 u deep. At true size the air is 100 km, 2,700 u, deep. The dive hands the ship to the planet’s own flight (Astra, in metres) at an altitude, not at a sphere’s skin. The hand-over seam is `one-planet-from-orbit-to-standing` §1.4: at true size, map and flight agree on the radius, so the seam gets smaller. | the planet lanes (Tatooine and Astra’s pipeline), with this lane’s radius |
| **The map view** (`mapEye`, `farStars.js`, `fit.js`) | At true size a planet is a pixel from its neighbours’ orbits. The map shows the system schematically: markers at true direction, bodies drawn at a stated minimum size on the map alone, labelled as such. `fit.js`, which grows worlds past the biggest ship, goes away. | this lane, step 5 |
| **The sky and light** (`lib/space/apparent.js`, `sky/`) | The Sun becomes 5.3° from Earth, the Moon 5.2°. Brightness falls off with the compressed distance, and the angular sizes are now real geometry, no longer an apparent-size table. | Houdini space |
| **The relayout** (#3186, the island law, step 1) | It lays systems out between each other; this design changes what is inside one. The two meet at a system’s radius: at 1/10 the home system is 12.1 billion u to Neptune, against a sector of 120,000 u today. #3186 must give a system room for its radius, or the jump must start from the system’s edge. To agree on #3001 before step 3. | the relayout’s lane |
| **Drawing a planet near a ship** | A sphere of 172,017 u radius cannot be one mesh at a ship’s scale. Near a body the map hands the body to the planet’s own drawing (Astra’s, already in metres), and far away keeps today’s baked sphere. | the planet lanes |

## 4. The order, each step behind `?scale=true` (and its setting) until the last

1. **One law for the bodies, still compressed** (audit outlier 3): generated planets and stars on `bodyRadius`/`starRadius` as home’s are. A generated Earth goes from 52 u to 172 u, a generated Sun from 330 u to 2,874 u. Small, testable in `sizes.test.js`, and it closes the 3.3× and 8.7× seams first. No switch: it changes nothing the rule disputes.
2. **Precision, measured before anything moves:** camera-relative rendering and reversed depth on the map, behind the switch. The proof is a ship 0.94 u long parked 1,000 u above a 172,017 u sphere at 404 million u from the origin: no jitter, no depth fighting, measured on the frame.
3. **True radii, orbits at `K_SYSTEM`** for the home system, behind the switch. `sizes.js` gains `K_SYSTEM` and `inSystem(trueMetres)`, `sizes.test.js` turns its held outliers 2 and 3 into true rows, and the scale gate (`scripts/scale-check.mjs`) gains the bodies’ rows (planet radius ±1 %).
4. **The in-system drive** (ships lane), against step 3’s distances.
5. **The map view made schematic**; `fit.js` retired.
6. **Generated systems** on the same two laws.
7. **The landing hand-over at altitude** (planet lanes).
8. **The switch on for everyone**, once 2 to 7 are on `main` and a side-by-side of the home system with it off and on is posted for the owner.

Stations grow now (the stations lane’s ruling) and stay true through all of it. Until step 3 lands, a grown station beside today’s small planets is a known outlier, listed in the gate’s known failures, not a reason to shrink it.

## 5. What is tested and how it is checked

`sizes.test.js` holds every body’s row true under the switch (radius from its data, within 1 %) and every orbit clear of its star by at least the star’s radius. `scripts/scale-check.mjs` gains the bodies as stated rows. The precision proof (step 2) is a frame and a measured jitter in pixels. The side-by-side (step 8) is the owner’s.

**Not in scope:** the space between systems (`betweenSystems`, the jump, #3186’s law), nebulae and galaxies (deep space’s law), and how a planet’s ground is drawn (the planet lanes).
