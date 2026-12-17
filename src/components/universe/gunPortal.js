// Rick's portal gun, fired from any ship in flight, as plain numbers:
// tested in Node, flown by scene.js, drawn by gunPortalFx.js. A green bolt
// goes out of the nose, a portal splats open on the line the ship's flying,
// far enough ahead to fly into at the speed it's going, and holds a while
// before it shuts. Flown through, it's a portal: from anywhere at home it
// opens on Rick's dimension, the Central Finite Curve, its own universe at
// /curve, at one of its worlds (the ship held where it went in while the page
// goes: pages/Universe.jsx, curve/wayIn.js); from the map's old pocket of
// the Curve it opens on home (portals.js's transit), out beside the C-137
// planet and facing it.
//
// GUN → its numbers (map units, seconds)
// CROSS → a Rick portal flown into (the gun's, or a sector's), as the page
//   plays it: his portal jump over the map (jumps/PortalJump.jsx) from `from`
//   ms along its timeline, where the goo fills the view (the scene drew the
//   portal opening and the flight in), and the ship out the far side under
//   its flash; `most` seconds on, out whatever the page says
// gunSpot(ship, kind) → { at: [x, y, z], normal, r, through }: where it opens, which way it faces, its radius (doorRadius)
// doorRadius(kind) → the door's radius for the ship going through it, in map units
// gunOpen(age, shut?) → 0…1, how open it is `age` seconds after the shot
//   (shut: the age it was told to close at, the ship through)
// gunHit(a, b, spot, age) → the step a → b went through it while it was open
// gunTransit(ship, rand?) → { via, out }: the sector portal it stands in for,
//   and what's through it: from home { ship, curve: true, world, label } (the
//   ship held where it is, and the Curve's world it opens at), else
//   transit's { ship, sector, exit }

import { POSITIONS, sectorOf } from './layout';
import { LENGTH, sizeOf } from './scale';
import { portalById, transit } from './portals';
import { headingTo, noseOf } from './ship';
import { MOONS } from './universes';

export const GUN = {
  near: 6, // how close ahead it opens, at the least
  lead: 1.6, // seconds of flying ahead of the ship it opens
  far: 420, // and the furthest (on the pulse drive, still a green speck to aim at)
  bolt: 0.22, // the bolt's flight out to it
  open: 0.45, // its splat open
  close: 0.35, // its shutting
  life: 9, // how long it's there, the shutting included
  cool: 2.5, // between shots
  reach: 1.43, // how far from its middle a ship still goes in (a forgiving aim): the old 1.1 door's rim by 1.3, kept whatever the door
};

// The door fits the ship going through it: one and a half times its widest side across, in true metres (the
// manager's standard, 17 December: every hull's widest side is its length, src/data/hulls.js). The 6 m cruiser's
// is 9 m across, 0.24 map units; the big door it replaces was 2.2, some 80 m.
export const doorRadius = (kind) => 0.75 * LENGTH * sizeOf(kind);

// The drops the door's lip throws: real drops of goo a few centimetres across, the same size whatever the door
// (they are not in the baked face, which grows with it), flung off the turning lip along its turn and a little
// out, shrinking as they go. `count` at once, each `life` seconds; `lip` the solve's speed at the lip in lip radii a
// second (portal_swirl.py's vt(1)), `out` how far out they go for each of that, `size` their radius in metres.
export const DROPS = Object.freeze({ count: 28, life: 0.9, lip: 1.15, out: 0.35, size: Object.freeze([0.025, 0.08]), stretch: 2.4 });

const hash = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

// Each door its own (the owner: "Rick and Morty is also Rick and Morty so give it its own randomness"): from one
// seed, which way its goo turns, how fast, how ragged its lip is, and when it surges while it holds (its lip
// swelling, a bright wave running out from the eye, a burst of drops). doorMood(seed) → { spin: ±1, pace, ragged,
// surges: [{ at, strength }] } (at: the door's age, seconds after the shot); surgeAt(mood, age) → 0…1
export const SURGE = Object.freeze({ rise: 0.06, fall: 0.35, burst: 24, splat: 36, life: 0.6, fling: 1.9 });

export function doorMood(seed = 0) {
  const h = (k) => hash(seed * 7.31 + k * 1.913 + 0.37);
  const n = 1 + Math.floor(h(4) * 4.999);
  const from = GUN.bolt + GUN.open + 0.05;
  const to = GUN.life - GUN.close - 0.65;
  const surges = Array.from({ length: n }, (_, i) => ({ at: from + (to - from) * h(10 + i), strength: 0.5 + 0.5 * h(20 + i) })).sort((a, b) => a.at - b.at);
  return { spin: h(1) < 0.5 ? 1 : -1, pace: 0.8 + 0.55 * h(2), ragged: 0.6 + 1.0 * h(3), surges };
}

const CALM = Object.freeze({ spin: 1, pace: 1, ragged: 1, surges: Object.freeze([]) });

export function surgeAt(mood, age) {
  let k = 0;
  for (const s of mood?.surges ?? []) {
    const t = age - s.at;
    if (t < 0) continue;
    k += s.strength * (t < SURGE.rise ? t / SURGE.rise : Math.exp(-(t - SURGE.rise) / SURGE.fall));
  }
  return Math.min(1, k);
}

// lipDrops(age, { r, metre, open, seed, mood, splat }) → [{ x, y, z, size, stretch, dir: [dx, dy] }] in the door's
// own frame (its face the xy plane, z out of its front), age the door's (seconds after the shot), r the lip's radius
// and metre a metre, both in map units: the lip's steady drops once the door is nearly open, a splash of them as it
// splats open (unless `splat` is false) and a burst at each surge, flung harder; the same moment always the same
export function lipDrops(age, { r, metre, open = 1, seed = 0, mood = CALM, splat = true } = {}) {
  if (!(r > 0) || !(metre > 0)) return [];
  const out = [];
  const spin = mood.spin < 0 ? -1 : 1;
  const speed = DROPS.lip * r * (mood.pace ?? 1);
  const drop = (t, life, h, fling, outward) => {
    const th = h * Math.PI * 2;
    const c = Math.cos(th);
    const s = Math.sin(th);
    const vx = (-s * spin + c * outward) * speed * fling;
    const vy = (c * spin + s * outward) * speed * fling;
    const lip = r * (1.01 + 0.02 * hash(h * 31.1));
    const big = DROPS.size[0] + (DROPS.size[1] - DROPS.size[0]) * hash(h * 53.7) ** 2;
    const size = big * metre * Math.sqrt(Math.max(0, 1 - t / life));
    if (size <= 0) return;
    const v = Math.hypot(vx, vy);
    out.push({ x: c * lip + vx * t, y: s * lip + vy * t, z: speed * 0.12 * t, size, stretch: 1 + DROPS.stretch * Math.min(1, t / 0.12), dir: [vx / v, vy / v] });
  };
  if (open > 0.8) {
    for (let i = 0; i < DROPS.count; i++) {
      const k = age / DROPS.life + hash(i * 3.7 + seed * 101.3);
      const round = Math.floor(k);
      drop((k - round) * DROPS.life, DROPS.life, hash(i * 7.1 + round * 13.3 + seed * 17.9), 1, DROPS.out);
    }
  }
  const burst = (at, n, key, strength) => {
    const t = age - at;
    if (t < 0 || t >= SURGE.life) return;
    for (let j = 0; j < n; j++) {
      const h = hash(j * 5.3 + key * 19.7 + seed * 3.1);
      drop(t, SURGE.life * (0.6 + 0.4 * hash(h * 9.1)), h, SURGE.fling * strength * (0.7 + 0.6 * hash(h * 4.3)), 0.9);
    }
  };
  if (splat) burst(GUN.bolt, SURGE.splat, 1, 1);
  (mood.surges ?? []).forEach((s, i) => burst(s.at, Math.round(SURGE.burst * s.strength), 2 + i, 0.7 + 0.3 * s.strength));
  return out;
}

// (from: the jump's portal as tall as the screen and closing in, 0.29 s short of its flash: jumps/timing.js's portalAt;
// most: seconds the map waits on the page's flash before it takes the ship through itself; held: and once
// the page's overlay has the jump, still loading or slow to start, so the map never goes through first and
// leaves the overlay's portal opening over the far side: App.jsx calls the flash however the overlay ends)
export const CROSS = { from: 880, most: 2.5, held: 12 };

const clamp01 = (v) => Math.max(0, Math.min(1, v));

export function gunSpot(ship, kind = 'cruiser') {
  const n = noseOf(ship);
  const d = Math.min(GUN.far, Math.max(GUN.near, Math.abs(ship.speed || 0) * GUN.lead));
  return { at: [ship.x + n[0] * d, ship.y + n[1] * d, ship.z + n[2] * d], normal: n, r: doorRadius(kind), through: true }; // (through: flown on through, gunPull.js)
}

export function gunOpen(age, shut = null) {
  const a = age - GUN.bolt;
  if (a <= 0 || age >= GUN.life) return 0;
  // the splat: quick, a touch past round, back
  const k = clamp01(a / GUN.open);
  const grow = k < 1 ? 1 - (1 - k) ** 3 + Math.sin(k * Math.PI) * 0.12 : 1;
  const end = shut == null ? GUN.life - GUN.close : Math.min(shut, GUN.life - GUN.close);
  const going = clamp01((age - end) / GUN.close);
  return Math.max(0, Math.min(1.12, grow) * (1 - going ** 2));
}

// (how close the segment a → b comes to c, squared)
function nearest2(a, b, c) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const l2 = dx * dx + dy * dy + dz * dz;
  const k = l2 > 1e-12 ? clamp01(((c[0] - a.x) * dx + (c[1] - a.y) * dy + (c[2] - a.z) * dz) / l2) : 1;
  const x = a.x + dx * k - c[0];
  const y = a.y + dy * k - c[1];
  const z = a.z + dz * k - c[2];
  return x * x + y * y + z * z;
}

export function gunHit(a, b, spot, age) {
  if (!a || !b || !spot || gunOpen(age) < 0.6) return false;
  const reach = GUN.reach;
  return nearest2(a, b, spot.at) < reach * reach;
}

export function gunTransit(ship, rand = Math.random) {
  const home = sectorOf(ship.x, ship.y, ship.z) !== 'rickmorty';
  if (home) {
    // into Rick's dimension, the Curve, at one of its worlds: the ship held where it went in
    const world = MOONS[Math.min(MOONS.length - 1, Math.floor(rand() * MOONS.length))].id;
    return {
      via: 'rmportal',
      out: { ship: { ...ship, speed: 0, vy: 0, lift: 0, pitch: 0, bank: 0, rate: 0, tipRate: 0, rollRate: 0, edge: false }, curve: true, world, label: MOONS.find((m) => m.id === world).label },
    };
  }
  // home: out of the portal by the C-137 planet, facing it
  const via = 'rmportal-back';
  const exit = portalById(portalById(via).leadsTo.exit);
  const look = POSITIONS.rickmorty;
  const heading = headingTo(look[0] - exit.at[0], look[2] - exit.at[2]);
  return { via, out: transit({ ...ship, heading, pitch: 0, bank: 0 }, via) };
}
