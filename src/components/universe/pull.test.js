import { describe, expect, it } from 'vitest';
import { BEAM, DRAW, PULLS, RIFT, WELL, drawTarget, freshPull, pullStep, squashOf, wellRadius, wellTurn } from './pull';
import { GATE_OUT } from './nav';
import { POSITIONS } from './layout';
import { exitSpot, portalById, portalHit } from './portals';
import { noseOf } from './ship';

const dist = (s, at) => Math.hypot(s.x - at[0], s.y - at[1], s.z - at[2]);
// a ship `d` out from `at` along +x, level, coming on toward it (heading −π/2 is +x's way back: forward(h) = [−sin h, −cos h])
const toward = (at, d, speed = 300) => ({ x: at[0] + d, y: at[1], z: at[2], heading: -Math.PI / 2 + Math.PI, pitch: 0, speed, bank: 0 });
const away = (at, d) => ({ ...toward(at, d), heading: -Math.PI / 2 });
// how far the nose is off the way to `at`, in radians (level: the Rift's own height is the haul's to close)
const offNose = (s, at, level = false) => {
  const n = noseOf(s);
  const w = [at[0] - s.x, level ? 0 : at[1] - s.y, at[2] - s.z];
  const nl = level ? Math.hypot(n[0], n[2]) : 1;
  const c = ((level ? n[0] * w[0] + n[2] * w[2] : n[0] * w[0] + n[1] * w[1] + n[2] * w[2]) / nl) / Math.hypot(...w);
  return Math.acos(Math.max(-1, Math.min(1, c)));
};

// the state of a ship flying where it is (seen there a frame ago): one put down inside a reach is spared
const flying = (s) => ({ ...freshPull(), seen: { at: [s.x, s.y, s.z], now: -1 / 60 } });

function run(ship, { seconds = 30, boost = () => false, dt = 1 / 60 } = {}) {
  let st = flying(ship);
  let s = ship;
  const seen = [];
  for (let t = 0; t < seconds; t += dt) {
    const r = pullStep(st, s, { boost: boost(t, st), dt, now: t });
    st = r.st;
    s = r.ship;
    for (const e of r.events) seen.push({ ...e, t });
    if (st.phase === 'through') break;
  }
  return { st, s, seen };
}

describe('the portals’ pulls', () => {
  it('sits at the Star Wars gate and the portal into the Curve', () => {
    expect(PULLS.map((p) => p.id)).toEqual(['starwars', 'rmportal']);
    expect(PULLS[0].at).toEqual(POSITIONS.starwars);
    expect(PULLS[1].at).toEqual(portalById('rmportal').at);
    expect(BEAM.lock).toBeLessThan(BEAM.reach);
  });

  it('never catches a ship that isn’t closing in: parked beside, or going away', () => {
    for (const p of PULLS) {
      expect(run({ ...toward(p.at, p.reach * 0.6), speed: 0 }, { seconds: 3 }).seen).toEqual([]);
      expect(run(away(p.at, p.reach * 0.6), { seconds: 3 }).seen).toEqual([]);
      expect(run(toward(p.at, p.reach * 1.5, 0), { seconds: 3 }).seen).toEqual([]); // (out of its reach)
    }
  });

  it('leaves passing traffic alone even when it is getting closer', () => {
    for (const p of PULLS) {
      // This heading closes on the gate at first but passes well to its side.
      const ship = toward(p.at, p.reach * 0.6);
      ship.z += p.reach * 0.4;
      expect(pullStep(freshPull(), ship).events).toEqual([]);
    }
  });

  it.each(PULLS)('releases $id when a ship is moved beyond its reach between frames', (p) => {
    const caught = pullStep(flying(toward(p.at, p.reach / 2)), toward(p.at, p.reach / 2));
    expect(caught.st.id).toBe(p.id);
    const elsewhere = toward(p.at, p.reach * 10);
    const resumed = pullStep(caught.st, elsewhere);
    expect(resumed.st.phase).toBe('free');
    expect(resumed.ship).toBe(elsewhere);
    expect(resumed.events).toEqual([]);
  });

  it('waits for the ship to reach the Rift in height as well as on the map', () => {
    const p = PULLS.find((gate) => gate.id === 'rmportal');
    const ship = { ...toward(p.at, 0), y: p.at[1] + RIFT.reach / 2, pitch: -Math.PI / 2 };
    const { s, seen } = run(ship);
    expect(seen.map((e) => e.type)).toEqual(['caught', 'through']);
    expect(dist(s, p.at)).toBeLessThanOrEqual(p.gate * RIFT.through + 1e-6);
  });

  it('hauls a ship caught by the Maelstrom’s beam in, locks on, and takes it through the gate', () => {
    const gate = POSITIONS.starwars;
    const { st, s, seen } = run(toward(gate, BEAM.reach - 200), { seconds: 60 });
    expect(seen.map((e) => e.type)).toEqual(['caught', 'locked', 'through']);
    expect(st.phase).toBe('through');
    // (through at the gate's middle, not at its edge: the ship's seen to fly into the eye)
    expect(dist(s, gate)).toBeLessThan(1e-6);
    // (and not in a blink: a few seconds of being dragged)
    expect(seen.at(-1).t).toBeGreaterThan(3);
    expect(seen.at(-1).t).toBeLessThan(40);
  });

  it('slows to a glide once locked, the whole gate in view, then dives into the eye, never lurching', () => {
    const p = PULLS.find((q) => q.id === 'starwars');
    let s = toward(p.at, BEAM.reach - 200);
    let st = flying(s);
    const dt = 1 / 60;
    // (how far in it is: in the beam, its way to the gate; once gravity has it, its way along the well's axis, the swirl round it aside)
    const along = (q, at) => (q.well ? q.well.a : dist(at, p.at));
    let lockedAt = null;
    let parkedAt = null;
    let throughAt = null;
    let was = null;
    let lurch = 0;
    for (let t = 0; t < 60 && st.phase !== 'through'; t += dt) {
      const d0 = along(st, s);
      const r = pullStep(st, s, { dt, now: t });
      const v = (d0 - along(r.st, r.ship)) / dt;
      if (was !== null && r.st.phase === 'locked' && st.phase === 'locked') lurch = Math.max(lurch, Math.abs(v - was) / dt);
      was = v;
      st = r.st;
      s = r.ship;
      if (r.events.some((e) => e.type === 'locked')) lockedAt = t;
      if (parkedAt === null && st.phase === 'locked' && st.well.a < p.park) parkedAt = t;
      if (r.events.some((e) => e.type === 'through')) throughAt = t;
    }
    // (a glide of a second or so into the park, and more than a second from there into the eye)
    expect(parkedAt - lockedAt).toBeGreaterThan(0.7);
    expect(throughAt - parkedAt).toBeGreaterThan(1.2);
    expect(throughAt - lockedAt).toBeLessThan(5);
    // (its speed changes smoothly: no more than the dive's own pull, a second, a second)
    expect(lurch).toBeLessThan(BEAM.dive / BEAM.settle);
  });

  it('lets a ship boost free before the lock, and then leaves it be a while', () => {
    const gate = POSITIONS.starwars;
    const { st, s, seen } = run(toward(gate, BEAM.reach - 100), { seconds: 4, boost: () => true });
    expect(seen.map((e) => e.type)).toEqual(['caught', 'broke']);
    expect(st.phase).toBe('free');
    expect(st.restUntil).toBeGreaterThan(seen[1].t + BEAM.rest - 0.1);
    // (still closing in, flying on a frame later, the beam doesn't catch it again while it rests)
    expect(st.spared).toEqual([]);
    const next = st.seen.now + 1 / 60;
    expect(next).toBeLessThan(st.restUntil);
    const again = pullStep(st, s, { dt: 1 / 60, now: next });
    expect(again.st.spared).toEqual([]); // (resting, not spared)
    expect(again.events).toEqual([]);
  });

  it('brings a locked ship’s nose round, never in a snap, onto the eye as it nears, so it goes into the mouth nose first', () => {
    const p = PULLS.find((q) => q.id === 'starwars');
    const dt = 1 / 60;
    // caught flying in, then turned tail first to the gate, fighting it, as the lock comes
    let r = pullStep(flying(toward(p.at, BEAM.lock + 30)), toward(p.at, BEAM.lock + 30), { dt, now: 0 });
    expect(r.st.phase).toBe('caught');
    let st = r.st;
    let s = { ...r.ship, heading: r.ship.heading + Math.PI };
    expect(offNose(s, p.at)).toBeGreaterThan(3);
    const turned = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    let most = 0;
    let lockedAt = null;
    let round = null; // (how far its nose is off its way, a little after a half turn's time)
    let last = null; // (and off the eye, the step before it goes through)
    for (let t = dt; t < 30 && st.phase !== 'through'; t += dt) {
      r = pullStep(st, s, { dt, now: t });
      if (r.st.phase === 'locked' || r.st.phase === 'through') most = Math.max(most, turned(r.ship.heading, s.heading), turned(r.ship.pitch, s.pitch));
      if (lockedAt === null && r.events.some((e) => e.type === 'locked')) lockedAt = t;
      if (r.st.phase === 'locked') {
        const way = [r.ship.x - s.x, r.ship.y - s.y, r.ship.z - s.z];
        if (round === null && t - lockedAt >= Math.PI / BEAM.turn + 0.5) round = offNose(r.ship, [r.ship.x + way[0], r.ship.y + way[1], r.ship.z + way[2]]);
        last = offNose(r.ship, p.at);
      }
      st = r.st;
      s = r.ship;
    }
    expect(st.phase).toBe('through');
    expect(most).toBeLessThanOrEqual(BEAM.turn * dt + 1e-9); // (turned, not snapped)
    expect(round).toBeLessThan(Math.PI / 3); // (round off its tail by a little after a half turn's time: on its way, give or take the swirl)
    expect(last).toBeLessThan(0.05); // (nose first into the mouth)
  });

  it('won’t let go once it’s locked', () => {
    const gate = POSITIONS.starwars;
    const { seen } = run(toward(gate, BEAM.lock - 50), { seconds: 60, boost: () => true });
    expect(seen.map((e) => e.type)).toEqual(['caught', 'locked', 'through']);
  });

  it('spins a ship the Rift grabs round and in, squashed and stretched, and through', () => {
    const p = portalById('rmportal');
    let maxSquash = 1;
    let s = toward(p.at, RIFT.reach - 100);
    let st = flying(s);
    const types = [];
    let turned = 0;
    let last = Math.atan2(s.z - p.at[2], s.x - p.at[0]);
    for (let t = 0; t < 30 && st.phase !== 'through'; t += 1 / 60) {
      const r = pullStep(st, s, { dt: 1 / 60, now: t });
      st = r.st;
      s = r.ship;
      types.push(...r.events.map((e) => e.type));
      maxSquash = Math.max(maxSquash, squashOf(st)[1]);
      const a = Math.atan2(s.z - p.at[2], s.x - p.at[0]);
      turned += Math.abs(Math.atan2(Math.sin(a - last), Math.cos(a - last)));
      last = a;
    }
    expect(types).toEqual(['caught', 'through']);
    expect(turned).toBeGreaterThan(2.5); // (round it a good way, not straight in)
    expect(maxSquash).toBeGreaterThan(1.5);
    expect(dist(s, p.at)).toBeLessThanOrEqual(p.r * RIFT.through + 1e-6); // (through at its middle)
  });

  it('takes a ship the Rift grabs in nose first, the way round it and onto its middle', () => {
    const p = portalById('rmportal');
    const dt = 1 / 60;
    let s = toward(p.at, RIFT.reach - 100);
    let st = flying(s);
    let worst = 0;
    for (let t = 0; t < 30 && st.phase !== 'through'; t += dt) {
      const r = pullStep(st, s, { dt, now: t });
      st = r.st;
      s = r.ship;
      if (dist(s, p.at) > p.r) worst = Math.max(worst, offNose(s, p.at, true));
    }
    expect(st.phase).toBe('through');
    expect(worst).toBeLessThan(0.6); // (never side on: a third of a right angle off its middle at the most, close round its face)
  });

  it('draws a ship the Rift grabs in for a few seconds, the last second or so round its face', () => {
    const p = PULLS.find((q) => q.id === 'rmportal');
    let s = toward(p.at, RIFT.reach - 100);
    let st = flying(s);
    const dt = 1 / 60;
    let parkedAt = null;
    let t = 0;
    for (; t < 30 && st.phase !== 'through'; t += dt) {
      const r = pullStep(st, s, { dt, now: t });
      st = r.st;
      s = r.ship;
      if (parkedAt === null && dist(s, p.at) < p.park) parkedAt = t;
    }
    expect(t).toBeGreaterThan(2.5);
    expect(t).toBeLessThan(7);
    expect(t - parkedAt).toBeGreaterThan(0.7);
  });

  it('keeps the ship’s scale as it is outside the Rift’s grab', () => {
    expect(squashOf(freshPull())).toEqual([1, 1]);
    expect(squashOf({ ...freshPull(), phase: 'caught', id: 'starwars', k: 1, t: 2 })).toEqual([1, 1]);
    const [across, along] = squashOf({ phase: 'grabbed', id: 'rmportal', k: 1, t: 0 });
    expect(across * across * along).toBeCloseTo(1, 6); // (its volume kept)
  });

  it('eases bank from the ship’s entry bank in the gate’s well and eases orientation in the Rift’s grab', () => {
    const gate = PULLS.find((q) => q.id === 'starwars');
    const dt = 1 / 60;
    let s = { ...toward(gate.at, BEAM.lock + 30), bank: 0.5 };
    let st = flying(s);
    for (let t = 0; t < 2 && st.phase !== 'locked'; t += dt) {
      const r = pullStep(st, s, { dt, now: t });
      st = r.st;
      s = r.ship;
    }
    expect(st.phase).toBe('locked');
    expect(s.bank).toBeGreaterThan(0.4);
    expect(s.bank).toBeLessThan(0.5);

    const rift = PULLS.find((q) => q.id === 'rmportal');
    const entry = { ...toward(rift.at, 400), pitch: -0.15, bank: 0.4 };
    const r = pullStep(flying(entry), entry, { dt, now: 0 });
    expect(r.st.phase).toBe('grabbed');
    expect(r.ship.pitch).toBeLessThan(-0.1);
    expect(r.ship.pitch).toBeGreaterThan(-0.15);
    expect(r.ship.bank).toBeGreaterThan(0.2);
    expect(r.ship.bank).toBeLessThan(0.4);
  });
});

describe('the gate’s gravity, once its beam has hauled the ship in', () => {
  const p = PULLS.find((q) => q.id === 'starwars');
  const dt = 1 / 60;
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  // a ship flown into the beam, hauled in and through: each step's state and ship, from the step before the lock
  function fall() {
    let s = toward(p.at, BEAM.reach - 200);
    let st = flying(s);
    const steps = [];
    for (let t = 0; t < 60 && st.phase !== 'through'; t += dt) {
      const r = pullStep(st, s, { dt, now: t });
      const step = { was: s, st: r.st, s: r.ship, events: r.events };
      if (r.st.phase === 'caught') steps[0] = step; // (only the last step in the beam kept)
      else if (r.st.phase !== 'free') steps.push(step);
      st = r.st;
      s = r.ship;
    }
    return steps;
  }
  const steps = fall();
  const locked = steps.filter((q) => q.st.phase === 'locked');
  const { o, e1, e2, a0 } = locked[0].st.well;
  // where the ship is in the well: along its axis, and round it
  const inWell = (s) => {
    const q = [s.x - p.at[0], s.y - p.at[1], s.z - p.at[2]];
    const a = dot(q, o);
    const off = [q[0] - o[0] * a, q[1] - o[1] * a, q[2] - o[2] * a];
    return { a, r: Math.hypot(...off), phi: Math.atan2(dot(off, e2), dot(off, e1)) };
  };

  it('opens wide of its axis half way in, and on it at the lock and the eye', () => {
    for (const gate of [1, p.gate]) {
      expect(wellRadius(0, gate)).toBe(0);
      expect(wellRadius(1, gate)).toBe(0);
      expect(wellRadius(0.5, gate)).toBeCloseTo(WELL.wide * gate, 9);
      for (let x = -0.2; x <= 1.2; x += 0.01) {
        expect(wellRadius(x, gate)).toBeGreaterThanOrEqual(0);
        expect(wellRadius(x, gate)).toBeLessThanOrEqual(WELL.wide * gate + 1e-9);
      }
    }
    // (and the ship's where it says: as far off the axis as the well has it)
    for (const q of locked) expect(inWell(q.s).r).toBeCloseTo(q.st.well.rho, 6);
    expect(locked[0].st.well.rho).toBeLessThan(0.01 * p.gate);
    expect(locked.at(-1).st.well.rho).toBeLessThan(0.05 * p.gate);
    const widest = locked.reduce((m, q) => (q.st.well.rho > m.st.well.rho ? q : m));
    expect(widest.st.well.rho / (WELL.wide * p.gate)).toBeGreaterThan(0.99);
    expect(1 - widest.st.well.a / a0).toBeCloseTo(0.5, 1);
  });

  it('swirls it round one way, near two turns, as it falls', () => {
    let turns = 0;
    let was = null;
    for (const q of locked) {
      const w = inWell(q.s);
      if (w.r < 1e-6 * p.gate) continue;
      if (was !== null) {
        const d = wrap(w.phi - was);
        expect(d).toBeGreaterThanOrEqual(-1e-9); // (one way only)
        turns += d / (2 * Math.PI);
      }
      was = w.phi;
    }
    expect(turns).toBeGreaterThan(1.5);
    expect(turns).toBeLessThan(2.5);
    // (and the well's own count agrees)
    expect(locked.at(-1).st.well.phi / (2 * Math.PI)).toBeCloseTo(turns, 1);
  });

  it('never lets it climb back out along the axis', () => {
    let a = a0;
    for (const q of locked) {
      expect(q.st.well.a).toBeLessThanOrEqual(a);
      expect(inWell(q.s).a).toBeLessThanOrEqual(a0 + 1e-6);
      expect(inWell(q.s).a).toBeCloseTo(q.st.well.a, 6);
      a = q.st.well.a;
    }
  });

  it('takes over from the beam without a kink: the same way and the same speed', () => {
    const [before, at] = steps;
    expect(before.st.phase).toBe('caught');
    expect(at.events.map((e) => e.type)).toEqual(['locked']);
    const way = (q) => [q.s.x - q.was.x, q.s.y - q.was.y, q.s.z - q.was.z];
    const [u, v] = [way(before), way(at)];
    const turn = Math.acos(Math.min(1, dot(u, v) / Math.hypot(...u) / Math.hypot(...v)));
    expect(turn).toBeLessThan((3 * Math.PI) / 180);
    expect(Math.abs(Math.hypot(...v) / Math.hypot(...u) - 1)).toBeLessThan(0.05);
    // (and banks into the swirl gently, not at once)
    expect(Math.abs(at.s.bank)).toBeLessThan(0.1);
    expect(locked.at(-1).s.bank).toBeCloseTo(-WELL.bank, 9);
  });

  it('goes through at the eye, at the middle of the gate', () => {
    const last = steps.at(-1);
    expect(last.events.map((e) => e.type)).toEqual(['through']);
    expect(dist(last.s, p.at)).toBeLessThan(1e-6);
    // (a few seconds in the well: long enough to be swirled, not so long it drags)
    expect(locked.length * dt).toBeGreaterThan(2);
    expect(locked.length * dt).toBeLessThan(5);
  });

  it('turns it no faster than its most, from none as gravity takes it', () => {
    for (const rho of [0, 0.1, 1, 10, 163, 500, 1e5])
      for (const t of [-1, 0, 0.1, 0.3, WELL.ease, 2]) {
        expect(wellTurn(rho, t)).toBeGreaterThanOrEqual(0);
        expect(wellTurn(rho, t)).toBeLessThanOrEqual(WELL.turnIn);
      }
    expect(wellTurn(10, 0)).toBe(0);
    expect(wellTurn(0, WELL.ease)).toBe(WELL.turnIn);
    expect(wellTurn(WELL.wide * p.gate, 5)).toBeCloseTo(WELL.swirl / (WELL.wide * p.gate), 9);
  });
});

describe('only a ship that flies into a pull’s reach is caught', () => {
  const p = (id) => PULLS.find((q) => q.id === id);
  // steps along a line of ships (each a frame on from the last), the events seen
  const fly = (ships, { st = freshPull(), dt = 1 / 60, t0 = 0, trip } = {}) => {
    const seen = [];
    ships.forEach((s, i) => {
      const r = pullStep(st, s, { dt, now: t0 + i * dt, trip });
      st = r.st;
      seen.push(...r.events.map((e) => e.type));
    });
    return { st, seen };
  };
  // a ship flying straight at `at` from `from` units out, a frame at a time, at `speed`
  const inbound = (at, from, to, speed = 60) => {
    const out = [];
    for (let d = from; d >= to; d -= speed / 60) out.push(toward(at, d, speed));
    return out;
  };

  it('leaves a ship come out of the portal home be, however it turns back at it', () => {
    const rift = p('rmportal');
    const out = exitSpot('rmportal-back', 0);
    // (out by the C-137 planet: well inside the grab's reach)
    expect(dist(out, rift.at)).toBeLessThan(RIFT.reach / 10);
    let st = freshPull();
    let caught = 0;
    for (let i = 0; i < 360; i += 3) {
      const h = (i * Math.PI) / 180;
      const r = pullStep(st, { ...out, heading: h, pitch: 0, speed: 5 }, { dt: 1 / 60, now: i / 60 });
      st = r.st;
      caught += r.events.length;
    }
    expect(caught).toBe(0);
  });

  it('leaves a ship put down inside a reach be (a respawn, a take-off, out of a jump), till it has been out of it', () => {
    for (const id of ['rmportal', 'starwars']) {
      const q = p(id);
      // flown about far off, then put down a third of the way in, nose on it
      const { st } = fly([toward(q.at, q.reach * 3, 5), toward(q.at, q.reach * 3 - 0.1, 5)]);
      const put = fly(inbound(q.at, q.reach / 3, q.reach / 3 - 20), { st, t0: 1 });
      expect(put.seen).toEqual([]);
      // and after a pause (on foot, a menu): the same
      const paused = fly(inbound(q.at, q.reach / 3, q.reach / 3 - 20), { st: put.st, t0: 9 });
      expect(paused.seen).toEqual([]);
      // flown out past its reach and back in across its edge: caught
      const outbound = [];
      for (let d = q.reach / 3; d <= q.reach * 1.1; d += 2000 / 60) outbound.push({ ...away(q.at, d), speed: 2000 });
      const back = fly(outbound, { st: paused.st, t0: 20 });
      expect(back.seen).toEqual([]); // (going out, away from it)
      const again = fly(inbound(q.at, q.reach + 30, q.reach - 30, 600), { st: back.st, t0: 30 });
      expect(again.seen).toContain('caught');
    }
  });

  it('catches a pilot flying into the Rift from a nearby spawn, but leaves coasting and passing ships alone', () => {
    const rift = p('rmportal');
    const ship = toward(rift.at, rift.reach / 3, 3);
    const placed = pullStep(freshPull(), ship).st;
    expect(placed.spared).toContain(rift.id);
    const drive = (s, throttle, trip = null) => pullStep(placed, s, { now: 1 / 60, throttle, trip }).st.phase;
    expect(drive(ship, 0)).toBe('free');
    expect(drive(ship, -1)).toBe('free');
    expect(drive({ ...ship, speed: -3 }, 1)).toBe('free');
    expect(drive(ship, 1, 'rickmorty')).toBe('free');
    // Its course misses the mouth, though it is inside the usual approach lane.
    expect(drive({ ...ship, z: ship.z + rift.lane / 2 }, 1)).toBe('free');
    expect(drive(ship, 1)).toBe('grabbed');
  });

  it('still takes a ship flown in from out of its reach', () => {
    for (const id of ['rmportal', 'starwars']) {
      const q = p(id);
      expect(fly(inbound(q.at, q.reach + 50, q.reach - 50, 300)).seen).toContain('caught');
    }
  });

  it('lets a ship on a trip somewhere else go by, and takes one on a trip to it', () => {
    for (const id of ['rmportal', 'starwars']) {
      const q = p(id);
      const ships = inbound(q.at, q.reach + 50, q.reach - 50, 300);
      expect(fly(ships, { trip: 'rickmorty' }).seen).toEqual([]);
      expect(fly(ships, { trip: id }).seen).toContain('caught');
    }
  });

  it('takes a ship flown through the portal’s goo, not only its very middle', () => {
    const rift = portalById('rmportal');
    const off = (rift.show ?? rift.r) * 0.45; // (well inside the lip drawn round it)
    const a = { x: rift.at[0] + 20, y: rift.at[1] + off, z: rift.at[2] };
    const b = { x: rift.at[0] - 20, y: rift.at[1] + off, z: rift.at[2] };
    expect(portalHit(a, b)).toBe('rmportal');
    // and not one that comes out of it, where it comes out
    const out = exitSpot('rmportal-back', 0);
    expect(dist(out, rift.at)).toBeGreaterThan(rift.take * 2);
  });
});

describe('a ship come to a great portal is drawn in as it goes forward', () => {
  const dt = 1 / 60;
  // parked where a jump to it comes out (nav.js's parkFor), nose on it, going forward at `speed` (astern, below 0)
  const parked = (q, speed = 0) => toward(q.at, q.reach * GATE_OUT, speed);
  // `secs` seconds of steps on from `st` and `s` (`now` on from `t0`): the events, and how fast the
  // ship closed on `at` each step (the pull's moves alone: its own drive is the scene's) and in what phase
  function steps(at, st, s, { secs, t0 = 0, ...opts }) {
    const seen = [];
    const closing = [];
    let t = t0;
    for (; t < t0 + secs - 1e-9 && st.phase !== 'through'; t += dt) {
      const r = pullStep(st, s, { dt, now: t, ...opts });
      closing.push({ v: (dist(s, at) - dist(r.ship, at)) / dt, was: st.phase, phase: r.st.phase, t });
      seen.push(...r.events.map((e) => ({ ...e, t })));
      st = r.st;
      s = r.ship;
    }
    return { st, s, seen, closing, t };
  }

  it('wants the draw slow at its edge, quicker the nearer, and its pull’s own speed at its reach', () => {
    for (const q of PULLS) {
      expect(q.reach * GATE_OUT).toBeLessThan(q.reach * DRAW.out); // (where a jump parks is in it)
      expect(drawTarget(q.reach * DRAW.out, q)).toBeCloseTo(DRAW.least, 9);
      expect(drawTarget(q.reach * DRAW.out * 2, q)).toBeCloseTo(DRAW.least, 9);
      // (the pull's own haul there: the beam's least, the Rift's glide out past its park)
      expect(drawTarget(q.reach, q)).toBeCloseTo(q.kind === 'beam' ? BEAM.least : RIFT.glide, 9);
      let last = -Infinity;
      for (let d = q.reach * DRAW.out; d >= q.reach; d -= 5) {
        expect(drawTarget(d, q)).toBeGreaterThanOrEqual(last);
        last = drawTarget(d, q);
      }
    }
  });

  it.each(PULLS)('draws a ship come to $id in as it goes forward, on into its pull without a lurch, and through', (q) => {
    const came = { id: q.id };
    // The Rift starts drawing at rest after a deliberate arrival. The gate waits for a push.
    const speed = q.kind === 'rift' ? 0 : 3;
    if (q.kind === 'beam') expect(steps(q.at, freshPull(), parked(q), { secs: 3, came }).seen).toEqual([]);
    const on = steps(q.at, freshPull(), parked(q, speed), { secs: 60, came });
    expect(on.seen.map((e) => e.type)).toEqual(q.kind === 'beam' ? ['drawn', 'caught', 'locked', 'through'] : ['drawn', 'caught', 'through']);
    expect(on.seen.every((e) => e.id === q.id)).toBe(true);
    // (not in a blink, nor a crawl: a few seconds' drawing before the pull takes it)
    const drawing = on.seen[1].t - on.seen[0].t;
    expect(drawing).toBeGreaterThan(1.5);
    expect(drawing).toBeLessThan(8);
    // its speed in, from the push to a second into its pull: always in, and no lurch, nor a stop where the pull takes over
    const into = on.closing.filter((c) => c.t <= on.seen[1].t + 1);
    expect(into.some((c) => c.was === 'drawn' && c.phase !== 'drawn')).toBe(true);
    for (let i = 1; i < into.length; i++) {
      expect(into[i].v).toBeGreaterThanOrEqual(0);
      expect(Math.abs(into[i].v - into[i - 1].v), `${into[i].was} to ${into[i].phase}, ${into[i].t.toFixed(2)} s`).toBeLessThan(15);
    }
  });

  it.each(PULLS)('draws only a ship come to $id going forward toward it, and lets go of one that turns away', (q) => {
    const came = { id: q.id };
    const quiet = (s, opts) => expect(steps(q.at, freshPull(), s, { secs: 3, ...opts }).seen).toEqual([]);
    quiet(parked(q, 3), {}); // (parked there by hand: no trip's end)
    quiet(parked(q, 3), { came: { id: 'rickmorty' } }); // (come to somewhere else)
    quiet({ ...parked(q, 3), heading: parked(q).heading + Math.PI }, { came }); // (going on away from it)
    quiet({ ...parked(q, 3), heading: parked(q).heading + Math.PI / 2 }, { came }); // (side on to it)
    quiet(parked(q, -3), { came }); // (backing off it)
    quiet(parked(q), { came, throttle: -1 }); // braking before the draw takes hold
    quiet(parked(q, 3), { came, trip: 'rickmorty' }); // (on a trip somewhere else)
    // drawn, then turned away: let go, and not drawn again for turning back to it
    const drawn = steps(q.at, freshPull(), parked(q, 3), { secs: 1, came });
    expect(drawn.st.phase).toBe('drawn');
    if (q.kind === 'rift') {
      const brake = steps(q.at, drawn.st, drawn.s, { secs: 0.5, t0: drawn.t, came, throttle: -1 });
      expect(brake.st.phase).toBe('free');
    }
    const away = steps(q.at, drawn.st, { ...drawn.s, heading: drawn.s.heading + Math.PI }, { secs: 0.5, t0: drawn.t, came });
    expect(away.st.phase).toBe('free');
    expect(steps(q.at, away.st, { ...away.s, heading: drawn.s.heading }, { secs: 3, t0: away.t, came }).seen).toEqual([]);
    // (a trip somewhere else let go of it too)
    expect(steps(q.at, drawn.st, drawn.s, { secs: 0.5, t0: drawn.t, came, trip: 'rickmorty' }).st.phase).toBe('free');
    // flown out past the draw and back in, the same trip's end: the pull's own rules, not the draw's
    const out = steps(q.at, freshPull(), parked(q), { secs: 0.5, came });
    const gone = steps(q.at, out.st, toward(q.at, q.reach * DRAW.out * 1.2, 3), { secs: 0.5, t0: out.t + 1, came });
    expect(steps(q.at, gone.st, parked(q, 3), { secs: 3, t0: gone.t + 1, came }).seen).toEqual([]);
  });

  it.each(PULLS)('draws a ship whose trip goes on through $id in by itself, and through', (q) => {
    const on = steps(q.at, freshPull(), parked(q), { secs: 60, came: { id: q.id }, onward: true });
    expect(on.seen[0].type).toBe('drawn');
    expect(on.seen.at(-1).type).toBe('through');
  });
});
