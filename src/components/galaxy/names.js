// The galaxy's systems by name, and nothing else: small enough for the
// site's multiplayer (online/where.js) to say "on Hoth" without bringing the
// whole galaxy (systems.js, which the tests keep in step with this) into
// every page.

export const GALAXY = '/galaxy';
// Grid and ordinal used by atlas and uncharted system routes, also read outside the galaxy.
export const WILD_ID = /^w-([A-W])(\d{1,2})-(\d+)$/;

export const SYSTEM_NAMES = {
  tatooine: 'Tatooine',
  hoth: 'Hoth',
  endor: 'Endor',
  yavin: 'Yavin 4',
  alderaan: 'Alderaan',
  bespin: 'Bespin',
  dagobah: 'Dagobah',
  mustafar: 'Mustafar',
  coruscant: 'Coruscant',
  naboo: 'Naboo',
  kashyyyk: 'Kashyyyk',
  kamino: 'Kamino',
  geonosis: 'Geonosis',
  scarif: 'Scarif',
  nevarro: 'Nevarro',
  mandalore: 'Mandalore',
  lothal: 'Lothal',
  sorgan: 'Sorgan',
  felucia: 'Felucia',
  kessel: 'Kessel',
  sullust: 'Sullust',
  pillio: 'Pillio',
  vardos: 'Vardos',
  fondor: 'Fondor',
  // (the charted worlds: charted/index.js)
  utapau: 'Utapau',
  mygeeto: 'Mygeeto',
  saleucami: 'Saleucami',
  catoneimoidia: 'Cato Neimoidia',
  polismassa: 'Polis Massa',
  malastare: 'Malastare',
  jedha: 'Jedha',
  eadu: 'Eadu',
  lahmu: 'Lah’mu',
  wobani: 'Wobani',
  kafrene: 'Ring of Kafrene',
  dantooine: 'Dantooine',
  ordmantell: 'Ord Mantell',
  corellia: 'Corellia',
  tython: 'Tython',
  arvala: 'Arvala-7',
  trask: 'Trask',
  corvus: 'Corvus',
  morak: 'Morak',
  plazir: 'Plazir-15',
  seatos: 'Seatos',
};

// Where each system sits on the galaxy's disc, for the universe map's
// gateway (galaxy/gateway.js) to light it there: [x, z] from the galaxy's
// middle as a share of its radius (+x east, +z south, as the galaxy map has
// them; systems.js's pos, CORE and RIM, kept in step by its tests) and the
// system's own colour.
export const SYSTEM_MARKS = {
  tatooine: [0.519, 0.519, '#f0c27a'],
  hoth: [-0.148, 0.704, '#bfe1ff'],
  endor: [-0.417, 0.528, '#8fd27a'],
  yavin: [0.324, -0.398, '#9fe07a'],
  alderaan: [0.046, -0.028, '#8fc3ff'],
  bespin: [-0.111, 0.741, '#ffb79a'],
  dagobah: [0.046, 0.806, '#a8c48a'],
  mustafar: [-0.046, 0.806, '#ff8a4a'],
  coruscant: [-0.046, -0.12, '#ffd08a'],
  naboo: [0.231, 0.62, '#7fd8a8'],
  kashyyyk: [0.324, -0.12, '#b5d97a'],
  kamino: [0.37, 0.981, '#8ec7e8'],
  geonosis: [0.481, 0.565, '#ff9a6a'],
  scarif: [0.606, 0.44, '#6fe0d8'],
  nevarro: [-0.167, 0.907, '#f4a27c'],
  mandalore: [0.236, -0.319, '#c3b8f0'],
  lothal: [0.745, -0.264, '#d8dc84'],
  sorgan: [0.407, 0.625, '#86d6a6'],
  felucia: [0.537, -0.444, '#c7e86a'],
  kessel: [0.648, -0.028, '#e8d8a0'],
  sullust: [0.051, 0.616, '#f0a060'],
  pillio: [-0.011, -0.148, '#7fd0e8'],
  vardos: [-0.074, -0.091, '#a8c8e0'],
  fondor: [-0.042, 0.245, '#c8c0b0'],
  utapau: [0.144, 0.806, '#e0c79c'],
  mygeeto: [-0.171, -0.491, '#b4e4f4'],
  saleucami: [0.616, -0.171, '#d2c486'],
  catoneimoidia: [0.134, 0.074, '#94c8b0'],
  polismassa: [-0.139, 0.861, '#c9bdb0'],
  malastare: [0.162, 0.569, '#b8c48e'],
  jedha: [-0.463, -0.028, '#e6d6bc'],
  eadu: [0.741, -0.005, '#a8b4c4'],
  lahmu: [-0.051, -0.634, '#9ccaa0'],
  wobani: [0.486, -0.19, '#c4b49c'],
  kafrene: [-0.231, 0.431, '#d6a888'],
  dantooine: [-0.093, -0.542, '#c0d888'],
  ordmantell: [-0.093, -0.347, '#88c0e0'],
  corellia: [0.046, 0.046, '#94d0c0'],
  tython: [-0.116, -0.019, '#d4dc9c'],
  arvala: [0.574, 0.412, '#e2b48c'],
  trask: [0.546, 0.56, '#8cbcd4'],
  corvus: [0.588, -0.421, '#c0b8ac'],
  morak: [-0.375, 0.755, '#7ed6a0'],
  plazir: [0.102, -0.727, '#b4dca4'],
  seatos: [0.023, 0.847, '#86ccc0'],
};

// a galaxy path's system ('/galaxy/hoth' and '/galaxy/hoth/mission' are
// Hoth), or null
export function systemOfPath(pathname) {
  const m = /^\/galaxy\/([a-z0-9-]+)/.exec(pathname ?? '');
  return m && SYSTEM_NAMES[m[1]] ? m[1] : null;
}

// flying in the galaxy: at a system, or arriving at one ('/galaxy'), not
// reading a mission's briefing
export const inGalaxyFlight = (where) => where === GALAXY || /^\/galaxy\/[a-z0-9-]+$/.test(where ?? '');
