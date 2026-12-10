// The way in, under the cover (WayCover.jsx): what a page changed into from the map comes in by.
// A world is come down into: the cloud the dive went into goes on past, its wisps falling by
// toward the eye, and parts from the middle onto the world once it has drawn, the card saying
// who you are there now. A page is flown into: it comes up out of the distance to the screen.
//
// A wisp falls at one speed, so its depth is linear in time and its size the true perspective
// of it, eye / (eye − z): the browser's own 3D draws it (a CSS perspective of `eye`), on the
// compositor, so a world being made under the cover never stutters it. The stream is even from
// its first frame (each wisp begun a share of its fall ago), with no gap and no clump. Pure,
// tested; the puff each wisp is cut from is painted once (cloudPuff.js).

export const ARRIVAL = Object.freeze({
  eye: 900, // px: the perspective the wisps and a page are seen with
  far: -2700, // px: where a wisp starts falling from (a quarter of its size)
  near: 600, // px: where it has gone by, beside the eye (three times its size)
  fall: 2.2, // s a wisp takes from far to near
  wisps: 14,
  jitter: 0.3, // how far a wisp's place in the stream is moved off even, a share of a gap
  part: 900, // ms the cloud parts over, onto the world
  soft: 0.18, // the parting's soft edge, a share of the way to the far corner
  fly: 700, // ms a page takes to come up to the screen
  from: -1800, // px: where a page comes from (a third of its size)
});

// the part's start: its hole's soft edge just short of the middle, the screen covered
export const PART_FROM = -ARRIVAL.soft;

// the size a thing at depth z (toward the eye, px) is drawn at
export const seen = (z, eye = ARRIVAL.eye) => eye / (eye - z);

const frac = (x) => ((x % 1) + 1) % 1;

// a wisp's depth at time t (s since the cover came up)
export function depthAt(w, t) {
  const { far, near, fall } = ARRIVAL;
  return far + (near - far) * frac((t - w.delay) / fall);
}

// a small seeded generator (mulberry32), so the wisps lie the same every time
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The wisps: { x, y (where it falls past, a share of the half screen across and up), size (a
// share of the screen's longer side), delay (s: begun already, so the stream is full at once),
// turn (deg), light (0 … 1: how much of the sun is on it) }.
export function wispsOf(n = ARRIVAL.wisps, seed = 7) {
  const r = seeded(seed);
  const out = [];
  for (let i = 0; i < n; i++) {
    const place = (i + (r() * 2 - 1) * ARRIVAL.jitter) / n;
    out.push({
      x: r() * 2 - 1,
      y: r() * 2 - 1,
      size: 0.45 + r() * 0.45,
      delay: -place * ARRIVAL.fall - (place < 0 ? ARRIVAL.fall : 0),
      turn: Math.round(r() * 360),
      light: r(),
    });
  }
  return out;
}

// The parting's mask at share p of its way (PART_FROM … 1): [hole, edge] in percent of the way
// to the far corner; clear inside the hole, the cover whole past its edge.
export const partStops = (p) => [p * 100, (p + ARRIVAL.soft) * 100];
