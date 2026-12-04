// The castle’s dressing: the small things that tell a building from a model of one, each code-built into the
// castle’s own material buckets (mesh.js), so none is a draw of its own.
//
//   lantern(m, { kind: 'post' | 'bracket', at, foot, turn, lit })   at the doors and gates (plan.js’s LAMPS)
//   grotesque(m, { at, turn, tone, k })   a waterspout off a buttress’s head (parts.js’s hall)
//   vane(m, [x, y, z], yaw)   on a great tower’s finial (parts.js’s cone)
//   paving(ctx, { ways })   flags down the terrain’s worn ways named (a part: plan.js’s courtyard-paving)

import { TONES } from './materials';
import { LAMP_LIT } from './plan';
import { PATHS } from '../terrain';
import { seeded } from '../../../../lib/seeded';

// a frame on a wall’s face: u along it, v up, o out of it
const frameOf = (at, turn) => {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  return { L: (u, v, o) => [at[0] + u * c + o * s, at[1] + v, at[2] - u * s + o * c] };
};

// A lantern (plan.js’s LAMPS): an iron cage round a glass box that lights first of anything at dusk, under a
// pyramid cap with a ring to hang it by; on an iron standard from the ground (`post`), or hung from a
// scrolled bracket out of the wall (`bracket`, its `foot` on the wall). In the castle’s iron and glass.
export function lantern(m, { kind, at, foot, turn = 0, lit = LAMP_LIT }) {
  const [x, y, z] = at;
  m.tone(TONES.iron.map((v) => v * 1.6));
  // the cage: a floor, four corner bars, a cap
  m.box('iron', { at: [x, y - 0.3, z], size: [0.4, 0.06, 0.4], turn });
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  for (const [u, o] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const px = x + 0.17 * (u * c + o * s);
    const pz = z + 0.17 * (-u * s + o * c);
    m.beam('iron', [px, y - 0.27, pz], [px, y + 0.25, pz], 0.035);
  }
  m.lathe('iron', { at: [x, y + 0.24, z], profile: [[0.32, 0], [0.3, 0.04], [0.08, 0.24], [0.05, 0.3], [0.001, 0.34]], sides: 4 });
  m.lathe('iron', { at: [x, y + 0.56, z], profile: [[0.06, 0], [0.07, 0.04], [0.06, 0.1], [0.001, 0.11]], sides: 6 });
  // the glass inside it
  m.tone(TONES.glass).lit(lit);
  m.box('glass', { at: [x, y - 0.27, z], size: [0.3, 0.5, 0.3], turn });
  m.lit(0);
  m.tone(TONES.iron.map((v) => v * 1.6));
  if (kind === 'post') {
    // a cast standard: a stepped foot, a fluted shaft drawing in, a collar, a cup the lantern sits in
    const [fx, fy, fz] = foot;
    const H = y - 0.33 - fy;
    m.lathe('iron', { at: [fx, fy, fz], profile: [[0.22, 0], [0.22, 0.12], [0.16, 0.18], [0.14, 0.42], [0.08, 0.55], [0.065, H * 0.55], [0.09, H * 0.58], [0.06, H * 0.62], [0.05, H - 0.12], [0.16, H - 0.02], [0.16, H]], sides: 8 });
  } else {
    // a bracket: an arm out from a plate on the wall, a stay under it, and a scroll in the angle
    const [fx, fy, fz] = foot;
    const ox = x - fx;
    const oz = z - fz;
    const top = y + 0.62;
    m.box('iron', { at: [fx, fy - 0.45, fz], size: [0.22, 0.7, 0.04], turn });
    m.beam('iron', [fx, top, fz], [x, top, z], 0.05);
    m.beam('iron', [fx, fy - 0.4, fz], [fx + ox * 0.62, top, fz + oz * 0.62], 0.04);
    m.beam('iron', [x, top, z], [x, y + 0.57, z], 0.025);
    // (the scroll: a few short bars on a quarter circle in the angle)
    let prev = null;
    for (let i = 0; i <= 4; i++) {
      const a = (i / 4) * (Math.PI / 2);
      const k = 0.32 * (1 - Math.cos(a));
      const p = [fx + ox * (0.12 + k * 0.7), top - 0.3 * Math.sin(a) - 0.02, fz + oz * (0.12 + k * 0.7)];
      if (prev) m.beam('iron', prev, p, 0.022);
      prev = p;
    }
  }
}

// A grotesque that is a waterspout: a crouched beast thrown out from a buttress’s head, forepaws gripping the
// stone, wings folded along its back, ears laid back, its jaws open round a lead spout. `at` is where it leaves
// the wall, `turn` the way it looks; `k` a little variety (0…1) in its lean and its ears, so no two are one.
export function grotesque(m, { at, turn, tone = TONES.stone, k = 0.5 }) {
  const { L } = frameOf(at, turn);
  const lean = -0.2 - k * 0.25;
  m.tone(tone.map((v) => v * 0.9));
  // the body out from the wall, and its haunch against it
  m.beam('ashlar', L(0, 0.05, -0.1), L(0, lean, 1.25), 0.5, 0.48);
  m.box('ashlar', { at: L(0, -0.25, 0.25), size: [0.6, 0.55, 0.5], turn });
  // the forelegs down to the stone it grips
  for (const side of [1, -1]) m.beam('ashlar', L(side * 0.2, lean - 0.05, 1.0), L(side * 0.24, lean - 0.62, 0.55), 0.13);
  // the wings folded along its flanks
  m.tone(tone.map((v) => v * 0.82));
  for (const side of [1, -1]) m.beam('ashlar', L(side * 0.3, 0.2, 0.05), L(side * 0.28, lean + 0.05, 0.95), 0.07, 0.38);
  // the head: a skull, a brow, a snout, a hanging jaw, ears laid back
  m.tone(tone.map((v) => v * 0.95));
  const hy = lean - 0.08;
  m.box('ashlar', { at: L(0, hy - 0.2, 1.4), size: [0.46, 0.42, 0.42], turn });
  m.box('ashlar', { at: L(0, hy + 0.17, 1.52), size: [0.5, 0.09, 0.2], turn });
  m.box('ashlar', { at: L(0, hy - 0.12, 1.72), size: [0.3, 0.17, 0.32], turn });
  m.box('ashlar', { at: L(0, hy - 0.42, 1.64), size: [0.28, 0.08, 0.36], turn });
  for (const side of [1, -1]) m.beam('ashlar', L(side * 0.16, hy + 0.15, 1.35), L(side * (0.3 + k * 0.08), hy + 0.42 + k * 0.1, 1.08), 0.07);
  // the spout from its jaws
  m.tone(TONES.lead);
  m.beam('lead', L(0, hy - 0.27, 1.6), L(0, hy - 0.36 - k * 0.06, 2.15), 0.1);
}

// A vane on a great tower’s finial: a rod, the four quarters’ arms crossed over a ball, and an arrow with a
// pierced tail turned `yaw`. `[x, y, z]` is the rod’s foot.
export function vane(m, [x, y, z], yaw) {
  m.tone(TONES.iron.map((v) => v * 1.8));
  m.beam('iron', [x, y, z], [x, y + 2.4, z], 0.06);
  // (the quarters: two arms crossed, a ball where they meet)
  m.beam('iron', [x - 0.6, y + 1.0, z], [x + 0.6, y + 1.0, z], 0.04);
  m.beam('iron', [x, y + 1.0, z - 0.6], [x, y + 1.0, z + 0.6], 0.04);
  m.lathe('iron', { at: [x, y + 0.84, z], profile: [[0.001, 0], [0.13, 0.08], [0.16, 0.16], [0.13, 0.24], [0.001, 0.32]], sides: 6 });
  // (the arrow: its shaft, its head a flat diamond, its tail a broad fin)
  const c = Math.cos(yaw);
  const sn = Math.sin(yaw);
  const A = (u, v) => [x + u * c, y + v, z - u * sn];
  m.beam('iron', A(-0.9, 1.75), A(0.95, 1.75), 0.05);
  m.shape('iron', { at: A(0, 0), turn: yaw, outline: [[-1.25, 1.75], [-0.95, 1.6], [-0.95, 1.9]], out: 0 });
  m.shape('iron', { at: A(0, 0), turn: yaw, outline: [[-1.25, 1.75], [-0.95, 1.6], [-0.95, 1.9]], out: 0, back: true });
  const fin = [[0.7, 1.75], [1.0, 2.15], [1.45, 2.1], [1.3, 1.75], [1.45, 1.42], [1.0, 1.38]];
  m.shape('iron', { at: A(0, 0), turn: yaw, outline: fin, out: 0 });
  m.shape('iron', { at: A(0, 0), turn: yaw, outline: fin, out: 0, back: true });
}

// Flags down a worn way (terrain.js’s PATHS, by id): rows across it of three or four stones each a size of its
// own, each laid on the ground under it a hair high or low and a shade of its own (pale: the scan’s own colour
// varies stone to stone, and a darker flag reads as a hole), the joints between them
// the worn earth under; a little narrower than the way, so its worn edge shows. Near only.
export function paving(ctx, s) {
  if (ctx.far) return;
  const m = ctx.fine ?? ctx.mesh;
  const gap = 0.035;
  // (its own seed: the stones’ sizes don’t move the castle’s other draws of chance, the windows’ hours among them)
  const rng = seeded(31);
  for (const id of s.ways) {
    const way = PATHS.find((p) => p.id === id);
    if (!way) continue;
    const W = way.width - 0.5;
    for (let i = 1; i < way.points.length; i++) {
      const [x0, z0] = way.points[i - 1];
      const [x1, z1] = way.points[i];
      const L = Math.hypot(x1 - x0, z1 - z0);
      const dx = (x1 - x0) / L;
      const dz = (z1 - z0) / L;
      const turn = Math.atan2(-dz, dx);
      // (a ring’s short chords overlap a little at their ends, so the joints close round the curve)
      for (let along = 0; along < L + 0.2; ) {
        const len = Math.min(0.55 + rng() * 0.4, L + 0.25 - along);
        if (len < 0.2) break;
        const across = 3 + (rng() < 0.5 ? 1 : 0);
        let v = -W / 2;
        for (let k = 0; k < across; k++) {
          const left = W / 2 - v;
          const wid = k === across - 1 ? left : Math.min(left, (W / across) * (0.7 + rng() * 0.6));
          const cu = along + len / 2;
          const cv = v + wid / 2;
          const x = x0 + dx * cu + dz * cv;
          const z = z0 + dz * cu - dx * cv;
          const y = ctx.ground(x, z) - 0.06 + rng() * 0.025;
          m.tone(TONES.pale.map((t) => t * (0.93 + rng() * 0.14)));
          m.box('ashlar', { at: [x, y, z], size: [len - gap, 0.13, wid - gap], turn });
          v += wid;
        }
        along += len;
      }
    }
  }
}
