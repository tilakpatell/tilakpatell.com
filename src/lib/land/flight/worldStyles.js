// A world's art style on Astra's ground (the owner, 2026-12-14: "Rick and morty the worlds can be that
// photorealsitic too. I just want it like so its rick and morty themed"; docs/health/RULES.md, "Art style"). A
// style changes what is designed and never what is lit: it is applied to Astra's shading INPUTS, the ground's
// mineral colour, the air's scattering, its haze and cloud, and where each scanned ground material lies. It is never
// a filter over the finished frame, so the key, the sky's light, shadows and every material's response stay real.
//
// The Rick and Morty style, in the show's own terms made physical:
//   - a sky of one hue family, zenith to horizon (amber over Gazorpazorp, sulphur over Gear World): the air's
//     Rayleigh triple is set from the show's zenith colour, so the sky, its light on the ground and its sunset (the
//     complement, as Mars's is blue) all follow from one air;
//   - ground in the show's saturated mineral colour: Astra tints its scanned layers to the world's mineral, so the
//     colour is the show's and the grain, the normal and the gloss are the scans';
//   - bold, simple ground: few materials, each over a broad range of slope (rock, scree, one plain), where a
//     photoreal world mixes six. A world's rule table says so, in the shape Astra's cover reads (its `materials`);
//   - its plants and built things are the show's own models, carried from the world's hand-made row.
//
// A world's look is read from its atlas entry (docs/superpowers/evidence/rm-atlas/worlds/): the colours are the
// entry's sampled ones, named here by what they are. A colour the entry sampled at dusk is marked `dusk` and is not
// used for the air: a dusk sky is the sun's path through the air, not the air's own colour.
//
//   STYLES → { 'rick-and-morty': { looks: { <world>: { ground, rock, zenith, horizon, haze, cloud, cloudColour, rules } } } }
//   rayOf(colour, strength) → Astra's Rayleigh triple for a sky of that colour, its strongest band `strength`
//   styleOf(row, base) → null, or { astra: { tint, ray, cloud, world }, materials, site: { cloudColour, rock } }:
//     what the style sets on the world (over the row's own `astra`), the ground's rule table, and the site's colours
//   checkRules(rules) → the problems with a rule table, in words ([] when Astra's cover will take it)

const INF = 1e9;
export const ROLES = Object.freeze(['rock', 'scree', 'soil', 'grass', 'snow', 'sand']);
export const RULE_FIELDS = Object.freeze(['slope', 'z', 'shore', 'wet', 'wood', 'height', 'biome']);
export const RULES_MOST = 16;

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const numberOf = (hex) => parseInt(hex.slice(1), 16);

// (the sky is the light the air scatters: its colour's linear bands, the strongest at `strength`, none under a
// twelfth of it, since an air that scattered nothing in a band would leave that band black at the horizon)
export function rayOf(colour, strength = 0.3) {
  const bands = rgb(colour).map(linear);
  const most = Math.max(...bands, 1e-6);
  return bands.map((b) => Math.round(Math.max(b / most, 1 / 12) * strength * 1e4) / 1e4);
}

// the show's bold ground: stone where it is steep, its rubble under it, one plain everywhere else
const BOLD = (plain) => Object.freeze([Object.freeze({ layer: 'rock', slope: [0.45, INF] }), Object.freeze({ layer: 'scree', slope: [0.27, 0.45] }), Object.freeze({ layer: plain })]);

const look = (o) => Object.freeze({ haze: null, cloud: null, cloudColour: null, rock: null, zenith: null, horizon: null, ground: null, rules: null, ...o });

export const STYLES = Object.freeze({
  'rick-and-morty': Object.freeze({
    looks: Object.freeze({
      // an orange dust plain with red-orange mesas under an amber sky, heavy with dust
      // (its ground layered by cause as any of Astra's deserts is, its six scans tinted to the dust: the owner, 2026-12-16,
      // "AAA photorealistic and not cartoony"; the bold three-material table was the cartoon's)
      gazorpazorp: look({ ground: '#dc9030', rock: '#bd5c27', zenith: '#e7b02f', horizon: '#e98e1c', haze: 0.8, cloud: 0 }),
      // a flooded basin: the entry's sky is a sunset; its daytime sky, seen through a window, is pale mint
      birdworld: look({ ground: '#5a543c', zenith: '#d7f8de', dusk: '#e2a370', haze: 0.3, cloud: 0.35, cloudColour: '#f4ece0' }),
      // an Earth: a flat clear blue with flat white cloud
      cronenberg: look({ ground: '#88927b', zenith: '#94d5ee', horizon: '#ecf9fc', haze: 0.2, cloud: 0.4, cloudColour: '#e5fdfe' }),
      // pink skies over pink water and coral sand (the entry's pictures are at sunset; the show's Squanch is pink by day)
      squanch: look({ ground: '#f07f5f', zenith: '#f9a5a4', horizon: '#f7b8a9', haze: 0.35, cloud: 0.3, cloudColour: '#ef9a63' }),
      // slate-blue nitrogen ice under a dark teal sky, all but airless
      pluto: look({ ground: '#5a6271', rock: '#3e4c5e', zenith: '#0b3545', haze: 0, cloud: 0, rules: Object.freeze([Object.freeze({ layer: 'rock', slope: [0.5, INF] }), Object.freeze({ layer: 'snow' })]) }),
      // a sulphur-yellow sky over brass and blue-black metal: the ground is its city's, bare stone and plate
      gearworld: look({ ground: '#866973', rock: '#151c24', zenith: '#e4e570', horizon: '#e4ea73', haze: 0.75, cloud: 0, rules: BOLD('scree') }),
      // violet mesas and teal ground under a pale yellow-green sky; its pink trees are the world's own models
      resort: look({ ground: '#345e7a', rock: '#654d7c', zenith: '#d8e69a', horizon: '#f1f1b2', haze: 0.25, cloud: 0.15 }),
      // (the entry shows an interior alone: no ground or sky colour is known, so the base's stand)
      nuptia: look({}),
      // grey-brown dirt and near-black rock fins; the entry's red sky is dusk, so the air keeps its base's
      purge: look({ ground: '#5c4e4b', rock: '#2f2526', dusk: '#e04f3e', haze: 0.6, cloud: 0.1, rules: BOLD('soil') }),
      // light green lawn under a pale cyan sky with white cumulus
      snakeplanet: look({ ground: '#81a260', zenith: '#bbe9ea', haze: 0.2, cloud: 0.45, cloudColour: '#dbf4f1' }),
    }),
  }),
});

export function checkRules(rules) {
  const out = [];
  if (!Array.isArray(rules) || !rules.length) return ['no rules'];
  if (rules.length > RULES_MOST) out.push(`${rules.length} rules, and a world may have ${RULES_MOST}`);
  rules.forEach((r, i) => {
    if (!ROLES.includes(r.layer)) out.push(`rule ${i} names "${r.layer}", not one of Astra's roles`);
    for (const [k, v] of Object.entries(r)) {
      if (k === 'layer') continue;
      if (!RULE_FIELDS.includes(k)) out.push(`rule ${i} reads "${k}"`);
      else if (k !== 'biome' && !(Array.isArray(v) && v[0] < v[1])) out.push(`rule ${i}'s ${k} wants [low, high]`);
    }
  });
  if (Object.keys(rules.at(-1)).length !== 1) out.push('the last rule must hold everywhere (a layer and nothing else)');
  return out;
}

export function styleOf(row, base = null) {
  const style = row?.style ? STYLES[row.style] : null;
  const l = style?.looks?.[row.id];
  if (!l) return null;
  const astra = {};
  if (l.ground) astra.tint = numberOf(l.ground);
  // (the air keeps its base's strength: how much it scatters is the world's, which band it scatters most is the style's)
  if (l.zenith && (base?.air ?? 1) > 0) astra.ray = rayOf(l.zenith, Math.max(...(base?.ray ?? [0.3]), 0.02));
  if (l.cloud !== null) astra.cloud = l.cloud;
  if (l.haze !== null) astra.world = { haze: l.haze };
  return {
    astra,
    // (the default six scans, tinted by Astra to the world's mineral, laid by the style's own table)
    materials: l.rules ? { layers: [], rules: l.rules.map((r) => ({ ...r })) } : null,
    site: { cloudColour: l.cloudColour, rock: l.rock },
  };
}
