// How the universe map's ship flies, measured on a fixed clock in Node (no
// browser: software GL's few frames a second say nothing about feel). Each
// number is one manoeuvre flown through ship.js's step at a steady frame
// rate, the runtime's frame cap (MAX_DT, 0.05 s) applied as it is on a page:
//
//   node scripts/map-flight-feel.mjs [--fps 60] [--json]
//
// turn: how quickly the nose gets to its full swing (to 90%), the swing at
//   cruise and at the boost, and how far it carries on once the stick's let
//   go (the overshoot) and how long till it's still
// roll: the same for the roll, and the self-levelling from a 45° bank
// tap: what a tenth of a second on an arrow does (the fine aim's ease)
// speed: to cruise, to the boost, and stopping (coasting and braking)
// camera: how far the chase camera's view trails the nose in a full turn,
//   and how long it takes to come back in line once the turn stops
// bump: meeting a world slantwise and steeper, the throttle held; bumpRock
//   and bumpHull, the same against a belt's rock and a big ship's hull;
//   belt, 300 crossings of the home belt at cruise
// strafe: how quickly the sideways speed comes and goes, and how much
// set: the throttle set (Set it, controls.js's setThrottle): a tap of W
//   from still (to 90% of ¼ the cruise), S held from all of it at cruise
//   (stopped), the speed held hands off at ½ over 30 s (its most off, as a
//   share), and the approach to a world's lift at a set ¼ and a set full
// wall: the room flown in three seconds of the wall clock at the boost, at
//   this frame rate against sixty (under twenty, the frame cap slows it)

const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 ? args[i + 1] : d;
};
const FPS = Number(opt('fps', 60));
const JSON_OUT = args.includes('--json');
const MAX_DT = 0.05;

const { createServer } = await import('vite');
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const load = (p) => vite.ssrLoadModule(p);
  const ship = await load('/src/components/universe/ship.js');
  // (the scene's catch-up, where there is one: a slow device's frame given the wall clock's time, handling.js)
  const handling = await load('/src/components/universe/handling.js').catch(() => ({}));
  const shipDt = (fps) => {
    const ms = Math.min(MAX_DT, 1 / fps) * 1000;
    return (ms / 1000) * (handling.catchUp ? handling.catchUp(ms, 1000 / fps) : 1);
  };
  const controls = await load('/src/components/universe/controls.js');
  const flight = await load('/src/components/universe/flight.js');
  const { SHIP, spawn, step } = ship;
  const deg = (r) => (r * 180) / Math.PI;
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const out = { fps: FPS };
  const fly = (fps, s, input, secs, each) => {
    const wallDt = 1 / fps;
    const dt = shipDt(fps);
    let t = 0;
    while (t < secs - 1e-9) {
      const inp = typeof input === 'function' ? input(t, s) : input;
      s = step(s, inp, dt, []).ship;
      t += wallDt;
      if (each && each(t, s) === false) break;
    }
    return s;
  };
  const cruiseShip = () => fly(60, spawn(null), { throttle: 1 }, 6);

  // the turn, at cruise
  {
    const s0 = cruiseShip();
    let rise = null;
    const want = SHIP.turn * ship.turnAt(s0.speed);
    let s = fly(FPS, s0, { throttle: 1, turn: 1 }, 1, (t, x) => {
      if (rise === null && Math.abs(x.rate) >= 0.9 * want) rise = t;
    });
    const steady = Math.abs(s.rate);
    const h0 = s.heading;
    let still = null;
    let peak = 0;
    fly(FPS, s, { throttle: 1 }, 3, (t, x) => {
      peak = Math.max(peak, Math.abs(wrap(x.heading - h0)));
      if (still === null && Math.abs(x.rate) < 0.01) still = t;
    });
    out.turn = { riseS: rise, steadyDegS: deg(steady), overshootDeg: deg(peak), stillS: still };
  }
  // the turn at the boost
  {
    const s0 = fly(60, spawn(null), { throttle: 1, boost: true }, 8);
    const s = fly(FPS, s0, { throttle: 1, boost: true, turn: 1 }, 1.5);
    out.turnBoost = { speed: s0.speed, steadyDegS: deg(Math.abs(s.rate)) };
  }
  // the pitch, at cruise
  {
    const s0 = cruiseShip();
    let s = fly(FPS, s0, { throttle: 1, climb: 1 }, 0.8);
    const p0 = s.tipRate;
    let ang = 0;
    let still = null;
    fly(FPS, s, { throttle: 1 }, 3, (t, x) => {
      ang += x.tipRate * shipDt(FPS);
      if (still === null && Math.abs(x.tipRate) < 0.01) still = t;
    });
    out.pitch = { steadyDegS: deg(p0), overshootDeg: deg(ang), stillS: still };
  }
  // the roll, and the self-levelling
  {
    const s0 = cruiseShip();
    let rise = null;
    const want = SHIP.roll * ship.turnAt(s0.speed);
    let s = fly(FPS, s0, { throttle: 1, roll: 1 }, 0.3, (t, x) => {
      if (rise === null && Math.abs(x.rollRate) >= 0.9 * want) rise = t;
    });
    const b0 = s.bank;
    let peak = 0;
    fly(FPS, s, { throttle: 1, level: 0 }, 2, (t, x) => {
      peak = Math.max(peak, wrap(x.bank - b0));
    });
    let lv = { ...s0, bank: Math.PI / 4 };
    let level = null;
    fly(FPS, lv, { throttle: 1 }, 6, (t, x) => {
      if (level === null && Math.abs(x.bank) < (2 * Math.PI) / 180) level = t;
    });
    out.roll = { riseS: rise, steadyDegS: deg(want), overshootDeg: deg(peak), levelFrom45S: level };
  }
  // a tap of an arrow (0.1 s), the fine aim's ease
  {
    const s0 = cruiseShip();
    const mem = { turn: 0, climb: 0 };
    const c = controls.DEFAULTS;
    const dt = Math.min(MAX_DT, 1 / FPS);
    const h0 = s0.heading;
    const s = fly(FPS, s0, (t) => {
      const a = controls.easeKeys(mem, { throttle: 1, turn: t < 0.1 - 1e-9 ? 1 : 0, climb: 0, roll: 0 }, dt, c);
      return { ...a, throttle: 1 };
    }, 2);
    out.tap = { degFor100ms: deg(Math.abs(wrap(s.heading - h0))) };
  }
  // speed
  {
    const at = (s0, input, test, secs = 30) => {
      let hit = null;
      fly(FPS, s0, input, secs, (t, x) => {
        if (test(x)) {
          hit = t;
          return false;
        }
      });
      return hit;
    };
    const rest = spawn(null);
    const toCruise = at(rest, { throttle: 1 }, (x) => x.speed >= 0.9 * SHIP.cruise);
    const toBoost = at(rest, { throttle: 1, boost: true }, (x) => x.speed >= 0.9 * SHIP.boost);
    const c = cruiseShip();
    const b = fly(60, spawn(null), { throttle: 1, boost: true }, 8);
    out.speed = {
      toCruiseS: toCruise,
      toBoostS: toBoost,
      coastFromCruiseS: at(c, { throttle: 0 }, (x) => x.speed < 0.05),
      brakeFromCruiseS: at(c, { throttle: -1 }, (x) => x.speed <= 0.001),
      brakeFromBoostS: at(b, { throttle: -1 }, (x) => x.speed <= 0.001),
      boostSpeed: b.speed,
    };
  }
  // Measure the scene's chase orientation against the ship it follows, including
  // the real ship's turn, braking and slow-frame catch-up.
  {
    const { Euler, Quaternion } = await import('three');
    const { existsSync } = await import('node:fs');
    const rate = flight.camFollowK?.(1, false) ?? 4.5;
    const dt = shipDt(FPS);
    const angles = new Euler(0, 0, 0, 'YXZ');
    const target = new Quaternion();
    const heading = (x) => target.setFromEuler(angles.set(x.pitch, x.heading, -x.bank));
    const initial = cruiseShip();
    const camera = heading(initial).clone();
    // This script also runs when copied onto an earlier checkout for a comparison.
    const follow = existsSync('src/components/universe/chaseFollow.js')
      ? (await load('/src/components/universe/chaseFollow.js')).createChaseFollow(camera)
      : (ship, k, seconds) => camera.slerp(ship, 1 - Math.exp(-k * seconds));
    const track = (x) => follow(heading(x), rate, dt);
    const s = fly(FPS, initial, { throttle: 1, turn: 1 }, 1.5, (t, x) => track(x));
    const steady = camera.angleTo(target);
    let back = null;
    fly(FPS, s, { throttle: 1 }, 3, (t, x) => {
      track(x);
      if (back === null && camera.angleTo(target) < Math.PI / 180) back = t;
    });
    out.camera = { follow: rate, steadyLagDeg: deg(steady), inLineS: back };
  }
  // the wall clock: three seconds flat out, at this rate against sixty
  {
    const b = fly(60, spawn(null), { throttle: 1, boost: true }, 8);
    const gone = (fps) => {
      let d = 0;
      fly(fps, b, { throttle: 1, boost: true }, 3, (t, x) => void (d += x.speed * shipDt(fps)));
      return d;
    };
    out.wall = { at60: gone(60), atThis: gone(FPS), share: gone(FPS) / gone(60) };
  }
  // bumping into a world (r 3) at cruise, the throttle held, met `deg` into
  // its face: how many bumps are told, how long it's up against it, the
  // speed it flies on at, and whether it crashed
  {
    const world = { id: 'w', at: [0, 0, 0], r: 3, reach: 4 };
    out.bump = {};
    for (const [deg, v] of [[20, SHIP.cruise], [45, SHIP.cruise], [70, 1.5]]) {
      const th = (deg * Math.PI) / 180;
      let s = { ...spawn(null), x: (3 + SHIP.radius) * Math.cos(th), y: 0, z: 8, heading: 0, pitch: 0, bank: 0, speed: v };
      let bumps = 0;
      let crash = false;
      let against = 0;
      const dt = shipDt(FPS);
      for (let t = 0; t < 5; t += 1 / FPS) {
        const r = step(s, { throttle: v / SHIP.cruise }, dt, [world]);
        for (const e of r.events) (e.type === 'bump' && bumps++, e.type === 'crash' && (crash = true));
        s = r.ship;
        if (Math.hypot(s.x, s.y, s.z) < 3 + SHIP.radius + 1e-3) against += 1 / FPS;
      }
      out.bump[`${deg}deg`] = { bumps, againstS: +against.toFixed(2), endSpeed: +s.speed.toFixed(2), crash };
    }
  }
  // the same against a rock (the home belt's: the scene's rockMeet, a rock
  // put against and glanced off, handling.js's glanceShip; before it, a rock
  // under 2 a second was flown through and one at the boost or under was
  // smashed and flown through, rockHits.js) and a big ship's hull (a 20-unit
  // box, lib/combat/keepOut.js, with the universe's meet where there is one)
  {
    const { glanceShip, GLANCE } = handling;
    const { createKeepOut } = await load('/src/lib/combat/keepOut.js');
    const { hullFromTriangles } = await load('/src/lib/combat/hulls.js');
    const { shipVelocity } = await load('/src/components/universe/hunterRules.js');
    const p = [];
    for (let i = 0; i < 8; i++) p.push(i & 1 ? 0.5 : -0.5, i & 2 ? 0.5 : -0.5, i & 4 ? 0.5 : -0.5);
    const quads = [[0, 2, 6, 4], [1, 3, 7, 5], [0, 1, 5, 4], [2, 3, 7, 6], [0, 1, 3, 2], [4, 5, 7, 6]];
    const box = hullFromTriangles(Float32Array.from(p), Uint32Array.from(quads.flatMap(([a, b, c, d]) => [a, b, c, a, c, d])));
    const I = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
    const hull = { id: 'hull', hull: box, pose: { at0: [0, 0, 0], at1: [0, 0, 0], basis: I, scale: 20 }, reach: 18 };
    const keep = createKeepOut({ radius: SHIP.radius, crash: SHIP.crash, mass: SHIP.mass, velocity: shipVelocity, ...(glanceShip ? { meet: glanceShip, quiet: GLANCE.quiet } : {}) });
    const rock = { at: [0, 0, 0], r: 3 };
    const run = (kind, deg, v) => {
      const th = (deg * Math.PI) / 180;
      // (down −z at the face: the box's at z = 10, the rock's skin at 3 + the ship)
      let s = kind === 'hull' ? { ...spawn(null), x: -10 / Math.tan(th) + 0, y: 0, z: 16, heading: 0, pitch: 0, bank: 0, speed: v } : { ...spawn(null), x: (3 + SHIP.radius) * Math.cos(th), y: 0, z: 8, heading: 0, pitch: 0, bank: 0, speed: v };
      if (kind === 'hull') s = { ...s, x: -3 / Math.tan(th), z: 13, heading: -(Math.PI / 2 - th) };
      let bumps = 0;
      let crash = false;
      let against = 0;
      let smashed = false;
      const dt = shipDt(FPS);
      for (let t = 0; t < 5; t += 1 / FPS) {
        const before = s;
        const r = step(s, { throttle: v / SHIP.cruise }, dt, []);
        let after = r.ship;
        const events = [...r.events];
        if (kind === 'hull') after = keep(before, after, [hull], events, dt);
        else if (glanceShip) {
          const d = [after.x - rock.at[0], after.y - rock.at[1], after.z - rock.at[2]];
          const l = Math.hypot(...d);
          if (l < rock.r + SHIP.radius) {
            const nn = d.map((x) => x / l);
            const m = glanceShip({ ...after, x: nn[0] * (rock.r + SHIP.radius), y: nn[1] * (rock.r + SHIP.radius), z: nn[2] * (rock.r + SHIP.radius) }, nn, { pressed: before.touch === 'rock', dt });
            if (before.touch !== 'rock' && m.into > GLANCE.quiet) events.push({ type: 'bump' });
            after = { ...m.ship, touch: 'rock' };
          }
        } else if (Math.hypot(after.x, after.y, after.z) < rock.r + SHIP.radius && !smashed) {
          // (before: smashed and flown through, a bump if over 2 a second)
          if (Math.abs(after.speed) >= 2) events.push({ type: 'bump' });
          smashed = true;
        }
        for (const e of events) (e.type === 'bump' && bumps++, e.type === 'crash' && (crash = true));
        if (after.touch) against += 1 / FPS;
        s = after;
      }
      return { bumps, againstS: +against.toFixed(2), endSpeed: +s.speed.toFixed(2), crash, ...(kind === 'rock' && !glanceShip ? { flownThrough: true } : {}) };
    };
    out.bumpRock = { '20deg': run('rock', 20, SHIP.cruise), '45deg': run('rock', 45, SHIP.cruise), '70deg': run('rock', 70, 1.5) };
    out.bumpHull = { '20deg': run('hull', 20, SHIP.cruise), '45deg': run('hull', 45, SHIP.cruise), '70deg': run('hull', 70, 1.5) };
  }
  // across the home belt at cruise, straight out through it, the throttle
  // held, 300 lines: how many glances a crossing (the scene's rule: a rock
  // the ship's size or smaller breaks, rockHits.js's ROCK_HIT.breaks; a
  // bigger one is glanced off), how many broke, and the speed it comes out at
  if (handling.glanceShip) {
    const { glanceShip, GLANCE } = handling;
    const { beltRocks } = await load('/src/components/universe/belt.js');
    const { HOME_BAND } = await load('/src/components/universe/layout.js');
    const { ROCK_HIT, rockGrid, sweep } = await load('/src/components/universe/rockHits.js');
    const rocks = beltRocks();
    const grid = rockGrid(rocks);
    const breaks = ROCK_HIT.breaks ?? 0;
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const rows = [];
    const dt = shipDt(FPS);
    for (let n = 0; n < 300; n++) {
      const a = rnd() * Math.PI * 2;
      const y = (rnd() - 0.5) * HOME_BAND.height * 0.8;
      const r0 = HOME_BAND.inner - 6;
      let s = { ...spawn(null, { x: Math.cos(a) * r0, y, z: Math.sin(a) * r0, heading: ship.headingTo(Math.cos(a), Math.sin(a)) }), speed: SHIP.cruise, y };
      let glances = 0;
      let touch = null;
      const broke = new Set();
      let t = 0;
      for (; t < 60 && Math.hypot(s.x, s.z) < HOME_BAND.outer + 6; t += 1 / FPS) {
        const from = s;
        s = step(s, { throttle: 1 }, dt, []).ship;
        const h = sweep(grid, from, s, SHIP.radius, broke);
        if (!h) {
          touch = null;
          continue;
        }
        const o = rocks[h.i];
        if (o.r < breaks) {
          broke.add(h.i);
          continue;
        }
        const d = Math.hypot(s.x - o.x, s.y - o.y, s.z - o.z) || 1;
        const nn = [(s.x - o.x) / d, (s.y - o.y) / d, (s.z - o.z) / d];
        const reach = o.r + SHIP.radius;
        const m = glanceShip({ ...s, x: o.x + nn[0] * reach, y: o.y + nn[1] * reach, z: o.z + nn[2] * reach }, nn, { pressed: touch === h.i, dt });
        if (touch !== h.i && m.into > GLANCE.quiet) glances++;
        s = m.ship;
        touch = h.i;
      }
      rows.push({ glances, broke: broke.size, crossed: Math.hypot(s.x, s.z) >= HOME_BAND.outer + 6, speed: s.speed, t });
    }
    const sorted = (k) => rows.map((r) => r[k]).sort((a, b) => a - b);
    const at = (k, p) => sorted(k)[Math.min(rows.length - 1, Math.floor(p * rows.length))];
    out.belt = { crossings: rows.length, crossed: rows.filter((r) => r.crossed).length, glancesMedian: at('glances', 0.5), glancesP90: at('glances', 0.9), glancesMost: at('glances', 1), glancesMean: +(rows.reduce((a, r) => a + r.glances, 0) / rows.length).toFixed(2), brokeMean: +(rows.reduce((a, r) => a + r.broke, 0) / rows.length).toFixed(2), speedOutMedian: +at('speed', 0.5).toFixed(2), speedOutLeast: +at('speed', 0).toFixed(2) };
  }
  // strafe (A and D set to Strafe): from still and from cruise, how soon the
  // sideways speed is at 90% of what it reaches, what it reaches at cruise
  // and at the boost, and how soon it's still once let go
  if (handling.strafeStep) {
    const dt = shipDt(FPS);
    const run = (s0, extra) => {
      let s = s0;
      let reach = null;
      let t = 0;
      const top = [];
      for (; t < 3; t += 1 / FPS) {
        s = step(s, { strafe: 1, ...extra }, dt, []).ship;
        top.push(s.side);
      }
      const most = Math.max(...top);
      t = 0;
      for (const v of top) {
        if (v >= 0.9 * most) break;
        t += 1 / FPS;
      }
      reach = t;
      let still = null;
      for (t = 0; t < 3; t += 1 / FPS) {
        s = step(s, { ...extra }, dt, []).ship;
        if (still === null && Math.abs(s.side) < 0.01) still = t;
      }
      return { most: +most.toFixed(3), to90S: +reach.toFixed(3), stillS: still === null ? null : +still.toFixed(3) };
    };
    out.strafe = { fromStill: run({ ...spawn(null), speed: 0 }, {}), atCruise: run(cruiseShip(), { throttle: 1 }), atBoost: run(fly(60, spawn(null), { throttle: 1, boost: true }, 8), { throttle: 1, boost: true }) };
  }
  // the throttle set (Set it): every number flown on what setThrottle gives the step
  if (controls.setThrottle) {
    const dt = shipDt(FPS);
    const { setThrottle, throttleMem } = controls;
    const cruise = SHIP.cruise;
    const tapUp = throttleMem();
    let s = { ...spawn(null), speed: 0 };
    let to90 = null;
    for (let t = 0; t < 4; t += 1 / FPS) {
      s = step(s, { throttle: setThrottle(tapUp, t < 0.1 ? 1 : 0, null, false, dt) }, dt, []).ship;
      if (to90 === null && s.speed >= 0.9 * 0.25 * cruise) to90 = t + 1 / FPS;
    }
    const tapSpeed = +s.speed.toFixed(3);
    const down = Object.assign(throttleMem(), { set: 1 });
    s = cruiseShip();
    let stop = null;
    let far = 0;
    for (let t = 0; t < 10 && stop === null; t += 1 / FPS) {
      const b = s;
      s = step(s, { throttle: Math.max(0, setThrottle(down, -1, null, false, dt)) }, dt, []).ship;
      far += Math.hypot(s.x - b.x, s.y - b.y, s.z - b.z);
      if (s.speed < 1e-3) stop = t + 1 / FPS;
    }
    const half = Object.assign(throttleMem(), { set: 0.5 });
    s = fly(FPS, spawn(null), () => ({ throttle: setThrottle(half, 0, null, false, dt) }), 10);
    let off = 0;
    fly(FPS, s, () => ({ throttle: setThrottle(half, 0, null, false, dt) }), 30, (t, x) => void (off = Math.max(off, Math.abs(x.speed / (0.5 * cruise) - 1))));
    // (the approach's lift: a space where every spot is at a world, all of it)
    const near = (share) => {
      const m = Object.assign(throttleMem(), { set: share });
      let x = { ...spawn(null), speed: 0 };
      for (let t = 0; t < 20; t += 1 / FPS) x = step(x, { throttle: setThrottle(m, 0, null, false, dt) }, dt, [], { ...ship.SPACE, approachAt: () => 1 }).ship;
      return +x.speed.toFixed(3);
    };
    out.set = { tapTo90S: +(to90 ?? NaN).toFixed(3), tapSpeed, stopS: stop === null ? null : +stop.toFixed(3), stopFar: +far.toFixed(3), heldOffShare: +off.toFixed(4), approachQuarter: near(0.25), approachFull: near(1) };
  }
  if (JSON_OUT) console.log(JSON.stringify(out, null, 2));
  else for (const [k, v] of Object.entries(out)) console.log(k.padEnd(10), typeof v === 'object' ? Object.entries(v).map(([a, b]) => `${a} ${typeof b === 'number' ? +b.toFixed(3) : b}`).join('  ') : v);
} finally {
  await vite.close();
}
