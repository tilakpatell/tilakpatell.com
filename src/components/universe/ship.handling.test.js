import { describe, expect, it } from 'vitest';
import { SHIP, noseOf, spawn, step } from './ship';
const SHIP_CRUISE = SHIP.cruise;

// flown on a fixed clock with nothing to bump into
const fly = (s, input, secs, dt = 1 / 60) => {
  for (let t = 0; t < secs - 1e-9; t += dt) s = step(s, typeof input === 'function' ? input(t) : input, dt, []).ship;
  return s;
};
const cruising = () => fly(spawn(null), { throttle: 1 }, 5);
const deg = (r) => (r * 180) / Math.PI;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const way = (s) => {
  const f = noseOf(s);
  const v = [f[0] * s.speed + s.slip[0], f[1] * s.speed + s.slip[1], f[2] * s.speed + s.slip[2]];
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
};

describe('the ship with the flight assist', () => {
  it('stops a full turn within a few degrees of where it was let go', () => {
    const turning = fly(cruising(), { throttle: 1, turn: 1 }, 1);
    const h = turning.heading;
    let most = 0;
    let s = turning;
    for (let i = 0; i < 120; i++) {
      s = step(s, { throttle: 1 }, 1 / 60, []).ship;
      most = Math.max(most, Math.abs(wrap(s.heading - h)));
    }
    expect(deg(most)).toBeLessThan(4);
    expect(Math.abs(s.rate)).toBeLessThan(1e-6);
    // with none of it, it carries on as it always did
    s = turning;
    most = 0;
    for (let i = 0; i < 120; i++) {
      s = step(s, { throttle: 1, assist: 0 }, 1 / 60, []).ship;
      most = Math.max(most, Math.abs(wrap(s.heading - h)));
    }
    expect(deg(most)).toBeGreaterThan(10);
  });

  it('goes where its nose points with all of it, and slides through a turn with none', () => {
    const on = fly(cruising(), { throttle: 1, turn: 1 }, 0.8);
    expect(on.slip).toEqual([0, 0, 0]);
    const off = fly(cruising(), { throttle: 1, turn: 1, assist: 0 }, 0.8);
    const f = noseOf(off);
    const w = way(off);
    // (going well off its nose, the old way still in it)
    expect(deg(Math.acos(f[0] * w[0] + f[1] * w[1] + f[2] * w[2]))).toBeGreaterThan(20);
    // and comes round onto its nose in time, the throttle on
    const later = fly(off, { throttle: 1, assist: 0 }, 12);
    const f2 = noseOf(later);
    const w2 = way(later);
    expect(deg(Math.acos(Math.min(1, f2[0] * w2[0] + f2[1] * w2[1] + f2[2] * w2[2])))).toBeLessThan(3);
  });

  it('coasts further with less of it', () => {
    const stop = (assist) => {
      let s = cruising();
      let t = 0;
      while (s.speed > 0.05 && t < 20) {
        s = step(s, { throttle: 0, assist }, 1 / 60, []).ship;
        t += 1 / 60;
      }
      return t;
    };
    expect(stop(0)).toBeGreaterThan(stop(1) * 2.5);
  });

  it('bumps off a world it slides into, and never through it', () => {
    const world = { id: 'w', at: [0, 0, -6], r: 3, reach: 4 };
    // sliding sideways into it: the nose turned away, the old way still on into it
    let s = { ...cruising(), x: 0, y: 0, z: 0, heading: 0, pitch: 0, bank: 0, speed: 0.2, slip: [0, 0, -2.2] };
    const events = [];
    for (let i = 0; i < 180; i++) {
      const r = step(s, { throttle: 0, assist: 0 }, 1 / 60, [world]);
      events.push(...r.events);
      s = r.ship;
      expect(Math.hypot(s.x, s.y, s.z + 6)).toBeGreaterThanOrEqual(3 + 0.15 - 1e-6);
    }
    expect(events.some((e) => e.type === 'bump' && e.id === 'w')).toBe(true);
  });
});

describe('a slow device', () => {
  it('flies a long frame as steps of the cap, so it keeps the wall clock', () => {
    const b = fly(spawn(null), { throttle: 1, boost: true }, 6);
    const ten = fly(b, { throttle: 1, boost: true }, 2, 0.1);
    const sixty = fly(b, { throttle: 1, boost: true }, 2, 1 / 60);
    const gone = (s) => Math.hypot(s.x - b.x, s.y - b.y, s.z - b.z);
    expect(gone(ten) / gone(sixty)).toBeGreaterThan(0.97);
    // and a turn at ten frames a second comes round as far as at sixty
    const t10 = fly(b, { throttle: 1, turn: 1 }, 1, 0.1);
    const t60 = fly(b, { throttle: 1, turn: 1 }, 1, 1 / 60);
    expect(Math.abs(wrap(t10.heading - t60.heading))).toBeLessThan(0.08);
  });

  it('passes on every bump in a long frame', () => {
    const world = { id: 'w', at: [0, 0, -1], r: 0.5, reach: 1 };
    const s = { ...spawn(null), x: 0, y: 0, z: -0.1, heading: 0, pitch: 0, bank: 0, speed: 2.2 };
    const r = step(s, { throttle: 0.6 }, 0.15, [world]);
    expect(r.events.filter((e) => e.type === 'bump').length).toBeGreaterThanOrEqual(1);
  });
});

describe('a drag’s aim through a long frame', () => {
  it('comes round as far as the pointer moved, however long the frames', async () => {
    const { DEFAULTS, POINT, pointBy, pointInput, pointStep } = await import('./controls');
    for (const dt of [1 / 60, 0.05, 0.15]) {
      let s = cruising();
      const h0 = s.heading;
      let aim = pointBy(null, 180, 0, 0.183 / (180 * POINT.scale), DEFAULTS);
      aim.held = false;
      for (let t = 0; aim && t < 10; t += dt) {
        const p = pointInput(aim, s);
        s = step(s, { throttle: 1, turn: p.turn, climb: p.climb }, dt, []).ship;
        aim = pointStep(aim, s, dt);
      }
      expect(h0 - s.heading, `${dt}`).toBeCloseTo(0.183, 2);
    }
  });
});

describe('bumping into a world', () => {
  // (out in home's open space, 350 along x: the map's middle is Earth now, where a ship is on its approach)
  const OUT = 350;
  const world = { id: 'w', at: [OUT, 0, 0], r: 3, reach: 4 };
  // flying down −z at `speed`, the throttle held, to meet it `deg` into its face
  const run = (deg, speed = 3.3, secs = 4) => {
    const th = (deg * Math.PI) / 180;
    let s = { ...spawn(null), x: OUT + (3 + 0.15) * Math.cos(th), y: 0, z: 8, heading: 0, pitch: 0, bank: 0, speed };
    const events = [];
    let touching = 0;
    for (let t = 0; t < secs; t += 1 / 60) {
      const r = step(s, { throttle: speed / 3.3 }, 1 / 60, [world]);
      events.push(...r.events);
      s = r.ship;
      if (s.touch) touching += 1 / 60;
    }
    return { s, events, touching };
  };

  it('glances off slantwise, told once, and flies on at its speed', () => {
    for (const deg of [10, 25, 45]) {
      const { s, events, touching } = run(deg);
      expect(events.filter((e) => e.type === 'bump').length, `${deg}°`).toBe(1);
      expect(events.some((e) => e.type === 'crash')).toBe(false);
      expect(touching).toBeLessThan(0.1);
      expect(s.speed).toBeGreaterThan(3);
      expect(Math.hypot(s.x, s.y, s.z)).toBeGreaterThan(6); // (well clear of it)
    }
  });

  it('scrapes off it steeper rather than sticking, and pressing into it is never a crash', () => {
    const { s, events, touching } = run(70, 1.5);
    expect(events.filter((e) => e.type === 'bump').length).toBeLessThanOrEqual(2);
    expect(events.some((e) => e.type === 'crash')).toBe(false);
    expect(touching).toBeLessThan(1);
    expect(s.speed).toBeGreaterThan(1.4);
  });

  it('crashes coming in hard, as it always did', () => {
    expect(run(80, 3.3, 4).events.some((e) => e.type === 'crash')).toBe(true);
  });
});

describe('the touch stick', () => {
  it('stops a full turn within a few degrees once the thumb lets go, as the keys do', async () => {
    const { DEFAULTS, STICK, stickInput } = await import('./controls');
    let s = cruising();
    const held = stickInput(STICK, 0, DEFAULTS, 'touch');
    s = fly(s, { ...held, throttle: 1 }, 1);
    const h = s.heading;
    let most = 0;
    for (let i = 0; i < 120; i++) {
      s = step(s, { ...stickInput(0, 0, DEFAULTS, 'touch'), throttle: 1 }, 1 / 60, []).ship;
      most = Math.max(most, Math.abs(wrap(s.heading - h)));
    }
    expect(deg(most)).toBeLessThan(4);
  });
});

describe('mining at a rock’s face', () => {
  it('pressed against it, the throttle on, costs nothing and never leaves the reach to mine it', async () => {
    const { glanceShip } = await import('./handling');
    const { ROCKS, nearestRock } = await import('./cargo/rocks');
    // a field's rock, met as the scene meets a rock (rockMeet: put against its face, glanceShip), and a lone rock, a solid in the step
    const rock = { k: 0, at: [0, 0, -6], r: 2 };
    const lone = { id: 'lone', at: [0, 0, -6], r: 2, reach: 3 };
    for (const way of ['field', 'lone']) {
      let s = { ...spawn(null), x: 0, y: 0, z: -3.6, heading: 0, pitch: 0, bank: 0, speed: 1, touch: null };
      const told = [];
      for (let t = 0; t < 6; t += 1 / 60) {
        const r = step(s, { throttle: 0.4 }, 1 / 60, way === 'lone' ? [lone] : []);
        told.push(...r.events);
        s = r.ship;
        if (way === 'field') {
          const d = [s.x - rock.at[0], s.y - rock.at[1], s.z - rock.at[2]];
          const l = Math.hypot(...d);
          if (l < rock.r + 0.15) {
            const n = d.map((v) => v / l);
            const key = 'f:0';
            const m = glanceShip({ ...s, x: rock.at[0] + n[0] * (rock.r + 0.15), y: rock.at[1] + n[1] * (rock.r + 0.15), z: rock.at[2] + n[2] * (rock.r + 0.15) }, n, { pressed: s.touch === key || told.length > 0, dt: 1 / 60 });
            if (m.into > 0 && !told.length) told.push({ type: 'bump' });
            s = { ...m.ship, touch: key };
          }
        }
        // (the pilot holds the nose on the rock, as mining does)
        s = { ...s, heading: 0, pitch: 0 };
        expect(nearestRock([rock], [s.x, s.y, s.z]).gap, way).toBeLessThan(ROCKS.reach);
      }
      expect(told.filter((e) => e.type === 'crash'), way).toEqual([]);
      expect(told.filter((e) => e.type === 'bump').length, way).toBeLessThanOrEqual(1);
    }
  });
});

describe('the home belt at cruise', () => {
  it('is threaded, not walled: a couple of glances a crossing at most, the speed kept', async () => {
    const { glanceShip, GLANCE } = await import('./handling');
    const { beltRocks } = await import('./belt');
    const { HOME_BAND } = await import('./layout');
    const { ROCK_HIT, rockGrid, sweep } = await import('./rockHits');
    const { SHIP, headingTo } = await import('./ship');
    const rocks = beltRocks();
    const grid = rockGrid(rocks);
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const most = [];
    for (let n = 0; n < 40; n++) {
      const a = rnd() * Math.PI * 2;
      const y = (rnd() - 0.5) * HOME_BAND.height * 0.8;
      const r0 = HOME_BAND.inner - 6;
      let s = { ...spawn(null, { x: Math.cos(a) * r0, y, z: Math.sin(a) * r0, heading: headingTo(Math.cos(a), Math.sin(a)) }), speed: SHIP.cruise, y };
      let glances = 0;
      let touch = null;
      const broke = new Set();
      for (let t = 0; t < 40 && Math.hypot(s.x, s.z) < HOME_BAND.outer + 6; t += 1 / 60) {
        const from = s;
        s = step(s, { throttle: 1 }, 1 / 60, []).ship;
        const h = sweep(grid, from, s, SHIP.radius, broke);
        if (!h) {
          touch = null;
          continue;
        }
        const o = rocks[h.i];
        if (o.r < ROCK_HIT.breaks) {
          broke.add(h.i);
          continue;
        }
        const d = Math.hypot(s.x - o.x, s.y - o.y, s.z - o.z) || 1;
        const nn = [(s.x - o.x) / d, (s.y - o.y) / d, (s.z - o.z) / d];
        const reach = o.r + SHIP.radius;
        const m = glanceShip({ ...s, x: o.x + nn[0] * reach, y: o.y + nn[1] * reach, z: o.z + nn[2] * reach }, nn, { pressed: touch === h.i, dt: 1 / 60 });
        if (touch !== h.i && m.into > GLANCE.quiet) glances++;
        s = m.ship;
        touch = h.i;
      }
      most.push(glances);
      expect(s.speed, `crossing ${n}`).toBeGreaterThan(SHIP.cruise * 0.9);
    }
    expect(Math.max(...most)).toBeLessThanOrEqual(3);
  });
});

describe('strafing', () => {
  const finite = (s) => {
    for (const [k, v] of Object.entries(s)) {
      if (typeof v === 'number') expect(Number.isFinite(v), k).toBe(true);
      if (Array.isArray(v)) for (const x of v) expect(Number.isFinite(x), k).toBe(true);
    }
  };
  const right = (s) => {
    const f = noseOf(s);
    // (the ship's right: across its nose, level with its wings; level here)
    return [-f[2], 0, f[0]];
  };

  it('slides the ship sideways, its nose held, up to its share of the cruise, and stops when let go', async () => {
    const { STRAFE } = await import('./handling');
    let s = { ...spawn(null), x: 0, y: 0, z: 0, heading: 0, pitch: 0, bank: 0, speed: 0 };
    const h = s.heading;
    let reach = null;
    for (let t = 0; t < 3; t += 1 / 60) {
      s = step(s, { strafe: 1 }, 1 / 60, []).ship;
      if (reach === null && s.side >= 0.9 * SHIP_CRUISE * STRAFE.share) reach = t;
    }
    expect(reach).toBeGreaterThan(0.2);
    expect(reach).toBeLessThan(1);
    expect(Math.abs(wrap(s.heading - h))).toBeLessThan(1e-6);
    // (gone to its right, and its way, which the marker reads, says so: the slide holds the strafe)
    const r = right(s);
    expect(s.x * r[0] + s.z * r[2]).toBeGreaterThan(1);
    expect(s.slip[0] * r[0] + s.slip[2] * r[2]).toBeCloseTo(s.side, 6);
    // let go: braked to still
    let stopped = null;
    for (let t = 0; t < 3; t += 1 / 60) {
      s = step(s, {}, 1 / 60, []).ship;
      if (stopped === null && Math.abs(s.side) < 0.01) stopped = t;
    }
    expect(stopped).toBeLessThan(0.6);
    expect(s.side).toBe(0);
  });

  it('is never the autopilot’s, nor anything’s that asks for none', () => {
    const s = fly(cruising(), (t) => ({ throttle: 1, turn: t < 0.5 ? 1 : 0 }), 2);
    expect(s.side).toBe(0);
  });

  it('stays a number through a frame of no time and a long one, held', () => {
    let s = cruising();
    for (const dt of [0, 1 / 60, 0.25, 0, 0.25, 1 / 60]) {
      s = step(s, { throttle: 1, strafe: 1, turn: 0.5 }, dt, []).ship;
      finite(s);
      s = step(s, { throttle: 1, strafe: -1, assist: 0.3 }, dt, []).ship;
      finite(s);
    }
  });

  it('strafed into a world, stops there, bumps once and never crashes', () => {
    const world = { id: 'w', at: [3.4, 0, 0], r: 3, reach: 4 };
    let s = { ...spawn(null), x: 0, y: 0, z: 0, heading: 0, pitch: 0, bank: 0, speed: 0 };
    const told = [];
    for (let t = 0; t < 4; t += 1 / 60) {
      const r = step(s, { strafe: 1 }, 1 / 60, [world]);
      told.push(...r.events);
      s = r.ship;
      expect(Math.hypot(s.x - 3.4, s.y, s.z)).toBeGreaterThanOrEqual(3 + 0.15 - 1e-6);
    }
    expect(told.filter((e) => e.type === 'crash')).toEqual([]);
    expect(told.filter((e) => e.type === 'bump').length).toBeLessThanOrEqual(1);
  });
});
