// What a scene gives up when its frames run late, in one order, so a picture
// scaled down is the same picture with less in it. Two of the owner's rules
// (docs/health/RULES.md, "Photoreal"; docs/decisions/2026-12-14-one-shedding-order.md):
// "scale it properly but it should be photorealisitc regardless", and of the
// weak machines, "Give low everything too just make it work … just increase
// performance or lower draw distance etc". So a row here makes a thing
// lighter and never takes it away: every `keep` is a share above nothing.
// Pure.
//
// A weak device (Low and Mid) gives up, in the owner's order: the render
// resolution, the draw distance, the counts, the sizes of maps, the steps of
// a march and the samples of a pass, then how often things are refreshed.
// A device that holds sharp (lib/device's holdsSharp: High and Ultra) never
// gives up its resolution, and gives up what is seen least first: steps and
// samples, the sizes of maps, the refresh rates, and only then counts and
// the draw distance.
//
// What no device sheds is KEPT: a feature itself (a shadow, an atmosphere, a
// reflection, a cloud: lighter, never gone, never a stand-in), the
// materials' maps as a kind (colour, normal, roughness, metalness), the tone
// map and the light model.
//
// SHED, KINDS, KEPT
// shedOrder(has, { sharp }) → the rows a scene has, in its device's order
//   (`has`: a list, a set or an object of keys with truthy values; none, all)
// shedAt(level, has, { sharp }) → { key: keep } for the rows shed at that
//   level (level 1 is the first row the scene has)
// shedLevels(has, { sharp }) → how many levels the scene has to give

const row = (key, kind, keep, what) => Object.freeze({ key, kind, keep, what });

export const SHED = Object.freeze([
  row('resolution', 'resolution', 0.67, 'the render resolution, brought back up to the screen: a weak device only'),
  row('reach', 'reach', 0.75, 'three quarters of the draw distance'),
  row('grass', 'count', 0.5, 'half the blades'),
  row('props', 'count', 0.5, 'half the clutter and far props'),
  row('particles', 'count', 0.5, 'half the particles'),
  row('shadowDetail', 'maps', 0.5, 'the shadow map at half its side, a cascade fewer'),
  row('bloom', 'maps', 0.5, 'the bloom from half its mips'),
  row('volumes', 'steps', 0.5, 'ray-marched volumes and fog: half the steps'),
  row('gi', 'steps', 0.5, 'the screen-space bounce: half the slices and steps'),
  row('reflections', 'steps', 0.5, 'screen-space reflections: half the steps'),
  row('rays', 'steps', 0.5, 'god rays: half the samples'),
  row('occlusion', 'steps', 0.5, 'ambient occlusion: half the samples'),
  row('msaa', 'steps', 0.5, 'multisampling: half the samples'),
  row('rates', 'rate', 0.5, 'shadow maps, probes and the sky’s bake refreshed every other frame'),
]);

// the kinds in the order each device gives them up
export const KINDS = Object.freeze({
  weak: Object.freeze(['resolution', 'reach', 'count', 'maps', 'steps', 'rate']),
  sharp: Object.freeze(['steps', 'maps', 'rate', 'count', 'reach']),
});

export const KEPT = Object.freeze(['feature', 'maps', 'toneMap', 'lightModel']);

const asSet = (has) => {
  if (has == null) return null;
  if (has instanceof Set) return has;
  if (Array.isArray(has)) return new Set(has);
  return new Set(Object.keys(has).filter((k) => has[k]));
};

export function shedOrder(has = null, { sharp = true } = {}) {
  const set = asSet(has);
  const kinds = sharp ? KINDS.sharp : KINDS.weak;
  return kinds.flatMap((kind) => SHED.filter((r) => r.kind === kind && (!set || set.has(r.key))));
}

export const shedLevels = (has = null, opts) => shedOrder(has, opts).length;

export function shedAt(level = 0, has = null, opts) {
  const out = {};
  const n = Math.max(0, Math.floor(Number.isFinite(level) ? level : 0));
  for (const r of shedOrder(has, opts).slice(0, n)) out[r.key] = r.keep;
  return out;
}
