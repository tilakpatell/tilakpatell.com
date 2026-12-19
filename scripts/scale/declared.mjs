// What every model the site serves is, and the scale its scene draws it at: the declared table the scale gate
// (scripts/scale-check.mjs) holds each file to. A row covers a file or a folder under public/ (the most particular
// row wins); its fields are scripts/scale/rule.mjs's. A new model is declared here before it is uploaded, by the lane
// that makes it, and checked: `node scripts/scale-check.mjs public/<its path>`.
//
// Where each folder's scale comes from was read from its loader on 2026-12-17; the row says which. Three kinds:
//   drawn as made (`unit`): the file's own units are what the visitor sees, so its bounds are held to its class;
//   fitted to a stated size (`fit: <metres>`): the scene scales it to that, held to its class;
//   fitted in code (`fit: true`): sized by a figure the gate does not read yet; counted apart, neither passed nor
//   failed, and read in, a folder at a time, as the gate grows.
// `lane` is who on the coordination issue (#3001) a failure is addressed to.

import { HULLS } from '../../src/data/hulls.js';
import './resolve.mjs';

const { SURFACE_MODELS } = await import('../../src/components/galaxy/surface/catalog/index.js');

const LANE = {
  rigging: 'saber combat and rigging',
  space: 'Houdini space',
  astra: 'Tatooine and Astra’s pipeline',
  ships: 'ships, animations and effects',
  detail: 'ships’ detail and destruction',
  destroyer: 'the Star Destroyer',
  worlds: 'the world’s own lane (none on #3001)',
  stations: 'space stations',
  characters: 'characters and models',
};

// the ships: every file named for a row of src/data/hulls.js, wherever the fleet loads hulls from, fitted to that row
// by universe/shipFit.js's fitScale and galaxy/models.js's slot (hull metres × MAP_METRE)
const HULL_FOLDERS = ['models/galaxy/', 'models/galaxy/lod/', 'models/galaxy/hero/', 'models/universe/war/', 'models/universe/'];
const hulls = HULL_FOLDERS.flatMap((folder) =>
  Object.keys(HULLS).map((id) => ({ match: `${folder}${id}.glb`, is: 'hull', hull: id, fit: true, lane: id === 'destroyer' || id === 'executor' ? LANE.destroyer : LANE.ships })),
);

// the galaxy's surface: scripts/sketchfab-surface.mjs bakes each file to its catalogue row's metres along its axis
// (`along`, 'y' when unsaid), and galaxy/surface/placer.js draws it as baked; held to that row, within a tenth
const surface = Object.entries(SURFACE_MODELS)
  .filter(([, m]) => m.metres)
  .map(([kind, m]) => ({
    match: `models/galaxy/surface/${kind}.glb`,
    is: 'catalogued',
    unit: 1,
    range: [m.metres * 0.9, m.metres * 1.1],
    axis: m.along ?? 'y',
    lane: LANE.worlds,
  }));

// the space stations' rows (#3326, read from each loader on 2026-12-17; scripts/stations-measure.mjs): a model's three
// cuts, `<name>`, `<name>hq` and `<name>lo` (canonical() folds a cut only after a dot), each held to what its scene
// fits it to; what is shipped and never drawn is skipped, saying so
const cuts = (stem, row) => ['', 'hq', 'lo'].map((c) => ({ match: `${stem}${c}.glb`, lane: LANE.stations, ...row }));
const NEVER = (why) => ({ is: 'skip', why: `shipped, never drawn: ${why}` });
const EXPERIENCE = [
  ['m-engine', 2.8, 'dioramas.js: w 2.8'],
  ['m-radar', 3.1, 'dioramas.js: h 3.1'],
  ['m-desk', 1.9, 'dioramas.js: w 1.9'],
  ['m-headphones', 0.9, 'dioramas.js: w 0.9'],
  ['m-rack', 2.2 * 0.62, 'dioramas.js: h 2.2 × K 0.62'],
  ['m-spectrometer', 0.8, 'dioramas.js: h 0.8'],
  ['radio', 1.1, 'dioramas.js: w 1.1'],
  ['binder', 0.42, 'dioramas.js: w 0.42'],
  ['boombox', 1.5, 'dioramas.js: w 1.5'],
  ['scope', 0.6, 'dioramas.js: h 0.6'],
  ['ecg', 0.72, 'dioramas.js: h 0.72'],
  ['medbox', 0.52, 'dioramas.js: w 0.52'],
  ['instrument', 0.95, 'wings.js: w 0.95'],
  ['toolchest', 1.0, 'wings.js: w 1.0'],
  ['microscope', 1.05, 'wings.js: h 1.05'],
];
const STATIONS_ROWS = [
  // Experience fits each piece with experience/kit.js's stood(), to a height or a width of its own
  ...EXPERIENCE.flatMap(([stem, fit, why]) => cuts(`models/universe/home/experience/${stem}`, { is: 'furnishing', fit, why: `experience/${why}` })),
  ...['engine', 'spectrometer', 'headphones', 'desk'].flatMap((stem) => cuts(`models/universe/home/experience/${stem}`, NEVER(`Experience loads experience/m-${stem} (experienceScene.js, dioramas.js)`))),
  // the Home station loads home/bronze alone (homeScene.js); its furniture is built in code (lib/three/built/props.js)
  { match: 'models/universe/home/home/', lane: LANE.stations, ...NEVER('the Home station loads home/bronze alone (homeScene.js)') },
  ...cuts('models/universe/home/home/bronze', { is: 'furnishing', fit: 2.9, why: 'station/home/garden.js: h 2.9' }),
  // the generated stations' insides (insideDress.js's placeItem): the kit's pieces stretched to each item; the pad to
  // insideKit.js's PAD, the stall and the bar within their footprint (SIZE), uniformly
  ...['own', 'rm', 'sw'].flatMap((f) => [
    ...['', 'lo'].map((c) => ({ match: `models/universe/inside/kit-${f}${c}.glb`, lane: LANE.stations, is: 'skip', why: 'a kit of pieces, each stretched to its item (insideDress.js placeItem, fill): never drawn as one file' })),
    ...cuts(`models/universe/inside/${f}-pad`, { is: 'furnishing', fit: 18, why: 'insideKit.js PAD: filled to 18 m a side at most' }),
    ...cuts(`models/universe/inside/${f}-stall`, { is: 'prop', fit: 3.2, why: 'insideKit.js SIZE stall 3.2 × 2.4: contained' }),
    ...cuts(`models/universe/inside/${f}-bar`, { is: 'furnishing', fit: 6, why: 'insideKit.js SIZE bar 6 × 3: contained' }),
  ]),
  // the home stations' astronauts (homeCast.js's astronaut rows, 1.5 m tall)
  ...['barbarathebee', 'fernandotheflamingo', 'finnthefrog', 'raetheredpanda'].map((id) => ({ match: `kit/space/astronaut_${id}.glb`, is: 'person', fit: 1.5, lane: LANE.stations, why: 'universe/places/homeCast.js: astronaut, 1.5 m' })),
];

const FIT = (why) => ({ fit: true, why });

export const DECLARED = [
  // ── drawn as made, in metres ──
  { match: 'models/galaxy/surface/', is: 'catalogued', unit: 1, lane: LANE.worlds, why: 'no catalogue row: galaxy/surface/catalog/' },
  ...surface,
  { match: 'models/universe/home/', is: 'furnishing', unit: 1, lane: LANE.worlds, why: 'universe/places/homeDress.js draws it as made, in metres' },
  { match: 'models/imperial/turrets/', is: 'machine', range: [24, 40], axis: 'long', unit: 1, lane: LANE.destroyer, why: 'the Destroyer’s gun house in metres (scripts/capital-house-metres.mjs): the house 26 m on its longer side, its barrels ahead of it; lib/three/destroyerTurrets.js draws it as made' },
  { match: 'models/universe/home/folk/', is: 'person', unit: 1, range: [1.0, 2.2], lane: LANE.rigging, why: 'the home’s folk, some of them small: drawn as made' },
  { match: 'models/universe/aboard/', is: 'furnishing', unit: 1, lane: LANE.worlds },
  { match: 'models/albuquerque/world/', is: 'building', unit: 1, range: [0.3, 150], axis: 'max', lane: LANE.worlds },
  { match: 'models/dickansh/', is: 'building', unit: 1, range: [0.3, 60], axis: 'max', lane: LANE.worlds, why: 'dickansh/gateway.js, in metres' },
  { match: 'models/dickansh/kit.glb', is: 'building', unit: 1.25, range: [0.3, 120], axis: 'max', lane: LANE.worlds, why: 'dickansh/gateway.js: the gate’s kit, × 1.25' },
  { match: 'models/dickansh/diya.glb', is: 'handheld', unit: 1.6, lane: LANE.worlds, why: 'dickansh/gateway.js: × 1.6' },
  { match: 'models/dickansh/lod/diya.glb', is: 'handheld', unit: 1.6, lane: LANE.worlds, why: 'dickansh/gateway.js: × 1.6' },
  { match: 'models/dickansh/tiffin/', is: 'prop', unit: 1, range: [0.03, 4], lane: LANE.worlds, why: 'the kitchen’s things, in metres' },
  { match: 'models/galaxy/bf2017/', is: 'skip', why: 'Battlefront: the game’s own metres, drawn as they are (its own lanes)' },
  { match: 'characters/library/', is: 'person', unit: 1, lane: LANE.characters, why: 'the soldiers’ library (docs/assets/characters.md): kept on the private bucket, copied to characters/library/ in a checkout (ignored) to be checked, drawn as made, in metres' },

  // ── fitted to a stated size ──
  { match: 'models/galaxy/troops/', is: 'person', fit: 1.83, lane: LANE.rigging, why: 'deathstar/inside/scene/figures.js' },
  { match: 'models/invincible/', is: 'person', fit: 1.78, lane: LANE.rigging, why: 'universe/landings/landings.js' },
  { match: 'models/hogwarts/creatures/', is: 'creature', fit: 2.9, lane: LANE.worlds, why: 'hogwarts/world/grounds/dementorFigure.js' },
  { match: 'models/universe/peoples/', is: 'creature', fit: true, lane: LANE.rigging, why: 'the peoples’ rules, fitOf (height 1.2 to 1.95 m, length 0.45 to 7 m)' },

  // ── hulls ──
  ...hulls,

  // ── fitted in code, by a figure not yet read in ──
  { match: 'models/galaxy/crew/', is: 'person', ...FIT('lib/cast/bodies.js tall × METRE'), lane: LANE.rigging },
  { match: 'models/galaxy/hero/', is: 'hull', ...FIT('a hero cut of a hull not named for its row'), lane: LANE.ships },
  { match: 'models/universe/rocks/', is: 'asteroid', ...FIT('universe/heroRocks.js: a unit shape scaled to its body’s radius'), lane: LANE.space },
  { match: 'models/universe/props/', is: 'prop', ...FIT('universe/meshyProps.js: to the box of the built shape it replaces'), lane: LANE.worlds },
  { match: 'models/universe/inside/', is: 'room', ...FIT('universe/places/insideDress.js: to its item’s w × h × d'), lane: LANE.worlds },
  { match: 'models/c137/', is: 'prop', ...FIT('rickmorty/world/street.js, citadel/furniture.js: to a height in metres'), lane: LANE.worlds },
  { match: 'models/hogwarts/', is: 'building', ...FIT('hogwarts/world/heroes.js: size { along, metres }'), lane: LANE.worlds },
  { match: 'models/hogwarts/cast/', is: 'person', ...FIT('hogwarts/cast/figures.js'), lane: LANE.rigging },
  { match: 'models/middleearth/cast/', is: 'person', ...FIT('middleearth/cast3d.js'), lane: LANE.rigging },
  { match: 'models/office/cast/', is: 'person', ...FIT('office/people.js: height × 1.06'), lane: LANE.rigging },
  { match: 'models/flight/wonders/', is: 'building', ...FIT('the wonders’ models: to its built shape’s box'), lane: LANE.worlds },
  { match: 'models/gen3d/', is: 'prop', ...FIT('42 callers, each sizing its own (galaxy/models.js REMADE, tatooine/life/draw.js, landings sizeFor)'), lane: LANE.detail },
  { match: 'games/meshy/', is: 'person', ...FIT('rickmorty/citadel/crowd.js TALL, cybertron/rollout/meshyCast.js'), lane: LANE.worlds },
  { match: 'astra/plants/', is: 'plant', ...FIT('astra/sourced.js: to a height from the plant’s index'), lane: LANE.astra },
  { match: 'astra/rocks/', is: 'rock', ...FIT('astra/rocks.js: each stone to its r metres'), lane: LANE.astra },
  { match: 'kit/space/', is: 'building', ...FIT('universe/places/homeCast.js (astronauts 1.5 m), the landmark tables’ size'), lane: LANE.worlds },
  { match: 'models/cybertron/', is: 'walker', ...FIT('cybertron/game/catalog.js metres'), lane: LANE.worlds },

  // ── the space stations' own ──
  ...STATIONS_ROWS,
];

// Openings built in code, not files: a hall's opening taller than the door class (rule.mjs, 1.9 to 3.5 m), declared
// with the reason, until the one-scale lane takes a class for them (#3001, 7798838898). Ruled by the space stations'
// manager, 2026-12-17 (#3001, 7800031859): the owner's own, the openings of public halls, not doors a person opens;
// the tallest body that walks the station is 2.95 m. Metres, his frame (home/station/experience/plan.js's SHELLS).
export const OPENINGS = Object.freeze([
  { station: 'experience', where: 'bay → lobby', w: 4, h: 3.6, is: 'opening', why: 'the owner’s, a hall’s opening' },
  { station: 'experience', where: 'lobby → nave', w: 4, h: 3.6, is: 'opening', why: 'the owner’s, a hall’s opening' },
  { station: 'experience', where: 'nave → rotunda', w: 4, h: 3.8, is: 'opening', why: 'the owner’s, a hall’s opening' },
  { station: 'experience', where: 'nave → instrument room', w: 4, h: 3.8, is: 'opening', why: 'the owner’s, a hall’s opening' },
  { station: 'experience', where: 'nave → screen room', w: 5, h: 4.2, is: 'opening', why: 'the owner’s, a hall’s opening' },
]);
