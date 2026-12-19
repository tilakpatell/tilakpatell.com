/* global process */
import { describe, expect, it } from 'vitest';
import { seeded } from '../../../lib/seeded';
import { MOUNTS, aimOf, blocked, dirOf, stepAim } from '../../../lib/flight/turret';
import { SHIP } from '../ship';
import { HUNTER_KINDS, createHunt, hitRadius } from '../hunterRules';
import { PILOT, createGunnerPilot, inArc, noseOf, stepGunnerPilot, turretSide } from './gunnerPilot';
import { behindOf, toWorld } from './rideRules';

const ARC = MOUNTS.falcon.arc;
const DT = 1 / 60;
const ship0 = () => ({ x: 0, y: 0, z: 0, heading: 0, pitch: 0, bank: 0, speed: SHIP.cruise, vy: 0 });

// a foe that flies its own line, turning slowly (a hunter's set-up, not its run)
function cruiser(at, vel, turn = 0) {
  return {
    id: 'f1',
    at: { ...at },
    vel: { ...vel },
    step(dt) {
      const c = Math.cos(turn * dt);
      const s = Math.sin(turn * dt);
      const { x, z } = this.vel;
      this.vel.x = x * c - z * s;
      this.vel.z = x * s + z * c;
      this.at.x += this.vel.x * dt;
      this.at.y += this.vel.y * dt;
      this.at.z += this.vel.z * dt;
    },
  };
}

// a headless fight: seconds of it, what the gunner would have had
function duel({ seconds = 30, foe, ship = ship0(), seed = 7, shield = 100, arc = ARC, reduced = false }) {
  const rand = seeded(seed);
  const st = createGunnerPilot();
  let inSight = 0;
  let still = 0;
  let first = null;
  const modes = new Set();
  let maxRate = 0;
  let maxRoll = 0;
  const sight = []; // (degrees a second the target crosses the sight, in `present`)
  let seen = null;
  for (let i = 0; i < seconds / DT; i++) {
    foe?.step(DT);
    const foes = foe ? [foe] : [];
    const h0 = ship.heading;
    const b0 = ship.bank;
    stepGunnerPilot(st, ship, { foes, threat: behindOf(foes, ship), shield, rand, arc, reduced }, DT);
    maxRoll = Math.max(maxRoll, Math.abs(ship.bank - b0) / DT);
    let dh = Math.abs(ship.heading - h0);
    if (dh > Math.PI) dh = 2 * Math.PI - dh;
    maxRate = Math.max(maxRate, dh / DT);
    modes.add(st.mode);
    if (ship.speed < 0.5) still += DT;
    if (foe) {
      const d = Math.hypot(foe.at.x - ship.x, foe.at.y - ship.y, foe.at.z - ship.z);
      // (the target in the ship's frame, as the turret sees it: its rate across the sight)
      const r = [foe.at.x - ship.x, foe.at.y - ship.y, foe.at.z - ship.z].map((v) => v / d);
      const l = [toWorld([1, 0, 0], ship), toWorld([0, 1, 0], ship), toWorld([0, 0, 1], ship)].map((a) => a[0] * r[0] + a[1] * r[1] + a[2] * r[2]);
      if (seen && st.mode === 'present') sight.push((Math.acos(Math.min(1, l[0] * seen[0] + l[1] * seen[1] + l[2] * seen[2])) * 180) / Math.PI / DT);
      seen = l;
      if (d < PILOT.reach && inArc(ship, foe.at, arc)) {
        inSight += DT;
        if (first === null) first = i * DT;
      }
    }
  }
  sight.sort((a, b) => a - b);
  return { st, ship, inSight: inSight / seconds, still, first, modes, maxRate, maxRoll, sight: { median: sight[Math.floor(sight.length / 2)] ?? 0, p90: sight[Math.floor(sight.length * 0.9)] ?? 0 } };
}

describe('the pilot who flies for his gunner', () => {
  it('is never still with nothing near: he cruises and weaves', () => {
    const r = duel({ seconds: 10 });
    expect(r.still).toBe(0);
    expect(r.st.mode).toBe('hunt');
    expect(Math.hypot(r.ship.x, r.ship.z)).toBeGreaterThan(SHIP.cruise * 10);
  });

  it('closes on one far off, at boost, by lead pursuit', () => {
    const foe = cruiser({ x: 30, y: 5, z: -100 }, { x: 4, y: 0, z: 0 });
    const r = duel({ seconds: 3, foe });
    expect(r.modes.has('close')).toBe(true);
    expect(r.ship.speed).toBeGreaterThan(SHIP.cruise * 2);
    expect(Math.hypot(foe.at.x - r.ship.x, foe.at.z - r.ship.z)).toBeLessThan(100);
  });

  it('holds a crossing target in the turret’s arc, inside the gun’s reach, most of a fight', () => {
    const foe = cruiser({ x: 20, y: 3, z: -60 }, { x: -5, y: 0, z: 1 }, 0.15);
    const r = duel({ seconds: 30, foe });
    expect(r.modes.has('present')).toBe(true);
    expect(r.inSight).toBeGreaterThan(0.6);
    expect(r.first).toBeLessThan(8);
    expect(r.still).toBe(0);
  });

  it('turns hard into one closing on his tail, rolling it up into the arc', () => {
    const ship = ship0();
    ship.speed = 6;
    // astern, a little right and under the hull (out of the well's arc), coming on fast
    const foe = cruiser({ x: 3, y: -2, z: 16 }, { x: 0, y: 0, z: -14 });
    const rand = seeded(3);
    const st = createGunnerPilot();
    for (let i = 0; i < 0.5 / DT; i++) {
      foe.step(DT);
      stepGunnerPilot(st, ship, { foes: [foe], threat: behindOf([foe], ship), rand, arc: ARC }, DT);
    }
    expect(st.mode).toBe('break');
    // turning right (heading falls turning right) and rolled right, toward it
    expect(ship.heading).toBeLessThan(-0.2);
    expect(ship.bank).toBeGreaterThan(0.3);
  });

  it('holds one on his tail that the gun already sees, rather than turning it out of the arc', () => {
    const ship = ship0();
    ship.speed = 6;
    // astern and over the hull: in the well's arc
    const foe = cruiser({ x: 3, y: 3, z: 16 }, { x: 0, y: 0, z: -14 });
    const rand = seeded(3);
    const st = createGunnerPilot();
    const modes = new Set();
    let seen = 0;
    for (let i = 0; i < 1 / DT; i++) {
      foe.step(DT);
      stepGunnerPilot(st, ship, { foes: [foe], threat: behindOf([foe], ship), rand, arc: ARC }, DT);
      modes.add(st.mode);
      if (inArc(ship, foe.at, ARC)) seen += DT;
    }
    expect(modes.has('break')).toBe(false);
    expect(seen).toBeGreaterThan(0.9);
  });

  it('extends when his shields are low and a foe is close, then comes round', () => {
    const foe = cruiser({ x: 0, y: 0, z: -12 }, { x: 0, y: 0, z: 0 });
    const r = duel({ seconds: 6, foe, shield: 15 });
    expect(r.modes.has('extend')).toBe(true);
    expect(r.modes.has('close') || r.modes.has('present')).toBe(true);
  });

  it('flies the ship on its own limits: its turn, its top speed, his roll', () => {
    const foe = cruiser({ x: 20, y: 3, z: -60 }, { x: -5, y: 0, z: 1 }, 0.15);
    const r = duel({ seconds: 20, foe });
    expect(r.maxRate).toBeLessThanOrEqual(SHIP.turn * 1.01);
    expect(r.ship.speed).toBeLessThanOrEqual(SHIP.boost);
    expect(Math.abs(r.ship.bank)).toBeLessThanOrEqual(PILOT.bank);
  });

  it('rolls the side his seat’s gun looks out of to the target: a gun under the hull, the belly', () => {
    const belly = MOUNTS.cruiser.arc;
    expect(turretSide(ARC)).toBe(1);
    expect(turretSide(belly)).toBe(-1);
    const r = duel({ seconds: 30, foe: cruiser({ x: 20, y: -3, z: -60 }, { x: -5, y: 0, z: 1 }, 0.15), arc: belly });
    expect(r.inSight).toBeGreaterThan(0.6);
  });

  it('keeps the gunner’s eyes: the target crosses the sight slowly, and he rolls no faster than a man can follow', () => {
    const r = duel({ seconds: 30, foe: cruiser({ x: 20, y: 3, z: -60 }, { x: -5, y: 0, z: 1 }, 0.15) });
    if (process.env.GP_LOG) console.log('SIGHT', JSON.stringify(r.sight), 'roll', r.maxRoll.toFixed(2), 'arc', r.inSight.toFixed(2));
    expect(r.sight.median).toBeLessThan(PILOT.sight);
    expect(r.maxRoll).toBeLessThanOrEqual(PILOT.roll * 1.001);
  });

  it('with motion reduced, flies a break flatter and rolls slower', () => {
    const tail = () => cruiser({ x: 3, y: -2, z: 16 }, { x: 0, y: 0, z: -14 });
    const calm = duel({ seconds: 1.5, foe: tail(), reduced: true });
    expect(calm.modes.has('break')).toBe(true);
    expect(calm.maxRoll).toBeLessThanOrEqual(PILOT.roll * PILOT.calm * 1.001);
    expect(Math.abs(calm.ship.bank)).toBeLessThanOrEqual(PILOT.bank * PILOT.calm);
  });

  it('flies the same fight from the same seed', () => {
    const a = duel({ seconds: 10, foe: cruiser({ x: 20, y: 3, z: -60 }, { x: -5, y: 0, z: 1 }, 0.15), seed: 11 });
    const b = duel({ seconds: 10, foe: cruiser({ x: 20, y: 3, z: -60 }, { x: -5, y: 0, z: 1 }, 0.15), seed: 11 });
    expect(b.ship).toEqual(a.ship);
  });

  it('reads the arc as turret.js draws it: over the top, not under the belly', () => {
    const ship = ship0();
    expect(inArc(ship, { x: 5, y: 3, z: -5 }, ARC)).toBe(true);
    expect(inArc(ship, { x: 5, y: -3, z: -5 }, ARC)).toBe(false);
    expect(noseOf(ship)).toEqual([-0, 0, -1]);
  });
});

// A fight against the hunters' own rules (hunterRules.js's createHunt: a pair of TIEs, no hit budget), 30 s,
// with a bot on the guns that slews the Falcon's turret at its own rate, leads its target and fires at the gun's
// cadence: the bolts are flown and hit where the hunters really are. `fly` false: the ship flown straight and level.
const BOLT = { speed: 60, life: 0.85 }; // (targeting.js's AIM: a bolt's own speed, over the ship's, and its life)
const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function hunterDuel(seed, fly) {
  const M = MOUNTS.falcon;
  const ship = ship0();
  const hunt = createHunt({ rand: seeded(seed), pressure: false });
  hunt.pack('empire', ship, { size: 2, ace: false, kinds: ['tie', 'tie'] });
  const st = createGunnerPilot();
  const rand = seeded(seed + 100);
  const R = hitRadius(HUNTER_KINDS.tie);
  const bolts = [];
  let aim = { y: 0, p: 0.3 };
  let last = -1;
  let shield = 100;
  let struck = false;
  const out = { hits: 0, shots: 0, damage: 0, still: 0 };
  for (let i = 0; i < 30 / DT; i++) {
    const t = i * DT;
    const foes = hunt.targets.filter((f) => !f.prey);
    if (fly) stepGunnerPilot(st, ship, { foes, threat: behindOf(foes, ship), shield, hit: struck, rand, arc: M.arc }, DT);
    else {
      const n = noseOf(ship);
      ship.x += n[0] * ship.speed * DT;
      ship.z += n[2] * ship.speed * DT;
    }
    struck = false;
    for (const e of hunt.update(DT, ship)) {
      if (e.type !== 'laser') continue;
      out.damage += e.damage;
      shield = Math.max(0, shield - e.damage / 3);
      struck = true;
    }
    if (ship.speed < 0.5) out.still += DT;
    const ax = [toWorld([1, 0, 0], ship), toWorld([0, 1, 0], ship), toWorld([0, 0, 1], ship)];
    const sv = noseOf(ship).map((v) => v * ship.speed);
    let best = null;
    let bd = Infinity;
    for (const f of foes) {
      const d = Math.hypot(f.at.x - ship.x, f.at.y - ship.y, f.at.z - ship.z);
      if (d < PILOT.reach && d < bd && inArc(ship, f.at, M.arc)) {
        bd = d;
        best = f;
      }
    }
    if (best) {
      const tt = bd / BOLT.speed;
      const L = [best.at.x + (best.vel.x - sv[0]) * tt - ship.x, best.at.y + (best.vel.y - sv[1]) * tt - ship.y, best.at.z + (best.vel.z - sv[2]) * tt - ship.z];
      const want = aimOf([vdot(L, ax[0]), vdot(L, ax[1]), vdot(L, ax[2])]);
      aim = stepAim(aim, want, M.arc, M.slew, DT);
      if (Math.acos(Math.min(1, vdot(dirOf(aim), dirOf(want)))) < 0.04 && !blocked(aim, M.arc) && t - last >= M.cadence) {
        last = t;
        out.shots += 1;
        const dl = dirOf(aim);
        bolts.push({ p: [ship.x, ship.y, ship.z], v: [0, 1, 2].map((k) => (ax[0][k] * dl[0] + ax[1][k] * dl[1] + ax[2][k] * dl[2]) * BOLT.speed + sv[k]), life: BOLT.life });
      }
    }
    for (let b = bolts.length - 1; b >= 0; b--) {
      const o = bolts[b];
      o.life -= DT;
      for (let k = 0; k < 3; k++) o.p[k] += o.v[k] * DT;
      if (foes.some((f) => Math.hypot(f.at.x - o.p[0], f.at.y - o.p[1], f.at.z - o.p[2]) < R)) {
        out.hits += 1;
        bolts.splice(b, 1);
      } else if (o.life <= 0) bolts.splice(b, 1);
    }
  }
  return out;
}

describe('against the hunters, with a bot on the guns', () => {
  it('lands more and takes less than the same ship flown straight and level', () => {
    const sum = (fly) => [1, 2, 3, 4].map((s) => hunterDuel(s, fly)).reduce((a, r) => ({ hits: a.hits + r.hits, damage: a.damage + r.damage, still: a.still + r.still }), { hits: 0, damage: 0, still: 0 });
    const han = sum(true);
    const level = sum(false);
    if (process.env.GP_LOG) console.log('DUEL', JSON.stringify({ han, level }));
    // (on main as tuned: 476 hits and 12 damage, against 411 and 108)
    expect(han.hits).toBeGreaterThan(level.hits);
    expect(han.damage).toBeLessThan(level.damage / 2);
    expect(han.still).toBe(0);
  });
});
