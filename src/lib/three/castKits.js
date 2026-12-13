// What each body plan's model can wear: the tables castLook.js reads to make
// a person of a people (palettes, builds, kit, marks, limbs) and their ship
// (palettes, parts, scorch). One a body plan, as scripts/meshy-peoples.mjs
// makes them (the cast's peoples.js says which people has which plan). A
// palette is three colours for the model's three main ones, in the order
// the cut found them (the commonest first: skin or hide or shell, then
// straps or plates, then the bright accent: eyes, stripes, glow). A mark's
// place is a fraction of the model's box on each axis (x across, y up, z
// forward, 0 at the least), its length and width fractions of its height
// (castLookNodes.js maps them onto the geometry). Bones are Meshy's names:
// the biped's are meshyrig's 24 (lib/three/meshyRig.fixture.js); the
// quadruped's skeleton isn't known until it's rigged, so it scales whole.
//
//   PEOPLE_KITS[plan] → { palettes, builds, kits, marks, limbs }
//   SHIP_KITS[plan] → { palettes, parts, scorch }
//   peopleKit(plan), shipKit(plan) → the table, or the biped's for a plan with none

const WHOLE = (k) => ({ scale: k, bones: {} });
const THREE_BUILDS = { lean: WHOLE(0.92), standard: WHOLE(1), heavy: WHOLE(1.12) };

export const PEOPLE_KITS = {
  biped: {
    // grey-green, rust, slate, bone-white, ochre, deep olive skins; their straps; their eyes
    palettes: [
      [0x667a52, 0x3b2a1e, 0xe0a030],
      [0x8a5a44, 0x2c2a2e, 0x7ad0e0],
      [0x55657a, 0x4a3420, 0xf0e2b0],
      [0xb0a88e, 0x5a2020, 0xd04030],
      [0x9a8040, 0x253020, 0x9ae050],
      [0x3e5038, 0x6a5a48, 0xf06aa0],
    ],
    builds: {
      lean: { scale: 0.96, bones: { Spine01: [0.88, 1.03, 0.9], LeftArm: [0.9, 1, 0.9], RightArm: [0.9, 1, 0.9], Head: [1.08, 1.06, 1.08] } },
      standard: { scale: 1, bones: {} },
      // (the heavy: the chest and limbs thicker, the head held back to its own size so the bulk reads)
      heavy: { scale: 1.1, bones: { Spine01: [1.18, 1, 1.15], LeftArm: [1.12, 1, 1.12], RightArm: [1.12, 1, 1.12], LeftUpLeg: [1.12, 1, 1.12], RightUpLeg: [1.12, 1, 1.12], Head: [0.85, 0.85, 0.85] } },
    },
    kits: [[], ['helm'], ['pauldron.left', 'pauldron.right'], ['helm', 'plate'], ['helm', 'pauldron.left', 'pauldron.right', 'plate']],
    marks: {
      'scar.face': { at: [0.56, 0.9, 0.8], dir: [0.5, -0.85, 0], len: 0.05, width: 0.007 },
      'scar.chest': { at: [0.42, 0.7, 0.85], dir: [0.8, -0.6, 0], len: 0.1, width: 0.007 },
      'scar.arm': { at: [0.2, 0.72, 0.5], dir: [0.2, -1, 0], len: 0.08, width: 0.008 },
      'burn.side': { at: [0.72, 0.58, 0.55], dir: [0, 1, 0], len: 0.04, width: 0.05 },
    },
    limbs: { 'missing.left': ['LeftForeArm', 'LeftHand'] },
  },
  quadruped: {
    palettes: [
      [0x3a4a60, 0x8a8f98, 0x40e0d0],
      [0x5a4030, 0xb0a080, 0xf0a020],
      [0x2a2a2e, 0x6a6a70, 0xe04040],
      [0x60705a, 0xc0c0a0, 0xa0f060],
      [0x704a5a, 0xa08a90, 0xa080ff],
      [0x80786a, 0x40383a, 0x60c0ff],
    ],
    builds: THREE_BUILDS,
    kits: [[]],
    marks: {
      'scar.flank': { at: [0.75, 0.55, 0.45], dir: [0, -0.4, 1], len: 0.12, width: 0.012 },
      'scar.head': { at: [0.5, 0.75, 0.9], dir: [1, -0.3, 0], len: 0.06, width: 0.01 },
      'burn.back': { at: [0.5, 0.85, 0.4], dir: [0, 0, 1], len: 0.05, width: 0.07 },
    },
    limbs: {},
  },
  floater: {
    palettes: [
      [0xb090d0, 0x705080, 0xff70b0],
      [0x90c0d0, 0x406080, 0x60ffd0],
      [0xd0b080, 0x806040, 0xffe060],
      [0xc0d090, 0x608040, 0xa0ff60],
      [0xd09090, 0x804050, 0xff9060],
      [0x9090d0, 0x404080, 0x80a0ff],
    ],
    builds: THREE_BUILDS,
    kits: [[]],
    marks: { 'burn.sac': { at: [0.65, 0.8, 0.7], dir: [0, 1, 0], len: 0.04, width: 0.08 } },
    limbs: {},
  },
  swarm: {
    palettes: [
      [0x4a3a20, 0x707060, 0xff3020],
      [0x203a30, 0x607068, 0xffb020],
      [0x30203a, 0x686070, 0x40ff80],
      [0x3a3a3a, 0x80807a, 0x40c0ff],
      [0x5a2a1a, 0x806a60, 0xffe040],
      [0x1a2a4a, 0x606a80, 0xff60c0],
    ],
    builds: { lean: WHOLE(0.85), standard: WHOLE(1), heavy: WHOLE(1.2) },
    kits: [[]],
    marks: {},
    limbs: {},
  },
  serpent: {
    palettes: [
      [0x1a6a6a, 0xc0a040, 0x40a0ff],
      [0x6a1a4a, 0xc08060, 0xff60a0],
      [0x2a4a1a, 0xa0a050, 0xc0ff40],
      [0x1a2a5a, 0x8090c0, 0x60e0ff],
      [0x5a3a1a, 0xd0b080, 0xff9030],
      [0x3a3a3a, 0xa0a0a0, 0xff3030],
    ],
    builds: THREE_BUILDS,
    kits: [[]],
    marks: {
      'scar.back': { at: [0.5, 0.9, 0.55], dir: [0, 0, 1], len: 0.06, width: 0.3 },
      'burn.tail': { at: [0.5, 0.6, 0.2], dir: [0, 0, 1], len: 0.03, width: 0.5 },
    },
    limbs: {},
  },
};

// (a ship's scorch places, fractions of its box: the flanks, the top, behind the cockpit)
const SCORCH = [
  [0.85, 0.5, 0.55],
  [0.15, 0.55, 0.4],
  [0.5, 0.9, 0.6],
  [0.5, 0.6, 0.2],
];
export const SHIP_KITS = Object.fromEntries(Object.entries(PEOPLE_KITS).map(([plan, k]) => [plan, { palettes: k.palettes, parts: [], scorch: SCORCH }]));

export const peopleKit = (plan) => PEOPLE_KITS[plan] ?? PEOPLE_KITS.biped;
export const shipKit = (plan) => SHIP_KITS[plan] ?? SHIP_KITS.biped;
