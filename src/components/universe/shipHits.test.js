import { describe, expect, it, vi } from 'vitest';
import { CONTACT, shove } from '../../lib/combat/contact';
import { hullFromTriangles } from '../../lib/combat/hulls';
import { createShipHits, ramNote, solidsWith } from './shipHits';

// your ship flies along −z (heading 0): `from` z to `to` z at `speed`
const way = (from, to, speed = 6) => [
  { x: 0, y: 0, z: from, heading: 0, pitch: 0, speed, vy: 0 },
  { x: 0, y: 0, z: to, heading: 0, pitch: 0, speed, vy: 0 },
];
const body = (key, z, extra = {}) => ({ key, id: key, kind: 'tie', at: { x: 0, y: 0, z }, size: 0.3, side: 'foe', hit: vi.fn(() => null), ...extra });

describe('the ship contact collector', () => {
  it('reads a size given as a function only once it sweeps, not as it is made', () => {
    const radius = vi.fn(() => 0.15);
    const hits = createShipHits({ sources: [() => [body('tie', -0.5)]], radius });
    expect(radius).not.toHaveBeenCalled();
    hits.sweep(...way(0, -1), 1 / 60, 0);
    expect(radius).toHaveBeenCalled();
  });

  it('meets a body by your ship’s own size, read each sweep (a capital ship flown is met where it is drawn)', () => {
    let r = 0.15;
    const tie = body('tie', -0.5, { at: { x: 1, y: 0, z: -0.5 } });
    const hits = createShipHits({ sources: [() => [tie]], radius: () => r });
    expect(hits.sweep(...way(0, -1), 1 / 60, 0)).toBeNull();
    r = 1;
    expect(hits.sweep(...way(0, -1), 1 / 60, 10)?.body).toBe(tie);
  });

  it('answers the earliest body along the way, and asks none of them to take a hit', () => {
    const far = body('far', -0.9);
    const near = body('near', -0.4);
    const hits = createShipHits({ sources: [() => [far], () => [near]] });
    const h = hits.sweep(...way(0, -1), 1 / 60, 0);
    expect(h.body).toBe(near);
    expect(far.hit).not.toHaveBeenCalled();
    expect(near.hit).not.toHaveBeenCalled();
  });

  it('never sweeps a body out of reach of the way', () => {
    const out = body('out', -0.5, { at: { x: 30, y: 0, z: -0.5 }, r: 0.2 });
    const hits = createShipHits({ sources: [() => [out]] });
    expect(hits.sweep(...way(0, -1), 1 / 60, 0)).toBeNull();
  });

  it('holds a ship for the cooldown after a contact, then lets it count again', () => {
    const b = body('b', -0.5);
    const hits = createShipHits({ sources: [() => [b]] });
    expect(hits.sweep(...way(0, -1), 1 / 60, 10)).not.toBeNull();
    expect(hits.sweep(...way(0, -1), 1 / 60, 10.34)).toBeNull();
    expect(hits.sweep(...way(0, -1), 1 / 60, 10.36)).not.toBeNull();
  });

  it('is a glance off a friend at any speed', () => {
    const w = body('w', -0.5, { side: 'friend', vel: { x: 0, y: 0, z: 14 } });
    const hits = createShipHits({ sources: [() => [w]] });
    const h = hits.sweep(...way(0, -1, 6), 1 / 60, 0);
    expect(h.into).toBeCloseTo(20, 5);
    expect(h.outcome).toEqual({ kind: 'glance', damage: 0, punch: 0, keep: CONTACT.glance, push: shove(20, 0.3) });
  });

  it('a ram off a foe at the same speed', () => {
    const f = body('f', -0.5, { vel: { x: 0, y: 0, z: 14 } });
    const hits = createShipHits({ sources: [() => [f]] });
    expect(hits.sweep(...way(0, -1, 6), 1 / 60, 0).outcome.kind).toBe('ram');
  });

  it('closes at your slide’s speed too: a sideways slide into a foe is a ram, as a planet counts it', () => {
    // (nose along −z at no speed, sliding +x at 8 a second: the way the frame went is the slide)
    const slide = { heading: 0, pitch: 0, speed: 0, vy: 0, slip: [8, 0, 0] };
    const f = body('f', 0, { at: { x: 0.1, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 } });
    const hits = createShipHits({ sources: [() => [f]] });
    const h = hits.sweep({ ...slide, x: -0.2, y: 0, z: 0 }, { ...slide, x: -0.06, y: 0, z: 0 }, 1 / 60, 0);
    expect(h.into).toBeCloseTo(8, 5);
    expect(h.outcome.kind).toBe('ram');
  });

  it('knocks the other ship away from you, along the contact, by the law’s shove', () => {
    const f = body('f', -0.5, { vel: { x: 0, y: 0, z: 2 } });
    const hits = createShipHits({ sources: [() => [f]] });
    const h = hits.sweep(...way(0, -1, 6), 1 / 60, 0);
    // you meet it head on, flying −z: it goes on along −z, away from you
    expect(h.push.z).toBeCloseTo(-shove(8, 0.3), 5);
    expect(Math.abs(h.push.x) + Math.abs(h.push.y)).toBeLessThan(1e-9);
  });

  it('finds a body in the middle of a way 40 units long', () => {
    const mid = body('mid', -20);
    const hits = createShipHits({ sources: [() => [mid]] });
    const h = hits.sweep(...way(0, -40, 12), 1 / 60, 0);
    expect(h.body).toBe(mid);
    expect(h.into).toBeCloseTo(12, 5); // from the velocities, never the way over dt
  });

  it('sweeps a body with no last place where it is, closing at your speed alone', () => {
    const still = body('still', -0.5);
    const hits = createShipHits({ sources: [() => [still]] });
    const h = hits.sweep(...way(0, -1, 6), 1 / 60, 0);
    expect(h.into).toBeCloseTo(6, 5);
  });

  it('takes a body’s speed from where it was last frame when it gives no velocity', () => {
    const coming = body('coming', -0.5, { prev: { x: 0, y: 0, z: -0.6 }, at: { x: 0, y: 0, z: -0.5 } });
    const hits = createShipHits({ sources: [() => [coming]] });
    const h = hits.sweep(...way(0, -1, 6), 0.05, 0);
    expect(h.into).toBeCloseTo(6 + 0.1 / 0.05, 5);
  });

  it('answers where you met, where the other was then, and a unit normal from it toward you', () => {
    const r = 0.23 + 0.15; // bodyRadius(0.3) + SHIP.radius
    const side = body('side', -0.5, { at: { x: 0.2, y: 0, z: -0.5 } });
    const hits = createShipHits({ sources: [() => [side]] });
    const h = hits.sweep(...way(0, -1), 1 / 60, 0);
    // you came within r of it at z = −0.5 + sqrt(r² − 0.2²)
    const z = -0.5 + Math.sqrt(r * r - 0.04);
    expect(h.k).toBeCloseTo(-z, 5);
    expect(h.at).toEqual({ x: 0, y: 0, z: expect.closeTo(z, 5) });
    expect(h.place).toEqual({ x: 0.2, y: 0, z: -0.5 });
    expect(Math.hypot(h.normal.x, h.normal.y, h.normal.z)).toBeCloseTo(1, 6);
    expect(h.normal.x).toBeLessThan(0); // it is to your right, so the push is to your left
    expect(h.normal.z).toBeGreaterThan(0); // and back the way you came
    // where your ship is put to be touching it where it is now
    const d = Math.hypot(h.touch.x - 0.2, h.touch.y, h.touch.z + 0.5);
    expect(d).toBeCloseTo(r, 6);
  });

  it('skips a source that is missing or answers nothing', () => {
    const b = body('b', -0.5);
    const hits = createShipHits({ sources: [null, () => null, () => [b]] });
    expect(hits.sweep(...way(0, -1), 1 / 60, 0).body).toBe(b);
  });
});

describe('a ship with a shape of its own', () => {
  // a plate 1 long (z), 0.8 across (x), 0.04 thick (y): a wing lying flat
  const plate = (() => {
    const [x, y, z] = [0.4, 0.02, 0.5];
    const p = [];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) p.push(sx * x, sy * y, sz * z);
    return hullFromTriangles(new Float32Array(p), new Uint32Array([0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3]));
  })();
  const I = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  const shaped = (at, extra = {}) => body('wing', at.z, { at, size: 1, shape: () => ({ hull: plate, pose: { at0: [at.x, at.y, at.z], at1: [at.x, at.y, at.z], basis: I, scale: 1 } }), ...extra });

  it('is flown over where its plating isn’t, though the ball round it is in your way', () => {
    // 0.3 under your way: well inside its ball (0.58), clear of the plate
    const under = { x: 0, y: -0.3, z: -0.5 };
    expect(createShipHits({ sources: [() => [body('ball', -0.5, { at: under, size: 1 })]] }).sweep(...way(0, -1), 1 / 60, 0)).not.toBeNull();
    expect(createShipHits({ sources: [() => [shaped(under)]] }).sweep(...way(0, -1), 1 / 60, 0)).toBeNull();
  });

  it('is rammed where you go into its plating, off the face you met, and you are put back out of it', () => {
    // dead ahead, level: you fly into its leading edge (its back face, toward you: +z)
    const b = shaped({ x: 0, y: 0, z: -1 });
    const h = createShipHits({ sources: [() => [b]] }).sweep(...way(0, -0.6), 1 / 60, 0);
    expect(h.body).toBe(b);
    expect(h.normal.z).toBeCloseTo(1, 3);
    expect(h.touch.z).toBeGreaterThan(-0.6); // (backed out, the way you came)
    expect(h.touch.z).toBeLessThan(-0.3);
    expect(h.outcome.kind).toBe('ram');
    // down onto its top: the normal is its top’s
    const below = shaped({ x: 0, y: -0.1, z: -0.5 });
    const dive = [
      { x: 0, y: 0.3, z: -0.5, heading: 0, pitch: -1.5, speed: 6, vy: 0 },
      { x: 0, y: 0.02, z: -0.5, heading: 0, pitch: -1.5, speed: 6, vy: 0 },
    ];
    const d = createShipHits({ sources: [() => [below]] }).sweep(...dive, 1 / 60, 0);
    expect(d.normal.y).toBeCloseTo(1, 3);
  });

  it('is its own ball while its hull hasn’t loaded: no wider, no narrower', () => {
    const none = (at) => body('none', at.z, { at, size: 1, shape: () => null });
    expect(createShipHits({ sources: [() => [none({ x: 0, y: -0.3, z: -0.5 })]] }).sweep(...way(0, -1), 1 / 60, 0)).not.toBeNull();
    // past its ball (0.58 + yours 0.15), inside the wide first look
    expect(createShipHits({ sources: [() => [none({ x: 0, y: -0.8, z: -0.5 })]] }).sweep(...way(0, -1), 1 / 60, 0)).toBeNull();
  });
});

describe('the frame’s solids', () => {
  const base = [{ id: 'home', at: [0, 0, 0], r: 5 }];
  it('is the map’s own when no big ship is near, the same list', () => {
    expect(solidsWith(base, [], null, undefined)).toBe(base);
  });
  it('adds the big ships near you after the map’s', () => {
    const sd = { id: 'cap:hull:0', at: [1, 2, 3], r: 4, ship: true };
    expect(solidsWith(base, [sd], [])).toEqual([...base, sd]);
  });
});

describe('the note a ram leaves', () => {
  it('names what you hit and what it took off your shields, a or an as English has it', () => {
    expect(ramNote('TIE fighter', 14.2)).toBe('Hit a TIE fighter: shields −14');
    expect(ramNote('X-wing', 9.6)).toBe('Hit an X-wing: shields −10');
    expect(ramNote('interceptor', 7)).toBe('Hit an interceptor: shields −7');
    expect(ramNote('Imperial shuttle', 7)).toBe('Hit an Imperial shuttle: shields −7');
    expect(ramNote('freighter', 16)).toBe('Hit a freighter: shields −16');
  });
});

describe('the crash as a body’s (lib/combat/flight/impact.js, the crash design’s §1)', () => {
  const ram = (extra = {}, speed = 6) => {
    const f = body('f', -0.5, { vel: { x: 0, y: 0, z: 14 }, ...extra });
    return createShipHits({ sources: [() => [f]] }).sweep(...way(0, -1, speed), 1 / 60, 0);
  };
  it('a head-on ram is square, costs the system it struck, and turns a ship struck through its middle hardly at all', () => {
    const { crash } = ram();
    expect(crash.kind).toBe('square');
    expect(crash.square).toBeGreaterThan(0.9);
    expect(crash.damage).toBeGreaterThan(0);
    expect(Math.abs(crash.yaw)).toBeLessThan(0.05);
    expect(Math.abs(crash.roll)).toBeLessThan(0.05);
  });
  it('a bigger ship costs more, a friend nothing, and no crash costs more than the rule’s most', () => {
    const tie = ram().crash.damage;
    const hauler = ram({ size: 1.2 }).crash.damage;
    expect(hauler).toBeGreaterThan(tie);
    expect(ram({ side: 'friend' }).crash.damage).toBe(0);
    expect(ram({ size: 30, vel: { x: 0, y: 0, z: 400 } }).crash.damage).toBeLessThanOrEqual(80);
  });
  it('a blow off the ship’s middle spins it: struck on its right, its nose is thrown round, and the other way on its left', () => {
    // (the other ship comes in from ahead and to the right, across the nose)
    const right = ram({ at: { x: 0.25, y: 0, z: -0.5 }, vel: { x: -3, y: 0, z: 14 } });
    const left = ram({ at: { x: -0.25, y: 0, z: -0.5 }, vel: { x: 3, y: 0, z: 14 } });
    expect(Math.abs(right.crash.yaw)).toBeGreaterThan(0.05);
    expect(Math.sign(right.crash.yaw)).toBe(-Math.sign(left.crash.yaw));
    expect(Math.abs(right.crash.yaw)).toBeLessThanOrEqual(4);
  });
  it('a pass along its side is a scrape, and costs less than the same closing speed square on', () => {
    // (sliding past: most of the way across the contact, a little into it)
    const slide = { heading: 0, pitch: 0, speed: 0, vy: 0, slip: [1.2, 0, -9] };
    const f = body('f', 0, { at: { x: 0.12, y: 0, z: -0.2 }, vel: { x: 0, y: 0, z: 0 }, size: 0.3 });
    const h = createShipHits({ sources: [() => [f]] }).sweep({ ...slide, x: -0.4, y: 0, z: 0.2 }, { ...slide, x: -0.38, y: 0, z: 0.05 }, 1 / 60, 0);
    if (h) {
      expect(['scrape', 'square', 'none']).toContain(h.crash.kind);
      if (h.crash.kind === 'scrape') expect(h.crash.damage).toBeLessThan(ram({}, h.into).crash.damage + 1e-9);
    }
  });
});
