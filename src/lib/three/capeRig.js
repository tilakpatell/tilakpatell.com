// What a figure's cape is sewn to and what it lies against, from its
// skeleton's names alone: no three.js here, so the parts of the cape that
// can only be got wrong blind are tested in Node. capeCloth.js reads these
// off a figure each frame and hands them to the cloth (cloth.js).
//
// Sewn. The 2017 game's capes are skinned to the whole body: the collar to
// the upper spine and the shoulders, the drape over the arms to the upper
// arms, and everything below to the hips, the legs and the feet, which is
// what made a cape a tent between the feet with no cloth to hang it. A
// corner's pin is the share of its skin on the upper body: the spine above
// the waist, the neck, the head and the shoulders whole, the upper arms and
// the waist two thirds (cloth lying on an arm goes with it, loosely), the hips, the
// legs, the forearms and the hands not at all. The share is eased (under
// CAPE.lo free, over CAPE.hi sewn fast) and then spread a little along the
// cloth, so the sewn part ends in a slope and not a crease.
//
// Against. A limb is a capsule between two joints, as thick as the 2017
// Vader is there (measured on his full cut: the radius that holds nine
// tenths of the body's corners about that bone), as a share of the leg's
// length (hip to knee to ankle: a length no pose changes, so a body of any
// size gets limbs of its own size). Two more run down between the legs,
// where a robe hangs that the legs alone would leave open, and one behind
// each leg for the robe's back corners, set off the leg toward the body's
// back (found from the joints: across the hips, up the trunk). The floor is
// under the lowest of the feet (or, for a body lying down, its hips or its
// head), by what each joint stands off the ground.
//
//   shareOf(bone) → 1 | CAPE.arm | 0
//   pinShares(names, skinIndex, skinWeight, count) → Float32Array(count)
//   pinWeights(shares, edges, { lo, hi, passes }) → Float32Array (0 free … 1 sewn)
//   CAPE_BONES: the joints the limbs and the floor are read from; LIMB_MOST: the most limbs there are
//   legOf(at) → the leg's length, or null (at(name) → [x, y, z] | null)
//   capeColliders(at, { up, out, into }) → into: { capsules (out: 7 a limb), count, floor (along up) | null, leg }

export const CAPE = {
  lo: 0.3, // a share under this hangs free
  hi: 0.9, // one over this is sewn fast
  arm: 0.65, // what an upper arm's or the waist's hold counts for
  passes: 2, // times the pins are spread to their neighbours
};

const FAST = /^(Spine[12]|Neck\d*|Head(End)?|(Left|Right)Shoulder)$/;
const LOOSE = /^(Spine|(Left|Right)Arm(Roll\d*)?)$/;
export const shareOf = (bone) => (FAST.test(bone) ? 1 : LOOSE.test(bone) ? CAPE.arm : 0);

export function pinShares(names, skinIndex, skinWeight, count, size = 4) {
  const hold = names.map(shareOf);
  const out = new Float32Array(count);
  for (let v = 0; v < count; v++) {
    let sum = 0;
    let held = 0;
    for (let c = 0; c < size; c++) {
      const w = skinWeight[v * size + c];
      if (!(w > 0)) continue;
      sum += w;
      held += w * (hold[skinIndex[v * size + c]] ?? 0);
    }
    out[v] = sum > 0 ? held / sum : 0;
  }
  return out;
}

const ease = (lo, hi, v) => {
  const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
};

export function pinWeights(shares, edges, { lo = CAPE.lo, hi = CAPE.hi, passes = CAPE.passes } = {}) {
  const n = shares.length;
  let pins = new Float32Array(n);
  const fast = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    pins[i] = ease(lo, hi, shares[i]);
    fast[i] = pins[i] >= 1 ? 1 : 0;
  }
  for (let pass = 0; pass < passes; pass++) {
    const sum = new Float32Array(n);
    const near = new Uint16Array(n);
    for (let e = 0; e < edges.length; e += 2) {
      const a = edges[e];
      const b = edges[e + 1];
      sum[a] += pins[b];
      near[a]++;
      sum[b] += pins[a];
      near[b]++;
    }
    const next = new Float32Array(n);
    // (half its own, half its neighbours': what is sewn fast stays so)
    for (let i = 0; i < n; i++) next[i] = fast[i] || !near[i] ? pins[i] : (pins[i] + sum[i] / near[i]) / 2;
    pins = next;
  }
  // (a trace of a pin is a pull every step for nothing: free, or sewn)
  for (let i = 0; i < n; i++) pins[i] = pins[i] < 0.02 ? 0 : pins[i] > 0.995 ? 1 : pins[i];
  return pins;
}

// [from, to, radius as a share of the leg]: an end with two names is midway between them
const SIDES = ['Left', 'Right'];
const side = (rows) => SIDES.flatMap((s) => rows.map(([a, b, r]) => [[s + a], [s + b], r]));
export const LIMBS = [
  [['Hips'], ['Spine2'], 0.216],
  [['Spine2'], ['Neck'], 0.18],
  // (the robe between the legs)
  [['Hips'], ['LeftLeg', 'RightLeg'], 0.25],
  [['LeftLeg', 'RightLeg'], ['LeftFoot', 'RightFoot'], 0.21],
  ...side([
    ['Shoulder', 'Arm', 0.12],
    ['Arm', 'ForeArm', 0.092],
    ['ForeArm', 'Hand', 0.076],
    ['UpLeg', 'Leg', 0.15],
    ['Leg', 'Foot', 0.13],
    ['Foot', 'ToeBase', 0.086],
  ]),
];
// [joint, how far it stands off the ground, as a share of the leg]
export const FLOOR = [
  ['LeftToeBase', 0.036],
  ['RightToeBase', 0.036],
  ['LeftFoot', 0.115],
  ['RightFoot', 0.115],
  ['Hips', 0.216],
  ['Head', 0.15],
];
// (the robe behind each leg: its radius, how far back of the hip and of the ankle, how far out to the side)
export const ROBE = { r: 0.124, top: 0.108, hem: 0.08, out: 0.032 };
export const LIMB_MOST = LIMBS.length + SIDES.length;
export const CAPE_BONES = [...new Set([...LIMBS.flatMap(([a, b]) => [...a, ...b]), ...FLOOR.map(([n]) => n), 'LeftUpLeg', 'RightUpLeg'])];

const between = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

const LEGS = SIDES.map((s) => [`${s}UpLeg`, `${s}Leg`, `${s}Foot`]);
export function legOf(at) {
  let sum = 0;
  let n = 0;
  for (const [a, b, c] of LEGS) {
    const hip = at(a);
    const knee = at(b);
    const ankle = at(c);
    if (!hip || !knee || !ankle) continue;
    sum += between(hip, knee) + between(knee, ankle);
    n++;
  }
  return n && sum > 0 ? sum / n : null;
}

const mid = [0, 0, 0, 0, 0, 0];
function end(at, names, o) {
  mid[o] = mid[o + 1] = mid[o + 2] = 0;
  for (const name of names) {
    const p = at(name);
    if (!p) return false;
    mid[o] += p[0] / names.length;
    mid[o + 1] += p[1] / names.length;
    mid[o + 2] += p[2] / names.length;
  }
  return true;
}

const unit = (v) => {
  const l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
  if (l < 1e-9) return false;
  v[0] /= l;
  v[1] /= l;
  v[2] /= l;
  return true;
};
const across = [0, 0, 0];
const back = [0, 0, 0];
const along = [0, 0, 0];
const behind = [0, 0, 0];

// one capsule behind each leg, where the robe's back corners are
function robe(at, leg, out, count) {
  const hipL = at('LeftUpLeg');
  const hipR = at('RightUpLeg');
  const hips = at('Hips');
  const chest = at('Spine2');
  if (!hipL || !hipR || !hips || !chest) return count;
  for (let c = 0; c < 3; c++) {
    across[c] = hipL[c] - hipR[c];
    along[c] = chest[c] - hips[c];
  }
  if (!unit(across) || !unit(along)) return count;
  // (up the trunk × across to the left is out of the back)
  back[0] = along[1] * across[2] - along[2] * across[1];
  back[1] = along[2] * across[0] - along[0] * across[2];
  back[2] = along[0] * across[1] - along[1] * across[0];
  if (!unit(back)) return count;
  for (let i = 0; i < 2; i++) {
    const hip = i ? hipR : hipL;
    const ankle = at(LEGS[i][2]);
    if (!ankle) continue;
    for (let c = 0; c < 3; c++) along[c] = ankle[c] - hip[c];
    if (!unit(along)) continue;
    // (back, as far as it is square to the leg: a leg swung forward takes its robe with it)
    const dot = back[0] * along[0] + back[1] * along[1] + back[2] * along[2];
    for (let c = 0; c < 3; c++) behind[c] = back[c] - along[c] * dot;
    if (!unit(behind)) continue;
    const aside = (i ? -1 : 1) * ROBE.out * leg;
    for (let c = 0; c < 3; c++) {
      out[count * 7 + c] = hip[c] + behind[c] * ROBE.top * leg + across[c] * aside;
      out[count * 7 + 3 + c] = ankle[c] + behind[c] * ROBE.hem * leg + across[c] * aside;
    }
    out[count * 7 + 6] = ROBE.r * leg;
    count++;
  }
  return count;
}

export function capeColliders(at, { up = [0, 1, 0], out = new Float64Array(LIMB_MOST * 7), into = {} } = {}) {
  const leg = legOf(at);
  into.capsules = out;
  into.count = 0;
  into.floor = null;
  into.leg = leg;
  if (leg == null) return into;
  let count = 0;
  for (const [a, b, r] of LIMBS) {
    if (!end(at, a, 0) || !end(at, b, 3)) continue;
    for (let k = 0; k < 6; k++) out[count * 7 + k] = mid[k];
    out[count * 7 + 6] = r * leg;
    count++;
  }
  count = robe(at, leg, out, count);
  let floor = null;
  for (const [name, off] of FLOOR) {
    const p = at(name);
    if (!p) continue;
    const h = p[0] * up[0] + p[1] * up[1] + p[2] * up[2] - off * leg;
    if (floor == null || h < floor) floor = h;
  }
  into.count = count;
  into.floor = floor;
  return into;
}
