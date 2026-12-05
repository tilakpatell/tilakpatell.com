// What moves in the city's air, as rules (./skyLifeKit.js draws it): flocks
// of birds wheeling over the roofs, the river and the beach, which scatter
// when Mark flies through them and gather again; the news helicopter going
// round downtown above the towers, which sheers off when he comes at it;
// two airliners crossing high over on straight lines, well above the one
// that goes round (./jet.js); and a blimp idling along the coast. Pure, from
// the map (./map.js) and a seed: plain [x, y, z] arrays, metres, y up.
//
// A flock steers as the Sequids' swarm does (./offworld/swarm.js): its own
// heading on lib/ai/steer.js (an interest in the next point round its ring,
// a danger where Mark is), and each bird with the flock, pulled to its
// middle, pushed off a neighbour. The birds are small enough to fly
// through; the blimp is in the collisions (./waterLife.js's `addSolid`), and
// the helicopter gets out of his way.
//
//   newSky(world, { birds, seed }) → sky        stepSky(sky, sense, dt) → events
//   heliCourse(world) → { c, r, y, speed }      heliAt(sky) → { p, yaw, bank }
//   airlinerAt(i, t) → { p, dir }               blimpAt(t) → { p, yaw }
//   BLIMP_CORE                                  the blimp's solid middle, half-sizes

import { clear, createContext, flee, resolve, seek } from '../../../lib/ai/steer';
import { WORLD, near, rng } from './map';

// ── the birds ──
export const BIRDS = {
  speed: 13, // m/s, a flock wheeling
  body: 23, // m/s, a bird's most
  spread: 11, // m: how wide a flock rests
  pull: 1.2, // to the middle, per m past the spread, a second
  apart: 1.6, // m: closer than this, two birds push off
  shy: 70, // m: Mark this near, the flock steers off
  burst: 24, // m: Mark this near its middle (or 8 m of a bird) and moving, it scatters
  scatter: 3, // s
  flee: 20, // m/s, scattering
  clear: 18, // m over the roofs under it, at least
};
// where each flock wheels: a ring (rx, rz) round `c` at `y`; `kind` is how it is drawn
// (the city's pigeons out where the roofs are lower, starlings high over downtown's
// towers, gulls over the river, the beach and the marina)
export const FLOCKS = [
  { kind: 'pigeon', c: [640, 640], rx: 110, rz: 90, y: 95, share: 0.2 },
  { kind: 'pigeon', c: [-560, 660], rx: 100, rz: 120, y: 150, share: 0.16 },
  { kind: 'starling', c: [60, -80], rx: 260, rz: 200, y: 420, share: 0.24 },
  { kind: 'gull', c: [1150, 260], rx: 45, rz: 260, y: 32, share: 0.14 },
  { kind: 'gull', c: [100, 2185], rx: 380, rz: 45, y: 26, share: 0.1 },
  { kind: 'gull', c: [1620, 2270], rx: 140, rz: 60, y: 22, share: 0.08 },
  // (and a few behind the ferry, wherever it is: `follow` names what the sense gives them)
  { kind: 'gull', follow: 'ferry', c: [800, 2208], rx: 24, rz: 24, y: 18, share: 0.08 },
];

const clampDt = (dt) => Math.min(0.05, Math.max(0, dt || 0));
const scratch = [];
// the highest roof within r of (x, z), 0 if none
export function roofUnder(world, x, z, r) {
  let top = 0;
  for (const b of near(world, x, z, r, scratch)) {
    const dx = Math.max(b.x0 - x, 0, x - b.x1);
    const dz = Math.max(b.z0 - z, 0, z - b.z1);
    if (dx * dx + dz * dz <= r * r && b.y1 > top) top = b.y1;
  }
  return top;
}

// `birds` in all, shared out between the flocks
export function newSky(world, { birds = 120, seed = 11 } = {}) {
  const r = rng(seed * 31 + 7);
  const flocks = FLOCKS.map((f, k) => {
    const n = Math.max(4, Math.round(birds * f.share));
    const a = r() * Math.PI * 2;
    const mid = [f.c[0] + Math.cos(a) * f.rx, f.y, f.c[1] + Math.sin(a) * f.rz];
    const list = [];
    for (let i = 0; i < n; i++) {
      const u = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * BIRDS.spread;
      list.push({ p: [mid[0] + Math.cos(u) * d, mid[1] + (r() - 0.5) * 4, mid[2] + Math.sin(u) * d], v: [0, 0, 0], flap: r() * Math.PI * 2, j: r() * 6.3 });
    }
    // (the floor: the flock never wheels lower than its ring's roofs allow)
    let floor = 0;
    for (let s = 0; s < 24; s++) {
      const q = (s / 24) * Math.PI * 2;
      floor = Math.max(floor, roofUnder(world, f.c[0] + Math.cos(q) * f.rx, f.c[1] + Math.sin(q) * f.rz, BIRDS.spread + 10));
    }
    return { id: k, kind: f.kind, home: f, y: Math.max(f.y, floor + BIRDS.clear), a, turn: (r() < 0.5 ? -1 : 1) * (0.9 + r() * 0.3), mid, v: [0, 0, 0], birds: list, ctx: createContext(16), scatter: 0, from: null };
  });
  const heli = heliCourse(world);
  return { t: 0, flocks, heli: { ...heli, a: r() * Math.PI * 2, out: 0, up: 0 } };
}

const mean = (list) => {
  const m = [0, 0, 0];
  for (const b of list) for (let a = 0; a < 3; a++) m[a] += b.p[a];
  return m.map((c) => c / Math.max(1, list.length));
};

// One step of the air. sense: { hero: [x, y, z], speed (his, m/s), follow: { ferry: [x, z] } }. The sky
// is stepped where it is (it is hundreds of birds a frame); the events say
// which flocks scattered: [{ type: 'scatter', flock, at }].
export function stepSky(sky, sense, rawDt) {
  const dt = clampDt(rawDt);
  const ev = [];
  sky.t += dt;
  const hero = sense?.hero ?? null;
  const moving = (sense?.speed ?? 0) > 3;
  for (const f of sky.flocks) stepFlock(f, hero, moving, dt, ev, sense?.follow?.[f.home.follow]);
  stepHeli(sky.heli, hero, dt);
  return ev;
}

function stepFlock(f, hero, moving, dt, ev, round) {
  const H = f.home;
  const c = round ?? H.c; // (a flock that follows something wheels round where it is)
  // through it: scattered, every bird away from him, and a while before it gathers
  if (hero && moving && f.scatter <= 0) {
    let hit = Math.hypot(hero[0] - f.mid[0], hero[1] - f.mid[1], hero[2] - f.mid[2]) < BIRDS.burst;
    for (let i = 0; !hit && i < f.birds.length; i += 3) hit = Math.hypot(hero[0] - f.birds[i].p[0], hero[1] - f.birds[i].p[1], hero[2] - f.birds[i].p[2]) < 8;
    if (hit) {
      f.scatter = BIRDS.scatter;
      f.from = [...hero];
      ev.push({ type: 'scatter', flock: f.id, at: [...hero] });
    }
  }
  f.scatter = Math.max(0, f.scatter - dt);
  // the flock's way: on round its ring, and off him if he is close
  f.a += (f.turn * BIRDS.speed * dt) / Math.max(30, (H.rx + H.rz) / 2);
  const ahead = f.a + f.turn * 0.5;
  const want = { x: c[0] + Math.cos(ahead) * H.rx, z: c[1] + Math.sin(ahead) * H.rz };
  clear(f.ctx);
  const from = { x: f.mid[0], z: f.mid[2] };
  seek(f.ctx, from, want, 1);
  if (hero) flee(f.ctx, from, { x: hero[0], z: hero[2] }, 1.6, BIRDS.shy);
  const { dir, strength } = resolve(f.ctx, { blend: 0.35 });
  const speed = BIRDS.speed * Math.min(1, 0.4 + strength) * (round ? 1.7 : 1); // (behind a boat: quick enough to keep up)
  const rise = Math.sin(f.a * 2.3) * 6;
  f.v = [dir.x * speed, (f.y + rise - f.mid[1]) * 0.8, dir.z * speed];
  for (let a = 0; a < 3; a++) f.mid[a] += f.v[a] * dt;
  // each bird: with the flock, to its middle, off a neighbour, and on scattering away from him
  const n = f.birds.length;
  const m = f.scatter > 0 ? mean(f.birds) : null;
  for (let i = 0; i < n; i++) {
    const b = f.birds[i];
    b.j += dt;
    const to = [f.mid[0] - b.p[0], f.mid[1] - b.p[1], f.mid[2] - b.p[2]];
    const far = Math.hypot(...to) || 1;
    const pull = far > BIRDS.spread ? BIRDS.pull * (far - BIRDS.spread) : 0.4;
    const o = f.birds[(i * 5 + 1) % n];
    const off = [b.p[0] - o.p[0], b.p[1] - o.p[1], b.p[2] - o.p[2]];
    const ol = Math.hypot(...off) || 1;
    const push = ol < BIRDS.apart ? (BIRDS.apart - ol) * 6 : 0;
    const k = 1 - 0.85 * (f.scatter / BIRDS.scatter); // (scattered, the middle's pull is weak: they come back as it wears off)
    let vx = f.v[0] + ((to[0] / far) * pull * k) + (off[0] / ol) * push + Math.sin(b.j * 1.7) * 1.5;
    let vy = f.v[1] * k + ((to[1] / far) * pull * k) + (off[1] / ol) * push + Math.cos(b.j * 1.3) * 0.8;
    let vz = f.v[2] + ((to[2] / far) * pull * k) + (off[2] / ol) * push + Math.sin(b.j * 1.1 + 2) * 1.5;
    if (f.scatter > 0 && f.from) {
      const away = [b.p[0] - f.from[0], b.p[1] - f.from[1] + 3, b.p[2] - f.from[2]];
      const al = Math.hypot(...away) || 1;
      const fade = f.scatter / BIRDS.scatter;
      vx += (away[0] / al) * BIRDS.flee * fade + (b.p[0] - m[0]) * 0.3;
      vy += (away[1] / al) * BIRDS.flee * 0.6 * fade;
      vz += (away[2] / al) * BIRDS.flee * fade + (b.p[2] - m[2]) * 0.3;
    }
    const vl = Math.hypot(vx, vy, vz);
    const cap = f.scatter > 0 ? BIRDS.flee + BIRDS.body * 0.5 : BIRDS.body;
    if (vl > cap) {
      vx = (vx / vl) * cap;
      vy = (vy / vl) * cap;
      vz = (vz / vl) * cap;
    }
    b.v = [vx, vy, vz];
    for (let a = 0; a < 3; a++) b.p[a] += b.v[a] * dt;
    if (b.p[1] < 3) b.p[1] = 3;
    // the wings: beating hard scattered and climbing, a glide and a few beats wheeling
    b.flap += dt * (f.scatter > 0 ? 17 : vy > 1 ? 12 : 7 + Math.sin(b.j * 0.6) * 4);
  }
}

// ── the news helicopter ──
const HELI = { c: [60, -80], r: 560, above: 45, speed: 30, shy: 75, sheer: 60 };
// its ring round downtown, high enough to clear every roof under it by `above`
export function heliCourse(world) {
  let top = 0;
  for (let s = 0; s < 180; s++) {
    const q = (s / 180) * Math.PI * 2;
    top = Math.max(top, roofUnder(world, HELI.c[0] + Math.cos(q) * HELI.r, HELI.c[1] + Math.sin(q) * HELI.r, 40));
  }
  return { c: [...HELI.c], r: HELI.r, y: Math.max(180, top + HELI.above), speed: HELI.speed };
}
function stepHeli(h, hero, dt) {
  h.a += (h.speed / h.r) * dt;
  const at = heliAt({ heli: h });
  // him coming at it: up and out of the way, and back on its ring as he goes
  const close = hero && Math.hypot(hero[0] - at.p[0], hero[1] - at.p[1], hero[2] - at.p[2]) < HELI.shy;
  const k = 1 - Math.exp(-dt * (close ? 1.6 : 0.35));
  h.up += ((close ? HELI.sheer * 0.6 : 0) - h.up) * k;
  h.out += ((close ? HELI.sheer : 0) - h.out) * k;
}
// where it is and which way it faces (along its ring, nose a little in, banked into the turn)
export function heliAt(sky) {
  const h = sky.heli;
  const r = h.r + h.out;
  const p = [h.c[0] + Math.cos(h.a) * r, h.y + h.up + Math.sin(h.a * 3) * 4, h.c[1] + Math.sin(h.a) * r];
  const yaw = Math.atan2(-Math.sin(h.a), Math.cos(h.a)) + 0.12;
  return { p, yaw, bank: 0.16 };
}

// ── the airliners: straight over, high, on and on ──
// (the one that goes round, ./jet.js, is at 1,400 m: these are a kilometre and more above it)
export const AIRLINERS = [
  { from: [-16000, 3100, -7000], to: [16000, 3100, 5000], speed: 230, phase: 0.15 },
  { from: [11000, 3800, -16000], to: [-9000, 3800, 16000], speed: 245, phase: 0.62 },
];
export function airlinerAt(i, t) {
  const A = AIRLINERS[i];
  const d = A.to.map((v, k) => v - A.from[k]);
  const L = Math.hypot(...d);
  const s = (((A.phase * L + A.speed * t) % L) + L) % L;
  const dir = d.map((v) => v / L);
  return { p: A.from.map((v, k) => v + dir[k] * s), dir };
}

// ── the blimp: slow along the coast, above everything, an original name on its side ──
export const BLIMP = { c: [300, 1450], rx: 1100, rz: 420, y: 470, speed: 9, name: 'BRISKWELL COLA' };
export const BLIMP_CORE = [11, 8, 11];
export function blimpAt(t) {
  const per = 2 * Math.PI * Math.sqrt((BLIMP.rx ** 2 + BLIMP.rz ** 2) / 2);
  const a = (BLIMP.speed * t * 2 * Math.PI) / per;
  const p = [BLIMP.c[0] + Math.cos(a) * BLIMP.rx, BLIMP.y + Math.sin(a * 2) * 6, BLIMP.c[1] + Math.sin(a) * BLIMP.rz];
  const yaw = Math.atan2(-Math.sin(a) * BLIMP.rx, Math.cos(a) * BLIMP.rz);
  return { p, yaw };
}

// everything above stays under the top of the sky
export const SKY_TOP = WORLD.ceiling;
