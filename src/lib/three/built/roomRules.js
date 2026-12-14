// The numbers a built room’s picture rests on, for both renderers: how a
// floor takes its mirror, and what each quality level spends on the room’s
// cube, the mirror, the lamps’ shadows and the occlusion. Every level has
// every one of them, the lighter levels a cheaper one (a smaller cube, a
// mirror at fewer pixels drawn every other frame, fewer taps), never none:
// the owner, 2026-12-14, “Give low everything too just make it work”.
// Pure; ./room.js (classic) and ./roomNodes.js (the node renderer) read the
// same rows, so the two cannot drift.
//
//   MIRROR: how a floor reads the mirror’s picture
//     lean: how far the surface’s own normal (its x and z, in the world) slides the picture, so a plate’s
//       relief ripples what it reflects
//     blur: mip levels a unit of roughness; spread: [a, b], the taps’ reach in texels, a + b × the level
//     taps: [[dx, dy, weight]], five, their weights summing to 1
//     fade: [from, to]: the roughness over which the mirror gives way to the room’s cube; most: the
//       brightest a mirrored texel may be (a lamp seen in a polished floor glares, it does not white out)
//   mirrorShare(roughness, strength) → 0 … strength: how much of the mirror a surface of that roughness
//     shows in place of the room’s cube: all of it up to fade[0], none from fade[1]
//   LEVELS: { [level]: { cube, mirror, mirrorEvery, shadow, shadowEvery, occlusion: { samples, scale }, bevel } }
//     cube: the room’s cube’s face, texels; mirror: its picture’s share of the drawn size; mirrorEvery:
//     frames between its draws; shadow: a lamp’s shadow map’s side; shadowEvery: frames between a still
//     lamp’s shadow draws; occlusion: its taps a pixel and its share of the drawn size; bevel: whether
//     a box’s edges are chamfered
//   levelOf(level) → its row (High’s for a name it does not know)

export const MIRROR = Object.freeze({
  lean: 0.035,
  blur: 8,
  spread: Object.freeze([1.5, 2]),
  taps: Object.freeze([Object.freeze([0, 0, 0.4]), Object.freeze([1, 0.5, 0.15]), Object.freeze([-1, -0.5, 0.15]), Object.freeze([-0.5, 1, 0.15]), Object.freeze([0.5, -1, 0.15])]),
  fade: Object.freeze([0.3, 0.72]),
  most: 2.6,
});

const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export const mirrorShare = (roughness, strength = 1) => strength * (1 - smooth(MIRROR.fade[0], MIRROR.fade[1], roughness));

const row = (cube, mirror, mirrorEvery, shadow, shadowEvery, samples, scale, bevel) =>
  Object.freeze({ cube, mirror, mirrorEvery, shadow, shadowEvery, occlusion: Object.freeze({ samples, scale }), bevel });
export const LEVELS = Object.freeze({
  low: row(64, 0.25, 2, 512, 3, 6, 0.5, false),
  mid: row(128, 0.5, 1, 1024, 2, 8, 0.5, true),
  high: row(256, 0.5, 1, 1024, 1, 12, 1, true),
  ultra: row(256, 0.75, 1, 2048, 1, 16, 1, true),
});
export const levelOf = (level) => LEVELS[level] ?? LEVELS.high;
