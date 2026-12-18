import { describe, expect, it } from 'vitest';
import { CHASE, FOV } from '../universe/flight';
import { BODY, CHASE_VIEW, CROSSINGS, CROSS_JOIN, END, EYE_TAN, FAR, MOUTH, OUT, SHIP_FAR, SHIP_NEAR, TRAFFIC, chaseAt, chasePlace, clearOf, cornerOf, crossCovered, eyeAt, frameOf, homeward, isCrossing, joinIn, kindsOf, mouthAt, outAt, passOf, placeOf, shipFrom, sideOf, trafficAt } from './crossing';
import { HOLD_AT, RIDE, T, atPeak } from './timeline';

const ASPECTS = [0.46, 0.75, 1, 4 / 3, 16 / 10, 16 / 9, 21 / 9, 32 / 9];

describe('the four crossings', () => {
  it('are the great portals’ doors, each in its universe’s art, two in and two home', () => {
    expect(CROSSINGS).toEqual(['gate', 'gatehome', 'rift', 'rifthome']);
    expect(CROSSINGS.every(isCrossing)).toBe(true);
    expect(isCrossing('hyper')).toBe(false);
    expect(CROSSINGS.map(sideOf)).toEqual(['starwars', 'starwars', 'rickmorty', 'rickmorty']);
    expect(CROSSINGS.filter(homeward)).toEqual(['gatehome', 'rifthome']);
  });
});

describe('the pull: the mouth swells past the corners', () => {
  it('starts at the size the map’s shot leaves it, when it joins there', () => {
    // (in half-heights: of the height on a wide screen, the width on a tall one)
    for (const look of CROSSINGS) {
      for (const a of ASPECTS) expect(mouthAt(CROSS_JOIN, a, look)).toBeCloseTo(MOUTH[look].shot * Math.min(1, a), 6);
    }
    // (going in, the map’s shot fits the portal’s whole frame, so the mouth is
    // inside it: portalShot.js; Rick’s portal home takes up the Curve’s own,
    // which fills the page past its top and bottom)
    for (const look of ['gate', 'rift', 'gatehome']) expect(MOUTH[look].shot).toBeLessThan(0.85);
    expect(MOUTH.rifthome.shot).toBeGreaterThan(1);
    expect(MOUTH.gate.shot).toBeCloseTo(0.72, 6);
    expect(MOUTH.gate.eye).toEqual([0, -0.01]);
  });

  it('starts where the map’s shot has its eye, and is in the middle by the time it covers the page', () => {
    for (const look of CROSSINGS) {
      expect(eyeAt(CROSS_JOIN, look, 16 / 9, CROSS_JOIN)).toEqual([...MOUTH[look].eye]);
      for (const a of ASPECTS) {
        const [x, y] = eyeAt(T.jump, look, a, CROSS_JOIN);
        expect(Math.hypot(x, y)).toBeLessThan(1e-9);
      }
      // (nothing framed it: it opens in the middle)
      expect(eyeAt(0, look, 16 / 9, 0)).toEqual([0, 0]);
      expect(eyeAt(T.drift, look, 16 / 9, 0)).toEqual([0, 0]);
    }
    expect(MOUTH.gate.eye[1]).toBeLessThan(0);
  });

  it('only ever brings its eye nearer the middle', () => {
    for (const look of CROSSINGS) {
      let last = Infinity;
      for (let ms = CROSS_JOIN; ms <= T.tunnel; ms += 5) {
        const d = Math.hypot(...eyeAt(ms, look, 16 / 9, CROSS_JOIN));
        expect(d).toBeLessThanOrEqual(last + 1e-12);
        last = d;
      }
    }
  });

  it('opens in the middle first when nothing framed it, from shut', () => {
    for (const look of CROSSINGS) {
      expect(mouthAt(0, 16 / 9, look)).toBe(0);
      expect(mouthAt(T.drift / 2, 16 / 9, look)).toBeGreaterThan(0);
    }
  });

  it('only swells from the join on, so it never shrinks back as you’re drawn in', () => {
    for (const look of CROSSINGS) {
      for (const a of ASPECTS) {
        let last = 0;
        for (let ms = CROSS_JOIN; ms <= T.tunnel; ms += 5) {
          const m = mouthAt(ms, a, look);
          expect(m).toBeGreaterThanOrEqual(last - 1e-9);
          last = m;
        }
      }
    }
  });

  it('has every corner of every screen under it as the page changes, and until the way out', () => {
    for (const look of CROSSINGS) {
      for (const from of [0, CROSS_JOIN]) {
        for (const a of ASPECTS) {
          for (let ms = T.jump; ms < T.tunnel; ms += 5) {
            if (atPeak(ms)) expect(crossCovered(ms, a, look, from)).toBe(true);
            expect(mouthAt(ms, a, look)).toBeGreaterThanOrEqual(cornerOf(a));
          }
          expect(crossCovered(HOLD_AT, a, look, from)).toBe(true);
          expect(crossCovered(T.tunnel, a, look, from)).toBe(false);
        }
      }
    }
  });

  it('leaves the page uncovered while the ship is still going in, but where the portal it takes up already filled it', () => {
    for (const look of CROSSINGS) for (const a of ASPECTS) {
      // (the Curve’s portal home fills a squarish page to its corners as it
      // takes over; on a wide one its sides still show the Curve)
      const filled = look === 'rifthome' && a > 0.9 && a < 1.2;
      expect(crossCovered(CROSS_JOIN + 100, a, look, CROSS_JOIN)).toBe(filled);
    }
  });

  it('comes up over the map’s own mouth in a moment, or is whole from a start of its own', () => {
    expect(joinIn(CROSS_JOIN, CROSS_JOIN)).toBe(0);
    expect(joinIn(CROSS_JOIN + 80, CROSS_JOIN)).toBeCloseTo(0.5, 6);
    expect(joinIn(CROSS_JOIN + 400, CROSS_JOIN)).toBe(1);
    expect(joinIn(0, 0)).toBe(1);
  });
});

describe('a mouth the page hands over', () => {
  const at = [0.02, 0.22];
  it('is taken up where it shows, as big as its narrower half-axis, and drawn in its own frame', () => {
    // (a disc at a slant, seen from behind: an ellipse, turned and mirrored)
    const c = Math.cos(0.4);
    const n = Math.sin(0.4);
    const x = [1.9 * c, 1.9 * n];
    const y = [1.6 * n, -1.6 * c];
    const m = frameOf('rifthome', { at, x, y });
    expect(m.shot).toBeCloseTo(1.6, 9);
    expect(m.eye).toEqual(at);
    expect(m.fit).toBe(false);
    expect(m.spark).toBe(false);
    // (its own x and y, at the join, are the edge along its own axes)
    const into = ([vx, vy]) => [(m.inv[0] * vx + m.inv[1] * vy) / m.shot, (m.inv[2] * vx + m.inv[3] * vy) / m.shot];
    expect(into(x).map((v) => +v.toFixed(9) + 0)).toEqual([1, 0]);
    expect(into(y).map((v) => +v.toFixed(9) + 0)).toEqual([0, 1]);
    const round = frameOf('rifthome', { at, x: [1.2, 0], y: [0, 1.2] });
    expect(round.inv.map((v) => +v.toFixed(9) + 0)).toEqual([1, 0, 0, 1]);
  });

  it('is none for a frame that isn’t one, and the look’s measured mouth plays', () => {
    for (const f of [null, undefined, {}, { at }, { at, x: [1, 0], y: [2, 0] }, { at, x: [1, NaN], y: [0, 1] }, { at: [0], x: [1, 0], y: [0, 1] }]) expect(frameOf('rifthome', f)).toBeNull();
  });

  it('starts where and as big as it shows on any screen, and only ever grows, past the corners when the page changes', () => {
    for (const shot of [0.3, 1.6, 3]) {
      const m = frameOf('rifthome', { at, x: [shot, 0], y: [0, shot] });
      for (const a of ASPECTS) {
        expect(mouthAt(CROSS_JOIN, a, m)).toBeCloseTo(shot, 9);
        expect(eyeAt(CROSS_JOIN, m, a, CROSS_JOIN)).toEqual(at);
        expect(eyeAt(T.jump, m, a, CROSS_JOIN)).toEqual([0, 0]);
        let last = 0;
        for (let ms = CROSS_JOIN; ms < T.tunnel; ms += 5) {
          const r = mouthAt(ms, a, m);
          expect(r).toBeGreaterThanOrEqual(last - 1e-9);
          last = r;
        }
        expect(crossCovered(HOLD_AT, a, m, CROSS_JOIN)).toBe(true);
      }
    }
  });
});

describe('the ship, caught up with', () => {
  it('is placed through the overlay camera’s own 60° view', () => {
    expect(EYE_TAN).toBeCloseTo(Math.tan((60 / 2) * (Math.PI / 180)), 12);
  });

  it('is a spark in the eye as the pull starts, and at its ride place by the flash', () => {
    const a = chaseAt(CROSS_JOIN, CROSS_JOIN);
    expect(a.depth).toBeCloseTo(SHIP_FAR, 6);
    expect(a.side).toBe(0);
    const b = chaseAt(T.flash, CROSS_JOIN);
    expect(b.depth).toBeCloseTo(SHIP_NEAR, 6);
    expect(b.side).toBe(1);
  });

  it('is at its place all along when nothing framed it going in: the portal opens ahead of you both', () => {
    for (const ms of [0, T.drift, T.jump, T.flash, END]) {
      const c = chaseAt(ms, 0);
      expect(c.depth).toBeCloseTo(SHIP_NEAR, 6);
      expect(c.side).toBe(1);
    }
  });

  it('on the ways home, is where the page’s chase view had it from the first frame', () => {
    for (const look of ['gatehome', 'rifthome']) {
      expect(MOUTH[look].spark).toBe(false);
      for (const ms of [CROSS_JOIN, T.jump, T.flash]) expect(chaseAt(ms, CROSS_JOIN, look)).toEqual({ k: 1, side: 1, depth: SHIP_NEAR });
      expect(shipFrom(CROSS_JOIN, look, 16 / 9, CROSS_JOIN)).toEqual([0, 0]);
      expect(chaseAt(T.drift, 0, look)).toEqual({ k: 1, side: 1, depth: SHIP_NEAR });
    }
    for (const look of ['gate', 'rift']) {
      expect(MOUTH[look].spark).toBe(true);
      expect(shipFrom(CROSS_JOIN, look, 16 / 9, CROSS_JOIN)).toEqual(eyeAt(CROSS_JOIN, look, 16 / 9, CROSS_JOIN));
    }
    expect(shipFrom(CROSS_JOIN, 'gate', 16 / 9, 0)).toEqual([0, 0]);
  });

  it('sees the ship where the pages’ chase camera does, through its lens', () => {
    expect(CHASE_VIEW).toMatchObject({ fov: FOV, ahead: CHASE.ahead, up: CHASE.up, tilt: CHASE.tilt });
    expect(CHASE_VIEW.dist).toBeCloseTo(CHASE.dist + CHASE.speed / 4, 9);
    const p = chasePlace();
    // (a camera at the chase view’s own place, as flightRig.js puts it, the ship at the origin nose along −z)
    const t = CHASE.tilt;
    const eye = [0, CHASE.up + CHASE_VIEW.dist * Math.sin(t), -CHASE.ahead + CHASE_VIEW.dist * Math.cos(t)];
    const fwd = [0, -Math.sin(t), -Math.cos(t)];
    const up = [0, Math.cos(t), -Math.sin(t)];
    const v = eye.map((e) => -e);
    expect(p.depth).toBeCloseTo(v[1] * fwd[1] + v[2] * fwd[2], 9);
    expect(p.y).toBeCloseTo(v[1] * up[1] + v[2] * up[2], 9);
    expect(p.eye).toBeCloseTo(p.y / p.depth / Math.tan((FOV * Math.PI) / 360), 9);
    // Centred below the sights with room for the engines above the HUD.
    expect(p.eye).toBeLessThan(-0.2);
    expect(p.eye).toBeGreaterThan(-0.26);
  });

  it('only ever comes nearer, and never passes its place', () => {
    let last = Infinity;
    for (let ms = 0; ms <= END; ms += 10) {
      const { depth } = chaseAt(ms, CROSS_JOIN);
      expect(depth).toBeLessThanOrEqual(last + 1e-9);
      expect(depth).toBeGreaterThanOrEqual(SHIP_NEAR - 1e-9);
      expect(depth).toBeLessThanOrEqual(SHIP_FAR + 1e-9);
      last = depth;
    }
  });
});

describe('the way out', () => {
  it('runs from the tunnel’s time for OUT ms, longer than hyperspace’s', () => {
    expect(OUT).toBeGreaterThan(T.end - T.tunnel);
    expect(END).toBe(T.tunnel + OUT);
    expect(outAt(T.tunnel)).toBe(0);
    expect(outAt(T.tunnel + OUT / 2)).toBeCloseTo(0.5, 6);
    expect(outAt(END)).toBe(1);
    expect(outAt(HOLD_AT)).toBe(0);
  });
});

describe('the traffic coming out through the portal', () => {
  it('has ships for every crossing, Star Destroyers through the gates and Rick’s saucers through the Rift', () => {
    for (const look of CROSSINGS) expect(TRAFFIC[look].ships.length).toBeGreaterThan(0);
    expect(kindsOf('gate')).toContain('destroyer');
    expect(kindsOf('gatehome')).toContain('destroyer');
    expect(kindsOf('rift')).toEqual(['saucer']);
    expect(kindsOf('rifthome')).toEqual(['saucer']);
    expect(kindsOf('hyper')).toEqual([]);
  });

  it('has ships out past the camera within the crossing’s own time, whatever the page’s load', () => {
    // (from the pull to the way out, the page loaded at once: the ride’s hold is the whole of the wait)
    const shortest = (T.tunnel - T.drift) / 1000 + RIDE;
    const past = (s) => s.at + (s.pass * FAR) / (FAR + s.len + 4);
    for (const look of CROSSINGS) expect(TRAFFIC[look].ships.filter((s) => past(s) < shortest).length).toBeGreaterThanOrEqual(2);
    for (const look of ['gate', 'gatehome']) expect(past(TRAFFIC[look].ships.find((s) => s.kind === 'destroyer'))).toBeLessThan(shortest);
  });

  it('is past the camera before it comes round again, so one copy a ship is enough', () => {
    for (const look of CROSSINGS) for (const s of TRAFFIC[look].ships) expect(s.pass).toBeLessThan(TRAFFIC[look].every);
  });

  it('never flies through the ship riding the crossing, nor through the lens', () => {
    // (the ship rides 0.36 left, 0.4 low, about a unit long; the camera is at nought)
    for (const look of CROSSINGS) {
      for (const s of TRAFFIC[look].ships) {
        expect(BODY[s.kind]).toBeDefined();
        expect(clearOf(s, -0.36, -0.4, 0.9)).toBeGreaterThan(1);
        expect(clearOf(s, 0, 0, 0.5)).toBeGreaterThan(1);
      }
    }
  });

  it('comes from far off in the eye, out of its light, to past the camera', () => {
    const ship = TRAFFIC.gate.ships[0];
    expect(placeOf(ship, 0)).toMatchObject({ z: -FAR, fade: 0 });
    expect(placeOf(ship, 1).z).toBeGreaterThan(ship.len);
    expect(placeOf(ship, 0.5).fade).toBe(1);
  });

  it('is on its way only between its time and its pass, then round again', () => {
    const ship = { at: 1, pass: 2 };
    expect(passOf(ship, 0.5, 5)).toBeNull();
    expect(passOf(ship, 1, 5)).toBe(0);
    expect(passOf(ship, 2, 5)).toBeCloseTo(0.5, 6);
    expect(passOf(ship, 4, 5)).toBeNull();
    expect(passOf(ship, 7, 5)).toBeCloseTo(0.5, 6);
    expect(passOf(ship, Number.NaN, 5)).toBeNull();
  });

  it('lists what’s on its way inside hyperspace, and nothing during the gate pull or for a look with no traffic', () => {
    expect(trafficAt('gate', 0.4)).toEqual([]);
    expect(trafficAt('gate', 0.95).map((s) => s.ship.kind)).toEqual(['destroyer']);
    expect(trafficAt('gate', -1)).toEqual([]);
    expect(trafficAt('hyper', 1)).toEqual([]);
  });
});
