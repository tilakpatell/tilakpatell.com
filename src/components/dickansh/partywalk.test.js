import { describe, expect, it } from 'vitest';
import { BODY, LEVEL, blocked, groundAt } from './granbyplan';
import { DESI, MAX_DT, PARTY_FLOORS, STEP_DT, THRONE, elephantSolids, indoors, partyWalk, placeOf, scaffoldOf, strideOn } from './partywalk';
import { herd } from './elephantplan';

const DT = 1 / 60;
const walk = partyWalk('high');
const at = (x, z, yaw = 0) => ({ x, z, yaw, y: groundAt(x, z, 0, walk), vy: 0, speed: 0, side: 0 });
const go = (h, input, seconds) => {
  for (let t = 0; t < seconds; t += DT) h = strideOn(walk, h, input, DT);
  return h;
};
// a jump pressed once: the press's take() is true the first time it's asked
const once = () => {
  let left = 1;
  return { ground() {}, take: () => left-- > 0 };
};

const never = { ground() {}, take: () => false };

describe('walking the party at Granby Ct', () => {
  it('starts somewhere clear, inside the gate', () => {
    const { x, z } = walk.start;
    expect(blocked(x, z, 0, BODY, walk)).toBe(false);
  });

  it('keeps the party’s things and the grounds’ trees in the way', () => {
    expect(blocked(-22, 8, 0, BODY, walk)).toBe(true); // the stage
    expect(blocked(0, -12, 0, BODY, walk)).toBe(true); // the pool
  });

  it('keeps the temple elephants in the way where they stand, two of them on low', () => {
    for (const e of herd('high')) expect(blocked(e.spot.x, e.spot.z, 0, BODY, walk)).toBe(true);
    const [, , outer] = herd('high');
    expect(blocked(outer.spot.x, outer.spot.z, 0, BODY, partyWalk('low'))).toBe(false);
    expect(elephantSolids('low')).toHaveLength(elephantSolids('high').length / 2);
    // (and round them: the carpet's head between them is still a way through)
    expect(blocked(0, 22.4, 0, BODY, walk)).toBe(false);
  });

  it('keeps the King’s cutout, its scaffold, the bulls and the lantern poles in the way', () => {
    const c = DESI.cutout;
    expect(blocked(c.x, c.z, 0, BODY, walk)).toBe(true);
    expect(blocked(c.x + Math.cos(c.face) * c.w * 0.45, c.z - Math.sin(c.face) * c.w * 0.45, 0, BODY, walk)).toBe(true); // (the board's end)
    const s = scaffoldOf(c);
    expect(blocked(s.x, s.z, 0, BODY, walk)).toBe(true);
    for (const b of DESI.bulls) expect(blocked(b.x, b.z, 0, BODY, walk)).toBe(true);
    for (const [x, z] of DESI.poles) expect(blocked(x, z, 0, BODY, walk)).toBe(true);
    // (a walker gets round the cutout, in front of it)
    expect(blocked(c.x + Math.sin(c.face) * 2.2, c.z + Math.cos(c.face) * 2.2, 0, BODY, walk)).toBe(false);
  });

  it('walks up the carpet toward the house', () => {
    const h = go(at(0, 30), { move: 1 }, 2);
    expect(h.z).toBeLessThan(30 - 2.5);
    expect(Math.abs(h.x)).toBeLessThan(0.01);
    expect(h.speed).toBeGreaterThan(0);
  });

  it('is stopped by the stage and slides along it', () => {
    // facing −x (a quarter turn left), at the stage's east face, going a little north too
    const h = go(at(-16.5, 8, Math.PI / 2), { move: 1, strafe: 0.6 }, 2);
    expect(h.x).toBeGreaterThan(-17.6 + BODY - 0.01);
    expect(h.z).not.toBeCloseTo(8, 1);
  });

  it('steps up onto the hero’s dais and down off it, past him, onto the dance floor', () => {
    const [{ round, y }] = PARTY_FLOORS;
    const dance = PARTY_FLOORS.find((f) => f.box);
    // (a pace to his side: he's stood in the middle of it)
    const x = round[0] + 1.2;
    const half = Math.sqrt(round[2] ** 2 - 1.2 ** 2);
    let h = at(x, round[1] + half + 1);
    expect(h.y).toBeCloseTo(dance.y, 5);
    h = go(h, { move: 1 }, 1.2);
    expect(h.y).toBeCloseTo(y, 5);
    h = go(h, { move: 1 }, 3);
    expect(h.z).toBeLessThan(round[1] - half);
    expect(h.y).toBeCloseTo(dance.y, 5);
  });

  it('steps up onto the dance floor from the lawn, and off it again', () => {
    const dance = PARTY_FLOORS.find((f) => f.box);
    let h = at(dance.box[1] + 1.5, 4, Math.PI / 2); // (east of it, facing west: a quarter turn left)
    expect(h.y).toBe(0);
    h = go(h, { move: 1 }, 1);
    expect(h.x).toBeLessThan(dance.box[1]);
    expect(h.y).toBeCloseTo(dance.y, 5);
    h = go(h, { move: -1 }, 2);
    expect(h.x).toBeGreaterThan(dance.box[1]);
    expect(h.y).toBe(0);
  });

  it('keeps the searchlights’ trailers in the way, outside the gate', () => {
    expect(blocked(-13, 49, 0, BODY, walk)).toBe(true);
    expect(blocked(13, 49, 0, BODY, walk)).toBe(true);
  });

  it('climbs his throne a stride at a time: the floor, the step, the dais', () => {
    const dance = PARTY_FLOORS.find((f) => f.box);
    expect(THRONE.step - dance.y).toBeLessThanOrEqual(0.5);
    expect(THRONE.top - THRONE.step).toBeLessThanOrEqual(0.5);
    let h = at(THRONE.x - 1.2, THRONE.z + THRONE.stepR + 0.8); // (in front of him, a pace to his side, facing him)
    expect(h.y).toBeCloseTo(dance.y, 5);
    h = go(h, { move: 1 }, 0.7);
    expect(h.y).toBeGreaterThan(dance.y);
  });

  it('keeps the temple tower behind his dancers in the way', () => {
    expect(blocked(THRONE.x + 2, THRONE.tower.z, 0.16, BODY, walk)).toBe(true);
    expect(blocked(THRONE.x + THRONE.tower.w / 2 + 1, THRONE.tower.z, 0.16, BODY, walk)).toBe(false);
  });

  it('can’t walk through the birthday boy', () => {
    const [{ round }] = PARTY_FLOORS;
    const h = go(at(round[0], round[1] + 4), { move: 1 }, 4);
    expect(h.z).toBeGreaterThan(round[1]);
  });

  it('jumps and lands again', () => {
    let h = at(0, 30);
    h = strideOn(walk, h, { press: once() }, DT);
    expect(h.vy).toBeGreaterThan(0);
    let top = h.y;
    for (let i = 0; i < 120; i++) {
      h = strideOn(walk, h, { press: never }, DT);
      top = Math.max(top, h.y);
    }
    expect(top).toBeGreaterThan(0.5);
    expect(h.y).toBe(0);
    expect(h.vy).toBe(0);
  });

  it('plants fewer trees at a lower detail, all of them in the way', () => {
    const trees = (w) => w.solids.filter((s) => s.y1 === 10).length;
    expect(trees(partyWalk('low'))).toBeLessThan(trees(walk));
  });

  it('goes round the guests who stand still', () => {
    expect(blocked(5, 30, 0, BODY, partyWalk('high', [[5, 30]]))).toBe(true);
    expect(blocked(5, 30, 0, BODY, walk)).toBe(false);
  });

  it('names where you are', () => {
    expect(placeOf(0, 30)).toBe('The red carpet');
    expect(placeOf(0, 8)).toBe('The dance floor');
    expect(placeOf(0, 80)).toBe('Granby Ct');
    expect(placeOf(0, -40, 1.2)).toBe('The foyer');
    expect(placeOf(-15, -42, 1.2)).toBe('The living hall');
    expect(placeOf(0, -36, 5.4)).toBe('The gallery');
    expect(placeOf(0, -30, 5.75)).toBe('The balcony');
    expect(placeOf(30, -8, 0.6)).toBe('The gazebo');
    expect(placeOf(40, 30)).toBe('The lawn');
  });

  it('knows the inside of the house from the lawn and the porch', () => {
    expect(indoors(0, -40)).toBe(true);
    expect(indoors(-15, -42)).toBe(true);
    expect(indoors(0, -26)).toBe(false);
    expect(indoors(0, 30)).toBe(false);
  });

  it('goes up the porch steps, in at the front doors, round the foyer’s table and up the stairs', () => {
    // between the porch's middle columns and through the doors
    let h = go(at(0, -22), { move: 1 }, 6.5);
    expect(h.y).toBeCloseTo(LEVEL.ground, 5);
    expect(placeOf(h.x, h.z, h.y)).toBe('The foyer');
    // a step aside, clear of the table in the middle
    h = go({ ...h, speed: 0 }, { strafe: 1 }, 1);
    expect(h.x).toBeGreaterThan(1.1);
    // and up the middle flight to the landing
    h = go({ ...h, side: 0 }, { move: 1 }, 8);
    expect(h.y).toBeCloseTo(LEVEL.landing, 5);
    expect(placeOf(h.x, h.z, h.y)).toBe('The landing');
  });
});

describe('the pace, whatever the frame rate', () => {
  const run = (h, input, seconds, dt) => {
    for (let t = 0; t < seconds - 1e-9; t += dt) h = strideOn(walk, h, input, dt);
    return h;
  };

  it('walks as far in long frames as in short ones', () => {
    const fast = run(at(0, 30), { move: 1 }, 3, 1 / 60);
    for (const dt of [1 / 15, 1 / 8, 0.25, 0.6]) {
      const slow = run(at(0, 30), { move: 1 }, 3, dt);
      expect(slow.z, `${dt}`).toBeCloseTo(fast.z, 1);
    }
  });

  it('walks at most MAX_DT of a frame, in slices of at most STEP_DT', () => {
    expect(STEP_DT).toBeLessThanOrEqual(0.05);
    const once = strideOn(walk, at(0, 30), { move: 1 }, MAX_DT);
    const stalled = strideOn(walk, at(0, 30), { move: 1 }, 10);
    expect(stalled.z).toBeCloseTo(once.z, 6);
    expect(stalled.z).toBeLessThan(30);
  });

  it('jumps and lands the same at 15 frames a second as at 60', () => {
    const fast = run(at(0, 30), { press: once() }, 0.3, 1 / 60);
    const slow = run(at(0, 30), { press: once() }, 0.3, 1 / 15);
    expect(slow.y).toBeGreaterThan(0.2);
    expect(slow.y).toBeCloseTo(fast.y, 1);
  });
});
