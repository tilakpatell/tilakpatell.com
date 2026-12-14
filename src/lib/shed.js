// What a scene gives up when its frames run late, in one order, so a picture
// scaled down is the same kind of picture with less in it (the owner's rule,
// "Photoreal", docs/health/RULES.md: it scales by the device, never by
// looking drawn; docs/decisions/2026-12-14-one-shedding-order.md). Pure.
//
// The dearest extras go first, each made lighter before anything is taken
// away: the ray-marched volumes' steps, the screen-space bounce, reflections
// and rays, the occlusion, the shadow map's size and cascades, the bloom's
// mips, the multisampling. Then density: grass, props, how far things are
// drawn. A scene's shadows go last of all, since a picture with no shadows is
// nearer a different picture than any row above it.
//
// What is never shed is KEPT: the resolution on a device that holds sharp
// (lib/device's holdsSharp; Low and Mid soften first, runtime/quality.js),
// the materials' maps, the tone map and the light model.
//
// `keep` is the share of the thing a ladder that can scale it keeps at that
// row (a march's steps, a shadow map's side, a count); 0 is off. A ladder
// that can only turn the thing off turns it off at its row.
//
// SHED, KEPT
// shedOrder(has) → the rows a scene has, in order (`has`: a list, a set or
//   an object of keys with truthy values)
// shedAt(level, has) → { key: keep } for the rows shed at that level (level 1
//   is the first row the scene has)
// shedLevels(has) → how many levels the scene has to give

const row = (key, kind, keep, what) => Object.freeze({ key, kind, keep, what });

export const SHED = Object.freeze([
  row('volumes', 'extra', 0.5, 'ray-marched volumes and fog: half the steps'),
  row('gi', 'extra', 0, 'the screen-space bounce and its denoise'),
  row('reflections', 'extra', 0, 'screen-space reflections: the environment map stays'),
  row('rays', 'extra', 0, 'god rays and the lens flare'),
  row('occlusion', 'extra', 0, 'ambient occlusion'),
  row('shadowDetail', 'extra', 0.5, 'the shadow map at half its side, a cascade fewer'),
  row('bloom', 'extra', 0, 'the bloom and its mips'),
  row('msaa', 'extra', 0, 'multisampling, for SMAA where that is allowed'),
  row('grass', 'density', 0.5, 'half the blades'),
  row('props', 'density', 0.5, 'half the clutter and far props'),
  row('reach', 'density', 0.75, 'three quarters of the draw distance'),
  row('shadows', 'last', 0, 'the shadows themselves'),
]);

export const KEPT = Object.freeze(['resolution', 'maps', 'toneMap', 'lightModel']);

const asSet = (has) => {
  if (has == null) return null;
  if (has instanceof Set) return has;
  if (Array.isArray(has)) return new Set(has);
  return new Set(Object.keys(has).filter((k) => has[k]));
};

export function shedOrder(has = null) {
  const set = asSet(has);
  return set ? SHED.filter((r) => set.has(r.key)) : [...SHED];
}

export const shedLevels = (has = null) => shedOrder(has).length;

export function shedAt(level = 0, has = null) {
  const out = {};
  const n = Math.max(0, Math.floor(Number.isFinite(level) ? level : 0));
  for (const r of shedOrder(has).slice(0, n)) out[r.key] = r.keep;
  return out;
}
