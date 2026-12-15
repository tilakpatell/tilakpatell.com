// The universe map's generated stations, made with Meshy (meshy.ai, the site
// owner's account): one model for each family and archetype, in place of the one
// shape built in code that stood for every station (universe/places/stationLook.js).
// A station's family is its area's (places/stationKit.js: the universe's own,
// Rick and Morty's in the Curve and its Rift, Star Wars' in the Maelstrom's mouth
// and the Star Wars galaxy), and its archetype is its trade type, or a pirate haven's
// or a ship graveyard's own. Only the archetypes a family can have are made: a
// haven and a graveyard are regions of the Expanse, the universe's own. The owner,
// 2026-12-09: detailed Meshy models, not shapes built in code ("they have meshy for
// models and making detailed models and stuff instead of polygon stuff"), and
// Meshy's credits spent without asking ("Yes spend meshy don't ask").
//
// Each is drawn from words first, a concept image, then a textured model from it,
// by scripts/meshy-galaxy-buildings.mjs in its format (that script's header has the
// fields), into public/models/universe/stations/<family>-<archetype>.glb, a metre
// across: the map fits each to the station's size, so the size here is only the
// file's. Each has a light cut beside it (<name>lo.glb, its tasks the full one's,
// so nothing is paid for it again), drawn from further off. Every one has a lit
// hangar mouth on its front, the bay a ship flies into (the docks' lane 3). The
// prompts never name a film or a show (Meshy turns the names down); the looks are
// the research notes' (docs/research/2026-12-09-*.md).
//
//   MESHY_TASKS=scripts/meshy-stations-tasks.json MESHY_REVIEW=lab/meshy/stations node --env-file=.env.local scripts/meshy-galaxy-buildings.mjs <step> <name …>
//
// Since 2026-12-14 a station is built from a kit in code instead, one plan at a time
// (universe/places/stationPlans.js; docs/decisions/2026-12-14-a-generated-station-is-built-from-a-kit.md):
// a model with a plan is no longer drawn, and its files are gone from public/. Its row stays here as
// the record of what was made.
//
// STATION_MODELS → { [name]: { family, archetype } }, the names as the map knows them

const SHOT = 'The whole space station in frame and small in the middle of the picture, three-quarter view from slightly above, isolated on a plain light grey background, evenly lit, no stars, no planets, no other ships, no text, no ground.';
const MOUTH = 'On its front, a large rectangular hangar bay opening glowing with light, big enough for a small ship to fly into.';
const LOOK = {
  own: 'Highly detailed realistic 3D game asset for a space game: clean modular hard-surface sci-fi design, off-white and graphite hull panels with teal accent stripes and rows of small lit windows, believable physically based materials.',
  rm: 'Stylized 3D game asset in the look of an adult animated sci-fi comedy cartoon: simple rounded bulbous shapes, flat bold colours, glowing lime green lights and purple accents, clean readable silhouettes, hand-painted cartoon textures.',
  sw: 'Highly detailed realistic 3D game asset in a gritty used-future style: patched mismatched grey and rust-brown metal plates, exposed pipes, cables and greebles, warm amber tungsten lamps, grime and scorch marks, like a 1970s practical studio miniature, physically based textures.',
};
const TRIS = 16000;
const LIGHT_TRIS = 4000;

const station = (family, archetype, prompt, more = {}) => ({
  family,
  archetype,
  prompt: `${prompt} ${MOUTH}`,
  look: LOOK[family],
  shot: SHOT,
  metres: 1,
  along: 'w',
  tris: TRIS,
  tex: 2048,
  split: true,
  lod: false,
  ...more,
  out: `models/universe/stations/${family}-${archetype}.glb`,
});

const ROWS = [
  // the universe's own: the Core, the neighbourhoods, the Expanse's regions
  ['own', 'mining', 'A space mining station bolted into the side of a large asteroid: a squat armoured hub on struts dug into the rock, ore conveyor tubes running from drill heads into it, cargo pods stacked on racks, floodlights on the rock.'],
  ['own', 'industry', 'A space foundry station: a long central spindle with a glowing orange forge furnace section in its middle, wide radiator fins fanned out along it, gantry cranes and stacked hull plates, heat shimmering from vents.'],
  ['own', 'farming', 'An agricultural space station: a cluster of fat cylindrical habitat drums with long glass greenhouse sections full of green crops, a large round mirror on an arm reflecting sunlight onto them, connecting tubes between the drums.'],
  ['own', 'research', 'A scientific research space station: a tall slender sensor spire bristling with antennas, a large dish on a gimbal, white laboratory pods clustered round its base, solar panel wings.'],
  ['own', 'military', 'A military space bastion: a thick armoured ring station with gun turrets spaced round its rim, launch bays for fighters on its inner face, a command tower at its hub, angular heavy armour plates.'],
  ['own', 'frontier', 'A frontier trading post: mismatched habitat modules bolted along a long open truss, a brightly lit ring of market stalls and signs round its middle, cargo containers, antennas and patched panels. Plain grey studio backdrop behind it, no stars and no sky.'],
  ['own', 'haven', 'A pirate hideout hollowed out of a dark asteroid: a jagged rock with a hidden lit cavern mouth, makeshift metal platforms, gantries and docking clamps built into the rock, red warning lights, scrap welded on.'],
  ['own', 'grave', 'A space station grown out of the wrecks of old ships: several broken hulls of different ships welded together round a central core, girders and scaffolds bridging them, salvage cranes, patched plates and a few lit windows.'],
  // Rick and Morty's: the Curve Rift and the Curve
  ['rm', 'mining', 'A small cartoon mining outpost on a lumpy grey space rock: a bulbous dig dome with a big drill and a crane, pipes and a little conveyor, a glowing sign, purple and grey with lime green lights.'],
  ['rm', 'industry', 'A cartoon space station built like a huge mechanical cog: a giant brass and steel gear wheel with smaller gears meshed into it, pistons and smoke stacks, little round windows, a glowing lime green core in its middle.'],
  ['rm', 'farming', 'A cartoon space farm: a giant clear glass dome over a single enormous strange alien tree with glowing seed pods, a round metal base with pipes and tanks underneath, green and purple.'],
  ['rm', 'research', 'A cartoon scientist’s space outpost: a cluster of small glass domes on a round metal saucer base with tubes between them, a tall spike antenna, glowing lime green lights, a messy garage-lab look.'],
  ['rm', 'military', 'A cartoon galactic government military outpost: a flat grey saucer station with a ring round it, dark red trim and panels, rows of round windows, bulky gun turrets, a stern authoritarian look.'],
  ['rm', 'frontier', 'A cartoon shopping hub on an asteroid: a lumpy brown space rock covered in little shop buildings, a parking garage and neon signs with pun shop names, glowing lime green and purple lights.'],
  // Star Wars': the Maelstrom's mouth and the Star Wars galaxy
  ['sw', 'mining', 'A grimy mining trading post in space: a ring of patched metal habitat modules built between and onto several large asteroid chunks, tethers and gantries, ore haulers clamped on, warm lamps in its windows.'],
  ['sw', 'industry', 'An orbital shipyard station: a long skeletal gantry frame of grey girders holding a half-built starship hull, cranes and work pods, a blocky control module, sparks and work lights.'],
  ['sw', 'farming', 'A hydroponic farming barge in space: a long boxy hull lined with rows of green-lit hydroponic tanks under glass, pipes and pumps, a small bridge tower at one end, weathered grey metal.'],
  ['sw', 'research', 'A remote observatory station in space: a squat cylindrical hull topped by a large radio telescope dish and a domed observatory, sensor masts, worn panels and warm lamps in small windows.'],
  ['sw', 'military', 'An imperial checkpoint station: a cold symmetrical grey military station with ribbed armour panels, two angular wings, a command tower, turbolaser turrets, harsh white lights, clean and menacing.'],
  ['sw', 'frontier', 'A salvage station ring built from stripped starships: the hulls of old freighters and fighters welded nose to tail into a ring round a central hub, scaffolds, cables and scrap, warm lamps.'],
];

export const BUILDINGS = {};
export const STATION_MODELS = {};
for (const [family, archetype, prompt] of ROWS) {
  const name = `st-${family}-${archetype}`;
  BUILDINGS[name] = station(family, archetype, prompt);
  BUILDINGS[`${name}lo`] = { ...BUILDINGS[name], tris: LIGHT_TRIS, tex: 512, out: BUILDINGS[name].out.replace('.glb', 'lo.glb') };
  STATION_MODELS[name] = { family, archetype };
}
