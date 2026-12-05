// What the rave's lights do on each beat (./herorave.js draws them): no
// three.js here, so it's all tested (./raveplan.test.js).
//
// HEADS: the moving heads round the dance floor, [{ x, y, z }]
// LASERS: the laser fans, [{ at: [x, y, z], yaw, hex: [..] }]
// patternFor(beat) → the heads' look: a new one every bar in the groove, every
//   beat in the drop, one cone over the throne through a build, a slow wave in a break
// aimFor(pattern, head, i, step, beat) → [az, tilt, on] (./herobeams.js
//   movingHeads' aim: `tilt` off the vertical, `az` round towards +x)
// colourFor(beat, i) → a hex: a pair a bar in the groove, all of them changing
//   every beat in the drop, one colour whitening through a build, deep in a break
// lasersFor(beat, laser, li, t) → { on, flicker, dirs: [{ x, y, z }], hex }

import { THRONE } from './partywalk';

const TAU = Math.PI * 2;
const hash = (n) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

export const HEADS = [
  ...[0, 3.2, 6.4, 9.6, 12.8, 16].flatMap((z) => [-10.8, 10.8].map((x) => ({ x, y: 1.1, z }))),
  ...[-8, -4, 4, 8].map((x) => ({ x, y: 1.1, z: -1.4 })),
];

const towerTop = THRONE.tower.h * 0.93;
export const LASERS = [
  { at: [THRONE.x - 1.2, towerTop, THRONE.tower.z], yaw: 0, hex: [0x22ff55, 0xff2a3a] },
  { at: [THRONE.x + 1.2, towerTop, THRONE.tower.z], yaw: 0, hex: [0xff2a3a, 0x22ff55] },
  { at: [-18.6, 6.6, 4], yaw: Math.PI / 2, hex: [0x2fd0ff, 0xff2fa0] },
  { at: [-18.6, 6.6, 12], yaw: Math.PI / 2, hex: [0xff2fa0, 0x2fd0ff] },
];

export const PATTERNS = ['fan', 'wave', 'random', 'v', 'chase', 'cross', 'sky'];
const GROOVE = ['fan', 'wave', 'random', 'v', 'chase'];
const DROP = ['random', 'fan', 'cross', 'v', 'sky', 'chase', 'random'];

export function patternFor(beat) {
  if (beat.section === 'build') return 'cross';
  if (beat.section === 'break') return 'wave';
  if (beat.section === 'drop') return DROP[(Math.floor(beat.beat) + DROP.length * 8) % DROP.length];
  return GROOVE[Math.floor(hash(beat.bar + 0.5) * GROOVE.length)];
}

// where a head points to look at a point: [az, tilt]
export function aimAt(h, [x, y, z]) {
  const dx = x - h.x;
  const dy = y - h.y;
  const dz = z - h.z;
  return [Math.atan2(dx, dz), Math.atan2(Math.hypot(dx, dz), dy)];
}

const MID = { x: 0, z: 8 };
export function aimFor(pattern, h, i, step, beat) {
  const inward = Math.atan2(MID.x - h.x, MID.z - h.z);
  const flip = step % 2 ? 1 : -1;
  switch (pattern) {
    case 'fan':
      return [inward + (i % 2 ? 0.45 : -0.45) * flip, 0.2 + 0.55 * ((i % 6) / 5), true];
    case 'wave':
      return [inward, 0.3 + 0.32 * Math.sin(step * 0.9 + i * 0.6), true];
    case 'v':
      return [inward + (i % 2 ? 0.5 : -0.5), step % 2 ? 0.75 : 0.25, true];
    case 'chase': {
      const [az, tilt] = aimAt(h, [THRONE.x, 13, THRONE.z]);
      return [az, tilt, i % 4 === step % 4];
    }
    case 'cross': {
      // over the throne, higher as the build goes on, all of them one cone at its top
      const [az, tilt] = aimAt(h, [THRONE.x, 9 + (beat?.u ?? 0) * 16, THRONE.z]);
      return [az, tilt, true];
    }
    case 'sky':
      return [inward + flip * 0.2, 0.06, true];
    default: {
      const r = hash(i * 31.7 + step * 7.3);
      return [r * TAU, 0.12 + hash(i * 3.1 + step * 1.7) * 0.75, true];
    }
  }
}

export const PALETTE = [0xff2fa0, 0xff9a1e, 0xffd23a, 0x22ff6a, 0x2fd0ff, 0x9a4dff, 0xff2a3a, 0xffffff];
export function colourFor(beat, i) {
  const n = PALETTE.length;
  if (beat.section === 'drop') return PALETTE[(Math.floor(beat.beat) + i) % n];
  if (beat.section === 'build') return beat.u > 0.75 ? 0xffffff : 0xff9a1e;
  if (beat.section === 'break') return i % 2 ? 0x3a2aff : 0x9a4dff;
  const a = (((beat.bar * 3) % n) + n) % n;
  return PALETTE[i % 2 ? (a + 1) % n : a];
}

const dir = (yaw, e) => ({ x: Math.sin(yaw) * Math.cos(e), y: Math.sin(e), z: Math.cos(yaw) * Math.cos(e) });
export function lasersFor(beat, L, li, t, count = 8) {
  const { section, u, phase } = beat;
  const beatN = Math.floor(beat.beat);
  let on = true;
  let flicker = false;
  let spread = 0.9;
  let yaw = L.yaw + Math.sin(t * 0.7 + li) * 0.35;
  let e = 0.1 + 0.07 * Math.sin(t * 1.3 + li);
  if (section === 'break') on = false;
  else if (section === 'build') {
    spread = 0.9 - u * 0.7;
    yaw = L.yaw + Math.sin(t * (1.5 + u * 8) + li) * 0.3;
    if (u > 0.75) {
      flicker = true;
      on = Math.floor(beat.beat * 4) % 2 === 0;
    }
  } else if (section === 'drop') {
    on = phase < 0.55;
    spread = beatN % 2 ? 1.5 : 0.5;
    e = beatN % 2 ? 0.28 : 0.05;
    yaw = L.yaw + (beatN % 4 < 2 ? 0.3 : -0.3);
  }
  const dirs = Array.from({ length: count }, (_, k) => dir(yaw + spread * (k / (count - 1) - 0.5), e));
  const hex = section === 'drop' ? [L.hex[beatN % 2], L.hex[(beatN + 1) % 2]] : L.hex;
  return { on, flicker, dirs, hex };
}
