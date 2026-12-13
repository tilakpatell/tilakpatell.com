// The party's sparks, paper, petals and rain at Granby Ct: every system
// ./heroset.js adds to its pool (./herofx.js), in the order it always added
// them, so each keeps its seed and its row in the pool's picture and nothing
// drawn changes. Moved out of ./heroset.js, which had grown past the 800
// lines a file keeps to.
//
// partyFx(fxOf, { n, low, place, at }) → { pyro, co2, cannons, glitter,
//   poppers, rockets, blast } (the handles the party fires and dims)
//   `fxOf(spec)` adds a system to the pool; `n(k)` scales a count by the
//   detail; `place`: { FLOOR, STAGE, DAIS, CARPET_END, GATE_Z, MANSION }, where
//   things stand; `at`: { proposal, bench, food }, the props the petals, the
//   rain and the steam come off

const pick = (list, i) => list[i % list.length];
const makeFx = (spec) => spec;

export function partyFx(fxOf, { n, low, place, at }) {
  const { FLOOR, STAGE, DAIS, CARPET_END, GATE_Z, MANSION } = place;
  const { proposal, bench, food } = at;
  const fountains = [];
  for (let z = CARPET_END + 0.5; z < GATE_Z - 1; z += 3) for (const s of [-1, 1]) fountains.push([s * 2.4, 0.1, z]);
  for (const [x, z] of [[-9.6, 0], [9.6, 0], [-9.6, 16.2], [9.6, 16.2], [-10.6, -6.5], [10.6, -6.5], [-10.6, -19.5], [10.6, -19.5]]) fountains.push([x, 0.1, z]);
  const per = low ? 36 : 80;
  fxOf(makeFx({ count: fountains.length * per, kind: 'fountain', shape: 'glow', size: 0.07, from: (i) => fountains[Math.floor(i / per)], color: (i) => (i % 3 ? 0xffd27a : 0xffffff), additive: true, life: 1.1, rate: 5.5, glow: 3, seed: 1 }));
  const pyroAt = Array.from({ length: 6 }, (_, i) => [STAGE.x1 - 0.4, STAGE.h, STAGE.z - 8 + i * 3.2]);
  const pyro = fxOf(makeFx({ count: n(6 * 80), kind: 'fountain', shape: 'glow', size: 0.1, from: (i) => pyroAt[i % 6], color: () => 0xffe8b0, additive: true, life: 1.3, rate: 10, glow: 0, seed: 2 }));
  const co2 = fxOf(makeFx({ count: n(300), kind: 'fountain', shape: 'glow', size: 0.6, from: (i) => [STAGE.x1 - 0.6, STAGE.h, STAGE.z + (i % 2 ? 2.4 : -2.4)], color: () => 0xdfe8ff, additive: true, life: 1.4, rate: 9, glow: 0, seed: 3 }));
  // (paper and petals at about the size they are, a little over: drawn bigger they hung in front of a
  // walker like tiles; ./herofx.js thins them near the eye)
  const CONFETTI = [0xff2fa0, 0xffd23a, 0x2fd0ff, 0x7aff6a, 0xffffff, 0xff6a2a];
  fxOf(makeFx({ count: n(2600), kind: 'fall', shape: 'confetti', size: 0.12, from: () => [FLOOR.x, 0, FLOOR.z], color: (i) => pick(CONFETTI, i), box: [16, 18, 13], rate: 1.1, seed: 4 }));
  // (and over the whole lawn: paper, marigold petals and hearts everywhere, all night)
  fxOf(makeFx({ count: n(2400), kind: 'fall', shape: 'confetti', size: 0.13, from: () => [0, 0, 10], color: (i) => pick(CONFETTI, i + 3), box: [44, 20, 44], rate: 0.9, seed: 17 }));
  fxOf(makeFx({ count: n(1400), kind: 'fall', shape: 'petal', size: 0.14, from: () => [FLOOR.x, 0, FLOOR.z], color: (i) => (i % 3 ? 0xff9a12 : 0xffd21e), box: [18, 16, 16], rate: 1, wind: [0.6, 0, 0.4], seed: 18 }));
  const cannons = [-9, 9].map((dz, k) => fxOf(makeFx({ count: n(700), kind: 'burst', shape: 'confetti', size: 0.15, from: () => [STAGE.x1 - 0.8, STAGE.h + 2, STAGE.z + dz], color: (i) => pick(CONFETTI, i + k), dir: [1, 1.1, -dz * 0.04], rate: 14, life: 7, seed: 5 + k })));
  fxOf(makeFx({ count: n(1200), kind: 'fall', shape: 'petal', size: 0.12, from: () => [0, 0, 30], color: (i) => (i % 4 ? 0xd8102e : 0xff7aa0), box: [4.5, 9, 13], rate: 1.2, wind: [0, 0, 2.2], seed: 6 }));
  fxOf(makeFx({ count: n(320), kind: 'fall', shape: 'petal', size: 0.12, from: () => [proposal.at.x, 0, proposal.at.z], color: (i) => (i % 3 ? 0xd8102e : 0xff9ab8), box: [4, 9, 4], rate: 1, seed: 7 }));
  fxOf(makeFx({ count: n(1100), kind: 'fall', shape: 'streak', size: 0.22, from: () => [-34, 0.4, -28], color: () => 0x9ad8ff, box: [4.5, 6, 4.5], rate: 9, seed: 8 }));
  fxOf(makeFx({ count: n(300), kind: 'fall', shape: 'streak', size: 0.2, from: () => [bench.rainAt[0], 0, bench.rainAt[2]], color: () => 0x9ad8ff, box: [2.2, 5.6, 1.6], rate: 8, seed: 9 }));
  fxOf(makeFx({ count: n(700), kind: 'rise', shape: 'heart', size: 0.4, from: () => [4, 0, 12], color: (i) => (i % 3 ? 0xff3a6a : 0xff9ab8), box: [40, 18, 40], rate: 0.8, seed: 10 }));
  fxOf(makeFx({ count: n(1800), kind: 'fireworks', shape: 'sparkle', size: 0.5, from: () => [0, 16, MANSION.front - 12], color: () => 0xffffff, additive: true, box: [36, 16, 14], life: 2.8, rate: 9, groups: 6, glow: 2.2, seed: 11 }));
  const glitter = fxOf(makeFx({ count: n(1200), kind: 'burst', shape: 'sparkle', size: 0.28, from: () => [DAIS.x, 1.6, DAIS.z], color: (i) => (i % 2 ? 0xffd86a : 0xe0e8ff), dir: [0, 1, 0], additive: true, rate: 11, life: 4.5, glow: 2.5, seed: 12 }));
  const poppers = [0, 1, 2].map((k) => fxOf(makeFx({ count: n(400), kind: 'burst', shape: 'confetti', size: 0.13, from: () => [0, 0, 0], color: (i) => pick(CONFETTI, i + k * 2), dir: [0, 1, 0.2], rate: 9, life: 3.5, seed: 13 + k })));
  // (the rockets the rail sets off: over the lawn here, and over the mela too)
  const rockets = [0, 1, 2].map((k) => fxOf(makeFx({ count: n(300), kind: 'burst', shape: 'sparkle', size: 0.55, from: () => [0, 0, 0], color: (i) => pick(CONFETTI, i + k), dir: [0, 0.15, 0], additive: true, rate: 11, life: 3, glow: 2.4, seed: 44 + k })));
  const blast = fxOf(makeFx({ count: n(1000), kind: 'burst', shape: 'glow', size: 1.1, from: () => [0, 0, 0], color: (i) => (i % 3 ? 0xff7a1e : 0xffd23a), dir: [0, 1, 0], additive: true, rate: 12, life: 1.8, glow: 3, seed: 16 }));
  fxOf(makeFx({ count: n(80), kind: 'rise', shape: 'glow', size: 0.5, from: () => [food.tawa.x, food.tawa.y, food.tawa.z], color: () => 0x8a8a8a, box: [0.4, 2.2, 0.4], rate: 0.8, glow: 0.4, seed: 17 }));
  fxOf(makeFx({ count: n(30), kind: 'rise', shape: 'glow', size: 0.32, from: () => [food.urn.x, food.urn.y, food.urn.z], color: () => 0x9a9a9a, box: [0.15, 1.2, 0.15], rate: 0.6, glow: 0.3, seed: 18 }));
  return { pyro, co2, cannons, glitter, poppers, rockets, blast };
}
