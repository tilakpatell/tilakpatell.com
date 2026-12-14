// The numbers a built room’s picture rests on, for both renderers: how a
// floor takes its mirror, and what each quality level spends on the room’s
// cube, the mirror, the lamps’ shadows and the occlusion. Every level has
// every one of them, the lighter levels a cheaper one (a smaller cube, a
// mirror at fewer pixels drawn every other frame, fewer taps), never none:
// the owner, 2026-12-14, “Give low everything too just make it work”.
// Pure; ./room.js (classic) reads these rows, and the node renderer’s twin, not
// written yet, is to read the same, so the two cannot drift.
//
//   MIRROR: how a floor reads the mirror’s picture
//     lean: how far the surface’s own normal (its x and z, in the world) slides the picture, so a plate’s
//       relief ripples what it reflects
//     blur: mip levels a unit of roughness; spread: [a, b], the taps’ reach in texels, a + b × the level
//     taps: [[dx, dy, weight]], five, their weights summing to 1
//     fade: [from, to]: the roughness over which the mirror gives way to the room’s cube; most: the
//       brightest a mirrored texel may be (a lamp seen in a polished floor glares, it does not white out);
//       glint: the brightest a lamp’s own highlight on a mirroring floor may be
//   mirrorShare(roughness, strength) → 0 … strength: how much of the mirror a surface of that roughness
//     shows in place of the room’s cube: all of it up to fade[0], none from fade[1]
//   LEVELS: { [level]: { tex, deck, cube, mirror, mirrorEvery, sun, shadow, shadowEvery, occlusion: { samples, scale }, msaa } }
//     tex: a painted tile’s side, texels (./maps.js: the deck’s is `deck`, the lesser surfaces half);
//     cube: the room’s cube’s face; mirror: its picture’s share of the drawn size; mirrorEvery: frames
//     between its draws; sun, shadow: the sun’s and a lamp’s shadow map’s side; shadowEvery: frames between
//     a lamp’s shadow draws; occlusion: its taps a pixel and its share of the drawn size; msaa: samples
//   levelOf(level) → its row (High’s for a name it does not know)

export const MIRROR = Object.freeze({
  lean: 0.035,
  blur: 8,
  spread: Object.freeze([1.5, 2]),
  taps: Object.freeze([Object.freeze([0, 0, 0.4]), Object.freeze([1, 0.5, 0.15]), Object.freeze([-1, -0.5, 0.15]), Object.freeze([-0.5, 1, 0.15]), Object.freeze([0.5, -1, 0.15])]),
  fade: Object.freeze([0.3, 0.72]),
  most: 2.6,
  glint: 3.5,
});

const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export const mirrorShare = (roughness, strength = 1) => strength * (1 - smooth(MIRROR.fade[0], MIRROR.fade[1], roughness));

const row = (tex, deck, cube, mirror, mirrorEvery, sun, shadow, shadowEvery, samples, scale, msaa) =>
  Object.freeze({ tex, deck, cube, mirror, mirrorEvery, sun, shadow, shadowEvery, occlusion: Object.freeze({ samples, scale }), msaa });
// (High and Ultra are the reference’s own presets; Mid and Low are its rows with the occlusion and the mirror
// it switched off put back, cheaper)
export const LEVELS = Object.freeze({
  low: row(512, 512, 128, 0.25, 2, 2048, 512, 3, 6, 0.5, 0),
  mid: row(1024, 1024, 256, 0.5, 1, 2048, 1024, 1, 8, 0.5, 2),
  high: row(1024, 1024, 256, 0.5, 1, 4096, 1024, 1, 12, 1, 4),
  ultra: row(1024, 2048, 256, 0.75, 1, 4096, 2048, 1, 12, 1, 4),
});
export const levelOf = (level) => LEVELS[level] ?? LEVELS.high;
