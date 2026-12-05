// Smoke rings, blown while a Middle-earth world gets ready (SmokeRings.jsx,
// on the Road's and Hobbiton's loading veils): hold to puff, and the longer
// the puff, the bigger and slower the ring; a quick one is small and quick,
// and sent up after a big one it catches it and goes through it. The rules
// are here, apart from the drawing; the box is the frame: height 0 at the
// pipe's bowl, 1 at the top, widths in the box's widths, time in seconds.
//
//   ringOf(id, at, held) → { id, at, size, speed, w0, life }   (held: s the puff was held)
//   heightAt(ring, t), widthAt(ring, t)
//   through(a, b) → when b goes through a, or null: b blown after a, quicker,
//     both still up as it catches it, and narrower than a's hole there
//   newRings() → { rings, threads, through, blown }
//   blow(state, ring) → the state with the ring up, what has faded let go, and
//     `threads` [{ a, b, t, y }]: the rings the new one will go through, when and how high

export const RINGS = {
  tap: 0.12, // s: a puff this short is the smallest ring
  full: 1.2, // s: one this long the biggest
  fast: 0.42, // heights a second, the smallest
  slow: 0.11, // the biggest
  small: 0.14, // widths across as it leaves the bowl, the smallest
  big: 0.36, // the biggest
  grow: 0.045, // widths a second it spreads as it rises
  life: 7, // s at most a ring stays
  top: 0.95, // it has faded by this height
  hole: 0.75, // the share of a ring's width another may pass through
  most: 12, // rings up at once
};

const clamp = (v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
const mix = (a, b, k) => a + (b - a) * k;

export function ringOf(id, at, held) {
  const size = clamp((held - RINGS.tap) / (RINGS.full - RINGS.tap));
  const speed = mix(RINGS.fast, RINGS.slow, size);
  return { id, at, size, speed, w0: mix(RINGS.small, RINGS.big, size), life: Math.min(RINGS.life, RINGS.top / speed) };
}

const age = (r, t) => Math.max(0, t - r.at);
export const heightAt = (r, t) => r.speed * age(r, t);
export const widthAt = (r, t) => r.w0 + RINGS.grow * age(r, t);

export function through(a, b) {
  if (!(b.at > a.at) || !(b.speed > a.speed)) return null;
  const t = (b.speed * b.at - a.speed * a.at) / (b.speed - a.speed);
  if (t > a.at + a.life || t > b.at + b.life) return null;
  if (widthAt(b, t) >= widthAt(a, t) * RINGS.hole) return null;
  return t;
}

export const newRings = () => ({ rings: [], threads: [], through: 0, blown: 0 });

export function blow(state, ring) {
  const up = state.rings.filter((r) => ring.at < r.at + r.life);
  const threads = [];
  for (const r of up) {
    const t = through(r, ring);
    if (t !== null) threads.push({ a: r.id, b: ring.id, t, y: heightAt(ring, t) });
  }
  const rings = [...up, ring].slice(-RINGS.most);
  return { rings, threads, through: state.through + threads.length, blown: state.blown + 1 };
}
