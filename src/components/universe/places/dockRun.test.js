import { describe, expect, it } from 'vitest';
import { SINK } from '../gunPull';
import { noseOf } from '../ship';
import { SHIP } from '../ship';
import { settleAt } from './bayEntry';
import { LAUNCH, LENS, RUN, SHOT, approachView, chaseOut, dockPath, dockShipAt, doorsShot, fieldOf, hitShot, hitView, hoistShot, inBay, inField, launchAt, launchClear, launchShot, sealShot, trackView, ventShot } from './dockRun';
import { mouthAt } from './homeBays';

// a mouth 2 units across facing +x, at (40, 3, -5)
const mouth = { at: [40, 3, -5], face: [1, 0, 0], r: 1 };
// a ship parked 20 out along its face, nose toward it (heading π/2 faces −x)
const ship = { x: 60, y: 3, z: -5, heading: Math.PI / 2, pitch: 0, bank: 0, speed: 0.5 };
const at = (s) => [s.x, s.y, s.z];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('the run into a mouth', () => {
  it('takes distance over its speed, inside its bounds', () => {
    expect(dockPath(ship, mouth).time).toBeCloseTo(20 / RUN.speed);
    expect(dockPath({ ...ship, x: 41 }, mouth).time).toBe(RUN.min);
    expect(dockPath({ ...ship, x: 400 }, mouth).time).toBe(RUN.max);
    expect(dockPath(ship, mouth).arrive).toBeCloseTo(20 / RUN.speed + RUN.settle);
  });

  it('starts where the ship is and comes in square on the mouth, through it into the bay', () => {
    const p = dockPath(ship, mouth);
    expect(dist(at(dockShipAt(p, 0)), at(ship))).toBeLessThan(1e-9);
    const end = dockShipAt(p, p.time);
    expect(dist(at(end), mouth.at)).toBeLessThan(1e-6);
    expect(noseOf(end)[0]).toBeCloseTo(-1, 3); // (nose in, against the face)
    const stopped = dockShipAt(p, p.arrive + 5);
    expect(dist(at(stopped), [40 - SINK, 3, -5])).toBeLessThan(1e-3);
  });

  it('comes round from a ship parked facing away', () => {
    const p = dockPath({ ...ship, heading: -Math.PI / 2 }, mouth);
    let far = 0;
    for (let t = 0; t <= p.time; t += 0.05) far = Math.max(far, dist(at(dockShipAt(p, t)), mouth.at));
    expect(far).toBeLessThan(40); // (it swings out, not off into space)
    expect(dist(at(dockShipAt(p, p.time)), mouth.at)).toBeLessThan(1e-6);
  });

  it('is in the field from RUN.field radii out, and never leaves it', () => {
    const p = dockPath(ship, mouth);
    expect(fieldOf(mouth)).toBe(RUN.field);
    expect(p.field).toBeGreaterThan(0);
    expect(p.field).toBeLessThan(p.time);
    expect(20 - (20 - dist(at(dockShipAt(p, p.field)), mouth.at))).toBeCloseTo(RUN.field, 1);
    expect(inField(p, p.field - 0.01)).toBe(false);
    for (let t = p.field; t < p.arrive; t += 0.1) expect(inField(p, t)).toBe(true);
    // a ship starting in the field is in it at once
    expect(dockPath({ ...ship, x: 41.5 }, mouth).field).toBe(0);
  });
});

describe('the launch out of it', () => {
  it('starts still where the run in stopped, and goes out along the face, nose out', () => {
    const s0 = launchAt(ship, mouth, 0);
    expect(dist(at(s0), [40 - SINK, 3, -5])).toBeLessThan(1e-9);
    expect(s0.speed).toBe(0);
    const s1 = launchAt(ship, mouth, 1);
    expect(s1.x).toBeGreaterThan(s0.x);
    expect(noseOf(s1)[0]).toBeCloseTo(1, 6);
    expect(s1.speed).toBeCloseTo(LAUNCH.accel);
    expect(launchAt(ship, mouth, 10).speed).toBe(LAUNCH.speed);
  });

  it('points up a mouth that faces up', () => {
    const up = { ...mouth, face: [0, 1, 0] };
    const s = launchAt(ship, up, 2);
    expect(s.pitch).toBeCloseTo(Math.PI / 2);
    expect(s.y).toBeGreaterThan(3);
    expect(s.heading).toBe(ship.heading);
  });

  it('is clear once past the field', () => {
    let t = 0;
    while (!launchClear(mouth, t)) t += 0.01;
    expect(dist(at(launchAt(ship, mouth, t)), mouth.at)).toBeCloseTo(RUN.field, 1);
    expect(t).toBeLessThan(4);
  });
});

describe('the way in and out, filmed', () => {
  const sub = (a, b) => a.map((v, i) => v - b[i]);
  const cos = (a, b) => (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / Math.hypot(...a) / Math.hypot(...b);
  // (a home bay's mouth, several units across, the ship under one)
  const bay = { at: [40, 3, -5], face: [1, 0, 0], r: 3 };
  const parked = { x: 70, y: 6, z: 4, heading: Math.PI / 2, pitch: 0, bank: 0, speed: 0.4 };

  it('keeps the ship and the bay before the camera all the way in, close behind the ship as it starts', () => {
    for (const from of [parked, { ...parked, heading: -Math.PI / 2 }, { ...parked, z: -14 }]) {
      const p = dockPath(from, bay);
      const v0 = approachView(p, bay, 0);
      expect(Math.hypot(...sub(v0.pos, at(from)))).toBeLessThan(SHOT.back + SHOT.up + SHOT.side + 0.1);
      for (let t = 0; t <= p.arrive + 1; t += 1 / 30) {
        const s = dockShipAt(p, t);
        const v = approachView(p, bay, t);
        const look = sub(v.look, v.pos);
        expect(cos(look, sub(at(s), v.pos))).toBeGreaterThan(Math.cos((25 * Math.PI) / 180));
        expect(cos(look, sub(bay.at, v.pos))).toBeGreaterThan(Math.cos((30 * Math.PI) / 180));
      }
    }
  });

  it('stops on the doorstep, never nearer the mouth, and moves without a jump', () => {
    const p = dockPath(parked, bay);
    let was = approachView(p, bay, 0).pos;
    let fastest = 0;
    for (let t = 1 / 60; t <= p.arrive + 1; t += 1 / 60) {
      const v = approachView(p, bay, t);
      expect(v.pos[0] - bay.at[0]).toBeGreaterThanOrEqual(SHOT.door); // (out along the face, x here)
      fastest = Math.max(fastest, Math.hypot(...sub(v.pos, was)) * 60);
      was = v.pos;
    }
    expect(fastest).toBeLessThan(RUN.speed * 4); // (no frame jumps: as fast as the ship at most, near enough)
    const end = approachView(p, bay, p.arrive + 1).pos;
    expect(end[0] - bay.at[0]).toBeLessThan(SHOT.door + SHOT.soft);
    expect(Math.hypot(...sub(end, approachView(p, bay, p.arrive + 0.5).pos))).toBeLessThan(1e-3); // (still once the ship is, near enough: it settles)
  });

  it('films the launch from the doorstep, looking at the ship as it comes out', () => {
    const stopped = dockShipAt(dockPath(parked, bay), 100);
    for (const t of [0, 0.5, 1, 2, 4]) {
      const s = launchAt(stopped, bay, t);
      const v = launchShot(s, bay);
      expect(v.pos[0] - bay.at[0]).toBeCloseTo(SHOT.out.door);
      expect(cos(sub(v.look, v.pos), sub(at(s), v.pos))).toBeGreaterThan(Math.cos((12 * Math.PI) / 180));
    }
  });
  it('draws back off the doorway as a home bay’s doors shut, and eases in onto the launch’s shot as they open', () => {
    const p = dockPath(parked, bay);
    const close = (a, b) => expect(dist(a, b)).toBeLessThan(1e-9);
    // (shut: it starts where the run in stopped, and ends SHOT.seal further out and up, still looking where it did)
    close(sealShot(p, bay, 0).pos, approachView(p, bay, p.arrive).pos);
    const shut = sealShot(p, bay, 1);
    close(shut.pos, sub(approachView(p, bay, p.arrive).pos, [-SHOT.seal.back, -SHOT.seal.up, 0]));
    close(shut.look, approachView(p, bay, p.arrive).look);
    expect(sealShot(p, bay, 2).pos).toEqual(shut.pos); // (held once it's through)
    // (opened: from SHOT.vent further out, onto the launch's own shot, which then goes on with the ship)
    const out = launchAt(parked, bay, 0);
    close(ventShot(out, bay, 1).pos, launchShot(out, bay).pos);
    close(ventShot(out, bay, 0).pos, sub(launchShot(out, bay).pos, [-SHOT.vent, 0, 0]));
    let last = ventShot(out, bay, 0).pos;
    for (let k = 0; k <= 1; k += 0.02) {
      const now = ventShot(out, bay, k).pos;
      expect(dist(now, last)).toBeLessThan(0.05); // (no jumps)
      last = now;
    }
  });
});

describe('inside a home bay, filmed in the ship’s own size', () => {
  const sub = (a, b) => a.map((v, i) => v - b[i]);
  const deg = (r) => (r * 180) / Math.PI;
  // a home bay (homeBays.js's, a station 18 across), facing +x: a deck under its mouth, a back wall
  const bay = mouthAt([0, 0, 0], 18, Math.PI / 2);
  const coming = (speed, z = 3) => ({ x: bay.at[0] + 12, y: bay.at[1], z: bay.at[2] + z, heading: Math.PI / 2, pitch: 0, bank: 0, speed });
  // where a point is in a view's picture: degrees right of its middle and above it
  const seen = (v, p) => {
    const f = sub(v.look, v.pos);
    const fl = Math.hypot(...f);
    const d = f.map((x) => x / fl);
    const r = [-d[2], 0, d[0]].map((x) => x / Math.hypot(d[0], d[2]));
    const u = [r[1] * d[2] - r[2] * d[1], r[2] * d[0] - r[0] * d[2], r[0] * d[1] - r[1] * d[0]];
    const to = sub(p, v.pos);
    const z = to[0] * d[0] + to[1] * d[1] + to[2] * d[2];
    return { x: deg(Math.atan2(to[0] * r[0] + to[2] * r[2], z)), y: deg(Math.atan2(to[0] * u[0] + to[1] * u[1] + to[2] * u[2], z)), far: Math.hypot(...to) };
  };
  const half = LENS.bay / 2;
  const wide = deg(Math.atan(Math.tan((half * Math.PI) / 180) * (16 / 9)));
  const speeds = [['slow', 2], ['fast', 6], ['hot', 12]];

  it('cuts to a camera on the deck as the ship crosses the mouth, past where it stops and short of the back wall', () => {
    for (const [kind, v] of speeds) {
      const p = dockPath(coming(v), bay);
      expect(p.entry).toBe(kind);
      // (a ship set down gently: the doorstep's shot to the mouth, then the deck's. A hard one has its own first
      // shot inside, below)
      if (kind === 'slow') {
        expect(approachView(p, bay, p.time - 0.01).cut).toBeUndefined();
        expect(approachView(p, bay, p.time).cut).toBe('deck');
      }
      const first = trackView(p, bay, p.time);
      // (a long lens on a ship still far off, never longer than LENS.long nor wider than the bay's)
      expect(first.fov).toBeGreaterThanOrEqual(LENS.long);
      expect(first.fov).toBeLessThan(LENS.bay);
      const end = dockShipAt(p, p.arrive);
      const cam = { x: first.pos[0], y: first.pos[1], z: first.pos[2] };
      expect(inBay(cam, bay)).toBeGreaterThan(inBay(end, bay)); // (deeper in than the ship ends: it comes at the lens)
      expect(inBay(cam, bay)).toBeLessThan(bay.room + bay.r * 0.45); // (this side of the back wall)
      expect(first.pos[1]).toBeGreaterThan(bay.at[1] - bay.deck - 0.08); // (over the deck)
      expect(first.pos[1] - end.y).toBeLessThan(SHIP.radius * 2); // (low: at the ship's own height, not over it)
      // (it stands still, and turns with the ship: the ship in the picture all the way to its stop, close at the end)
      for (let t = p.time; t <= p.arrive + 0.5; t += 1 / 30) {
        const view = trackView(p, bay, t);
        expect(view.pos).toEqual(first.pos);
        const s = dockShipAt(p, t);
        const at = seen(view, [s.x, s.y, s.z]);
        // (in the picture whatever the lens: within three quarters of its half height, and half its half width)
        const h = view.fov / 2;
        expect(Math.abs(at.y)).toBeLessThan(h * 0.75);
        expect(Math.abs(at.x)).toBeLessThan(deg(Math.atan(Math.tan((h * Math.PI) / 180) * (16 / 9))) * 0.5);
        // (and never a speck: its radius a seventh of the picture's half height at the least, the lens at its longest aside)
        if (view.fov > LENS.long + 0.01) expect(deg(Math.atan2(SHIP.radius, at.far))).toBeGreaterThan(h / 7);
        expect(view.fov).toBeLessThanOrEqual(LENS.bay);
      }
      expect(trackView(p, bay, p.time + p.settle.T).fov).toBe(LENS.bay); // (the bay's own lens by the time it has stopped)
      // (and closed a little on it while it lies there: the picture goes on moving when the ship has stopped)
      expect(trackView(p, bay, p.arrive).fov).toBeCloseTo(LENS.bay * (1 - SHOT.track.push), 9);
      const last = seen(trackView(p, bay, p.arrive), [end.x, end.y, end.z]);
      expect(last.far).toBeLessThan(SHIP.radius * 8); // (a few of its own lengths off: it fills a good part of the picture)
      expect(last.far).toBeGreaterThan(SHIP.radius * 2.5);
    }
  });

  it('takes its measure from the ship: a bigger one is filmed from further off', () => {
    const small = dockPath(coming(6), bay, { size: 0.1 });
    const big = dockPath(coming(6), bay, { size: 0.3 });
    const off = (p) => seen(trackView(p, bay, p.arrive), [dockShipAt(p, p.arrive).x, dockShipAt(p, p.arrive).y, dockShipAt(p, p.arrive).z]).far;
    expect(off(big)).toBeGreaterThan(off(small) * 2);
  });

  it('shows a hard landing hit the deck from a camera on it, then the slide, each shot once', () => {
    for (const [kind, v] of speeds.slice(1))
      for (const z of [3, -3]) {
        const p = dockPath(coming(v, z), bay);
        expect(p.entry).toBe(kind);
        const shots = [];
        let hit = 0;
        for (let t = 0; t <= p.arrive; t += 1 / 60) {
          const view = approachView(p, bay, t);
          if (shots[shots.length - 1] !== view.cut) shots.push(view.cut);
          expect(hitShot(p, bay, t)).toBe(view.cut === 'hit');
          if (view.cut !== 'hit') continue;
          hit += 1 / 60;
          expect(view).toEqual({ ...hitView(p, bay, t), cut: 'hit' });
          expect(view.fov).toBe(LENS.hit);
          const s = dockShipAt(p, t);
          expect(seen(view, [s.x, s.y, s.z]).far).toBeGreaterThan(SHIP.radius); // (the ship goes by it, not through it)
          const cam = { x: view.pos[0], y: view.pos[1], z: view.pos[2] };
          expect(inBay(cam, bay)).toBeGreaterThan(0); // (inside, on the deck)
          expect(inBay(cam, bay)).toBeLessThan(p.settle.D);
          expect(Math.abs(view.pos[1] - dockShipAt(p, p.arrive).y)).toBeLessThan(SHIP.radius); // (low: at the height of a ship lying on it)
          expect(Math.sign(view.pos[2] - bay.at[2])).toBe(-Math.sign(z)); // (on the side the ship did not come from: it slides away from it)
        }
        // (the doorstep's shot while it is far, the hit, the slide: each once, in that order; the run in here is
        // shorter than the hit's lead, so the hit is the first picture)
        expect(shots.filter((c) => c !== undefined)).toEqual(['hit', 'deck']);
        expect(hit).toBeGreaterThan(0.3); // (long enough to be seen)
        // (and the deck's camera has the end of the slide: the hit's is off it by then)
        expect(hitShot(p, bay, p.time + p.settle.T - SHOT.hit.hold)).toBe(false);
        expect(approachView(p, bay, p.arrive).cut).toBe('deck');
      }
    // (a ship set down gently has no such shot)
    const gentle = dockPath(coming(2), bay);
    for (let t = 0; t <= gentle.arrive; t += 1 / 30) expect(hitShot(gentle, bay, t)).toBe(false);
  });

  it('shuts the doors behind the ship in one picture: the ship in its foot, never under it, the doors over it', () => {
    for (const [kind, v] of speeds)
      for (const z of [3, -3]) {
        const p = dockPath(coming(v, z), bay);
        const end = dockShipAt(p, p.arrive);
        const e = [end.x, end.y, end.z];
        const close = (a, b) => expect(Math.hypot(...sub(a, b))).toBeLessThan(1e-9);
        close(sealShot(p, bay, 0).pos, approachView(p, bay, p.arrive).pos); // (from where the run in left it)
        const shut = sealShot(p, bay, 1);
        const doorsAt = doorsShot(end, bay, { size: p.size, side: z > 0 ? 1 : -1 });
        close(shut.pos, doorsAt.pos);
        expect(sealShot(p, bay, 2).pos).toEqual(shut.pos);
        let was = sealShot(p, bay, 0).pos;
        let cuts = 0;
        for (let k = 0; k <= 1.0001; k += 1 / 120) {
          const view = sealShot(p, bay, k);
          const at = seen(view, e);
          expect(view.fov).toBeGreaterThanOrEqual(LENS.bay * (1 - SHOT.track.push) - 1e-9);
          expect(view.fov).toBeLessThanOrEqual(LENS.wide);
          expect(Math.abs(at.y)).toBeLessThan((view.fov / 2) * 0.75); // (the ship in the picture throughout)
          expect(Math.abs(at.x)).toBeLessThan(wide * 0.6);
          if (kind === 'slow') {
            expect(view.cut).toBeUndefined();
            expect(Math.hypot(...sub(view.pos, was))).toBeLessThan(0.05); // (a gentle landing's is drawn back: no jumps)
          } else if (view.cut === 'doors') {
            // (a hard one's is cut: held on the wreck from the deck's camera, then behind it, on the doors)
            expect(k).toBeGreaterThanOrEqual(SHOT.seal.hold);
            close(view.pos, doorsAt.pos);
            cuts++;
          } else {
            expect(view.cut).toBe('deck'); // (the run in's own shot still, so no cut is made of it)
            expect(k).toBeLessThan(SHOT.seal.hold);
            close(view.pos, was);
          }
          was = view.pos;
        }
        if (kind !== 'slow') expect(cuts).toBeGreaterThan(100); // (the doors' shot for all the rest of it)
        const ship = seen(shut, e);
        expect(ship.y).toBeLessThan(0); // (in the picture's foot)
        expect(ship.y).toBeGreaterThan(-(shut.fov / 2) * 0.55); // (not under the picture)
        const doors = seen(shut, bay.at);
        expect(doors.y).toBeGreaterThan(ship.y); // (the doors over it)
        // (their middle, where they meet, in the picture for a ship that ran deep; for one set down gently near
        // the mouth, with the doors high over it, the lens opens to LENS.wide and the line is at the picture's very
        // head: the ship is not made a speck to have it lower)
        expect(doors.y).toBeLessThan((shut.fov / 2) * (kind === 'slow' ? 1.15 : 0.9));
        const cam = { x: shut.pos[0], y: shut.pos[1], z: shut.pos[2] };
        expect(inBay(cam, bay)).toBeGreaterThan(inBay(end, bay)); // (looking out over it)
        expect(inBay(cam, bay)).toBeLessThan(bay.room + bay.r * 0.45);
        // (and never a speck in it: its radius a seventh of the picture's half height at the least)
        expect(deg(Math.atan2(SHIP.radius, ship.far))).toBeGreaterThan(shut.fov / 2 / 7);
      }
  });

  it('goes up with a ship its deck lifts: the ship stays the picture, climbing it a little', () => {
    const p = dockPath(coming(12), bay);
    const end = dockShipAt(p, p.arrive);
    const shut = sealShot(p, bay, 1);
    expect(hoistShot(shut, 0)).toBe(shut);
    const before = seen(shut, [end.x, end.y, end.z]).y;
    let was = before;
    for (let lift = 0.1; lift <= 0.9001; lift += 0.1) {
      const view = hoistShot(shut, lift);
      expect(view.pos[1] - shut.pos[1]).toBeCloseTo(SHOT.hoist.ride * lift, 9); // (most of the way up with it)
      expect([view.pos[0], view.pos[2], view.fov]).toEqual([shut.pos[0], shut.pos[2], shut.fov]);
      const at = seen(view, [end.x, end.y + lift, end.z]).y;
      expect(at).toBeGreaterThan(was); // (climbing the picture)
      expect(Math.abs(at)).toBeLessThan((view.fov / 2) * 0.75); // (and in it to the top)
      was = at;
    }
  });

  it('has the doors’ meeting line well in the picture for a ship that ran deep', () => {
    const p = dockPath(coming(12), bay);
    const shut = sealShot(p, bay, 1);
    expect(seen(shut, bay.at).y).toBeLessThan(half * 0.85);
  });

  it('goes out after a launching ship from the shot the doors opened in, behind it to the end', () => {
    const p = dockPath(coming(12), bay);
    const from = dockShipAt(p, p.arrive);
    const base = doorsShot(from, bay, { side: 1 });
    expect(chaseOut(from, from, bay, { side: 1 })).toEqual(base); // (the launch starts in the vent's own picture)
    let gap0 = null;
    for (const out of [0, 0.5, 2, 6, 14]) {
      // (up off the deck onto the mouth's line as it goes, as a launch does)
      const s = { ...from, x: from.x + out, y: from.y + Math.min(1, out) * bay.deck };
      const view = chaseOut(from, s, bay, { side: 1 });
      const at = seen(view, [s.x, s.y, s.z]);
      expect(Math.abs(at.y - seen(base, [from.x, from.y, from.z]).y)).toBeLessThan(9); // (where it was in the picture, near enough: degrees)
      expect(Math.abs(at.y)).toBeLessThan(half * 0.75);
      const gap = s.x - view.pos[0];
      gap0 ??= gap;
      expect(gap).toBeGreaterThanOrEqual(gap0 - 1e-9);
      expect(gap).toBeLessThanOrEqual(gap0 + SHOT.chase.most * SHIP.radius + 1e-9); // (never left behind)
    }
  });

  it('rests the ship as the settle left it, for the shots', () => {
    const p = dockPath(coming(12), bay);
    expect(dockShipAt(p, p.arrive).bank).toBeCloseTo(settleAt(p.settle, p.settle.T).bank, 9);
  });
});
