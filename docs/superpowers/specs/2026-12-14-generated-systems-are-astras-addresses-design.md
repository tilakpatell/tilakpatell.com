# A generated system is Astra’s, address for address

2026-12-14. The owner, after [the map as the real Milky Way](2026-12-14-the-map-is-the-real-milky-way-design.md) was written: “Okay make everything on astra level for the worlds (EXACTLY FOR BASELINE unless its better)”, and earlier the same day, “the generated planets 1:1 to astra first then we will differentiate” and “Dont do custom planets yet”. The baseline is Astra at commit `a9405ee`, the revision `scripts/astra-explorer.mjs` pins.

This page answers part 6 of that design (“Generated planets”) and two of its smaller points. The rest of it stands: the frame, the scale of 20,000,000 map units to the parsec, the law inside a system, the home system, the placement table, the Maw, the rule of size.

## What is wrong with part 6

Part 6 invented a rule of its own: a sector a six-parsec cube, its hosts the catalogue stars in the cube that nobody knows, the rest made up under three rules that kept them from contradicting the catalogue. Astra already has a rule, and the order is to take Astra’s exactly. Astra’s is also better in the way that matters here: every catalogue star is a place, not only the ones in a list, and every star seen in the sky near the ship is a place with a stable address.

## Astra’s four kinds of system

From Astra’s code (`src/catalog.js`, `src/expedition.js`, `src/generate.js`, `src/fieldstars.js`):

| Astra’s address | what it is | its place | its sun | its planets |
| --- | --- | --- | --- | --- |
| `h<id>` | one of the 109,400 HYG catalogue stars | the catalogue’s, measured | radius and temperature from its magnitude and colour index (`catalog.js:207`) | the NASA Exoplanet Archive’s, where the star is a known host (`linkHosts`, `catalog.js:152`: 6,449 planets); otherwise a generated disc, `c1:h<id>:<planet>[:<moon>]` (`generate.js:284`, `expedition.js:27`) |
| `t<host>` | an archive host with no HYG row | the archive’s | the archive’s | the archive’s, their orbits completed where a number is missing (`completeOrbits`, `catalog.js:103`) |
| `s1:mw:<x>:<y>:<z>:<i>` | a field star: one of 384 in a 40-parsec cell | in its cell, by the cell’s hash (`fieldstars.js:27`), the same arithmetic the sky’s neighbour stars are drawn by (`skyfield.js:62`) | magnitude, colour and class by the hash | a generated disc (`customDisk`, `generate.js:287`) |
| `u1:mw:<n>` | a numbered system of the Galaxy, one of 10¹¹, reached by number, next, previous or random (`expedition.js:182`) | on the Galaxy’s arms by the hash (`generatedCenter`, `generate.js:41`) | mass from an initial mass function, the rest from it (`generate.js:72`) | a generated disc of 3 to 9 planets with moons (`formDisk`, `generate.js:304`); system 0 is Asterin, hand-tuned |

So “generated planets are ones that we dont really know or care about in our real galaxy … if they generate more we can make it up” is already Astra’s shape: a catalogue star nobody has found planets round gets a generated disc at its true place under its true sun; the stars the catalogue never saw are the field stars and the numbered systems.

## The design

### 1. The site’s generated place is Astra’s address

A generated system on the Universe map is named by Astra’s address, unchanged: `h<id>`, `t<host>`, `s1:mw:<x>:<y>:<z>:<i>`, `u1:mw:<n>`, and a world in it by Astra’s suffix (`:<planet>`, `:<planet>:<moon>`, or `c1:h<id>:<planet>` for a catalogue star’s generated disc). The world at an address is the world Astra makes at it: the same star, the same count of planets, the same orbits, masses, radii, climates, moons and names, because it is made by Astra’s own code.

- **The code is ported, not re-derived.** `src/lib/space/astra/` takes `generate.js` (the streams, `generatedCenter`, the star, `formDisk`, `customDisk`, the moons), `fieldstars.js` (`resident`), the catalogue’s registration and `linkHosts`, `completeOrbits` and `stellarMass` from `catalog.js`, `elements.js` and `worlds.js`’s characterisation, each file named with its Astra line in a comment. `src/lib/space/astra.js` already carries Astra’s climate and bulk properties for a row; the port sits beside it. What draws a world (the orbit lane’s and the ground’s) reads the same rows.
- **The data is the bundled copy.** `public/astra/explorer/assets/hyg.bin` and `exoplanets.bin` are Astra’s own files at the pinned revision, already in the repository. Nothing is fetched and no second copy is written. `scripts/real-hosts.mjs` (this lane’s, new) only cuts from them the small tables the map needs before the whole catalogue is loaded: the named hosts of the placement table, and an index by 40-parsec cell so the stars near the ship are found without reading 109,400 rows.
- **The frame.** Astra’s scene is equatorial with its axes turned (`vec`, `catalog.js:9`: x to right ascension 0, y to the north pole, −z to right ascension 90°), in kilometres. A place leaves the port as parsecs in the catalogue’s plate frame through `milkyway.js`’s matrix, then `mapOf`. The port’s tests hold a system’s place, star and every planet equal to Astra’s for a fixed list of addresses of each kind, read from the bundled explorer’s own build.

### 2. How the site’s seeds map onto Astra’s addresses

Today a generated place is `E:sx,sz[,sy]:<system>[:<planet>[:<moon>]]` (`src/lib/space/address.js`): a sector of 120,000 map units, its systems laid by `expanse/gen/sector.js` and `space.js` from `hash64('tilakverse', 'sector', sx, sz)`. Saves, links, the multiplayer roster and the charted places hold those ids.

- **New places take Astra’s address** and nothing else. The site’s own seed (`expanse/gen/seed.js`’s `UNIVERSE_SEED`) no longer makes a star, a planet or a moon; it still seeds what Astra has no word for (the cast, the cargo, the docks, the events), keyed by the Astra address in place of the `E:` id.
- **An old id still resolves, to one Astra system, for ever**: `E:sx,sz,sy:i` is the numbered system `u1:mw:<n>` with `n = 1 + i + 1024 × (zig(sx) + 512 × zig(sz) + 512² × zig(sy))`, `zig` folding a signed sector number onto the naturals (0, −1, 1, −2 … to 0, 1, 2, 3 …). It is one to one for every system number under 1,024 (the family systems’ 801 to 812 among them) in every sector within 256 of the origin across and 16 up or down, and stays under 2³³, inside the 10¹¹ systems Astra’s browser reaches (`expedition.js:182`); an id outside that is no place, as a malformed one is today. System 0, Asterin, is left for the opening. An old planet or moon index past what Astra’s system holds resolves to the system. The world an old save finds there is Astra’s, not the one it left: the order is that the generated worlds are Astra’s, and a pilot keeps the visit, the name on the chart and what was earned.
- **A sector becomes Astra’s 40-parsec cell.** The address grid the chart, the roster and the jurisdiction read (`sectorAt`, `sectorKey`) is restated on the cell of `fieldstars.js`: `SECTOR` is 40 parsecs, 800,000,000 map units, and a sector key names the same cell an `s1:` address does. This replaces the six parsecs of the first design; `milkyway.js` does not yet carry a sector’s size, and takes this one.
- **The orbit lane has the same question open** (the planets from orbit): the answer for it is the same table. A world drawn from orbit is looked up by its Astra address, and its seed for Astra’s streams is the address string itself (`stream(id + '/disk')` and the rest, `generate.js:13`).

### 3. How a system is found

As Astra, and with the site’s nav map:

- **The star in the sky is the place.** A catalogue star and a field star are picked by pointing (Astra’s `picker.js:86`, `fieldPick`), on every level: Astra gates neither by quality, and the audit found the site drops both on Mid and Low. The star field lane holds the draw; this lane hands it the addresses.
- **The nav map’s search** finds a catalogue star by its name or number and a numbered system by its number, and offers next, previous and random, as Astra’s browser does (`expedition.js:203`). The search row is the deep-space lane’s.
- **Travel** is as the first design has it: the jump, its length by `jumpSeconds`.

### 4. Real time

Astra’s planets stand where the JPL elements put them at the session’s date, and the date runs at a rate from 0 to 2,592,000 times (a month a second; `nav.js:11`). The first design stood the planets still for the UTC day. Astra-exact is: the home system’s planets, and a generated system’s on their own orbits (`updateGenerated`), move with a clock the pilot can run. On a shared map every pilot must see one sky, so the default rate is 1 (real time, from the shared clock the worlds already go round on), and the rate control is offered only where a pilot is alone; whether a party’s leader may run it for all is left to the multiplayer hand-off.

### 5. What this changes in the first design’s order

Pull requests 1 and 2 stand (the page; the frame and the table, nothing drawn). Pull request 8 (“`SECTOR` at 6 parsecs and the generated hosts”) becomes three, and moves ahead of the custom worlds, which are on hold:

1. `src/lib/space/astra/`: the port of the four address kinds with its tests against the bundled build. Nothing drawn.
2. `scripts/real-hosts.mjs` and the cell index; the old-id map of part 2 with its tests (one to one, under 2³³).
3. The generator’s swap: `expanse/gen/` reads the port; `SECTOR` at 40 parsecs; the fingerprint re-taken against Astra’s rows; pairs beside the bundled explorer at the same address, High and Low.

The custom worlds’ move (pull request 5) waits for the owner’s word; their rows stay in `realPlaces.js`, and nothing drawn on them changes.

## Questions for the owner

Two the first design answered without asking, stated plainly here:

1. **The Rick and Morty pocket leaves the galaxy’s drawn space.** The first design moves the Curve’s pocket (the Citadel, its sun, the ten moons, the portal’s far end) out of the Milky Way’s space: it is another universe, reached only by the portal, and from inside the galaxy nothing of it is seen. Default: yes. The other way keeps it as a walled region inside the Milky Way, which no real place answers to.
2. **An old save’s generated world changes.** Under part 2 an old `E:` address still opens a system, but the system is Astra’s, with different planets. Default: accept it, keeping the visit, the chart’s name and the earnings. The other way keeps the site’s old generator alive beside Astra’s for old addresses only, which is two generators for ever.

And one this page raises: **the rate of time** on a shared map (part 4). Default: real time for all, the control only when alone.

## What is tested, and how it is checked

- The port: for a fixed list of addresses of each kind, the star and every planet and moon equal Astra’s to the last digit a double holds (the expected rows taken once from the pinned revision by a script that runs Astra’s own modules, and committed).
- The old-id map: one to one over the stated range, never 0, under 2³³; a malformed id is no place.
- The cell index against a full read of `hyg.bin`.
- The fingerprint, re-taken, and the rule that no generated star or planet comes from the site’s own seed.
- In a browser: the same address on the site and in `/astra/explorer`, side by side, High and Low.

## Not in scope

How a world is drawn (the route study and the planets’ lanes); the custom worlds; the star field’s draw and its levels (its lane); the search row (the deep-space lane).
