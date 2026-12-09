# The attack sight, and stars the vaporiser can blow

## What was asked

The owner, 2026-12-09: “Make it so if we press b or something thats in the powers section the gui comes for the attack gui. Make pr and merge also make the planet destroyer affect suns as well and if it blows up a sun it affects the planets and if its a supermassive sun it blows up in a massive supernova. Use meshy for textures we don't have”

Then, mid-session: “Make the planet destruction adn the animation of the laser and shit better”

Then, seeing it: “mskr it look bettter it looks too polygony. Make all the weapons and abilities look good”

## What is missing today

- **No screen for the planet power.** B (or a tap on the power’s tile) used the power at once on whatever was under the nose and in range ([the planet powers’ design](2026-12-08-planet-powers-design.md)). Nothing said what it was locked on to, how far it was, or what the power would do to it; a press with nothing in range was a refusal and a line.
- **The vaporiser stopped at worlds.** A sun was out of reach of every power, and a star in the physics (`cataclysm/cosmos.js`) could only take worlds (a swallow, the tides): it never changed.
- **A beam that hid the view, and plain deaths.** The vaporiser’s flare at the nose was 0.7 map units across, nearly three ship lengths (a ship is 0.26), a green disc over half the screen from the chase camera a ship’s length behind it. The beam appeared at once, at full width; a world heated evenly all over and vanished; a world broken threw only small rock.
- **No textures for a dying star.** The map had a far supernova’s flash and a pulsar (`universe/supernova.js`), and nothing for a shock front seen up close or the nebula a supernova leaves.

## The design

### The attack sight (`cataclysm/sight.js`, tested; `AttackSight.jsx`; `play.js`)

B, or a tap on the planet power’s tile, in flight on the universe map, opens the sight; it is the power’s own screen, in the crew’s colour.

- **The mark**: four corners round what the power is locked on to (`markBox`: from where it is on the screen and how big it is drawn, never smaller than a finger, never past four fifths of the screen’s short side), with its name and how far under it. A big world’s corners can run past the screen’s edge; the middle is always on it. Red-orange where the power will break or boil it.
- **The card**, on the left at mid-height (clear of the top row, the cluster and the thumbs): the power and its uses or its clock, the target, what it is (`kindWords`: “Rock world”, “Icy moon”, “M-class star”, “Blue supergiant, O-class”), how far, and what the power will do (`verdict`: “Breaks apart”, “Boils away in 7 s”, “Goes nova in 10 s: its 5 worlds thrown”, “Supernova in 20 s: the whole system”). How far is the map’s own measure, from the camera to the place’s reach in ship-lengths (`reachOf`, `farWords`: `places/cards.js`’s `placeReach` and `nav.js`’s `shortDistance`), so the sight and the map’s tag on the same world say one number.
- **The presses** (`sightPress`): the first opens it, and the crew says so (`lines.js`’s `aim`, once in ninety seconds). The next (B, or Fire) uses the power on what it is locked on to, or with nothing in range or no use left is refused, the sight saying why. While a power is on, the card stays to show its run (a bar), and Fire names what B does then (“Throw”, “Let go”, “Stop the beam”; a payload in flight has none). Esc, or Cancel, shuts it; a power on goes on. It shuts itself when the power is done, the ship lands or leaves flight.
- **The writing**: `createSight().place(root, view)` writes the DOM only where what it shows changed (as `tile.js` does); `play.js` makes the view every frame. Nothing on a phone (Classic) or with motion reduced, as the powers.

### Stars (`cataclysm/stars.js`, pure, proved in `proofs/Proofs/Nova.lean`; `suns.js`, tested)

The vaporiser’s targets are its system’s sun as well as its worlds (`play.js`’s `targets`, from the expanse’s built stars). Held on a sun, the beam heats it for `starBoil` (the beam’s time on a world 40 across, times the star’s radius over 110, held between 1.2 and 2.5 times); let go early, it cools.

At full heat the star blows. A blue giant (class O or B, `isSuper`) goes supernova; any other star a nova.

- **The star gone**: no pull (`cosmos.js`’s `pullOf`), no swallow and no tides. Every world it held is let loose on the line it was going (it is not pulled round again), and each moon rides its planet.
- **The blast front** runs out from where the star was (`frontAt`: 900 a second for a nova, 1,800 for a supernova, out to 1.6 or 2.2 of the system’s reach). What it does to a world it passes goes by how far out the world is in the star’s own radii (`doomOf`), so a giant’s blast reaches as far into its system as a dwarf’s does into its own: inside 6 radii (10 for a supernova) the world boils away; inside 11 (16) it breaks; past that it is thrown outward (`blastKick`: hardest at the shatter line, falling as 1/d past it, less for a bigger world), cratered on the side that faced its star and left hot.
- **Kept**: the stars blown (the newest 16) in `tp:cosmos:<universe>`, with their worlds. A blast is not kept: a reload mid-blast keeps the star gone and its worlds where they were last saved.

### The beam, and a world’s death (`cataclysm/beam.js`, `sparks.js`, `rays.js`, `bursts.js`)

- **The beam** (`beam.js`, its pure parts tested): it lances out from the nose to the world’s face in 0.22 s, thin, with a bright head, then swells to its full width over 0.6 s (`lanceAt`, `chargeAt`, `beamWidths`: a ship-scaled width at the nose, the world’s radius times 0.04 at the world). A white core in a green sheath and a halo three times as wide; pulses run down it to the world, its width ripples; two ribbons of current twist round it (`helixAt`; one on the low tier). At the nose a flare 0.42 ship lengths across and a streak 1.8 across it. Where it hits, a hot spot from green-white through white to orange as the world heats, a glow round it, and sparks sprayed off the face that arc back down (70 a second at full heat).
- **The heat** (`rays.js`’s `HEAT_FRAG`): it spreads over the face from where the beam hits (or, for a world thrown by a blast, the side that faced its star), a molten pool at its heart, the cracks widest there; from 0.86 the whole world goes white and throbs, its glow swelling, before it boils away.
- **Sparks** (`sparks.js`, tested): one pool a user, each flying out, slowing, pulled back to a world’s middle where asked, cooling white to yellow to red to nothing; drawn as a streak along its flight, as long as the ground it covers in 0.07 s, with round ends, its width in the map’s units and never under a pixel and a half (round blobs, before, read as soft balls).
- **A world’s death** (`bursts.js`): a shock wave, a thin bright skin racing out to 6 or 7.5 radii; a world boiled away keeps its gas glowing ten seconds (out to 4.6 radii, short of the ship holding off it at about six) and throws 220 embers; a broken one throws 180 embers and nine great chunks (a tenth to a sixth of it across) that drift apart and glow along their breaks for ten seconds; an impact sprays sparks off the face. A world boiled by a star’s blast burns gold, not the beam’s green.

### What it looks and sounds like (`cataclysm/novae.js`, `near.js`, `discs.js`, `sounds.js`, `lines.js`)

- **Heating**: the star swells (to 1.28 times) and burns brighter (`near.js`’s `STAR_SWELL`), as does its light on its worlds.
- **The blow**: a flash, and a shock shell matching the physics front (`novae.js`: a sphere of a tiling plasma, white-hot to gold to red as it runs, its rim brightest, fading past three quarters of its reach) with a ring in the system’s plane; the ship shakes and booms as the front passes it. A supernova also fires the map’s far supernova (`universe/supernova.js`: the sky’s flash, the light on everything, a pulsar).
- **After**: the star is not drawn (near or as a disc) and gives a twentieth of its light; the nearest three gone stars leave a remnant nebula (three turning sprites of it, growing over fourteen seconds) round a heart (a blinking pulsar for a supernova).
- **Sound and lines**: `sounds.js`’s `nova` (a burst, two rumbles, a falling tone and a rush) and `sight` (three short tones); Rick’s `nova` and `supernova` lines.
- **Textures, made ahead** (Meshy text to image, `scripts/meshy-nova-textures.mjs`, its task ids in `scripts/meshy-nova-textures-tasks.json`): `nova-remnant` (a supernova remnant face-on, faded to black at its edge) and `nova-plasma` (a seamless greyscale plasma, cross-faded with a half-offset copy so it tiles), each 1,024 and 512 (`-sm`) WebP in `public/textures/universe/`, credited in `public/games/credits.json`. No call to Meshy at run time.

### Rounder, and each power its own look (the third ask)

What read as polygons: the rock a world throws was an 80- or 180-face lump, lit face by face from far off; a crater was a dark disc laid over the ground with a hard edge; an impact’s shock washed the whole face pale; the embers were round blobs; the glowing shells ended in a hard rim. Now:

- **The rock** (`glow.js`’s `createRocks`, tested; `bursts.js`, `rays.js`’s shards): the house stone (`lib/three/stone.js`’s `stone()`, its corners shared so the light runs round it), 1,280 faces from mid up and 500 on the low tier, each instance stretched its own way and seeded its own; a finer relief from the pixels (a noise height, its slope read off the screen; none on the low tier), lit from its star with a lit edge where the star is behind it; hot, it glows first along its veins and then all over, a haze of it round its edge. A world’s rock is greyed from its own colour (`near.js`’s `swatch`).
- **A crater** (`craters.js`): a bowl that shades the ground it is dug in, the world’s own colour showing through: a ragged lip, its wall lit on the side away from its star and dark on the near, a skirt of thrown rock, rays past it; its molten floor as before. Its cap has twice the segments.
- **An impact’s shock** (`bursts.js`’s `SHOCK_FRAG`): a ragged front and a fainter one after it; the face behind it only faintly lit in patches.
- **The glowing shells** (a world’s gas boiled off and its shock wave, `bursts.js`; the Force’s hold, `rays.js`; a star’s plasma, `novae.js`): brightest just inside their edge and nothing at the edge itself, so none ends on its sphere’s outline (seen filling the view, a hard rim showed the sphere’s sides, and the nova’s texture squeezed there into dots); a broken or boiled world’s ring is leant toward the eye, never a line drawn edge-on across the view; a boiled world’s rock is thrown orange-hot, not white.
- **The magnet** (`rays.js`): each arc a bolt split in halves five times (33 points), held straight near the RV (where the camera is close) and straying more toward the world, landing somewhere its own on the world’s near face, a fork off it, sparks thrown where it lands (a yellow pool of its own), a glow at the RV the ship’s size (sized first in map units, 2.2 across, it washed the whole view yellow).
- **The Force** (`rays.js`’s `HOLD_FRAG`): a swirl turning round the held world over its shimmer, and motes lifted off its whole face that fall back as they cool (a blue pool of its own, which the payload shares).
- **The payload**: a flare across its point and a halo, sparks shed behind it, its trail a hot core in a soft one.
- **The beam**: its tubes 36 sides round (20 on the low tier).
- **The ship powers on G and X** (`powerFx.js` and its node twin, alike: `scripts/twin-parity.mjs`): the death ray 32 sides round, the magnet’s rings 10 by 128, the bang’s shell 64 by 40; the skill tree’s weapons (`uniqueFx.js`): the seismic charge and the dark matter’s core and glow rounder, the Energon arc’s struts eight-sided; a torpedo’s ball (`ordnance.js`) 24 by 16.

### Meshy’s rock (the fourth ask)

The owner, through the coordinating session: “they have meshy for models and making detailed models and stuff instead of polygon stuff”; then, to this lane: “Yes do whatever is needed with meshy”. What the powers draw is light (beams, shells, sparks, bolts, flares), which no model stands for; the one thing built in code that a visitor sees up close is the rock a broken world throws. So:

- **Three shapes of a broken world** (`scripts/meshy-universe.mjs`’s `u-chunk`, `u-shard`, `u-slab`; a concept image each, then a textured model, 18 and 90 credits): a great chunk, its top the world’s cratered crust and its sides fresh breaks with layered strata; a long splintered shard; a torn slab of crust. Plain grey-brown, as the map greys them toward the world’s own colour and its shader puts in the heat, so none is baked into the maps. 1,600, 1,200 and 1,600 triangles, maps at 1,024 (the normal and metal-rough at 512), 234 to 289 KB each, into `public/models/universe/props/`. Not the asteroid the map has (`u-asteroid`): a world’s rock broken, not a potato of one.
- **Drawn as they were** (`glow.js`’s `createRocks`): a set’s rocks dealt round the shapes, one instanced draw a shape; each shape fitted to the stone’s bulk (the cube root of its box, its longest side at most 1.6), so a slab or a shard is a rock’s size. Its colour from its own map, its light and dark squeezed (a pale band of strata stays pale rock) and a third of its own hue kept; its relief from its normal map, through the frame its uvs make across the screen; its heat glowing first in its cracks (the darkest of its map) and in fine fractures, an fbm’s level line broken off by a coarser noise, so no vein runs in one loop round a face.
- **Fetched when wanted**: as the attack sight opens (`warmRocks`), about 0.8 MB, so a break seen is already Meshy’s; or as a rock is first drawn, if nothing warmed it. The stone is drawn till they’re in, for good where a file failed, and always on the low tier, which fetches nothing.
- **What was not made**: the payload is gone from the nose in a blink at 90 a second, a flare and a trail; the beam, the arcs, the hold and the shells are light. Han’s payload as a model was weighed and left.

## What is tested, and how it is checked

- `beam.test.js`: the lance, the charge, the widths, the helix, the spray only once it has reached, the flare the ship’s size; `sparks.test.js`: cooling, the way out, the pull back, the pool, each drawn as a streak from its place and speed; `glow.test.js`: the rock, round and seeded, hidden till placed, dealt round Meshy’s shapes, each asked for once as it’s first drawn, its model put in once it’s in (its maps on, its heat and seeds kept), the stone kept where it failed and on the low tier, a shape fitted to the stone’s bulk, the shapes warmed (none on the low tier); `novae.test.js`: the shell at the front, the remnant left and swelling.
- `sight.test.js`: the presses, the words, the mark’s box, the measure (the map’s), the writer; `stars.test.js`: the blast’s numbers; `suns.test.js`: heating and cooling, the nova and its event, the worlds loose and straight, the blast in order (boiled, broken, thrown and cratered), a supernova taking the whole system, nothing swallowed once gone, saved and loaded; `play.test.js`: the sight opened, shut and refused, shut after a power and on cancel, Rick’s beam blowing a sun, no other crew able to aim at one; `near.test.js`, `discs.test.js`: a heated star swelled, a gone one hidden.
- `proofs/Proofs/Nova.lean`: the front only runs outward and meets every world inside its reach, the doom only lightens outward, the reach covers the shatter line, the blow is positive and falls outward within its bound, the beam’s time is within its bounds and longer for a bigger star, a supernova’s numbers past a nova’s.
- `scripts/cataclysm-check.mjs`: each crew opens the sight, its mark and card on the screen (on a tablet the card clear of the thumbs and the HUD’s pieces: the cluster’s pieces, not the cluster, which on a touch screen is a layer over the whole screen), fires from it; the sight refuses when no use is left and shuts on Cancel; Rick’s beam on a sun till it goes nova and every world of it is thrown or blown apart.

## Not in scope

- A gone star’s speck in the far sky (`universe/sky/`, past the discs) still shines.
- A binary’s companions are untouched by the blast and stay drawn.
- Another pilot sees the star where the shared clock has it (as for a moved world: [the decision](../../decisions/2026-12-08-generated-worlds-leave-the-clock.md)).
