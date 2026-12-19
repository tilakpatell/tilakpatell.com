// What a Hogwarts material is made of, read from its file and its name: the
// roughness and metal ranges, the bump strength and the cavity weight that
// pbr-maps.mjs paints into its normal and ORM maps. Matte stuff (cloth, skin,
// wood, leaf, stone, leather) is never metal; only brass, gold and iron are.
//
//   classOf(rel, materialName, hasBase) -> { id, rough: [lo, hi], metal: [lo, hi] | 0, bump, cavity, skin? }
//     rel: the GLB's path under public/, e.g. models/hogwarts/props/boat.lo.glb

export const CLASSES = {
  cloth: { rough: [0.76, 0.92], metal: 0, bump: 1.3, cavity: 0.45 },
  shroud: { rough: [0.84, 0.92], metal: 0, bump: 0.9, cavity: 0.3 },
  figure: { rough: [0.76, 0.9], metal: 0, bump: 0.8, cavity: 0.4, skin: [0.58, 0.72] },
  creature: { rough: [0.64, 0.84], metal: 0, bump: 1.1, cavity: 0.4 },
  wood: { rough: [0.58, 0.84], metal: 0, bump: 2.4, cavity: 0.55 },
  foliage: { rough: [0.5, 0.74], metal: 0, bump: 1.5, cavity: 0.35 },
  stone: { rough: [0.58, 0.88], metal: 0, bump: 3.0, cavity: 0.6 },
  leather: { rough: [0.48, 0.72], metal: 0, bump: 2.0, cavity: 0.5 },
  paint: { rough: [0.46, 0.7], metal: 0, bump: 0.8, cavity: 0.4 },
  wax: { rough: [0.46, 0.68], metal: 0, bump: 0.5, cavity: 0.3 },
  metal: { rough: [0.24, 0.44], metal: [0.72, 0.94], bump: 1.4, cavity: 0.5 },
  glass: { rough: [0.05, 0.05], metal: 0, bump: 0, cavity: 0 },
};

const FILE_RULES = [
  [/\/kit\/hogwarts\/(grass|fern|flower|bush)\./, 'foliage'],
  [/\/kit\/hogwarts\/(pebble|rock)\./, 'stone'],
  [/\/kit\/hogwarts\/(birch|commontree|giantpine|pine)\./, 'foliage'],
  [/\/cast\//, 'figure'],
  [/\/creatures\/dementor\./, 'shroud'],
  [/\/(creatures|props)\/(norris|buckbeak|owl)\./, 'creature'],
  [/\/sorting-hat\./, 'leather'],
  [/\/hall\/(house-table|bench|teacher-chair)\./, 'wood'],
  [/\/hall\/candle\./, 'wax'],
  [/\/props\/(boat|stand|willow|greenhouse|hagrid-hut)\./, 'wood'],
  [/\/props\/(bust|standing-stone|station)\./, 'stone'],
  [/\/castle\//, 'stone'],
  [/\/props\/express-coach\./, 'paint'],
  [/\/props\/express-engine\./, 'paint'],
];

const NAME_RULES = [
  [/glass/i, 'glass'],
  [/gold|brass|brazen|iron|steel|copper|bronze|cauldron|lantern|chrome|^grey$|^black$/i, 'metal'],
  [/bark|trunk|wood|plank|timber|table|bench|chair|interior/i, 'wood'],
  [/leaf|leaves|grass|flower|fern|foliage/i, 'foliage'],
  [/rock|stone|pebble|slate/i, 'stone'],
  [/cuero|leather/i, 'leather'],
  [/robe|cloak|cloth|fabric|banner|tent/i, 'cloth'],
  [/coal/i, 'stone'],
];

const byFile = (path) => FILE_RULES.find(([re]) => re.test(path))?.[1] ?? null;
const byName = (name) => NAME_RULES.find(([re]) => re.test(name))?.[1] ?? null;
const NAME_FIRST = /\/(kit\/hogwarts\/(birch|commontree|giantpine|pine)|props\/express-(engine|coach))\./;

export function classOf(rel, name = '', hasBase = true) {
  const path = `/${rel}`;
  let id;
  if (/frosted/i.test(name)) return { id: 'glass', ...CLASSES.glass, rough: [0.45, 0.45], hasBase };
  if (/glass/i.test(name)) id = 'glass';
  else if (/\/cast\//.test(path)) id = 'figure';
  else if (NAME_FIRST.test(path)) id = byName(name) ?? byFile(path);
  else id = byFile(path) ?? byName(name);
  id ??= 'paint';
  return { id, ...CLASSES[id], hasBase };
}
