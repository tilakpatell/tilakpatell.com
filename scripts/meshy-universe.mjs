// The universe map's props, made with Meshy (meshy.ai, the site owner's
// account) in place of the shapes built in code that stood for them: the
// loose cargo (ore, ice, a canister, a crystal cluster), a crashed ship's
// torn hull, the meteors and the asteroid fields, the mines, and lane 4a's
// things in space (a beacon, a relay, an outpost, a mining rig, a comet, a
// hauler, a derelict, a herd's creature), and the rock a broken world throws
// (a chunk, a shard, a slab: cataclysm/glow.js draws them in its own shader,
// so the map doesn't fit them as it does the rest). Each is drawn from words first, a
// concept image, then a textured model from it, by
// scripts/meshy-galaxy-buildings.mjs in its format (that script's header has
// the fields), into public/models/universe/props/<kind>.glb, a metre across;
// the map fits each to the shape it stands in for (universe/meshyProps.js), so
// the size here is only the file's. Their tasks go in
// scripts/meshy-universe-tasks.json (MESHY_TASKS).
//
//   MESHY_TASKS=scripts/meshy-universe-tasks.json MESHY_REVIEW=lab/meshy/universe node scripts/meshy-galaxy-buildings.mjs <step> <kind …>
//
// A prop is drawn many times over (a field's rocks, a drift of cargo), so
// its triangles are few and its maps small; none has a light copy (lod:
// false), as each is a single small file the map draws as an instanced mesh.

const LOOK = 'Highly detailed realistic 3D game asset for a space game, sharp physically based textures, believable worn materials.';
const SHOT = 'The whole object in frame, three-quarter view, isolated on a plain light grey background, evenly lit, no text, no ground, no shadow, no stars.';
const prop = (prompt, tris, more = {}) => ({ prompt, look: LOOK, shot: SHOT, metres: 1, along: 'w', tris, tex: 1024, split: true, lod: false, ...more, out: `models/universe/props/${more.name}.glb` });
const named = (o) => Object.fromEntries(Object.entries(o).map(([name, [prompt, tris, more]]) => [`u-${name}`, prop(prompt, tris, { ...more, name })]));

// (a cut of one already made, light, for where it's drawn by the hundred: the same entry, its
// tasks the made one's, copied into the tasks file, so nothing is paid for it again)
const light = (from, tris) => ({ ...from, tris, tex: 512, out: from.out.replace('.glb', 'lo.glb') });

export const BUILDINGS = named({
  // the loose cargo (cargo/pieces.js), flown right up to
  ore: ['A fist-sized chunk of raw metal ore broken off an asteroid: rough dark grey-brown rock with thick veins and nuggets of glinting gold and copper metal running through it, chipped sharp fracture faces, a pitted surface.', 3000],
  ice: ['A broken chunk of frozen comet ice: translucent pale blue-white glacial ice with clean fractured faces and sharp edges, frosted rough patches, fine cracks and trapped air bubbles inside, a little dark grit frozen into it.', 2500],
  canister: [
    'A rugged sci-fi cargo canister for hauling in space: a stout cylinder of off-white painted metal with chamfered end caps, raised reinforcing ribs near each end, recessed grab handles, a glowing amber band of light panels round its middle, worn chipped paint, yellow-and-black hazard stripes and small stencilled markings.',
    4000,
  ],
  crystal: [
    'A cluster of glowing violet and lilac crystals: five long six-sided crystal prisms with pointed tips of different lengths, growing out of a small chunk of dark rock, translucent, lit from inside, brightest toward their tips.',
    3000,
  ],
  // a crashed ship's torn hull (crash.js's plates) and a field of battle debris (things/shapes.js)
  plate: ['A torn piece of a spaceship hull: a curved, bent plate of grey painted armour metal with panel lines and rivets, ripped jagged edges scorched black, a few broken struts and cut cables hanging off its back.', 1500],
  // the meteors (meteors.js), the asteroid fields and a rig's rock (things/shapes.js), the belts' and siege's debris
  asteroid: ['A small asteroid: a lumpy potato-shaped space rock of dark grey-brown stone covered in impact craters of different sizes, cracks, ridges and a few loose boulders, dusty regolith.', 2500],
  comet: ['A comet nucleus: a dark irregular peanut-shaped body of dirty ice and black dust, patches of bright white frost in its hollows, a cracked porous crust.', 3000],
  // the mines (mines.js): its lamps stay the map's own
  mine: ['A floating space mine: a heavy dark gunmetal sphere covered evenly in short conical contact spikes, armoured panel seams, small red warning lights, scuffed paint with faded yellow hazard markings.', 3000],
  // lane 4a's things in space (things/shapes.js): their glows stay the map's own
  beacon: [
    'A navigation beacon buoy floating in space: a capsule-shaped body of grey and white metal standing upright, a tall thin antenna mast through it, small solar panel fins, a lamp housing on top, worn paint and hazard stripes.',
    4000,
  ],
  relay: ['A deep-space communications relay satellite: a large white parabolic dish antenna on a gimballed mount atop a slim truss mast, a box-shaped equipment bus wrapped in gold foil insulation, folded solar panel wings.', 6000],
  outpost: [
    'A small modular space outpost: a compact central hub module of grey metal with small lit windows, two long truss arms crossing out from it carrying solar panels and radiator fins, a docking port and a short antenna tower, industrial and worn.',
    8000,
    { tex: 2048 },
  ],
  rig: ['An asteroid mining derrick: a tall lattice tower of rusty grey steel girders over a drill shaft, two crane arms at its top, a small control cabin with lit windows, work lights, on a heavy square base plate.', 5000],
  hauler: [
    'A small industrial cargo hauler spaceship: a boxy blunt-nosed hull of worn yellow and grey painted metal, a small cockpit bridge on top near the front, cargo containers clamped along its spine, big engine nozzles at the back, seen from the side and a little above.',
    5000,
  ],
  derelict: [
    'A derelict wrecked warship drifting in space: a long cylindrical hull of dark grey armour plating, broken open in places to show its ribbed framework, torn plates, dead gun turrets, scorched black burn marks, a broken bridge tower, the whole ship small in the middle of the frame, side view from a little above, both ends of it showing.',
    12000,
    { tex: 2048 },
  ],
  creature: ['A gentle space whale creature: a long streamlined body with smooth blue-grey skin and glowing pale cyan markings along its sides, broad wing-like fins, a tapering tail ending in a fan-shaped fluke, seen from the side.', 5000],
});
// what a broken world throws (cataclysm/glow.js's rocks: a burst's great chunks and stones, the
// beam's and the payload's shards): three shapes of a planet's own rock, broken, not an
// asteroid's; plain grey-brown, as the map greys them toward the world's own colour and glows
// their cracks with their heat (none of it in the maps)
Object.assign(
  BUILDINGS,
  named({
    chunk: [
      'A large jagged fragment of a shattered rocky planet: a thick irregular wedge of dark grey-brown stone, its top the planet’s own weathered surface, gently curved and pitted with small craters, its other sides sharp fresh fracture faces showing layered bands of rock strata, deep cracks running into it, angular and chunky.',
      1600,
    ],
    shard: [
      'A long splintered shard of a shattered planet’s rock: a tapering angular spike of dark grey basalt-like stone, sharp fractured faces and broken edges, faint layered strata along one side, cracks and chips, a rough broken end where it split off.',
      1200,
    ],
    slab: [
      'A thick broken slab of a planet’s crust torn away in one piece: an irregular plate of dark grey-brown rock, its upper face weathered, dusty and lightly cratered, its edges and underside jagged fresh fracture faces with layered strata and deep crevices.',
      1600,
    ],
  }),
);
// the field's rocks and shards, a hundred a field, and the home belt's
BUILDINGS['u-asteroidlo'] = light(BUILDINGS['u-asteroid'], 600);
BUILDINGS['u-icelo'] = light(BUILDINGS['u-ice'], 500);

// what a crash throws up that is its planet's own, and a ring's ice (universe/crashFlavour.js's
// chunk kinds, flown out by the score in a crash: so few triangles, small maps). Each is made in
// white or in its own colour so the map's tint (the crystal's blue) colours it; the Stones' gem is
// the Infinity Stones' own (`gem`, scripts/meshy-creatures.mjs), tinted to each
const flake = (prompt, tris) => [prompt, tris, { tex: 512 }];
Object.assign(
  BUILDINGS,
  named({
    note: flake('A musical eighth note sculpted as a solid ornament in polished brass: a fat oval note head tilted on its side, a straight upright stem and one curved flag at its top, thick and chunky like a trophy figure, gleaming warm gold metal with fine scratches and darker tarnish in its corners.', 1200),
    doubloon: flake('An old Spanish gold doubloon coin: a thick, slightly uneven hand-struck round coin with a cross and a shield stamped into its face, a worn milled rim, gleaming gold with darker tarnish in the recesses, seen at an angle so its thickness shows.', 700),
    energon: flake('A broken shard of glowing energy crystal: one long six-sided crystal prism with a sharp pointed tip and a snapped jagged base, translucent pale cyan glass lit from inside, crisp faceted faces with bright edges, sci-fi.', 900),
    blueshard: flake('A single jagged shard of pale sky-blue crystal: a translucent fragment with sharp fractured faces and clear glassy edges like broken rock candy, light passing through it, a few cloudy inclusions inside.', 800),
    concrete: flake('A broken chunk of city concrete rubble: a fist-sized slab of grey reinforced concrete with rough fractured edges, two bent rusty steel rebar rods sticking out of it, a strip of old painted surface on one face, dusty and chipped.', 1400),
  }),
);
