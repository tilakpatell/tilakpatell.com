// A ship's class is its job in a fight: it sets what its sight picks first,
// how its guns are helped, how its nose turns, and how long it lasts under
// fire that is on target. A hull's own speeds stay in src/data/hulls.js —
// this table says nothing about how fast a ship goes, only what it is for.
// One row per class, and every kind that flies is in exactly one of them
// (classes.test.js holds the hull table, both maps' hunters and the wars'
// fighters to it), so a new ship fails until it is given a class.
// The design: docs/superpowers/specs/2026-12-15-space-combat-design.md §2.

export const CLASS_IDS = ['interceptor', 'fighter', 'bomber', 'gunship', 'freighter', 'support', 'corvette', 'capital'];

const row = ({ job, guns, helpK, punchK, corner, slide, lasts, acquire, prefers, parts }) => Object.freeze({
  job, guns, helpK, punchK,
  corner: Object.freeze([...corner]),
  slide, lasts, acquire,
  prefers: Object.freeze([...prefers]),
  parts,
});

export const CLASSES = Object.freeze({
  interceptor: row({
    job: 'Hunts fighters and bombers, and clears turrets.',
    guns: 'fixed',
    helpK: 0.8,
    punchK: 1,
    corner: [0.5, 0.85],
    slide: 0.8,
    lasts: 0.5,
    acquire: 1,
    prefers: ['bomber', 'fighter', 'interceptor'],
    parts: false,
  }),
  fighter: row({
    job: 'Holds the fight: escorts, covers, and finishes.',
    guns: 'fixed',
    helpK: 1,
    punchK: 1,
    corner: [0.55, 0.8],
    slide: 0.6,
    lasts: 1,
    acquire: 1,
    prefers: ['fighter', 'interceptor', 'bomber'],
    parts: false,
  }),
  bomber: row({
    job: 'The run on a big ship: mines and torpedoes.',
    guns: 'fixed',
    helpK: 1,
    punchK: 1,
    corner: [0.6, 0.75],
    slide: 0.3,
    lasts: 2.5,
    acquire: 0.5,
    prefers: ['capital', 'corvette', 'gunship'],
    parts: false,
  }),
  gunship: row({
    job: 'Holds off and pours fire in.',
    guns: 'gimbal',
    helpK: 1.6,
    punchK: 0.9,
    corner: [0.6, 0.75],
    slide: 0.3,
    lasts: 3,
    acquire: 1,
    prefers: ['fighter', 'bomber', 'corvette'],
    parts: false,
  }),
  freighter: row({
    job: 'Carries, runs, and fights with a crew.',
    guns: 'turret',
    helpK: 1,
    punchK: 1,
    corner: [0.55, 0.75],
    slide: 0.4,
    lasts: 4,
    acquire: 1,
    prefers: ['fighter', 'interceptor'],
    parts: false,
  }),
  support: row({
    job: 'Mends, resupplies, and jams.',
    guns: 'turret',
    helpK: 1.2,
    punchK: 1,
    corner: [0.6, 0.75],
    slide: 0.3,
    lasts: 3,
    acquire: 1,
    prefers: [],
    parts: false,
  }),
  corvette: row({
    job: 'Screens a fleet: point-defence and escorts.',
    guns: 'turret',
    helpK: 0,
    punchK: 1,
    corner: [0, 1],
    slide: 0,
    lasts: 30,
    acquire: 1,
    prefers: ['bomber', 'fighter'],
    parts: true,
  }),
  capital: row({
    job: 'The battle is about it.',
    guns: 'battery',
    helpK: 0,
    punchK: 1,
    corner: [0, 1],
    slide: 0,
    lasts: Infinity,
    acquire: 1,
    prefers: ['capital', 'corvette'],
    parts: true,
  }),
});

// every kind that flies, and the class it fights as. The lists are held to
// the hull table (src/data/hulls.js), both maps' hunters
// (components/universe/hunterRules.js's HUNTER_KINDS,
// components/galaxy/hunted.js's KINDS) and the wars' fighters
// (components/universe/wars.js's FIGHTERS) by classes.test.js, so a new ship
// fails the test until it is put here.
const KIND_LISTS = {
  interceptor: ['awing', 'interceptor', 'tieadvanced', 'tiedefender', 'n1', 'vulture', 'trifighter', 'delta7', 'vwing', 'gromflomite', 'mortyfighter', 'mortysniper', 'wardrone', 'lowrider', 'saulcaddy', 'carbomb', 'cousins', 'councilship', 'citadelsaucer', 'isbenforcer', 'fedenforcer', 'deatactical', 'rebelinterceptor', 'meeseeks'],
  fighter: ['xwing', 'xwing65', 'tie', 'tiestriker', 'arc170', 'cloudcar', 'cruiser', 'saucer', 'patrol', 'squanchship', 'poopyship', 'birdperson', 'phoenixperson', 'krombopulos', 'evilmortyship', 'suv', 'suvace', 'mikesedan', 'beater', 'gusvolvo', 'isbpatrol', 'fedcop', 'apdcruiser', 'rebelpatrol', 'redleader'],
  bomber: ['ywing', 'bwing', 'tiebomber', 'hyena', 'goldleader', 'missileboat', 'isbgunboat', 'fedwarden', 'swattruck', 'pollosrocket', 'rebelbomber'],
  gunship: ['gunboat', 'gunship', 'uwing', 'skiff', 'rv', 'pickup', 'pestvan', 'pollostruck', 'deachopper', 'houndstooth'],
  freighter: ['falcon', 'freighter', 'ghost', 'slave1', 'razorcrest', 'scimitar', 'ig2000', 'punishingone', 'zigerion'],
  support: ['shuttle', 'nubian', 'naboocruiser', 'repairshuttle', 'isbshuttle', 'fedmedic', 'apdsupport', 'rebelmedic'],
  corvette: ['transport', 'gozanti', 'corvette', 'nebulon', 'lightcruiser', 'gearship', 'hauler', 'federation', 'madrigal', 'balloon', 'hammerhead', 'gauntlet', 'acclamator'],
  capital: ['destroyer', 'moncal', 'fedcruiser', 'fedbattleship', 'councildread', 'superlab', 'hacienda', 'venator', 'executor', 'lucrehulk', 'coreship', 'munificent', 'interdictor', 'providence', 'deathstar', 'deathstar2'],
};

// kind → class id, and class id → its kinds, sorted. Built once.
const KINDS = Object.freeze(
  Object.fromEntries(CLASS_IDS.flatMap((id) => KIND_LISTS[id].map((kind) => [kind, id]))),
);

const KINDS_SORTED = Object.freeze(
  Object.fromEntries(CLASS_IDS.map((id) => [id, Object.freeze([...KIND_LISTS[id]].sort())])),
);

// the class id a kind fights as, or null for a kind that has none (and for
// anything that isn't a kind at all: 'constructor' and 'toString' give null)
export const classOf = (kind) => (typeof kind === 'string' && Object.hasOwn(KINDS, kind) ? KINDS[kind] : null);

// the row a kind fights as, or null
export const classRow = (kind) => {
  const id = classOf(kind);
  return id === null ? null : CLASSES[id];
};

// the kinds of one class, sorted (an empty array for a class id there is none of)
export const kindsOf = (id) => (typeof id === 'string' && Object.hasOwn(KINDS_SORTED, id) ? KINDS_SORTED[id] : []);

// where a class's sight leans to a target class: its place in its prefers
// list, or after every class in it. A class id there is none of ranks with
// the rest of the unlisted, so two of them are equal.
const rank = (id, mine) => {
  const rowOfMine = typeof mine === 'string' && Object.hasOwn(CLASSES, mine) ? CLASSES[mine] : null;
  if (!rowOfMine) return 0;
  const at = rowOfMine.prefers.indexOf(id);
  return at === -1 ? rowOfMine.prefers.length : at;
};

// two targets and the class of the ship aiming: negative when its sight
// leans to `a` first, positive when to `b`, 0 when it doesn't lean either way
export const prefersOver = (mine, a, b) => {
  const ra = rank(a, mine);
  const rb = rank(b, mine);
  if (ra === rb) return 0;
  return ra - rb;
};
