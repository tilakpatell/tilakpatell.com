// Getting away from a black hole (maw.js), and what it's like depends on
// where you were in its grip. Pure numbers, so it's tested in Node: the
// scene reads them each frame (its lens, its shake, its glare, the ship's
// drift) and says what happened.
//
// You're free once you're clearly winning, going away from it, having been
// held at least ESCAPE.least: its hold fallen to under half its worst (and
// under ESCAPE.free), or outrun, going away ESCAPE.outrun times faster than
// it draws you in (the pulse drive opening up: the moment you tear loose).
// How you got out is where you were at its worst:
// - narrow: from deep in (ESCAPE.narrow of the way to the point of no
//   return): the lens drawn in tight as it has you, then let go wide, the
//   ship shaking itself loose, a hard flash, flung out;
// - pole: up over one of its poles, along the jet: flung out along its axis
//   in the jet's blue-white light;
// - disk: through its disk, going round with it: slung on round with the
//   swirl and out, the slingshot, in its warm light;
// - open: anywhere else: let go, the shaking settling.
// Each has its own feel over ESCAPE.secs[kind]: fov (degrees on the lens),
// shake, flare (the glare, 1 none), and fling: map units a second along
// `way` (a unit vector: out from it, round with its disk or up its axis).
//
// A jump fired in its grip strains against it first: strainFor(k) seconds,
// its pull still on you (it can win), then the jump; strainFeel(k, t) is
// that strain's feel, the lens drawn in, the shaking and the glare rising.
//
// createEscape() → { step(pull, at, dt) → { kind, depth, way } when you've
//   just broken free, else null (pull: maw.js's pullAt where you are, or
//   null; at: [x, y, z]), feel() → { fov, shake, flare, fling, way } now
//   (all 0 but flare 1 when there's none), get worst (its hold at its worst,
//   in this grip) }

export const ESCAPE = { least: 0.25, free: 0.12, outrun: 3, narrow: 0.72, pole: 0.72, disk: 0.42, secs: { narrow: 2.4, pole: 1.8, disk: 1.8, open: 1.2 } };

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const norm = (a) => {
  const l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
  return l > 1e-9 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0];
};
const ease = (t) => 1 - (1 - t) ** 3;

// where in its grip `at` is: how far up toward a pole (0 in the disk's plane … 1 over a pole), and the ways
// out from it, up its axis (the side you're on) and round with its disk
export function gripAt(at, well) {
  const rel = [at[0] - well.at[0], at[1] - well.at[1], at[2] - well.at[2]];
  const out = norm(rel);
  const n = well.n;
  const up = out[0] * n[0] + out[1] * n[1] + out[2] * n[2];
  const axis = up < 0 ? [-n[0], -n[1], -n[2]] : [...n];
  const round = norm([n[1] * rel[2] - n[2] * rel[1], n[2] * rel[0] - n[0] * rel[2], n[0] * rel[1] - n[1] * rel[0]]);
  return { pole: Math.abs(up), out, axis, round };
}

// how you got out, from where you were at its worst (depth: its hold then, 0 … 1)
export function kindOf(depth, pole) {
  if (depth >= ESCAPE.narrow) return 'narrow';
  if (pole >= ESCAPE.pole) return 'pole';
  if (pole <= ESCAPE.disk) return 'disk';
  return 'open';
}

// which way it flings you, each kind
function wayOf(kind, g) {
  if (kind === 'pole') return norm([g.axis[0] * 0.8 + g.out[0] * 0.2, g.axis[1] * 0.8 + g.out[1] * 0.2, g.axis[2] * 0.8 + g.out[2] * 0.2]);
  if (kind === 'disk') return norm([g.round[0] * 0.65 + g.out[0] * 0.35, g.round[1] * 0.65 + g.out[1] * 0.35, g.round[2] * 0.65 + g.out[2] * 0.35]);
  return g.out;
}

// each kind's feel at t (0 … 1 through it), its strength by how deep it had you
function feelOf(kind, t, depth) {
  const left = 1 - ease(t);
  const k = 0.5 + 0.5 * clamp01(depth / ESCAPE.narrow);
  if (kind === 'narrow') {
    // (the snap: the lens flung wide and settling, the shaking dying away fast after one last jolt)
    const snap = Math.sin(Math.min(1, t * 2.2) * Math.PI * 0.5);
    return { fov: 10 * snap * (1 - t) ** 1.5, shake: 0.9 * (1 - t) ** 3, flare: 1 + 1.8 * (1 - t) ** 2, fling: 14 * left };
  }
  if (kind === 'pole') return { fov: 8 * k * left, shake: 0.35 * k * left * left, flare: 1 + 1.4 * k * (1 - t) ** 2, fling: 11 * k * left };
  if (kind === 'disk') return { fov: 6 * k * left, shake: 0.45 * k * left * left, flare: 1 + 0.9 * k * (1 - t) ** 2, fling: 10 * k * left };
  return { fov: 3 * k * left, shake: 0.25 * k * left * left, flare: 1, fling: 5 * k * left };
}

const NONE = Object.freeze({ fov: 0, shake: 0, flare: 1, fling: 0, way: [0, 0, 0] });

export function createEscape() {
  let worst = 0;
  let worstPole = 0;
  let free = null; // { kind, depth, way, t }
  let lastD = null; // (how far from it you were last frame: going away, or in)
  let letGo = null; // (its hold when it last let you go: once free, free till you're out of it, or it has you harder)
  return {
    step(pull, at, dt) {
      if (free) free.t += dt;
      if (!pull) {
        worst = 0;
        lastD = null;
        letGo = null;
        return null;
      }
      if (letGo !== null) {
        if (pull.k < letGo + 0.15) {
          letGo = Math.min(letGo, pull.k);
          lastD = pull.d;
          return null;
        }
        letGo = null;
      }
      const g = gripAt(at, pull.well);
      if (pull.k > worst) {
        worst = pull.k;
        worstPole = g.pole;
      }
      // (going away from it: its hold well down on its worst, or outrun, going away far faster than it draws
      // you in, as the pulse drive opens up)
      const out = lastD !== null && dt > 0 ? (pull.d - lastD) / dt : 0;
      lastD = pull.d;
      const loose = (pull.k < ESCAPE.free && pull.k < worst * 0.5) || (out > ESCAPE.outrun * pull.k * pull.well.pull + 6 && pull.k < worst * 0.85);
      if (worst >= ESCAPE.least && out > 0 && loose) {
        const kind = kindOf(worst, worstPole);
        free = { kind, depth: worst, way: wayOf(kind, g), t: 0 };
        worst = 0;
        letGo = pull.k;
        return { kind, depth: free.depth, way: free.way };
      }
      return null;
    },
    feel() {
      if (!free) return NONE;
      const secs = ESCAPE.secs[free.kind];
      if (free.t >= secs) {
        free = null;
        return NONE;
      }
      return { ...feelOf(free.kind, free.t / secs, free.depth), way: free.way };
    },
    get worst() {
      return worst;
    },
  };
}

// A jump fired in its grip (k: its hold, 0 … 1): how long the drive strains against it before it goes
export const strainFor = (k) => (k < 0.08 ? 0 : 0.5 + 1.7 * clamp01(k));
// and the strain's feel, t seconds in: the lens drawn in, the shaking and the glare rising to the jump
export function strainFeel(k, t) {
  const secs = strainFor(k);
  if (secs <= 0) return NONE;
  const u = clamp01(t / secs);
  return { fov: -7 * clamp01(k + 0.3) * u * u, shake: 0.25 + 0.65 * u * u * clamp01(k + 0.2), flare: 1 + 1.2 * u ** 3, fling: 0, way: [0, 0, 0] };
}
