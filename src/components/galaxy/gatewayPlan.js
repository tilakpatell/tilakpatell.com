// The hyperspace gate's frame, as numbers (gatewayFrame.js builds it; tested
// in Node). Everything is in gate radii: 1 is the place's own size.
//
// The gate is a station, built the way that galaxy builds: one great ring of
// grey plate, deep as well as wide, standing round the mouth; its front
// stepped down to a throat that slopes in to it, a trench of lights cut round
// its outer wall, hyperdrive nacelles slung outside it on heavy anchors, a
// command tower on its upper arc, and one stretch still bare girders, never
// finished. Field projectors stand round the inner terrace; between the ring
// and the mouth a lighter ring turns. The mouth is flat: a sheet of
// hyperspace across the middle that you look down into.
//
// Its axis is y: +y is its front, the face turned to whoever arrives. An
// angle round it runs from +x toward +z, and +z is up once it is stood in
// the map (gateway.js), so the tower sits at a quarter turn.
//
// One thing has to stay true, and the tests hold it: the whole frame stays
// outside the mouth and inside where the ship is taken through (the place's
// reach, universes.js: 1.45), so nobody is ever flown through a girder.
//
// ringOutline() → the ring's section, closed, [radius, along the axis]
//   pairs, anticlockwise (its outside on the right as you go round).
// podOutline() → a nacelle's profile for a lathe, [radius, along its axis].
// inGap(angle) → is that stretch of the ring the unfinished one?
// spotsOf(count, phase) → the angles round a ring of `count` things.
// shellOf() → [least, most]: how near the middle the frame comes, and how far out.
// mouthLight([x, y], [nx, ny]) → 0 … 1: how much of the mouth's light a face
//   at that point of the section takes, facing that way.
// alongOutline(outline, [x, y]) → how far along the outline (from its first
//   corner, in gate radii) the nearest point of it to that one lies.
// outlineLength(outline) → all the way round it.

// the mouth's radius: the sheet of hyperspace across the middle (its torn edge reaches a little past, to the ring that turns)
export const MOUTH = 0.7;
// where the place takes the ship through (universes.js's `reach`)
export const THROUGH = 1.45;

const TAU = Math.PI * 2;

// The ring's section. Its inner face stands round the mouth; its front
// slopes out from there (the throat) and then steps up, terrace by terrace,
// to the rim; its outer wall is tall, with the trench cut in it; its back is
// flat with a raised tier.
export const RING = Object.freeze({
  inner: 0.8,
  outer: 1.25,
  back: 0.2, // how far its back face stands behind its middle
  rim: 0.09, // how far forward its rim's front corner stands
  lip: 0.02, // and the front end of its inner face
  aft: 0.15, // and the back end of it
  trench: Object.freeze({ half: 0.016, deep: 0.03, at: -0.04 }),
  bevel: 0.02,
  rise: 0.01, // how far a riser leans, across
});
// the front's terraces, the outmost first: each a shelf from `out` in to `in`, standing `y` forward; the throat slopes in from the last
export const TERRACES = Object.freeze([Object.freeze({ out: 1.215, in: 1.02, y: 0.12 }), Object.freeze({ out: 1.01, in: 0.9, y: 0.09 })]);
// and the back's one tier, proud of the back face
export const BACK_TIER = Object.freeze({ in: 0.98, out: 1.16, y: 0.22 });
// the shelves machinery can stand on: [from, to, how far off the middle, which face (1 front, −1 back)]
export const SHELVES = Object.freeze([
  ...TERRACES.map((t) => Object.freeze([t.in, t.out, t.y, 1])),
  Object.freeze([RING.inner + 0.06, BACK_TIER.in - RING.rise, RING.back, -1]),
  Object.freeze([BACK_TIER.in, BACK_TIER.out, BACK_TIER.y, -1]),
  Object.freeze([BACK_TIER.out + RING.rise, RING.outer - RING.bevel, RING.back, -1]),
]);
// the outer wall's two stretches, either side of the trench: [from, to] along the axis
export const WALLS = Object.freeze([Object.freeze([-RING.back + RING.bevel, RING.trench.at - RING.trench.half]), Object.freeze([RING.trench.at + RING.trench.half, RING.rim])]);

export function ringOutline() {
  const { inner: a, outer: b, back, rim, lip, aft, trench: n, bevel: c, rise } = RING;
  const front = [];
  TERRACES.forEach((t, i) => {
    // (down the riser from the terrace outside, then along this one)
    if (i > 0) front.push([t.out, t.y]);
    front.push([t.in, t.y]);
  });
  return [
    [a, -aft],
    [a + 0.06, -back],
    [BACK_TIER.in - rise, -back],
    [BACK_TIER.in, -BACK_TIER.y],
    [BACK_TIER.out, -BACK_TIER.y],
    [BACK_TIER.out + rise, -back],
    [b - c, -back],
    [b, -back + c],
    [b, n.at - n.half],
    [b - n.deep, n.at - n.half],
    [b - n.deep, n.at + n.half],
    [b, n.at + n.half],
    [b, rim],
    [TERRACES[0].out, TERRACES[0].y],
    ...front,
    // (the throat, sloping in to the inner face's front end)
    [a, lip],
  ];
}

// The stretch left unfinished: bare ribs and girders, from one angle round to the other
export const GAP = Object.freeze({ from: (203 / 360) * TAU, to: (256 / 360) * TAU, ribs: 9 });
export const inGap = (angle) => {
  const a = ((angle % TAU) + TAU) % TAU;
  return a > GAP.from && a < GAP.to;
};

// The hyperdrive nacelles: pods along the axis, standing off the outer wall
// on heavy anchors, their middles `at` along the axis and their nozzles aft
// (−y). One would sit in the gap: its anchor was built and it was never hung.
export const NACELLE = Object.freeze({ count: 6, radius: 0.052, long: 0.54, flare: 0.06, stand: 0.022, at: -0.05 });
export const nacelleAt = () => RING.outer + NACELLE.stand + NACELLE.radius;
export function podOutline() {
  const { radius: r, long: l, flare: f } = NACELLE;
  const h = l / 2;
  // from its nose back to the nozzle's lip, then in to the cup the fire sits in
  return [
    [0, h],
    [r * 0.4, h * 0.94],
    [r * 0.82, h * 0.72],
    [r, h * 0.42],
    [r, -h * 0.5],
    [r * 0.84, -h * 0.62],
    [f, -h],
    [f * 0.8, -h],
    [r * 0.5, -h * 0.74],
    [0, -h * 0.74],
  ];
}

// The field projectors: towers round the inner terrace, each turned in at
// the mouth. One would stand in the gap: it was never raised.
export const EMITTER = Object.freeze({ count: 8, radius: 0.96, tall: 0.045, phase: TAU / 16 });

// The ring that turns between the mouth and the great ring, and the spines on it
export const COLLIMATOR = Object.freeze({ radius: 0.762, wide: 0.024, deep: 0.03, spines: 12, long: 0.02, turn: 0.05 });

// The command tower, on the top terrace at the top of the ring: each block
// [across (out from the middle), along the axis, round the ring], and how
// far it stands off the terrace; two globes on its bridge
export const TOWER = Object.freeze({
  at: TAU / 4,
  radius: 1.12,
  blocks: Object.freeze([
    Object.freeze({ size: [0.095, 0.04, 0.2], off: 0.02 }), // its foot
    Object.freeze({ size: [0.07, 0.03, 0.13], off: 0.055 }),
    Object.freeze({ size: [0.04, 0.05, 0.055], off: 0.095 }), // its neck
    Object.freeze({ size: [0.046, 0.022, 0.17], off: 0.131 }), // the bridge, wide across the top
  ]),
  globe: Object.freeze({ radius: 0.015, apart: 0.058, off: 0.155 }),
});

// The mouth is the gate's lamp: its glare stands round the middle as a ball
// of light, the mouth's own width. A face takes more of it the nearer it
// stands and the more it is turned to it; and since the ball is wide, a face
// turned side-on to its middle still sees the half of it that stands above
// its own horizon (so the terraces are lit, front and back, and only the
// outer wall is dark).
export function mouthLight([x, y], [nx, ny]) {
  const d = Math.hypot(x, y);
  const s = Math.min(1, MOUTH / d); // (the sine of the ball's half-width, seen from there)
  const turned = -(x * nx + y * ny) / d;
  return s * s * Math.max(0, (turned + s) / (1 + s));
}

export const outlineLength = (outline) => outline.reduce((sum, p, i) => sum + Math.hypot(outline[(i + 1) % outline.length][0] - p[0], outline[(i + 1) % outline.length][1] - p[1]), 0);

export function alongOutline(outline, [x, y]) {
  let best = [Infinity, 0];
  let v0 = 0;
  outline.forEach(([ax, ay], i) => {
    const [bx, by] = outline[(i + 1) % outline.length];
    const len = Math.hypot(bx - ax, by - ay);
    const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / (len * len)));
    const far = Math.hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t);
    if (far < best[0]) best = [far, v0 + t * len];
    v0 += len;
  });
  return best[1];
}

export const spotsOf = (count, phase = 0) => Array.from({ length: count }, (_, i) => phase + (i / count) * TAU);

// How near the middle the frame comes (a spine's tip), and how far out (a
// nacelle's nozzle, its furthest corner from the middle)
export function shellOf() {
  const least = COLLIMATOR.radius - COLLIMATOR.wide / 2 - COLLIMATOR.long;
  const ring = Math.max(...ringOutline().map(([x, y]) => Math.hypot(x, y)));
  const pod = Math.hypot(nacelleAt() + NACELLE.flare, NACELLE.long / 2 + Math.abs(NACELLE.at));
  const top = TERRACES[0].y + TOWER.globe.off + TOWER.globe.radius;
  const tower = Math.hypot(TOWER.radius + TOWER.blocks[0].size[0] / 2, top, TOWER.blocks.at(-1).size[2] / 2);
  return [least, Math.max(ring, pod, tower)];
}
